// Cell-reference helpers and the packed-key scheme shared across the engine.
//
// A cell is addressed by a 0-based (row, col) pair and packed into a single
// integer key so it can be used directly in Map/Set without string allocation
// on the hot recalculation paths.

export const MAX_COLS = 16384; // column stride for the packed key (matches the
// 2^14 column limit common to real spreadsheets)

export function packKey(row, col) {
    return row * MAX_COLS + col;
}

export function rowOf(key) {
    return Math.floor(key / MAX_COLS);
}

export function colOf(key) {
    return key % MAX_COLS;
}

// 0-based column index -> spreadsheet column label ("A", "Z", "AA", ...).
export function colToLabel(col) {
    let label = "";
    let n = col;
    do {
        label = String.fromCharCode(65 + (n % 26)) + label;
        n = Math.floor(n / 26) - 1;
    } while (n >= 0);
    return label;
}

// Column label -> 0-based column index. "A" -> 0, "AA" -> 26.
export function labelToCol(label) {
    let col = 0;
    for (let i = 0; i < label.length; i++) {
        col = col * 26 + (label.charCodeAt(i) - 64);
    }
    return col - 1;
}

const A1_RE = /^([A-Za-z]+)(\d+)$/;

// "A1" -> { row, col } (0-based). Returns null when not a valid A1 reference.
export function a1ToRC(a1) {
    const m = A1_RE.exec(a1);
    if (!m)
        return null;
    return { row: parseInt(m[2], 10) - 1, col: labelToCol(m[1].toUpperCase()) };
}

// (row, col) -> "A1" (0-based input).
export function rcToA1(row, col) {
    return colToLabel(col) + (row + 1);
}
