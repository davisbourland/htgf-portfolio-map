#!/usr/bin/env python3
"""Refresh the HTGF portfolio dataset. Manual only — do not schedule this.

Usage:
  python3 scripts/refresh-portfolio.py

Optional:
  pip install -r scripts/requirements.txt

Reads data/coordinate-overrides.json when present. A slug entry
{"latitude": 52.52, "longitude": 13.405} is the pin, and it wins over
geocoding so hand fixes survive the next refresh.

Writes data/portfolio.json and data/unpinned-companies.md.
The company list is the HTGF portfolio pages. The Portfoliomatrix PDF
fills fields on those companies and does not add rows of its own.
Headquarters are the Hauptsitz on the HTGF company page. That city is
not replaced by the company website or the PDF. A pin is that place
when it is in Germany.
"""

from __future__ import annotations

import json
import re
import ssl
import time
import unicodedata
import urllib.error
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed
from html import unescape
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "data"
CACHE = Path("/tmp/htgf-cache")
OVERRIDES_PATH = DATA / "coordinate-overrides.json"
OUT_JSON = DATA / "portfolio.json"
OUT_UNPINNED = DATA / "unpinned-companies.md"

PORTFOLIO_URL = "https://www.htgf.de/portfolio/"
PDF_URL = "https://www.htgf.de/wp-content/uploads/2024/06/Portfoliomatrix.pdf"
API_URL = "https://www.htgf.de/wp-json/htgf/v1/mq_portfolio"
NOMINATIM = "https://nominatim.openstreetmap.org/search"

UA_HTGF = "htgf-portfolio-map/1.0 (manual portfolio refresh)"
UA_WEB = (
    "Mozilla/5.0 (compatible; HTGFPortfolioMap/1.0; +https://www.htgf.de/portfolio/)"
)

BUNDESLAND = {
    "BW": "Baden-Württemberg",
    "BY": "Bayern",
    "BE": "Berlin",
    "BB": "Brandenburg",
    "HB": "Bremen",
    "HH": "Hamburg",
    "HE": "Hessen",
    "MV": "Mecklenburg-Vorpommern",
    "NI": "Niedersachsen",
    "NW": "Nordrhein-Westfalen",
    "RP": "Rheinland-Pfalz",
    "SL": "Saarland",
    "SN": "Sachsen",
    "ST": "Sachsen-Anhalt",
    "SH": "Schleswig-Holstein",
    "TH": "Thüringen",
    "INT": "International",
}

# Nominatim state names that should count as the same Bundesland.
STATE_ALIASES = {
    "BW": ["baden-württemberg", "baden-wurttemberg", "baden württemberg"],
    "BY": ["bayern", "bavaria", "freistaat bayern"],
    "BE": ["berlin"],
    "BB": ["brandenburg"],
    "HB": ["bremen", "freie hansestadt bremen"],
    "HH": ["hamburg", "freie und hansestadt hamburg"],
    "HE": ["hessen", "hesse"],
    "MV": ["mecklenburg-vorpommern", "mecklenburg vorpommern"],
    "NI": ["niedersachsen", "lower saxony"],
    "NW": ["nordrhein-westfalen", "north rhine-westphalia", "nrw"],
    "RP": ["rheinland-pfalz", "rhineland-palatinate"],
    "SL": ["saarland"],
    "SN": ["sachsen", "saxony", "freistaat sachsen"],
    "ST": ["sachsen-anhalt", "saxony-anhalt"],
    "SH": ["schleswig-holstein"],
    "TH": ["thüringen", "thuringen", "thuringia", "freistaat thüringen"],
}

SECTORS = {
    "33170": "Agritech & Food",
    "33169": "Chemistry & Industrial Biotech",
    "33166": "Climate Tech",
    "33165": "Deep Tech",
    "33171": "Diagnostics & R&D Tools",
    "33168": "Digital Health",
    "33131": "Digital Tech",
    "33167": "Industrial Tech",
    "33143": "MedTech",
    "33172": "Pharmaceuticals",
}

FOCUS = {
    "33206": "Advanced Materials",
    "33245": "Aesthetics",
    "33187": "Agritech",
    "33244": "AI Infrastructure",
    "33192": "Business Software",
    "33238": "Carbon Capture & Utilization",
    "33200": "Cardiac Devices",
    "33240": "Cardiology",
    "33205": "Circular Economy",
    "33185": "ClimateTech & Energy Software",
    "33267": "Construction",
    "33174": "ConsumerTech",
    "33236": "Cyber Security",
    "33193": "Data Analytics",
    "33196": "Defense Tech",
    "33237": "Developer Tools",
    "33190": "Diagnostics",
    "33201": "Digital Therapeutics",
    "33209": "Drug Delivery",
    "33242": "EdTech",
    "33232": "Emergency care",
    "33252": "Endoscopy",
    "33186": "Energy Generation",
    "33199": "Energy Storage",
    "33268": "Financial Services",
    "33132": "Fintech",
    "33239": "Food",
    "33203": "Future of Work",
    "33249": "Gastrointestinal",
    "33254": "Gene Therapy",
    "33230": "GovTech",
    "33184": "Green Chemicals",
    "33182": "Healthcare IT / Infrastructure",
    "33198": "Hearing Loss",
    "33234": "Imaging & Navigation",
    "33176": "Immunology",
    "33247": "Industrial Biotech",
    "33189": "Industrial Software",
    "33251": "Infectious diseases",
    "33243": "InfraTech",
    "33207": "InsurTech",
    "33181": "Marketing",
    "33248": "Metabolic Diseases",
    "33177": "Mobility & Logistics",
    "33225": "Neurology",
    "33224": "Neuromodulation",
    "33210": "New Materials",
    "33202": "New Space",
    "33144": "Oncology",
    "33175": "Optics/Photonics",
    "33241": "Orthopedics",
    "33211": "Other",
    "33195": "Pain",
    "33233": "Patient monitoring",
    "33235": "Performance Materials",
    "33180": "Productivity Tools",
    "33223": "PropTech / Contruction Tech",
    "33183": "Quantum",
    "33191": "R&D Tools",
    "33204": "RegTech / LegalTech",
    "33253": "Regulatory",
    "33197": "Rehabilitation",
    "33246": "Rejuventation",
    "33173": "Retail / e-Commerce",
    "33178": "Robotics & Automation",
    "33226": "Semiconductors",
    "33179": "Sensor Tech",
    "33188": "Sensor Technology & Digital Chemistry",
    "33208": "Sustainable Raw Materials",
    "33194": "Vertical OS",
    "33297": "vertikal OS",
}

STAGE_RANK = {
    "pre-seed": 0,
    "seed": 1,
    "series-a": 2,
    "series-b": 3,
    "series-c": 4,
    "series-d": 5,
    "series-e": 6,
    "series-f": 7,
}

STATUS_MAP = {"active": "active", "exit": "exited", "exited": "exited", "ipo": "ipo"}

ctx = ssl.create_default_context()


