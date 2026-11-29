
import math
from backend.routing import get_road_route

# =========================================
# EVIS — CHARGING INTELLIGENCE ENGINE
# =========================================

def calculate_distance(lat1, lon1, lat2, lon2):

    earth_radius = 6371

    lat1, lon1, lat2, lon2 = map(
        math.radians,
        [lat1, lon1, lat2, lon2]
    )

    dlat = lat2 - lat1
    dlon = lon2 - lon1

    a = (
        math.sin(dlat / 2) ** 2
        + math.cos(lat1)
        * math.cos(lat2)
        * math.sin(dlon / 2) ** 2
    )

    a = max(0, min(1, a))

    return earth_radius * 2 * math.asin(
        math.sqrt(a)
    )


def find_candidate_chargers(
    origin_lat,
    origin_lon,
    stations,
    safe_range_km,
    connector="type2_combo"
):

    candidates = []

    for station in stations:

        # Exclude restricted charging stations
        access = str(
            station.get("access", "")
        ).lower()

        if access in ("private", "no"):
            continue

        # Check connector compatibility
        connectors = station.get("connectors") or {}

        connector_count = str(
            connectors.get(
                f"socket:{connector}", "0"
            )
        ).strip().lower()

        try:
            compatible = float(connector_count) > 0
        except ValueError:
            compatible = connector_count == "yes"

        if not compatible:
            continue

        # Validate station coordinates
        try:
            latitude = float(station["latitude"])
            longitude = float(station["longitude"])

            if not (
                -90 <= latitude <= 90
                and -180 <= longitude <= 180
            ):
                continue

        except (KeyError, ValueError, TypeError):
            continue

        # Calculate geographical distance
        distance = calculate_distance(
            origin_lat,
            origin_lon,
            latitude,
            longitude
        )

        # Filter stations outside estimated range
        if distance > safe_range_km:
            continue

        candidates.append({

            **station,

            "straight_line_distance_km": round(
                distance, 2
            ),

            "compatible": True,

            "road_distance_verified": False,

            "availability_verified": False,

            "status": "CANDIDATE"

        })

    # Sort by geographical proximity
    candidates.sort(
        key=lambda station:
        station["straight_line_distance_km"]
    )

    return candidates


# =========================================
# INDEPENDENT ENGINE TEST
# =========================================

# =========================================
# EVIS — CHARGER REACHABILITY ENGINE
# =========================================

def verify_charger_reachability(
    origin_lat,
    origin_lon,
    candidates,
    safe_range_km,
    max_candidates=3
):

    results = []

    for station in candidates[:max_candidates]:

        result = {
            **station,
            "road_distance_km": None,
            "travel_time_minutes": None,
            "road_distance_verified": False,
            "reachable": None
        }

        try:

            route = get_road_route(
                origin_lat,
                origin_lon,
                station["latitude"],
                station["longitude"]
            )

            if route is None:

                result["status"] = "NO_ROAD_ROUTE"

            else:

                distance = route["distance_km"]

                reachable = distance <= safe_range_km

                result.update({

                    "road_distance_km": round(
                        distance, 2
                    ),

                    "travel_time_minutes": round(
                        route["duration_minutes"], 2
                    ),

                    "road_distance_verified": True,

                    "reachable": reachable,

                    "geometry": route["geometry"],

                    "status": (
                        "REACHABLE_IN_SIMULATION"
                        if reachable
                        else "OUTSIDE_ROAD_RANGE"
                    )

                })

        except Exception as error:

            result["status"] = "ROUTING_UNAVAILABLE"

            result["error"] = str(error)

        results.append(result)

    results.sort(
        key=lambda station: (
            station["reachable"] is not True,
            station["road_distance_km"]
            if station["road_distance_km"] is not None
            else math.inf
        )
    )

    return results

if __name__ == "__main__":

    stations = [
        {
            "name": "Test Station A",
            "latitude": 11.05,
            "longitude": 76.98,
            "connectors": {"socket:type2_combo": "2"}
        },
        {
            "name": "Test Station B",
            "latitude": 11.10,
            "longitude": 76.99,
            "connectors": {"socket:type7": "2"}
        },
        {
            "name": "Test Station C",
            "latitude": 11.50,
            "longitude": 77.10,
            "connectors": {"socket:type2_combo": "1"}
        }
    ]

    results = find_candidate_chargers(
        origin_lat=11.0168,
        origin_lon=76.9558,
        stations=stations,
        safe_range_km=21.6
    )

    print("EVIS CHARGING INTELLIGENCE")
    print("=" * 45)

    for station in results:
        print(station["name"])
        print(
            "Distance:",
            station["straight_line_distance_km"],
            "km"
        )
        print("Status:", station["status"])

    print("Total candidates:", len(results))
def calculate_charging_journey(station, destination_lat,
                               destination_lon):

    if not station or station.get("reachable") is not True:
        return None

    onward_route = get_road_route(
        station["latitude"],
        station["longitude"],
        destination_lat,
        destination_lon
    )

    if not onward_route:
        return None

    total_distance = (
        station["road_distance_km"]
        + onward_route["distance_km"]
    )

    total_driving_time = (
        station["travel_time_minutes"]
        + onward_route["duration_minutes"]
    )

    return {
        "charging_station": station["name"],
        "distance_to_charger_km": station["road_distance_km"],
        "onward_distance_km": round(
            onward_route["distance_km"], 2
        ),
        "total_distance_km": round(total_distance, 2),
        "total_driving_minutes": round(total_driving_time, 2),
        "charger_route": station["geometry"],
        "onward_route": onward_route["geometry"],
        "availability_verified": False,
        "simulation": True
    }
def estimate_charging_time(energy_kwh, power_kw=30,
                           charging_efficiency=0.90):

    if energy_kwh < 0 or power_kw <= 0:
        raise ValueError("Invalid charging parameters")

    if not 0 < charging_efficiency <= 1:
        raise ValueError("Invalid charging efficiency")

    minutes = (
        energy_kwh / (power_kw * charging_efficiency)
    ) * 60

    return round(minutes, 2)
def calculate_charging_energy(
    distance_to_charger_km,
    onward_distance_km,
    battery_percentage=20,
    battery_capacity=30,
    battery_health=96,
    efficiency=5,
    reserve_percentage=5,
    charger_power=30
):

    capacity = battery_capacity * battery_health / 100

    initial_energy = capacity * battery_percentage / 100

    energy_at_charger = (
        initial_energy - distance_to_charger_km / efficiency
    )

    reserve_energy = capacity * reserve_percentage / 100

    required_energy = onward_distance_km / efficiency

    target_energy = required_energy + reserve_energy

    if energy_at_charger < reserve_energy:
        return {"feasible": False,
                "reason": "Charger outside estimated reserve range"}

    if target_energy > capacity:
        return {"feasible": False,
                "reason": "Additional charging stop required"}

    energy_to_charge = max(
        0, target_energy - energy_at_charger
    )

    charging_minutes = estimate_charging_time(
        energy_to_charge, charger_power
    )

    departure_energy = energy_at_charger + energy_to_charge

    arrival_energy = departure_energy - required_energy

    return {
        "feasible": True,
        "charger_arrival_soc": round(
            energy_at_charger / capacity * 100, 2
        ),
        "energy_to_charge_kwh": round(energy_to_charge, 2),
        "target_soc": round(
            departure_energy / capacity * 100, 2
        ),
        "charging_minutes": charging_minutes,
        "destination_arrival_soc": round(
            arrival_energy / capacity * 100, 2
        ),
        "simulation": True
    }