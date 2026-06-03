// AST evaluator. Pure with respect to its `env` (the only source of cell values),
// so evaluation is fully deterministic.
//
// A computed value is one of: Number | String | null (empty) | CellError.
// Errors propagate: reading an errored precedent, or coercing a non-numeric
// string to a number, raises a CellError that bubbles up through the expression.

import { CellError, ERR } from "./errors.js";
import { FUNCTIONS } from "./functions.js";

// Evaluate an AST node to a scalar value. `env.getCellValue(row, col)` returns
// the stored computed value of a cell (Number | String | null | CellError).
export function evaluate(node, env) {
    switch (node.type) {
        case "num":
            return node.value;
        case "str":
            return node.value;
        case "ref":
            return env.getCellValue(node.row, node.col);
        case "range":
            // A range is only meaningful as a function argument.
            throw new CellError(ERR.VALUE);
        case "unary": {
            const v = toNumber(evaluate(node.operand, env));
            return node.op === "-" ? -v : v;
        }
        case "binary":
            return evalBinary(node, env);
        case "call":
            return evalCall(node, env);
        default:
            throw new CellError(ERR.VALUE);
    }
}

function evalBinary(node, env) {
    const a = toNumber(evaluate(node.left, env));
    const b = toNumber(evaluate(node.right, env));
    switch (node.op) {
        case "+":
            return a + b;
        case "-":
            return a - b;
        case "*":
            return a * b;
        case "/":
            if (b === 0)
                throw new CellError(ERR.DIV0);
            return a / b;
        case "^":
            return Math.pow(a, b);
        default:
            throw new CellError(ERR.VALUE);
    }
}

function evalCall(node, env) {
    const fn = FUNCTIONS[node.name];
    if (!fn)
        throw new CellError(ERR.NAME);
    return fn(node.args, makeHelpers(env));
}

function makeHelpers(env) {
    return {
        // Evaluate a single node to a scalar number.
        number(node) {
            return toNumber(evaluate(node, env));
        },
        // Flatten argument nodes (scalars and ranges) into a numeric array,
        // skipping blanks and text but propagating errors.
        collectNumbers(argNodes) {
            const out = [];
            for (const arg of argNodes) {
                if (arg.type === "range") {
                    for (let r = arg.r1; r <= arg.r2; r++) {
                        for (let c = arg.c1; c <= arg.c2; c++)
                            pushNumeric(out, env.getCellValue(r, c));
                    }
                } else {
                    pushNumeric(out, evaluate(arg, env));
                }
            }
            return out;
        },
    };
}

function pushNumeric(out, value) {
    if (value instanceof CellError)
        throw value;
    if (typeof value === "number")
        out.push(value);
    else if (typeof value === "string" && value.trim() !== "" && !Number.isNaN(Number(value)))
        out.push(Number(value));
    // blanks and non-numeric text are ignored, matching spreadsheet SUM semantics
}

// Coerce a scalar value to a number for arithmetic.
export function toNumber(value) {
    if (value instanceof CellError)
        throw value;
    if (typeof value === "number")
        return value;
    if (value === null || value === undefined || value === "")
        return 0;
    if (typeof value === "string") {
        const trimmed = value.trim();
        if (trimmed !== "" && !Number.isNaN(Number(trimmed)))
            return Number(trimmed);
    }
    throw new CellError(ERR.VALUE);
}
