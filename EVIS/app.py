import time
import os
from flask import Flask, render_template, request, jsonify
from urllib.request import urlopen, Request
from urllib.parse import urlencode
import json
from difflib import SequenceMatcher
from math import radians, sin, cos, atan2, sqrt, isfinite
from pathlib import Path
from backend.battery import predict_battery
from backend.telemetry import generate_telemetry
from backend.charging import (
    find_candidate_chargers,
    verify_charger_reachability,
    calculate_charging_journey,
    calculate_charging_energy,
    estimate_charging_time
)
app = Flask(__name__)
# EVIS Charging Station Cache

CHARGER_CACHE = {}

CACHE_EXPIRY = 3600


@app.route("/")
def home():
    return render_template("index.html")


@app.route("/navigate")
def navigate():
    return render_template(
        "navigate.html",
        satellite_tile_url=os.getenv("EVIS_SATELLITE_TILE_URL", ""),
        satellite_attribution=os.getenv("EVIS_SATELLITE_ATTRIBUTION", ""),
        traffic_tile_url=os.getenv("EVIS_TRAFFIC_TILE_URL", ""),
        traffic_attribution=os.getenv("EVIS_TRAFFIC_ATTRIBUTION", "")
    )


@app.route("/dashboard")
def dashboard():
    return render_template("module.html", module="dashboard")


@app.route("/insights")
def insights():
    return render_template("module.html", module="insights")


@app.route("/search")
def search():
    return render_template("module.html", module="search")


@app.route("/notifications")
def notifications():
    return render_template("module.html", module="notifications")


@app.route("/profile")
def profile():
    return render_template("module.html", module="profile")


@app.route("/mobility-tools")
def mobility_tools():
    return render_template("mobility_tools.html")


# EVIS Location Search API
@app.route("/api/search")
def search_location():

    query = request.args.get("q", "").strip()

    if len(query) < 3:
        return jsonify([])

    params = urlencode({
        "q": query,
        "limit": 5,
        "lat": 11.0168,
        "lon": 76.9558
    })

    url = f"https://photon.komoot.io/api/?{params}"

    try:

        req = Request(
            url,
            headers={"User-Agent": "EVIS-Prototype/1.0"}
        )

        with urlopen(req, timeout=10) as response:
            data = json.load(response)

        results = []

        for feature in data.get("features", []):

            properties = feature["properties"]
            coordinates = feature["geometry"]["coordinates"]
            street_address = " ".join(
                str(part).strip() for part in (
                    properties.get("housenumber"),
                    properties.get("street")
                ) if part
            )
            address_parts = [
                street_address,
                properties.get("district"),
                properties.get("city"),
                properties.get("state"),
                properties.get("postcode"),
                properties.get("country")
            ]

            results.append({
                "name": properties.get("name", ""),
                "city": properties.get("city", ""),
                "state": properties.get("state", ""),
                "country": properties.get("country", ""),
                "address": ", ".join(
                    str(part).strip() for part in address_parts if part
                ),
                "longitude": coordinates[0],
                "latitude": coordinates[1]
            })

        return jsonify(results)

    except Exception as error:

        app.logger.warning("Location search failed: %s", error)

        return jsonify({
            "error": "Location search unavailable"
        }), 503


