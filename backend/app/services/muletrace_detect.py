from __future__ import annotations

import io
from collections import defaultdict
from datetime import datetime
from typing import Any, Optional

import networkx as nx
from sqlalchemy.orm import Session

from app.models.muletrace import (
    MtAccount,
    MtAlert,
    MtBeneficiary,
    MtDevice,
    MtTransfer,
)

RULE_FLAG_THRESHOLD = 50.0
BASELINE_AMOUNT_THRESHOLD = 50000.0

FEATURE_NAMES = [
    "activity_spike_ratio",
    "in_degree_window",
    "out_degree_window",
    "rapid_passthrough_count",
    "max_passthrough_ratio",
    "in_cycle",
    "cycle_count",
    "shared_device_accounts",
    "shared_beneficiary_accounts",
    "repeat_pair_count",
    "max_single_amount",
    "total_in_window",
    "total_out_window",
]


def _severity_from_score(score: float) -> str:
    if score >= 70.0:
        return "high"
    if score >= 45.0:
        return "medium"
    return "low"


def build_feature_table(
    accounts: list[MtAccount],
    devices: list[MtDevice],
    beneficiaries: list[MtBeneficiary],
    transfers: list[MtTransfer],
) -> tuple[dict[str, dict[str, Any]], nx.MultiDiGraph, nx.DiGraph]:
    """
    Compute purely behavioral and graph-structural features for every account.
    STRICTLY NEVER reads `label_is_mule`, `pattern_tag`, `account_type`, or `is_test`!
    """
    G = nx.DiGraph()
    MG = nx.MultiDiGraph()

    for a in accounts:
        G.add_node(a.account_key, region=a.region or "unknown")
        MG.add_node(a.account_key, region=a.region or "unknown")

    tx_by_src: dict[str, list[MtTransfer]] = defaultdict(list)
    tx_by_dst: dict[str, list[MtTransfer]] = defaultdict(list)
    pair_counts: dict[tuple[str, str], int] = defaultdict(int)
    base_tx_counts: dict[str, int] = defaultdict(int)
    base_amounts: dict[str, float] = defaultdict(float)
    win_tx_counts: dict[str, int] = defaultdict(int)
    win_in_amounts: dict[str, float] = defaultdict(float)
    win_out_amounts: dict[str, float] = defaultdict(float)
    win_in_senders: dict[str, set[str]] = defaultdict(set)
    win_out_receivers: dict[str, set[str]] = defaultdict(set)
    max_single_amt: dict[str, float] = defaultdict(float)

    for tx in sorted(transfers, key=lambda x: x.timestamp):
        if tx.is_baseline_period:
            base_tx_counts[tx.src_account] += 1
            base_tx_counts[tx.dst_account] += 1
            base_amounts[tx.src_account] += tx.amount_inr
            base_amounts[tx.dst_account] += tx.amount_inr
            continue

        G.add_edge(tx.src_account, tx.dst_account)
        MG.add_edge(
            tx.src_account,
            tx.dst_account,
            key=tx.tx_key,
            tx_key=tx.tx_key,
            amount_inr=tx.amount_inr,
            timestamp=tx.timestamp.isoformat(),
            channel=tx.channel,
            device_key=tx.device_key or "",
        )
        tx_by_src[tx.src_account].append(tx)
        tx_by_dst[tx.dst_account].append(tx)
        pair_counts[(tx.src_account, tx.dst_account)] += 1
        win_tx_counts[tx.src_account] += 1
        win_tx_counts[tx.dst_account] += 1
        win_in_amounts[tx.dst_account] += tx.amount_inr
        win_out_amounts[tx.src_account] += tx.amount_inr
        win_in_senders[tx.dst_account].add(tx.src_account)
        win_out_receivers[tx.src_account].add(tx.dst_account)
        max_single_amt[tx.src_account] = max(max_single_amt[tx.src_account], tx.amount_inr)
        max_single_amt[tx.dst_account] = max(max_single_amt[tx.dst_account], tx.amount_inr)

    # Shared devices & beneficiaries (unsupervised graph links)
    dev_to_accts: dict[str, set[str]] = defaultdict(set)
    acct_to_devs: dict[str, set[str]] = defaultdict(set)
    for d in devices:
        dev_to_accts[d.device_key].add(d.account_key)
        acct_to_devs[d.account_key].add(d.device_key)

    ben_to_accts: dict[str, set[str]] = defaultdict(set)
    acct_to_bens: dict[str, set[str]] = defaultdict(set)
    for b in beneficiaries:
        ben_to_accts[b.beneficiary_key].add(b.account_key)
        acct_to_bens[b.account_key].add(b.beneficiary_key)

    # Directed cycles up to length 5 (bounded for speed)
    cycle_hits: dict[str, list[list[str]]] = defaultdict(list)
    seen_cycles: set[tuple[str, ...]] = set()
    for node in list(G.nodes()):
        if G.in_degree(node) == 0 or G.out_degree(node) == 0:
            continue
        # Bounded DFS for cycles length 2..5
        stack: list[tuple[str, list[str]]] = [(node, [node])]
        while stack:
            curr, path = stack.pop()
            if len(path) > 5:
                continue
            for nxt in G.successors(curr):
                if nxt == node and len(path) >= 3:
                    canon = tuple(sorted(path))
                    if canon not in seen_cycles:
                        seen_cycles.add(canon)
                        for p in path:
                            cycle_hits[p].append(list(path))
                elif nxt not in path and len(path) < 5:
                    stack.append((nxt, path + [nxt]))

    features: dict[str, dict[str, Any]] = {}
    for a in accounts:
        ak = a.account_key
        in_txs = tx_by_dst.get(ak, [])
        out_txs = tx_by_src.get(ak, [])

        # Rapid onward pass-through: incoming transfer followed by outgoing transfer within 120 minutes
        rapid_pairs: list[tuple[MtTransfer, MtTransfer, float]] = []
        min_hold_minutes: Optional[float] = None
        for itx in in_txs:
            for otx in out_txs:
                delta_min = (otx.timestamp - itx.timestamp).total_seconds() / 60.0
                if 0.0 <= delta_min <= 120.0:
                    rapid_pairs.append((itx, otx, delta_min))
                    if min_hold_minutes is None or delta_min < min_hold_minutes:
                        min_hold_minutes = delta_min

        in_tot = win_in_amounts[ak]
        out_tot = win_out_amounts[ak]
        passthrough_ratio = (min(in_tot, out_tot) / in_tot) if in_tot > 0 else 0.0

        # Activity spike ratio vs baseline period (normalized per 6-day window vs 12-day baseline)
        base_rate = (base_tx_counts[ak] / 2.0) if base_tx_counts[ak] > 0 else 1.0
        spike_ratio = win_tx_counts[ak] / max(1.0, base_rate)

        # Shared device/beneficiary peer counts (excluding self)
        shared_dev_peers: set[str] = set()
        shared_dev_keys: list[str] = []
        for dv in acct_to_devs.get(ak, set()):
            peers = dev_to_accts[dv] - {ak}
            if peers:
                shared_dev_keys.append(dv)
                shared_dev_peers.update(peers)

        shared_ben_peers: set[str] = set()
        shared_ben_keys: list[str] = []
        for bn in acct_to_bens.get(ak, set()):
            peers = ben_to_accts[bn] - {ak}
            if peers:
                shared_ben_keys.append(bn)
                shared_ben_peers.update(peers)

        repeat_edges = sum(
            1
            for (s, d), cnt in pair_counts.items()
            if (s == ak or d == ak) and cnt >= 2
        )

        # Supporting transactions (most informative window txs, capped)
        supp = sorted(in_txs + out_txs, key=lambda x: x.timestamp)
        supp_keys = [t.tx_key for t in supp[:20]]

        # Detect split / merge roles
        is_fan_in = len(win_in_senders[ak]) >= 4
        is_fan_out = len(win_out_receivers[ak]) >= 4
        rapid_count = len(rapid_pairs)
        cycles = cycle_hits.get(ak, [])

        # Rule scoring (strictly behavioral & graph-based; NO labels!)
        score = 0.0
        reasons_en: list[str] = []
        reasons_hi: list[str] = []

        if rapid_count > 0 and passthrough_ratio >= 0.65:
            pts = 32.0 if (min_hold_minutes is not None and min_hold_minutes <= 60.0) else 22.0
            score += pts
            mins_lbl = f"{int(round(min_hold_minutes or 0))}"
            reasons_en.append(
                f"Rapid onward movement: funds left within ~{mins_lbl} min of arriving (pass-through ratio {passthrough_ratio:.0%}) — potential risk, needs review."
            )
            reasons_hi.append(
                f"तेज़ ट्रांसफ़र: पैसा आने के लगभग {mins_lbl} मिनट के भीतर आगे भेज दिया गया ({passthrough_ratio:.0%} पास-थ्रू) — संभावित जोखिम, समीक्षा आवश्यक।"
            )

        if len(cycles) > 0:
            score += 30.0
            c_txt = " → ".join(cycles[0] + [cycles[0][0]])
            reasons_en.append(
                f"Part of a directed fund-loop cycle ({c_txt}) — potential coordinated movement, needs review."
            )
            reasons_hi.append(
                f"गोलाकार लेन-देन चक्र का हिस्सा ({c_txt}) — संभावित समन्वित गतिविधि, समीक्षा आवश्यक।"
            )

        if is_fan_in and rapid_count > 0:
            score += 24.0
            reasons_en.append(
                f"Fan-in aggregation + onward sweep: received from {len(win_in_senders[ak])} distinct senders and moved funds onward quickly."
            )
            reasons_hi.append(
                f"फ़ैन-इन एकत्रीकरण व तेज़ निकासी: {len(win_in_senders[ak])} अलग भेजने वालों से पैसा आया और तुरंत आगे गया।"
            )
        elif is_fan_in and rapid_count == 0:
            # Explicit small contextual note (NOT high risk on its own — prevents flagging busy merchants!)
            score += 6.0

        if is_fan_out and rapid_count > 0:
            score += 24.0
            reasons_en.append(
                f"Fan-out splitting + rapid pass-through: split funds across {len(win_out_receivers[ak])} distinct receivers shortly after inflow."
            )
            reasons_hi.append(
                f"फ़ैन-आउट विभाजन व तेज़ ट्रांसफ़र: पैसा आने के तुरंत बाद {len(win_out_receivers[ak])} अलग खातों में बाँटा गया।"
            )
        elif is_fan_out and rapid_count == 0:
            # Pre-funded payroll / salary accounts don't show rapid inflow-to-outflow!
            score += 5.0

        if len(shared_dev_peers) >= 1:
            score += min(34.0, 18.0 + len(shared_dev_peers) * 4.0)
            reasons_en.append(
                f"Shares device {shared_dev_keys[0]} with {len(shared_dev_peers)} other account(s) — potential linked activity, needs review."
            )
            reasons_hi.append(
                f"डिवाइस {shared_dev_keys[0]} को {len(shared_dev_peers)} अन्य खाते/खातों के साथ साझा किया गया — संभावित जुड़ाव, समीक्षा आवश्यक।"
            )

        if len(shared_ben_peers) >= 1:
            score += min(24.0, 12.0 + len(shared_ben_peers) * 3.0)
            reasons_en.append(
                f"Shares beneficiary {shared_ben_keys[0]} with {len(shared_ben_peers)} other account(s)."
            )
            reasons_hi.append(
                f"लाभार्थी {shared_ben_keys[0]} को {len(shared_ben_peers)} अन्य खाते/खातों के साथ साझा किया गया।"
            )

        if spike_ratio >= 3.5 and win_tx_counts[ak] >= 4:
            score += 12.0
            reasons_en.append(
                f"Sudden activity change: {win_tx_counts[ak]} transfers vs ~{base_rate:.1f} baseline ({spike_ratio:.1f}x)."
            )
            reasons_hi.append(
                f"अचानक गतिविधि बढ़ोतरी: बेसलाइन ~{base_rate:.1f} के मुकाबले {win_tx_counts[ak]} ट्रांसफ़र ({spike_ratio:.1f}x)।"
            )

        if repeat_edges >= 1:
            score += 6.0
            reasons_en.append(
                f"Repeat counterparty transfers detected ({repeat_edges} repeated link(s))."
            )
            reasons_hi.append(
                f"बार-बार एक ही खाते से लेन-देन पाया गया ({repeat_edges} दोहराया गया लिंक)।"
            )

        final_score = round(min(100.0, score), 1)
        if not reasons_en:
            if is_fan_in:
                reasons_en.append(
                    f"High incoming diversity ({len(win_in_senders[ak])} senders) but NO rapid onward sweep or shared mule device — consistent with legitimate receiving activity."
                )
                reasons_hi.append(
                    f"कई अलग भेजने वालों ({len(win_in_senders[ak])}) से पैसा आया, लेकिन तेज़ निकासी या साझा डिवाइस नहीं है — सामान्य व्यापारिक गतिविधि के अनुरूप।"
                )
            elif is_fan_out:
                reasons_en.append(
                    f"Outgoing transfers to {len(win_out_receivers[ak])} receivers without a preceding rapid inflow spike — consistent with scheduled payouts."
                )
                reasons_hi.append(
                    f"{len(win_out_receivers[ak])} खातों में भुगतान हुआ, पर पहले तेज़ इनफ़्लो स्पाइक नहीं था — नियमित भुगतान जैसा दिखता है।"
                )
            else:
                reasons_en.append(
                    "Activity stayed steady with no cycles, shared devices, or rapid pass-through transfers."
                )
                reasons_hi.append(
                    "लेन-देन सामान्य रहा — कोई चक्र, साझा डिवाइस या तेज़ पास-थ्रू नहीं मिला।"
                )

        # Build money-trail timeline (1-hop inflow -> account -> 1-hop outflow sorted by time)
        trail = [
            {
                "tx_key": t.tx_key,
                "src": t.src_account,
                "dst": t.dst_account,
                "amount_inr": t.amount_inr,
                "timestamp": t.timestamp.isoformat(),
                "channel": t.channel,
                "role": "inflow" if t.dst_account == ak else "outflow",
                "tag": "merge" if (t.dst_account == ak and is_fan_in) else ("split" if (t.src_account == ak and is_fan_out) else "hop"),
            }
            for t in supp[:30]
        ]

        features[ak] = {
            "vector": [
                round(spike_ratio, 3),
                float(len(win_in_senders[ak])),
                float(len(win_out_receivers[ak])),
                float(rapid_count),
                round(passthrough_ratio, 3),
                1.0 if len(cycles) > 0 else 0.0,
                float(len(cycles)),
                float(len(shared_dev_peers)),
                float(len(shared_ben_peers)),
                float(repeat_edges),
                round(max_single_amt[ak], 2),
                round(in_tot, 2),
                round(out_tot, 2),
            ],
            "signals": {
                "activity_spike_ratio": round(spike_ratio, 2),
                "in_degree_unique": len(win_in_senders[ak]),
                "out_degree_unique": len(win_out_receivers[ak]),
                "rapid_passthrough_count": rapid_count,
                "min_hold_minutes": round(min_hold_minutes, 1) if min_hold_minutes is not None else None,
                "passthrough_ratio": round(passthrough_ratio, 2),
                "in_cycle": len(cycles) > 0,
                "cycles": cycles[:3],
                "shared_device_keys": shared_dev_keys,
                "shared_device_peers": sorted(shared_dev_peers)[:10],
                "shared_beneficiary_keys": shared_ben_keys,
                "shared_beneficiary_peers": sorted(shared_ben_peers)[:10],
                "repeat_edges": repeat_edges,
                "max_single_amount": round(max_single_amt[ak], 2),
                "total_in_window": round(in_tot, 2),
                "total_out_window": round(out_tot, 2),
            },
            "rule_score": final_score,
            "rule_flagged": final_score >= RULE_FLAG_THRESHOLD,
            "baseline_flagged": max_single_amt[ak] >= BASELINE_AMOUNT_THRESHOLD,
            "reasons_en": reasons_en,
            "reasons_hi": reasons_hi,
            "supporting_tx_keys": supp_keys,
            "trail_events": trail,
        }

    return features, MG, G


