from __future__ import annotations

import math
import random
import uuid
from datetime import datetime, timedelta, timezone
from typing import Any

from sqlalchemy.orm import Session

from app.models.fz1 import Fz1LoginLog

IST = timezone(timedelta(hours=5, minutes=30))

CITIES = {
    "Delhi": (28.6139, 77.2090, "IN"),
    "Mumbai": (19.0760, 72.8777, "IN"),
    "Bengaluru": (12.9716, 77.5946, "IN"),
    "Pune": (18.5204, 73.8567, "IN"),
    "Jaipur": (26.9124, 75.7873, "IN"),
    "London": (51.5072, -0.1276, "GB"),
    "Frankfurt": (50.1109, 8.6821, "DE"),
    "Singapore": (1.3521, 103.8198, "SG"),
    "Moscow": (55.7558, 37.6173, "RU"),
}

USER_PROFILES = {
    "usr_aarav": {"home_city": "Delhi", "device": "Windows-Edge-Office"},
    "usr_priya": {"home_city": "Mumbai", "device": "MacBook-Chrome-Home"},
    "usr_rohan": {"home_city": "Pune", "device": "Android-App-Personal"},
    "usr_meera": {"home_city": "Bengaluru", "device": "Laptop-Firefox-Work"},
}


def _haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    r = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.asin(math.sqrt(a))


