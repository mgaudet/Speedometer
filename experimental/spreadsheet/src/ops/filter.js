// Filter the data-region rows by a predicate on one column's value.
//
// Like sort, this works on the model's `rowOrder` display array: rows that fail
// the predicate are removed from the display order (hidden) while non-data rows
// (e.g. a header or totals row) are always kept. The current order is preserved,
// so a prior sort survives a filter.

export function filterColumn(model, col, predicate) {
    const { dataRowStart: start, dataRowEnd: end } = model;
    model.rowOrder = model.rowOrder.filter((r) => {
        if (r < start || r > end)
            return true;
        return predicate(model.getValue(r, col));
    });
}

// A few deterministic predicates the control surface exposes by name.
export const PREDICATES = {
    gt500: (v) => Number(v) > 500,
    even: (v) => Number(v) % 2 === 0,
    nonzero: (v) => Number(v) !== 0,
};