def build_account_subgraph(
    db: Session,
    dataset_id: str,
    account_key: str,
) -> dict[str, Any]:
    """Return Cytoscape.js-compatible connected-account graph (up to 2 hops + shared devices/beneficiaries)."""
    transfers = db.query(MtTransfer).filter(MtTransfer.dataset_id == dataset_id).all()
    devices = db.query(MtDevice).filter(MtDevice.dataset_id == dataset_id).all()
    beneficiaries = db.query(MtBeneficiary).filter(MtBeneficiary.dataset_id == dataset_id).all()
    alerts = {
        a.account_key: a
        for a in db.query(MtAlert).filter(MtAlert.dataset_id == dataset_id).all()
    }

    adj: dict[str, set[str]] = defaultdict(set)
    for t in transfers:
        if not t.is_baseline_period:
            adj[t.src_account].add(t.dst_account)
            adj[t.dst_account].add(t.src_account)

    # Collect accounts within 1 hop + accounts sharing devices/beneficiaries
    local_accts: set[str] = {account_key}
    local_accts.update(list(adj.get(account_key, set()))[:14])

    focus_devs = {d.device_key for d in devices if d.account_key == account_key}
    focus_bens = {b.beneficiary_key for b in beneficiaries if b.account_key == account_key}
    for d in devices:
        if d.device_key in focus_devs:
            local_accts.add(d.account_key)
    for b in beneficiaries:
        if b.beneficiary_key in focus_bens:
            local_accts.add(b.account_key)

    # Add 2nd-hop neighbors only if they are already flagged (keeps graph readable)
    hop2 = set()
    for a in list(local_accts):
        for n in adj.get(a, set()):
            al = alerts.get(n)
            if al and al.flagged and len(local_accts) + len(hop2) < 28:
                hop2.add(n)
    local_accts.update(hop2)

    nodes: list[dict[str, Any]] = []
    edges: list[dict[str, Any]] = []

    for ak in sorted(local_accts):
        al = alerts.get(ak)
        nodes.append(
            {
                "data": {
                    "id": ak,
                    "label": ak,
                    "kind": "focus" if ak == account_key else "account",
                    "severity": al.severity if al else "low",
                    "risk_score": al.risk_score if al else 0,
                    "flagged": bool(al.flagged) if al else False,
                }
            }
        )

    added_devs: set[str] = set()
    for d in devices:
        if d.device_key in focus_devs and d.account_key in local_accts:
            nid = f"DEV::{d.device_key}"
            if nid not in added_devs:
                added_devs.add(nid)
                nodes.append({"data": {"id": nid, "label": d.device_key, "kind": "device"}})
            edges.append(
                {
                    "data": {
                        "id": f"e-dev-{d.device_key}-{d.account_key}",
                        "source": d.account_key,
                        "target": nid,
                        "kind": "shared_device",
                        "label": "device",
                    }
                }
            )

    added_bens: set[str] = set()
    for b in beneficiaries:
        if b.beneficiary_key in focus_bens and b.account_key in local_accts:
            nid = f"BEN::{b.beneficiary_key}"
            if nid not in added_bens:
                added_bens.add(nid)
                nodes.append({"data": {"id": nid, "label": b.beneficiary_key, "kind": "beneficiary"}})
            edges.append(
                {
                    "data": {
                        "id": f"e-ben-{b.beneficiary_key}-{b.account_key}",
                        "source": b.account_key,
                        "target": nid,
                        "kind": "shared_beneficiary",
                        "label": "beneficiary",
                    }
                }
            )

    for t in transfers:
        if t.is_baseline_period:
            continue
        if t.src_account in local_accts and t.dst_account in local_accts:
            edges.append(
                {
                    "data": {
                        "id": t.tx_key,
                        "source": t.src_account,
                        "target": t.dst_account,
                        "kind": "transfer",
                        "amount_inr": t.amount_inr,
                        "timestamp": t.timestamp.isoformat(),
                        "channel": t.channel,
                        "label": f"₹{int(round(t.amount_inr))}",
                    }
                }
            )

    return {"nodes": nodes, "edges": edges, "focus_account": account_key}


