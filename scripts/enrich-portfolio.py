#!/usr/bin/env python3
"""Fill public fields on the current portfolio file.

Hauptsitz city is left as it is. A street pin is used only when a full
postal address (street, house number, postcode, city) geocodes inside
that city. Companies without that address stay on the city pin.
"""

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
    sites = {}
    for company in companies:
        cache = refresh.CACHE / "sites" / f"{company['slug']}.json"
        if cache.exists():
            sites[company["slug"]] = json.loads(cache.read_text())
    def checkpoint() -> None:
        payload["photoPolicy"] = "none"
        path.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n")

    refresh.apply_public_fields(companies, sites, lookup_missing=True, checkpoint=checkpoint)
    checkpoint()
    pinned = sum(1 for company in companies if company.get("pin"))
    missing = sum(1 for company in companies if company.get("streetMissing"))
    guessed = sum(1 for company in companies if company.get("sectorGuessed"))
    print(
        f"companies={len(companies)} pinned={pinned} street_missing={missing} "
        f"sector_guessed={guessed} founded={sum(1 for c in companies if c.get('foundedYear'))}"
    )


if __name__ == "__main__":
    main()