def fetch(url: str, method: str = "GET", data: bytes | None = None, headers: dict | None = None, timeout: int = 30) -> bytes:
    req = urllib.request.Request(url, data=data, method=method, headers=headers or {})
    with urllib.request.urlopen(req, timeout=timeout, context=ctx) as response:
        return response.read()


def fetch_text(url: str, **kwargs) -> str:
    raw = fetch(url, **kwargs)
    return raw.decode("utf-8", errors="replace")


def clean_text(value: str) -> str:
    value = unescape(value)
    value = re.sub(r"<[^>]+>", " ", value)
    value = value.replace("\xa0", " ")
    value = re.sub(r"\s+", " ", value).strip()
    return value


def clean_city(value: str | None) -> str | None:
    if not value:
        return None
    value = unescape(value)
    value = unicodedata.normalize("NFC", value)
    value = value.split("/")[0].split("|")[0].split("(")[0]
    value = re.sub(r"\s+", " ", value).strip(" ,;-")
    value = re.sub(r",?\s*(germany|deutschland)$", "", value, flags=re.I).strip(" ,;")
    if not value or len(value) > 48:
        return None
    return value


def slugify(name: str) -> str:
    folded = unicodedata.normalize("NFKD", name)
    folded = "".join(ch for ch in folded if not unicodedata.combining(ch))
    folded = folded.lower()
    folded = re.sub(r"[^a-z0-9]+", "-", folded).strip("-")
    return folded or "company"


def norm_name(name: str) -> str:
    text = unicodedata.normalize("NFKD", name).encode("ascii", "ignore").decode("ascii")
    text = text.lower().replace("&", " and ")
    text = re.sub(r"\b(gmbh|ag|se|ug|inc|ltd|llc|co|kg|mbh|holding|group|technologies|technology|labs|lab)\b", " ", text)
    text = re.sub(r"[^a-z0-9]+", " ", text)
    return re.sub(r"\s+", " ", text).strip()


def ids_to_labels(raw: str, table: dict[str, str]) -> list[str]:
    labels = []
    for part in raw.split(","):
        part = part.strip()
        if part and part in table and table[part] not in labels:
            labels.append(table[part])
    return labels


def parse_cards(html: str) -> list[dict]:
    parts = re.split(r'<div class="htgf-card htgf-portfolio-card', html)
    cards = []
    for part in parts[1:]:
        attr, _, rest = part.partition(">")
        status_raw = re.search(r'data-status="([^"]*)"', attr)
        location = re.search(r'data-location="([^"]*)"', attr)
        sectors = re.search(r'data-sectors25="([^"]*)"', attr)
        focus = re.search(r'data-focus_area="([^"]*)"', attr)
        year = re.search(r'data-year="([^"]*)"', attr)
        img = re.search(r'<img[^>]+src="([^"]+)"', rest)
        h3s = [clean_text(item) for item in re.findall(r"<h3[^>]*>([\s\S]*?)</h3>", rest)]
        h3s = [item for item in h3s if item]
        link = re.search(r'href="(https://www\.htgf\.de[^"]*htgffamily/[^"]+)"', rest)
        name = h3s[0] if h3s else ""
        short = ""
        for candidate in h3s[1:]:
            if candidate and candidate != name:
                short = candidate
                break
        statuses = []
        if status_raw:
            for token in status_raw.group(1).split(","):
                mapped = STATUS_MAP.get(token.strip().lower())
                if mapped and mapped not in statuses:
                    statuses.append(mapped)
        href = unescape(link.group(1)) if link else ""
        href = href.split("?")[0]
        slug_match = re.search(r"htgffamily/([^/]+)/?", href)
        slug = slug_match.group(1) if slug_match else slugify(name)
        sector_labels = ids_to_labels(sectors.group(1) if sectors else "", SECTORS)
        focus_labels = ids_to_labels(focus.group(1) if focus else "", FOCUS)
        taxonomy = [
            clean_text(item)
            for item in re.findall(r'htgf-block-list-posts__taxonomy">([^<]+)', rest)
        ]
        for label in taxonomy:
            if label and label not in sector_labels and label not in focus_labels:
                sector_labels.append(label)
        cards.append(
            {
                "slug": slug,
                "name": name,
                "status": statuses[0] if statuses else "active",
                "bundesland": (location.group(1).strip() if location else "") or None,
                "sectors": sector_labels + [item for item in focus_labels if item not in sector_labels],
                "investedSince": int(year.group(1)) if year and year.group(1).isdigit() else None,
                "short": short,
                "logoUrl": unescape(img.group(1)) if img else None,
                "htgfUrl": href.replace("/en/portfolio/", "/portfolio/"),
            }
        )
    return [card for card in cards if card["name"] and card["slug"]]


def load_cards(lang: str) -> list[dict]:
    cache_path = CACHE / f"cards-{lang}.json"
    if cache_path.exists():
        return json.loads(cache_path.read_text())
    seen: dict[str, dict] = {}
    offset = 0
    page_size = 80
    while True:
        body = json.dumps(
            {
                "posts_per_page": page_size,
                "offset": offset,
                "lang": lang,
                "searchterm": "",
                "orderby": "title",
                "order": "ASC",
                "meta_key": "",
            }
        ).encode()
        html = ""
        for attempt in range(4):
            try:
                payload = json.loads(
                    fetch_text(
                        API_URL,
                        method="POST",
                        data=body,
                        headers={
                            "Content-Type": "application/json",
                            "User-Agent": UA_HTGF,
                            "Accept-Language": lang,
                        },
                        timeout=60,
                    )
                )
                html = payload.get("html") or ""
                break
            except Exception as error:  # noqa: BLE001
                print(f"cards {lang} offset {offset} attempt {attempt + 1}: {error}")
                time.sleep(1.5 * (attempt + 1))
        batch = parse_cards(html)
        fresh = [card for card in batch if card["slug"] not in seen]
        for card in batch:
            seen[card["slug"]] = card
        print(f"cards {lang} offset {offset}: batch {len(batch)} unique {len(seen)}")
        if not fresh:
            break
        offset += page_size
        if offset > 2000:
            break
    rows = list(seen.values())
    cache_path.write_text(json.dumps(rows, ensure_ascii=False))
    return rows


def parse_company_page(html: str) -> dict:
    rows = re.findall(r"<tr>\s*<td>([^<]+)</td>\s*<td[^>]*>([\s\S]*?)</td>", html)
    facts = {clean_text(key): clean_text(value) for key, value in rows}
    hq = facts.get("Hauptsitz") or facts.get("Headquarters") or facts.get("Sitz") or ""
    invested = facts.get("Investiert seit") or facts.get("Invested since") or ""
    info = ""
    match = re.search(
        r'id="company-info"([\s\S]*?)id="portfolio-talk-to-the-manager"',
        html,
    )
    if match:
        info = match.group(1)
    paragraphs = [clean_text(item) for item in re.findall(r"<p[^>]*>([\s\S]*?)</p>", info)]
    paragraphs = [item for item in paragraphs if item and "YouTube" not in item and "youtube" not in item.lower()]
    description = " ".join(paragraphs).strip()
    website = None
    for href in re.findall(r'<a[^>]+href="(https?://[^"]+)"', info):
        if "htgf.de" not in href and "youtube.com" not in href and "youtu.be" not in href:
            website = unescape(href)
            break
    return {
        "hq": hq or None,
        "investedSince": int(invested) if invested.isdigit() else None,
        "description": description or None,
        "website": website,
    }


