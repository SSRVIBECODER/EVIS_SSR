document.addEventListener("DOMContentLoaded", () => {
    if (window.lucide) window.lucide.createIcons();

    const transition = document.getElementById("moduleTransition");
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    document.addEventListener("click", (event) => {
        const link = event.target.closest(
            ".module-nav a, .module-icon, .module-avatar, .search-results a"
        );
        if (
            !link ||
            event.defaultPrevented ||
            event.button !== 0 ||
            event.ctrlKey ||
            event.metaKey ||
            event.shiftKey ||
            event.altKey ||
            link.target === "_blank" ||
            !transition ||
            reducedMotion
        ) {
            return;
        }

        event.preventDefault();
        const destination = link.href;
        transition.classList.add("visible");
        transition.animate(
            [
                { opacity: 0, transform: "scale(1.015)" },
                { opacity: 1, transform: "scale(1)" }
            ],
            {
                duration: 280,
                easing: "cubic-bezier(.22,1,.36,1)",
                fill: "forwards"
            }
        ).finished.then(() => window.location.assign(destination));
    });

    const input = document.getElementById("searchInput");
    const searchForm = document.getElementById("evisSearch");
    const clearButton = document.getElementById("clearSearch");
    const results = document.getElementById("searchResults");
    const status = document.getElementById("searchStatus");
    const recentContainer = document.getElementById("recentSearches");
    const categoryButtons = [...document.querySelectorAll(".search-category")];
    const pagination = document.getElementById("stationPagination");
    const previousPageButton = document.getElementById("previousStationPage");
    const nextPageButton = document.getElementById("nextStationPage");
    const pageLabel = document.getElementById("stationPageLabel");

    if (input && searchForm && results && status) {
        const tools = [
            {
                title: "Nearby charging stations",
                description: "Find compatible chargers around your vehicle.",
                keywords: "charging stations chargers nearby connectors",
                icon: "zap",
                href: "/navigate"
            },
            {
                title: "Battery and range health",
                description: "View charge state, estimated range and battery condition.",
                keywords: "battery health range soc status",
                icon: "battery-charging",
                href: "/dashboard"
            },
            {
                title: "Efficiency insights",
                description: "Review energy usage, savings and driving performance.",
                keywords: "efficiency energy cost carbon emissions insights",
                icon: "chart-no-axes-column",
                href: "/insights"
            },
            {
                title: "Battery Intelligence",
                description: "Battery condition and range prediction tools.",
                keywords: "battery intelligence health range prediction",
                icon: "heart-pulse",
                href: "/mobility-tools?tool=range"
            },
            {
                title: "Charging Intelligence",
                description: "Explore charging options and station recommendations.",
                keywords: "charging intelligence charger recommendations",
                icon: "plug-zap",
                href: "/mobility-tools?tool=charging"
            },
            {
                title: "Smart Routing",
                description: "Plan an energy-aware journey with charging stops.",
                keywords: "smart routing route navigation journey",
                icon: "route",
                href: "/mobility-tools?tool=routing"
            },
            {
                title: "Dashboard",
                description: "Review vehicle status, battery metrics and trip activity.",
                keywords: "dashboard vehicle overview",
                icon: "layout-dashboard",
                href: "/dashboard"
            },
            {
                title: "Navigation",
                description: "Choose locations and plan a simulated journey.",
                keywords: "navigation map origin destination",
                icon: "navigation",
                href: "/navigate"
            },
            {
                title: "Insights",
                description: "Explore efficiency and mobility analytics.",
                keywords: "insights analytics efficiency",
                icon: "chart-no-axes-column",
                href: "/insights"
            },
            {
                title: "Mobility Tools",
                description: "Open EV battery, charging, route-energy and simulation tools.",
                keywords: "mobility tools range charging planner",
                icon: "wrench",
                href: "/mobility-tools"
            },
            {
                title: "Battery health",
                description: "Review battery condition and health metrics.",
                keywords: "battery health condition soh",
                icon: "heart-pulse",
                href: "/mobility-tools?tool=range"
            },
            {
                title: "Range prediction",
                description: "Review estimated range and battery prediction tools.",
                keywords: "range prediction estimated distance battery",
                icon: "gauge",
                href: "/mobility-tools?tool=range"
            },
            {
                title: "Fleet Operations",
                description: "Multi-vehicle monitoring and fleet optimization are planned.",
                keywords: "fleet operations multi vehicle",
                icon: "truck",
                href: null
            },
            {
                title: "Kafka telemetry monitoring",
                description: "Kafka telemetry monitoring is not enabled in this deployment.",
                keywords: "kafka telemetry monitoring stream",
                icon: "activity",
                href: null
            }
        ];

        let activeCategory = "all";
        let stationPage = 1;
        let currentRequest = 0;
        let requestController = null;
        let searchTimer = null;

        function escapeHtml(value) {
            return String(value == null ? "" : value).replace(/[&<>"']/g, (character) => ({
                "&": "&amp;",
                "<": "&lt;",
                ">": "&gt;",
                '"': "&quot;",
                "'": "&#39;"
            })[character]);
        }

        function highlight(value, query) {
            const text = String(value == null ? "" : value);
            const terms = [...new Set(query.trim().split(/\s+/).filter(Boolean))]
                .sort((left, right) => right.length - left.length);
            if (!terms.length) return escapeHtml(text);

            const escapedPattern = terms
                .map((term) => term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
                .join("|");
            const expression = new RegExp(`(${escapedPattern})`, "ig");
            let html = "";
            let lastIndex = 0;

            for (const match of text.matchAll(expression)) {
                html += escapeHtml(text.slice(lastIndex, match.index));
                html += `<mark>${escapeHtml(match[0])}</mark>`;
                lastIndex = match.index + match[0].length;
            }
            return html + escapeHtml(text.slice(lastIndex));
        }

        function getRecentSearches() {
            try {
                const recent = JSON.parse(localStorage.getItem("evisRecentSearches") || "[]");
                return Array.isArray(recent)
                    ? recent.filter((item) => typeof item === "string").slice(0, 6)
                    : [];
            } catch (error) {
                console.warn("EVIS could not read recent searches:", error);
                return [];
            }
        }

        function saveRecentSearch(query) {
            const cleaned = query.trim();
            if (!cleaned) return;
            try {
                const recent = [
                    cleaned,
                    ...getRecentSearches().filter((item) => item.toLowerCase() !== cleaned.toLowerCase())
                ].slice(0, 6);
                localStorage.setItem("evisRecentSearches", JSON.stringify(recent));
            } catch (error) {
                console.warn("EVIS could not save recent searches:", error);
            }
        }

        function updateRecentSearches() {
            if (!recentContainer) return;
            const recent = getRecentSearches();
            recentContainer.hidden = !recent.length;
            recentContainer.replaceChildren();
            if (!recent.length) return;

            const label = document.createElement("span");
            label.className = "search-recent-label";
            label.textContent = "Recent";
            recentContainer.appendChild(label);

            recent.forEach((query) => {
                const button = document.createElement("button");
                button.type = "button";
                button.textContent = query;
                button.addEventListener("click", () => {
                    input.value = query;
                    stationPage = 1;
                    updateClearButton();
                    performSearch();
                });
                recentContainer.appendChild(button);
            });
        }

        function updateClearButton() {
            if (clearButton) clearButton.hidden = !input.value;
        }

        function setStatus(message, isError) {
            status.textContent = message;
            status.classList.toggle("error", Boolean(isError));
        }

        function showMessage(message, className) {
            results.innerHTML = `<div class="${className}">${escapeHtml(message)}</div>`;
            results.setAttribute("aria-busy", "false");
            if (window.lucide) window.lucide.createIcons();
        }

        function showLoading() {
            results.innerHTML = '<div class="search-loading">Searching places, stations and tools…</div>';
            results.setAttribute("aria-busy", "true");
            if (window.lucide) window.lucide.createIcons();
        }

        function showPagination(data) {
            if (!pagination) return;
            const isStationCategory = activeCategory === "stations";
            pagination.hidden = !isStationCategory || !data || data.total_matches <= data.per_page;
            if (!data) return;
            pageLabel.textContent = `Page ${data.page} of ${data.pages} · ${data.total_matches} stations`;
            previousPageButton.disabled = data.page <= 1;
            nextPageButton.disabled = data.page >= data.pages;
        }

        function setCategory(category) {
            activeCategory = category;
            stationPage = 1;
            categoryButtons.forEach((button) => {
                const selected = button.dataset.category === category;
                button.classList.toggle("active", selected);
                button.setAttribute("aria-selected", String(selected));
            });
            performSearch();
        }

        function scoreTool(tool, query) {
            const normalizedQuery = query.toLowerCase().trim();
            if (!normalizedQuery) return 0;
            const title = tool.title.toLowerCase();
            const searchText = `${title} ${tool.description} ${tool.keywords}`.toLowerCase();
            if (title === normalizedQuery) return 100;
            if (title.includes(normalizedQuery)) return 80;
            const terms = normalizedQuery.split(/\s+/).filter(Boolean);
            const matched = terms.filter((term) => searchText.includes(term)).length;
            return matched ? 30 + matched * 10 : 0;
        }

        function renderTools(query, includeAll) {
            const matchingTools = tools
                .map((tool) => ({ tool, score: query ? scoreTool(tool, query) : 1 }))
                .filter((entry) => entry.score > 0)
                .sort((left, right) => right.score - left.score)
                .slice(0, includeAll ? tools.length : 5);
            return matchingTools.map(({ tool }) => `
                <article class="search-result-card">
                    <span class="search-result-icon"><i data-lucide="${escapeHtml(tool.icon)}"></i></span>
                    <div class="search-result-copy">
                        <strong>${highlight(tool.title, query)}</strong>
                        <p>${highlight(tool.description, query)}</p>
                    </div>
                    ${tool.href
                        ? `<a href="${escapeHtml(tool.href)}" data-result-action>Open <i data-lucide="arrow-right"></i></a>`
                        : '<span class="search-coming">Coming soon</span>'}
                </article>
            `).join("");
        }

        function renderSection(title, content, count) {
            if (!content) return "";
            return `<div class="search-result-section">
                <div class="search-section-heading">${escapeHtml(title)}${count == null ? "" : ` <span>${escapeHtml(count)}</span>`}</div>
                ${content}
            </div>`;
        }

        function renderPlaces(places, query) {
            return places.map((place) => {
                const name = place.name || place.city || "Unnamed location";
                const address = place.address || [place.city, place.state, place.country]
                    .filter(Boolean).join(", ") || "Address not provided";
                const serializedPlace = escapeHtml(JSON.stringify({
                    name,
                    address,
                    city: place.city || "",
                    state: place.state || "",
                    country: place.country || "",
                    latitude: place.latitude,
                    longitude: place.longitude
                }));
                return `
                    <article class="search-result-card">
                        <span class="search-result-icon"><i data-lucide="map-pin"></i></span>
                        <div class="search-result-copy">
                            <strong>${highlight(name, query)}</strong>
                            <p>${highlight(address, query)}</p>
                        </div>
                        <div class="search-result-actions">
                            <button type="button" data-place="${serializedPlace}" data-action="map" data-result-action>View on map</button>
                            <button type="button" data-place="${serializedPlace}" data-action="origin" data-result-action>Set as origin</button>
                            <button type="button" data-place="${serializedPlace}" data-action="destination" data-result-action>Set as destination</button>
                            <button type="button" data-place="${serializedPlace}" data-action="plan" data-result-action>Plan simulated journey</button>
                        </div>
                    </article>`;
            }).join("");
        }

        function stationDetails(station, query) {
            const details = [];
            if (station.operator && String(station.operator).toLowerCase() !== "unknown") {
                details.push(`Operator: ${highlight(station.operator, query)}`);
            }
            if (station.capacity && String(station.capacity).toLowerCase() !== "unknown") {
                details.push(`Reported capacity: ${highlight(station.capacity, query)}`);
            }
            if (station.opening_hours && String(station.opening_hours).toLowerCase() !== "unknown") {
                details.push(`Hours: ${highlight(station.opening_hours, query)}`);
            }
            const connectorLabels = {
                "socket:ccs": "CCS",
                "socket:ccs2": "CCS2",
                "socket:chademo": "CHAdeMO",
                "socket:gb_dc": "GB DC",
                "socket:type2": "Type 2",
                "socket:type2_combo": "CCS Combo 2"
            };
            const connectors = Object.entries(station.connectors || {})
                .filter(([, value]) => value && String(value).toLowerCase() !== "unknown")
                .map(([key, value]) => {
                    const label = connectorLabels[key] ||
                        key.replace(/^socket:/, "").replace(/_/g, " ").replace(/type2/gi, "Type 2");
                    return `${highlight(label, query)}${value === true ? "" : `: ${highlight(value, query)}`}`;
                });
            if (connectors.length) details.push(`Connectors: ${connectors.join(", ")}`);
            if (station.distance_km != null) details.push(`${station.distance_km} km away`);
            if (Number.isFinite(Number(station.latitude)) && Number.isFinite(Number(station.longitude))) {
                details.push(`Coordinates ${highlight(Number(station.latitude).toFixed(4), query)}, ${highlight(Number(station.longitude).toFixed(4), query)}`);
            }
            details.push('<span class="availability">Live availability unverified</span>');
            return details.join(" · ");
        }

        function renderStations(stations, query) {
            return stations.map((station) => {
                const serializedStation = escapeHtml(JSON.stringify({
                    id: station.id,
                    name: station.name,
                    latitude: station.latitude,
                    longitude: station.longitude
                }));
                return `
                    <article class="search-result-card">
                        <span class="search-result-icon"><i data-lucide="zap"></i></span>
                        <div class="search-result-copy">
                            <strong>${highlight(station.name || "EV charging station", query)}</strong>
                            <p class="search-result-meta">${stationDetails(station, query)}</p>
                        </div>
                        <div class="search-result-actions">
                            <button type="button" data-station="${serializedStation}" data-result-action>Locate on map</button>
                        </div>
                    </article>`;
            }).join("");
        }

        async function fetchJson(url, signal) {
            const response = await fetch(url, { signal });
            let data;
            try {
                data = await response.json();
            } catch (error) {
                throw new Error("The search service returned an unreadable response.");
            }
            if (!response.ok || data.success === false || data.error) {
                throw new Error(data.error || `Search failed (${response.status}).`);
            }
            return data;
        }

        async function fetchPlaces(query, signal) {
            if (query.length < 3) return [];
            const data = await fetchJson(`/api/search?q=${encodeURIComponent(query)}`, signal);
            if (!Array.isArray(data)) throw new Error("Place search returned an invalid response.");
            return data;
        }

        async function fetchStations(query, page, location, signal, limit) {
            const parameters = new URLSearchParams({
                q: query,
                page: String(page),
                limit: String(limit)
            });
            if (location) {
                parameters.set("lat", String(location.latitude));
                parameters.set("lon", String(location.longitude));
            }
            const data = await fetchJson(`/api/stations/search?${parameters.toString()}`, signal);
            if (!Array.isArray(data.stations)) throw new Error("Station search returned an invalid response.");
            return data;
        }

        function navigateToPlace(place, action) {
            const latitude = Number(place.latitude);
            const longitude = Number(place.longitude);
            if (
                !place.name ||
                !Number.isFinite(latitude) ||
                !Number.isFinite(longitude) ||
                latitude < -90 || latitude > 90 ||
                longitude < -180 || longitude > 180
            ) {
                setStatus("This location does not include valid map coordinates.", true);
                return;
            }

            const parameters = new URLSearchParams({
                evis_action: action,
                evis_name: String(place.name).slice(0, 300),
                evis_lat: String(latitude),
                evis_lon: String(longitude)
            });
            window.location.assign(`/navigate?${parameters.toString()}`);
        }

        function navigateToStation(station) {
            const latitude = Number(station.latitude);
            const longitude = Number(station.longitude);
            if (
                !station.id ||
                !Number.isFinite(latitude) ||
                !Number.isFinite(longitude) ||
                latitude < -90 || latitude > 90 ||
                longitude < -180 || longitude > 180
            ) {
                setStatus("This station does not include valid map coordinates.", true);
                return;
            }

            const parameters = new URLSearchParams({
                evis_station_id: String(station.id).slice(0, 100),
                evis_station_name: String(station.name || "EV charging station").slice(0, 300),
                evis_lat: String(latitude),
                evis_lon: String(longitude)
            });
            window.location.assign(`/navigate?${parameters.toString()}`);
        }

        results.addEventListener("click", (event) => {
            const button = event.target.closest("button[data-result-action]");
            if (!button) return;
            if (button.dataset.place) {
                try {
                    navigateToPlace(JSON.parse(button.dataset.place), button.dataset.action);
                } catch (error) {
                    setStatus("The selected place could not be read. Search again and retry.", true);
                }
            } else if (button.dataset.station) {
                try {
                    navigateToStation(JSON.parse(button.dataset.station));
                } catch (error) {
                    setStatus("The selected station could not be read. Search again and retry.", true);
                }
            }
        });

        async function performSearch() {
            const query = input.value.trim();
            const requestId = ++currentRequest;
            if (requestController) requestController.abort();
            requestController = new AbortController();
            const { signal } = requestController;
            updateClearButton();
            updateRecentSearches();
            showPagination(null);

            if (!query && activeCategory !== "stations") {
                results.setAttribute("aria-busy", "false");
                if (activeCategory === "tools") {
                    results.innerHTML = renderTools("", true);
                    setStatus(
                        `${tools.filter((tool) => tool.href).length} implemented EVIS tools · ` +
                        `${tools.filter((tool) => !tool.href).length} planned.`
                    );
                } else {
                    results.innerHTML = `
                        <article data-search="charging stations chargers nearby"><i data-lucide="zap"></i><div><strong>Nearby charging stations</strong><p>Find compatible chargers around your vehicle.</p></div><a href="/navigate">Open <i data-lucide="arrow-right"></i></a></article>
                        <article data-search="battery health range soc"><i data-lucide="battery-charging"></i><div><strong>Battery and range health</strong><p>View charge state, estimated range and battery condition.</p></div><a href="/dashboard">Open <i data-lucide="arrow-right"></i></a></article>
                        <article data-search="efficiency energy cost carbon emissions insights"><i data-lucide="chart-no-axes-column"></i><div><strong>Efficiency insights</strong><p>Review energy usage, savings and driving performance.</p></div><a href="/insights">Open <i data-lucide="arrow-right"></i></a></article>`;
                    setStatus("Search places, all 648 recorded charging stations, and EVIS tools.");
                }
                if (window.lucide) window.lucide.createIcons();
                return;
            }

            if (!query && activeCategory === "places") {
                showMessage("Enter at least 3 characters to search locations.", "search-empty");
                setStatus("Place search uses EVIS's existing Photon geocoding service.");
                return;
            }

            if (query.length < 3 && (activeCategory === "places" || activeCategory === "all")) {
                if (activeCategory === "all" && query.length > 0) {
                    const matchingTools = renderTools(query, false);
                    results.innerHTML = matchingTools || '<div class="search-empty">Type at least 3 characters to search places and stations.</div>';
                    setStatus(matchingTools ? "Matching EVIS tools." : "Type at least 3 characters to search places and stations.");
                    if (window.lucide) window.lucide.createIcons();
                } else {
                    showMessage("Enter at least 3 characters to search locations.", "search-empty");
                    setStatus("Place search uses EVIS's existing Photon geocoding service.");
                }
                return;
            }

            saveRecentSearch(query);
            showLoading();
            setStatus("Searching…");

            if (activeCategory === "tools") {
                const renderedTools = renderTools(query, true);
                results.innerHTML = renderedTools || `<div class="search-empty">No EVIS tools match “${escapeHtml(query)}”.</div>`;
                results.setAttribute("aria-busy", "false");
                setStatus(renderedTools ? "Matching implemented EVIS tools." : "No matching EVIS tools.");
                if (window.lucide) window.lucide.createIcons();
                return;
            }

            const needsPlaces = activeCategory === "all" || activeCategory === "places";
            const needsStations = activeCategory === "all" || activeCategory === "stations";
            const placePromise = needsPlaces && query.length >= 3
                ? fetchPlaces(query, signal)
                : Promise.resolve([]);
            const stationLimit = activeCategory === "stations" ? 10 : 5;
            const stationPromise = needsStations
                ? fetchStations(query, activeCategory === "stations" ? stationPage : 1, null, signal, stationLimit)
                : Promise.resolve(null);
            const [placeResult, stationResult] = await Promise.allSettled([placePromise, stationPromise]);
            if (requestId !== currentRequest || signal.aborted) return;

            let places = placeResult.status === "fulfilled" ? placeResult.value : [];
            let stationData = stationResult.status === "fulfilled" ? stationResult.value : null;
            const errors = [];
            if (placeResult.status === "rejected" && placeResult.reason.name !== "AbortError") {
                errors.push(`Places: ${placeResult.reason.message}`);
            }
            if (stationResult.status === "rejected" && stationResult.reason.name !== "AbortError") {
                errors.push(`Stations: ${stationResult.reason.message}`);
            }

            let nearbyMode = false;
            if (
                activeCategory === "stations" &&
                stationData &&
                stationData.total_matches === 0 &&
                query.length >= 3
            ) {
                try {
                    places = await fetchPlaces(query, signal);
                } catch (error) {
                    if (error.name !== "AbortError") errors.push(`Places: ${error.message}`);
                }
            }
            const bestPlace = places[0];
            if (
                needsStations &&
                stationData &&
                stationData.total_matches === 0 &&
                bestPlace &&
                Number.isFinite(Number(bestPlace.latitude)) &&
                Number.isFinite(Number(bestPlace.longitude))
            ) {
                try {
                    stationData = await fetchStations(
                        "",
                        activeCategory === "stations" ? stationPage : 1,
                        bestPlace,
                        signal,
                        stationLimit
                    );
                    nearbyMode = true;
                } catch (error) {
                    if (error.name !== "AbortError") errors.push(`Nearby stations: ${error.message}`);
                }
            }

            if (requestId !== currentRequest || signal.aborted) return;
            const sections = [];

            if (activeCategory === "all" || activeCategory === "places") {
                const placeHtml = places.length
                    ? renderPlaces(places.slice(0, 5), query)
                    : "";
                if (placeHtml) sections.push(renderSection("Places and destinations", placeHtml, places.length));
            }

            if ((activeCategory === "all" || activeCategory === "stations") && stationData) {
                const stationHtml = stationData.stations.length
                    ? renderStations(stationData.stations, nearbyMode ? "" : query)
                    : "";
                if (stationHtml) {
                    const title = nearbyMode
                        ? `Charging stations near ${bestPlace.name || bestPlace.city || query}`
                        : "Charging stations";
                    const stationCount = nearbyMode
                        ? `${stationData.total_matches} records · nearest first`
                        : `${stationData.total_matches} matches`;
                    sections.push(renderSection(title, stationHtml, stationCount));
                }
                if (activeCategory === "stations") showPagination(stationData);
            }

            if (activeCategory === "all" || activeCategory === "tools") {
                const toolHtml = renderTools(query, false);
                if (toolHtml) sections.push(renderSection("EVIS tools", toolHtml));
            }

            if (errors.length) {
                sections.push(`<div class="search-error">${escapeHtml(errors.join(" "))}</div>`);
            }
            if (!sections.length) {
                sections.push(`<div class="search-empty">No matches found. Try a place, station name, operator, connector or EVIS tool.</div>`);
            }
            results.innerHTML = sections.join("");
            results.setAttribute("aria-busy", "false");

            const totalMatches =
                ((activeCategory === "all" || activeCategory === "places") ? places.length : 0)
                + ((activeCategory === "all" || activeCategory === "stations") && stationData
                    ? stationData.total_matches
                    : 0);
            const matchingToolCount =
                (activeCategory === "all" || activeCategory === "tools")
                    ? tools.filter((tool) => scoreTool(tool, query) > 0).length
                    : 0;
            const statusMessage = nearbyMode
                ? `${stationData.total_matches} recorded stations sorted by distance near ${bestPlace.name || bestPlace.city || query}.`
                : `${totalMatches + matchingToolCount} relevant results.`;
            setStatus(errors.length ? `${statusMessage} ${errors.join(" ")}` : statusMessage, errors.length > 0 && !sections.some((section) => section.includes("search-result-card")));
            if (window.lucide) window.lucide.createIcons();
        }

        input.addEventListener("input", () => {
            stationPage = 1;
            updateClearButton();
            window.clearTimeout(searchTimer);
            if (requestController) requestController.abort();
            showLoading();
            searchTimer = window.setTimeout(performSearch, 300);
        });

        searchForm.addEventListener("submit", (event) => {
            event.preventDefault();
            window.clearTimeout(searchTimer);
            performSearch();
        });

        if (clearButton) {
            clearButton.addEventListener("click", () => {
                window.clearTimeout(searchTimer);
                input.value = "";
                stationPage = 1;
                updateClearButton();
                input.focus();
                performSearch();
            });
        }

        categoryButtons.forEach((button) => {
            button.addEventListener("click", () => setCategory(button.dataset.category));
        });

        if (previousPageButton) {
            previousPageButton.addEventListener("click", () => {
                if (stationPage > 1) {
                    stationPage -= 1;
                    performSearch();
                }
            });
        }
        if (nextPageButton) {
            nextPageButton.addEventListener("click", () => {
                stationPage += 1;
                performSearch();
            });
        }

        function moveResultFocus(direction) {
            const actions = [...results.querySelectorAll("[data-result-action]")];
            if (!actions.length) return;
            const currentIndex = actions.indexOf(document.activeElement);
            const nextIndex = currentIndex < 0
                ? (direction > 0 ? 0 : actions.length - 1)
                : (currentIndex + direction + actions.length) % actions.length;
            actions[nextIndex].focus();
        }

        document.addEventListener("keydown", (event) => {
            if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
                event.preventDefault();
                input.focus();
                input.select();
                return;
            }
            if (event.key === "Escape" && document.activeElement === input && input.value) {
                input.value = "";
                stationPage = 1;
                updateClearButton();
                performSearch();
                return;
            }
            if (event.key === "ArrowDown" && document.activeElement === input) {
                event.preventDefault();
                moveResultFocus(1);
            } else if (
                event.key === "ArrowDown" &&
                document.activeElement.closest("#searchResults")
            ) {
                event.preventDefault();
                moveResultFocus(1);
            } else if (
                event.key === "ArrowUp" &&
                document.activeElement.closest("#searchResults")
            ) {
                event.preventDefault();
                moveResultFocus(-1);
            } else if (event.key === "Enter" && document.activeElement === input) {
                event.preventDefault();
                window.clearTimeout(searchTimer);
                performSearch();
            }
        });

        updateClearButton();
        updateRecentSearches();
        if (window.lucide) window.lucide.createIcons();
    }

    const markRead = document.getElementById("markRead");
    if (markRead) {
        markRead.addEventListener("click", () => {
            document.querySelectorAll(".notification-list .unread")
                .forEach((item) => item.classList.remove("unread"));
            markRead.textContent = "All notifications read";
            markRead.disabled = true;
        });
    }
});
