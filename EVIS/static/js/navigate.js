document.addEventListener("DOMContentLoaded", () => {

    // Initialize EVIS interface icons
    if (window.lucide) {
        lucide.createIcons();
        console.log("EVIS icons initialized successfully.");
    } else {
        console.error("Lucide icon library failed to load.");
    }

});
document.addEventListener("DOMContentLoaded", () => {

    const panel = document.getElementById("vehicleStatusPanel");

    const minimizeButton = document.getElementById(
        "minimizeVehiclePanel"
    );

    const openButton = document.getElementById(
        "openVehiclePanel"
    );

    const maximizeButton = document.getElementById(
        "maximizeVehiclePanel"
    );

    if (!panel) return;

    function setPanelState(state) {

        panel.dataset.state = state;

        console.log("EVIS vehicle panel:", state);

        window.dispatchEvent(new Event("resize"));
    }

    minimizeButton.addEventListener("click", () => {
        setPanelState("minimized");
    });

    openButton.addEventListener("click", () => {
        setPanelState("normal");
    });

    maximizeButton.addEventListener("click", () => {
        setPanelState("maximized");
    });

    document.addEventListener("keydown", (event) => {
        if (event.key === "Escape") {
            setPanelState("normal");
        }
    });

});

/* =========================================
   EVIS GPS — MAP INITIALIZATION
   ========================================= */

let evisMap;
let pendingNavigationPlace = null;
let pendingStationSelection = null;
let placePreviewMarker = null;

function onMapReadyForSearchHandoff() {
    if (pendingNavigationPlace) {
        const place = pendingNavigationPlace;
        pendingNavigationPlace = null;
        showNavigationPlace(place);
    }
    if (pendingStationSelection) {
        const station = pendingStationSelection;
        pendingStationSelection = null;
        highlightSelectedStation(station);
    }
}

document.addEventListener("DOMContentLoaded", () => {

    if (typeof maplibregl === "undefined") {
        console.error("MapLibre failed to load.");
        return;
    }

    const mapContainer = document.getElementById("map");

    // Remove the existing map placeholder
    mapContainer.innerHTML = "";

  
// Initialize EVIS geographical map
    evisMap = new maplibregl.Map({

        container: "map",

        // EVIS Premium Dark Vector Map
        style: "https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json",

        // Default location: Coimbatore
        center: [76.9558, 11.0168],

        zoom: 12,

        pitch: 0,

        bearing: 0,

        maxZoom: 19,

        minZoom: 3,

        antialias: true

    });
    evisMap.on("load", onMapReadyForSearchHandoff);

    // Map scale indicator
    evisMap.addControl(
        new maplibregl.ScaleControl({
            maxWidth: 100,
            unit: "metric"
        }),
        "bottom-left"
    );

    // Automatically resize when panels expand
    const mapObserver = new ResizeObserver(() => {
        evisMap.resize();
    });

    mapObserver.observe(mapContainer);

   
// EVIS Titanium Map Styling
evisMap.on("load", () => {

    const layers = evisMap.getStyle().layers;

    layers.forEach(layer => {

        const id = layer.id.toLowerCase();

        // Midnight background
        if (layer.type === "background") {
            evisMap.setPaintProperty(
                layer.id,
                "background-color",
                "#0c141e"
            );
        }

        // Geographical surfaces
        if (layer.type === "fill") {

            let color;

            if (id.includes("water")) {
                color = "#16455e";
            }

            else if (/park|grass|forest/.test(id)) {
                color = "#18382f";
            }

            else if (id.includes("building")) {
                color = "#202c38";
            }

            else if (/landuse|landcover/.test(id)) {
                color = "#14202b";
            }

            if (color) {
                evisMap.setPaintProperty(
                    layer.id,
                    "fill-color",
                    color
                );
            }
        }

        // Titanium road colours
        if (
            layer.type === "line" &&
            /road|street|highway|motorway|bridge/.test(id)
        ) {

            let color = "#2c3d4c";

            if (/casing|outline/.test(id)) {
                color = "#17232e";
            }

            else if (/motorway|trunk|primary/.test(id)) {
                color = "#8296a8";
            }

            else if (/secondary|tertiary/.test(id)) {
                color = "#526b7e";
            }

            evisMap.setPaintProperty(
                layer.id,
                "line-color",
                color
            );
        }

        // Premium typography
        if (
            layer.type === "symbol" &&
            layer.layout &&
            layer.layout["text-field"]
        ) {

            evisMap.setLayoutProperty(
                layer.id,
                "text-transform",
                "none"
            );

            evisMap.setPaintProperty(
                layer.id,
                "text-color",
                /city|place|capital/.test(id)
                    ? "#f0f4f8"
                    : "#a1b5c5"
            );

            evisMap.setPaintProperty(
                layer.id,
                "text-halo-color",
                "#0c141e"
            );

            evisMap.setPaintProperty(
                layer.id,
                "text-halo-width",
                1.2
            );
        }

    });

    console.log("EVIS Titanium Map Theme Activated.");

});


    // Map error monitoring
    evisMap.on("error", (event) => {
        console.error("EVIS Map Error:", event.error);
    });

});

// =========================================
// EVIS GPS — FUNCTIONAL MAP CONTROLS
// =========================================

document.addEventListener("DOMContentLoaded", () => {

    if (!evisMap) return;

    // Zoom in
    document.getElementById("zoomIn")
        .addEventListener("click", () => {
            evisMap.zoomIn({ duration: 400 });
        });

    // Zoom out
    document.getElementById("zoomOut")
        .addEventListener("click", () => {
            evisMap.zoomOut({ duration: 400 });
        });

    // Recenter map
    document.getElementById("recenterMap")
        .addEventListener("click", () => {
            evisMap.flyTo({
                center: [76.9558, 11.0168],
                zoom: 12,
                pitch: 0,
                bearing: 0,
                duration: 1200
            });
        });

    // Reset compass orientation
    document.getElementById("mapCompass")
        .addEventListener("click", () => {
            evisMap.easeTo({
                bearing: 0,
                pitch: 0,
                duration: 600
            });
        });

    console.log("EVIS GPS controls activated.");

});

// =========================================
// EVIS GPS — LOCATION AUTOCOMPLETE
// =========================================

const selectedLocations = {
    origin: null,
    destination: null
};

function normalizeHandoffLocation(place) {
    if (!place || typeof place !== "object") return null;
    const name = typeof place.name === "string" ? place.name.trim().slice(0, 300) : "";
    const latitude = Number(place.latitude);
    const longitude = Number(place.longitude);
    if (
        !name ||
        !Number.isFinite(latitude) ||
        !Number.isFinite(longitude) ||
        latitude < -90 || latitude > 90 ||
        longitude < -180 || longitude > 180
    ) {
        return null;
    }
    return { ...place, name, latitude, longitude };
}

function showNavigationPlace(place) {
    const normalizedPlace = normalizeHandoffLocation(place);
    if (!normalizedPlace) return;
    if (!evisMap || !evisMap.isStyleLoaded()) {
        pendingNavigationPlace = normalizedPlace;
        return;
    }

    evisMap.flyTo({
        center: [normalizedPlace.longitude, normalizedPlace.latitude],
        zoom: 13,
        duration: 1000
    });

    if (placePreviewMarker) placePreviewMarker.remove();
    placePreviewMarker = new maplibregl.Marker({ color: "#e9bd75" })
        .setLngLat([normalizedPlace.longitude, normalizedPlace.latitude])
        .addTo(evisMap);
}

