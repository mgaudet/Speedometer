// Owns the scroll offset and maps pixels to cells. Uniform cell sizes make this
// arithmetic rather than cumulative-size lookups.

import { COL_W, ROW_H } from "../render/constants.js";

export class ViewportController {
    constructor(model) {
        this.model = model;
        this.scrollX = 0;
        this.scrollY = 0;
        this.viewportWidth = 0; // body area (excludes header band)
        this.viewportHeight = 0;
    }

    setViewportSize(width, height) {
        this.viewportWidth = width;
        this.viewportHeight = height;
        this._clamp();
    }

    maxScrollX() {
        const scrollableCols = this.model.cols - this.model.frozenCols;
        return Math.max(0, scrollableCols * COL_W - this.viewportWidth + this.model.frozenCols * COL_W);
    }

    maxScrollY() {
        const scrollableRows = this.model.rowOrder.length - this.model.frozenRows;
        return Math.max(0, scrollableRows * ROW_H - this.viewportHeight + this.model.frozenRows * ROW_H);
    }

    scrollBy(dx, dy) {
        this.scrollX += dx;
        this.scrollY += dy;
        this._clamp();
    }

    scrollTo(x, y) {
        this.scrollX = x;
        this.scrollY = y;
        this._clamp();
    }

    _clamp() {
        this.scrollX = Math.max(0, Math.min(this.scrollX, this.maxScrollX()));
        this.scrollY = Math.max(0, Math.min(this.scrollY, this.maxScrollY()));
    }
}
