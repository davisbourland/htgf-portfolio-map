#!/usr/bin/env python3
"""Resolve company streets with Impressum first, LinkedIn only when Google agrees.

Decision tree
-------------
1. Prefer the Impressum / imprint postal address from the company website.
2. If Google Maps lists *this company* at that Impressum address → keep Impressum.
3. If Impressum does **not** match a Google company listing → check LinkedIn.
4. If LinkedIn's street matches a Google company listing for this company → use LinkedIn.
5. If LinkedIn also does not match Google → keep Impressum.

LinkedIn is a backup only. A bare building pin on Google (no company place card)
does not count as a listing match.
"""

from __future__ import annotations

import argparse
import importlib.util
import json
import re
import time
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PORTFOLIO = ROOT / "data" / "portfolio.json"
SEED = ROOT / "data" / "linkedin-company-urls.json"
CACHE = ROOT / "data" / ".cache" / "address-decision-audit"
REPORT = ROOT / "data" / "address-decision-audit.json"
MAPS = ROOT / "scripts" / "maps-streets.py"
REFRESH = ROOT / "scripts" / "refresh-portfolio.py"

UA_WEB = "HTGFPortfolioMap/1.0 (address-decision-audit)"
UA_MAPS = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36"

LINKEDIN_RE = re.compile(
    r"https?://(?:www\.|[a-z]{2}\.)?linkedin\.com/company/([a-zA-Z0-9\-_%]+)/?",
    re.I,
)
STREET_RE = re.compile(r'"streetAddress"\s*:\s*"([^"\\]+)"')
LOCALITY_RE = re.compile(r'"addressLocality"\s*:\s*"([^"\\]+)"')
REGION_RE = re.compile(r'"addressRegion"\s*:\s*"([^"\\]+)"')
POSTAL_RE = re.compile(r'"postalCode"\s*:\s*"([^"\\]+)"')
COUNTRY_RE = re.compile(r'"addressCountry"\s*:\s*"([^"\\]+)"')