def page_url(slug: str, lang: str) -> str:
    if lang == "en":
        return f"https://www.htgf.de/en/portfolio/htgffamily/{slug}/"
    return f"https://www.htgf.de/portfolio/htgffamily/{slug}/"


def load_page(slug: str, lang: str) -> dict:
    path = CACHE / "pages" / f"{slug}.{lang}.json"
    if path.exists():
        return json.loads(path.read_text())
    html_path = CACHE / "pages" / f"{slug}.{lang}.html"
    html = ""
    if html_path.exists():
        html = html_path.read_text(errors="replace")
    else:
        for attempt in range(3):
            try:
                html = fetch_text(
                    page_url(slug, lang),
                    headers={"User-Agent": UA_HTGF, "Accept-Language": lang},
                    timeout=30,
                )
                html_path.write_text(html)
                break
            except Exception as error:  # noqa: BLE001
                if attempt == 2:
                    print(f"page fail {lang} {slug}: {error}")
                else:
                    time.sleep(0.8 * (attempt + 1))
    parsed = parse_company_page(html) if html else {}
    path.write_text(json.dumps(parsed, ensure_ascii=False))
    return parsed


def load_pages(slugs: list[str]) -> dict[str, dict]:
    (CACHE / "pages").mkdir(parents=True, exist_ok=True)
    jobs = [(slug, lang) for slug in slugs for lang in ("de", "en")]
    results: dict[str, dict] = {}
    done = 0
    with ThreadPoolExecutor(max_workers=8) as pool:
        futures = {pool.submit(load_page, slug, lang): (slug, lang) for slug, lang in jobs}
        for future in as_completed(futures):
            slug, lang = futures[future]
            parsed = future.result()
            results.setdefault(slug, {})[lang] = parsed
            done += 1
            if done % 80 == 0 or done == len(jobs):
                print(f"pages {done}/{len(jobs)}")
    return results


def extract_pdf() -> dict[str, dict]:
    pdf_path = CACHE / "Portfoliomatrix.pdf"
    if not pdf_path.exists():
        print("downloading portfolio matrix")
        pdf_path.write_bytes(fetch(PDF_URL, headers={"User-Agent": UA_HTGF}, timeout=60))
    try:
        import pymupdf
    except ImportError as error:
        raise SystemExit("Install pymupdf: pip install -r scripts/requirements.txt") from error

    doc = pymupdf.open(pdf_path)
    companies: dict[str, dict] = {}

    def add_name(name: str, blurb: str | None = None, founded: int | None = None):
        name = re.sub(r"\s+", " ", name).strip(" -|")
        if len(name) < 2 or len(name) > 80:
            return
        lowered = name.lower()
        if lowered in {"the htgf portfolio", "company information", "overview", "pre-seed/seed"}:
            return
        key = norm_name(name)
        if not key or len(key) < 2:
            return
        row = companies.setdefault(key, {"name": name, "blurbs": [], "foundedYear": None})
        if blurb:
            text = re.sub(r"\s+", " ", blurb).strip()
            if text and text not in row["blurbs"]:
                row["blurbs"].append(text)
            year = founded or founded_year_from_text(text)
            if year and not row["foundedYear"]:
                row["foundedYear"] = year

    # Matrix pages list active names. Company-information pages pair a name with a blurb.
    for index, page in enumerate(doc):
        lines = []
        data = page.get_text("dict")
        for block in data["blocks"]:
            if block.get("type") != 0:
                continue
            for line in block["lines"]:
                text = "".join(span["text"] for span in line["spans"]).strip()
                if not text:
                    continue
                size = line["spans"][0]["size"]
                flags = line["spans"][0]["flags"]
                y = line["spans"][0]["bbox"][1]
                lines.append((y, size, flags, text))
        lines.sort()
        if index == 0:
            continue
        # Large section titles and running headers are flags 20 or size >= 20.
        body = [(y, size, flags, text) for y, size, flags, text in lines if flags != 20 and size < 20]
        if not body:
            continue
        # Company information pages use a short name line followed by sentences.
        buffer_name = None
        buffer_blurb: list[str] = []

        def flush():
            nonlocal buffer_name, buffer_blurb
            if buffer_name:
                add_name(buffer_name, " ".join(buffer_blurb))
            buffer_name = None
            buffer_blurb = []

        for _y, _size, _flags, text in body:
            if text in {"|"} or text.startswith("Pre-Seed") or text in {"Early Stage", "Later Stage"}:
                continue
            looks_like_name = (
                len(text) <= 48
                and not text.endswith(".")
                and not text.endswith(",")
                and len(text.split()) <= 6
                and not text[:1].islower()
            )
            if looks_like_name and (buffer_name is None or buffer_blurb):
                flush()
                buffer_name = text
            elif buffer_name:
                buffer_blurb.append(text)
            else:
                add_name(text)
        flush()
    print(f"pdf names {len(companies)}")
    return companies


def founded_year_from_text(text: str) -> int | None:
    patterns = [
        r"(?:founded|gegründet|gegruendet|gründung|gruendung)\D{0,24}((?:19|20)\d{2})",
        r"((?:19|20)\d{2})\s+gegründet",
    ]
    for pattern in patterns:
        match = re.search(pattern, text, re.I)
        if match:
            year = int(match.group(1))
            if 1950 <= year <= 2026:
                return year
    return None


def stage_from_text(text: str) -> str | None:
    found = []
    patterns = [
        (r"pre[-\s]?seed", "pre-seed"),
        (r"\bseed(?:[-\s]?(?:round|runde|stage|finanzierung|funding))\b", "seed"),
        (r"\bseries\s*([a-f])\b", None),
        (r"\bserie\s*([a-f])\b", None),
    ]
    for pattern, label in patterns:
        for match in re.finditer(pattern, text, re.I):
            if label:
                found.append(label)
            else:
                found.append(f"series-{match.group(1).lower()}")
    if not found:
        return None
    return max(found, key=lambda item: STAGE_RANK.get(item, -1))


def strip_tags(html: str) -> str:
    html = re.sub(r"<script[\s\S]*?</script>", " ", html, flags=re.I)
    html = re.sub(r"<style[\s\S]*?</style>", " ", html, flags=re.I)
    html = re.sub(r"<br\s*/?>", "\n", html, flags=re.I)
    html = re.sub(r"</(p|div|li|tr|h\d)>", "\n", html, flags=re.I)
    html = re.sub(r"<[^>]+>", " ", html)
    return unescape(html)


