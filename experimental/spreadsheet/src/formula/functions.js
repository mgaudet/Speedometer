// Built-in spreadsheet functions. Each receives the un-evaluated argument nodes
// plus a `helpers` object ({ number, collectNumbers }) so range-aware reducers
// can expand ranges lazily. All functions are pure and deterministic — no Date,
// no random.

import { CellError, ERR } from "./errors.js";

export const FUNCTIONS = {
    SUM(args, h) {
        const nums = h.collectNumbers(args);
        let total = 0;
        for (const n of nums)
            total += n;
        return total;
    },

    AVERAGE(args, h) {
        const nums = h.collectNumbers(args);
        if (nums.length === 0)
            throw new CellError(ERR.DIV0);
        let total = 0;
        for (const n of nums)
            total += n;
        return total / nums.length;
    },

    MIN(args, h) {
        const nums = h.collectNumbers(args);
        if (nums.length === 0)
            return 0;
        let m = Infinity;
        for (const n of nums)
            if (n < m)
                m = n;
        return m;
    },

    MAX(args, h) {
        const nums = h.collectNumbers(args);
        if (nums.length === 0)
            return 0;
        let m = -Infinity;
        for (const n of nums)
            if (n > m)
                m = n;
        return m;
    },

    COUNT(args, h) {
        return h.collectNumbers(args).length;
    },

    ABS(args, h) {
        return Math.abs(h.number(args[0]));
    },

    ROUND(args, h) {
        const value = h.number(args[0]);
        const digits = args.length > 1 ? h.number(args[1]) : 0;
        const factor = Math.pow(10, digits);
        return Math.round(value * factor) / factor;
    },
};

// AVG is an accepted alias for AVERAGE.
FUNCTIONS.AVG = FUNCTIONS.AVERAGE;
