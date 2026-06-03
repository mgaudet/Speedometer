// The control surface the Speedometer harness drives.
//
// Two mechanisms, mirroring how a real spreadsheet is structured:
//   1. Real chrome DOM the harness can querySelector + click/setValue:
//      the formula bar, the name box, and the toolbar buttons.
//   2. window.* functions (invoked via page.call(...)) for actions with no
//      natural control — scrolling, bulk fill, full recalc, programmatic
//      selection. Every hook does its work AND repaints synchronously, so the
//      full cost lands inside the measured test step (no rAF/timeouts).

import { COL_W, ROW_H, HEAD_W, HEAD_H } from "../render/constants.js";
import { a1ToRC, rcToA1, packKey } from "../model/refs.js";
import { sortByColumn } from "../ops/sort.js";
import { filterColumn, PREDICATES } from "../ops/filter.js";

const CHAIN_COL = 20; // column "U": scratch column for the deep dependency chain
const CHAIN_LEN = 1500; // depth of the chain built by fillSumColumn

export function installControlSurface(ctx) {
    const { model, viewport, selection, edit, renderer } = ctx;
    const draw = () => renderer.draw();

    const nameBox = document.getElementById("name-box");
    const formulaBar = document.getElementById("formula-bar");
    const status = document.getElementById("status");
    const canvas = renderer.canvas;

    // --- Helpers ----------------------------------------------------------

    function syncBars() {
        const r = model.rowOrder[selection.activeRow];
        nameBox.value = rcToA1(r, selection.activeCol);
        formulaBar.value = model.getRaw(r, selection.activeCol);
    }

    function setStatus(text) {
        if (status)
            status.textContent = text;
    }

    function selectDisplayCell(displayRow, col) {
        const dr = Math.max(0, Math.min(displayRow, model.rowOrder.length - 1));
        const c = Math.max(0, Math.min(col, model.cols - 1));
        selection.setActive(dr, c);
        syncBars();
    }

    // Translate a canvas-relative pixel to a {displayRow, col}, or null over headers.
    function hitTest(offsetX, offsetY) {
        if (offsetX < HEAD_W || offsetY < HEAD_H)
            return null;
        const bodyX = HEAD_W + model.frozenCols * COL_W;
        const bodyY = HEAD_H + model.frozenRows * ROW_H;
        let col;
        if (offsetX < bodyX)
            col = Math.floor((offsetX - HEAD_W) / COL_W);
        else
            col = model.frozenCols + Math.floor((offsetX - bodyX + viewport.scrollX) / COL_W);
        let dr;
        if (offsetY < bodyY)
            dr = Math.floor((offsetY - HEAD_H) / ROW_H);
        else
            dr = model.frozenRows + Math.floor((offsetY - bodyY + viewport.scrollY) / ROW_H);
        return { dr, col };
    }

    // Find the display index of an actual row (selection works in display space).
    function displayIndexOfActualRow(actualRow) {
        const order = model.rowOrder;
        for (let i = 0; i < order.length; i++)
            if (order[i] === actualRow)
                return i;
        return 0;
    }

    // --- Chrome DOM events ------------------------------------------------

    // Formula bar: commit on Enter to the active cell.
    formulaBar.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.keyCode === 13) {
            edit.commitActive(formulaBar.value);
            syncBars();
            draw();
        }
    });

    // Name box: navigate to an A1 address on Enter.
    nameBox.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.keyCode === 13) {
            const rc = a1ToRC(nameBox.value.trim().toUpperCase());
            if (rc) {
                selectDisplayCell(displayIndexOfActualRow(rc.row), rc.col);
                scrollCellIntoView(selection.activeRow, selection.activeCol);
                draw();
            }
        }
    });

    document.getElementById("btn-sort-col").addEventListener("click", () => {
        sortByColumn(model, selection.activeCol || model.dataColStart);
        setStatus("sorted");
        draw();
    });

    document.getElementById("btn-filter-col").addEventListener("click", () => {
        filterColumn(model, selection.activeCol || model.dataColStart, PREDICATES.gt500);
        viewport._clamp();
        setStatus(`filtered to ${model.rowOrder.length} rows`);
        draw();
    });

    let frozen = false;
    document.getElementById("btn-freeze").addEventListener("click", () => {
        frozen = !frozen;
        model.setFrozen(frozen ? 2 : 0, frozen ? 1 : 0);
        viewport._clamp();
        setStatus(frozen ? "frozen 2x1" : "unfrozen");
        draw();
    });

    // --- Canvas interaction (mouse + wheel) -------------------------------

    let dragging = false;
    canvas.addEventListener("mousedown", (e) => {
        const hit = hitTest(e.offsetX, e.offsetY);
        if (!hit)
            return;
        dragging = true;
        selectDisplayCell(hit.dr, hit.col);
        draw();
    });
    canvas.addEventListener("mousemove", (e) => {
        if (!dragging)
            return;
        const hit = hitTest(e.offsetX, e.offsetY);
        if (!hit)
            return;
        selection.setRange(selection.activeRow, selection.activeCol, hit.dr, hit.col);
        draw();
    });
    window.addEventListener("mouseup", () => {
        dragging = false;
    });
    canvas.addEventListener("wheel", (e) => {
        viewport.scrollBy(e.deltaX, e.deltaY);
        draw();
        e.preventDefault();
    }, { passive: false });

    function scrollCellIntoView(displayRow, col) {
        const cellTop = (displayRow - model.frozenRows) * ROW_H;
        const cellLeft = (col - model.frozenCols) * COL_W;
        if (cellTop < viewport.scrollY)
            viewport.scrollTo(viewport.scrollX, cellTop);
        else if (cellTop + ROW_H > viewport.scrollY + viewport.viewportHeight)
            viewport.scrollTo(viewport.scrollX, cellTop + ROW_H - viewport.viewportHeight);
        if (cellLeft < viewport.scrollX)
            viewport.scrollTo(cellLeft, viewport.scrollY);
        else if (cellLeft + COL_W > viewport.scrollX + viewport.viewportWidth)
            viewport.scrollTo(cellLeft + COL_W - viewport.viewportWidth, viewport.scrollY);
    }

    // --- window.* hooks the harness invokes via page.call(...) ------------

    window.renderInitialViewport = () => {
        // Paint several bands as a sheet "settles in" on load, then return to the
        // top — a few full-viewport repaints rather than a single cheap frame.
        for (let i = 0; i < 16; i++) {
            viewport.scrollTo(0, i * 120);
            draw();
        }
        viewport.scrollTo(0, 0);
        draw();
    };

    window.scrollGridDownStep = () => {
        viewport.scrollBy(0, 200);
        draw();
    };

    window.scrollGridBy = (dx, dy) => {
        viewport.scrollBy(dx, dy);
        draw();
    };

    window.selectRange = (a1Range) => {
        const [a, b] = a1Range.split(":");
        const start = a1ToRC(a);
        const end = a1ToRC(b || a);
        if (!start || !end)
            return;
        selection.setRange(
            displayIndexOfActualRow(start.row),
            start.col,
            displayIndexOfActualRow(end.row),
            end.col,
        );
        draw();
    };

    window.selectLargeRange = () => {
        // Simulate a click-drag selection: grow the range one increment per frame
        // and repaint each, exercising the selection-overlay paint repeatedly
        // (instead of a single cheap overlay draw).
        const startR = displayIndexOfActualRow(model.dataRowStart);
        const startC = 0;
        const endR = Math.min(model.dataRowEnd, model.dataRowStart + 800);
        const endC = Math.min(model.cols - 1, 25);
        const steps = 50;
        for (let i = 1; i <= steps; i++) {
            const r2 = startR + Math.round(((endR - startR) * i) / steps);
            const c2 = startC + Math.round(((endC - startC) * i) / steps);
            selection.setRange(startR, startC, r2, c2);
            draw();
        }
    };

    // Build a deep dependency chain in a scratch column, then edit its base to
    // force a long topological recalculation down the chain.
    window.fillSumColumn = () => {
        const start = model.dataRowStart;
        model.setCellDeferred(start, CHAIN_COL, 1);
        for (let k = 1; k <= CHAIN_LEN; k++) {
            const i = start + k;
            model.setCellDeferred(i, CHAIN_COL, "=" + rcToA1(i - 1, CHAIN_COL) + "+1");
        }
        model.setCell(start, CHAIN_COL, 1); // triggers recalc of the whole chain
        draw();
    };

    window.commitEdit = (addr, value) => {
        const rc = a1ToRC(String(addr).toUpperCase());
        if (!rc)
            return;
        edit.commitAt(rc.row, rc.col, value);
        draw();
    };

    window.recalcAll = () => {
        model.recomputeAll();
        draw();
    };

    window.sortByColumn = (colIndex) => {
        sortByColumn(model, colIndex == null ? model.dataColStart : colIndex);
        draw();
    };

    window.filterColumn = (colIndex, predicateName) => {
        const pred = PREDICATES[predicateName] || PREDICATES.gt500;
        filterColumn(model, colIndex == null ? model.dataColStart : colIndex, pred);
        viewport._clamp();
        draw();
    };

    window.toggleFreeze = (rows, cols) => {
        model.setFrozen(rows | 0, cols | 0);
        viewport._clamp();
        draw();
    };

    // Diagnostics for verification (not a measured path).
    window.getRenderStats = () => ({
        cellsPainted: renderer.lastCellsPainted,
        displayRows: model.rowOrder.length,
        scrollX: viewport.scrollX,
        scrollY: viewport.scrollY,
        formulaCells: model.formulaKeys.size,
    });

    // Initial bar state.
    selectDisplayCell(0, 0);
}

// Re-exported so main.js can reference the chain column key if needed in tests.
export { packKey };