def jsonld_objects(html: str) -> list[dict]:
    objects = []
    for raw in re.findall(
        r'<script[^>]+type="application/ld\+json"[^>]*>([\s\S]*?)</script>',
        html,
        flags=re.I,
    ):
        try:
            parsed = json.loads(raw.strip())
        except json.JSONDecodeError:
            continue
        stack = parsed if isinstance(parsed, list) else [parsed]
        while stack:
            item = stack.pop()
            if isinstance(item, list):
                stack.extend(item)
            elif isinstance(item, dict):
                objects.append(item)
                graph = item.get("@graph")
                if isinstance(graph, list):
                    stack.extend(graph)
    return objects


def address_from_jsonld(node: dict) -> dict | None:
    address = node.get("address")
    if isinstance(address, list):
        address = address[0] if address else None
    if not isinstance(address, dict):
        return None
    street = address.get("streetAddress")
    city = address.get("addressLocality")
    postal = address.get("postalCode")
    country = address.get("addressCountry")
    if isinstance(country, dict):
        country = country.get("name")
    if not (street or city):
        return None
    return {
        "street": clean_text(str(street)) if street else None,
        "postalCode": clean_text(str(postal)) if postal else None,
        "city": clean_text(str(city)) if city else None,
        "country": clean_text(str(country)) if country else None,
    }


def people_from_jsonld(node: dict) -> list[str]:
    names = []
    for key in ("founder", "employee", "member"):
        value = node.get(key)
        if value is None:
            continue
        items = value if isinstance(value, list) else [value]
        for item in items:
            if isinstance(item, str):
                names.append(clean_text(item))
            elif isinstance(item, dict) and item.get("name"):
                names.append(clean_text(str(item["name"])))
    return [name for name in names if looks_like_person(name)]


def looks_like_person(name: str) -> bool:
    if not name or len(name) > 60:
        return False
    if re.search(r"\b(gmbh|ag|inc|ltd|holding|team|group)\b", name, re.I):
        return False
    parts = [part for part in re.split(r"\s+", name) if part]
    if not 2 <= len(parts) <= 4:
        return False
    return all(part[:1].isupper() for part in parts if part[:1].isalpha())


def management_from_text(text: str) -> list[str]:
    names: list[str] = []
    pattern = re.compile(
        r"(?:Geschäftsführer(?:in|n)?|Geschaeftsfuehrer(?:in)?|Geschäftsführung|Geschaeftsfuehrung|"
        r"Managing Directors?|Vorstand(?:svorsitzender)?|CEO|Co-CEOs?)"
        r"\s*[:\-]?\s*([^\n]{3,160})",
        re.I,
    )
    for match in pattern.finditer(text):
        chunk = match.group(1)
        chunk = re.split(r"(?:Registergericht|Handelsregister|USt|VAT|Tel|Phone|E-Mail|Email|http)", chunk)[0]
        pieces = re.split(r",|;| und | & | / ", chunk)
        for piece in pieces:
            piece = re.sub(r"\s+", " ", piece).strip(" .:-")
            piece = re.sub(r"^(?:Dr\.|Prof\.|Dipl\.-?\w+\.?)\s*", "", piece).strip()
            if looks_like_person(piece) and piece not in names:
                names.append(piece)
    return names[:8]


def addresses_from_text(text: str) -> list[dict]:
    found = []
    seen = set()
    pattern = re.compile(
        r"([A-ZÄÖÜ][\wÄÖÜäöüß.\-]*(?:straße|strasse|str\.|weg|platz|allee|ring|damm|ufer|gasse|road|street)\s+\d+\s*[a-zA-Z]?)"
        r"(?:[,\s]+)(\d{5})\s+([A-ZÄÖÜ][A-Za-zÄÖÜäöüß.\- ]{2,40})",
    )
    for match in pattern.finditer(text):
        street, postal, city = (part.strip(" ,") for part in match.groups())
        city = re.split(r"\s{2,}|Germany|Deutschland", city)[0].strip()
        key = (postal, city.lower())
        if key in seen:
            continue
        seen.add(key)
        found.append(
            {
                "street": street,
                "postalCode": postal,
                "city": city,
                "country": "Germany",
            }
        )
    return found[:6]


def enrich_website(slug: str, website: str) -> dict:
    path = CACHE / "sites" / f"{slug}.json"
    if path.exists():
        return json.loads(path.read_text())
    result = {
        "foundedYear": None,
        "stage": None,
        "management": [],
        "offices": [],
        "hqCity": None,
        "description": None,
    }
    if not website:
        path.write_text(json.dumps(result))
        return result
    try:
        html = fetch_text(website, headers={"User-Agent": UA_WEB, "Accept-Language": "de,en"}, timeout=12)
    except Exception:
        path.write_text(json.dumps(result))
        return result
    text = strip_tags(html)
    result["foundedYear"] = founded_year_from_text(text)
    result["stage"] = stage_from_text(text[:8000])
    result["management"] = management_from_text(text)
    offices = addresses_from_text(text)
    for node in jsonld_objects(html):
        types = node.get("@type")
        if isinstance(types, str):
            types = [types]
        types = types or []
        if any(kind in {"Organization", "Corporation", "LocalBusiness"} for kind in types) or node.get("address"):
            if not result["foundedYear"] and node.get("foundingDate"):
                year_match = re.search(r"(19|20)\d{2}", str(node["foundingDate"]))
                if year_match:
                    result["foundedYear"] = int(year_match.group(0))
            for person in people_from_jsonld(node):
                if person not in result["management"]:
                    result["management"].append(person)
            address = address_from_jsonld(node)
            if address:
                offices.insert(0, address)
            if node.get("description") and not result["description"]:
                result["description"] = clean_text(str(node["description"]))[:1200]
    impressum = None
    for href, label in re.findall(r'<a[^>]+href="([^"]+)"[^>]*>([\s\S]*?)</a>', html, flags=re.I):
        label_text = clean_text(label).lower()
        href_l = href.lower()
        if any(token in label_text or token in href_l for token in ("impressum", "imprint", "legal-notice")):
            impressum = urllib.parse.urljoin(website, href)
            break
    if impressum and impressum != website:
        try:
            legal_html = fetch_text(impressum, headers={"User-Agent": UA_WEB}, timeout=12)
            legal_text = strip_tags(legal_html)
            for person in management_from_text(legal_text):
                if person not in result["management"]:
                    result["management"].append(person)
            for office in addresses_from_text(legal_text):
                offices.append(office)
            if not result["foundedYear"]:
                result["foundedYear"] = founded_year_from_text(legal_text)
        except Exception:
            pass
    deduped = []
    seen = set()
    for office in offices:
        key = (
            (office.get("postalCode") or "").lower(),
            (office.get("city") or "").lower(),
            (office.get("street") or "").lower(),
        )
        if key in seen or not (office.get("city") or office.get("street")):
            continue
        seen.add(key)
        deduped.append(office)
    result["offices"] = deduped[:6]
    result["management"] = result["management"][:8]
    if result["offices"]:
        result["hqCity"] = result["offices"][0].get("city")
    path.write_text(json.dumps(result, ensure_ascii=False))
    return result


