// Dependency graph for incremental recalculation.
//
// Maintains, for every formula cell, the set of cells it reads (precedents) and
// the reverse edges (dependents). On a cell edit we walk the transitive closure
// of dependents, topologically sort that affected subgraph, and recompute it in
// order — the core CPU-bound stress this workload exists to exercise.

import { packKey } from "../model/refs.js";

export class DepGraph {
    constructor() {
        this.precedents = new Map(); // key -> Set<precedentKey>
        this.dependents = new Map(); // key -> Set<dependentKey>
    }

    // Replace the outgoing edges of `key` with `newPrecedents` (a Set of keys),
    // keeping the reverse `dependents` index consistent.
    setEdges(key, newPrecedents) {
        const old = this.precedents.get(key);
        if (old) {
            for (const p of old) {
                const deps = this.dependents.get(p);
                if (deps) {
                    deps.delete(key);
                    if (deps.size === 0)
                        this.dependents.delete(p);
                }
            }
        }

        if (newPrecedents.size === 0) {
            this.precedents.delete(key);
            return;
        }

        this.precedents.set(key, newPrecedents);
        for (const p of newPrecedents) {
            let deps = this.dependents.get(p);
            if (!deps) {
                deps = new Set();
                this.dependents.set(p, deps);
            }
            deps.add(key);
        }
    }

    // Drop all outgoing edges for `key` (used when a formula becomes a literal).
    clear(key) {
        this.setEdges(key, new Set());
    }

    // Every cell reachable downstream from any seed (inclusive of the seeds).
    collectDownstream(seedKeys) {
        const visited = new Set();
        const stack = [...seedKeys];
        while (stack.length) {
            const key = stack.pop();
            if (visited.has(key))
                continue;
            visited.add(key);
            const deps = this.dependents.get(key);
            if (deps) {
                for (const d of deps)
                    stack.push(d);
            }
        }
        return visited;
    }

    // Kahn topological sort of the keys in `set`, considering only edges whose
    // endpoints are both inside `set`. Returns the evaluation order and any keys
    // left in a cycle.
    topoOrder(set) {
        const indegree = new Map();
        for (const key of set) {
            let deg = 0;
            const prec = this.precedents.get(key);
            if (prec) {
                for (const p of prec)
                    if (set.has(p))
                        deg++;
            }
            indegree.set(key, deg);
        }

        const queue = [];
        for (const [key, deg] of indegree) {
            if (deg === 0)
                queue.push(key);
        }

        const ordered = [];
        while (queue.length) {
            const key = queue.shift();
            ordered.push(key);
            const deps = this.dependents.get(key);
            if (!deps)
                continue;
            for (const d of deps) {
                if (!set.has(d))
                    continue;
                const deg = indegree.get(d) - 1;
                indegree.set(d, deg);
                if (deg === 0)
                    queue.push(d);
            }
        }

        const cyclic = [];
        if (ordered.length !== set.size) {
            for (const [key, deg] of indegree) {
                if (deg > 0)
                    cyclic.push(key);
            }
        }
        return { ordered, cyclic };
    }
}

// Collect the set of precedent cell keys referenced by an AST, expanding ranges
// into individual cells (so a per-cell edit invalidates aggregates over it).
export function collectPrecedentKeys(ast) {
    const keys = new Set();
    walk(ast, keys);
    return keys;
}

function walk(node, keys) {
    switch (node.type) {
        case "ref":
            keys.add(packKey(node.row, node.col));
            return;
        case "range":
            for (let r = node.r1; r <= node.r2; r++) {
                for (let c = node.c1; c <= node.c2; c++)
                    keys.add(packKey(r, c));
            }
            return;
        case "unary":
            walk(node.operand, keys);
            return;
        case "binary":
            walk(node.left, keys);
            walk(node.right, keys);
            return;
        case "call":
            for (const arg of node.args)
                walk(arg, keys);
            return;
        default:
            // num / str: no precedents
            return;
    }
}