function applyNavigationPlace(role, place) {
    if (role !== "origin" && role !== "destination") return false;
    const normalizedPlace = normalizeHandoffLocation(place);
    const input = document.getElementById(role);
    if (!normalizedPlace || !input) return false;

    input.value = normalizedPlace.name;
    selectedLocations[role] = normalizedPlace;
    showNavigationPlace(normalizedPlace);
    if (role === "origin") scheduleRangePrediction();
    return true;
}

function planFromCurrentLocation(destination) {
    const originInput = document.getElementById("origin");
    const routeList = document.getElementById("routeList");
    const journeyForm = document.getElementById("journeyForm");
    const explainMissingOrigin = () => {
        if (routeList) {
            routeList.textContent =
                "Destination added. Choose a starting location to plan the simulated journey.";
        }
        if (originInput) originInput.focus();
    };

    if (!navigator.geolocation) {
        explainMissingOrigin();
        return;
    }

    navigator.geolocation.getCurrentPosition(
        (position) => {
            const origin = normalizeHandoffLocation({
                name: "Current location",
                latitude: position.coords.latitude,
                longitude: position.coords.longitude
            });
            if (!origin || !applyNavigationPlace("destination", destination)) {
                explainMissingOrigin();
                return;
            }
            originInput.value = origin.name;
            selectedLocations.origin = origin;
            showNavigationPlace(destination);
            scheduleRangePrediction();

            if (evisMap && !evisMap.isStyleLoaded()) {
                evisMap.once("load", () => journeyForm.requestSubmit());
            } else {
                journeyForm.requestSubmit();
            }
        },
        () => {
            if (applyNavigationPlace("destination", destination)) {
                explainMissingOrigin();
            }
        },
        { maximumAge: 300000, timeout: 8000 }
    );
}

window.addEventListener("evis-place-selected", (event) => {
    const { role, place } = event.detail || {};
    applyNavigationPlace(role, place);
});

function highlightSelectedStation(station) {
    const button = document.getElementById("showChargers");
    const latitude = Number(station.latitude);
    const longitude = Number(station.longitude);
    if (
        !evisMap ||
        !button ||
        !station.id ||
        !Number.isFinite(latitude) ||
        !Number.isFinite(longitude) ||
        latitude < -90 || latitude > 90 ||
        longitude < -180 || longitude > 180
    ) {
        return;
    }

    evisMap.flyTo({
        center: [longitude, latitude],
        zoom: 15,
        duration: 1200
    });

    if (!chargersVisible) {
        button.click();
    }

    let attempts = 0;
    const startedAt = Date.now();
    const highlight = window.setInterval(() => {
        attempts += 1;
        const marker = chargingMarkers.find((item) =>
            item.getElement().dataset.stationId === String(station.id)
        );

        if (marker) {
            window.clearInterval(highlight);
            marker.togglePopup();
            marker.getElement().className =
                `${marker.getElement().className} ev-selected-charger`;
        } else if (attempts >= 30 || Date.now() - startedAt >= 6000) {
            window.clearInterval(highlight);
        }
    }, 200);
}

window.addEventListener("evis-station-selected", (event) => {
    const station = event.detail;
    if (
        !station ||
        !station.id ||
        !Number.isFinite(Number(station.latitude)) ||
        !Number.isFinite(Number(station.longitude)) ||
        Number(station.latitude) < -90 ||
        Number(station.latitude) > 90 ||
        Number(station.longitude) < -180 ||
        Number(station.longitude) > 180
    ) {
        return;
    }
    if (!evisMap || !evisMap.isStyleLoaded()) {
        pendingStationSelection = station;
        return;
    }
    highlightSelectedStation(station);
});

document.addEventListener("DOMContentLoaded", () => {
    const parameters = new URLSearchParams(window.location.search);
    const action = parameters.get("evis_action");
    const stationId = parameters.get("evis_station_id");
    const rawLatitude = parameters.get("evis_lat");
    const rawLongitude = parameters.get("evis_lon");
    const latitude = rawLatitude && rawLatitude.trim() ? Number(rawLatitude) : NaN;
    const longitude = rawLongitude && rawLongitude.trim() ? Number(rawLongitude) : NaN;

    if (
        (action || stationId) &&
        rawLatitude &&
        rawLongitude &&
        Number.isFinite(latitude) &&
        Number.isFinite(longitude) &&
        latitude >= -90 && latitude <= 90 &&
        longitude >= -180 && longitude <= 180
    ) {
        if (stationId && stationId.length <= 100) {
            window.dispatchEvent(new CustomEvent("evis-station-selected", {
                detail: {
                    id: stationId,
                    name: (parameters.get("evis_station_name") || "EV charging station").slice(0, 300),
                    latitude,
                    longitude
                }
            }));
        } else {
            const place = normalizeHandoffLocation({
                name: parameters.get("evis_name") || "",
                latitude,
                longitude
            });
            if (place && action === "map") {
                showNavigationPlace(place);
            } else if (place && action === "origin") {
                applyNavigationPlace("origin", place);
            } else if (place && action === "destination") {
                applyNavigationPlace("destination", place);
            } else if (place && action === "plan") {
                planFromCurrentLocation(place);
            }
        }
    }

    for (const key of ["evis_action", "evis_name", "evis_lat", "evis_lon", "evis_station_id", "evis_station_name"]) {
        parameters.delete(key);
    }
    const remainingQuery = parameters.toString();
    if (window.location.search.includes("evis_")) {
        const cleanUrl = `${window.location.pathname}${remainingQuery ? `?${remainingQuery}` : ""}${window.location.hash}`;
        window.history.replaceState(null, "", cleanUrl);
    }
});

document.addEventListener("DOMContentLoaded", () => {

    function setupAutocomplete(inputId) {

        const input = document.getElementById(inputId);

        if (!input) return;

        const container = input.closest(".location-field");

        const dropdown = document.createElement("div");

        dropdown.className = "location-suggestions";
        dropdown.hidden = true;

        container.appendChild(dropdown);

        let timer;
        let controller;

        input.addEventListener("input", () => {

            clearTimeout(timer);

            if (controller) controller.abort();

            selectedLocations[inputId] = null;

            dropdown.hidden = true;

            const query = input.value.trim();

            if (query.length < 3) return;

            timer = setTimeout(async () => {

                controller = new AbortController();

                try {

                    const response = await fetch(
                        `/api/search?q=${encodeURIComponent(query)}`,
                        { signal: controller.signal }
                    );

                    if (!response.ok) {
                        throw new Error("Search unavailable");
                    }

                    const locations = await response.json();

                    if (input.value.trim() !== query) return;

                    dropdown.replaceChildren();

                    locations.forEach(location => {

                        const item = document.createElement("button");

                        item.type = "button";
                        item.className = "location-suggestion";

                        const name = document.createElement("strong");

                        name.textContent = location.name;

                        const details = document.createElement("small");

                        details.textContent = [
                            location.city,
                            location.state,
                            location.country
                        ].filter(Boolean).join(", ");

                        item.append(name, details);

                        item.addEventListener("click", () => {

                            input.value = location.name;

                            selectedLocations[inputId] = location;

                            dropdown.hidden = true;

                            evisMap.flyTo({
                                center: [
                                    location.longitude,
                                    location.latitude
                                ],
                                zoom: 13,
                                duration: 1000
                            });

                            console.log(
                                "EVIS selected location:",
                                inputId,
                                location
                            );

                        });

                        dropdown.appendChild(item);

                    });

                    dropdown.hidden = locations.length === 0;

                } catch (error) {

                    if (error.name !== "AbortError") {
                        console.error("EVIS search error:", error);
                    }

                }

            }, 500);

        });

        document.addEventListener("click", event => {

            if (!container.contains(event.target)) {
                dropdown.hidden = true;
            }

        });

    }

    setupAutocomplete("origin");
    setupAutocomplete("destination");

    console.log("EVIS location autocomplete activated.");

});

