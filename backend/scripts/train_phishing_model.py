from __future__ import annotations

import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.services.phishing_ml import train_and_save_model


def main() -> None:
    meta = train_and_save_model(version_tag="v1", seed=2027)
    print(json.dumps(meta, indent=2))


if __name__ == "__main__":
    main()
