#!/usr/bin/env python3
"""Fill missing streets from a Google Maps search of name plus Hauptsitz city.

A full postal address inside the Hauptsitz city is kept, including a borough
of that city, even when the place name differs. A full address in another town
is also kept when Maps names that company: the pin uses that town, and the
Hauptsitz name from HTGF stays as the headquarters category. A hit that names
a different business is not used.
"""

from __future__ import annotations

import importlib.util
import json
import re
import time
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
REFRESH = ROOT / "scripts" / "refresh-portfolio.py"
CACHE = Path("/tmp/htgf-cache/maps-search.json")
UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36"


def load_refresh():
    spec = importlib.util.spec_from_file_location("refresh", REFRESH)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def names_align(refresh, company: str, place: str) -> bool:
    skip = {"gmbh", "ag", "ug", "se", "kg", "inc", "ltd", "holding", "group", "labs", "lab", "the", "und", "fuer", "fur", "co", "mbh", "ohg"}

    def tokens(value: str) -> list[str]:
        text = refresh.fold_place(value)
        return [token for token in text.split() if token and token not in skip]

    needed = [token for token in tokens(company) if len(token) >= 3 or any(char.isdigit() for char in token)]
    if not needed:
        return False
    place_tokens = tokens(place)
    blocked = {"klinik", "krankenhaus", "schule", "kita", "hotel", "restaurant", "apotheke", "bar"}
    if any(word in place_tokens and word not in tokens(company) for word in blocked):
        return False
    padded = f" {' '.join(place_tokens)} "
    if all(f" {token} " in padded for token in needed):
        return True
    return "".join(needed) == "".join(place_tokens)


def is_address_block(node) -> bool:
    return (
        isinstance(node, list)
        and any(item == "DE" for item in node)
        and any(isinstance(item, str) and re.fullmatch(r"\d{5}", item) for item in node)
    )


def coords_in(node, depth: int = 0) -> list[tuple[float, float]]:
    found = []
    if depth > 5 or not isinstance(node, list):
        return found
    for index in range(len(node) - 1):
        lat, lng = node[index], node[index + 1]
        if isinstance(lat, (int, float)) and isinstance(lng, (int, float)) and 47 < lat < 56 and 5 < lng < 16:
            found.append((float(lat), float(lng)))
    for child in node:
        if isinstance(child, list):
            found.extend(coords_in(child, depth + 1))
    return found


def parse_address(node) -> dict | None:
    if len(node) < 7 or node[6] != "DE":
        return None
    district = node[0] if isinstance(node[0], str) else None
    street = node[1] if isinstance(node[1], str) else None
    city = node[3] if isinstance(node[3], str) else None
    postal = node[4] if isinstance(node[4], str) else None
    if not street or not postal or not re.fullmatch(r"\d{5}", postal):
        return None
    street = re.sub(r"\s+", " ", street)
    street = re.split(r",|\(|\b(?:floor|etage|stock|og)\b", street, maxsplit=1, flags=re.I)[0].strip(" ,")
    if not re.search(r"\d", street):
        return None
    if "+" in street or re.search(r"\b(postfach|p\.?\s*o\.?\s*box)\b", street, re.I):
        return None
    return {"street": street, "postal": postal, "city": city, "district": district}


def collect_places(data) -> list[dict]:
    found = []

    def walk(node, ancestors):
        if is_address_block(node):
            address = parse_address(node)
            if address:
                place_name = None
                point = None
                for ancestor in reversed(ancestors):
                    for item in ancestor:
                        if not isinstance(item, str) or "," not in item:
                            continue
                        head, _, _rest = item.partition(",")
                        if address["street"] in item and address["postal"] in item and head.strip():
                            place_name = head.strip()
                            break
                    points = coords_in(ancestor)
                    if points and point is None:
                        point = points[0]
                    if place_name and point:
                        break
                if place_name:
                    found.append({**address, "name": place_name, "latitude": point[0] if point else None, "longitude": point[1] if point else None})
            return
        if isinstance(node, list):
            ancestors.append(node)
            for child in node:
                walk(child, ancestors)
            ancestors.pop()

    walk(data, [])
    unique = []
    seen = set()
    for place in found:
        key = (place["name"].lower(), place["street"].lower(), place["postal"])
        if key in seen:
            continue
        seen.add(key)
        unique.append(place)
    return unique


def fetch_maps(query: str):
    page = "https://www.google.com/maps/search/?api=1&query=" + urllib.parse.quote(query) + "&hl=de&gl=de"
    request = urllib.request.Request(page, headers={"User-Agent": UA, "Accept-Language": "de-DE,de;q=0.9"})
    with urllib.request.urlopen(request, timeout=25) as response:
        html = response.read().decode("utf-8", "replace")
    match = re.search(r'href="(/search\?tbm=map[^"]+)"', html)
    if not match:
        return None
    link = "https://www.google.com" + match.group(1).replace("&amp;", "&").replace("gl=us", "gl=de")
    time.sleep(0.25)
    data_request = urllib.request.Request(
        link,
        headers={"User-Agent": UA, "Accept-Language": "de-DE,de;q=0.9", "Referer": "https://www.google.com/maps"},
    )
    with urllib.request.urlopen(data_request, timeout=25) as response:
        raw = response.read().decode("utf-8", "replace")
    if raw.startswith(")]}'"):
        raw = raw.split("\n", 1)[1]
    if not raw.lstrip().startswith("[") and not raw.lstrip().startswith("{"):
        return None
    return json.loads(raw)


# District names Maps uses without repeating the Hauptsitz city.
BOROUGHS = {
    "hamburg": {"eimsbuttel", "altona", "wandsbek", "harburg"},
    "koln": {"ehrenfeld"},
    "heidelberg": {"bergheim"},
    "dresden": {"neustadt"},
    "karlsruhe": {"oststadt"},
    "leipzig": {"plagwitz"},
    "augsburg": {"hammerschmiede"},
    "dortmund": {"hombruch"},
}


