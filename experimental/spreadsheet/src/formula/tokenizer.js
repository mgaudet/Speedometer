// Tokenizer for the formula mini-language.
//
// Token shapes:
//   { type: "num",    value: Number }
//   { type: "str",    value: String }
//   { type: "name",   value: String }   // identifier with trailing digits => cell ref (e.g. A1)
//                                        // identifier without digits       => function name (e.g. SUM)
//   { type: "op",     value: "+" | "-" | "*" | "/" | "^" }
//   { type: "lparen" } { type: "rparen" } { type: "comma" } { type: "colon" }
//
// The language is intentionally small but covers the operations a spreadsheet
// recalculation stresses: arithmetic with precedence, parentheses, function
// calls over ranges, and cell/range references.

const OPERATORS = new Set(["+", "-", "*", "/", "^"]);

export function tokenize(input) {
    const tokens = [];
    let i = 0;
    const n = input.length;

    while (i < n) {
        const ch = input[i];

        if (ch === " " || ch === "\t") {
            i++;
            continue;
        }

        // String literal in double quotes; "" is an escaped quote.
        if (ch === '"') {
            let str = "";
            i++;
            while (i < n) {
                if (input[i] === '"') {
                    if (input[i + 1] === '"') {
                        str += '"';
                        i += 2;
                        continue;
                    }
                    i++;
                    break;
                }
                str += input[i++];
            }
            tokens.push({ type: "str", value: str });
            continue;
        }

        // Number: digits with optional decimal and exponent.
        if (isDigit(ch) || (ch === "." && isDigit(input[i + 1]))) {
            let j = i;
            while (j < n && isDigit(input[j]))
                j++;
            if (input[j] === ".") {
                j++;
                while (j < n && isDigit(input[j]))
                    j++;
            }
            if (input[j] === "e" || input[j] === "E") {
                j++;
                if (input[j] === "+" || input[j] === "-")
                    j++;
                while (j < n && isDigit(input[j]))
                    j++;
            }
            tokens.push({ type: "num", value: parseFloat(input.slice(i, j)) });
            i = j;
            continue;
        }

        // Identifier: letters followed by optional digits (cell ref or function name).
        if (isLetter(ch)) {
            let j = i + 1;
            while (j < n && isLetter(input[j]))
                j++;
            while (j < n && isDigit(input[j]))
                j++;
            tokens.push({ type: "name", value: input.slice(i, j) });
            i = j;
            continue;
        }

        if (OPERATORS.has(ch)) {
            tokens.push({ type: "op", value: ch });
            i++;
            continue;
        }

        switch (ch) {
            case "(":
                tokens.push({ type: "lparen" });
                i++;
                continue;
            case ")":
                tokens.push({ type: "rparen" });
                i++;
                continue;
            case ",":
                tokens.push({ type: "comma" });
                i++;
                continue;
            case ":":
                tokens.push({ type: "colon" });
                i++;
                continue;
            default:
                throw new SyntaxError(`Unexpected character '${ch}' at ${i}`);
        }
    }

    return tokens;
}

function isDigit(ch) {
    return ch >= "0" && ch <= "9";
}

function isLetter(ch) {
    return (ch >= "A" && ch <= "Z") || (ch >= "a" && ch <= "z");
}
