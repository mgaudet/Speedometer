// Spreadsheet error values. Stored as the computed value of a cell and rendered
// as their code string (e.g. "#DIV/0!").

export const ERR = {
    VALUE: "#VALUE!",
    DIV0: "#DIV/0!",
    NAME: "#NAME?",
    CIRC: "#CIRC!",
    REF: "#REF!",
};

export class CellError extends Error {
    constructor(code) {
        super(code);
        this.name = "CellError";
        this.code = code;
    }
}

export function isError(value) {
    return value instanceof CellError;
}
