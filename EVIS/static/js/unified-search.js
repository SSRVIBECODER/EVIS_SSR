(function () {
    "use strict";

    const trigger = document.getElementById("openUnifiedSearch");
    if (!trigger) return;

    const overlay = document.createElement("div");
    overlay.className = "unified-search-overlay";
    overlay.setAttribute("role", "dialog");
    overlay.setAttribute("aria-modal", "true");
    overlay.setAttribute("aria-label", "Unified EVIS search");
    overlay.innerHTML = `
        <div class="unified-search-dialog">
            <div class="unified-search-head">
                <i data-lucide="search"></i>
                <input class="unified-search-input" type="search"
                       placeholder="Search places, charging stations or EVIS tools"
                       autocomplete="off" aria-label="Search EVIS">
                <button class="unified-search-close" type="button" aria-label="Close search">
                    <i data-lucide="x"></i>
                </button>
            </div>
            <div class="unified-search-tabs" role="tablist">
                <button class="unified-search-tab active" type="button" data-category="all" role="tab">All</button>
                <button class="unified-search-tab" type="button" data-category="places" role="tab">Places</button>
                <button class="unified-search-tab" type="button" data-category="stations" role="tab">Charging stations</button>
                <button class="unified-search-tab" type="button" data-category="tools" role="tab">EVIS tools</button>
            </div>
            <div class="unified-search-body" aria-live="polite"></div>
        </div>`;
    document.body.appendChild(overlay);

    if (window.lucide) window.lucide.createIcons();

    const input = overlay.querySelector(".unified-search-input");
    const body = overlay.querySelector(".unified-search-body");
    const closeButton = overlay.querySelector(".unified-search-close");
    const tabs = [...overlay.querySelectorAll(".unified-search-tab")];
    let activeCategory = "all";
    let placeTimer = null;
    let placeController = null;
    let selectedIndex = -1;
    let currentResults = [];
    let proximity = null;

    const featureTools = [
        { title: "Battery Intelligence", meta: "Battery health and performance", icon: "battery-charging", href: "/dashboard", implemented: true },
        { title: "Charging Intelligence", meta: "Locate and evaluate charging stations", icon: "zap", href: "/navigate", implemented: true },
        { title: "Smart Routing", meta: "Range-aware intelligent navigation", icon: "route", href: "/navigate", implemented: true },
        { title: "Navigation", meta: "Plan an origin and destination journey", icon: "navigation", href: "/navigate", implemented: true },
        { title: "Dashboard", meta: "Vehicle status and trip overview", icon: "layout-dashboard", href: "/dashboard", implemented: true },
        { title: "Insights", meta: "Efficiency and mobility analytics", icon: "chart-no-axes-column", href: "/insights", implemented: true },
        { title: "Mobility Tools", meta: "EV charging and journey tools", icon: "wrench", href: "/navigate", implemented: true },
        { title: "Battery health", meta: "Battery condition and health metrics", icon: "heart-pulse", href: "/dashboard", implemented: true },
        { title: "Range prediction", meta: "Estimated remaining travel range", icon: "gauge", href: "/dashboard", implemented: true },
        { title: "Fleet Operations", meta: "Fleet monitoring and optimization", icon: "truck", href: null, implemented: false },
        { title: "Kafka telemetry monitoring", meta: "Live EV telemetry stream", icon: "activity", href: null, implemented: false }
    ];

    function openSearch() {
        overlay.classList.add("open");
        document.body.style.overflow = "hidden";
        selectedIndex = -1;
        window.setTimeout(() => input.focus(), 100);
        renderInitial();
    }

    function closeSearch() {
        overlay.classList.remove("open");
        document.body.style.overflow = "";
        if (placeController) placeController.abort();
    }

    trigger.addEventListener("click", openSearch);
    closeButton.addEventListener("click", closeSearch);
    overlay.addEventListener("click", (event) => {
        if (event.target === overlay) closeSearch();
    });

    document.addEventListener("keydown", (event) => {
        if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
            event.preventDefault();
            overlay.classList.contains("open") ? closeSearch() : openSearch();
        }
        if (event.key === "Escape" && overlay.classList.contains("open")) {
            closeSearch();
        }
    });

    tabs.forEach((tab) => {
        tab.addEventListener("click", () => {
            activeCategory = tab.dataset.category;
            tabs.forEach((item) => item.classList.toggle("active", item === tab));
            runSearch();
        });
    });

    function getRecent() {
        try {
            return JSON.parse(localStorage.getItem("evisRecentSearches") || "[]");
        } catch (_) {
            return [];
        }
    }

    function saveRecent(query) {
        const clean = query.trim();
        if (!clean) return;
        const recent = [clean, ...getRecent().filter((item) => item !== clean)].slice(0, 6);
        localStorage.setItem("evisRecentSearches", JSON.stringify(recent));
    }

    function iconMarkup(icon) {
        return `<i data-lucide="${icon}"></i>`;
    }

    function safeText(value) {
        const element = document.createElement("span");
        element.textContent = value == null ? "" : String(value);
        return element.innerHTML;
    }

    function stationDetails(station) {
        const details = [];
        if (station.operator && station.operator !== "Unknown") details.push(`Operator: ${station.operator}`);
        if (station.capacity && station.capacity !== "Unknown") details.push(`Capacity: ${station.capacity}`);
        if (station.opening_hours && station.opening_hours !== "Unknown") details.push(`Hours: ${station.opening_hours}`);
        if (station.distance_km != null) details.push(`${station.distance_km} km away`);

        const connectors = Object.entries(station.connectors || {}).map(([key, value]) => {
            const label = key.replace(/^socket:/, "").replace(/_/g, " ");
            return value ? `${label}: ${value}` : label;
        });
        if (connectors.length) details.push(`Connectors: ${connectors.join(", ")}`);

        details.push("Recorded station information · live availability unverified");
        return details.join(" · ");
    }

    function renderInitial() {
        const query = input.value.trim();
        if (!query) {
            const recent = getRecent();
            body.innerHTML = `
                ${recent.length ? `<div class="search-section-label"><span>Recent searches</span></div>
                <div class="search-recent">${recent.map((item) =>
                    `<button class="recent-chip" type="button" data-recent="${safeText(item)}">${safeText(item)}</button>`
                ).join("")}</div>` : ""}
                <div class="search-section-label"><span>EVIS tools</span></div>
                ${featureTools.slice(0, 5).map(toolResult).join("")}`;
            bindRecent();
            refreshIcons();
            currentResults = [...body.querySelectorAll(".search-result")];
            selectedIndex = -1;
        } else {
            runSearch();
        }
    }

    function toolResult(tool) {
        return `
            <button class="search-result" type="button" data-kind="tool"
                    data-href="${tool.href || ""}" data-implemented="${tool.implemented}">
                <span class="search-result-icon">${iconMarkup(tool.icon)}</span>
                <span class="search-result-copy">
                    <span class="search-result-title">${safeText(tool.title)}</span>
                    <span class="search-result-meta">${safeText(tool.meta)}</span>
                </span>
                <span class="search-result-actions">
                    ${tool.implemented
                        ? `<span class="search-result-action">Open</span>`
                        : `<span class="search-result-action coming">Coming soon</span>`}
                </span>
            </button>`;
    }

    function placeResult(place) {
        const address = [place.city, place.state, place.country].filter(Boolean).join(", ");
        return `
            <button class="search-result" type="button" data-kind="place"
                    data-place='${safeText(JSON.stringify(place))}'>
                <span class="search-result-icon">${iconMarkup("map-pin")}</span>
                <span class="search-result-copy">
                    <span class="search-result-title">${safeText(place.name || "Unnamed place")}</span>
                    <span class="search-result-meta">${safeText(address || "Location")}</span>
                </span>
                <span class="search-result-actions">
                    <span class="search-result-action" data-place-role="origin">Origin</span>
                    <span class="search-result-action" data-place-role="destination">Destination</span>
                </span>
            </button>`;
    }

    function stationResult(station) {
        return `
            <button class="search-result" type="button" data-kind="station"
                    data-station='${safeText(JSON.stringify(station))}'>
                <span class="search-result-icon">${iconMarkup("zap")}</span>
                <span class="search-result-copy">
                    <span class="search-result-title">${safeText(station.name || "EV charging station")}</span>
                    <span class="search-result-meta unverified">${safeText(stationDetails(station))}</span>
                </span>
                <span class="search-result-actions">
                    <span class="search-result-action">Highlight on map</span>
                </span>
            </button>`;
    }

    function refreshIcons() {
        if (window.lucide) window.lucide.createIcons();
    }

    function bindRecent() {
        body.querySelectorAll("[data-recent]").forEach((chip) => {
            chip.addEventListener("click", () => {
                input.value = chip.dataset.recent;
                runSearch();
            });
        });
    }

    async function runSearch() {
        const query = input.value.trim();
        selectedIndex = -1;

        if (!query) {
            renderInitial();
            return;
        }

        saveRecent(query);
        body.innerHTML = `<div class="search-loading">Searching EVIS</div>`;

        if (activeCategory === "tools") {
            const normalized = query.toLowerCase();
            const tools = featureTools.filter((tool) =>
                `${tool.title} ${tool.meta}`.toLowerCase().includes(normalized)
            );
            body.innerHTML = tools.length
                ? `<div class="search-section-label"><span>EVIS tools</span><span>${tools.length} results</span></div>${tools.map(toolResult).join("")}`
                : `<div class="search-empty">No EVIS tools match “${safeText(query)}”.</div>`;
            bindResults();
            return;
        }

        if (placeController) placeController.abort();

        const requests = [];
        if (activeCategory === "all" || activeCategory === "places") {
            if (placeController) placeController.abort();
            placeController = new AbortController();
            requests.push(
                query.length >= 3
                    ? fetch(`/api/search?q=${encodeURIComponent(query)}`, { signal: placeController.signal })
                        .then((response) => response.ok ? response.json() : [])
                        .catch((error) => error.name === "AbortError" ? [] : [])
                    : Promise.resolve([])
            );
        } else {
            requests.push(Promise.resolve([]));
        }

        if (activeCategory === "all" || activeCategory === "stations") {
            const proximityParams = proximity
                ? `&lat=${encodeURIComponent(proximity.latitude)}&lon=${encodeURIComponent(proximity.longitude)}`
                : "";
            requests.push(
                fetch(`/api/stations/search?q=${encodeURIComponent(query)}&limit=30${proximityParams}`)
                    .then((response) => response.ok ? response.json() : { stations: [] })
                    .catch(() => ({ stations: [] }))
            );
        } else {
            requests.push(Promise.resolve({ stations: [] }));
        }

        const [places, stationData] = await Promise.all(requests);
        if (input.value.trim() !== query) return;

        const sections = [];
        if (activeCategory === "all" || activeCategory === "places") {
            const placeResults = Array.isArray(places) ? places.slice(0, 6) : [];
            sections.push(placeResults.length
                ? `<div class="search-section-label"><span>Places and destinations</span><span>${placeResults.length}</span></div>${placeResults.map(placeResult).join("")}`
                : "");
        }
        if (activeCategory === "all" || activeCategory === "stations") {
            const stationResults = stationData.stations || [];
            sections.push(stationResults.length
                ? `<div class="search-section-label"><span>Charging stations</span><span>${stationData.total_records || stationResults.length} local records</span></div>${stationResults.map(stationResult).join("")}`
                : "");
        }
        if (activeCategory === "all") {
            const normalized = query.toLowerCase();
            const matchingTools = featureTools.filter((tool) =>
                `${tool.title} ${tool.meta}`.toLowerCase().includes(normalized)
            ).slice(0, 4);
            if (matchingTools.length) {
                sections.push(`<div class="search-section-label"><span>EVIS tools</span><span>${matchingTools.length}</span></div>${matchingTools.map(toolResult).join("")}`);
            }
        }

        body.innerHTML = sections.join("") || `<div class="search-empty">No matches found. Try a place, station name or EVIS feature.</div>`;
        bindResults();
    }

    let searchTimer = null;
    input.addEventListener("input", () => {
        window.clearTimeout(searchTimer);
        searchTimer = window.setTimeout(runSearch, 280);
    });

    function bindResults() {
        currentResults = [...body.querySelectorAll(".search-result")];
        selectedIndex = -1;
        refreshIcons();

        currentResults.forEach((result) => {
            result.addEventListener("click", (event) => {
                const roleTarget = event.target.closest("[data-place-role]");

                if (result.dataset.kind === "place") {
                    const place = JSON.parse(result.dataset.place);
                    const role = roleTarget ? roleTarget.dataset.placeRole : "destination";
                    selectPlace(place, role);
                } else if (result.dataset.kind === "station") {
                    selectStation(JSON.parse(result.dataset.station));
                } else if (result.dataset.kind === "tool") {
                    if (result.dataset.implemented === "true" && result.dataset.href) {
                        closeSearch();
                        window.location.href = result.dataset.href;
                    }
                }
            });
        });
    }

    function selectPlace(place, role) {
        if (window.location.pathname === "/navigate") {
            closeSearch();
            window.dispatchEvent(new CustomEvent("evis-place-selected", {
                detail: { role, place }
            }));
        } else {
            localStorage.setItem("evisPendingLocation", JSON.stringify({ role, place }));
            closeSearch();
            window.location.href = "/navigate";
        }
    }

    function selectStation(station) {
        localStorage.setItem("evisPendingStation", JSON.stringify(station));
        closeSearch();
        if (window.location.pathname === "/navigate") {
            window.dispatchEvent(new CustomEvent("evis-station-selected", {
                detail: station
            }));
        } else {
            window.location.href = "/navigate";
        }
    }

    document.addEventListener("keydown", (event) => {
        if (!overlay.classList.contains("open")) return;

        if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            currentResults = [...body.querySelectorAll(".search-result")];
            if (!currentResults.length) return;

            selectedIndex += event.key === "ArrowDown" ? 1 : -1;
            if (selectedIndex >= currentResults.length) selectedIndex = 0;
            if (selectedIndex < 0) selectedIndex = currentResults.length - 1;

            currentResults.forEach((item, index) =>
                item.classList.toggle("selected", index === selectedIndex)
            );
            currentResults[selectedIndex].scrollIntoView({ block: "nearest" });
        }

        if (event.key === "Enter" && selectedIndex >= 0) {
            event.preventDefault();
            currentResults[selectedIndex].click();
        }
    });

    if (navigator.geolocation) {
        navigator.geolocation.getCurrentPosition(
            (position) => {
                proximity = {
                    latitude: position.coords.latitude,
                    longitude: position.coords.longitude
                };
            },
            () => {},
            { maximumAge: 300000, timeout: 4000 }
        );
    }

    function handlePendingSelections() {
        const pendingPlace = JSON.parse(localStorage.getItem("evisPendingLocation") || "null");
        if (pendingPlace) {
            localStorage.removeItem("evisPendingLocation");
            window.dispatchEvent(new CustomEvent("evis-place-selected", {
                detail: pendingPlace
            }));
        }

        const pendingStation = JSON.parse(localStorage.getItem("evisPendingStation") || "null");
        if (pendingStation) {
            localStorage.removeItem("evisPendingStation");
            window.dispatchEvent(new CustomEvent("evis-station-selected", {
                detail: pendingStation
            }));
        }
    }

    if (window.location.pathname === "/navigate") {
        window.addEventListener("load", handlePendingSelections);
        window.setTimeout(handlePendingSelections, 600);
    }
})();
