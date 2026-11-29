import random
from datetime import datetime, timezone


def generate_telemetry(
    battery_percentage=20,
    speed=0,
    latitude=11.0168,
    longitude=76.9558
):

    return {
        "vehicle_id": "EVIS-EV-001",
        "timestamp": datetime.now(timezone.utc).isoformat(),

        "latitude": latitude,
        "longitude": longitude,

        "battery_percentage": round(battery_percentage, 2),
        "battery_capacity_kwh": 30,
        "battery_health": 96,

        "speed_kmh": round(speed, 1),
        "efficiency_km_per_kwh": round(
            random.uniform(4.8, 5.2), 2
        ),

        "battery_temperature": round(
            random.uniform(31, 34), 1
        ),

        "ambient_temperature": 29,
        "vehicle_load_kg": 150,

        "tyre_pressure": {
            "front_left": round(random.uniform(33.8, 34.2), 1),
            "front_right": round(random.uniform(33.8, 34.2), 1),
            "rear_left": round(random.uniform(32.8, 33.2), 1),
            "rear_right": round(random.uniform(32.8, 33.2), 1)
        },

        "simulation": True,
        "source": "EVIS_SIMULATOR"
    }