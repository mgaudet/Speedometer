// The spreadsheet data model: a sparse cell store plus the recalculation engine.
//
// A cell is { raw, ast, value }:
//   raw   - the original input string ("=SUM(A1:A9)" or "42" or "Region")
//   ast   - parsed formula AST, or null for literals
//   value - computed value: Number | String | null | CellError
//
// Cells are keyed by the packed (row, col) integer from refs.js. The model owns
// the DepGraph and drives incremental and full recalculation.

import { packKey, rowOf, colOf } from "./refs.js";
import { parseFormula } from "../formula/parser.js";
import { evaluate } from "../formula/evaluator.js";
import { CellError, ERR, isError } from "../formula/errors.js";
import { DepGraph, collectPrecedentKeys } from "../formula/depgraph.js";

export class GridModel {
    constructor(rows, cols) {
        this.rows = rows;
        this.cols = cols;
        this.cells = new Map(); // key -> cell
        this.formulaKeys = new Set(); // keys whose cell has an ast
        this.graph = new DepGraph();

        // Frozen pane counts (rows/cols pinned at the top/left while scrolling).
        this.frozenRows = 0;
        this.frozenCols = 0;

        // Display order of rows. Sort permutes this slice; filter removes
        // entries. rowOrder[displayIndex] -> actual row index.
        this.rowOrder = Array.from({ length: rows }, (_, i) => i);

        // The literal data region that sort/filter operate over (set at seed time).
        this.dataRowStart = 0;
        this.dataRowEnd = rows - 1;
        this.dataColStart = 0;
        this.dataColEnd = cols - 1;

        // Evaluator environment: the only way formulas read cell values.
        this.env = { getCellValue: (r, c) => this.getValue(r, c) };
    }

    getValue(row, col) {
        const cell = this.cells.get(packKey(row, col));
        return cell ? cell.value : null;
    }

    getRaw(row, col) {
        const cell = this.cells.get(packKey(row, col));
        if (!cell)
            return "";
        return cell.raw;
    }

    // Human-readable text for the renderer.
    getDisplay(row, col) {
        const cell = this.cells.get(packKey(row, col));
        if (!cell)
            return "";
        return formatValue(cell.value);
    }

    // Parse a raw input into { ast, value } without touching the graph or store.
    _parseInput(input) {
        if (typeof input === "number")
            return { ast: null, value: input };

        const text = String(input);
        if (text === "")
            return { ast: null, value: null };

        if (text[0] === "=") {
            try {
                const ast = parseFormula(text.slice(1));
                return { ast, value: null }; // value filled in by recompute
            } catch {
                return { ast: null, value: new CellError("#ERROR!") };
            }
        }

        // Numeric literal vs text.
        const trimmed = text.trim();
        if (trimmed !== "" && !Number.isNaN(Number(trimmed)))
            return { ast: null, value: Number(trimmed) };
        return { ast: null, value: text };
    }

    // Write a cell and update graph edges, WITHOUT recalculating. Used for bulk
    // seeding; callers must run recomputeAll() afterwards.
    setCellDeferred(row, col, input) {
        const key = packKey(row, col);
        const parsed = this._parseInput(input);
        const cell = { raw: typeof input === "number" ? String(input) : String(input), ast: parsed.ast, value: parsed.value };
        this.cells.set(key, cell);

        if (cell.ast) {
            this.formulaKeys.add(key);
            this.graph.setEdges(key, collectPrecedentKeys(cell.ast));
        } else {
            this.formulaKeys.delete(key);
            this.graph.clear(key);
        }
        return key;
    }

    // Write a single cell and incrementally recalculate everything downstream.
    setCell(row, col, input) {
        const key = this.setCellDeferred(row, col, input);
        const affected = this.graph.collectDownstream(new Set([key]));
        this._recompute(affected);
        return affected;
    }

    // Recompute the given set of keys in dependency order; cyclic cells get #CIRC.
    _recompute(keySet) {
        const { ordered, cyclic } = this.graph.topoOrder(keySet);
        for (const key of ordered)
            this._recomputeKey(key);
        for (const key of cyclic) {
            const cell = this.cells.get(key);
            if (cell && cell.ast)
                cell.value = new CellError(ERR.CIRC);
        }
    }

    _recomputeKey(key) {
        const cell = this.cells.get(key);
        if (!cell || !cell.ast)
            return; // literal: value already current
        try {
            cell.value = evaluate(cell.ast, this.env);
        } catch (e) {
            cell.value = isError(e) ? e : new CellError(ERR.VALUE);
        }
    }

    // Full recalculation of every formula cell. Worst-case stress path.
    recomputeAll() {
        this._recompute(new Set(this.formulaKeys));
    }

    setFrozen(rows, cols) {
        this.frozenRows = rows;
        this.frozenCols = cols;
    }
}

function formatValue(value) {
    if (value === null || value === undefined)
        return "";
    if (value instanceof CellError)
        return value.code;
    if (typeof value === "number") {
        if (!Number.isFinite(value))
            return String(value);
        if (Number.isInteger(value))
            return String(value);
        // Limit decimals without locale formatting (deterministic, cheap).
        return String(Math.round(value * 100) / 100);
    }
    return String(value);
}

export { rowOf, colOf };