def load_sites(rows: list[tuple[str, str]]) -> dict[str, dict]:
    (CACHE / "sites").mkdir(parents=True, exist_ok=True)
    results = {}
    done = 0
    with ThreadPoolExecutor(max_workers=8) as pool:
        futures = {pool.submit(enrich_website, slug, website): slug for slug, website in rows}
        for future in as_completed(futures):
            slug = futures[future]
            results[slug] = future.result()
            done += 1
            if done % 40 == 0 or done == len(rows):
                print(f"websites {done}/{len(rows)}")
    return results


def nominatim(query: str) -> dict | None:
    cache_path = CACHE / "geocode.json"
    cache = {}
    if cache_path.exists():
        cache = json.loads(cache_path.read_text())
    if query in cache:
        return cache[query]
    params = urllib.parse.urlencode(
        {
            "format": "jsonv2",
            "limit": 1,
            "addressdetails": 1,
            "q": query,
        }
    )
    time.sleep(1.1)
    try:
        raw = fetch_text(
            f"{NOMINATIM}?{params}",
            headers={"User-Agent": UA_HTGF, "Accept-Language": "de"},
            timeout=20,
        )
        parsed = json.loads(raw)
        hit = parsed[0] if parsed else None
    except Exception as error:  # noqa: BLE001
        print(f"geocode fail {query}: {error}")
        hit = None
    cache[query] = hit
    cache_path.write_text(json.dumps(cache))
    return hit


def point_from_hit(hit: dict | None) -> dict | None:
    if not hit:
        return None
    try:
        lat = float(hit["lat"])
        lng = float(hit["lon"])
    except (KeyError, TypeError, ValueError):
        return None
    if not (-90 <= lat <= 90 and -180 <= lng <= 180):
        return None
    address = hit.get("address") or {}
    return {
        "latitude": round(lat, 6),
        "longitude": round(lng, 6),
        "countryCode": (address.get("country_code") or "").lower(),
        "state": address.get("state") or "",
        "city": address.get("city") or address.get("town") or address.get("village") or address.get("municipality") or "",
        "name": hit.get("name") or "",
        "kind": hit.get("addresstype") or hit.get("type") or "",
    }


LOCALITY_KINDS = {
    "city",
    "town",
    "village",
    "municipality",
    "administrative",
    "hamlet",
    "suburb",
    "borough",
    "quarter",
    "city_district",
    "state",
    "county",
    "locality",
}

# Nominatim returns the English name for some German cities.
CITY_EQUIV = {
    "munich": "munchen",
    "cologne": "koln",
    "nuremberg": "nurnberg",
    "nurnberg": "nurnberg",
    "vienna": "wien",
    "copenhagen": "kopenhagen",
    "kopenhagen": "kopenhagen",
    "geneva": "genf",
    "brussels": "brussel",
    "brussel": "brussel",
    "strasbourg": "strassburg",
    "strassburg": "strassburg",
    "zurich": "zurich",
    "zuerich": "zurich",
    "frankfurt am main": "frankfurt",
}


def fold_place(value: str) -> str:
    text = unicodedata.normalize("NFKD", value or "")
    text = "".join(ch for ch in text if not unicodedata.combining(ch))
    text = text.replace("ß", "ss").lower()
    text = re.sub(r"[^a-z0-9]+", " ", text)
    text = re.sub(r"\s+", " ", text).strip()
    return CITY_EQUIV.get(text, text)


def place_aligns(query: str, value: str) -> bool:
    name = fold_place(value)
    if not query or not name:
        return False
    return query == name or name.startswith(query + " ") or query.startswith(name + " ")


def city_matches(city: str, point: dict) -> bool:
    query = fold_place(re.split(r",", city or "")[0])
    if len(query) < 3:
        return False
    return place_aligns(query, point.get("city") or "") or place_aligns(query, point.get("name") or "")


def accept_headquarters(point: dict | None, city: str | None) -> bool:
    """Pin the Hauptsitz only when the geocoder returned that place in Germany."""
    if not in_germany(point) or not city:
        return False
    kind = point.get("kind") or ""
    if kind not in LOCALITY_KINDS:
        return False
    query = fold_place(re.split(r",", city)[0])
    if not city_matches(city, point):
        return False
    parent = fold_place(point.get("city") or "")
    # A hamlet or shop named like the query, sitting inside a different city, is not the Hauptsitz.
    if parent and not place_aligns(query, parent) and kind in {"hamlet", "suburb", "borough", "quarter", "city_district"}:
        return False
    return True


def state_matches(code: str | None, state: str) -> bool:
    if not code or code == "INT":
        return True
    aliases = STATE_ALIASES.get(code, [])
    folded = state.lower()
    return any(alias in folded for alias in aliases)


def in_germany(point: dict | None) -> bool:
    return bool(point and point.get("countryCode") == "de")


def geocode_place(city: str | None, street: str | None, postal: str | None, bundesland: str | None, country_hint: str | None) -> dict | None:
    city = clean_city(city) or ""
    if not city and not street:
        return None
    state = "" if bundesland in {None, "INT"} else BUNDESLAND.get(bundesland, "")
    queries = []
    if street and postal and city:
        queries.append(f"{street}, {postal} {city}, Germany")
    if city and state:
        queries.append(f"{city}, {state}, Germany")
    if city and bundesland != "INT":
        queries.append(f"{city}, Germany")
        queries.append(f"{city}, Deutschland")
        primary = re.split(r",", city)[0].strip()
        if primary and primary != city:
            if state:
                queries.append(f"{primary}, {state}, Germany")
            queries.append(f"{primary}, Germany")
        # "Strasslach" and "Herzogenrath-Kohlscheid" are the same places under another spelling.
        if "ss" in city.lower():
            queries.append(f"{city.replace('ss', 'ß').replace('SS', 'ß')}, Germany")
        if "-" in primary and bundesland != "INT":
            left = primary.split("-", 1)[0].strip()
            if len(left) >= 4:
                queries.append(f"{left}, Germany")
    elif city:
        queries.append(city)
    seen = set()
    for query in queries:
        if query in seen:
            continue
        seen.add(query)
        point = point_from_hit(nominatim(query))
        if not point:
            continue
        if street and postal:
            if in_germany(point):
                return point
            continue
        if accept_headquarters(point, city):
            return point
    return None


SECTOR_HEADERS = [
    "Agritech & Food",
    "Chemistry & Industrial Biotech",
    "Climate Tech",
    "Deep Tech",
    "Diagnostics & R&D Tools",
    "Digital Health",
    "Digital Tech",
    "Industrial Tech",
    "MedTech",
    "Pharmaceuticals",
]