def has_house_number(street: str) -> bool:
    return bool(re.search(r"[A-Za-zÄÖÜäöüß]", street or "") and re.search(r"(?:^|\s)\d", street or ""))


def same_city(refresh, hq_city: str, other: str | None) -> bool:
    if refresh.cities_match(hq_city, other):
        return True
    left = re.sub(r"\ba\b", "am", refresh.fold_place((hq_city or "").split(",")[0]))
    right = re.sub(r"\ba\b", "am", refresh.fold_place(other or ""))
    if not left or not right:
        return False
    return left == right or left.startswith(right + " ") or right.startswith(left + " ")


def inside_hauptsitz(refresh, hq_city: str, place: dict) -> bool:
    if same_city(refresh, hq_city, place.get("city")) or same_city(refresh, hq_city, place.get("district")):
        return True
    city = refresh.fold_place((hq_city or "").split(",")[0])
    district = refresh.fold_place(place.get("district") or "")
    return district in BOROUGHS.get(city, set())


def choose_place(refresh, company_name: str, hq_city: str, places: list[dict]) -> dict | None:
    """Keep a full in-city address. Prefer a matching place name when one exists."""
    candidates = [
        place
        for place in places
        if inside_hauptsitz(refresh, hq_city, place)
        and has_house_number(place.get("street") or "")
        and place.get("latitude") is not None
        and place.get("postal")
    ]
    for place in candidates:
        if names_align(refresh, company_name, place["name"]):
            return place
    return candidates[0] if candidates else None


def place_locality(place: dict) -> str | None:
    city = (place.get("city") or "").strip()
    if city:
        return city
    district = (place.get("district") or "").strip()
    postal = place.get("postal") or ""
    if district == "Oststadt" and postal == "76131":
        return "Karlsruhe"
    if district == "Hombruch" and postal == "44227":
        return "Dortmund"
    return district or None


def choose_named_elsewhere(refresh, company_name: str, hq_city: str, places: list[dict]) -> dict | None:
    """A full address that names the company, outside the Hauptsitz city."""
    for place in places:
        if inside_hauptsitz(refresh, hq_city, place):
            continue
        if not has_house_number(place.get("street") or "") or place.get("latitude") is None or not place.get("postal"):
            continue
        if not names_align(refresh, company_name, place["name"]):
            continue
        if not place_locality(place):
            continue
        return place
    return None


def load_cache() -> dict:
    if CACHE.exists():
        return json.loads(CACHE.read_text())
    return {}


def save_cache(cache: dict) -> None:
    CACHE.parent.mkdir(parents=True, exist_ok=True)
    CACHE.write_text(json.dumps(cache, ensure_ascii=False))


def main() -> None:
    refresh = load_refresh()
    path = ROOT / "data" / "portfolio.json"
    payload = json.loads(path.read_text())
    companies = payload["companies"]
    if len(companies) != 542:
        raise SystemExit(f"expected 542 companies, found {len(companies)}")
    cache = load_cache()
    before = sum(1 for company in companies if (company.get("pin") or {}).get("source") == "street")

    def checkpoint() -> None:
        payload["photoPolicy"] = "none"
        path.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n")
        save_cache(cache)

    targets = [
        company
        for company in companies
        if company.get("streetMissing") and company.get("pin") and company.get("hqCity") and company.get("bundesland") != "INT"
    ]
    print(f"targets {len(targets)}", flush=True)
    for index, company in enumerate(targets, start=1):
        city = company["hqCity"].split(",")[0].strip()
        query = f"{company['name']} {city}"
        cached = cache.get(query)
        if cached is not None and cached.get("places") is not None:
            chosen = choose_place(refresh, company["name"], company["hqCity"], cached["places"])
            if chosen is None:
                chosen = choose_named_elsewhere(refresh, company["name"], company["hqCity"], cached["places"])
            cached["chosen"] = chosen
            cache[query] = cached
        elif cached is None:
            places = None
            for attempt in range(3):
                try:
                    data = fetch_maps(query)
                    places = collect_places(data) if data is not None else []
                    break
                except Exception as error:  # noqa: BLE001
                    print(f"maps fail {query}: {error}", flush=True)
                    time.sleep(1.5 * (attempt + 1))
            if places is None:
                places = []
            chosen = choose_place(refresh, company["name"], company["hqCity"], places)
            if chosen is None:
                chosen = choose_named_elsewhere(refresh, company["name"], company["hqCity"], places)
            cache[query] = {"places": places, "chosen": chosen}
            if index % 10 == 0:
                save_cache(cache)
            time.sleep(0.35)
        else:
            chosen = cached.get("chosen")
        if chosen:
            address_city = None if inside_hauptsitz(refresh, company["hqCity"], chosen) else place_locality(chosen)
            refresh.apply_street(
                company,
                chosen["street"],
                chosen["postal"],
                {"latitude": chosen["latitude"], "longitude": chosen["longitude"]},
                address_city=address_city,
            )
            where = address_city or company["hqCity"]
            print(f"pin {company['name']}: {chosen['street']}, {chosen['postal']} {where} ({chosen['name']})", flush=True)
        if index % 25 == 0:
            checkpoint()
            print(f"maps {index}/{len(targets)}", flush=True)
    checkpoint()
    after = sum(1 for company in companies if (company.get("pin") or {}).get("source") == "street")
    missing = sum(1 for company in companies if company.get("streetMissing"))
    print(f"street_pins {before} -> {after} street_missing={missing} companies={len(companies)}")


if __name__ == "__main__":
    main()
