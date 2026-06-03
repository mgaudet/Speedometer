// Immediate-mode canvas renderer. Paints only the visible viewport (plus frozen
// panes and headers) on every frame — no DOM cells, no recycling. This is the
// paint half of the workload's stress.
//
// Coordinates: scroll offsets and selection are in CSS pixels / display-row
// indices. The backing store is sized to devicePixelRatio once; all drawing is
// done in CSS-pixel space via a base transform.

import { COL_W, ROW_H, HEAD_W, HEAD_H } from "./constants.js";
import { colToLabel } from "../model/refs.js";

const GRIDLINE = "#e0e0e0";
const HEADER_BG = "#f8f9fa";
const HEADER_FG = "#5f6368";
const HEADER_ACTIVE_BG = "#d2e3fc";
const CELL_FG = "#202124";
const SELECTION_FILL = "rgba(26, 115, 232, 0.12)";
const SELECTION_STROKE = "#1a73e8";
const FROZEN_LINE = "#9aa0a6";

export class CanvasRenderer {
    constructor(canvas, model, viewport, selection) {
        this.canvas = canvas;
        this.ctx = canvas.getContext("2d", { alpha: false });
        this.model = model;
        this.viewport = viewport;
        this.selection = selection;
        this.dpr = window.devicePixelRatio || 1;
        this.cssWidth = 0;
        this.cssHeight = 0;
        this.lastCellsPainted = 0;
    }

    // Size the backing store to the container. Call on init and on resize.
    resize() {
        const rect = this.canvas.parentElement.getBoundingClientRect();
        this.cssWidth = Math.max(1, Math.floor(rect.width));
        this.cssHeight = Math.max(1, Math.floor(rect.height));
        this.canvas.width = Math.floor(this.cssWidth * this.dpr);
        this.canvas.height = Math.floor(this.cssHeight * this.dpr);
        this.viewport.setViewportSize(this.cssWidth - HEAD_W, this.cssHeight - HEAD_H);
    }

    // Number of body (non-frozen) columns/rows that fit in the viewport.
    draw() {
        const ctx = this.ctx;
        ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
        ctx.font = "13px 'Helvetica Neue', Arial, sans-serif";
        ctx.textBaseline = "middle";

        // Background.
        ctx.fillStyle = "#fff";
        ctx.fillRect(0, 0, this.cssWidth, this.cssHeight);

        const model = this.model;
        const fRows = model.frozenRows;
        const fCols = model.frozenCols;
        const bodyX = HEAD_W + fCols * COL_W;
        const bodyY = HEAD_H + fRows * ROW_H;
        const scrollX = this.viewport.scrollX;
        const scrollY = this.viewport.scrollY;

        this.lastCellsPainted = 0;

        // First visible body column/display-row and the screen position of each.
        const firstBodyCol = fCols + Math.floor(scrollX / COL_W);
        const firstBodyRow = fRows + Math.floor(scrollY / ROW_H);
        const bodyColX = bodyX + ((firstBodyCol - fCols) * COL_W - scrollX);
        const bodyRowY = bodyY + ((firstBodyRow - fRows) * ROW_H - scrollY);

        // Four quadrants: body, frozen-top, frozen-left, frozen-corner.
        this._drawQuadrant(firstBodyCol, bodyColX, firstBodyRow, bodyRowY, bodyX, bodyY, this.cssWidth - bodyX, this.cssHeight - bodyY);
        if (fRows > 0)
            this._drawQuadrant(firstBodyCol, bodyColX, 0, HEAD_H, bodyX, HEAD_H, this.cssWidth - bodyX, fRows * ROW_H);
        if (fCols > 0)
            this._drawQuadrant(0, HEAD_W, firstBodyRow, bodyRowY, HEAD_W, bodyY, fCols * COL_W, this.cssHeight - bodyY);
        if (fRows > 0 && fCols > 0)
            this._drawQuadrant(0, HEAD_W, 0, HEAD_H, HEAD_W, HEAD_H, fCols * COL_W, fRows * ROW_H);

        // Selection overlay (drawn across the whole grid body, clipped to it).
        this._drawSelection(firstBodyCol, bodyColX, firstBodyRow, bodyRowY, fRows, fCols, bodyX, bodyY);

        // Frozen-pane separator lines.
        if (fCols > 0) {
            ctx.strokeStyle = FROZEN_LINE;
            ctx.lineWidth = 1;
            line(ctx, bodyX + 0.5, HEAD_H, bodyX + 0.5, this.cssHeight);
        }
        if (fRows > 0) {
            ctx.strokeStyle = FROZEN_LINE;
            ctx.lineWidth = 1;
            line(ctx, HEAD_W, bodyY + 0.5, this.cssWidth, bodyY + 0.5);
        }

        // Headers last so they sit above scrolled content.
        this._drawColumnHeader(fCols, firstBodyCol, bodyColX, bodyX);
        this._drawRowHeader(fRows, firstBodyRow, bodyRowY, bodyY);
        this._drawCorner();
    }