@app.route("/api/stations/search")
def search_charging_stations():
    """Search the complete local charging station snapshot."""
    query = request.args.get("q", "").strip().lower()
    try:
        limit = min(max(int(request.args.get("limit", 10)), 1), 100)
        page = max(int(request.args.get("page", 1)), 1)
    except (TypeError, ValueError):
        return jsonify({
            "success": False,
            "error": "Invalid result pagination"
        }), 400

    raw_latitude = request.args.get("lat")
    raw_longitude = request.args.get("lon")
    if (raw_latitude is None) != (raw_longitude is None):
        return jsonify({
            "success": False,
            "error": "Invalid proximity coordinates"
        }), 400

    latitude = longitude = None
    if raw_latitude is not None:
        try:
            latitude = float(raw_latitude)
            longitude = float(raw_longitude)
        except (TypeError, ValueError):
            return jsonify({
                "success": False,
                "error": "Invalid proximity coordinates"
            }), 400
        if (
            not isfinite(latitude)
            or not isfinite(longitude)
            or not (-90 <= latitude <= 90 and -180 <= longitude <= 180)
        ):
            return jsonify({
                "success": False,
                "error": "Invalid proximity coordinates"
            }), 400

    database = Path(__file__).resolve().parent / "data" / "charging_stations.json"

    try:
        with database.open("r", encoding="utf-8") as file:
            stations = json.load(file)
    except (OSError, json.JSONDecodeError):
        app.logger.error("Charging station search database unavailable")
        return jsonify({
            "success": False,
            "error": "Charging station database unavailable"
        }), 503

    def distance_km(station):
        if latitude is None or longitude is None:
            return None

        lat1, lon1 = radians(latitude), radians(longitude)
        lat2 = radians(float(station["latitude"]))
        lon2 = radians(float(station["longitude"]))

        delta_lat = lat2 - lat1
        delta_lon = lon2 - lon1
        haversine = (
            sin(delta_lat / 2) ** 2
            + cos(lat1) * cos(lat2) * sin(delta_lon / 2) ** 2
        )
        return 6371 * 2 * atan2(
            sqrt(haversine),
            sqrt(max(0, 1 - haversine))
        )

    def station_text(station):
        connector_values = []
        for key, value in (station.get("connectors") or {}).items():
            connector_values.extend([key, str(value)])
            normalized_key = key.replace("socket:", "").replace("_", " ").replace(":", " ")
            connector_values.append(normalized_key)
            if "type2" in key:
                connector_values.append(key.replace("type2", "type 2"))
            if "type2_combo" in key:
                connector_values.append("ccs combo 2 ccs type 2 combo")
            if "ccs2" in key:
                connector_values.append(key.replace("ccs2", "ccs 2"))
            if "gb_dc" in key:
                connector_values.extend(["gb dc", "gb/t dc"])

        fields = [
            station.get("name", ""),
            station.get("operator", ""),
            station.get("capacity", ""),
            station.get("opening_hours", ""),
            station.get("access", ""),
            *connector_values
        ]
        return " ".join(str(value) for value in fields if value).lower()

    ranked = []
    normalized_query = query.replace("-", " ").replace("_", " ")

    for station in stations:
        text = station_text(station)
        connector_tokens = set()
        for connector_key in (station.get("connectors") or {}):
            normalized_connector = (
                connector_key.lower()
                .replace("socket:", "")
                .replace("_", " ")
                .replace(":", " ")
            )
            connector_tokens.update(normalized_connector.split())
            if "type2" in connector_key:
                connector_tokens.update(("type", "2"))
            if "ccs2" in connector_key:
                connector_tokens.update(("ccs", "2"))

        if not query:
            score = 0
        else:
            words = [word for word in normalized_query.split() if word]
            exact_name = str(station.get("name", "")).lower()
            score = 0

            if exact_name == query:
                score += 100
            elif exact_name.startswith(query):
                score += 75
            elif query.isdigit() and query in connector_tokens:
                score += 55
            elif not query.isdigit() and query in text:
                score += 55

            for word in words:
                if word.isdigit() and word not in connector_tokens:
                    continue
                if word in text:
                    score += 18
                else:
                    best_fuzzy_ratio = max(
                        (
                            SequenceMatcher(None, word, candidate).ratio()
                            for candidate in text.split()
                        ),
                        default=0
                    )
                    if best_fuzzy_ratio >= 0.7:
                        score += int(best_fuzzy_ratio * 16)

        station_distance = distance_km(station)
        if station_distance is not None:
            proximity_bonus = max(0, 20 - min(station_distance, 200) / 10)
            score += proximity_bonus

        if not query or score >= 10:
            ranked.append({
                "station": station,
                "score": round(score, 2),
                "distance_km": (
                    round(station_distance, 2)
                    if station_distance is not None
                    else None
                )
            })

    if query:
        ranked.sort(
            key=lambda item: (
                -item["score"],
                item["distance_km"] if item["distance_km"] is not None else float("inf")
            )
        )
    else:
        ranked.sort(
            key=lambda item: (
                item["distance_km"] if item["distance_km"] is not None else float("inf")
            )
        )

    total_matches = len(ranked)
    pages = max(1, (total_matches + limit - 1) // limit)
    start = (page - 1) * limit
    results = []
    for item in ranked[start:start + limit]:
        station = item["station"].copy()
        station["distance_km"] = item["distance_km"]
        station["availability_verified"] = False
        results.append(station)

    return jsonify({
        "success": True,
        "count": len(results),
        "total_records": len(stations),
        "total_matches": total_matches,
        "page": page,
        "pages": pages,
        "per_page": limit,
        "stations": results
    })


# =========================================
# EVIS GPS — ROUTING ENGINE
# =========================================

@app.route("/api/routes", methods=["POST"])
def calculate_routes():

    try:

        data = request.get_json()

        origin = data["origin"]
        destination = data["destination"]

        origin_lon = float(origin["longitude"])
        origin_lat = float(origin["latitude"])

        dest_lon = float(destination["longitude"])
        dest_lat = float(destination["latitude"])

        for lon, lat in [
            (origin_lon, origin_lat),
            (dest_lon, dest_lat)
        ]:
            if not (-180 <= lon <= 180 and -90 <= lat <= 90):
                return jsonify({
                    "error": "Invalid coordinates"
                }), 400

        coordinates = (
            f"{origin_lon},{origin_lat};"
            f"{dest_lon},{dest_lat}"
        )

        url = (
            "https://router.project-osrm.org"
            f"/route/v1/driving/{coordinates}"
            "?alternatives=true"
            "&steps=true"
            "&overview=full"
            "&geometries=geojson"
        )

        req = Request(
            url,
            headers={"User-Agent": "EVIS-Prototype/1.0"}
        )

        with urlopen(req, timeout=20) as response:
            result = json.load(response)

        if result.get("code") != "Ok":

            return jsonify({
                "error": "No available routes"
            }), 404

        routes = []

        for index, route in enumerate(result["routes"]):

            routes.append({

                "id": index + 1,

                "distance_km": round(
                    route["distance"] / 1000, 2
                ),

                "duration_minutes": round(
                    route["duration"] / 60, 1
                ),

                "geometry": route["geometry"],

                "legs": route["legs"]

            })

        return jsonify({
            "success": True,
            "routes": routes
        })

    except (KeyError, TypeError, ValueError):

        return jsonify({
            "error": "Invalid location data"
        }), 400

    except Exception as error:

        app.logger.warning(
            "Routing failed: %s", error
        )

        return jsonify({
            "error": "Routing service unavailable"
        }), 503



# =========================================
# EVIS — EV CHARGING STATION DISCOVERY
# =========================================

@app.route("/api/chargers")


# =========================================
# EVIS — CHARGING STATION DISCOVERY API
# =========================================


@app.route("/api/chargers")
def get_charging_stations():

    from pathlib import Path
    from backend.charging import calculate_distance

    try:
        lat = float(request.args.get("lat", 11.0168))
        lon = float(request.args.get("lon", 76.9558))

        radius = min(
            max(int(request.args.get("radius", 25000)), 1000),
            5000000
        )

        if not (-90 <= lat <= 90 and -180 <= lon <= 180):
            return jsonify({
                "success": False,
                "error": "Invalid coordinates"
            }), 400

        database = (
            Path(__file__).resolve().parent
            / "data"
            / "charging_stations.json"
        )

        with database.open("r", encoding="utf-8") as file:
            stations = json.load(file)

        nearby_stations = []

        for station in stations:

            distance = calculate_distance(
                lat,
                lon,
                station["latitude"],
                station["longitude"]
            )

            if distance <= radius / 1000:

                nearby_stations.append({
                    **station,
                    "distance_km": round(distance, 2)
                })

        nearby_stations.sort(
            key=lambda station: station["distance_km"]
        )

        return jsonify({
            "success": True,
            "count": len(nearby_stations),
            "stations": nearby_stations,
            "source": "local_osm_snapshot",
            "coverage": "India",
            "availability_verified": False
        })

    except Exception as error:

        app.logger.error("Charging database error: %s", error)

        return jsonify({
            "success": False,
            "error": "Charging database unavailable"
        }), 503
        # Process charging stations
        stations = []

        for element in data.get("elements", []):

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

                "availability": "Not verified"

            })

        # Store successful results
        CHARGER_CACHE[cache_key] = {
            "timestamp": time.time(),
            "stations": stations
        }

        return jsonify({

            "success": True,

            "count": len(stations),

            "stations": stations,

            "source": "overpass",

            "availability_verified": False

        })

    except (ValueError, TypeError):

        return jsonify({
            "success": False,
            "error": "Invalid search parameters"
        }), 400

    except Exception as error:

        app.logger.error(
            "Charging discovery error: %s", error
        )

        return jsonify({
            "success": False,
            "error": "Charging discovery failed"
        }), 503


        query = f"""
        [out:json][timeout:25];
        nwr["amenity"="charging_station"]
        (around:{radius},{lat},{lon});
        out center;
        """

        url = "https://overpass-api.de/api/interpreter"

        req = Request(
            url,
            data=urlencode({"data": query}).encode(),
            headers={
                "User-Agent": "EVIS-Prototype/1.0",
                "Content-Type": "application/x-www-form-urlencoded"
            }
        )

        with urlopen(req, timeout=35) as response:
            data = json.load(response)

        stations = []

        for element in data.get("elements", []):

            tags = element.get("tags", {})

            center = element.get("center", element)

            latitude = center.get("lat")
            longitude = center.get("lon")

            if latitude is None or longitude is None:
                continue

            stations.append({

                "id": f"{element['type']}-{element['id']}",

                "name": tags.get(
                    "name",
                    "EV Charging Station"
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

                "availability": "Not verified"

            })

        return jsonify({

            "success": True,

            "count": len(stations),

            "stations": stations

        })

    except ValueError:

        return jsonify({
            "error": "Invalid search parameters"
        }), 400

    except Exception as error:

        app.logger.warning(
            "Charging station discovery failed: %s",
            error
        )

        return jsonify({
            "error": "Charging station service unavailable"
        }), 503

# =========================================
# EVIS — BATTERY PREDICTION API
# =========================================

@app.route("/api/battery/predict", methods=["GET", "POST"])
def battery_prediction():

    try:

        if request.method == "POST":
            data = request.get_json()
        else:
            data = request.args

        result = predict_battery(

            distance_km=float(
                data.get("distance_km", 0)
            ),

            battery_percentage=float(
                data.get("battery_percentage", 20)
            ),

            battery_capacity=float(
                data.get("battery_capacity", 30)
            ),

            efficiency=float(
                data.get("efficiency", 5)
            ),

            battery_health=float(
                data.get("battery_health", 96)
            ),

            reserve_percentage=float(
                data.get("reserve_percentage", 5)
            )

        )

        return jsonify({
            "success": True,
            "prediction": result
        })

    except (ValueError, TypeError, AttributeError) as error:

        return jsonify({
            "success": False,
            "error": str(error)
        }), 400


@app.route("/api/mobility/charge-plan", methods=["POST"])
def mobility_charge_plan():
    try:
        data = request.get_json()
        battery_percentage = float(data["battery_percentage"])
        target_percentage = float(data["target_percentage"])
        battery_capacity = float(data["battery_capacity"])
        battery_health = float(data["battery_health"])
        charger_power_kw = float(data["charger_power_kw"])
        charging_efficiency = float(data.get("charging_efficiency", 0.9))

        values = (
            battery_percentage,
            target_percentage,
            battery_capacity,
            battery_health,
            charger_power_kw,
            charging_efficiency
        )
        if not all(isfinite(value) for value in values):
            raise ValueError("Charging inputs must be finite numbers.")
        if not 0 <= battery_percentage <= 100:
            raise ValueError("Battery percentage must be between 0 and 100.")
        if not 0 <= target_percentage <= 100:
            raise ValueError("Target percentage must be between 0 and 100.")
        if battery_capacity <= 0 or charger_power_kw <= 0:
            raise ValueError("Battery capacity and charger power must be positive.")
        if not 0 < battery_health <= 100:
            raise ValueError("Battery health must be greater than 0 and at most 100.")
        if not 0 < charging_efficiency <= 1:
            raise ValueError("Charging efficiency must be greater than 0 and at most 1.")

        battery = predict_battery(
            distance_km=0,
            battery_percentage=battery_percentage,
            battery_capacity=battery_capacity,
            battery_health=battery_health
        )
        energy_to_add_kwh = max(
            0,
            battery["effective_capacity_kwh"]
            * (target_percentage - battery_percentage) / 100
        )
        return jsonify({
            "success": True,
            "plan": {
                "effective_capacity_kwh": battery["effective_capacity_kwh"],
                "available_energy_kwh": battery["available_energy_kwh"],
                "energy_to_add_kwh": round(energy_to_add_kwh, 2),
                "estimated_minutes": estimate_charging_time(
                    energy_to_add_kwh,
                    charger_power_kw,
                    charging_efficiency
                ),
                "charger_power_kw": charger_power_kw,
                "current_percentage": battery_percentage,
                "target_percentage": target_percentage,
                "target_already_met": battery_percentage >= target_percentage,
                "charging_efficiency": charging_efficiency,
                "simulation": True
            }
        })
    except (ValueError, TypeError, KeyError, AttributeError) as error:
        return jsonify({
            "success": False,
            "error": str(error)
        }), 400


# =========================================
# EVIS — CHARGING INTELLIGENCE API
# =========================================

@app.route("/api/charging/candidates", methods=["POST"])
def charging_candidates():

    try:

        data = request.get_json()

        origin_lat = float(data["latitude"])
        origin_lon = float(data["longitude"])
        safe_range = float(data["safe_range_km"])

        connector = data.get(
            "connector", "type2_combo"
        )

        stations = data["stations"]

        if not (
            -90 <= origin_lat <= 90
            and -180 <= origin_lon <= 180
            and 0 <= safe_range <= 2000
        ):
            raise ValueError("Invalid location or range")

        if not isinstance(stations, list):
            raise ValueError("Stations must be a list")

        candidates = find_candidate_chargers(

            origin_lat=origin_lat,

            origin_lon=origin_lon,

            stations=stations,

            safe_range_km=safe_range,

            connector=connector

        )

        return jsonify({

            "success": True,

            "connector": connector,

            "safe_range_km": safe_range,

            "count": len(candidates),

            "candidates": candidates,

            "simulation": True

        })

    except (ValueError, TypeError, KeyError, AttributeError) as error:

        return jsonify({

            "success": False,

            "error": str(error)

        }), 400




# =========================================
# EVIS — CHARGING RECOMMENDATION API
# =========================================

@app.route("/api/charging/recommend", methods=["POST"])
def recommend_charging():

    try:

        data = request.get_json()

        latitude = float(data["latitude"])
        longitude = float(data["longitude"])
        safe_range = float(data["safe_range_km"])

        stations = data["stations"]

        connector = data.get(
            "connector", "type2_combo"
        )

        if not (
            -90 <= latitude <= 90
            and -180 <= longitude <= 180
            and 0 <= safe_range <= 2000
        ):
            raise ValueError("Invalid location or range")

        if not isinstance(stations, list):
            raise ValueError("Invalid station list")

        # Stage 1: Find compatible candidates
        candidates = find_candidate_chargers(
            origin_lat=latitude,
            origin_lon=longitude,
            stations=stations,
            safe_range_km=safe_range,
            connector=connector
        )

        # Stage 2: Verify road reachability
        verified = verify_charger_reachability(
            origin_lat=latitude,
            origin_lon=longitude,
            candidates=candidates,
            safe_range_km=safe_range,
            max_candidates=3
        )

        # Stage 3: Filter reachable stations
        reachable = [
            station for station in verified
            if station["reachable"] is True
        ]

        # Stage 4: Select nearest reachable charger
        recommended = (
            reachable[0] if reachable else None
        )

        return jsonify({

            "success": True,

            "connector": connector,

            "safe_range_km": safe_range,

            "candidate_count": len(candidates),

            "verified_count": sum(
                station["road_distance_verified"]
                for station in verified
            ),

            "reachable_count": len(reachable),

            "recommended_station": recommended,

            "evaluated_stations": verified,

            "status": (
                "CHARGER_CANDIDATE_FOUND"
                if recommended
                else "NO_REACHABLE_CHARGER_CONFIRMED"
            ),

            "availability_verified": False,

            "simulation": True

        })

    except (
        ValueError,
        TypeError,
        KeyError,
        AttributeError
    ) as error:

        return jsonify({

            "success": False,

            "error": str(error)

        }), 400

@app.route("/api/charging/journey", methods=["POST"])
def charging_journey():
    try:
        data = request.get_json()

        station = data["station"]
        destination = data["destination"]

        latitude = float(destination["latitude"])
        longitude = float(destination["longitude"])

        if not (-90 <= latitude <= 90 and
                -180 <= longitude <= 180):
            raise ValueError("Invalid destination")

        journey = calculate_charging_journey(
            station,
            latitude,
            longitude
        )

        if not journey:
            return jsonify({
                "success": False,
                "error": "Onward route unavailable"
            }), 404
        charging_plan = calculate_charging_energy(
            distance_to_charger_km=journey["distance_to_charger_km"],
            onward_distance_km=journey["onward_distance_km"]
        )

        journey["charging_plan"] = charging_plan
        journey["total_journey_minutes"] = None

        if charging_plan["feasible"]:
            journey["total_journey_minutes"] = round(
                journey["total_driving_minutes"]
                + charging_plan["charging_minutes"],
                2
            )
        return jsonify({
            "success": True,
            "journey": journey
        })

    except (KeyError, ValueError, TypeError, AttributeError):
        return jsonify({
            "success": False,
            "error": "Invalid journey data"
        }), 400

    except Exception as error:
        app.logger.warning("Charging journey failed: %s", error)

        return jsonify({
            "success": False,
            "error": "Routing service unavailable"
        }), 503
@app.route("/api/telemetry", methods=["GET"])
def vehicle_telemetry():
    telemetry = generate_telemetry()

    return jsonify({
        "success": True,
        "telemetry": telemetry
    })

if __name__ == "__main__":
    app.run(debug=True)