def detect_login_anomalies(logs: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """
    Detect behavioral login anomalies WITHOUT reading `label_is_attack`:
    - new_location (city unseen in prior history for user)
    - impossible_travel (implied speed > 900 km/h between consecutive logins)
    - odd_hours (login between 00:00 and 05:00 IST)
    """
    by_user: dict[str, list[dict[str, Any]]] = {}
    for row in sorted(logs, key=lambda x: x["event_time"]):
        by_user.setdefault(row["user_key"], []).append(row)

    out: list[dict[str, Any]] = []
    for _user, rows in by_user.items():
        seen_cities: set[str] = set()
        prev: dict[str, Any] | None = None
        for r in rows:
            types: list[str] = []
            reasons_en: list[str] = []
            reasons_hi: list[str] = []
            speed_kmh: float | None = None

            if prev is not None:
                dt_hours = max(0.01, (r["event_time"] - prev["event_time"]).total_seconds() / 3600.0)
                dist = _haversine_km(prev["lat"], prev["lon"], r["lat"], r["lon"])
                if dist >= 300.0:
                    speed_kmh = round(dist / dt_hours, 1)
                    if speed_kmh > 900.0:
                        types.append("impossible_travel")
                        reasons_en.append(
                            f"Impossible travel: {prev['city']} → {r['city']} ({int(dist)} km in {dt_hours * 60:.0f} min, ~{int(speed_kmh)} km/h)."
                        )
                        reasons_hi.append(
                            f"असंभव यात्रा: {prev['city']} → {r['city']} ({int(dist)} किमी, केवल {dt_hours * 60:.0f} मिनट में, ~{int(speed_kmh)} किमी/घंटा)।"
                        )

            if seen_cities and r["city"] not in seen_cities:
                types.append("new_location")
                reasons_en.append(f"New login location: {r['city']} ({r['country']}), never seen in user baseline.")
                reasons_hi.append(f"नया लॉगिन स्थान: {r['city']} ({r['country']}), पहले कभी नहीं देखा गया।")

            local_hr = r["event_time"].astimezone(IST).hour
            if 0 <= local_hr < 5:
                types.append("odd_hours")
                reasons_en.append(f"Odd-hour access at {local_hr:02d}:00 IST (outside typical 08:00–22:00 window).")
                reasons_hi.append(f"असामान्य समय पर लॉगिन ({local_hr:02d}:00 IST)।")

            r["is_anomaly"] = len(types) > 0
            r["anomaly_types"] = types
            r["anomaly_reasons_en"] = reasons_en
            r["anomaly_reasons_hi"] = reasons_hi
            r["travel_speed_kmh"] = speed_kmh

            seen_cities.add(r["city"])
            prev = r
            out.append(r)

    return sorted(out, key=lambda x: x["event_time"])


def generate_synthetic_login_logs(
    db: Session,
    seed: int = 2027,
    base_time: datetime | None = None,
) -> tuple[str, list[Fz1LoginLog]]:
    """
    Generate seeded synthetic login logs with normal daytime baseline + injected attacks
    aligned near the English, Hindi, and Marathi quishing fixtures so correlation can be demonstrated live.
    """
    rng = random.Random(seed)
    run_id = str(uuid.uuid4())
    anchor = base_time or datetime.now(timezone.utc).replace(minute=0, second=0, microsecond=0)

    raw_rows: list[dict[str, Any]] = []
    for user_key, prof in USER_PROFILES.items():
        home = prof["home_city"]
        lat, lon, country = CITIES[home]
        # 5 normal baseline logins over the preceding 4 days during daytime IST (10:00–19:00 IST)
        for day_back in (4, 3, 2, 1):
            ist_dt = (anchor.astimezone(IST) - timedelta(days=day_back)).replace(
                hour=rng.randint(10, 18), minute=rng.randint(5, 50), second=0, microsecond=0
            )
            raw_rows.append(
                {
                    "user_key": user_key,
                    "city": home,
                    "country": country,
                    "lat": lat,
                    "lon": lon,
                    "ip_masked": f"103.{rng.randint(20, 80)}.xxx.{rng.randint(10, 200)}",
                    "device_label": prof["device"],
                    "status": "success",
                    "label_is_attack": False,
                    "event_time": ist_dt.astimezone(timezone.utc),
                }
            )
        # Recent normal login right before anchor (so impossible travel triggers realistically)
        raw_rows.append(
            {
                "user_key": user_key,
                "city": home,
                "country": country,
                "lat": lat,
                "lon": lon,
                "ip_masked": f"103.{rng.randint(20, 80)}.xxx.{rng.randint(10, 200)}",
                "device_label": prof["device"],
                "status": "success",
                "label_is_attack": False,
                "event_time": anchor - timedelta(minutes=30),
            }
        )

    # Injected attacks for the 3 quishing fixture users (correlated downstream of QR email!)
    attacks = [
        ("usr_aarav", "Frankfurt", anchor + timedelta(minutes=18), "Unknown-Linux-Curl"),
        ("usr_priya", "Singapore", anchor + timedelta(minutes=24), "Unknown-Chrome-VPN"),
        ("usr_rohan", "Moscow", anchor + timedelta(minutes=35), "Unknown-Firefox-Tor"),
    ]
    for user_key, city, ts, dev in attacks:
        lat, lon, country = CITIES[city]
        # Force odd-hour IST timestamp for usr_priya to showcase all 3 anomaly types clearly
        attack_ts = ts
        if user_key == "usr_priya":
            ist_night = ts.astimezone(IST).replace(hour=2, minute=14, second=0, microsecond=0)
            if ist_night < anchor - timedelta(minutes=20):
                ist_night = ist_night + timedelta(days=1)
            attack_ts = ist_night.astimezone(timezone.utc)
        raw_rows.append(
            {
                "user_key": user_key,
                "city": city,
                "country": country,
                "lat": lat,
                "lon": lon,
                "ip_masked": f"185.{rng.randint(10, 240)}.xxx.{rng.randint(10, 200)}",
                "device_label": dev,
                "status": "success",
                "label_is_attack": True,
                "event_time": attack_ts,
            }
        )

    scored = detect_login_anomalies(raw_rows)
    entities: list[Fz1LoginLog] = []
    for r in scored:
        ent = Fz1LoginLog(
            id=str(uuid.uuid4()),
            run_id=run_id,
            user_key=r["user_key"],
            city=r["city"],
            country=r["country"],
            lat=r["lat"],
            lon=r["lon"],
            ip_masked=r["ip_masked"],
            device_label=r["device_label"],
            status=r["status"],
            is_anomaly=bool(r["is_anomaly"]),
            anomaly_types=r["anomaly_types"],
            anomaly_reasons_en=r["anomaly_reasons_en"],
            anomaly_reasons_hi=r["anomaly_reasons_hi"],
            travel_speed_kmh=r["travel_speed_kmh"],
            label_is_attack=bool(r["label_is_attack"]),
            event_time=r["event_time"],
        )
        db.add(ent)
        entities.append(ent)
    db.commit()
    return run_id, entities
