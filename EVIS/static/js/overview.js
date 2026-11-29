document.addEventListener("DOMContentLoaded", () => {
    const dialog = document.getElementById("overviewModal");
    const openButton = document.getElementById("overviewButton");
    if (!dialog || !openButton) return;

    const shell = dialog.querySelector(".overview-shell");
    const scenes = [...dialog.querySelectorAll(".overview-scene")];
    const segments = [...dialog.querySelectorAll(".progress-segment")];
    const playButton = document.getElementById("overviewPlayPause");
    const previousButton = document.getElementById("overviewPrevious");
    const nextButton = document.getElementById("overviewNext");
    const restartButton = document.getElementById("overviewRestart");
    const closeButton = document.getElementById("closeOverview");
    const skipButton = document.getElementById("skipOverview");
    const elapsedLabel = document.getElementById("overviewElapsed");
    const titleLabel = document.getElementById("overviewSceneTitle");

    const sceneTitles = [
        "Intelligence in Motion",
        "Battery Intelligence",
        "Smart Navigation",
        "Charging Intelligence",
        "Connected Intelligence",
        "The Future of Mobility"
    ];
    const sceneDurations = [7000, 7000, 7000, 7000, 7000, 5000];
    const totalDuration = sceneDurations.reduce((total, duration) => total + duration, 0);
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let activeScene = 0;
    let sceneStartedAt = 0;
    let pausedElapsed = 0;
    let animationFrame = 0;
    let playing = false;

    function formatTime(milliseconds) {
        const seconds = Math.floor(milliseconds / 1000);
        return `00:${String(seconds).padStart(2, "0")}`;
    }

    function elapsedBeforeScene(index) {
        return sceneDurations.slice(0, index).reduce((total, duration) => total + duration, 0);
    }

    function setScene(index, resetElapsed) {
        activeScene = Math.max(0, Math.min(index, scenes.length - 1));
        if (resetElapsed !== false) {
            pausedElapsed = 0;
            sceneStartedAt = performance.now();
        }

        scenes.forEach((scene, sceneIndex) => {
            const active = sceneIndex === activeScene;
            scene.classList.toggle("active", active);
            scene.setAttribute("aria-hidden", String(!active));
            scene.inert = !active;
        });

        segments.forEach((segment, segmentIndex) => {
            segment.classList.toggle("complete", segmentIndex < activeScene);
            segment.classList.toggle("current", segmentIndex === activeScene);
            segment.style.setProperty("--scene-progress", "0%");
            segment.setAttribute("aria-current", segmentIndex === activeScene ? "step" : "false");
        });

        titleLabel.textContent = sceneTitles[activeScene];
        updatePlaybackControl();
        renderProgress(pausedElapsed);
    }

    function renderProgress(sceneElapsed) {
        const boundedElapsed = Math.min(sceneElapsed, sceneDurations[activeScene]);
        const progress = (boundedElapsed / sceneDurations[activeScene]) * 100;
        const segment = segments[activeScene];
        segment.style.setProperty("--scene-progress", `${progress}%`);

        const totalElapsed = Math.min(
            totalDuration,
            elapsedBeforeScene(activeScene) + boundedElapsed
        );
        elapsedLabel.textContent = formatTime(totalElapsed);
    }

    function updatePlaybackControl() {
        shell.classList.toggle("overview-paused", !playing);
        playButton.setAttribute("aria-label", playing ? "Pause overview" : "Play overview");
    }

    function stopTicker() {
        if (animationFrame) {
            cancelAnimationFrame(animationFrame);
            animationFrame = 0;
        }
    }

    function tick(now) {
        if (!playing || !dialog.open) {
            stopTicker();
            return;
        }

        const duration = sceneDurations[activeScene];
        const currentElapsed = Math.max(0, now - sceneStartedAt);

        if (currentElapsed >= duration) {
            if (activeScene === scenes.length - 1) {
                pausedElapsed = duration;
                renderProgress(duration);
                pause();
                return;
            }

            const nextStart = sceneStartedAt + duration;
            activeScene += 1;
            sceneStartedAt = nextStart;
            pausedElapsed = Math.max(0, now - sceneStartedAt);
            setScene(activeScene, false);
        } else {
            pausedElapsed = currentElapsed;
            renderProgress(currentElapsed);
        }

        animationFrame = requestAnimationFrame(tick);
    }

    function startTicker() {
        stopTicker();
        animationFrame = requestAnimationFrame(tick);
    }

    function play() {
        if (!dialog.open) return;

        if (activeScene === scenes.length - 1 &&
            pausedElapsed >= sceneDurations[activeScene]) {
            setScene(0);
        }

        playing = true;
        sceneStartedAt = performance.now() - pausedElapsed;
        updatePlaybackControl();
        startTicker();
    }

    function pause() {
        if (playing) {
            pausedElapsed = Math.min(
                sceneDurations[activeScene],
                Math.max(0, performance.now() - sceneStartedAt)
            );
        }
        playing = false;
        stopTicker();
        updatePlaybackControl();
        renderProgress(pausedElapsed);
    }

    function closeOverview() {
        pause();
        if (dialog.open) dialog.close();
    }

    function openOverview() {
        setScene(0);
        pausedElapsed = 0;
        dialog.showModal();
        if (window.lucide) window.lucide.createIcons();
        if (reducedMotion) pause();
        else play();
    }

    function navigateToScene(index) {
        const resumePlayback = playing;
        setScene(index);
        if (resumePlayback) startTicker();
    }

    openButton.addEventListener("click", openOverview);
    playButton.addEventListener("click", () => playing ? pause() : play());
    previousButton.addEventListener("click", () => navigateToScene(activeScene - 1));
    nextButton.addEventListener("click", () => {
        if (activeScene < scenes.length - 1) {
            navigateToScene(activeScene + 1);
        } else {
            pause();
        }
    });
    restartButton.addEventListener("click", () => {
        setScene(0);
        play();
    });
    closeButton.addEventListener("click", closeOverview);
    skipButton.addEventListener("click", closeOverview);
    segments.forEach((segment) => {
        segment.addEventListener("click", () => {
            navigateToScene(Number(segment.dataset.goTo));
        });
    });

    dialog.addEventListener("cancel", (event) => {
        event.preventDefault();
        closeOverview();
    });
    document.addEventListener("keydown", (event) => {
        if (event.key === "Escape" && dialog.open) {
            event.preventDefault();
            closeOverview();
        }
    });
    dialog.addEventListener("close", () => {
        pause();
        openButton.focus();
    });

    dialog.addEventListener("pointermove", (event) => {
        if (reducedMotion || window.matchMedia("(pointer: coarse)").matches) return;
        const rect = dialog.getBoundingClientRect();
        const x = (event.clientX - rect.left) / rect.width - 0.5;
        const y = (event.clientY - rect.top) / rect.height - 0.5;
        dialog.style.setProperty("--overview-parallax-x", `${x * -8}px`);
        dialog.style.setProperty("--overview-parallax-y", `${y * -6}px`);
    });
    dialog.addEventListener("pointerleave", () => {
        dialog.style.setProperty("--overview-parallax-x", "0px");
        dialog.style.setProperty("--overview-parallax-y", "0px");
    });

    dialog.querySelectorAll("[data-overview-image]").forEach((image) => {
        image.addEventListener("error", () => {
            image.hidden = true;
            const fallback = image.parentElement.querySelector(".battery-image-fallback");
            if (fallback) fallback.hidden = false;
            image.closest(".overview-scene").classList.add("overview-image-unavailable");
        });
    });

    scenes.forEach((scene, index) => {
        scene.inert = index !== activeScene;
    });

    updatePlaybackControl();
    renderProgress(0);
});