    _drawQuadrant(colStart, x0, rowStart, y0, clipX, clipY, clipW, clipH) {
        if (clipW <= 0 || clipH <= 0)
            return;
        const ctx = this.ctx;
        const model = this.model;
        const nCols = model.cols;
        const nRows = model.rowOrder.length;
        const sel = this.selection;

        ctx.save();
        ctx.beginPath();
        ctx.rect(clipX, clipY, clipW, clipH);
        ctx.clip();

        const clipRight = clipX + clipW;
        const clipBottom = clipY + clipH;

        for (let dr = rowStart, y = y0; dr < nRows && y < clipBottom; dr++, y += ROW_H) {
            const actualRow = model.rowOrder[dr];
            for (let c = colStart, x = x0; c < nCols && x < clipRight; c++, x += COL_W) {
                if (x + COL_W <= clipX || y + ROW_H <= clipY)
                    continue;

                // Cell background: highlight active cell.
                if (sel.activeRow === dr && sel.activeCol === c) {
                    ctx.fillStyle = "#fff";
                    ctx.fillRect(x, y, COL_W, ROW_H);
                }

                // Gridlines (right + bottom).
                ctx.strokeStyle = GRIDLINE;
                ctx.lineWidth = 1;
                line(ctx, x + COL_W + 0.5, y, x + COL_W + 0.5, y + ROW_H);
                line(ctx, x, y + ROW_H + 0.5, x + COL_W, y + ROW_H + 0.5);

                const text = model.getDisplay(actualRow, c);
                if (text !== "") {
                    ctx.fillStyle = CELL_FG;
                    ctx.save();
                    ctx.beginPath();
                    ctx.rect(x + 1, y, COL_W - 4, ROW_H);
                    ctx.clip();
                    ctx.fillText(text, x + 4, y + ROW_H / 2);
                    ctx.restore();
                }
                this.lastCellsPainted++;
            }
        }

        ctx.restore();
    }

    _drawSelection(firstBodyCol, bodyColX, firstBodyRow, bodyRowY, fRows, fCols, bodyX, bodyY) {
        const sel = this.selection;
        if (!sel.hasRange())
            return;
        const ctx = this.ctx;
        const r1 = Math.min(sel.r1, sel.r2);
        const r2 = Math.max(sel.r1, sel.r2);
        const c1 = Math.min(sel.c1, sel.c2);
        const c2 = Math.max(sel.c1, sel.c2);

        // Map a display-row / column index to its screen Y / X (body region only;
        // selection in frozen panes is uncommon and skipped for simplicity).
        const xOf = (c) => bodyColX + (c - firstBodyCol) * COL_W;
        const yOf = (dr) => bodyRowY + (dr - firstBodyRow) * ROW_H;

        const x = xOf(c1);
        const y = yOf(r1);
        const w = (c2 - c1 + 1) * COL_W;
        const h = (r2 - r1 + 1) * ROW_H;

        ctx.save();
        ctx.beginPath();
        ctx.rect(bodyX, bodyY, this.cssWidth - bodyX, this.cssHeight - bodyY);
        ctx.clip();
        ctx.fillStyle = SELECTION_FILL;
        ctx.fillRect(x, y, w, h);
        ctx.strokeStyle = SELECTION_STROKE;
        ctx.lineWidth = 2;
        ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
        ctx.restore();
    }

