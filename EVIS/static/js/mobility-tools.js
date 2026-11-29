document.addEventListener("DOMContentLoaded", () => {
    const toolIds = ["range", "charging", "routing", "simulation"];
    const toolNames = { range: "Battery Range", charging: "Charging Planner", routing: "Route Energy", simulation: "EV Simulator" };
    const tabs = [...document.querySelectorAll(".tool-tab")];
    const panels = [...document.querySelectorAll(".tool-panel")];
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const state = {
        prediction: null,
        places: { origin: null, destination: null },
        stationPage: 1,
        stationPages: 1,
        stationRequest: 0,
        routeRequest: 0,
        telemetryLoaded: false
    };

    if (!tabs.length || !panels.length) return;

    async function requestJson(url, options) {
        const response = await fetch(url, options);
        let body;
        try {
            body = await response.json();
        } catch (error) {
            throw new Error("The EVIS service returned an unreadable response.");
        }
        if (!response.ok || body.success === false) {
            throw new Error(body.error || `Request failed (${response.status}).`);
        }
        return body;
    }

    function number(value, digits = 1) {
        const numeric = Number(value);
        return Number.isFinite(numeric) ? numeric.toLocaleString(undefined, { maximumFractionDigits: digits }) : "--";
    }

    function status(id, message, error = false) {
        const element = document.getElementById(id);
        if (!element) return;
        element.textContent = message || "";
        element.classList.toggle("error", Boolean(error));
    }

    function setTool(tool, push = false) {
        if (!toolIds.includes(tool)) tool = "range";
        tabs.forEach((tab) => {
            const selected = tab.dataset.tool === tool;
            tab.setAttribute("aria-selected", String(selected));
            tab.tabIndex = selected ? 0 : -1;
        });
        panels.forEach((panel) => { panel.hidden = panel.dataset.panel !== tool; });
        if (push) {
            const next = new URL(location.href);
            next.searchParams.set("tool", tool);
            history.pushState({ tool }, "", next);
        }
        storeRecent(tool);
        if (tool === "routing") updateRouteContext();
        if (tool === "simulation" && !state.telemetryLoaded) loadTelemetry();
    }

    function storeRecent(tool) {
        let recent = [];
        try {
            const parsed = JSON.parse(localStorage.getItem("evisMobilityRecentTools") || "[]");
            if (Array.isArray(parsed)) recent = parsed.filter((item) => toolIds.includes(item));
        } catch (error) {
            recent = [];
        }
        recent = [tool, ...recent.filter((item) => item !== tool)].slice(0, 3);
        try {
            localStorage.setItem("evisMobilityRecentTools", JSON.stringify(recent));
        } catch (error) {
            status("toolsStatus", "Recent tools could not be saved in this browser.");
        }
        renderRecent(recent);
    }

    function renderRecent(recent) {
        const wrapper = document.getElementById("recentTools");
        const links = document.getElementById("recentToolLinks");
        if (!wrapper || !links || !recent.length) {
            if (wrapper) wrapper.hidden = true;
            return;
        }
        wrapper.hidden = false;
        links.replaceChildren();
        recent.forEach((tool) => {
            const button = document.createElement("button");
            button.type = "button";
            button.textContent = toolNames[tool];
            button.addEventListener("click", () => setTool(tool, true));
            links.append(button);
        });
    }

    tabs.forEach((tab, index) => {
        tab.addEventListener("click", () => setTool(tab.dataset.tool, true));
        tab.addEventListener("keydown", (event) => {
            let nextIndex = index;
            if (event.key === "ArrowRight" || event.key === "ArrowDown") nextIndex = (index + 1) % tabs.length;
            else if (event.key === "ArrowLeft" || event.key === "ArrowUp") nextIndex = (index - 1 + tabs.length) % tabs.length;
            else if (event.key === "Home") nextIndex = 0;
            else if (event.key === "End") nextIndex = tabs.length - 1;
            else return;
            event.preventDefault();
            tabs[nextIndex].focus();
            setTool(tabs[nextIndex].dataset.tool, true);
        });
    });
    window.addEventListener("popstate", () => setTool(new URLSearchParams(location.search).get("tool")));

    document.querySelectorAll("[data-open-tool]").forEach((link) => {
        link.addEventListener("click", () => {
            const tool = link.dataset.openTool;
            if (toolIds.includes(tool)) {
                const next = new URL(location.href);
                next.searchParams.set("tool", tool);
                history.replaceState({ tool }, "", next);
                setTool(tool);
            }
        });
    });
    let recent = [];
    try {
        const saved = JSON.parse(localStorage.getItem("evisMobilityRecentTools") || "[]");
        if (Array.isArray(saved)) recent = saved.filter((item) => toolIds.includes(item)).slice(0, 3);
    } catch (error) {
        recent = [];
    }
    renderRecent(recent);
    setTool(new URLSearchParams(location.search).get("tool"));

    const input = {
        battery_capacity: document.getElementById("batteryCapacity"),
        battery_percentage: document.getElementById("batterySoc"),
        battery_health: document.getElementById("batteryHealth"),
        efficiency: document.getElementById("batteryEfficiency"),
        reserve_percentage: document.getElementById("batteryReserve"),
        distance_km: document.getElementById("journeyDistance")
    };
    const sliderOutput = [
        ["batteryCapacity", "batteryCapacityOutput", " kWh"],
        ["batterySoc", "batterySocOutput", "%"],
        ["batteryHealth", "batteryHealthOutput", "%"],
        ["batteryEfficiency", "batteryEfficiencyOutput", " km/kWh"],
        ["batteryReserve", "batteryReserveOutput", "%"]
    ];
    function batteryPayload(distance) {
        return {
            battery_percentage: Number(input.battery_percentage.value),
            battery_capacity: Number(input.battery_capacity.value),
            battery_health: Number(input.battery_health.value),
            efficiency: Number(input.efficiency.value),
            reserve_percentage: Number(input.reserve_percentage.value),
            distance_km: Number(distance === undefined ? input.distance_km.value : distance)
        };
    }
    function updateRouteContext() {
        const values = batteryPayload();
        document.getElementById("routeSocContext").textContent = `${number(values.battery_percentage, 0)}%`;
        document.getElementById("routeHealthContext").textContent = `${number(values.battery_health, 0)}%`;
        document.getElementById("routeEfficiencyContext").textContent = `${number(values.efficiency)} km/kWh`;
    }
    const batteryPack = document.getElementById("batteryPackSegments");
    for (let index = 0; index < 10; index += 1) batteryPack.append(document.createElement("span"));

    function updateSliders() {
        sliderOutput.forEach(([source, target, suffix]) => {
            document.getElementById(target).value = `${document.getElementById(source).value}${suffix}`;
        });
        const soc = Number(input.battery_percentage.value);
        const health = Number(input.battery_health.value);
        document.getElementById("socGaugeText").textContent = `${number(soc, 0)}%`;
        document.getElementById("healthGaugeText").innerHTML = `${number(health, 0)}% <small>SOH</small>`;
        document.getElementById("socGaugeValue").style.strokeDashoffset = String(371 * (1 - soc / 100));
        [...batteryPack.children].forEach((segment, i) => segment.classList.toggle("active", i < Math.round(soc / 10)));
        updateRouteContext();
    }

    function updateMetric(id, value, unit) {
        const node = document.getElementById(id);
        node.innerHTML = `${value}${unit ? ` <small>${unit}</small>` : ""}`;
        if (!reducedMotion) {
            node.animate([{ transform: "scale(1)" }, { transform: "scale(1.05)" }, { transform: "scale(1)" }], { duration: 260 });
        }
    }

    function renderPrediction(prediction) {
        state.prediction = prediction;
        updateMetric("estimatedRangeResult", number(prediction.estimated_range_km), "km");
        updateMetric("safeRangeResult", number(prediction.safe_range_km), "km");
        updateMetric("effectiveCapacityResult", number(prediction.effective_capacity_kwh), "kWh");
        updateMetric("availableEnergyResult", number(prediction.available_energy_kwh), "kWh");
        updateMetric("journeyEnergyResult", number(prediction.energy_required_kwh), "kWh");
        updateMetric("arrivalBatteryResult", prediction.arrival_battery_percentage === null ? "Not reachable" : `${number(prediction.arrival_battery_percentage)}%`);
        document.getElementById("arrivalBatteryNote").textContent = prediction.charging_required ? "Reserve may not be maintained" : "Simulated destination battery";
        document.getElementById("rangeRecommendation").textContent = prediction.recommendation;
        const reserve = prediction.effective_capacity_kwh * prediction.reserve_percentage / 100;
        const remaining = Math.max(0, prediction.available_energy_kwh - prediction.energy_required_kwh - reserve);
        const total = Math.max(prediction.available_energy_kwh, prediction.energy_required_kwh + reserve, 0.01);
        [["journeyEnergyBar", prediction.energy_required_kwh], ["reserveEnergyBar", reserve], ["remainingEnergyBar", remaining]].forEach(([id, value]) => {
            document.getElementById(id).style.width = `${Math.min(100, Math.max(0, value / total * 100))}%`;
        });
        document.getElementById("journeyEnergyBarValue").textContent = `${number(prediction.energy_required_kwh)} kWh`;
        document.getElementById("reserveEnergyBarValue").textContent = `${number(reserve)} kWh`;
        document.getElementById("remainingEnergyBarValue").textContent = `${number(remaining)} kWh`;
        const badge = document.getElementById("chargingRequiredBadge");
        badge.textContent = prediction.charging_required ? "CHARGING MAY BE NEEDED" : "RESERVE MAINTAINED";
        badge.className = `energy-status-badge ${prediction.destination_reachable ? (prediction.charging_required ? "warning" : "safe") : "danger"}`;
    }

    let predictionSeq = 0;
    let predictionTimer;
    async function calculateRange() {
        const sequence = ++predictionSeq;
        status("rangeStatus", "Updating battery prediction…");
        try {
            const query = new URLSearchParams();
            Object.entries(batteryPayload()).forEach(([key, value]) => query.set(key, String(value)));
            const result = await requestJson(`/api/battery/predict?${query}`);
            if (sequence !== predictionSeq) return;
            renderPrediction(result.prediction);
            status("rangeStatus", "Scenario updated using the EVIS battery prediction backend.");
        } catch (error) {
            if (sequence === predictionSeq) status("rangeStatus", error.message, true);
        }
    }
    document.getElementById("rangeForm").addEventListener("submit", (event) => { event.preventDefault(); calculateRange(); });
    Object.values(input).forEach((field) => field.addEventListener("input", () => {
        updateSliders();
        clearTimeout(predictionTimer);
        predictionTimer = setTimeout(calculateRange, 180);
    }));
    updateSliders();
    calculateRange();

    document.getElementById("chargeForm").addEventListener("submit", async (event) => {
        event.preventDefault();
        status("chargeStatus", "Estimating charging session…");
        const payload = {
            battery_percentage: Number(document.getElementById("chargeSoc").value),
            target_percentage: Number(document.getElementById("chargeTarget").value),
            battery_capacity: Number(document.getElementById("chargeCapacity").value),
            battery_health: Number(document.getElementById("chargeHealth").value),
            charger_power_kw: Number(document.getElementById("chargerPower").value)
        };
        try {
            const result = await requestJson("/api/mobility/charge-plan", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload)
            });
            const plan = result.plan;
            const duration = Math.ceil(plan.estimated_minutes);
            const hours = Math.floor(duration / 60);
            document.getElementById("chargeDurationResult").innerHTML = `${hours ? `${hours}h ${duration % 60}m` : `${duration} min`}<small> estimate</small>`;
            document.getElementById("chargeEnergyResult").textContent = `${number(plan.energy_to_add_kwh)} kWh`;
            document.getElementById("chargeEffectiveResult").textContent = `${number(plan.effective_capacity_kwh)} kWh`;
            document.getElementById("chargeSummary").textContent = plan.target_already_met
                ? "The scenario is already at or above the selected target."
                : `Approximate time at ${number(plan.charger_power_kw, 0)} kW with 90% assumed efficiency.`;
            status("chargeStatus", "Estimate complete; real duration varies with the vehicle and charger.");
        } catch (error) {
            status("chargeStatus", error.message, true);
        }
    });

    const stationInput = document.getElementById("stationSearchInput");
    const stationResults = document.getElementById("stationResults");
    const stationPagination = document.getElementById("stationPagination");
    let stationTimer;
    function mapStationUrl(station) {
        const params = new URLSearchParams({
            evis_action: "map",
            evis_lat: String(station.latitude),
            evis_lon: String(station.longitude),
            evis_station_id: String(station.id || ""),
            evis_station_name: String(station.name || "EV charging station")
        });
        return `/navigate?${params}`;
    }
    function stationCard(station) {
        const card = document.createElement("article");
        card.className = "station-result-card";
        const header = document.createElement("div");
        header.className = "station-result-top";
        const title = document.createElement("h5");
        title.textContent = station.name || "Unnamed charging station";
        const distance = document.createElement("span");
        distance.className = "station-score";
        distance.textContent = station.distance_km == null ? "RECORDED" : `${number(station.distance_km)} km`;
        header.append(title, distance);
        card.append(header);
        const details = [];
        if (station.operator && station.operator !== "Unknown") details.push(`Operator: ${station.operator}`);
        if (station.capacity && station.capacity !== "Unknown") details.push(`Capacity: ${station.capacity}`);
        if (station.opening_hours && station.opening_hours !== "Unknown") details.push(`Hours: ${station.opening_hours}`);
        if (Number.isFinite(Number(station.latitude)) && Number.isFinite(Number(station.longitude))) details.push(`Coordinates: ${Number(station.latitude).toFixed(4)}, ${Number(station.longitude).toFixed(4)}`);
        const paragraph = document.createElement("p");
        paragraph.textContent = details.join(" · ") || "Operator, capacity and opening hours not recorded.";
        card.append(paragraph);
        const chips = document.createElement("div");
        chips.className = "station-detail-chips";
        const connectors = Object.entries(station.connectors || {});
        if (connectors.length) {
            connectors.slice(0, 5).forEach(([key, value]) => {
                const chip = document.createElement("span");
                chip.textContent = `${key.replace(/^socket:/i, "").replace(/_/g, " ")}${value ? ` · ${value}` : ""}`;
                chips.append(chip);
            });
        } else {
            const chip = document.createElement("span");
            chip.textContent = "Connector details not recorded";
            chips.append(chip);
        }
        card.append(chips);
        const availability = document.createElement("p");
        availability.className = "station-availability";
        availability.textContent = "Recorded station data · live availability unverified";
        card.append(availability);
        if (Number.isFinite(Number(station.latitude)) && Number.isFinite(Number(station.longitude))) {
            const link = document.createElement("a");
            link.href = mapStationUrl(station);
            link.textContent = "Locate on map";
            const icon = document.createElement("i");
            icon.setAttribute("data-lucide", "map-pin");
            link.append(icon);
            card.append(link);
        }
        return card;
    }
    async function searchStations(page = 1) {
        const query = stationInput.value.trim();
        if (query.length < 2) {
            stationResults.replaceChildren();
            stationPagination.hidden = true;
            status("stationSearchStatus", "Enter at least 2 characters to search the complete station snapshot.");
            return;
        }
        state.stationPage = page;
        const sequence = ++state.stationRequest;
        status("stationSearchStatus", "Searching all recorded charging stations…");
        const params = new URLSearchParams({ q: query, limit: "8", page: String(page) });
        try {
            const result = await requestJson(`/api/stations/search?${params}`);
            if (sequence !== state.stationRequest) return;
            state.stationPages = result.pages || 1;
            document.getElementById("stationDatasetCount").textContent = `${result.total_records} records · live status unverified`;
            stationResults.replaceChildren();
            if (!result.stations.length) {
                const empty = document.createElement("div");
                empty.className = "station-empty";
                empty.textContent = "No recorded station matches. Try another station, operator or connector.";
                stationResults.append(empty);
            } else {
                result.stations.forEach((station) => stationResults.append(stationCard(station)));
            }
            stationPagination.hidden = state.stationPages <= 1;
            document.getElementById("previousStationPage").disabled = page <= 1;
            document.getElementById("nextStationPage").disabled = page >= state.stationPages;
            document.getElementById("stationPageLabel").textContent = `Page ${page} of ${state.stationPages} · ${result.total_matches} matches`;
            status("stationSearchStatus", `${result.total_matches} matches in the complete ${result.total_records}-station snapshot.`);
            if (window.lucide) window.lucide.createIcons();
        } catch (error) {
            if (sequence === state.stationRequest) status("stationSearchStatus", error.message, true);
        }
    }
    document.getElementById("stationSearchForm").addEventListener("submit", (event) => { event.preventDefault(); clearTimeout(stationTimer); searchStations(); });
    stationInput.addEventListener("input", () => { clearTimeout(stationTimer); stationTimer = setTimeout(() => searchStations(1), 300); });
    document.getElementById("previousStationPage").addEventListener("click", () => { if (state.stationPage > 1) searchStations(state.stationPage - 1); });
    document.getElementById("nextStationPage").addEventListener("click", () => { if (state.stationPage < state.stationPages) searchStations(state.stationPage + 1); });

    const placeInputs = { origin: document.getElementById("routeOrigin"), destination: document.getElementById("routeDestination") };
    const placeTimers = { origin: null, destination: null };
    const placeRequests = { origin: 0, destination: 0 };
    function placeName(place) { return place.name || place.city || place.address || "Selected location"; }
    function renderPlaces(role, places) {
        const list = document.getElementById(`${role}Suggestions`);
        list.replaceChildren();
        if (!places.length) { list.hidden = true; return; }
        places.forEach((place, index) => {
            const option = document.createElement("button");
            option.type = "button";
            option.className = "place-suggestion";
            option.setAttribute("role", "option");
            option.id = `${role}Suggestion${index}`;
            const icon = document.createElement("i");
            icon.setAttribute("data-lucide", "map-pin");
            const content = document.createElement("span");
            const title = document.createElement("strong");
            title.textContent = placeName(place);
            const address = document.createElement("small");
            address.textContent = place.address || [place.city, place.state, place.country].filter(Boolean).join(", ");
            content.append(title, address);
            option.append(icon, content);
            option.addEventListener("click", () => {
                state.places[role] = place;
                placeInputs[role].value = placeName(place);
                placeInputs[role].setAttribute("aria-expanded", "false");
                list.hidden = true;
            });
            list.append(option);
        });
        list.hidden = false;
        placeInputs[role].setAttribute("aria-expanded", "true");
        if (window.lucide) window.lucide.createIcons();
    }
    async function searchPlaces(role) {
        const query = placeInputs[role].value.trim();
        const sequence = ++placeRequests[role];
        if (query.length < 3) { renderPlaces(role, []); return; }
        try {
            const results = await requestJson(`/api/search?q=${encodeURIComponent(query)}`);
            if (sequence !== placeRequests[role] || !Array.isArray(results)) return;
            renderPlaces(role, results);
        } catch (error) {
            if (sequence === placeRequests[role]) {
                renderPlaces(role, []);
                status("routeStatus", error.message, true);
            }
        }
    }
    Object.entries(placeInputs).forEach(([role, field]) => {
        field.setAttribute("aria-expanded", "false");
        field.addEventListener("input", () => {
            state.places[role] = null;
            clearTimeout(placeTimers[role]);
            placeTimers[role] = setTimeout(() => searchPlaces(role), 300);
        });
        field.addEventListener("keydown", (event) => {
            const options = [...document.getElementById(`${role}Suggestions`).querySelectorAll(".place-suggestion")];
            if (event.key === "ArrowDown" && options.length) { event.preventDefault(); options[0].focus(); }
            if (event.key === "Escape") { document.getElementById(`${role}Suggestions`).hidden = true; field.setAttribute("aria-expanded", "false"); }
            if (event.key === "Enter" && options.length) { event.preventDefault(); options[0].click(); }
        });
    });
    document.addEventListener("click", (event) => {
        Object.entries(placeInputs).forEach(([role, field]) => {
            const list = document.getElementById(`${role}Suggestions`);
            if (!field.contains(event.target) && !list.contains(event.target)) {
                list.hidden = true;
                field.setAttribute("aria-expanded", "false");
            }
        });
    });

    document.getElementById("routeForm").addEventListener("submit", async (event) => {
        event.preventDefault();
        const origin = state.places.origin;
        const destination = state.places.destination;
        if (!origin || !destination) { status("routeStatus", "Select an origin and destination from the location suggestions first.", true); return; }
        const sequence = ++state.routeRequest;
        status("routeStatus", "Requesting road route alternatives…");
        document.getElementById("routeResults").replaceChildren();
        try {
            const routeData = await requestJson("/api/routes", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    origin: { latitude: origin.latitude, longitude: origin.longitude },
                    destination: { latitude: destination.latitude, longitude: destination.longitude }
                })
            });
            const alternatives = await Promise.all(routeData.routes.map(async (route) => {
                const query = new URLSearchParams();
                Object.entries(batteryPayload(route.distance_km)).forEach(([key, value]) => query.set(key, String(value)));
                const prediction = await requestJson(`/api/battery/predict?${query}`);
                return { route, prediction: prediction.prediction };
            }));
            if (sequence !== state.routeRequest) return;
            renderRoutes(alternatives);
            status("routeStatus", `Compared ${alternatives.length} road route${alternatives.length === 1 ? "" : "s"} with the current battery scenario.`);
        } catch (error) {
            if (sequence === state.routeRequest) status("routeStatus", error.message, true);
        }
    });
    function renderRoutes(alternatives) {
        const container = document.getElementById("routeResults");
        container.replaceChildren();
        alternatives.forEach(({ route, prediction }, index) => {
            const card = document.createElement("article");
            card.className = "route-result-card";
            const heading = document.createElement("h4");
            heading.textContent = `Road alternative ${index + 1}`;
            const metrics = document.createElement("div");
            metrics.className = "route-result-metrics";
            [["Distance", `${number(route.distance_km)} km`], ["Drive time", `${number(route.duration_minutes, 0)} min`], ["Journey energy", `${number(prediction.energy_required_kwh)} kWh`]].forEach(([label, value]) => {
                const item = document.createElement("div");
                const title = document.createElement("span");
                title.textContent = label;
                const output = document.createElement("strong");
                output.textContent = value;
                item.append(title, output);
                metrics.append(item);
            });
            const note = document.createElement("p");
            note.textContent = prediction.destination_reachable
                ? `Estimated arrival battery: ${number(prediction.arrival_battery_percentage)}%. ${prediction.charging_required ? "Reserve may not be maintained." : "Configured reserve is maintained."}`
                : "This route exceeds estimated range in this scenario; evaluate charging options.";
            const navigate = document.createElement("a");
            navigate.className = "inline-tool-link";
            const params = new URLSearchParams({
                evis_action: "destination",
                evis_name: placeName(state.places.destination),
                evis_lat: String(state.places.destination.latitude),
                evis_lon: String(state.places.destination.longitude)
            });
            navigate.href = `/navigate?${params}`;
            navigate.textContent = "Open destination in Navigate";
            card.append(heading, metrics, note, navigate);
            container.append(card);
        });
    }

    document.getElementById("simulationForm").addEventListener("submit", async (event) => {
        event.preventDefault();
        status("simulationStatus", "Running scenario through the EVIS battery prediction backend…");
        try {
            const distance = Number(document.getElementById("simulationDistance").value);
            const speed = Number(document.getElementById("simulationSpeed").value);
            const query = new URLSearchParams();
            Object.entries(batteryPayload(distance)).forEach(([key, value]) => query.set(key, String(value)));
            const result = await requestJson(`/api/battery/predict?${query}`);
            const prediction = result.prediction;
            const arrival = prediction.arrival_battery_percentage;
            document.getElementById("simulationSocResult").textContent = arrival === null ? "--%" : `${number(arrival)}%`;
            document.getElementById("simulationOutcome").textContent = !prediction.destination_reachable ? "Charge stop required" : prediction.charging_required ? "Reserve at risk" : "Scenario reachable";
            document.getElementById("simulationOutcomeNote").textContent = prediction.recommendation;
            document.getElementById("simulationEnergyResult").textContent = `${number(prediction.energy_required_kwh)} kWh`;
            document.getElementById("simulationTimeResult").textContent = `${number(distance / speed * 60, 0)} min`;
            document.getElementById("simulationGaugeValue").style.strokeDashoffset = arrival === null ? "308" : String(308 * (1 - arrival / 100));
            document.getElementById("simulationProgress").style.width = "0";
            document.getElementById("simulationVehicleMarker").style.left = "0";
            requestAnimationFrame(() => {
                document.getElementById("simulationProgress").style.width = "100%";
                document.getElementById("simulationVehicleMarker").style.left = "100%";
            });
            status("simulationStatus", "Scenario complete · values are illustrative, not vehicle measurements.");
        } catch (error) {
            status("simulationStatus", error.message, true);
        }
    });
    document.getElementById("resetSimulation").addEventListener("click", () => {
        document.getElementById("simulationDistance").value = "40";
        document.getElementById("simulationSpeed").value = "50";
        document.getElementById("simulationSocResult").textContent = "--%";
        document.getElementById("simulationOutcome").textContent = "Awaiting scenario";
        document.getElementById("simulationOutcomeNote").textContent = "No live vehicle is connected to this simulator.";
        document.getElementById("simulationEnergyResult").textContent = "-- kWh";
        document.getElementById("simulationTimeResult").textContent = "--";
        document.getElementById("simulationGaugeValue").style.strokeDashoffset = "308";
        document.getElementById("simulationProgress").style.width = "0";
        document.getElementById("simulationVehicleMarker").style.left = "0";
        status("simulationStatus", "Scenario reset.");
    });

    async function loadTelemetry() {
        const button = document.getElementById("refreshTelemetry");
        button.disabled = true;
        button.textContent = "Loading…";
        status("telemetryStatus", "Requesting an illustrative simulator snapshot…");
        try {
            const result = await requestJson("/api/telemetry");
            const data = result.telemetry;
            document.getElementById("telemetryBattery").textContent = `${number(data.battery_percentage)}%`;
            document.getElementById("telemetryHealth").textContent = `${number(data.battery_health, 0)}%`;
            document.getElementById("telemetryEfficiency").textContent = `${number(data.efficiency_km_per_kwh)} km/kWh`;
            document.getElementById("telemetrySpeed").textContent = `${number(data.speed_kmh, 0)} km/h`;
            document.getElementById("telemetryTemperature").textContent = `${number(data.battery_temperature)} °C`;
            const date = new Date(data.timestamp);
            document.getElementById("telemetryTimestamp").textContent = Number.isNaN(date.getTime()) ? "Not available" : date.toLocaleTimeString();
            state.telemetryLoaded = true;
            status("telemetryStatus", "Snapshot received from EVIS_SIMULATOR. Values are simulated, not live.");
        } catch (error) {
            status("telemetryStatus", error.message, true);
        } finally {
            button.disabled = false;
            button.textContent = "Refresh snapshot";
        }
    }
    document.getElementById("refreshTelemetry").addEventListener("click", loadTelemetry);
    if (window.lucide) window.lucide.createIcons();
});