// =========================================
// EVIS GPS — ROUTE GENERATION
// =========================================

let availableRoutes = [];
let selectedRoute = null;
let originMarker = null;
let destinationMarker = null;

document.addEventListener("DOMContentLoaded", () => {

    const journeyForm = document.getElementById("journeyForm");
    const routeList = document.getElementById("routeList");
    const startButton = document.getElementById("startNavigation");

    journeyForm.addEventListener("submit", async event => {

        event.preventDefault();

        const origin = selectedLocations.origin;
        const destination = selectedLocations.destination;

        if (!origin || !destination) {
            alert("Please select both locations from the suggestions.");
            return;
        }

        if (!evisMap || !evisMap.isStyleLoaded()) {
            alert("Please wait for the map to load.");
            return;
        }

        const submitButton = journeyForm.querySelector(
            'button[type="submit"]'
        );

        submitButton.disabled = true;
        startButton.disabled = true;

        availableRoutes = [];
        selectedRoute = null;

        routeList.textContent = "Calculating geographical routes...";

        try {

            const response = await fetch("/api/routes", {

                method: "POST",

                headers: {
                    "Content-Type": "application/json"
                },

                body: JSON.stringify({
                    origin,
                    destination
                })

            });

            const data = await response.json();

            if (!response.ok || !data.success) {
                throw new Error(data.error || "Route generation failed");
            }

            availableRoutes = data.routes;

            if (!availableRoutes.length) {
                throw new Error("No routes available");
            }

            // Remove previous routes
            const layers = evisMap.getStyle().layers;

            layers.forEach(layer => {

                if (layer.id.startsWith("evis-route-")) {
                    evisMap.removeLayer(layer.id);
                }

            });

            Object.keys(evisMap.getStyle().sources)
                .forEach(source => {

                    if (source.startsWith("evis-route-")) {
                        evisMap.removeSource(source);
                    }

                });

            // Draw alternative routes
            availableRoutes.forEach(route => {

                const routeId = `evis-route-${route.id}`;

                evisMap.addSource(routeId, {

                    type: "geojson",

                    data: {
                        type: "Feature",
                        properties: {},
                        geometry: route.geometry
                    }

                });

                evisMap.addLayer({

                    id: routeId,

                    type: "line",

                    source: routeId,

                    layout: {
                        "line-join": "round",
                        "line-cap": "round"
                    },

                    paint: {
                        "line-color": "#7895ad",
                        "line-width": 5,
                        "line-opacity": 0.65
                    }

                });

            });

            // Remove previous markers
            if (originMarker) originMarker.remove();

            if (destinationMarker) destinationMarker.remove();

            // Starting location marker
            originMarker = new maplibregl.Marker({
                color: "#91f5c4"
            })
                .setLngLat([
                    origin.longitude,
                    origin.latitude
                ])
                .addTo(evisMap);

            // Destination marker
            destinationMarker = new maplibregl.Marker({
                color: "#e9bd75"
            })
                .setLngLat([
                    destination.longitude,
                    destination.latitude
                ])
                .addTo(evisMap);

            // Create route selection cards
            routeList.replaceChildren();

            availableRoutes.forEach((route, index) => {

                const card = document.createElement("button");

                card.type = "button";
                card.className = "route-card";

                card.innerHTML = `
                    <div class="route-card-heading">
                        <i data-lucide="route"></i>
                        <strong>Route ${index + 1}</strong>
                    </div>

                    <div class="route-card-details">
                        <span>${route.distance_km} km</span>
                        <span>${Math.round(route.duration_minutes)} min</span>
                    </div>

                    <small>Road route</small>
                `;

                card.addEventListener("click", () => {
                    selectEVISRoute(route, card);
                });

                routeList.appendChild(card);

            });

            // Select the first available route
            selectEVISRoute(
                availableRoutes[0],
                routeList.firstElementChild
            );

            if (window.lucide) {
                lucide.createIcons();
            }

        } catch (error) {

            routeList.textContent = error.message;

            console.error("EVIS routing error:", error);

        } finally {

            submitButton.disabled = false;

        }

    });

    function selectEVISRoute(route, card) {
clearInterval(simulationTimer);
simulationActive = false;
simulationBattery = 20;
simulationDistance = 0;

if (simulationVehicleMarker) {
    simulationVehicleMarker.remove();
    simulationVehicleMarker = null;
}
scheduleRangePrediction();
        selectedRoute = route;

        // Highlight selected route
        availableRoutes.forEach(item => {

            const id = `evis-route-${item.id}`;

            const active = item.id === route.id;

            evisMap.setPaintProperty(
                id,
                "line-color",
                active ? "#91f5c4" : "#7895ad"
            );

            evisMap.setPaintProperty(
                id,
                "line-width",
                active ? 7 : 4
            );

            evisMap.setPaintProperty(
                id,
                "line-opacity",
                active ? 1 : 0.5
            );

        });

        evisMap.moveLayer(`evis-route-${route.id}`);

        // Highlight selected card
        routeList.querySelectorAll(".route-card")
            .forEach(item => {
                item.classList.remove("selected");
            });

        card.classList.add("selected");

        // Fit map around the route
        const bounds = new maplibregl.LngLatBounds();

        route.geometry.coordinates.forEach(coordinate => {
            bounds.extend(coordinate);
        });

        evisMap.fitBounds(bounds, {
            padding: 65,
            duration: 1200,
            maxZoom: 15
        });

        // Update journey predictions
        document.getElementById("tripDistance")
            .textContent = `${route.distance_km} km`;

        document.getElementById("journeyTime")
            .textContent =
                `${Math.round(route.duration_minutes)} min`;

        startButton.disabled = false;
updateBatteryPrediction(route);
        console.log("EVIS selected route:", route);

    }

});

// =========================================
// EVIS — CHARGING STATION MAP INTEGRATION
// =========================================

const mapLayerMessages = new Map();
const pendingMapLayerActions = new Set();

function setMapLayerMessage(key, message) {
    const notice = document.getElementById("mapLayerNotice");
    if (!notice) return;
    if (message) mapLayerMessages.set(key, message);
    else mapLayerMessages.delete(key);
    notice.textContent = [...mapLayerMessages.values()].join(" · ");
    notice.hidden = mapLayerMessages.size === 0;
}

function setMapToolbarButton(button, active) {
    if (!button) return;
    button.classList.toggle("active", active);
    button.setAttribute("aria-pressed", String(active));
}

