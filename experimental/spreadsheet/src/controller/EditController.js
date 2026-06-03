// Commits edits from the formula bar into the model, translating the active
// display row to its actual row and triggering incremental recalculation.

export class EditController {
    constructor(model, selection) {
        this.model = model;
        this.selection = selection;
    }

    // Commit `rawInput` to the currently active cell. Returns the set of affected
    // cell keys (from the model's incremental recalc).
    commitActive(rawInput) {
        const displayRow = this.selection.activeRow;
        const col = this.selection.activeCol;
        const actualRow = this.model.rowOrder[displayRow];
        return this.model.setCell(actualRow, col, rawInput);
    }

    // Commit to an explicit actual (row, col), bypassing the selection.
    commitAt(actualRow, col, rawInput) {
        return this.model.setCell(actualRow, col, rawInput);
    }
}
