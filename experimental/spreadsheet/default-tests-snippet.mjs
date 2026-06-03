// Suite registration snippet for Speedometer's experimental/tests.mjs.
//
// Add this object to the exported ExperimentalSuites array. `BenchmarkTestStep`
// is already imported at the top of experimental/tests.mjs from
// "../resources/benchmark-runner.mjs".

{
    name: "Spreadsheet",
    url: "experimental/spreadsheet/dist/index.html",
    tags: ["spreadsheet", "experimental"],
    async prepare(page) {
        await page.waitForElement("#grid-canvas");
        await page.waitForElement("#formula-bar");
    },
    tests: [
        // (1) Canvas grid paint of a large viewport.
        new BenchmarkTestStep("InitialGridPaint", (page) => {
            page.call("renderInitialViewport");
            page.layout();
        }),
        // (2) Scroll / virtualized redraw (fixed deltas -> deterministic).
        new BenchmarkTestStep("ScrollGrid", (page) => {
            for (let i = 0; i < 40; i++)
                page.call("scrollGridDownStep");
            page.layout();
        }),
        // (3) Cell edit via the formula bar + deep dependency-graph recalc.
        new BenchmarkTestStep("EditAndRecalc", (page) => {
            const nameBox = page.querySelector("#name-box");
            const formula = page.querySelector("#formula-bar");
            nameBox.setValue("A1");
            nameBox.enter();
            formula.focus();
            formula.setValue("=42");
            formula.enter();
            page.call("fillSumColumn");
            page.call("recalcAll");
            page.layout();
        }),
        // (4) Multi-cell selection range overlay.
        new BenchmarkTestStep("SelectRange", (page) => {
            page.call("selectLargeRange");
            page.layout();
        }),
        // (5) Frozen rows/cols, then scroll (repaint with frozen panes).
        new BenchmarkTestStep("FreezePanesAndScroll", (page) => {
            page.querySelector("#btn-freeze").click();
            for (let i = 0; i < 20; i++)
                page.call("scrollGridDownStep");
            page.layout();
        }),
        // (6) Sort then filter a column.
        new BenchmarkTestStep("SortColumn", (page) => {
            page.querySelector("#btn-sort-col").click();
            page.layout();
        }),
        new BenchmarkTestStep("FilterColumn", (page) => {
            page.querySelector("#btn-filter-col").click();
            page.layout();
        }),
    ],
}
