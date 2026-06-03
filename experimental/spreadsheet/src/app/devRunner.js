// Dev-only workload runner. Replays the exact Speedometer test-step sequence so
// the workload can be profiled in a normal browser, WITHOUT the harness.
//
// Gated behind the `?dev` query param so it is inert in the shipped workload:
// nothing is injected and no global is exposed unless ?dev is present.

export function installDevRunner(ctx) {
    if (!new URLSearchParams(location.search).has("dev"))
        return;

    const { model, viewport, selection, renderer } = ctx;
    const draw = () => renderer.draw();
    const forceLayout = () => document.body.offsetHeight; // flush chrome layout

    // Restore the app to a known state so every iteration measures the same work
    // (the harness reloads the iframe between iterations; this mirrors that).
    function reset() {
        model.rowOrder = Array.from({ length: model.rows }, (_, i) => i);
        model.setFrozen(0, 0);
        viewport.scrollTo(0, 0);
        selection.setActive(0, 0);
    }

    function fireEnter(el) {
        el.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", keyCode: 13, bubbles: true }));
    }

    // Each entry mirrors one BenchmarkTestStep in default-tests-snippet.mjs.
    const steps = [
        ["InitialGridPaint", () => {
            window.renderInitialViewport();
            forceLayout();
        }],
        ["ScrollGrid", () => {
            for (let i = 0; i < 40; i++)
                window.scrollGridDownStep();
            forceLayout();
        }],
        ["EditAndRecalc", () => {
            const nameBox = document.getElementById("name-box");
            const formula = document.getElementById("formula-bar");
            nameBox.value = "A1";
            fireEnter(nameBox);
            formula.focus();
            formula.value = "=42";
            fireEnter(formula);
            window.fillSumColumn();
            window.recalcAll();
            forceLayout();
        }],
        ["SelectRange", () => {
            window.selectLargeRange();
            forceLayout();
        }],
        ["FreezePanesAndScroll", () => {
            window.toggleFreeze(2, 1);
            for (let i = 0; i < 20; i++)
                window.scrollGridDownStep();
            forceLayout();
        }],
        ["SortColumn", () => {
            window.sortByColumn(1);
            forceLayout();
        }],
        ["FilterColumn", () => {
            window.filterColumn(1, "gt500");
            forceLayout();
        }],
    ];

    // Run the whole sequence `iterations` times, synchronously, so a DevTools
    // performance recording captures one contiguous, clean profile.
    function runWorkload(iterations = 10) {
        const totals = new Map(steps.map(([name]) => [name, 0]));
        const t0 = performance.now();
        for (let it = 0; it < iterations; it++) {
            reset();
            for (const [name, fn] of steps) {
                const s = performance.now();
                fn();
                totals.set(name, totals.get(name) + (performance.now() - s));
            }
        }
        const total = performance.now() - t0;

        const table = {};
        for (const [name, ms] of totals)
            table[name] = { "avg ms/iter": +(ms / iterations).toFixed(3), "total ms": +ms.toFixed(2) };
        // eslint-disable-next-line no-console
        console.table(table);
        // eslint-disable-next-line no-console
        console.log(`Workload: ${iterations} iterations in ${total.toFixed(1)} ms (${(total / iterations).toFixed(2)} ms/iter)`);

        const status = document.getElementById("status");
        if (status)
            status.textContent = `ran ${iterations}x in ${total.toFixed(0)} ms`;
        draw();
        return { iterations, totalMs: total, perStep: table };
    }

    // Animated single pass: yields a frame between scroll steps so the run is
    // actually visible. NOT for profiling (the rAF gaps make the profile idle);
    // use the synchronous runWorkload for that.
    const nextFrame = () => new Promise((r) => requestAnimationFrame(r));
    async function watchWorkload() {
        reset();
        draw();
        await nextFrame();

        window.renderInitialViewport();
        await nextFrame();

        for (let i = 0; i < 40; i++) {
            window.scrollGridDownStep();
            await nextFrame();
        }

        const nameBox = document.getElementById("name-box");
        const formula = document.getElementById("formula-bar");
        nameBox.value = "A1";
        fireEnter(nameBox);
        formula.value = "=42";
        fireEnter(formula);
        await nextFrame();
        window.fillSumColumn();
        window.recalcAll();
        await nextFrame();

        window.selectLargeRange();
        await nextFrame();

        window.toggleFreeze(2, 1);
        await nextFrame();
        for (let i = 0; i < 20; i++) {
            window.scrollGridDownStep();
            await nextFrame();
        }

        window.sortByColumn(1);
        await nextFrame();
        window.filterColumn(1, "gt500");
        await nextFrame();
    }

    // Console entry points: start a recording, then call runWorkload(20).
    window.runWorkload = runWorkload;
    window.watchWorkload = watchWorkload;

    // Inject the toolbar controls.
    const toolbar = document.getElementById("toolbar");
    const status = document.getElementById("status");

    const iters = document.createElement("input");
    iters.type = "number";
    iters.min = "1";
    iters.value = "10";
    iters.title = "iterations";
    iters.style.width = "56px";

    const runBtn = document.createElement("button");
    runBtn.type = "button";
    runBtn.textContent = "▶ Run workload";
    runBtn.addEventListener("click", () => {
        runBtn.disabled = true;
        // Defer one frame so the disabled state paints before the sync run.
        requestAnimationFrame(() => {
            runWorkload(Math.max(1, parseInt(iters.value, 10) || 1));
            runBtn.disabled = false;
        });
    });

    const watchBtn = document.createElement("button");
    watchBtn.type = "button";
    watchBtn.textContent = "▶ Watch";
    watchBtn.title = "Run one animated pass (visible, not for profiling)";
    watchBtn.addEventListener("click", async () => {
        watchBtn.disabled = true;
        runBtn.disabled = true;
        await watchWorkload();
        watchBtn.disabled = false;
        runBtn.disabled = false;
    });

    toolbar.insertBefore(runBtn, status);
    toolbar.insertBefore(iters, status);
    toolbar.insertBefore(watchBtn, status);
    // eslint-disable-next-line no-console
    console.log("[dev] Run-workload enabled. Click the button or call window.runWorkload(n).");
}