SECTOR_KEYWORDS = [
    ("MedTech", ["medtech", "medizinprodukt", "medical device", "implant", "chirurg", "katheter", "endoproth", "medizintechnik"]),
    ("Pharmaceuticals", ["pharma", "wirkstoff", "antibody", "antikorper", "impfstoff", "vakzin", "klinisch", "onkolog", "therapeut"]),
    ("Diagnostics & R&D Tools", ["diagnos", "assay", "biomarker", "in vitro"]),
    ("Agritech & Food", ["agri", "landwirtschaft", "saatgut", "veterin", "nutztier", "fur tiere", "tiernahrung", "foodtech"]),
    ("Climate Tech", ["climate", "klima", "energie", "batterie", "solar", "wasserstoff", "erneuerbar", "photovolta", "hydrogen"]),
    ("Deep Tech", ["quantum", "quanten", "photonik", "photonic", "halbleiter", "semiconductor", "laser"]),
    ("Chemistry & Industrial Biotech", ["enzym", "polymer", "fermentation", "biotechnolog", "chemie"]),
    ("Industrial Tech", ["industrie", "industrial", "fertigung", "manufactur", "robot", "automatis", "werkstoff"]),
    ("Digital Health", ["digital health", "e-health", "telemedizin", "gesundheitsapp"]),
    ("Digital Tech", ["software", "saas", "plattform", "platform", "fintech", "cyber", "cloud", "marketplace", "blockchain"]),
]


def guess_sector(text: str) -> str:
    folded = f" {fold_place(text)} "
    best = "Digital Tech"
    best_score = 0
    for header, words in SECTOR_KEYWORDS:
        score = 0
        for word in words:
            token = fold_place(word)
            if not token:
                continue
            if len(token) <= 4:
                hit = f" {token} " in folded
            else:
                hit = token in folded
            if hit:
                score += 1
        if score > best_score:
            best = header
            best_score = score
    return best


def cities_match(hq_city: str | None, other: str | None) -> bool:
    if not hq_city or not other:
        return False
    left = fold_place(hq_city.split(",")[0])
    right = fold_place(other.split(",")[0])
    if not left or not right:
        return False
    return left == right or left.startswith(right + " ") or right.startswith(left + " ")


def full_postal(office: dict, hq_city: str | None) -> tuple[str, str] | None:
    street = re.sub(r"\s+", " ", (office.get("street") or ""))
    street = re.split(r",|\(|\b(?:floor|etage|stock|og)\b", street, maxsplit=1, flags=re.I)[0].strip(" ,")
    postal = re.sub(r"\s+", "", str(office.get("postalCode") or ""))
    city = office.get("city") or ""
    if not street or not re.search(r"\d", street):
        return None
    if re.search(r"\b(postfach|p\.?\s*o\.?\s*box)\b", street, re.I):
        return None
    if not re.fullmatch(r"\d{4,5}", postal):
        return None
    if not cities_match(hq_city, city):
        return None
    return street, postal


def hit_inside_city(hit: dict | None, hq_city: str | None) -> bool:
    point = point_from_hit(hit)
    if not hit or not point or not in_germany(point) or not hq_city:
        return False
    address = hit.get("address") or {}
    kind = point.get("kind") or ""
    has_street = bool(address.get("road") or address.get("house_number") or address.get("pedestrian"))
    if kind in {"city", "administrative", "state", "county"} and not has_street:
        return False
    if city_matches(hq_city, point):
        return True
    query = fold_place(hq_city.split(",")[0])
    for key in ("city", "town", "village", "municipality", "suburb", "borough", "city_district"):
        if place_aligns(query, address.get(key) or ""):
            return True
    return False


def street_from_hit(hit: dict | None, hq_city: str | None) -> tuple[str, str, dict] | None:
    if not hit_inside_city(hit, hq_city):
        return None
    address = hit.get("address") or {}
    road = address.get("road") or address.get("pedestrian") or address.get("footway") or address.get("residential")
    number = address.get("house_number")
    postal = re.sub(r"\s+", "", str(address.get("postcode") or ""))
    if not road or not number or not re.fullmatch(r"\d{4,5}", postal):
        return None
    point = point_from_hit(hit)
    if not point:
        return None
    return f"{road} {number}", postal, point


def geocode_full_address(street: str, postal: str, hq_city: str) -> dict | None:
    city = hq_city.split(",")[0].strip()
    expanded = re.sub(r"str\.", "straße", street, flags=re.I)
    queries = [
        f"{expanded}, {postal} {city}, Germany",
        f"{expanded}, {postal} {city}, Deutschland",
    ]
    if expanded != street:
        queries.append(f"{street}, {postal} {city}, Germany")
    for query in queries:
        hit = nominatim(query)
        if hit_inside_city(hit, hq_city):
            return point_from_hit(hit)
    return None


def nominatim_many(query: str) -> list[dict]:
    cache_path = CACHE / "geocode-many.json"
    cache = {}
    if cache_path.exists():
        cache = json.loads(cache_path.read_text())
    if query in cache:
        return cache[query]
    params = urllib.parse.urlencode(
        {
            "format": "jsonv2",
            "limit": 5,
            "addressdetails": 1,
            "countrycodes": "de",
            "q": query,
        }
    )
    time.sleep(1.1)
    try:
        raw = fetch_text(
            f"{NOMINATIM}?{params}",
            headers={"User-Agent": UA_HTGF, "Accept-Language": "de"},
            timeout=20,
        )
        parsed = json.loads(raw)
        hits = [hit for hit in parsed if isinstance(hit, dict)]
    except Exception as error:  # noqa: BLE001
        print(f"geocode fail {query}: {error}")
        return []
    cache[query] = hits
    cache_path.write_text(json.dumps(cache))
    return hits


def name_relates(company_name: str, hit: dict) -> bool:
    blob = fold_place(f"{hit.get('name') or ''} {hit.get('display_name') or ''}")
    padded = f" {blob} "
    skip = {"gmbh", "ag", "ug", "the", "und", "fuer", "fur", "group", "holding", "labs", "lab"}
    tokens = [token for token in re.split(r"[^a-z0-9]+", fold_place(company_name)) if token and token not in skip]
    long = [token for token in tokens if len(token) >= 5]
    if long:
        return any(token in blob for token in long)
    short = [token for token in tokens if len(token) >= 3]
    return any(f" {token} " in padded for token in short)


def apply_street(company: dict, street: str, postal: str, point: dict, address_city: str | None = None) -> None:
    """Pin a full address. hqCity stays the Hauptsitz name from HTGF.

    address_city is the town on the postal address when that town is not the
    Hauptsitz name, for example Schriesheim while Hauptsitz stays Mannheim.
    """
    company["streetMissing"] = False
    company["pin"] = {
        "latitude": point["latitude"],
        "longitude": point["longitude"],
        "source": "street",
    }
    offices = list(company.get("offices") or [])
    hq = next((office for office in offices if office.get("role") == "hq"), None)
    if hq is None:
        hq = {"role": "hq"}
        offices.insert(0, hq)
    locality = address_city or company.get("hqCity")
    same_place = address_city is None or cities_match(company.get("hqCity"), address_city)
    hq["street"] = street
    hq["postalCode"] = postal
    hq["city"] = locality
    hq["country"] = "Germany"
    hq["bundesland"] = company.get("bundesland") if same_place and company.get("bundesland") not in (None, "INT") else None
    hq["latitude"] = point["latitude"]
    hq["longitude"] = point["longitude"]
    company["offices"] = offices


