import os
from functools import lru_cache

from .http import ProviderError, fetch, finite_number

GEO = os.getenv("GEOCODING_URL", "https://geocoding-api.open-meteo.com/v1/search")


US_STATES = {
    "al": "alabama",
    "ak": "alaska",
    "az": "arizona",
    "ar": "arkansas",
    "ca": "california",
    "co": "colorado",
    "ct": "connecticut",
    "de": "delaware",
    "dc": "district of columbia",
    "fl": "florida",
    "ga": "georgia",
    "hi": "hawaii",
    "id": "idaho",
    "il": "illinois",
    "in": "indiana",
    "ia": "iowa",
    "ks": "kansas",
    "ky": "kentucky",
    "la": "louisiana",
    "me": "maine",
    "md": "maryland",
    "ma": "massachusetts",
    "mi": "michigan",
    "mn": "minnesota",
    "ms": "mississippi",
    "mo": "missouri",
    "mt": "montana",
    "ne": "nebraska",
    "nv": "nevada",
    "nh": "new hampshire",
    "nj": "new jersey",
    "nm": "new mexico",
    "ny": "new york",
    "nc": "north carolina",
    "nd": "north dakota",
    "oh": "ohio",
    "ok": "oklahoma",
    "or": "oregon",
    "pa": "pennsylvania",
    "ri": "rhode island",
    "sc": "south carolina",
    "sd": "south dakota",
    "tn": "tennessee",
    "tx": "texas",
    "ut": "utah",
    "vt": "vermont",
    "va": "virginia",
    "wa": "washington",
    "wv": "west virginia",
    "wi": "wisconsin",
    "wy": "wyoming",
}


@lru_cache(maxsize=256)
def geocode(query):
    query = " ".join(query.split()).lower()
    if "," in query:
        values = query.split(",")
        if len(values) == 2:
            try:
                lat, lon = map(float, values)
                if not (-85 <= lat <= 85 and -180 <= lon <= 180):
                    raise ValueError(
                        "Coordinates must be within ±85° latitude and ±180° longitude."
                    )
                return [{"label": f"{lat:g}, {lon:g}", "lat": lat, "lon": lon}]
            except ValueError as exc:
                if "Coordinates" in str(exc):
                    raise
    city, _, region = query.partition(",")
    if not region and city.rpartition(" ")[2] in US_STATES and " " in city:
        city, _, region = city.rpartition(" ")
    data = fetch(GEO, {"name": city.strip(), "count": 12, "language": "en"}, "Geocoding")
    if not isinstance(data, dict) or not isinstance(data.get("results", []), list):
        raise ProviderError("Geocoding returned an invalid response. Please try again.")
    items = [
        item
        for item in data.get("results", [])
        if isinstance(item, dict)
        and finite_number(item.get("latitude"))
        and finite_number(item.get("longitude"))
        and abs(item["latitude"]) <= 85
        and abs(item["longitude"]) <= 180
    ]
    if region.strip():
        names = {"us": "united states", "usa": "united states", "uk": "united kingdom"}
        needle = names.get(region.strip().lower(), region.strip().lower())
        subset = [
            x
            for x in items
            if (str(x.get("country_code", "")).lower() == "us"
                and US_STATES.get(needle) == str(x.get("admin1", "")).lower())
            or needle in {
                str(x.get(k, "")).lower()
                for k in ("admin1", "admin2", "country", "country_code", "admin1_code")
            }
        ]
        items = subset
    return [
        {
            "label": ", ".join(
                dict.fromkeys(x[k] for k in ("name", "admin1", "country") if x.get(k))
            ),
            "lat": x["latitude"],
            "lon": x["longitude"],
        }
        for x in items
        if abs(x["latitude"]) <= 85
    ][:8]
