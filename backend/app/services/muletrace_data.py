from __future__ import annotations

import csv
import io
import json
import random
import uuid
from dataclasses import dataclass, field
from datetime import datetime, timedelta, timezone
from typing import Any, Optional

from sqlalchemy.orm import Session

from app.models.muletrace import MtAccount, MtBeneficiary, MtDataset, MtDevice, MtTransfer

DEFAULT_TRANSFER_MAPPING: dict[str, str] = {
    "tx_key": "tx_id",
    "src_account": "src_account",
    "dst_account": "dst_account",
    "amount_inr": "amount",
    "timestamp": "timestamp",
    "channel": "channel",
    "device_key": "device_id",
    "beneficiary_key": "beneficiary_id",
    "is_baseline_period": "is_baseline_period",
}

DEFAULT_ACCOUNT_MAPPING: dict[str, str] = {
    "account_key": "account_id",
    "account_type": "account_type",
    "region": "region",
    "label_is_mule": "is_mule",
    "pattern_tag": "pattern_tag",
    "is_test": "is_test",
}


class DataValidationError(ValueError):
    """Raised when an uploaded organizer graph fails schema validation."""


@dataclass
class ValidatedGraphBundle:
    accounts: list[dict[str, Any]] = field(default_factory=list)
    devices: list[tuple[str, str]] = field(default_factory=list)  # (device_key, account_key)
    beneficiaries: list[tuple[str, str]] = field(default_factory=list)  # (beneficiary_key, account_key)
    transfers: list[dict[str, Any]] = field(default_factory=list)
    warnings: list[str] = field(default_factory=list)


def _parse_bool(val: Any) -> bool:
    if isinstance(val, bool):
        return val
    s = str(val or "").strip().lower()
    return s in {"1", "true", "yes", "y", "mule", "suspicious", "test"}


def _parse_ts(val: Any) -> datetime:
    if isinstance(val, datetime):
        return val if val.tzinfo else val.replace(tzinfo=timezone.utc)
    s = str(val or "").strip()
    if not s:
        raise DataValidationError("Missing timestamp in transfer row.")
    if s.endswith("Z"):
        s = s[:-1] + "+00:00"
    try:
        dt = datetime.fromisoformat(s)
        return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)
    except ValueError as exc:
        raise DataValidationError(f"Invalid ISO timestamp: {val!r}") from exc


