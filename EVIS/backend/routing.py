
import json
from urllib.request import Request, urlopen

# =========================================
# EVIS — ROAD DISTANCE INTELLIGENCE
# =========================================

def get_road_route(
    origin_lat,
    origin_lon,
    destination_lat,
    destination_lon
):

    coordinates = (
        f"{origin_lon},{origin_lat};"
        f"{destination_lon},{destination_lat}"
    )

    url = (
        "https://router.project-osrm.org"
        f"/route/v1/driving/{coordinates}"
        "?overview=full"
        "&geometries=geojson"
        "&steps=false"
        "&alternatives=false"
    )

    req = Request(
        url,
        headers={
            "User-Agent": "EVIS-Prototype/1.0"
        }
    )

    with urlopen(req, timeout=20) as response:
        data = json.load(response)

    if data.get("code") != "Ok":
        return None

    routes = data.get("routes", [])

    if not routes:
        return None

    route = routes[0]

    return {

        "distance_km": route["distance"] / 1000,

        "duration_minutes": route["duration"] / 60,

        "geometry": route["geometry"]

    }


# =========================================
# INDEPENDENT ENGINE TEST
# =========================================

if __name__ == "__main__":

    try:

        route = get_road_route(
            origin_lat=11.0168,
            origin_lon=76.9558,
            destination_lat=11.05,
            destination_lon=76.98
        )

        print("EVIS ROAD INTELLIGENCE")
        print("=" * 45)

        if route:

            print(
                "Road distance:",
                round(route["distance_km"], 2),
                "km"
            )

            print(
                "Estimated travel time:",
                round(route["duration_minutes"], 2),
                "minutes"
            )

            print("Routing test: PASSED")

        else:

            print("No road route found")

    except Exception as error:

        print("Routing error:", error)
