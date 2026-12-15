"use client";

import { Table } from "antd";
import type { TableProps } from "antd";

/**
 * Ant Design's Table with scrolling already on.
 *
 * A bare `<Table>` neither scrolls sideways nor caps its height. A wide one
 * squashes its columns until they are unreadable, and a long one inside a modal
 * or drawer simply grows until the rows fall off the bottom of the screen with
 * no way to reach them. Every table then has to remember to opt in, and the
 * ones that forget are only found when somebody hits them.
 *
 * So the default lives here instead. `x: "max-content"` lets columns keep their
 * natural width and scroll rather than compress, and `maxHeight` caps the body
 * with a sticky header where a table sits in a fixed-height container.
 *
 * Anything passed in wins, so a table with a genuine reason to differ just says
 * so.
 */
/**
 * How tall a table inside a drawer or a modal is allowed to get.
 *
 * One value rather than a number typed into each panel, which is how they
 * drifted apart and how they all stayed at a height chosen for a laptop in
 * 2023. `vh` rather than a fixed pixel count so a tall screen actually gets
 * the rows, with a floor for a short one — a drawer's own chrome (title,
 * summary, the panel above the table) is what the subtraction covers.
 */
export const PANEL_TABLE_HEIGHT = "max(300px, min(560px, calc(100vh - 420px)))";

export interface DataTableProps<T> extends TableProps<T> {
  /**
   * Caps the table body and keeps the header in place while it scrolls. Use it
   * inside modals and drawers, where the container cannot grow with the
   * content. Ignored when `scroll.y` is given directly.
   */
  maxHeight?: number | string;
}

export function DataTable<T extends object>({ maxHeight, scroll, ...rest }: DataTableProps<T>) {
  return (
    <Table<T>
      {...rest}
      scroll={{
        x: "max-content",
        ...(maxHeight !== undefined ? { y: maxHeight } : {}),
        ...scroll,
      }}
    />
  );
}