def generate_synthetic_graph(seed: int = 2027) -> ValidatedGraphBundle:
    """
    Generate a deterministic, clearly labelled synthetic Indian-style digital-payment graph.
    Includes BOTH train & held-out test cohorts with independent clusters (no cluster leakage!):
    - Mule rings / directed cycles (3-hop & 4-hop loops)
    - Fan-in aggregators (many victims -> 1 collector -> rapid onward sweep)
    - Fan-out distributors (1 feeder -> many mules splitting funds quickly)
    - Shared-device / shared-beneficiary mule clusters
    - Legitimate look-alikes:
        * Busy merchants (high fan-in from many customers, NO rapid onward sweep, NO shared mule device)
        * Salary / payroll accounts (high fan-out once a month, NO rapid pass-through, distinct regular timing)
        * Regular retail users (low steady activity)
    """
    rng = random.Random(seed)
    base_time = datetime(2026, 11, 1, 9, 0, tzinfo=timezone.utc)
    regions = ["Delhi-NCR", "Mumbai", "Bengaluru", "Jaipur", "Lucknow", "Kolkata", "Pune", "Hyderabad"]

    accounts: dict[str, dict[str, Any]] = {}
    devices: set[tuple[str, str]] = set()
    beneficiaries: set[tuple[str, str]] = set()
    transfers: list[dict[str, Any]] = []
    tx_counter = 1

    def add_acc(
        key: str,
        acc_type: str,
        label_is_mule: bool,
        pattern_tag: str,
        is_test: bool,
        base_tx: float = 1.5,
        base_amt: float = 2000.0,
    ) -> str:
        if key not in accounts:
            accounts[key] = {
                "account_key": key,
                "account_type": acc_type,
                "region": rng.choice(regions),
                "baseline_daily_tx": round(base_tx, 2),
                "baseline_daily_amount": round(base_amt, 2),
                "label_is_mule": label_is_mule,
                "pattern_tag": pattern_tag,
                "is_test": is_test,
            }
        return key

    def add_tx(
        src: str,
        dst: str,
        amt: float,
        ts: datetime,
        channel: str = "UPI",
        dev: Optional[str] = None,
        benef: Optional[str] = None,
        is_baseline: bool = False,
    ) -> None:
        nonlocal tx_counter
        tx_key = f"TX{seed % 1000:03d}-{tx_counter:05d}"
        tx_counter += 1
        if dev:
            devices.add((dev, src))
        if benef:
            beneficiaries.add((benef, src))
        transfers.append(
            {
                "tx_key": tx_key,
                "src_account": src,
                "dst_account": dst,
                "amount_inr": round(float(amt), 2),
                "timestamp": ts,
                "channel": channel,
                "device_key": dev,
                "beneficiary_key": benef,
                "is_baseline_period": is_baseline,
            }
        )

    # Helper to add quiet prior baseline history (days 0..11) for an account
    def seed_quiet_baseline(acc: str, counterpart_pool: list[str], tx_count: int = 3, amt_range=(400, 1800)) -> None:
        for _ in range(tx_count):
            day_off = rng.randint(0, 11)
            hr_off = rng.randint(1, 20)
            cp = rng.choice(counterpart_pool)
            if cp == acc:
                continue
            add_tx(
                acc,
                cp,
                rng.uniform(*amt_range),
                base_time + timedelta(days=day_off, hours=hr_off),
                channel="UPI",
                dev=f"DEV-OWN-{acc}",
                is_baseline=True,
            )

    # 1. Ordinary retail background accounts (train & test)
    retail_train: list[str] = []
    retail_test: list[str] = []
    for i in range(1, 41):
        is_test = i > 20
        key = f"SYN-RET-{i:03d}"
        add_acc(key, "retail", False, "normal_retail", is_test, base_tx=1.2, base_amt=1400.0)
        (retail_test if is_test else retail_train).append(key)

    all_retail = retail_train + retail_test
    # Dedicated external shop/utility recipients so random retail users don't form artificial mule cycles
    ext_merchants = [f"SYN-SHOP-{k:02d}" for k in range(1, 16)]
    for sh in ext_merchants:
        add_acc(sh, "merchant", False, "legit_shop", False, base_tx=6.0, base_amt=5000.0)
        devices.add((f"DEV-POS-{sh}", sh))

    for acc in all_retail:
        pool = retail_test if acc in retail_test else retail_train
        seed_quiet_baseline(acc, ext_merchants, tx_count=rng.randint(2, 4), amt_range=(250, 1800))
        # Current window (days 13..18): modest normal spending (mostly to shops + occasional peer)
        for _ in range(rng.randint(1, 3)):
            cp = rng.choice(ext_merchants) if rng.random() < 0.75 else rng.choice(pool)
            if cp == acc:
                continue
            add_tx(
                acc,
                cp,
                rng.uniform(300, 2400),
                base_time + timedelta(days=rng.randint(13, 18), hours=rng.randint(8, 21)),
                channel="UPI",
                dev=f"DEV-OWN-{acc}",
                benef=f"BEN-OWN-{acc}-{cp[-3:]}",
                is_baseline=False,
            )

    # 2. Legitimate look-alikes: Busy Merchant accounts (high fan-in, NO rapid onward sweep, NO mule device)
    # Kept in both train (2) and test (3) so evaluation truly tests false-alert rate!
    for m_idx in range(1, 6):
        is_test = m_idx > 2
        m_key = f"SYN-MERCH-{m_idx:02d}"
        add_acc(m_key, "merchant", False, "legit_merchant", is_test, base_tx=12.0, base_amt=18500.0)
        dev_m = f"DEV-POS-{m_key}"
        devices.add((dev_m, m_key))
        # Prior baseline: consistent daily inflows
        for d in range(0, 12):
            payer = rng.choice(all_retail)
            add_tx(payer, m_key, rng.uniform(600, 3200), base_time + timedelta(days=d, hours=rng.randint(10, 20)), "UPI", f"DEV-OWN-{payer}", is_baseline=True)
        # Current window: many customer payments (fan-in = 8..10), money stays until ONE settlement transfer 2 days later
        customers = rng.sample(all_retail, k=min(9, len(all_retail)))
        for c_idx, cust in enumerate(customers):
            add_tx(
                cust,
                m_key,
                rng.uniform(750, 2900),
                base_time + timedelta(days=14, hours=10 + (c_idx % 8), minutes=c_idx * 5),
                "UPI",
                f"DEV-OWN-{cust}",
                None,
                False,
            )
        # Single delayed settlement (NOT rapid onward pass-through!)
        settle = add_acc(f"SYN-SETTLE-{m_idx:02d}", "retail", False, "legit_settlement", is_test, base_tx=1.0, base_amt=15000.0)
        add_tx(m_key, settle, 14200.0, base_time + timedelta(days=16, hours=18), "NEFT", dev_m, None, False)

    # 3. Legitimate look-alikes: Salary / Payroll accounts (high fan-out, NO rapid inflow-to-outflow, stable schedule)
    for s_idx in range(1, 5):
        is_test = s_idx > 2
        corp = add_acc(f"SYN-CORP-{s_idx:02d}", "salary_payer", False, "legit_payroll", is_test, base_tx=8.0, base_amt=120000.0)
        dev_c = f"DEV-CORP-{s_idx:02d}"
        devices.add((dev_c, corp))
        # Pre-funded days earlier
        treasury = add_acc(f"SYN-TREAS-{s_idx:02d}", "retail", False, "legit_treasury", is_test, base_tx=0.5, base_amt=200000.0)
        add_tx(treasury, corp, 260000.0, base_time + timedelta(days=3, hours=10), "RTGS", f"DEV-TR-{s_idx}", None, True)
        add_tx(treasury, corp, 260000.0, base_time + timedelta(days=11, hours=10), "RTGS", f"DEV-TR-{s_idx}", None, True)
        emps = rng.sample(all_retail, k=min(8, len(all_retail)))
        for e_i, emp in enumerate(emps):
            add_tx(
                corp,
                emp,
                rng.uniform(22000, 38000),
                base_time + timedelta(days=15, hours=9, minutes=e_i * 6),
                "NEFT",
                dev_c,
                None,
                False,
            )

    # 4. Injected Mule Pattern A — Fan-In Aggregator + Rapid Onward Sweep (2 train clusters, 2 test clusters)
    for c_idx in range(1, 5):
        is_test = c_idx > 2
        shared_dev = f"DEV-MULE-FI-{c_idx}"
        shared_ben = f"BEN-MULE-FI-{c_idx}"
        agg = add_acc(f"SYN-MULE-AGG-{c_idx}", "mule_candidate", True, "fan_in_rapid_sweep", is_test, base_tx=0.4, base_amt=800.0)
        cashout = add_acc(f"SYN-MULE-OUT-{c_idx}", "mule_candidate", True, "cashout_hop", is_test, base_tx=0.3, base_amt=700.0)
        seed_quiet_baseline(agg, retail_train if not is_test else retail_test, tx_count=1, amt_range=(200, 600))
        seed_quiet_baseline(cashout, retail_train if not is_test else retail_test, tx_count=1, amt_range=(200, 600))
        devices.add((shared_dev, agg))
        devices.add((shared_dev, cashout))
        beneficiaries.add((shared_ben, agg))
        beneficiaries.add((shared_ben, cashout))

        victims = rng.sample(retail_test if is_test else retail_train, k=6)
        t0 = base_time + timedelta(days=14 + (c_idx % 2), hours=11)
        total = 0.0
        for v_i, v in enumerate(victims):
            amt = rng.uniform(12000, 28000)
            total += amt
            add_tx(v, agg, amt, t0 + timedelta(minutes=v_i * 4), "UPI", f"DEV-OWN-{v}", None, False)
        # Rapid onward sweep within 12 minutes of receiving inflows!
        add_tx(agg, cashout, total * 0.94, t0 + timedelta(minutes=31), "IMPS", shared_dev, shared_ben, False)
        # Further split into a second hop
        exit_a = add_acc(f"SYN-MULE-EXIT-{c_idx}A", "mule_candidate", True, "rapid_split_exit", is_test, base_tx=0.3, base_amt=500.0)
        exit_b = add_acc(f"SYN-MULE-EXIT-{c_idx}B", "mule_candidate", True, "rapid_split_exit", is_test, base_tx=0.3, base_amt=500.0)
        devices.add((shared_dev, exit_a))
        devices.add((shared_dev, exit_b))
        beneficiaries.add((shared_ben, exit_a))
        beneficiaries.add((shared_ben, exit_b))
        add_tx(cashout, exit_a, total * 0.46, t0 + timedelta(minutes=42), "UPI", shared_dev, shared_ben, False)
        add_tx(cashout, exit_b, total * 0.45, t0 + timedelta(minutes=45), "UPI", shared_dev, shared_ben, False)

    # 5. Injected Mule Pattern B — Directed Mule Rings / Cycles (2 train rings, 2 test rings)
    for r_idx in range(1, 5):
        is_test = r_idx > 2
        ring_len = 4 if r_idx % 2 == 0 else 3
        shared_dev = f"DEV-RING-{r_idx}"
        shared_ben = f"BEN-RING-{r_idx}"
        ring_accts = [
            add_acc(f"SYN-RING-{r_idx}-{k}", "mule_candidate", True, "mule_cycle", is_test, base_tx=0.5, base_amt=900.0)
            for k in range(1, ring_len + 1)
        ]
        for a in ring_accts:
            seed_quiet_baseline(a, retail_train if not is_test else retail_test, tx_count=1, amt_range=(300, 700))
            devices.add((shared_dev, a))
            beneficiaries.add((shared_ben, a))

        t0 = base_time + timedelta(days=15, hours=13 + r_idx)
        amt = rng.uniform(28000, 46000)
        for k in range(ring_len):
            src = ring_accts[k]
            dst = ring_accts[(k + 1) % ring_len]
            # Rapid forwarding + slight fee skim
            add_tx(src, dst, amt * (0.96 ** k), t0 + timedelta(minutes=k * 9), "IMPS", shared_dev, shared_ben, False)
        # Repeat hop to reinforce coordinated cycle signature
        add_tx(ring_accts[0], ring_accts[1], amt * 0.5, t0 + timedelta(minutes=55), "UPI", shared_dev, shared_ben, False)

    # 6. Injected Mule Pattern C — Fan-Out Splitters (1 train cluster, 2 test clusters)
    for f_idx in range(1, 4):
        is_test = f_idx > 1
        shared_dev = f"DEV-FO-{f_idx}"
        shared_ben = f"BEN-FO-{f_idx}"
        feeder = add_acc(f"SYN-FO-FEED-{f_idx}", "mule_candidate", True, "fan_out_splitter", is_test, base_tx=0.5, base_amt=900.0)
        devices.add((shared_dev, feeder))
        victim = rng.choice(retail_test if is_test else retail_train)
        t0 = base_time + timedelta(days=16, hours=10 + f_idx)
        big_amt = rng.uniform(62000, 88000)
        add_tx(victim, feeder, big_amt, t0, "IMPS", f"DEV-OWN-{victim}", None, False)
        # Rapidly split across 5 mule receivers within 15 minutes
        split_amt = (big_amt * 0.96) / 5.0
        for s_i in range(1, 6):
            recv = add_acc(f"SYN-FO-RECV-{f_idx}-{s_i}", "mule_candidate", True, "fan_out_receiver", is_test, base_tx=0.3, base_amt=600.0)
            devices.add((shared_dev, recv))
            beneficiaries.add((shared_ben, recv))
            add_tx(feeder, recv, split_amt, t0 + timedelta(minutes=s_i * 3), "UPI", shared_dev, shared_ben, False)

    # 7. Hard legitimate edge case: a single high-value legitimate home/education transfer (tests amount-threshold baseline!)
    for h_idx in range(1, 5):
        is_test = h_idx > 1
        sender = add_acc(f"SYN-HIGHLEGIT-S-{h_idx}", "retail", False, "legit_high_value", is_test, base_tx=1.0, base_amt=30000.0)
        recv = add_acc(f"SYN-HIGHLEGIT-R-{h_idx}", "retail", False, "legit_high_value", is_test, base_tx=1.0, base_amt=30000.0)
        add_tx(sender, recv, 95000.0, base_time + timedelta(days=16, hours=15), "NEFT", f"DEV-HL-S-{h_idx}", None, False)

    return ValidatedGraphBundle(
        accounts=list(accounts.values()),
        devices=sorted(devices),
        beneficiaries=sorted(beneficiaries),
        transfers=sorted(transfers, key=lambda x: x["timestamp"]),
        warnings=[
            "Synthetic dataset only — contains NO real Indian UPI records, NO real personal data, and NO real bank accounts.",
            "PaySim, IEEE-CIS, and Elliptic are method references only.",
        ],
    )


