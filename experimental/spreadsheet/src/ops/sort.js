// Sort the data-region rows by one column's computed values.
//
// Rows are reordered through the model's `rowOrder` display-index array rather
// than by moving cell data, so absolute formula references stay valid. The sort
// is stable (ties broken by original row index) and therefore deterministic.

import { CellError } from "../formula/errors.js";

export function sortByColumn(model, col, descending = false) {
    const { dataRowStart: start, dataRowEnd: end } = model;
    const order = model.rowOrder;

    // Collect the positions in rowOrder that hold data rows, plus those rows.
    const positions = [];
    const rows = [];
    for (let i = 0; i < order.length; i++) {
        const r = order[i];
        if (r >= start && r <= end) {
            positions.push(i);
            rows.push(r);
        }
    }

    rows.sort((a, b) => {
        const ka = sortKey(model.getValue(a, col));
        const kb = sortKey(model.getValue(b, col));
        if (ka < kb)
            return descending ? 1 : -1;
        if (ka > kb)
            return descending ? -1 : 1;
        return a - b; // stable tie-break by original row index
    });

    // Write the sorted rows back into the same display positions.
    for (let k = 0; k < positions.length; k++)
        order[positions[k]] = rows[k];
}

function sortKey(value) {
    if (typeof value === "number")
        return value;
    if (value instanceof CellError)
        return Infinity; // errors sort last
    const n = Number(value);
    return Number.isNaN(n) ? Infinity : n;
}
