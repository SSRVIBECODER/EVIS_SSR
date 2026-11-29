
// EVIS — Frontend Interaction Engine

document.addEventListener("DOMContentLoaded", () => {

    // 1. Initialize Lucide icons
    if (window.lucide) {
        lucide.createIcons();
        console.log("EVIS: Icons initialized successfully");
    }

    // 2. Cinematic opening sequence
    const intro = document.getElementById("introScreen");
    const logo = document.querySelector(".intro-logo");
    const tagline = intro?.querySelector("p");

    const reducedMotion = window.matchMedia(
        "(prefers-reduced-motion: reduce)"
    ).matches;

    if (intro && logo && tagline && !reducedMotion) {

        intro.hidden = false;

        logo.animate([
            {
                opacity: 0,
                transform: "scale(0.85)",
                filter: "blur(12px)",
                letterSpacing: "25px"
            },
            {
                opacity: 1,
                transform: "scale(1)",
                filter: "blur(0px)",
                letterSpacing: "14px"
            }
        ], {
            duration: 750,
            easing: "cubic-bezier(0.22, 1, 0.36, 1)",
            fill: "both"
        });

        tagline.animate([
            {
                opacity: 0,
                transform: "translateY(15px)"
            },
            {
                opacity: 1,
                transform: "translateY(0)"
            }
        ], {
            duration: 500,
            delay: 250,
            easing: "ease-out",
            fill: "both"
        });

        setTimeout(() => {

            const reveal = intro.animate([
                {
                    opacity: 1,
                    transform: "scale(1)"
                },
                {
                    opacity: 0,
                    transform: "scale(1.06)"
                }
            ], {
                duration: 500,
                easing: "ease-in-out",
                fill: "forwards"
            });

            reveal.onfinish = () => {
                intro.hidden = true;
                reveal.cancel();
                animateHomepage();
            };

        }, 1000);

    } else {
        if (intro) intro.hidden = true;
    }

    // 3. Cinematic homepage entrance
    function animateHomepage() {

        const elements = [
            ".navbar",
            ".hero-copy",
            ".vehicle-status",
            ".feature-grid",
            ".stakeholder-section"
        ];

        elements.forEach((selector, index) => {

            const element = document.querySelector(selector);

            if (!element) return;

            element.animate([
                {
                    opacity: 0,
                    transform: "translateY(20px)"
                },
                {
                    opacity: 1,
                    transform: "translateY(0)"
                }
            ], {
                duration: 650,
                delay: index * 100,
                easing: "cubic-bezier(0.22, 1, 0.36, 1)",
                fill: "both"
            });

        });

    }

    console.log("EVIS: Frontend engine ready");

    // Smooth illustrative vehicle-status values
    const vehicleStatus = document.querySelector(".vehicle-status");
    const reducedNumbers = window.matchMedia(
        "(prefers-reduced-motion: reduce)"
    ).matches;

    if (vehicleStatus) {
        const values = vehicleStatus.querySelectorAll("[data-value]");

        values.forEach((element) => {
            const target = Number(element.dataset.value);
            const suffix = element.dataset.suffix || "";

            if (reducedNumbers) {
                element.textContent = `${target}${suffix}`;
                return;
            }

            const duration = 750;
            const start = performance.now();
            element.textContent = `0${suffix}`;

            function updateValue(now) {
                const progress = Math.min((now - start) / duration, 1);
                const eased = 1 - Math.pow(1 - progress, 3);
                const current = Math.round(target * eased);
                element.textContent = `${current}${suffix}`;

                if (progress < 1) {
                    requestAnimationFrame(updateValue);
                }
            }

            requestAnimationFrame(updateValue);
        });
    }

});

// EVIS — Cinematic Parallax Engine

