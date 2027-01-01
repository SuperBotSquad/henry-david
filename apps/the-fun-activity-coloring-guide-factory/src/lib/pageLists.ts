/**
 * Plain-text editing for the list settings a page stores in its `data` (glossary, fun facts, other
 * books, quiz questions). The editor shows one textarea per list; these turn the text into the
 * stored JSON and back, so the UI can set everything the REST API can.
 */

export interface PairItem {
  a: string;
  b: string;
}

/** "Left | Right" per line. Lines without text are skipped; a line without "|" keeps an empty right side. */
export function parsePairs(text: string): PairItem[] {
  return text
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const i = line.indexOf("|");
      return i < 0 ? { a: line, b: "" } : { a: line.slice(0, i).trim(), b: line.slice(i + 1).trim() };
    });
}

export function formatPairs(items: PairItem[]): string {
  return items.map((p) => (p.b ? `${p.a} | ${p.b}` : p.a)).join("\n");
}

type Rec = Record<string, unknown>;
const str = (v: unknown) => (typeof v === "string" ? v : "");
const arr = (v: unknown): Rec[] => (Array.isArray(v) ? (v.filter((x) => x && typeof x === "object") as Rec[]) : []);

export const listFormats = {
  glossary: {
    toText: (v: unknown) => formatPairs(arr(v).map((g) => ({ a: str(g.term), b: str(g.definition) }))),
    fromText: (t: string) => parsePairs(t).map((p) => ({ term: p.a, definition: p.b })),
    placeholder: "Term | What it means (one per line)",
  },
  facts: {
    toText: (v: unknown) => formatPairs(arr(v).map((f) => ({ a: str(f.heading ?? f.title), b: str(f.body ?? f.text) }))),
    fromText: (t: string) => parsePairs(t).map((p) => ({ heading: p.a, body: p.b })),
    placeholder: "Fact heading | The fact itself (one per line; start a heading with [ ] for a checkbox)",
  },
  books: {
    toText: (v: unknown) => formatPairs(arr(v).map((b) => ({ a: str(b.title), b: str(b.description) }))),
    fromText: (t: string) => parsePairs(t).map((p) => ({ title: p.a, description: p.b })),
    placeholder: "Book title | One-line description (one per line)",
  },
};

export interface QuizQuestion {
  question: string;
  options: string[];
  answerIndex: number;
  explanation?: string;
}

/**
 * Quiz questions as text blocks separated by a blank line:
 *
 *   Who wove pictures with punched cards?
 *   A: Babbage
 *   *B: Jacquard        <- the star marks the right answer
 *   C: Turing
 *   Why: His loom read its pattern from cards.
 */
export function formatQuiz(v: unknown): string {
  return arr(v)
    .map((q) => {
      const options = Array.isArray(q.options) ? q.options.map(String) : [];
      const answer = typeof q.answerIndex === "number" ? q.answerIndex : 0;
      const lines = [str(q.question)];
      options.forEach((o, i) => lines.push(`${i === answer ? "*" : ""}${String.fromCharCode(65 + i)}: ${o}`));
      if (str(q.explanation)) lines.push(`Why: ${str(q.explanation)}`);
      return lines.join("\n");
    })
    .join("\n\n");
}

export function parseQuiz(text: string): { questions: QuizQuestion[]; problems: string[] } {
  const questions: QuizQuestion[] = [];
  const problems: string[] = [];
  const blocks = text
    .replace(/\r\n?/g, "\n")
    .split(/\n\s*\n/)
    .map((b) => b.split("\n").map((l) => l.trim()).filter(Boolean))
    .filter((b) => b.length > 0);
  blocks.forEach((lines, n) => {
    let question = "";
    let explanation = "";
    const options: string[] = [];
    let answerIndex = -1;
    for (const line of lines) {
      const opt = /^(\*)?\s*([A-Fa-f])\s*[:).]\s*(.*)$/.exec(line);
      const why = /^why\s*:\s*(.*)$/i.exec(line);
      if (why) explanation = why[1];
      else if (opt && question) {
        if (opt[1]) answerIndex = options.length;
        options.push(opt[3]);
      } else if (!question) question = line.replace(/^(q\s*[:.)]|\d+\s*[.)])\s*/i, "");
      else question += ` ${line}`;
    }
    if (!question || options.length < 2) {
      problems.push(`Question ${n + 1} needs a question line and at least two options (A: ..., B: ...).`);
      return;
    }
    if (answerIndex < 0) problems.push(`Question ${n + 1} has no right answer marked with * (the first option is used).`);
    questions.push({ question, options, answerIndex: Math.max(0, answerIndex), ...(explanation ? { explanation } : {}) });
  });
  return { questions, problems };
}
