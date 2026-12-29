import { describe, expect, it } from "vitest";
import { markdownHeadingIndex, parseMarkdownPreviewDocument } from "./document";

describe("markdownHeadingIndex", () => {
  const headings = ["Intro", "What's new?", "What's new?", "What's new?-1", "第二章 — Index"];

  it.each([
    ["whats-new", 1],
    ["whats-new-1", 2],
    ["whats-new-1-1", 3],
    ["第二章--index", 4],
    ["missing", -1],
  ] as const)("resolves #%s in document order", (fragment, index) => {
    expect(markdownHeadingIndex(headings, fragment)).toBe(index);
  });
});

describe("parseMarkdownPreviewDocument", () => {
  it("separates YAML front matter from the Markdown body", () => {
    expect(
      parseMarkdownPreviewDocument(`---
name: release-beta
description: Cut a beta release
allowed-tools:
  - Bash
  - Read
---
# Release beta

Ship it.
`),
    ).toEqual({
      frontMatter: [
        { key: "name", value: "release-beta" },
        { key: "description", value: "Cut a beta release" },
        { key: "allowed-tools", value: "Bash, Read" },
      ],
      body: "# Release beta\n\nShip it.\n",
    });
  });

  it("formats nested metadata without flattening its meaning", () => {
    expect(
      parseMarkdownPreviewDocument(`---
metadata:
  audience: maintainers
  stable: true
---
Body
`),
    ).toEqual({
      frontMatter: [{ key: "metadata", value: "audience: maintainers\nstable: true" }],
      body: "Body\n",
    });
  });

  it("leaves the document intact when front matter is invalid", () => {
    const source = `---
name: [broken
---
Body
`;

    expect(parseMarkdownPreviewDocument(source)).toEqual({
      frontMatter: [],
      body: source,
    });
  });

  it("leaves the document intact when YAML conversion rejects excessive aliases", () => {
    const aliases = Array.from({ length: 101 }, () => "*item").join(", ");
    const source = `---
item: &item value
items: [${aliases}]
---
Body
`;

    expect(parseMarkdownPreviewDocument(source)).toEqual({
      frontMatter: [],
      body: source,
    });
  });

  it("does not treat a thematic break inside the document as front matter", () => {
    const source = `Introduction

---

Body
`;

    expect(parseMarkdownPreviewDocument(source)).toEqual({
      frontMatter: [],
      body: source,
    });
  });
});
