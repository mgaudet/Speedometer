// Recursive-descent parser producing an AST from the token stream.
//
// AST node types:
//   { type: "num",   value }
//   { type: "str",   value }
//   { type: "ref",   row, col }
//   { type: "range", r1, c1, r2, c2 }   // normalized so r1<=r2, c1<=c2
//   { type: "unary", op, operand }
//   { type: "binary", op, left, right }
//   { type: "call",  name, args: [...] }
//
// Precedence (low -> high): +/-  <  *,/  <  ^ (right-assoc)  <  unary  <  primary.

import { tokenize } from "./tokenizer.js";
import { a1ToRC } from "../model/refs.js";

export function parseFormula(text) {
    const tokens = tokenize(text);
    const parser = new Parser(tokens);
    const ast = parser.parseExpression();
    parser.expectEnd();
    return ast;
}

class Parser {
    constructor(tokens) {
        this.tokens = tokens;
        this.pos = 0;
    }

    peek() {
        return this.tokens[this.pos];
    }

    next() {
        return this.tokens[this.pos++];
    }

    expectEnd() {
        if (this.pos !== this.tokens.length)
            throw new SyntaxError("Trailing tokens in formula");
    }

    parseExpression() {
        return this.parseAddSub();
    }

    parseAddSub() {
        let left = this.parseMulDiv();
        let t = this.peek();
        while (t && t.type === "op" && (t.value === "+" || t.value === "-")) {
            this.next();
            const right = this.parseMulDiv();
            left = { type: "binary", op: t.value, left, right };
            t = this.peek();
        }
        return left;
    }

    parseMulDiv() {
        let left = this.parsePow();
        let t = this.peek();
        while (t && t.type === "op" && (t.value === "*" || t.value === "/")) {
            this.next();
            const right = this.parsePow();
            left = { type: "binary", op: t.value, left, right };
            t = this.peek();
        }
        return left;
    }

    parsePow() {
        const left = this.parseUnary();
        const t = this.peek();
        if (t && t.type === "op" && t.value === "^") {
            this.next();
            // Right associative.
            const right = this.parsePow();
            return { type: "binary", op: "^", left, right };
        }
        return left;
    }

    parseUnary() {
        const t = this.peek();
        if (t && t.type === "op" && (t.value === "-" || t.value === "+")) {
            this.next();
            return { type: "unary", op: t.value, operand: this.parseUnary() };
        }
        return this.parsePrimary();
    }

    parsePrimary() {
        const t = this.next();
        if (!t)
            throw new SyntaxError("Unexpected end of formula");

        switch (t.type) {
            case "num":
                return { type: "num", value: t.value };
            case "str":
                return { type: "str", value: t.value };
            case "lparen": {
                const inner = this.parseExpression();
                this.expect("rparen");
                return inner;
            }
            case "name":
                return this.parseName(t.value);
            default:
                throw new SyntaxError(`Unexpected token '${t.type}'`);
        }
    }

    parseName(name) {
        // Function call: NAME "(" args ")".
        if (this.peek() && this.peek().type === "lparen") {
            this.next();
            const args = [];
            if (!(this.peek() && this.peek().type === "rparen")) {
                args.push(this.parseExpression());
                while (this.peek() && this.peek().type === "comma") {
                    this.next();
                    args.push(this.parseExpression());
                }
            }
            this.expect("rparen");
            return { type: "call", name: name.toUpperCase(), args };
        }

        // Otherwise it must be a cell reference, optionally the start of a range.
        const start = a1ToRC(name);
        if (!start)
            throw new SyntaxError(`Unknown name '${name}'`);

        if (this.peek() && this.peek().type === "colon") {
            this.next();
            const endTok = this.next();
            if (!endTok || endTok.type !== "name")
                throw new SyntaxError("Expected cell reference after ':'");
            const end = a1ToRC(endTok.value);
            if (!end)
                throw new SyntaxError(`Invalid range end '${endTok.value}'`);
            return {
                type: "range",
                r1: Math.min(start.row, end.row),
                c1: Math.min(start.col, end.col),
                r2: Math.max(start.row, end.row),
                c2: Math.max(start.col, end.col),
            };
        }

        return { type: "ref", row: start.row, col: start.col };
    }

    expect(type) {
        const t = this.next();
        if (!t || t.type !== type)
            throw new SyntaxError(`Expected '${type}'`);
        return t;
    }
}