def fill_missing_streets(companies: list[dict], checkpoint=None) -> None:
    """Look again for a full postal address inside the unchanged Hauptsitz city."""
    for index, company in enumerate(companies, start=1):
        hq_city = company.get("hqCity")
        if not hq_city or company.get("bundesland") == "INT" or not company.get("pin"):
            continue
        pin = company.get("pin") or {}
        if not company.get("streetMissing") and pin.get("source") != "street":
            hq = next((office for office in company.get("offices") or [] if office.get("role") == "hq"), {})
            street = hq.get("street")
            postal = re.sub(r"\s+", "", str(hq.get("postalCode") or ""))
            if street and re.fullmatch(r"\d{4,5}", postal):
                point = geocode_full_address(street, postal, hq_city)
                if point and in_germany(point):
                    apply_street(company, re.sub(r"str\.", "straße", street, flags=re.I), postal, point)
            continue
        if not company.get("streetMissing"):
            continue
        city = hq_city.split(",")[0].strip()
        found = None
        hits = nominatim_many(f"{company['name']}, {city}, Germany")
        for hit in hits:
            parsed = street_from_hit(hit, hq_city)
            if parsed and name_relates(company["name"], hit):
                found = parsed
                break
        if found is None and not hits:
            for hit in nominatim_many(f"{company['name']} {city}"):
                parsed = street_from_hit(hit, hq_city)
                if parsed and name_relates(company["name"], hit):
                    found = parsed
                    break
        if found:
            street, postal, point = found
            apply_street(company, street, postal, point)
            print(f"street {company['name']}: {street}, {postal} {city}", flush=True)
        if index % 20 == 0 and checkpoint:
            checkpoint()
            print(f"streets {index}/{len(companies)}", flush=True)


def apply_public_fields(companies: list[dict], sites: dict[str, dict], lookup_missing: bool = True, checkpoint=None) -> None:
    """Company sites fill public fields. Hauptsitz city is never replaced."""
    for index, company in enumerate(companies, start=1):
        site = sites.get(company["slug"]) or {}
        company["foundedYear"] = site.get("foundedYear")
        company["stage"] = site.get("stage")
        names = site.get("management") or []
        company["management"] = [{"name": name} for name in names if name]
        description = site.get("description")
        if description:
            company["longDescription"]["en"] = description
            if not (company["longDescription"].get("de") or "").strip():
                company["longDescription"]["de"] = description
        if company.get("sectorGuessed"):
            pass
        elif company.get("sectors"):
            company["sectorGuessed"] = False
        else:
            blob = " ".join(
                [
                    (company.get("shortDescription") or {}).get("de") or "",
                    (company.get("shortDescription") or {}).get("en") or "",
                    (company.get("longDescription") or {}).get("de") or "",
                    (company.get("longDescription") or {}).get("en") or "",
                ]
            )
            company["sectors"] = [guess_sector(blob)]
            company["sectorGuessed"] = True
        company["logoMissing"] = not bool(company.get("logoUrl"))

        hq_city = company.get("hqCity")
        chosen = None
        for office in (company.get("offices") or []) + (site.get("offices") or []):
            parsed = full_postal(office, hq_city)
            if parsed:
                chosen = parsed
                break
        if chosen is None and lookup_missing and hq_city and company.get("bundesland") != "INT":
            hit = nominatim(f"{company['name']}, {hq_city.split(',')[0].strip()}, Germany")
            found = street_from_hit(hit, hq_city)
            if found:
                street, postal, point = found
                chosen = (street, postal)
                company["_street_point"] = point
        street_point = company.pop("_street_point", None)
        if chosen and street_point is None:
            street_point = geocode_full_address(chosen[0], chosen[1], hq_city or "")
        offices = [office for office in (company.get("offices") or []) if office.get("role") != "hq"]
        if chosen and hq_city:
            company["streetMissing"] = False
            pin = None
            if street_point and in_germany(street_point):
                pin = {
                    "latitude": street_point["latitude"],
                    "longitude": street_point["longitude"],
                    "source": "street",
                }
                company["pin"] = pin
            elif company.get("bundesland") == "INT":
                company["pin"] = None
            offices.insert(
                0,
                {
                    "role": "hq",
                    "street": chosen[0],
                    "postalCode": chosen[1],
                    "city": hq_city,
                    "country": "Germany" if company.get("pin") else None,
                    "bundesland": company.get("bundesland") if company.get("bundesland") not in (None, "INT") else None,
                    "latitude": (company.get("pin") or {}).get("latitude"),
                    "longitude": (company.get("pin") or {}).get("longitude"),
                },
            )
        else:
            company["streetMissing"] = True
            if company.get("bundesland") == "INT":
                company["pin"] = None
            offices.insert(
                0,
                {
                    "role": "hq",
                    "street": None,
                    "postalCode": None,
                    "city": hq_city,
                    "country": "Germany" if company.get("pin") and company.get("bundesland") != "INT" else None,
                    "bundesland": company.get("bundesland") if company.get("pin") and company.get("bundesland") not in (None, "INT") else None,
                    "latitude": (company.get("pin") or {}).get("latitude") if company.get("bundesland") != "INT" else None,
                    "longitude": (company.get("pin") or {}).get("longitude") if company.get("bundesland") != "INT" else None,
                },
            )
        company["offices"] = offices
        if index % 25 == 0:
            print(f"enrich {index}/{len(companies)}", flush=True)
            if checkpoint:
                checkpoint()


def office_record(raw: dict, point: dict | None, role: str, bundesland: str | None) -> dict:
    return {
        "role": role,
        "street": raw.get("street"),
        "postalCode": raw.get("postalCode"),
        "city": raw.get("city"),
        "country": raw.get("country") or ("Germany" if point and in_germany(point) else None),
        "bundesland": bundesland if bundesland and bundesland != "INT" else None,
        "latitude": point["latitude"] if point else None,
        "longitude": point["longitude"] if point else None,
    }


def choose_pin(hq_point: dict | None, german_offices: list[dict]) -> tuple[dict | None, str | None]:
    if in_germany(hq_point):
        return (
            {"latitude": hq_point["latitude"], "longitude": hq_point["longitude"]},
            "hq",
        )
    if len(german_offices) == 1:
        office = german_offices[0]
        if office.get("latitude") is not None and office.get("longitude") is not None:
            return (
                {"latitude": office["latitude"], "longitude": office["longitude"]},
                "german-office",
            )
    return None, None


