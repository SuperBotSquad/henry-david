/** Big or oddly shaped puzzles stay on their page, even with Solution art above them (found printing the QA book). */
import { describe, expect, it } from "vitest";
import { renderBookPrintHtml, type PrintBookRecord } from "@/server/printHtml";
import { generateCrossword, generateMaze } from "@/server/puzzles";
import { solutionReserveIn } from "@/lib/printArt";
import { getPrintingSlotIds } from "@/lib/constants";

const take = (slot: string) => ({ id: `t-${slot}`, slot, isActive: true, asset: { id: `a-${slot}`, name: slot, fileUrl: `/x/${slot}.png`, width: 3000, height: 3000 } });

function book(pageType: string, data: Record<string, unknown>, slots: string[]): string {
  return renderBookPrintHtml({
    id: "b", title: "T", subTitle: null, theme: null, bookSize: "letter", bylineLabel: "", bylines: null, publisher: null, copyright: null,
    insideGutterIn: 0.75, outsideMarginIn: 0.5, topMarginIn: 0.5, bottomMarginIn: 0.5, alternatingGutters: true, showPageNumbers: true, includeToc: false,
    fontsJson: null,
    pages: [{ id: "p", section: "activity", pageType, order: 1, title: "P", subTitle: null, bodyText: null, characterQuote: null, layout: "single_text", showQuote: false, showChibis: false, includeInToc: true, visible: true, dataJson: JSON.stringify(data), takes: slots.map(take) }],
  } as unknown as PrintBookRecord);
}

describe("puzzles fit their page", () => {
  it("draws a maze into the space left on the page, whatever its shape", () => {
    for (const [w, h] of [[9, 14], [6, 25], [25, 6], [25, 25]]) {
      const html = book("maze", { generated: generateMaze(w, h), includeSolution: true, solutionText: "Note" }, ["solutionArt"]);
      expect(html.match(/<div class="maze-fit" style="max-height:[\d.]+in">/g)).toHaveLength(2); // puzzle + solution
      expect(html).toContain('style="position:absolute;inset:0;width:100%;height:100%;display:block;"');
    }
  });

  it("shrinks a big crossword solution grid to fit under the Solution art and note", () => {
    const words = ["TURING", "ENIAC", "TOKEN", "BABBAGE", "LOVELACE", "HOPPER", "COMPILER", "TRANSISTOR", "ALGORITHM", "KEYBOARD", "SILICON", "NETWORK", "PROGRAM"];
    const cw = generateCrossword(words.map((word) => ({ word, clue: word.toLowerCase() })))!;
    const widths = (html: string) => [...html.matchAll(/<div class="pz-grid"><svg[^>]*style="width:([\d.]+)in/g)].map((m) => Number(m[1]));
    const [, plainSol] = widths(book("crossword", { generated: cw, includeSolution: true }, []));
    const [, artSol] = widths(book("crossword", { generated: cw, includeSolution: true, solutionText: "Note" }, ["solutionArt"]));
    expect(artSol).toBeLessThan(plainSol);
    // Letter content box is 10in tall: the grid, the art and the note together stay inside 70% of it.
    expect((artSol / cw.width) * cw.height + solutionReserveIn({ art: true, note: true, compact: false })).toBeLessThanOrEqual(7.01);
  });

  it("old books: an image in the legacy \"cover\" slot counts as printing wherever the main picture prints", () => {
    expect(getPrintingSlotIds({ pageType: "chapter", section: "chapter", layout: "spread_text_left" }, {}).has("cover")).toBe(true);
    expect(getPrintingSlotIds({ pageType: "toc", section: "front_matter" }, {}).has("cover")).toBe(false);
  });

  it("an Instruction page does not print text a type no longer offers", () => {
    const html = renderBookPrintHtml({
      id: "b", title: "T", subTitle: null, theme: null, bookSize: "letter", bylineLabel: "", bylines: null, publisher: null, copyright: null,
      insideGutterIn: 0.75, outsideMarginIn: 0.5, topMarginIn: 0.5, bottomMarginIn: 0.5, alternatingGutters: true, showPageNumbers: true, includeToc: false, fontsJson: null,
      pages: [{ id: "n", section: "activity", pageType: "notebook", order: 1, title: "N", subTitle: null, bodyText: "HIDDEN BODY", characterQuote: "HIDDEN QUOTE", layout: "single_text", showQuote: true, showChibis: false, includeInToc: true, visible: true, dataJson: JSON.stringify({ includeInstruction: true }), takes: [] }],
    } as unknown as PrintBookRecord);
    expect(html).not.toContain("HIDDEN BODY");
    expect(html).not.toContain("HIDDEN QUOTE");
  });

  it("notebook paper ends on a whole row (and a whole column on graph paper), never a sliver", () => {
    const lined = book("notebook", { notebookStyle: "lined" }, []);
    expect(lined).toContain('<div class="notebook-area" style="height:round(down, 100%, 0.32in);border-color:#6b7280;">');
    const graph = book("notebook", { notebookStyle: "graph" }, []);
    expect(graph).toContain('<div class="notebook-area" style="height:round(down, 100%, 0.25in);width:round(down, 100%, 0.25in);border-color:#6b7280;">');
    const blank = book("notebook", { notebookStyle: "blank" }, []);
    expect(blank).toContain('<div class="notebook-area" style="border-color:#6b7280;">');
    expect(lined).toContain(".notebook-slot { flex: 1; position: relative; min-height: 1in; }");
  });
});
