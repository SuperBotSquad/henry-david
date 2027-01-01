/**
 * Shared body-text block splitter — used by BOTH the live preview and the print HTML so
 * they always agree on how blank lines are treated.
 *
 * Rules:
 *  - A run of blank lines separates paragraphs (one blank line = a normal paragraph gap).
 *  - Every EXTRA blank line beyond the first adds one full line of vertical space
 *    ("gap" block), including blank lines typed at the very start of the text.
 *  - Trailing blank lines are ignored (nothing follows them to push down).
 *  - Spaces/tabs inside a line are never touched — renderers use `white-space: pre-wrap`
 *    so leading spaces (manual centering/indenting) survive.
 */
export type BodyBlock = { kind: "block"; lines: string[] } | { kind: "gap" };

export function splitBodyBlocks(text: string | null | undefined): BodyBlock[] {
  if (!text) return [];
  const lines = text.replace(/\r\n?/g, "\n").split("\n");
  const out: BodyBlock[] = [];
  let cur: string[] = [];
  let blanks = 0;

  const flush = () => {
    if (cur.length) out.push({ kind: "block", lines: cur });
    cur = [];
  };

  for (const line of lines) {
    if (line.trim() === "") {
      flush();
      blanks++;
      continue;
    }
    if (blanks > 0) {
      // First blank line is the ordinary paragraph gap (unless we're at the very top).
      const extra = out.length === 0 ? blanks : blanks - 1;
      for (let i = 0; i < extra; i++) out.push({ kind: "gap" });
      blanks = 0;
    }
    cur.push(line);
  }
  flush();
  return out;
}

/**
 * Inline emphasis for body text: **like this** prints bold (both in the preview and in print).
 * Everything else is plain text. Used for names/headings inside a paragraph, e.g. on Acknowledgments.
 */
export interface InlineRun {
  text: string;
  bold: boolean;
}

export function splitInline(text: string): InlineRun[] {
  const out: InlineRun[] = [];
  const re = /\*\*([^*\n]+?)\*\*/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    if (m.index > last) out.push({ text: text.slice(last, m.index), bold: false });
    out.push({ text: m[1], bold: true });
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push({ text: text.slice(last), bold: false });
  return out;
}
