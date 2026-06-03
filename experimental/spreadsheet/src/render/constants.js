// Fixed grid geometry. Uniform cell sizes keep pixel<->cell mapping a division
// (no cumulative-size lookups) and keep rendering deterministic across machines.

export const COL_W = 80; // column width in CSS px
export const ROW_H = 24; // row height in CSS px
export const HEAD_W = 48; // row-header band width in CSS px
export const HEAD_H = 24; // column-header band height in CSS px