def load_module(path: Path, name: str):
    spec = importlib.util.spec_from_file_location(name, path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


maps = load_module(MAPS, "maps_streets")
refresh = load_module(REFRESH, "refresh_portfolio")


def cache_path(*parts: str) -> Path:
    path = CACHE.joinpath(*parts)
    path.parent.mkdir(parents=True, exist_ok=True)
    return path


def fetch_text(url: str, headers: dict | None = None, timeout: int = 20) -> str | None:
    req = urllib.request.Request(
        url,
        headers=headers
        or {
            "User-Agent": UA_WEB,
            "Accept-Language": "de,en;q=0.8",
            "Accept": "text/html,application/xhtml+xml",
        },
    )
    try:
        with urllib.request.urlopen(req, timeout=timeout) as response:
            return response.read().decode("utf-8", errors="ignore")
    except Exception as error:  # noqa: BLE001
        print(f"fetch fail {url}: {error}", flush=True)
        return None


def strip_unit_suffix(value: str | None) -> str:
    """Drop floor / suite noise so Charlottenstraße 4, 12th Floor ≈ Charlottenstraße 4."""
    if not value:
        return ""
    text = value.strip()
    text = re.split(
        r",|\(|\b(?:floor|etage|stock|og|suite|unit|raum|room|c/?o)\b",
        text,
        maxsplit=1,
        flags=re.I,
    )[0]
    return text.strip(" ,")


def fold(value: str | None) -> str:
    if not value:
        return ""
    text = strip_unit_suffix(value).casefold()
    for src, dst in (
        ("ä", "ae"),
        ("ö", "oe"),
        ("ü", "ue"),
        ("ß", "ss"),
        ("straße", "strasse"),
        ("strasse", "strasse"),
        ("str.", "strasse"),
        ("str ", "strasse "),
    ):
        text = text.replace(src, dst)
    text = re.sub(r"[^a-z0-9]+", " ", text)
    return re.sub(r"\s+", " ", text).strip()


def streets_match(a: str | None, b: str | None) -> bool:
    fa, fb = fold(a), fold(b)
    if not fa or not fb:
        return False
    return fa == fb or fa.replace(" ", "") == fb.replace(" ", "")


def normalize_linkedin_slug(slug: str) -> str | None:
    slug = urllib.parse.unquote(slug).strip("/").lower().split("?")[0].split("#")[0]
    if not slug or slug in {"login", "signup", "school", "showcase", "in"}:
        return None
    if not re.fullmatch(r"[a-z0-9][a-z0-9\-_%]{0,80}", slug):
        return None
    return slug


def load_seed_urls() -> dict[str, str]:
    if not SEED.exists():
        return {}
    out: dict[str, str] = {}
    for slug, url in json.loads(SEED.read_text()).items():
        if not isinstance(url, str):
            continue
        match = LINKEDIN_RE.search(url)
        if not match:
            continue
        company = normalize_linkedin_slug(match.group(1))
        if company:
            out[slug] = f"https://www.linkedin.com/company/{company}/"
    return out


def format_address(address: dict | None) -> str | None:
    if not address:
        return None
    street = (address.get("street") or "").strip()
    postal = (address.get("postalCode") or address.get("postal") or "").strip()
    city = (address.get("city") or "").strip()
    country = (address.get("country") or "").strip()
    if len(country) == 2:
        country = {
            "DE": "Germany",
            "AT": "Austria",
            "CH": "Switzerland",
            "NL": "Netherlands",
            "FR": "France",
            "BE": "Belgium",
            "DK": "Denmark",
            "GB": "United Kingdom",
            "UK": "United Kingdom",
            "US": "United States",
        }.get(country.upper(), country)
    if not street:
        return None
    line = ", ".join(part for part in ([street, " ".join(p for p in (postal, city) if p).strip(), country]) if part)
    return line or None


def extract_impressum_address(slug: str, website: str) -> dict | None:
    """Pull the best postal address from the company site + Impressum page."""
    path = cache_path("impressum", f"{slug}.json")
    if path.exists():
        cached = json.loads(path.read_text())
        return cached.get("address")

    address = None
    if website and not website.lower().startswith(("mailto:", "tel:")):
        try:
            site = refresh.enrich_website(slug, website)
            offices = site.get("offices") or []
            for office in offices:
                if office.get("street") and office.get("postalCode"):
                    address = {
                        "street": strip_unit_suffix(office.get("street")) or office.get("street"),
                        "postalCode": office.get("postalCode"),
                        "city": office.get("city"),
                        "country": office.get("country") or "Germany",
                        "source": "impressum",
                    }
                    break
        except Exception as error:  # noqa: BLE001
            print(f"impressum fail {slug}: {error}", flush=True)

    path.write_text(json.dumps({"website": website, "address": address}, ensure_ascii=False, indent=2))
    return address


def parse_linkedin_address(html: str) -> dict | None:
    streets = STREET_RE.findall(html)
    localities = LOCALITY_RE.findall(html)
    regions = REGION_RE.findall(html)
    postals = POSTAL_RE.findall(html)
    countries = COUNTRY_RE.findall(html)
    if not streets:
        return None
    return {
        "street": streets[0].strip(),
        "city": localities[0].strip() if localities else None,
        "region": regions[0].strip() if regions else None,
        "postalCode": postals[0].strip() if postals else None,
        "country": countries[0].strip() if countries else None,
        "source": "linkedin",
    }


def fetch_linkedin_address(linkedin_url: str) -> dict | None:
    slug = linkedin_url.rstrip("/").rsplit("/", 1)[-1].lower()
    path = cache_path("linkedin", f"{slug}.json")
    if path.exists():
        return json.loads(path.read_text()).get("address")

    html = fetch_text(linkedin_url)
    time.sleep(1.0)
    address = parse_linkedin_address(html or "")
    path.write_text(
        json.dumps({"url": linkedin_url, "address": address}, ensure_ascii=False, indent=2)
    )
    return address


def discover_linkedin(slug: str, website: str, seed: dict[str, str]) -> str | None:
    if slug in seed:
        return seed[slug]
    if website and "linkedin.com/company/" in website.lower():
        match = LINKEDIN_RE.search(website)
        if match:
            company = normalize_linkedin_slug(match.group(1))
            if company:
                return f"https://www.linkedin.com/company/{company}/"
    if not website or website.lower().startswith(("mailto:", "tel:")):
        return None

    key = re.sub(r"[^a-z0-9]+", "-", website.lower()).strip("-")[:80] or "site"
    path = cache_path("sites", f"{key}.json")
    if path.exists():
        return json.loads(path.read_text()).get("linkedin")

    linkedin = None
    html = fetch_text(website)
    time.sleep(0.3)
    if html:
        match = LINKEDIN_RE.search(html)
        if match:
            company = normalize_linkedin_slug(match.group(1))
            if company:
                linkedin = f"https://www.linkedin.com/company/{company}/"
        if not linkedin:
            for href in re.findall(r'href=["\']([^"\']+)["\']', html, re.I):
                label = href.lower()
                if any(token in label for token in ("impressum", "imprint", "legal")):
                    legal = fetch_text(urllib.parse.urljoin(website, href))
                    time.sleep(0.25)
                    if legal:
                        match = LINKEDIN_RE.search(legal)
                        if match:
                            company = normalize_linkedin_slug(match.group(1))
                            if company:
                                linkedin = f"https://www.linkedin.com/company/{company}/"
                                break
    path.write_text(json.dumps({"website": website, "linkedin": linkedin}, ensure_ascii=False, indent=2))
    return linkedin


def google_company_listing_at(company_name: str, address: dict) -> dict:
    """True when Google Maps has a company place card at this street."""
    line = format_address(address)
    result = {
        "query": None,
        "matched": False,
        "placeName": None,
        "placeStreet": None,
        "placePostal": None,
        "reason": "no_address",
    }
    if not line:
        return result

    query = f"{company_name}, {line}"
    result["query"] = query
    key = re.sub(r"[^a-z0-9]+", "-", fold(query))[:120] or "query"
    path = cache_path("maps", f"{key}.json")
    if path.exists():
        return json.loads(path.read_text())

    try:
        payload = maps.fetch_maps(query)
        time.sleep(0.8)
    except Exception as error:  # noqa: BLE001
        result["reason"] = f"maps_error:{error}"
        path.write_text(json.dumps(result, ensure_ascii=False, indent=2))
        return result

    if not payload:
        result["reason"] = "maps_empty"
        path.write_text(json.dumps(result, ensure_ascii=False, indent=2))
        return result

    places = maps.collect_places(payload)
    for place in places:
        if not maps.names_align(refresh, company_name, place.get("name") or ""):
            continue
        if not streets_match(place.get("street"), address.get("street")):
            continue
        postal = (address.get("postalCode") or address.get("postal") or "").strip()
        if postal and place.get("postal") and fold(postal) != fold(place.get("postal")):
            continue
        result.update(
            {
                "matched": True,
                "placeName": place.get("name"),
                "placeStreet": place.get("street"),
                "placePostal": place.get("postal"),
                "reason": "company_place_at_address",
            }
        )
        path.write_text(json.dumps(result, ensure_ascii=False, indent=2))
        return result

    # Name-aligned place exists but not at this street → Impressum/LinkedIn miss.
    named = next((place for place in places if maps.names_align(refresh, company_name, place.get("name") or "")), None)
    if named:
        result.update(
            {
                "matched": False,
                "placeName": named.get("name"),
                "placeStreet": named.get("street"),
                "placePostal": named.get("postal"),
                "reason": "company_place_elsewhere",
            }
        )
    else:
        result["reason"] = "no_company_place"
    path.write_text(json.dumps(result, ensure_ascii=False, indent=2))
    return result


def current_office(company: dict) -> dict:
    offices = company.get("offices") or []
    return next((office for office in offices if office.get("role") == "hq"), None) or (
        offices[0] if offices else {}
    )


def geocode(address: dict) -> dict | None:
    street = address.get("street")
    postal = address.get("postalCode") or address.get("postal")
    city = address.get("city")
    if not street or not postal or not city:
        return None
    point = refresh.geocode_full_address(street, postal, city)
    if point:
        return point
    # Non-DE fallback via free-form Nominatim.
    line = format_address(address)
    if not line:
        return None
    hits = refresh.nominatim_many(line) if hasattr(refresh, "nominatim_many") else []
    if not hits:
        params = urllib.parse.urlencode({"format": "jsonv2", "limit": 1, "q": line})
        time.sleep(1.1)
        raw = fetch_text(
            f"https://nominatim.openstreetmap.org/search?{params}",
            headers={"User-Agent": UA_WEB},
        )
        if not raw:
            return None
        try:
            hits = json.loads(raw)
        except json.JSONDecodeError:
            return None
    if not hits:
        return None
    hit = hits[0]
    return {"latitude": float(hit["lat"]), "longitude": float(hit["lon"])}


def apply_address(company: dict, address: dict, point: dict) -> None:
    offices = list(company.get("offices") or [])
    hq = next((office for office in offices if office.get("role") == "hq"), None)
    if hq is None:
        hq = {"role": "hq"}
        offices.insert(0, hq)
    country = address.get("country") or hq.get("country") or "Germany"
    if len(str(country)) == 2:
        country = {
            "DE": "Germany",
            "AT": "Austria",
            "CH": "Switzerland",
        }.get(str(country).upper(), country)
    hq["street"] = address["street"]
    hq["postalCode"] = address.get("postalCode") or address.get("postal")
    hq["city"] = address.get("city") or company.get("hqCity")
    hq["country"] = country
    hq["latitude"] = point["latitude"]
    hq["longitude"] = point["longitude"]
    company["offices"] = offices
    company["streetMissing"] = False
    company["pin"] = {
        "latitude": point["latitude"],
        "longitude": point["longitude"],
        "source": "street",
    }


def decide(company: dict, seed: dict[str, str]) -> dict:
    office = current_office(company)
    current = {
        "street": office.get("street"),
        "postalCode": office.get("postalCode"),
        "city": office.get("city") or company.get("hqCity"),
        "country": office.get("country"),
    }
    impressum = extract_impressum_address(company["slug"], company.get("website") or "")
    linkedin_url = discover_linkedin(company["slug"], company.get("website") or "", seed)
    linkedin = fetch_linkedin_address(linkedin_url) if linkedin_url else None

    row = {
        "slug": company["slug"],
        "name": company["name"],
        "website": company.get("website"),
        "current": current,
        "impressum": impressum,
        "linkedinUrl": linkedin_url,
        "linkedin": linkedin,
        "googleAtImpressum": None,
        "googleAtLinkedin": None,
        "chosenSource": "impressum",
        "chosen": impressum,
        "reason": "default_impressum",
    }

    # No Impressum street → keep current portfolio street; LinkedIn only if Google agrees.
    if not impressum or not impressum.get("street"):
        row["chosenSource"] = "current" if current.get("street") else "none"
        row["chosen"] = current if current.get("street") else None
        row["reason"] = "no_impressum_street"
        if linkedin and linkedin.get("street") and linkedin.get("postalCode"):
            google_li = google_company_listing_at(company["name"], linkedin)
            row["googleAtLinkedin"] = google_li
            if google_li.get("matched"):
                row["chosenSource"] = "linkedin"
                row["chosen"] = linkedin
                row["reason"] = "no_impressum_linkedin_matches_google"
        return row

    google_im = google_company_listing_at(company["name"], impressum)
    row["googleAtImpressum"] = google_im
    if google_im.get("matched"):
        row["chosenSource"] = "impressum"
        row["chosen"] = impressum
        row["reason"] = "impressum_matches_google"
        return row

    # Impressum does not match a Google company listing → consult LinkedIn.
    if linkedin and linkedin.get("street") and linkedin.get("postalCode"):
        google_li = google_company_listing_at(company["name"], linkedin)
        row["googleAtLinkedin"] = google_li
        if google_li.get("matched"):
            row["chosenSource"] = "linkedin"
            row["chosen"] = linkedin
            row["reason"] = "linkedin_matches_google"
            return row
        row["chosenSource"] = "impressum"
        row["chosen"] = impressum
        row["reason"] = "linkedin_also_no_google_keep_impressum"
        return row

    row["chosenSource"] = "impressum"
    row["chosen"] = impressum
    row["reason"] = "impressum_no_google_no_linkedin"
    return row


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--limit", type=int, default=0)
    parser.add_argument("--slugs", default="")
    parser.add_argument("--apply", action="store_true", help="Write chosen streets into portfolio.json")
    args = parser.parse_args()

    data = json.loads(PORTFOLIO.read_text())
    companies = data["companies"]
    seed = load_seed_urls()
    if args.slugs:
        wanted = {slug.strip() for slug in args.slugs.split(",") if slug.strip()}
        companies = [company for company in companies if company["slug"] in wanted]
    elif args.limit:
        companies = companies[: args.limit]

    rows = []
    for index, company in enumerate(companies, start=1):
        row = decide(company, seed)
        rows.append(row)
        print(
            f"{index}/{len(companies)} {company['name']}: {row['chosenSource']} ({row['reason']})",
            flush=True,
        )

    summary = {
        "total": len(rows),
        "impressum": sum(1 for row in rows if row["chosenSource"] == "impressum"),
        "linkedin": sum(1 for row in rows if row["chosenSource"] == "linkedin"),
        "current": sum(1 for row in rows if row["chosenSource"] == "current"),
        "none": sum(1 for row in rows if row["chosenSource"] == "none"),
        "wouldChange": 0,
    }
    for row in rows:
        chosen = row.get("chosen") or {}
        current = row.get("current") or {}
        if chosen.get("street") and not streets_match(chosen.get("street"), current.get("street")):
            summary["wouldChange"] += 1

    report = {"summary": summary, "decisionTree": [
        "1. Prefer Impressum",
        "2. If Impressum matches Google company listing → Impressum",
        "3. Else check LinkedIn",
        "4. If LinkedIn matches Google company listing → LinkedIn",
        "5. Else keep Impressum",
    ], "rows": rows}
    REPORT.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n")
    print(json.dumps(summary, indent=2), flush=True)

    if not args.apply:
        return

    by_slug = {company["slug"]: company for company in data["companies"]}
    applied = 0
    for row in rows:
        chosen = row.get("chosen")
        if not chosen or not chosen.get("street") or not (chosen.get("postalCode") or chosen.get("postal")):
            continue
        current = row.get("current") or {}
        if streets_match(chosen.get("street"), current.get("street")) and fold(
            chosen.get("postalCode") or chosen.get("postal")
        ) == fold(current.get("postalCode")):
            continue
        point = geocode(chosen)
        if not point:
            print(f"skip {row['name']}: geocode failed", flush=True)
            continue
        apply_address(by_slug[row["slug"]], chosen, point)
        applied += 1
        print(
            f"apply {row['name']} via {row['chosenSource']}: "
            f"{chosen.get('street')}, {chosen.get('postalCode') or chosen.get('postal')} {chosen.get('city')}",
            flush=True,
        )

    if applied:
        PORTFOLIO.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n")
    print(f"applied={applied}", flush=True)


if __name__ == "__main__":
    main()