def parse_uploaded_transfers_and_accounts(
    transfers_bytes: bytes,
    transfers_filename: str,
    transfer_mapping: Optional[dict[str, str]] = None,
    accounts_bytes: Optional[bytes] = None,
    accounts_filename: Optional[str] = None,
    account_mapping: Optional[dict[str, str]] = None,
) -> ValidatedGraphBundle:
    """Load and validate an organizer-supplied CSV or JSON graph using configurable column mapping."""
    t_map = {**DEFAULT_TRANSFER_MAPPING, **(transfer_mapping or {})}
    a_map = {**DEFAULT_ACCOUNT_MAPPING, **(account_mapping or {})}

    def _read_rows(raw: bytes, fname: str) -> list[dict[str, Any]]:
        if not raw:
            raise DataValidationError(f"Uploaded file {fname} is empty.")
        text = raw.decode("utf-8-sig")
        lower = fname.lower()
        if lower.endswith(".json"):
            data = json.loads(text)
            if isinstance(data, dict) and "transfers" in data:
                return list(data["transfers"])
            if not isinstance(data, list):
                raise DataValidationError("JSON must be a list of objects (or {transfers: [...]}).")
            return data
        reader = csv.DictReader(io.StringIO(text))
        return [dict(r) for r in reader]

    raw_txs = _read_rows(transfers_bytes, transfers_filename)
    if not raw_txs:
        raise DataValidationError("No transfer rows found in uploaded file.")

    required_tx = ["src_account", "dst_account", "amount_inr", "timestamp"]
    sample = raw_txs[0]
    for canon in required_tx:
        col = t_map[canon]
        if col not in sample:
            raise DataValidationError(
                f"Required column {col!r} (mapped to {canon}) missing in {transfers_filename}. "
                f"Available columns: {list(sample.keys())}"
            )

    accounts_map: dict[str, dict[str, Any]] = {}
    if accounts_bytes and accounts_filename:
        raw_accs = _read_rows(accounts_bytes, accounts_filename)
        for row in raw_accs:
            ak = str(row.get(a_map["account_key"], "")).strip()
            if not ak:
                continue
            accounts_map[ak] = {
                "account_key": ak,
                "account_type": str(row.get(a_map["account_type"], "retail") or "retail").strip(),
                "region": str(row.get(a_map["region"], "") or "").strip() or None,
                "baseline_daily_tx": float(row.get("baseline_daily_tx", 1.5) or 1.5),
                "baseline_daily_amount": float(row.get("baseline_daily_amount", 2000.0) or 2000.0),
                "label_is_mule": _parse_bool(row.get(a_map["label_is_mule"], False)),
                "pattern_tag": str(row.get(a_map["pattern_tag"], "") or "").strip() or None,
                "is_test": _parse_bool(row.get(a_map["is_test"], False)),
            }

    devices: set[tuple[str, str]] = set()
    beneficiaries: set[tuple[str, str]] = set()
    transfers: list[dict[str, Any]] = []
    warnings: list[str] = []

    for idx, row in enumerate(raw_txs, start=1):
        src = str(row.get(t_map["src_account"], "")).strip()
        dst = str(row.get(t_map["dst_account"], "")).strip()
        if not src or not dst:
            raise DataValidationError(f"Row {idx}: src_account or dst_account is blank.")
        try:
            amt = float(row.get(t_map["amount_inr"], 0))
        except (TypeError, ValueError) as exc:
            raise DataValidationError(f"Row {idx}: invalid amount {row.get(t_map['amount_inr'])!r}.") from exc
        if amt <= 0:
            raise DataValidationError(f"Row {idx}: amount must be positive.")
        ts = _parse_ts(row.get(t_map["timestamp"]))
        tx_key = str(row.get(t_map["tx_key"], "") or f"UPL-{idx:06d}").strip()
        channel = str(row.get(t_map["channel"], "UPI") or "UPI").strip()
        dev = str(row.get(t_map["device_key"], "") or "").strip() or None
        benef = str(row.get(t_map["beneficiary_key"], "") or "").strip() or None
        is_base = _parse_bool(row.get(t_map["is_baseline_period"], False))

        if dev:
            devices.add((dev, src))
        if benef:
            beneficiaries.add((benef, src))
        for ak in (src, dst):
            if ak not in accounts_map:
                # Deterministic 60/40 train/test split by account hash if no split supplied
                is_test_guess = (hash(ak) % 10) >= 6
                accounts_map[ak] = {
                    "account_key": ak,
                    "account_type": "unknown",
                    "region": None,
                    "baseline_daily_tx": 1.5,
                    "baseline_daily_amount": 2000.0,
                    "label_is_mule": False,
                    "pattern_tag": None,
                    "is_test": is_test_guess,
                }
        transfers.append(
            {
                "tx_key": tx_key,
                "src_account": src,
                "dst_account": dst,
                "amount_inr": round(amt, 2),
                "timestamp": ts,
                "channel": channel,
                "device_key": dev,
                "beneficiary_key": benef,
                "is_baseline_period": is_base,
            }
        )

    if not accounts_bytes:
        warnings.append("No accounts/labels file provided — evaluation metrics require ground-truth labels.")

    return ValidatedGraphBundle(
        accounts=list(accounts_map.values()),
        devices=sorted(devices),
        beneficiaries=sorted(beneficiaries),
        transfers=sorted(transfers, key=lambda x: x["timestamp"]),
        warnings=warnings,
    )


