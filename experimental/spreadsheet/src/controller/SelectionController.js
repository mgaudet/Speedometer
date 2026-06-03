// Tracks the active cell and the selected range, in display-row / column indices.

export class SelectionController {
    constructor() {
        this.activeRow = 0;
        this.activeCol = 0;
        // Selection range corners (display indices); equal to active when single cell.
        this.r1 = 0;
        this.c1 = 0;
        this.r2 = 0;
        this.c2 = 0;
    }

    setActive(displayRow, col) {
        this.activeRow = displayRow;
        this.activeCol = col;
        this.r1 = this.r2 = displayRow;
        this.c1 = this.c2 = col;
    }

    setRange(r1, c1, r2, c2) {
        this.activeRow = r1;
        this.activeCol = c1;
        this.r1 = r1;
        this.c1 = c1;
        this.r2 = r2;
        this.c2 = c2;
    }

    hasRange() {
        return this.r1 !== this.r2 || this.c1 !== this.c2;
    }
}
