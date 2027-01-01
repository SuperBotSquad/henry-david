import { describe, expect, it } from "vitest";
import { splitBodyBlocks, splitInline } from "../src/lib/bodyText";

describe("splitBodyBlocks (blank lines + spaces are preserved)", () => {
  it("one blank line is a normal paragraph break (no extra gap)", () => {
    expect(splitBodyBlocks("a\n\nb")).toEqual([
      { kind: "block", lines: ["a"] },
      { kind: "block", lines: ["b"] },
    ]);
  });

  it("each extra blank line adds one gap", () => {
    // "a" + 4 blank lines + "b"  => 3 extra gaps
    const out = splitBodyBlocks("a\n\n\n\n\nb");
    expect(out.filter((b) => b.kind === "gap")).toHaveLength(3);
    expect(out[0]).toEqual({ kind: "block", lines: ["a"] });
    expect(out[out.length - 1]).toEqual({ kind: "block", lines: ["b"] });
  });

  it("whitespace-only lines count as blank lines", () => {
    expect(splitBodyBlocks("a\n   \n\t\n\nb").filter((b) => b.kind === "gap")).toHaveLength(2);
  });

  it("leading spaces on a line are kept (manual centering)", () => {
    expect(splitBodyBlocks("      centered")).toEqual([{ kind: "block", lines: ["      centered"] }]);
    expect(splitBodyBlocks("a\n\n\n     centered")).toEqual([
      { kind: "block", lines: ["a"] },
      { kind: "gap" },
      { kind: "block", lines: ["     centered"] },
    ]);
  });

  it("blank lines at the very top push the text down; trailing ones are ignored", () => {
    expect(splitBodyBlocks("\n\n\nhello").filter((b) => b.kind === "gap")).toHaveLength(3);
    expect(splitBodyBlocks("hello\n\n\n\n")).toEqual([{ kind: "block", lines: ["hello"] }]);
  });

  it("keeps single line breaks inside a paragraph and handles CRLF", () => {
    expect(splitBodyBlocks("a\r\nb\r\n\r\nc")).toEqual([
      { kind: "block", lines: ["a", "b"] },
      { kind: "block", lines: ["c"] },
    ]);
  });

  it("empty input yields nothing", () => {
    expect(splitBodyBlocks("")).toEqual([]);
    expect(splitBodyBlocks(null)).toEqual([]);
  });
});

describe("splitInline (**bold**)", () => {
  it("marks **text** as bold and leaves the rest plain", () => {
    expect(splitInline("a **Name** b")).toEqual([
      { text: "a ", bold: false },
      { text: "Name", bold: true },
      { text: " b", bold: false },
    ]);
  });
  it("leaves unmatched or lone asterisks alone and does not span lines", () => {
    expect(splitInline("5 * 3 = 15")).toEqual([{ text: "5 * 3 = 15", bold: false }]);
    expect(splitInline("**open\nclosed**")).toEqual([{ text: "**open\nclosed**", bold: false }]);
  });
});