def export_dataset_graphml(db: Session, dataset_id: str, flagged_only: bool = True) -> str:
    """Export the suspicious (or full) transaction network as standard GraphML XML."""
    alerts = {
        a.account_key: a
        for a in db.query(MtAlert).filter(MtAlert.dataset_id == dataset_id).all()
    }
    transfers = db.query(MtTransfer).filter(MtTransfer.dataset_id == dataset_id).all()
    devices = db.query(MtDevice).filter(MtDevice.dataset_id == dataset_id).all()

    allowed = {k for k, a in alerts.items() if a.flagged} if flagged_only else set(alerts.keys())
    G = nx.MultiDiGraph()
    for ak in sorted(allowed):
        al = alerts.get(ak)
        G.add_node(
            ak,
            node_type="account",
            risk_score=float(al.risk_score) if al else 0.0,
            severity=str(al.severity) if al else "low",
            flagged=bool(al.flagged) if al else False,
            review_status=str(al.review_status) if al else "needs_review",
        )
    for t in transfers:
        if t.is_baseline_period:
            continue
        if t.src_account in allowed and t.dst_account in allowed:
            G.add_edge(
                t.src_account,
                t.dst_account,
                key=t.tx_key,
                edge_type="transfer",
                amount_inr=float(t.amount_inr),
                timestamp=t.timestamp.isoformat(),
                channel=str(t.channel),
            )
    for d in devices:
        if d.account_key in allowed:
            did = f"DEV::{d.device_key}"
            G.add_node(did, node_type="device", label=d.device_key)
            G.add_edge(d.account_key, did, edge_type="uses_device")

    buf = io.BytesIO()
    nx.write_graphml(G, buf)
    return buf.getvalue().decode("utf-8")
