import type { DiffDocumentModel, DiffSelection } from "./types";

/** Search the full source, even where the canvas has not measured a row yet. */
export function findDiffMatch(model: DiffDocumentModel, query: string, index: number) {
  let selection: DiffSelection | null = null;
  let total = 0;
  if (!query) return { selection, total };
  const pattern = new RegExp(query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "giu");
  for (const row of model.rows) {
    if (row.kind !== "line") continue;
    for (const [cellIndex, cell] of row.cells.entries()) {
      if (!cell) continue;
      // The split view repeats unchanged lines on both sides of the same row.
      if (cell.type === "context" && cell.sourceIdentity.side === "old") continue;
      let match: RegExpExecArray | null;
      while ((match = pattern.exec(cell.content)) !== null) {
        if (total === index) {
          const position = {
            fileIndex: row.fileIndex,
            rowIndex: row.index,
            cellIndex,
            side: cell.sourceIdentity.side,
          };
          selection = {
            anchor: { ...position, sourceOffset: match.index },
            focus: { ...position, sourceOffset: match.index + match[0].length },
          };
        }
        total++;
      }
    }
  }
  return { selection, total };
}
