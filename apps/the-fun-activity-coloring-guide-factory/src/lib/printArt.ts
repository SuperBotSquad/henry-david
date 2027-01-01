/**
 * Puzzle artwork shared by the print HTML and the live preview, so both draw exactly the same thing.
 * Everything is pure black on white (KDP black & white interiors): no colour, no grey under 10%,
 * and every stroke is at least 0.75 pt at the printed size.
 */
import type { CrosswordGenerated, MazeGenerated, WordSearchGenerated } from "@/server/puzzles";

export function escXml(str: string | null | undefined): string {
  if (!str) return "";
  return str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

/** Curly quotes and apostrophes for printed text ("it's" -> it’s, "x" -> “x”). */
export function smartQuotes(str: string): string {
  return str
    .replace(/(^|[\s([{\u2014\u2013/-])"/g, "$1\u201C")
    .replace(/"/g, "\u201D")
    .replace(/(^|[\s([{\u2014\u2013/-])'/g, "$1\u2018")
    .replace(/'/g, "\u2019");
}

/** Plain-language instruction shown under a puzzle's title when the page has no text of its own. */
export const DEFAULT_PUZZLE_INSTRUCTIONS: Record<string, string> = {
  crossword: "Read each clue and write one letter in every box.",
  word_search: "Find every word in the list. Words go across, down, diagonally, and even backwards!",
  word_scramble: "Unscramble the letters to spell each word.",
  maze: "Find the one path from START to FINISH.",
};

/** Default notebook line colour: a dark grey that prints clearly in KDP black & white but stays lighter than ink. */
export const NOTEBOOK_LINE_DEFAULT = "#6b7280";
/** Notebook line colour. Blank, or an old default (#cbd5e1, #9ca3af: too faint in print), gives the default. */
export function notebookLineColor(v: unknown): string {
  const c = typeof v === "string" && /^#[0-9a-f]{3,8}$/i.test(v.trim()) ? v.trim().toLowerCase() : "";
  return !c || c === "#cbd5e1" || c === "#9ca3af" ? NOTEBOOK_LINE_DEFAULT : c;
}

const INK = "#000000";

interface GridOpts {
  /** CSS width of the drawing, e.g. "4.2in" or "100%". */
  width: string;
  /** Font family for letters (the book's puzzle font). */
  font: string;
  /** Font family for labels (the book's body font). */
  labelFont?: string;
}

/**
 * Crossword: only answer squares are boxed (no solid black blocks, so no heavy ink),
 * numbers top-left, letters filled in when `answers` is true.
 */
export function crosswordSvg(cw: CrosswordGenerated, answers: boolean, opts: GridOpts): string {
  const u = 10;
  const nums = new Map<string, number>();
  for (const c of cw.clues) nums.set(`${c.y},${c.x}`, c.number);
  const parts: string[] = [];
  cw.grid.forEach((row, r) =>
    row.forEach((ch, c) => {
      if (ch === null) return;
      const x = c * u + 1;
      const y = r * u + 1;
      parts.push(`<rect x="${x}" y="${y}" width="${u}" height="${u}" fill="#fff" stroke="${INK}" stroke-width="0.45" />`);
      const n = nums.get(`${r},${c}`);
      if (n) parts.push(`<text x="${x + 0.8}" y="${y + 2.9}" font-size="2.6" font-weight="700">${n}</text>`);
      if (answers) parts.push(`<text x="${x + u / 2}" y="${y + u * 0.74}" font-size="6" font-weight="700" text-anchor="middle">${escXml(ch)}</text>`);
    })
  );
  const w = cw.width * u + 2;
  const h = cw.height * u + 2;
  return `<svg class="pz-svg" viewBox="0 0 ${w} ${h}" style="width:${opts.width};height:auto;display:block;margin:0 auto;" fill="${INK}" font-family="${escXml(opts.font)}, sans-serif" xmlns="http://www.w3.org/2000/svg">${parts.join("")}</svg>`;
}

/** Word search: letters only, a thin frame, and (solution) a black outlined capsule around each word. */
export function wordSearchSvg(ws: WordSearchGenerated, answers: boolean, opts: GridOpts): string {
  const u = 10;
  const pad = 3;
  const n = ws.size || ws.grid.length;
  const parts: string[] = [];
  if (answers) {
    for (const w of ws.words) {
      const len = w.word.length - 1;
      const x1 = pad + w.col * u + u / 2;
      const y1 = pad + w.row * u + u / 2;
      const x2 = x1 + len * w.dc * u;
      const y2 = y1 + len * w.dr * u;
      const dist = Math.hypot(x2 - x1, y2 - y1);
      const angle = (Math.atan2(y2 - y1, x2 - x1) * 180) / Math.PI;
      const hgt = u * 0.82;
      const cx = (x1 + x2) / 2;
      const cy = (y1 + y2) / 2;
      parts.push(
        `<rect x="${cx - dist / 2 - hgt / 2}" y="${cy - hgt / 2}" width="${dist + hgt}" height="${hgt}" rx="${hgt / 2}" fill="none" stroke="${INK}" stroke-width="0.6" transform="rotate(${angle.toFixed(2)} ${cx} ${cy})" />`
      );
    }
  }
  ws.grid.forEach((row, r) =>
    row.forEach((ch, c) => {
      parts.push(`<text x="${pad + c * u + u / 2}" y="${pad + r * u + u * 0.7}" font-size="5.6" font-weight="700" text-anchor="middle">${escXml(ch)}</text>`);
    })
  );
  const size = n * u + pad * 2;
  return `<svg class="pz-svg" viewBox="0 0 ${size} ${size}" style="width:${opts.width};height:auto;display:block;margin:0 auto;" fill="${INK}" font-family="${escXml(opts.font)}, monospace" xmlns="http://www.w3.org/2000/svg"><rect x="0.5" y="0.5" width="${size - 1}" height="${size - 1}" rx="3" fill="none" stroke="${INK}" stroke-width="0.5" />${parts.join("")}</svg>`;
}

/** Maze with START / FINISH labels. Solution = a wide mid-grey path drawn under the walls. */
/**
 * Height (inches) a Solution sheet's note and art take above the grid, so a big crossword or
 * word search shrinks to fit under them instead of running off the page.
 */
export function solutionReserveIn(opts: { art: boolean; note: boolean; compact: boolean }): number {
  return (opts.art ? (opts.compact ? 1.65 : 2.4) + 0.2 : 0) + (opts.note ? 0.35 : 0);
}

/**
 * fit: draw the maze to fill its (position: relative) parent box, scaled to fit both ways. The parent
 * decides the size, so a tall or wide maze never runs past the space left on the page.
 */
export function mazeSvg(maze: MazeGenerated, answers: boolean, opts: GridOpts & { maxHeight?: string; start?: string; finish?: string; fit?: boolean }): string {
  const cell = 24;
  const padX = 10;
  const padY = 26;
  const w = maze.width * cell + padX * 2;
  const h = maze.height * cell + padY * 2;
  const walls: string[] = [];
  for (let r = 0; r < maze.height; r++) {
    for (let c = 0; c < maze.width; c++) {
      const x = padX + c * cell;
      const y = padY + r * cell;
      const m = maze.grid[r][c];
      if (m.top && !(r === 0 && c === 0)) walls.push(`<line x1="${x}" y1="${y}" x2="${x + cell}" y2="${y}" />`);
      if (m.right) walls.push(`<line x1="${x + cell}" y1="${y}" x2="${x + cell}" y2="${y + cell}" />`);
      if (m.bottom && !(r === maze.height - 1 && c === maze.width - 1)) walls.push(`<line x1="${x}" y1="${y + cell}" x2="${x + cell}" y2="${y + cell}" />`);
      if (m.left) walls.push(`<line x1="${x}" y1="${y}" x2="${x}" y2="${y + cell}" />`);
    }
  }
  let path = "";
  if (answers && maze.solutionPath.length > 1) {
    const pts = [
      `${padX + cell / 2},${padY - 4}`,
      ...maze.solutionPath.map((p) => `${padX + p.col * cell + cell / 2},${padY + p.row * cell + cell / 2}`),
      `${padX + (maze.width - 1) * cell + cell / 2},${padY + maze.height * cell + 4}`,
    ].join(" ");
    path = `<polyline points="${pts}" fill="none" stroke="#8a8a8a" stroke-width="${cell * 0.42}" stroke-linecap="round" stroke-linejoin="round" />`;
  }
  const label = escXml(opts.labelFont || opts.font);
  const start = escXml(opts.start || "START");
  const finish = escXml(opts.finish || "FINISH");
  const sx = padX + cell / 2;
  const fx = padX + (maze.width - 0.5) * cell;
  const bottom = padY + maze.height * cell;
  return `<svg class="pz-svg" viewBox="0 0 ${w} ${h}" style="${opts.fit ? "position:absolute;inset:0;width:100%;height:100%;display:block;" : `width:${opts.width};max-height:${opts.maxHeight || "none"};height:auto;display:block;margin:0 auto;`}" xmlns="http://www.w3.org/2000/svg">
    ${path}
    <g stroke="${INK}" stroke-width="2.5" stroke-linecap="square">${walls.join("")}</g>
    <g fill="${INK}" font-family="${label}, sans-serif" font-weight="700" font-size="12">
      <polygon points="${sx - 6},${padY - 15} ${sx + 6},${padY - 15} ${sx},${padY - 4}" />
      <text x="${sx + 11}" y="${padY - 6}">${start}</text>
      <polygon points="${fx - 6},${bottom + 4} ${fx + 6},${bottom + 4} ${fx},${bottom + 15}" />
      <text x="${fx - 11}" y="${bottom + 15}" text-anchor="end">${finish}</text>
    </g>
  </svg>`;
}
