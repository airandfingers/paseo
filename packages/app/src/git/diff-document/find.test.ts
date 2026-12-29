import { describe, expect, it } from "vitest";
import { findDiffMatch } from "./find";
import { selectedSourceText } from "./hit-testing";
import { buildDiffDocumentModel } from "./model";
import { createTestDiffFile, createTestDiffModelInput } from "./testing";

const measureText = { measure: (text: string) => text.length * 8 };

describe("Find in changes", () => {
  it.each(["split", "unified"] as const)(
    "counts both edits and each context line once in %s",
    (layout) => {
      const file = createTestDiffFile();
      file.hunks[0]!.lines = [
        { type: "context", content: "😀 [x] [X]" },
        { type: "remove", content: "old [x]" },
        { type: "add", content: "new [x]" },
      ];
      const model = buildDiffDocumentModel(
        createTestDiffModelInput([file], measureText, { layout }),
      );
      const matches = [0, 1, 2, 3].map((index) => findDiffMatch(model, "[x]", index));
      expect(
        matches.map(({ selection, total }) => [
          selectedSourceText(model, selection!),
          selection?.anchor.side,
          selection?.anchor.sourceOffset,
          total,
        ]),
      ).toEqual([
        ["[x]", "new", 3, 4],
        ["[X]", "new", 7, 4],
        ["[x]", "old", 4, 4],
        ["[x]", "new", 4, 4],
      ]);
    },
  );

  it("searches unmeasured rows without matching hidden files", () => {
    const files = [createTestDiffFile(), { ...createTestDiffFile(), path: "src/b.ts" }];
    const model = buildDiffDocumentModel(
      createTestDiffModelInput(files, measureText, {
        collapsedFilePaths: new Set(["src/a.ts"]),
        materializationWindow: { top: 500, height: 100 },
      }),
    );
    const result = findDiffMatch(model, "answer", 0);
    expect(result.total).toBe(1);
    expect(result.selection?.anchor.fileIndex).toBe(1);
    expect(selectedSourceText(model, result.selection!)).toBe("answer");
    expect(findDiffMatch(model, "", 0)).toEqual({ selection: null, total: 0 });
    expect(findDiffMatch(model, "missing", 0)).toEqual({ selection: null, total: 0 });
  });
});
