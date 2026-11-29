
import json
from pathlib import Path

# =========================================
# EVIS — CHARGING DATA IMPORTER
# =========================================

BASE_DIR = Path(__file__).resolve().parent.parent

INPUT_FILE = BASE_DIR / "data" / "charging_stations_raw.json"

OUTPUT_FILE = BASE_DIR / "data" / "charging_stations.json"


def import_charging_stations():

    with INPUT_FILE.open("r", encoding="utf-8-sig") as file:
        raw_data = json.load(file)

    if "elements" not in raw_data:
        raise ValueError("Invalid Overpass raw JSON format")

    stations = []

    for element in raw_data["elements"]:

        tags = element.get("tags", {})

        center = element.get("center", element)

        latitude = center.get("lat")
        longitude = center.get("lon")

        if latitude is None or longitude is None:
            continue

        stations.append({

            "id": f"{element['type']}-{element['id']}",

            "name": tags.get(
                "name", "EV Charging Station"
            ),

            "latitude": latitude,

            "longitude": longitude,

            "operator": tags.get(
                "operator", "Unknown"
            ),

            "capacity": tags.get(
                "capacity", "Unknown"
            ),

            "opening_hours": tags.get(
                "opening_hours", "Unknown"
            ),

            "access": tags.get(
                "access", "Unknown"
            ),

            "connectors": {
                key: value
                for key, value in tags.items()
                if key.startswith("socket:")
            },

            "availability": "Not verified",

            "source": "OpenStreetMap",

            "attribution": "OpenStreetMap contributors"

        })

    with OUTPUT_FILE.open("w", encoding="utf-8") as file:

        json.dump(
            stations,
            file,
            indent=4,
            ensure_ascii=False
        )

    print("EVIS CHARGING DATABASE")
    print("=" * 45)
    print("Stations imported:", len(stations))
    print("Database:", OUTPUT_FILE)
    print("Import successful!")


if __name__ == "__main__":

    import_charging_stations()
