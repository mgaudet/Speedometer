// Bootstrap: build a deterministic dataset, wire the model / renderer /
// controllers, install the harness control surface, and paint the first frame.

import { GridModel } from "../model/GridModel.js";
import { colToLabel, rcToA1 } from "../model/refs.js";
import { ViewportController } from "../controller/ViewportController.js";
import { SelectionController } from "../controller/SelectionController.js";
import { EditController } from "../controller/EditController.js";
import { CanvasRenderer } from "../render/CanvasRenderer.js";
import { installControlSurface } from "./controlSurface.js";
import { installDevRunner } from "./devRunner.js";

const ROWS = 10050;
const COLS = 30;
const DATA_ROW_START = 1; // row 0 is the header
const DATA_ROW_END = 10000; // rows of data (sized so sort/filter/recalc steps
const DATA_COL_START = 1; // col 0 is the row label
const DATA_COL_END = 12; // 12 numeric data columns (B..M)
const ROW_TOTAL_COL = 13; // col N: per-row total
const TOTALS_ROW = DATA_ROW_END + 1; // bottom totals row

// Deterministic, index-derived cell value generator (no Math.random).
function seedValue(row, col) {
    return (((row * 2654435761) ^ (col * 40503)) >>> 0) % 1000;
}

function buildModel() {
    const model = new GridModel(ROWS, COLS);
    model.dataRowStart = DATA_ROW_START;
    model.dataRowEnd = DATA_ROW_END;
    model.dataColStart = DATA_COL_START;
    model.dataColEnd = DATA_COL_END;

    // Header row.
    model.setCellDeferred(0, 0, "Item");
    for (let c = DATA_COL_START; c <= DATA_COL_END; c++)
        model.setCellDeferred(0, c, "Q" + c);
    model.setCellDeferred(0, ROW_TOTAL_COL, "Total");

    // Data rows: a text label, numeric columns, and a per-row SUM formula.
    for (let r = DATA_ROW_START; r <= DATA_ROW_END; r++) {
        model.setCellDeferred(r, 0, "Item " + r);
        for (let c = DATA_COL_START; c <= DATA_COL_END; c++)
            model.setCellDeferred(r, c, seedValue(r, c));
        const rr = r + 1; // spreadsheet row number
        model.setCellDeferred(r, ROW_TOTAL_COL, `=SUM(${colToLabel(DATA_COL_START)}${rr}:${colToLabel(DATA_COL_END)}${rr})`);
    }

    // Totals row: a column-wide SUM over each numeric column and the row totals.
    model.setCellDeferred(TOTALS_ROW, 0, "Total");
    const firstRow = DATA_ROW_START + 1;
    const lastRow = DATA_ROW_END + 1;
    for (let c = DATA_COL_START; c <= ROW_TOTAL_COL; c++) {
        const label = colToLabel(c);
        model.setCellDeferred(TOTALS_ROW, c, `=SUM(${label}${firstRow}:${label}${lastRow})`);
    }

    model.recomputeAll();
    return model;
}

function main() {
    const model = buildModel();
    const viewport = new ViewportController(model);
    const selection = new SelectionController();
    const edit = new EditController(model, selection);
    const canvas = document.getElementById("grid-canvas");
    const renderer = new CanvasRenderer(canvas, model, viewport, selection);

    renderer.resize();
    installControlSurface({ model, viewport, selection, edit, renderer });
    installDevRunner({ model, viewport, selection, edit, renderer });
    renderer.draw();

    // Keep the backing store sized to the container; repaint on resize.
    const observer = new ResizeObserver(() => {
        renderer.resize();
        renderer.draw();
    });
    observer.observe(document.getElementById("grid-container"));

    // Expose a couple of objects for debugging/verification.
    window.__sheet = { model, viewport, selection, renderer };
}

if (document.readyState === "loading")
    document.addEventListener("DOMContentLoaded", main);
else
    main();

export { rcToA1 };
