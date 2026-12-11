#!/usr/bin/env python3
"""Find full postal addresses for companies that still have only a city pin."""

from __future__ import annotations

import importlib.util
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
REFRESH = ROOT / "scripts" / "refresh-portfolio.py"


def load_refresh():
    spec = importlib.util.spec_from_file_location("refresh", REFRESH)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def main() -> None:
    refresh = load_refresh()
    path = ROOT / "data" / "portfolio.json"
    payload = json.loads(path.read_text())
    companies = payload["companies"]
    if len(companies) != 542:
        raise SystemExit(f"expected 542 companies, found {len(companies)}")
    before = sum(1 for company in companies if (company.get("pin") or {}).get("source") == "street")

    def checkpoint() -> None:
        payload["photoPolicy"] = "none"
        path.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n")

    refresh.fill_missing_streets(companies, checkpoint=checkpoint)
    checkpoint()
    after = sum(1 for company in companies if (company.get("pin") or {}).get("source") == "street")
    missing = sum(1 for company in companies if company.get("streetMissing"))
    print(f"street_pins {before} -> {after} street_missing={missing} companies={len(companies)}")


if __name__ == "__main__":
    main()