function mapStyleIsReady(messageKey, retryAction) {
    if (evisMap && evisMap.isStyleLoaded()) {
        setMapLayerMessage(messageKey, "");
        return true;
    }
    setMapLayerMessage(messageKey, "Map is still loading. Try this layer again shortly.");
    if (evisMap && retryAction && !pendingMapLayerActions.has(messageKey)) {
        pendingMapLayerActions.add(messageKey);
        evisMap.once("load", () => {
            pendingMapLayerActions.delete(messageKey);
            retryAction();
        });
    }
    return false;
}

function readRasterProviderConfig(kind) {
    const mapElement = document.getElementById("map");
    const data = mapElement ? mapElement.dataset : {};
    return {
        tileUrl: (data[`${kind}TileUrl`] || "").trim(),
        attribution: (data[`${kind}Attribution`] || "").trim()
    };
}

function validRasterProvider(config) {
    return /^https:\/\//i.test(config.tileUrl) &&
        ["{z}", "{x}", "{y}"].every(token => config.tileUrl.includes(token)) &&
        Boolean(config.attribution);
}

function safeMapAttribution(value) {
    return value.replace(/[&<>"']/g, character => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    })[character]);
}

function firstMapLayerOfType(type) {
    return evisMap.getStyle().layers.find(layer => layer.type === type)?.id;
}

function firstExistingRouteLayer() {
    return evisMap.getStyle().layers.find(layer =>
        layer.id.startsWith("evis-route-") ||
        layer.id === "evis-charging-route" ||
        layer.id === "evis-onward-route"
    )?.id;
}

function addRasterOverlay(
    layerId,
    sourceId,
    config,
    opacity,
    beforeFirstSymbol = false,
    minzoom = 0
) {
    if (!evisMap.getSource(sourceId)) {
        evisMap.addSource(sourceId, {
            type: "raster",
            tiles: [config.tileUrl],
            tileSize: 256,
            maxzoom: 19,
            attribution: safeMapAttribution(config.attribution)
        });
    }
    if (!evisMap.getLayer(layerId)) {
        const layer = {
            id: layerId,
            type: "raster",
            source: sourceId,
            minzoom,
            paint: { "raster-opacity": opacity }
        };
        const beforeId = beforeFirstSymbol
            ? firstMapLayerOfType("symbol")
            : firstExistingRouteLayer();
        if (beforeId) evisMap.addLayer(layer, beforeId);
        else evisMap.addLayer(layer);
    }
}

function removeMapOverlay(layerId, sourceId) {
    if (!evisMap) return;
    if (evisMap.getLayer(layerId)) evisMap.removeLayer(layerId);
    if (evisMap.getSource(sourceId)) evisMap.removeSource(sourceId);
}

let chargingStations = [];
let chargingMarkers = [];
let chargersVisible = false;
let trafficVisible = false;
let trafficMode = null;
let rangeVisible = false;
let rangePredictionTimer = null;
let rangePredictionInFlight = false;
let rangePredictionDirty = false;
let lastRangePredictionAt = 0;
let latestRangePrediction = null;

const trafficZoomThreshold = 13;
const trafficRoadLayers = [
    {
        id: "evis-traffic-local-roads",
        minzoom: 14,
        filter: [
            "in",
            ["get", "kind_detail"],
            ["literal", ["residential", "unclassified", "living_street", "service", "road", "alley"]]
        ],
        color: "#66b993",
        opacity: 0.72,
        width: [[14, 1.1], [15, 1.8], [17, 2.8]]
    },
    {
        id: "evis-traffic-connector-roads",
        minzoom: trafficZoomThreshold,
        filter: [
            "in",
            ["get", "kind_detail"],
            ["literal", ["tertiary", "tertiary_link", "secondary", "secondary_link", "primary", "primary_link"]]
        ],
        color: "#d3a75d",
        opacity: 0.82,
        width: [[13, 1.5], [15, 2.5], [17, 3.8]]
    },
    {
        id: "evis-traffic-major-roads",
        minzoom: trafficZoomThreshold,
        filter: [
            "in",
            ["get", "kind_detail"],
            ["literal", ["trunk", "trunk_link", "motorway", "motorway_link"]]
        ],
        color: "#d27b71",
        opacity: 0.84,
        width: [[13, 1.6], [15, 2.5], [17, 3.8]]
    }
];
const trafficSourceId = "protomaps";
const trafficSourceLayer = "roads";
const trafficStatusLayer = "roadname_minor";
const trafficStatusText = {
    simulated: "Simulated city traffic · illustrative, not live.",
    provider: "City traffic tiles · live data freshness unverified."
};
const rangeSourceId = "evis-range-estimates";
const rangeLayerIds = [
    "evis-range-estimated-fill",
    "evis-range-estimated-outline",
    "evis-range-safe-fill",
    "evis-range-safe-outline"
];

function addSimulatedTrafficLayer() {
    if (!evisMap.getSource(trafficSourceId)) {
        throw new Error("The current map style does not expose road geometry.");
    }
    const beforeId = evisMap.getLayer(trafficStatusLayer)
        ? trafficStatusLayer
        : firstMapLayerOfType("symbol");
    for (const road of trafficRoadLayers) {
        if (evisMap.getLayer(road.id)) continue;
        const layer = {
            id: road.id,
            type: "line",
            source: trafficSourceId,
            "source-layer": trafficSourceLayer,
            minzoom: road.minzoom,
            filter: road.filter,
            layout: {
                "line-cap": "round",
                "line-join": "round"
            },
            paint: {
                "line-color": road.color,
                "line-width": [
                    "interpolate",
                    ["linear"],
                    ["zoom"],
                    ...road.width.flatMap(([zoom, width]) => [zoom, width])
                ],
                "line-opacity": road.opacity
            }
        };
        if (beforeId) evisMap.addLayer(layer, beforeId);
        else evisMap.addLayer(layer);
    }
    evisMap.on("zoomend", updateTrafficZoomStatus);
}

function removeTrafficLayer() {
    if (evisMap) {
        evisMap.off("zoomend", updateTrafficZoomStatus);
        for (const road of trafficRoadLayers) {
            if (evisMap.getLayer(road.id)) evisMap.removeLayer(road.id);
        }
        if (evisMap.getLayer("evis-traffic-provider-layer")) {
            evisMap.removeLayer("evis-traffic-provider-layer");
        }
        if (evisMap.getSource("evis-traffic-provider-source")) {
            evisMap.removeSource("evis-traffic-provider-source");
        }
    }
    trafficMode = null;
    trafficVisible = false;
}

function updateTrafficZoomStatus() {
    if (!trafficVisible || !trafficMode || !evisMap) return;
    if (evisMap.getZoom() < trafficZoomThreshold) {
        setMapLayerMessage(
            "traffic",
            "City-scale traffic only · zoom to level 13 or closer."
        );
        return;
    }
    setMapLayerMessage("traffic", trafficStatusText[trafficMode]);
}

function rangeCenter() {
    if (simulationVehicleMarker) {
        const point = simulationVehicleMarker.getLngLat();
        return [point.lng, point.lat];
    }
    const origin = selectedLocations.origin;
    if (origin && Number.isFinite(origin.longitude) && Number.isFinite(origin.latitude)) {
        return [origin.longitude, origin.latitude];
    }
    const center = evisMap.getCenter();
    return [center.lng, center.lat];
}

function createRangeCircle(center, radiusKm) {
    const [longitude, latitude] = center;
    const angularDistance = radiusKm * 1000 / 6371008.8;
    const latitudeRadians = latitude * Math.PI / 180;
    const coordinates = [];
    for (let index = 0; index <= 72; index += 1) {
        const bearing = index * 2 * Math.PI / 72;
        const circleLatitude = Math.asin(
            Math.sin(latitudeRadians) * Math.cos(angularDistance) +
            Math.cos(latitudeRadians) * Math.sin(angularDistance) * Math.cos(bearing)
        );
        const circleLongitude = longitude * Math.PI / 180 + Math.atan2(
            Math.sin(bearing) * Math.sin(angularDistance) * Math.cos(latitudeRadians),
            Math.cos(angularDistance) - Math.sin(latitudeRadians) * Math.sin(circleLatitude)
        );
        coordinates.push([circleLongitude * 180 / Math.PI, circleLatitude * 180 / Math.PI]);
    }
    return coordinates;
}

function updateRangeOverlay(prediction) {
    if (!rangeVisible || !evisMap || !prediction) return;
    const estimated = Number(prediction.estimated_range_km);
    const safe = Number(prediction.safe_range_km);
    if (!Number.isFinite(estimated) || !Number.isFinite(safe)) {
        throw new Error("Battery prediction did not include valid range estimates.");
    }
    const center = rangeCenter();
    const sourceData = {
        type: "FeatureCollection",
        features: [
            {
                type: "Feature",
                properties: { range: "estimated" },
                geometry: { type: "Polygon", coordinates: [createRangeCircle(center, estimated)] }
            },
            {
                type: "Feature",
                properties: { range: "safe" },
                geometry: { type: "Polygon", coordinates: [createRangeCircle(center, safe)] }
            }
        ]
    };
    if (!evisMap.getSource(rangeSourceId)) {
        evisMap.addSource(rangeSourceId, { type: "geojson", data: sourceData });
    } else {
        evisMap.getSource(rangeSourceId).setData(sourceData);
    }
    const routeLayer = firstExistingRouteLayer();
    const layers = [
        {
            id: rangeLayerIds[0],
            filter: ["==", ["get", "range"], "estimated"],
            paint: { "fill-color": "#45bdd0", "fill-opacity": 0.08 }
        },
        {
            id: rangeLayerIds[1],
            type: "line",
            filter: ["==", ["get", "range"], "estimated"],
            paint: { "line-color": "#45bdd0", "line-width": 2, "line-dasharray": [2, 1] }
        },
        {
            id: rangeLayerIds[2],
            filter: ["==", ["get", "range"], "safe"],
            paint: { "fill-color": "#45d9a1", "fill-opacity": 0.12 }
        },
        {
            id: rangeLayerIds[3],
            type: "line",
            filter: ["==", ["get", "range"], "safe"],
            paint: { "line-color": "#45d9a1", "line-width": 2 }
        }
    ];
    for (const item of layers) {
        if (evisMap.getLayer(item.id)) continue;
        const layer = {
            id: item.id,
            type: item.type || "fill",
            source: rangeSourceId,
            filter: item.filter,
            paint: item.paint
        };
        if (routeLayer) evisMap.addLayer(layer, routeLayer);
        else evisMap.addLayer(layer);
    }
    document.getElementById("rangeLegendEstimated").textContent = `${estimated.toFixed(1)} km`;
    document.getElementById("rangeLegendSafe").textContent = `${safe.toFixed(1)} km`;
    document.getElementById("rangeLegend").hidden = false;
}

function refreshRangeOverlayPosition() {
    if (rangeVisible && latestRangePrediction) {
        updateRangeOverlay(latestRangePrediction);
    }
}

function removeRangeOverlay() {
    if (evisMap) {
        evisMap.off("moveend", refreshRangeOverlayPosition);
        for (const layerId of rangeLayerIds) {
            if (evisMap.getLayer(layerId)) evisMap.removeLayer(layerId);
        }
        if (evisMap.getSource(rangeSourceId)) evisMap.removeSource(rangeSourceId);
    }
    document.getElementById("rangeLegend").hidden = true;
}

function scheduleRangePrediction() {
    if (!rangeVisible || rangePredictionTimer || rangePredictionInFlight) {
        rangePredictionDirty = true;
        return;
    }
    const wait = Math.max(0, 1200 - (Date.now() - lastRangePredictionAt));
    rangePredictionTimer = window.setTimeout(refreshRangePrediction, wait);
}

async function refreshRangePrediction() {
    rangePredictionTimer = null;
    if (!rangeVisible || !mapStyleIsReady("range")) return;
    rangePredictionDirty = false;
    rangePredictionInFlight = true;
    lastRangePredictionAt = Date.now();
    try {
        const efficiencyText = document.getElementById("efficiencyValue")?.textContent || "";
        const healthText = document.getElementById("healthValue")?.textContent || "";
        const efficiency = Number.parseFloat(efficiencyText);
        const batteryHealth = Number.parseFloat(healthText);
        const response = await fetch("/api/battery/predict", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                distance_km: 0,
                battery_percentage: Number.isFinite(simulationBattery) ? simulationBattery : 20,
                battery_capacity: 30,
                efficiency: Number.isFinite(efficiency) && efficiency > 0 ? efficiency : 5,
                battery_health: Number.isFinite(batteryHealth) && batteryHealth > 0 ? batteryHealth : 96,
                reserve_percentage: 5
            })
        });
        const data = await response.json();
        if (!response.ok || !data.success) {
            throw new Error(data.error || "Battery range prediction unavailable.");
        }
        latestRangePrediction = data.prediction;
        updateRangeOverlay(latestRangePrediction);
        setMapLayerMessage("range", "");
    } catch (error) {
        console.error("EVIS reachable range error:", error);
        setMapLayerMessage("range", `Range estimate unavailable: ${error.message}`);
    } finally {
        rangePredictionInFlight = false;
        if (rangePredictionDirty && rangeVisible) scheduleRangePrediction();
    }
}