def build() -> None:
    CACHE.mkdir(parents=True, exist_ok=True)
    (CACHE / "pages").mkdir(parents=True, exist_ok=True)
    de_cards = load_cards("de")
    en_cards = {card["slug"]: card for card in load_cards("en")}
    print(f"de cards {len(de_cards)} en cards {len(en_cards)}")
    pages = load_pages([card["slug"] for card in de_cards])
    pdf = extract_pdf()

    by_norm = {}
    companies = []
    for card in de_cards:
        english = en_cards.get(card["slug"], {})
        page = pages.get(card["slug"], {})
        de_page = page.get("de") or {}
        en_page = page.get("en") or {}
        company = {
            "id": card["slug"],
            "slug": card["slug"],
            "name": card["name"],
            "status": card["status"],
            "sectors": card["sectors"],
            "stage": None,
            "bundesland": card["bundesland"] if card["bundesland"] in BUNDESLAND else None,
            "foundedYear": None,
            "investedSince": card["investedSince"] or de_page.get("investedSince"),
            "shortDescription": {
                "de": card["short"] or "",
                "en": english.get("short") or card["short"] or "",
            },
            "longDescription": {
                "de": de_page.get("description") or card["short"] or "",
                "en": en_page.get("description") or english.get("short") or de_page.get("description") or "",
            },
            "website": de_page.get("website") or en_page.get("website"),
            "logoUrl": card["logoUrl"],
            "logoMissing": not bool(card["logoUrl"]),
            "management": [],
            "offices": [],
            "pin": None,
            "htgfUrl": card["htgfUrl"] or page_url(card["slug"], "de"),
            "hqCity": clean_city(de_page.get("hq") or en_page.get("hq")),
            "sources": ["htgf"],
        }
        companies.append(company)
        by_norm[norm_name(company["name"])] = company

    skipped_pdf = 0
    for key, row in pdf.items():
        match = by_norm.get(key)
        if match is None:
            for existing_key, existing in by_norm.items():
                if len(key) >= 5 and (key in existing_key or existing_key in key):
                    match = existing
                    break
        blurb = " ".join(row["blurbs"])
        if match is None:
            skipped_pdf += 1
            continue
        if "pdf" not in match["sources"]:
            match["sources"].append("pdf")
        # The PDF does not supply the founding year. Only a company site that states one does.
        if blurb:
            if not match["shortDescription"]["en"]:
                match["shortDescription"]["en"] = blurb
            if not match["longDescription"]["en"]:
                match["longDescription"]["en"] = blurb

    print(f"pdf rows not on an HTGF page, skipped {skipped_pdf}")
    print(f"companies after union {len(companies)}")
    sites = load_sites([(company["slug"], company.get("website") or "") for company in companies])

    for company in companies:
        site = sites.get(company["slug"]) or {}
        if site.get("foundedYear"):
            company["foundedYear"] = site["foundedYear"]
        if site.get("stage"):
            company["stage"] = site["stage"]
        if site.get("management"):
            company["management"] = [{"name": name} for name in site["management"]]
        if site.get("description"):
            if company["longDescription"]["en"] and site["description"] not in company["longDescription"]["en"]:
                company["longDescription"]["en"] = site["description"]
            elif not company["longDescription"]["en"]:
                company["longDescription"]["en"] = site["description"]
        # Hauptsitz stays the headquarters. Website offices are listed beside it.
        company["siteOffices"] = site.get("offices") or []

    # Pin the Hauptsitz when that place is in Germany.
    print("geocoding headquarters")
    for index, company in enumerate(companies, start=1):
        if index % 25 == 0:
            print(f"geocode {index}/{len(companies)}")
        hq_point = geocode_place(
            company.get("hqCity"),
            None,
            None,
            company.get("bundesland"),
            None if company.get("bundesland") != "INT" else company.get("hqCity"),
        )
        offices = []
        if company.get("hqCity"):
            offices.append(
                office_record(
                    {"city": company["hqCity"], "country": "Germany" if in_germany(hq_point) else None},
                    hq_point,
                    "hq",
                    company.get("bundesland") if in_germany(hq_point) else None,
                )
            )
        # Other offices stay on the company page. They do not replace Hauptsitz.
        for raw in company.get("siteOffices") or []:
            if raw.get("city") and company.get("hqCity") and norm_name(raw["city"]) == norm_name(company["hqCity"]):
                if offices and raw.get("street"):
                    offices[0]["street"] = raw.get("street")
                    offices[0]["postalCode"] = raw.get("postalCode")
                continue
            offices.append(office_record(raw, None, "office", None))
        company["offices"] = offices
        if in_germany(hq_point):
            company["pin"] = {
                "latitude": hq_point["latitude"],
                "longitude": hq_point["longitude"],
                "source": "hq",
            }

    overrides = {}
    if OVERRIDES_PATH.exists():
        overrides = json.loads(OVERRIDES_PATH.read_text())
    for company in companies:
        override = overrides.get(company["slug"])
        if not override:
            continue
        lat = override.get("latitude")
        lng = override.get("longitude")
        if isinstance(lat, (int, float)) and isinstance(lng, (int, float)):
            company["pin"] = {"latitude": float(lat), "longitude": float(lng), "source": "override"}

    # Company sites fill year, stage, management, and description.
    # Hauptsitz city is already set and is not replaced here.
    apply_public_fields(companies, sites, lookup_missing=True)

    # Photos are omitted. HTGF publishes investment-manager portraits and a few
    # team pictures, not a management photo for every company.
    photo_policy = "none"
    cleaned = []
    for company in companies:
        company.pop("siteOffices", None)
        pin = company.get("pin")
        if pin and (pin.get("latitude") is None or pin.get("longitude") is None):
            company["pin"] = None
        cleaned.append(company)
    cleaned.sort(key=lambda item: item["name"].lower())

    payload = {
        "generatedFrom": [PORTFOLIO_URL, PDF_URL],
        "photoPolicy": photo_policy,
        "companies": cleaned,
    }
    OUT_JSON.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n")
    write_unpinned(cleaned)
    pinned = sum(1 for company in cleaned if company.get("pin"))
    print(f"wrote {OUT_JSON} companies={len(cleaned)} pinned={pinned} unpinned={len(cleaned) - pinned} logos_missing={sum(1 for c in cleaned if c['logoMissing'])} photo_policy={photo_policy}")


def write_unpinned(companies: list[dict]) -> None:
    rows = [company for company in companies if not company.get("pin")]
    lines = [
        "# Companies without a map pin",
        "",
        "These companies are in the portfolio data and on the list, and they have no pin because latitude or longitude is missing.",
        "Add a fix in `data/coordinate-overrides.json` and run `python3 scripts/refresh-portfolio.py`.",
        "The override wins on the next refresh.",
        "",
        f"Unpinned: {len(rows)}. Pinned: {sum(1 for company in companies if company.get('pin'))}.",
        "",
        "| Company | Slug | HTGF location | Website | Why |",
        "| --- | --- | --- | --- | --- |",
    ]
    for company in rows:
        hq = company.get("hqCity") or "—"
        state = BUNDESLAND.get(company.get("bundesland") or "", company.get("bundesland") or "—")
        website = company.get("website") or "—"
        if not company.get("hqCity"):
            why = "No Hauptsitz on the HTGF company page"
        elif company.get("bundesland") == "INT" or not company.get("pin"):
            why = "Hauptsitz is outside Germany" if company.get("bundesland") == "INT" else "Geocoding did not place the Hauptsitz in Germany"
        lines.append(
            f"| {company['name'].replace('|', '/')} | `{company['slug']}` | {hq}, {state} | {website} | {why} |"
        )
    lines.append("")
    OUT_UNPINNED.write_text("\n".join(lines))


if __name__ == "__main__":
    build()