def persist_graph_bundle(
    db: Session,
    bundle: ValidatedGraphBundle,
    name: str,
    source: str,
    is_synthetic: bool,
    seed: Optional[int] = None,
    description: Optional[str] = None,
    column_mapping: Optional[dict] = None,
    created_by: Optional[str] = None,
) -> MtDataset:
    ds = MtDataset(
        id=str(uuid.uuid4()),
        name=name,
        source=source,
        is_synthetic=is_synthetic,
        seed=seed,
        description=description,
        column_mapping=column_mapping,
        account_count=len(bundle.accounts),
        transfer_count=len(bundle.transfers),
        created_by=created_by,
    )
    db.add(ds)
    db.flush()

    db.add_all(
        [
            MtAccount(
                id=str(uuid.uuid4()),
                dataset_id=ds.id,
                account_key=a["account_key"],
                account_type=a["account_type"],
                baseline_daily_tx=a["baseline_daily_tx"],
                baseline_daily_amount=a["baseline_daily_amount"],
                region=a["region"],
                label_is_mule=bool(a["label_is_mule"]),
                pattern_tag=a.get("pattern_tag"),
                is_test=bool(a["is_test"]),
            )
            for a in bundle.accounts
        ]
    )
    db.add_all(
        [
            MtDevice(id=str(uuid.uuid4()), dataset_id=ds.id, device_key=d, account_key=a)
            for d, a in bundle.devices
        ]
    )
    db.add_all(
        [
            MtBeneficiary(id=str(uuid.uuid4()), dataset_id=ds.id, beneficiary_key=b, account_key=a)
            for b, a in bundle.beneficiaries
        ]
    )
    db.add_all(
        [
            MtTransfer(
                id=str(uuid.uuid4()),
                dataset_id=ds.id,
                tx_key=t["tx_key"],
                src_account=t["src_account"],
                dst_account=t["dst_account"],
                amount_inr=t["amount_inr"],
                timestamp=t["timestamp"],
                channel=t["channel"],
                device_key=t["device_key"],
                beneficiary_key=t["beneficiary_key"],
                is_baseline_period=bool(t["is_baseline_period"]),
            )
            for t in bundle.transfers
        ]
    )
    db.commit()
    db.refresh(ds)
    return ds