function setRangeVisibility(visible) {
    rangeVisible = visible;
    const legend = document.getElementById("rangeLegend");
    if (!visible) {
        if (rangePredictionTimer) window.clearTimeout(rangePredictionTimer);
        rangePredictionTimer = null;
        rangePredictionDirty = false;
        latestRangePrediction = null;
        removeRangeOverlay();
        setMapLayerMessage("range", "");
        if (legend) legend.hidden = true;
        return;
    }
    if (legend) legend.hidden = false;
    evisMap.off("moveend", refreshRangeOverlayPosition);
    evisMap.on("moveend", refreshRangeOverlayPosition);
    const positionStatus = simulationVehicleMarker || selectedLocations.origin
        ? ""
        : " No vehicle position selected; centered on the current map view.";
    setMapLayerMessage(
        "range",
        `Circular range estimates are approximate, not road reachability.${positionStatus}`
    );
    scheduleRangePrediction();
}

document.addEventListener("DOMContentLoaded", () => {

    const chargerButton = document.getElementById("showChargers");
    const trafficButton = document.getElementById("showTraffic");
    const satelliteButton = document.getElementById("showSatellite");
    const rangeButton = document.getElementById("showRange");

    if (chargerButton) chargerButton.addEventListener("click", async () => {

        if (chargersVisible) {
            chargingMarkers.forEach(marker => marker.remove());
            chargingMarkers = [];
            chargersVisible = false;
            setMapToolbarButton(chargerButton, false);
            setMapLayerMessage("chargers", "");
            return;
        }

        if (!evisMap || !mapStyleIsReady("chargers", () => chargerButton.click())) return;
        chargerButton.disabled = true;
        try {
            const center = evisMap.getCenter();
            const response = await fetch(
                `/api/chargers?lat=${center.lat}&lon=${center.lng}&radius=5000000`
            );
            const data = await response.json();
            if (!response.ok || !data.success) {
                throw new Error(data.error || "Charging stations unavailable");
            }
            chargingStations = data.stations;
            const stationIds = new Set();
            chargingStations.forEach(station => {
                if (
                    !station.id ||
                    stationIds.has(String(station.id)) ||
                    !Number.isFinite(Number(station.latitude)) ||
                    !Number.isFinite(Number(station.longitude))
                ) return;
                stationIds.add(String(station.id));
                const markerElement = document.createElement("button");
                markerElement.type = "button";
                markerElement.className = "ev-charger-marker";
                markerElement.dataset.stationId = String(station.id);
                markerElement.title = station.name;
                markerElement.innerHTML = `
                    <svg viewBox="0 0 24 24"
                         width="17"
                         height="17"
                         fill="currentColor">
                        <path d="M13 2L3 14H11L10 22L21 9H13L13 2Z"/>
                    </svg>
                `;
                const popupContent = document.createElement("div");
                popupContent.className = "ev-charger-popup";
                const heading = document.createElement("h3");
                heading.textContent = station.name || "EV charging station";
                popupContent.appendChild(heading);
                const details = [
                    ["Operator", station.operator],
                    ["Capacity (reported)", station.capacity],
                    ["Opening hours", station.opening_hours],
                    ["Distance", station.distance_km != null ? `${station.distance_km} km` : null],
                    ["Access", station.access],
                    ["Recorded source", station.source],
                    ["Recorded availability", station.availability],
                    ["Attribution", station.attribution],
                    ["Live availability", "Unverified"]
                ].filter(([, value]) =>
                    value && String(value).toLowerCase() !== "unknown"
                );
                Object.entries(station.connectors || {})
                    .forEach(([key, value]) => {
                        details.push([
                            key.replace(/^socket:/, "")
                                .replace(/_/g, " ")
                                .replace(/type2/gi, "Type 2"),
                            value
                        ]);
                    });
                details.forEach(([label, value]) => {
                    const row = document.createElement("p");
                    row.textContent = `${label}: ${value}`;
                    popupContent.appendChild(row);
                });
                const popup = new maplibregl.Popup({
                    offset: 22,
                    closeButton: true,
                    maxWidth: "280px"
                }).setDOMContent(popupContent);
                const marker = new maplibregl.Marker({
                    element: markerElement
                })
                    .setLngLat([
                        station.longitude,
                        station.latitude
                    ])
                    .setPopup(popup)
                    .addTo(evisMap);
                chargingMarkers.push(marker);
            });
            chargersVisible = chargingMarkers.length > 0;
            setMapToolbarButton(chargerButton, chargersVisible);
            if (!chargingStations.length) {
                setMapLayerMessage("chargers", "No charging stations were found within 5,000 km.");
            } else if (!chargersVisible) {
                setMapLayerMessage("chargers", "No mapped charging stations are available.");
            } else {
                setMapLayerMessage(
                    "chargers",
                    `${chargingMarkers.length} recorded charging stations · live availability unverified.`
                );
            }
            console.log("EVIS charging stations loaded:", chargingMarkers.length);
        } catch (error) {
            chargingMarkers.forEach(marker => marker.remove());
            chargingMarkers = [];
            chargersVisible = false;
            setMapToolbarButton(chargerButton, false);
            console.error("EVIS charger error:", error);
            setMapLayerMessage("chargers", `Charging stations unavailable: ${error.message}`);
        } finally {
            chargerButton.disabled = false;
        }
    });

    if (trafficButton) trafficButton.addEventListener("click", () => {
        if (!evisMap) {
            setMapLayerMessage("traffic", "Map is not available.");
            return;
        }
        if (trafficVisible) {
            removeTrafficLayer();
            setMapToolbarButton(trafficButton, false);
            setMapLayerMessage("traffic", "");
            return;
        }
        if (!mapStyleIsReady("traffic", () => trafficButton.click())) return;
        try {
            const config = readRasterProviderConfig("traffic");
            if (validRasterProvider(config)) {
                addRasterOverlay(
                    "evis-traffic-provider-layer",
                    "evis-traffic-provider-source",
                    config,
                    0.55,
                    true,
                    trafficZoomThreshold
                );
                trafficMode = "provider";
            } else {
                addSimulatedTrafficLayer();
                trafficMode = "simulated";
            }
            trafficVisible = true;
            setMapToolbarButton(trafficButton, true);
            updateTrafficZoomStatus();
        } catch (error) {
            removeTrafficLayer();
            setMapToolbarButton(trafficButton, false);
            console.error("EVIS traffic layer error:", error);
            setMapLayerMessage("traffic", `Traffic layer unavailable: ${error.message}`);
        }
    });

    if (satelliteButton) satelliteButton.addEventListener("click", () => {
        if (!evisMap) {
            setMapLayerMessage("satellite", "Map is not available.");
            return;
        }
        if (satelliteButton.getAttribute("aria-pressed") === "true") {
            removeMapOverlay("evis-satellite-layer", "evis-satellite-source");
            setMapToolbarButton(satelliteButton, false);
            setMapLayerMessage("satellite", "");
            return;
        }
        if (!mapStyleIsReady("satellite", () => satelliteButton.click())) return;
        const config = readRasterProviderConfig("satellite");
        if (!validRasterProvider(config)) {
            setMapToolbarButton(satelliteButton, false);
            setMapLayerMessage(
                "satellite",
                "Satellite imagery unavailable: no licensed tile provider configured."
            );
            return;
        }
        try {
            addRasterOverlay(
                "evis-satellite-layer",
                "evis-satellite-source",
                config,
                0.88,
                true
            );
            setMapToolbarButton(satelliteButton, true);
            setMapLayerMessage(
                "satellite",
                `Satellite imagery enabled · ${config.attribution}`
            );
        } catch (error) {
            removeMapOverlay("evis-satellite-layer", "evis-satellite-source");
            setMapToolbarButton(satelliteButton, false);
            console.error("EVIS satellite layer error:", error);
            setMapLayerMessage("satellite", `Satellite imagery unavailable: ${error.message}`);
        }
    });

    if (rangeButton) rangeButton.addEventListener("click", () => {
        if (!evisMap) {
            setMapLayerMessage("range", "Map is not available.");
            return;
        }
        if (rangeVisible) {
            setRangeVisibility(false);
            setMapToolbarButton(rangeButton, false);
            return;
        }
        if (!mapStyleIsReady("range", () => rangeButton.click())) return;
        setRangeVisibility(true);
        setMapToolbarButton(rangeButton, true);
    });

});