document.addEventListener("DOMContentLoaded", () => {

    const hero = document.querySelector(".hero");
    const background = document.querySelector(".hero-background");

    const reducedMotion = window.matchMedia(
        "(prefers-reduced-motion: reduce)"
    ).matches;

    const precisePointer = window.matchMedia(
        "(pointer: fine)"
    ).matches;

    if (!hero || !background || reducedMotion || !precisePointer) {
        return;
    }

    let targetX = 0;
    let targetY = 0;

    let currentX = 0;
    let currentY = 0;

    let animationFrame = null;

    background.style.transform = "scale(1.06)";
    background.style.willChange = "transform";

    function animate() {

        currentX += (targetX - currentX) * 0.065;
        currentY += (targetY - currentY) * 0.065;

        background.style.transform = `
            translate3d(${currentX}px, ${currentY}px, 0)
            scale(1.06)
        `;

        if (
            Math.abs(targetX - currentX) > 0.01 ||
            Math.abs(targetY - currentY) > 0.01
        ) {
            animationFrame = requestAnimationFrame(animate);
        } else {
            animationFrame = null;
        }

    }

    function startAnimation() {

        if (animationFrame === null) {
            animationFrame = requestAnimationFrame(animate);
        }

    }

    hero.addEventListener("pointermove", event => {

        const rect = hero.getBoundingClientRect();

        const x = (event.clientX - rect.left) / rect.width;
        const y = (event.clientY - rect.top) / rect.height;

        targetX = (x - 0.5) * -18;
        targetY = (y - 0.5) * -12;

        startAnimation();

    });

    hero.addEventListener("pointerleave", () => {

        targetX = 0;
        targetY = 0;

        startAnimation();

    });

    console.log("EVIS: Cinematic parallax enabled");

});

// EVIS — Cinematic Page Transition Engine

document.addEventListener("DOMContentLoaded", () => {

    const transition = document.getElementById("pageTransition");
    const toast = document.getElementById("toast");

    if (!transition) return;

    let transitioning = false;
    let toastTimer;

    const reducedMotion = window.matchMedia(
        "(prefers-reduced-motion: reduce)"
    ).matches;

    transition.innerHTML = `
        <div style="text-align:center">
            <div style="
                font-size:64px;
                font-weight:800;
                font-style:italic;
                color:white;
                letter-spacing:8px;
            ">
                EVIS<span style="color:#9ff5c9">.</span>
            </div>

            <div style="
                color:#9ff5c9;
                font-size:11px;
                letter-spacing:4px;
                margin-top:12px;
            ">
                INTELLIGENCE IN MOTION
            </div>
        </div>
    `;

    Object.assign(transition.style, {
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: "#10191e"
    });

    function showToast(message) {

        if (!toast) return;

        clearTimeout(toastTimer);

        toast.textContent = message;
        toast.hidden = false;

        toastTimer = setTimeout(() => {
            toast.hidden = true;
        }, 3000);

    }

    async function navigate(module) {

        if (transitioning) return;

        transitioning = true;

        try {

            if (!reducedMotion) {

                transition.hidden = false;

                await transition.animate([
                    {
                        opacity: 0,
                        transform: "scale(1.04)"
                    },
                    {
                        opacity: 1,
                        transform: "scale(1)"
                    }
                ], {
                    duration: 350,
                    easing: "ease-in-out",
                    fill: "both"
                }).finished;

                await new Promise(resolve =>
                    setTimeout(resolve, 300)
                );

                await transition.animate([
                    { opacity: 1 },
                    { opacity: 0 }
                ], {
                    duration: 400,
                    easing: "ease-in-out",
                    fill: "forwards"
                }).finished;

            }

            showToast(
                `${module.charAt(0).toUpperCase() + module.slice(1)} module — coming soon`
            );

        } finally {

            transition.hidden = true;

            transition.getAnimations().forEach(animation => {
                animation.cancel();
            });

            transitioning = false;

        }

    }

    document.querySelectorAll("[data-module]").forEach(button => {

        button.addEventListener("click", event => {

            event.preventDefault();

            navigate(button.dataset.module);

        });

    });

    console.log("EVIS: Transition engine ready");

});
