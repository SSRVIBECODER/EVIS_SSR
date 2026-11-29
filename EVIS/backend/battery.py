
import math

# =========================================
# EVIS — BATTERY INTELLIGENCE ENGINE
# =========================================

def predict_battery(
    distance_km,
    battery_percentage=20,
    battery_capacity=30,
    efficiency=5,
    battery_health=96,
    reserve_percentage=5
):

    # Validate numerical inputs
    parameters = [
        distance_km,
        battery_percentage,
        battery_capacity,
        efficiency,
        battery_health,
        reserve_percentage
    ]

    if not all(math.isfinite(value) for value in parameters):
        raise ValueError("All parameters must be finite numbers")

    if distance_km < 0:
        raise ValueError("Distance cannot be negative")

    if not 0 <= battery_percentage <= 100:
        raise ValueError("Invalid battery percentage")

    if battery_capacity <= 0:
        raise ValueError("Invalid battery capacity")

    if efficiency <= 0:
        raise ValueError("Invalid vehicle efficiency")

    if not 0 < battery_health <= 100:
        raise ValueError("Invalid battery health")

    if not 0 <= reserve_percentage < 100:
        raise ValueError("Invalid battery reserve")

    # Effective battery capacity after degradation
    effective_capacity = (
        battery_capacity * battery_health / 100
    )

    # Current available battery energy
    available_energy = (
        effective_capacity * battery_percentage / 100
    )

    # Minimum battery reserve
    reserve_energy = (
        effective_capacity * reserve_percentage / 100
    )

    # Maximum estimated driving range
    estimated_range = available_energy * efficiency

    # Estimated range while maintaining reserve
    safe_range = max(
        0,
        available_energy - reserve_energy
    ) * efficiency

    # Energy required for the journey
    energy_required = distance_km / efficiency

    # Remaining energy after completing the journey
    remaining_energy = available_energy - energy_required

    # Destination feasibility
    destination_reachable = remaining_energy >= 0

    # Predicted arrival battery percentage
    if destination_reachable:

        arrival_battery = (
            remaining_energy / effective_capacity
        ) * 100

        arrival_battery = round(arrival_battery, 2)

    else:

        arrival_battery = None

    # Determine whether charging is required
    charging_required = remaining_energy < reserve_energy

    # Additional energy needed to maintain reserve
    energy_deficit = max(
        0,
        energy_required + reserve_energy - available_energy
    )

    # Generate journey recommendation
    if not destination_reachable:

        status = "INSUFFICIENT_RANGE"

        recommendation = (
            "Insufficient battery range. "
            "A compatible charging stop must be evaluated."
        )

    elif charging_required:

        status = "LOW_ARRIVAL_BATTERY"

        recommendation = (
            "Destination is reachable in the simulation, "
            "but the battery reserve will not be maintained."
        )

    else:

        status = "JOURNEY_FEASIBLE"

        recommendation = (
            "Estimated battery energy is sufficient "
            "to complete the journey with the configured reserve."
        )

    # Return structured prediction
    return {

        "battery_percentage": battery_percentage,

        "battery_capacity_kwh": battery_capacity,

        "battery_health_percentage": battery_health,

        "efficiency_km_per_kwh": efficiency,

        "reserve_percentage": reserve_percentage,

        "effective_capacity_kwh": round(
            effective_capacity, 2
        ),

        "available_energy_kwh": round(
            available_energy, 2
        ),

        "estimated_range_km": round(
            estimated_range, 2
        ),

        "safe_range_km": round(
            safe_range, 2
        ),

        "distance_km": round(distance_km, 2),

        "energy_required_kwh": round(
            energy_required, 2
        ),

        "arrival_battery_percentage": arrival_battery,

        "energy_deficit_kwh": round(
            energy_deficit, 2
        ),

        "charging_required": charging_required,

        "destination_reachable": destination_reachable,

        "status": status,

        "recommendation": recommendation,

        "simulation": True

    }


# =========================================
# INDEPENDENT ENGINE TEST
# =========================================

if __name__ == "__main__":

    result = predict_battery(distance_km=55)

    print("\nEVIS BATTERY INTELLIGENCE")
    print("=" * 45)

    for key, value in result.items():
        print(f"{key}: {value}")

    print("=" * 45)