// =========================================
// EVIS — BATTERY INTELLIGENCE INTEGRATION
// =========================================

let latestBatteryPrediction = null;
let predictionRequestId = 0;

async function updateBatteryPrediction(route) {

    const requestId = ++predictionRequestId;

    const recommendation = document.getElementById(
        "recommendationText"
    );

    recommendation.textContent =
        "Analyzing battery and journey feasibility...";

    try {

        const response = await fetch("/api/battery/predict", {

            method: "POST",

            headers: {
                "Content-Type": "application/json"
            },

            body: JSON.stringify({

                distance_km: route.distance_km,

                battery_percentage: 20,

                battery_capacity: 30,

                efficiency: 5,

                battery_health: 96,

                reserve_percentage: 5

            })

        });

        const data = await response.json();

        if (requestId !== predictionRequestId ||
            selectedRoute !== route) return;

        if (!response.ok || !data.success) {
            throw new Error(
                data.error || "Prediction failed"
            );
        }

        const prediction = data.prediction;

        latestBatteryPrediction = prediction;
        latestBatteryPrediction = prediction;
recommendChargingStop(prediction);
        // Battery percentage
        document.getElementById("batteryValue")
            .textContent =
            `${prediction.battery_percentage}%`;

        // Circular battery gauge
        document.getElementById("batteryFill")
            .setAttribute(
                "stroke-dasharray",
                `${prediction.battery_percentage} 100`
            );

        // Estimated driving range
        document.getElementById("rangeValue")
            .textContent =
            `${prediction.estimated_range_km} km`;

        // Range with battery reserve
        document.getElementById("safeRangeValue")
            .textContent =
            `${prediction.safe_range_km} km`;

        // Energy required
        document.getElementById("energyRequired")
            .textContent =
            `${prediction.energy_required_kwh} kWh`;

        // Predicted arrival battery
        document.getElementById("arrivalBattery")
            .textContent =
            prediction.arrival_battery_percentage === null
                ? "Unreachable"
                : `${prediction.arrival_battery_percentage}%`;

        // Charging requirement
        document.getElementById("chargingStops")
            .textContent =
            prediction.charging_required
                ? "Required"
                : "0";

        // EVIS recommendation
        recommendation.textContent =
            prediction.recommendation;

        recommendation.style.color =
            prediction.charging_required
                ? "#e9bd75"
                : "#91f5c4";

        // Update timestamp
        document.getElementById("lastUpdated")
            .textContent =
            "Simulation updated at " +
            new Date().toLocaleTimeString();

        console.log(
            "EVIS battery prediction:",
            prediction
        );

    } catch (error) {

        if (requestId !== predictionRequestId ||
            selectedRoute !== route) return;

        latestBatteryPrediction = null;

        recommendation.textContent =
            "Battery prediction unavailable.";

        document.getElementById("arrivalBattery")
            .textContent = "--";

        document.getElementById("energyRequired")
            .textContent = "--";

        document.getElementById("chargingStops")
            .textContent = "--";

        console.error(
            "EVIS battery prediction error:",
            error
        );

    }

}
async function recommendChargingStop(prediction) {
    highlightRecommendedCharger(null);
    drawChargingRoute(null);
    displayChargingJourney(null);
    const origin = selectedLocations.origin;
    const route = selectedRoute;
    const list = document.getElementById("chargingStationList");

    if (!origin || !route) return;

    if (!prediction.charging_required) {
        list.textContent = "No charging stop required.";
        return;
    }

    if (!document.getElementById("autoCharging").checked) {
        list.textContent = "Automatic charging recommendations disabled.";
        return;
    }

    list.textContent = "Evaluating compatible charging stations...";

    try {
        const radius = Math.min(
            50000,
            Math.max(1000, prediction.safe_range_km * 1000)
        );

        const response = await fetch(
            `/api/chargers?lat=${origin.latitude}&lon=${origin.longitude}&radius=${radius}`
        );

        const data = await response.json();

        if (!response.ok || !data.success) {
            throw new Error("Charging database unavailable");
        }

        const recommendation = await fetch(
            "/api/charging/recommend",
            {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    latitude: origin.latitude,
                    longitude: origin.longitude,
                    safe_range_km: prediction.safe_range_km,
                    connector: "type2_combo",
                    stations: data.stations
                })
            }
        );

        const result = await recommendation.json();

        if (!recommendation.ok || !result.success) {
            throw new Error("Recommendation failed");
        }

        if (selectedRoute !== route ||
            latestBatteryPrediction !== prediction) return;

        const station = result.recommended_station;
        highlightRecommendedCharger(station);
        drawChargingRoute(station);
        displayChargingJourney(station);

        if (station) {
            list.textContent =
                `${station.name} | ` +
                `${station.road_distance_km} km by road | ` +
                `Availability unverified`;
        } else {
            list.textContent =
                "No compatible reachable charger confirmed.";
        }

        console.log("EVIS charging intelligence:", result);

    } catch (error) {
        if (selectedRoute !== route ||
            latestBatteryPrediction !== prediction) return;

        list.textContent = "Charging recommendation unavailable.";
        console.error(error);
    }
}
// EVIS zoom-responsive charging markers