    _drawColumnHeader(fCols, firstBodyCol, bodyColX, bodyX) {
        const ctx = this.ctx;
        ctx.fillStyle = HEADER_BG;
        ctx.fillRect(HEAD_W, 0, this.cssWidth - HEAD_W, HEAD_H);
        ctx.textAlign = "center";

        const drawCol = (c, x) => {
            const active = this.selection.activeCol === c;
            if (active) {
                ctx.fillStyle = HEADER_ACTIVE_BG;
                ctx.fillRect(x, 0, COL_W, HEAD_H);
            }
            ctx.strokeStyle = GRIDLINE;
            line(ctx, x + COL_W + 0.5, 0, x + COL_W + 0.5, HEAD_H);
            ctx.fillStyle = HEADER_FG;
            ctx.fillText(colToLabel(c), x + COL_W / 2, HEAD_H / 2);
        };

        // Frozen columns.
        for (let c = 0, x = HEAD_W; c < fCols; c++, x += COL_W)
            drawCol(c, x);
        // Body columns.
        ctx.save();
        ctx.beginPath();
        ctx.rect(bodyX, 0, this.cssWidth - bodyX, HEAD_H);
        ctx.clip();
        for (let c = firstBodyCol, x = bodyColX; c < this.model.cols && x < this.cssWidth; c++, x += COL_W)
            drawCol(c, x);
        ctx.restore();
        ctx.textAlign = "start";
    }

    _drawRowHeader(fRows, firstBodyRow, bodyRowY, bodyY) {
        const ctx = this.ctx;
        ctx.fillStyle = HEADER_BG;
        ctx.fillRect(0, HEAD_H, HEAD_W, this.cssHeight - HEAD_H);
        ctx.textAlign = "center";

        const drawRow = (dr, y) => {
            const active = this.selection.activeRow === dr;
            if (active) {
                ctx.fillStyle = HEADER_ACTIVE_BG;
                ctx.fillRect(0, y, HEAD_W, ROW_H);
            }
            ctx.strokeStyle = GRIDLINE;
            line(ctx, 0, y + ROW_H + 0.5, HEAD_W, y + ROW_H + 0.5);
            ctx.fillStyle = HEADER_FG;
            ctx.fillText(String(this.model.rowOrder[dr] + 1), HEAD_W / 2, y + ROW_H / 2);
        };

        for (let dr = 0, y = HEAD_H; dr < fRows; dr++, y += ROW_H)
            drawRow(dr, y);
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, bodyY, HEAD_W, this.cssHeight - bodyY);
        ctx.clip();
        for (let dr = firstBodyRow, y = bodyRowY; dr < this.model.rowOrder.length && y < this.cssHeight; dr++, y += ROW_H)
            drawRow(dr, y);
        ctx.restore();
        ctx.textAlign = "start";
    }

    _drawCorner() {
        const ctx = this.ctx;
        ctx.fillStyle = HEADER_BG;
        ctx.fillRect(0, 0, HEAD_W, HEAD_H);
        ctx.strokeStyle = GRIDLINE;
        line(ctx, HEAD_W + 0.5, 0, HEAD_W + 0.5, HEAD_H);
        line(ctx, 0, HEAD_H + 0.5, HEAD_W, HEAD_H + 0.5);
    }
}

function line(ctx, x1, y1, x2, y2) {
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
}