document.addEventListener("DOMContentLoaded", () => {

    if (!evisMap) return;

    const mapContainer = document.getElementById("map");

    function updateChargerMarkerStyle() {
        const zoom = evisMap.getZoom();

        mapContainer.classList.toggle(
            "charger-detail-mode",
            zoom >= 12
        );
    }

    evisMap.on("zoom", updateChargerMarkerStyle);

    updateChargerMarkerStyle();
});
let recommendedChargerMarker = null;

function highlightRecommendedCharger(station) {

    if (recommendedChargerMarker) {
        recommendedChargerMarker.remove();
        recommendedChargerMarker = null;
    }

    if (!station || !evisMap) return;

    const marker = document.createElement("button");

    marker.type = "button";
    marker.className = "ev-recommended-charger";
    marker.title = station.name;

    marker.innerHTML = `
        <svg viewBox="0 0 24 24" fill="currentColor">
            <path d="M13 2L3 14H11L10 22L21 9H13L13 2Z"/>
        </svg>
    `;

    const popup = new maplibregl.Popup({
        offset: 25
    }).setText(
        `${station.name} | Recommended candidate | ` +
        `${station.road_distance_km} km by road | ` +
        `Availability unverified`
    );

    recommendedChargerMarker = new maplibregl.Marker({
        element: marker
    })
        .setLngLat([station.longitude, station.latitude])
        .setPopup(popup)
        .addTo(evisMap);
}
function drawChargingRoute(station) {

    if (!evisMap) return;

    const layerId = "evis-charging-route";

    // Remove previous charging route
    if (evisMap.getLayer(layerId)) {
        evisMap.removeLayer(layerId);
    }

    if (evisMap.getSource(layerId)) {
        evisMap.removeSource(layerId);
    }

    if (!station || !station.geometry) return;

    // Add charging route geometry
    evisMap.addSource(layerId, {
        type: "geojson",
        data: {
            type: "Feature",
            properties: {},
            geometry: station.geometry
        }
    });

    // Display charging route
    evisMap.addLayer({
        id: layerId,
        type: "line",
        source: layerId,
        layout: {
            "line-join": "round",
            "line-cap": "round"
        },
        paint: {
            "line-color": "#e9bd75",
            "line-width": 6,
            "line-opacity": 0.95,
            "line-dasharray": [2, 1.5]
        }
    });
}
async function displayChargingJourney(station) {

    const route = selectedRoute;
    const destination = selectedLocations.destination;
    const layerId = "evis-onward-route";

    if (evisMap.getLayer(layerId)) {
        evisMap.removeLayer(layerId);
    }

    if (evisMap.getSource(layerId)) {
        evisMap.removeSource(layerId);
    }

    if (!station || !destination) return;

    try {
        const response = await fetch("/api/charging/journey", {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                station: station,
                destination: destination
            })
        });

        const data = await response.json();

        if (!response.ok || !data.success) {
            throw new Error("Onward route unavailable");
        }

        if (selectedRoute !== route) return;

        const journey = data.journey;
        const chargingPlan = journey.charging_plan;

        evisMap.addSource(layerId, {
            type: "geojson",
            data: {
                type: "Feature",
                properties: {},
                geometry: journey.onward_route
            }
        });

        evisMap.addLayer({
            id: layerId,
            type: "line",
            source: layerId,
            layout: {
                "line-join": "round",
                "line-cap": "round"
            },
            paint: {
                "line-color": "#38bdf8",
                "line-width": 6,
                "line-opacity": 0.95
            }
        });

        document.getElementById("tripDistance").textContent =
            `${journey.total_distance_km} km`;

      document.getElementById("journeyTime").textContent =
    chargingPlan?.feasible
        ? `${Math.round(journey.total_journey_minutes)} min (incl. charging)`
        : "Journey feasibility not confirmed";
document.getElementById("arrivalBattery").textContent =
    chargingPlan?.feasible
        ? `${chargingPlan.destination_arrival_soc}%`
        : "Not feasible";
        const recommendationText =
    document.getElementById("recommendationText");

if (chargingPlan?.feasible) {
    recommendationText.textContent =
        `Simulated charging plan: ${journey.charging_station}. ` +
        `Recharge ${chargingPlan.energy_to_charge_kwh} kWh ` +
        `to ${chargingPlan.target_soc}% battery. ` +
        `Estimated charging time: ` +
        `${Math.ceil(chargingPlan.charging_minutes)} minutes. ` +
        `Charger availability unverified.`;

    recommendationText.style.color = "#91f5c4";
} else {
    recommendationText.textContent =
        chargingPlan?.reason ||
        "Charging journey feasibility not confirmed.";

    recommendationText.style.color = "#e9bd75";
}
        console.log("EVIS charging journey:", journey);
        document.getElementById("chargingStops").textContent =
            chargingPlan?.feasible
                ? `1 stop (${Math.ceil(chargingPlan.charging_minutes)} min)`
                : "Not confirmed";
    } catch (error) {
        console.error("Charging journey error:", error);
    }
}
async function refreshVehicleTelemetry() {

    try {
        const response = await fetch("/api/telemetry");
        const data = await response.json();

        if (!response.ok || !data.success) {
            throw new Error("Telemetry unavailable");
        }

        const t = data.telemetry;

        document.getElementById("speedValue").textContent =
            simulationActive
    ? "50 km/h (sim)"
    : `${t.speed_kmh} km/h`;

        document.getElementById("efficiencyValue").textContent =
            `${t.efficiency_km_per_kwh} km/kWh`;

        document.getElementById("healthValue").textContent =
            `${t.battery_health}%`;

        document.getElementById("temperatureValue").textContent =
            `${t.battery_temperature}°C`;

        document.getElementById("climateValue").textContent =
            `${t.ambient_temperature}°C`;

        document.getElementById("loadValue").textContent =
            `${t.vehicle_load_kg} kg`;

        document.getElementById("tyreFL").textContent =
            `${t.tyre_pressure.front_left} PSI`;

        document.getElementById("tyreFR").textContent =
            `${t.tyre_pressure.front_right} PSI`;

        document.getElementById("tyreRL").textContent =
            `${t.tyre_pressure.rear_left} PSI`;

        document.getElementById("tyreRR").textContent =
            `${t.tyre_pressure.rear_right} PSI`;

        document.getElementById("telemetryStatus").textContent =
            "Simulated telemetry connected";

        document.getElementById("lastUpdated").textContent =
            `Updated ${new Date(t.timestamp).toLocaleTimeString()}`;
        scheduleRangePrediction();

    } catch (error) {
        document.getElementById("telemetryStatus").textContent =
            "Telemetry disconnected";

        console.error("EVIS telemetry error:", error);
    }
}
document.addEventListener("DOMContentLoaded", () => {

    async function telemetryLoop() {
        await refreshVehicleTelemetry();
        setTimeout(telemetryLoop, 1000);
    }

    telemetryLoop();
});
let simulationVehicleMarker = null;
let simulationTimer = null;
let simulationActive = false;
let simulationBattery = 20;
let simulationDistance = 0;

function createSimulationVehicle(coordinates) {

    if (simulationVehicleMarker) {
        simulationVehicleMarker.remove();
    }

    const element = document.createElement("div");

    element.className = "evis-simulation-vehicle";

    element.innerHTML = `
        <svg viewBox="0 0 24 24" width="22" height="22">
            <path d="M12 2 L21 21 L12 17 L3 21 Z"
                  fill="#38bdf8"
                  stroke="white"
                  stroke-width="1.5"/>
        </svg>
    `;

    simulationVehicleMarker = new maplibregl.Marker({
        element: element
    })
        .setLngLat(coordinates)
        .addTo(evisMap);
    scheduleRangePrediction();
}
function startVehicleSimulation() {

    if (!selectedRoute || !evisMap) return;

    clearInterval(simulationTimer);

    const coordinates = selectedRoute.geometry.coordinates;

    if (!coordinates || coordinates.length < 2) return;

    let index = 0;

    simulationActive = true;
    simulationDistance = 0;

    createSimulationVehicle(coordinates[0]);

    simulationTimer = setInterval(() => {

        index++;

        if (index >= coordinates.length) {

            clearInterval(simulationTimer);
            simulationActive = false;

            document.getElementById("speedValue").textContent =
                "0 km/h";

            return;
        }

        simulationVehicleMarker.setLngLat(
            coordinates[index]
        );

        const progress = index / (coordinates.length - 1);

        simulationDistance =
            selectedRoute.distance_km * progress;

        updateSimulationBattery();  

    }, 200);
}
document.addEventListener("DOMContentLoaded", () => {

    const startButton =
        document.getElementById("startNavigation");

    startButton.addEventListener("click", () => {

        if (!selectedRoute) return;

        startVehicleSimulation();

        console.log("EVIS navigation simulation started");

    });
});
function updateSimulationBattery() {

    const effectiveCapacity = 30 * 0.96;
    const efficiency = 5;

    const initialEnergy = effectiveCapacity * 0.20;

    const consumedEnergy =
        simulationDistance / efficiency;

    const remainingEnergy = Math.max(
        0, initialEnergy - consumedEnergy
    );

    simulationBattery =
        (remainingEnergy / effectiveCapacity) * 100;

    document.getElementById("batteryValue").textContent =
        `${simulationBattery.toFixed(1)}%`;

    document.getElementById("batteryFill").setAttribute(
        "stroke-dasharray",
        `${simulationBattery} 100`
    );

    document.getElementById("rangeValue").textContent =
        `${(remainingEnergy * efficiency).toFixed(1)} km`;

    const reserveEnergy = effectiveCapacity * 0.05;

    document.getElementById("safeRangeValue").textContent =
        `${(Math.max(0, remainingEnergy - reserveEnergy)
            * efficiency).toFixed(1)} km`;

    if (remainingEnergy <= reserveEnergy) {
        clearInterval(simulationTimer);
        simulationActive = false;

        document.getElementById("speedValue").textContent =
            "0 km/h";

        document.getElementById("recommendationText").textContent =
            "Simulation paused: battery reserve reached.";
    }
    scheduleRangePrediction();
}