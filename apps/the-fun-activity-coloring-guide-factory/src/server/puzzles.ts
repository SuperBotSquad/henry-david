// Deterministic server-side puzzle & activity generators (V1 full parity)

// 1. CROSSWORD ---------------------------------------------------------------

export interface CrosswordEntryInput {
  word: string;
  clue: string;
}

export interface CrosswordClue {
  number: number;
  direction: "across" | "down";
  clue: string;
  answer: string;
  x: number;
  y: number;
}

export interface CrosswordGenerated {
  grid: (string | null)[][];
  clues: CrosswordClue[];
  width: number;
  height: number;
}

type Placement = {
  word: string;
  clue: string;
  row: number;
  col: number;
  direction: "across" | "down";
};

function cleanAlphaNum(word: string): string {
  return word.toUpperCase().replace(/[^A-Z0-9]/g, "");
}

function canPlaceCrosswordWord(
  grid: (string | null)[][],
  word: string,
  row: number,
  col: number,
  direction: "across" | "down"
): boolean {
  const size = grid.length;
  if (row < 0 || col < 0 || row >= size || col >= size) return false;

  if (direction === "across") {
    if (col + word.length > size) return false;
    if (col > 0 && grid[row][col - 1] !== null) return false;
    if (col + word.length < size && grid[row][col + word.length] !== null) return false;

    for (let i = 0; i < word.length; i++) {
      const cell = grid[row][col + i];
      if (cell !== null && cell !== word[i]) return false;
      if (cell === null) {
        if (row > 0 && grid[row - 1][col + i] !== null) return false;
        if (row < size - 1 && grid[row + 1][col + i] !== null) return false;
      }
    }
  } else {
    if (row + word.length > size) return false;
    if (row > 0 && grid[row - 1][col] !== null) return false;
    if (row + word.length < size && grid[row + word.length][col] !== null) return false;

    for (let i = 0; i < word.length; i++) {
      const cell = grid[row + i][col];
      if (cell !== null && cell !== word[i]) return false;
      if (cell === null) {
        if (col > 0 && grid[row + i][col - 1] !== null) return false;
        if (col < size - 1 && grid[row + i][col + 1] !== null) return false;
      }
    }
  }
  return true;
}

export function generateCrossword(entries: CrosswordEntryInput[]): CrosswordGenerated | null {
  const cleanedMap = new Map<string, string>();
  for (const e of entries) {
    const w = cleanAlphaNum(e.word);
    if (w.length > 2 && w.length < 20 && !cleanedMap.has(w)) {
      cleanedMap.set(w, e.clue || `Clue for ${w}`);
    }
  }

  const list = [...cleanedMap.entries()]
    .map(([word, clue]) => ({ word, clue }))
    .sort((a, b) => b.word.length - a.word.length);

  if (list.length === 0) return null;

  const SIZE = 50;
  const grid: (string | null)[][] = Array.from({ length: SIZE }, () => Array(SIZE).fill(null));
  const placements: Placement[] = [];

  const first = list[0];
  const startCol = Math.floor((SIZE - first.word.length) / 2);
  const startRow = Math.floor(SIZE / 2);
  for (let i = 0; i < first.word.length; i++) {
    grid[startRow][startCol + i] = first.word[i];
  }
  placements.push({ word: first.word, clue: first.clue, row: startRow, col: startCol, direction: "across" });

  for (let i = 1; i < list.length; i++) {
    const { word, clue } = list[i];
    let bestFit: { newRow: number; newCol: number; direction: "across" | "down"; score: number } | null = null;

    for (const p of placements) {
      for (let k = 0; k < word.length; k++) {
        for (let l = 0; l < p.word.length; l++) {
          if (p.word[l] === word[k]) {
            const direction: "across" | "down" = p.direction === "across" ? "down" : "across";
            const newRow = p.direction === "across" ? p.row - k : p.row + l;
            const newCol = p.direction === "across" ? p.col + l : p.col - k;

            if (canPlaceCrosswordWord(grid, word, newRow, newCol, direction)) {
              let score = 0;
              for (let m = 0; m < word.length; m++) {
                if (direction === "across" && grid[newRow][newCol + m] !== null) score++;
                if (direction === "down" && grid[newRow + m][newCol] !== null) score++;
              }
              if (!bestFit || score > bestFit.score) {
                bestFit = { newRow, newCol, direction, score };
              }
            }
          }
        }
      }
    }

    if (bestFit) {
      const acrossCount = placements.filter((p) => p.direction === "across").length;
      const downCount = placements.filter((p) => p.direction === "down").length;
      if (bestFit.direction === "across" && acrossCount >= 12) continue;
      if (bestFit.direction === "down" && downCount >= 12) continue;

      for (let m = 0; m < word.length; m++) {
        if (bestFit.direction === "across") {
          grid[bestFit.newRow][bestFit.newCol + m] = word[m];
        } else {
          grid[bestFit.newRow + m][bestFit.newCol] = word[m];
        }
      }
      placements.push({ word, clue, row: bestFit.newRow, col: bestFit.newCol, direction: bestFit.direction });
    }
  }

  let minRow = Infinity,
    maxRow = -Infinity,
    minCol = Infinity,
    maxCol = -Infinity;
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      if (grid[r][c] !== null) {
        minRow = Math.min(minRow, r);
        maxRow = Math.max(maxRow, r);
        minCol = Math.min(minCol, c);
        maxCol = Math.max(maxCol, c);
      }
    }
  }

  if (minRow === Infinity) return null;

  const rStart = Math.max(0, minRow);
  const rEnd = Math.min(SIZE - 1, maxRow);
  const cStart = Math.max(0, minCol);
  const cEnd = Math.min(SIZE - 1, maxCol);

  const croppedGrid = grid.slice(rStart, rEnd + 1).map((row) => row.slice(cStart, cEnd + 1));
  for (const p of placements) {
    p.row -= rStart;
    p.col -= cStart;
  }

  const coordsSorted = [...placements].sort((a, b) => a.row - b.row || a.col - b.col);
  const numberMap = new Map<string, number>();
  let num = 1;
  for (const p of coordsSorted) {
    const key = `${p.row},${p.col}`;
    if (!numberMap.has(key)) numberMap.set(key, num++);
  }

  const clues: CrosswordClue[] = placements
    .map((p) => ({
      number: numberMap.get(`${p.row},${p.col}`) ?? 1,
      direction: p.direction,
      clue: p.clue,
      answer: p.word,
      x: p.col,
      y: p.row,
    }))
    .sort((a, b) => (a.direction === b.direction ? a.number - b.number : a.direction === "across" ? -1 : 1));

  return {
    grid: croppedGrid,
    clues,
    width: croppedGrid[0].length,
    height: croppedGrid.length,
  };
}

// 2. WORD SEARCH -------------------------------------------------------------

export interface WordSearchPlaced {
  word: string;
  row: number;
  col: number;
  direction: string;
  dr: number;
  dc: number;
}

export interface WordSearchGenerated {
  grid: string[][];
  words: WordSearchPlaced[];
  size: number;
}

const WS_DIRECTIONS = [
  { dr: -1, dc: 0, name: "N" },
  { dr: -1, dc: 1, name: "NE" },
  { dr: 1, dc: 0, name: "S" },
  { dr: 1, dc: 1, name: "SE" },
  { dr: 0, dc: 1, name: "E" },
  { dr: -1, dc: -1, name: "NW" },
  { dr: 1, dc: -1, name: "SW" },
  { dr: 0, dc: -1, name: "W" },
];

export function generateWordSearch(words: string[], requestedSize?: number): WordSearchGenerated | null {
  const cleanedWords = [
    ...new Set(
      words
        .flatMap((w) => w.split(/[\s-]+/))
        .map((w) => w.toUpperCase().replace(/[^A-Z]/g, ""))
        .filter((w) => w.length > 2 && w.length < 16)
    ),
  ].sort((a, b) => b.length - a.length);

  if (cleanedWords.length === 0) return null;

  const size = Math.max(requestedSize ?? 12, Math.ceil(cleanedWords[0].length * 1.3), 10);
  const grid: string[][] = Array.from({ length: size }, () => Array(size).fill(""));
  const placedWords: WordSearchPlaced[] = [];

  for (const word of cleanedWords) {
    for (let attempt = 0; attempt < 150; attempt++) {
      const dir = WS_DIRECTIONS[Math.floor(Math.random() * WS_DIRECTIONS.length)];
      const r = Math.floor(Math.random() * size);
      const c = Math.floor(Math.random() * size);

      let ok = true;
      for (let i = 0; i < word.length; i++) {
        const nr = r + i * dir.dr;
        const nc = c + i * dir.dc;
        if (nr < 0 || nr >= size || nc < 0 || nc >= size || (grid[nr][nc] !== "" && grid[nr][nc] !== word[i])) {
          ok = false;
          break;
        }
      }

      if (ok) {
        for (let i = 0; i < word.length; i++) {
          grid[r + i * dir.dr][c + i * dir.dc] = word[i];
        }
        placedWords.push({ word, row: r, col: c, direction: dir.name, dr: dir.dr, dc: dir.dc });
        break;
      }
    }
  }

  if (placedWords.length === 0) return null;

  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (grid[r][c] === "") {
        grid[r][c] = alphabet[Math.floor(Math.random() * alphabet.length)];
      }
    }
  }

  return { grid, words: placedWords, size };
}

// 3. WORD SCRAMBLE -----------------------------------------------------------

export interface WordScrambleItem {
  scrambled: string;
  solution: string;
  hint?: string;
}

export function generateWordScramble(words: string[], maxCount = 15): WordScrambleItem[] {
  const cleaned = [
    ...new Set(
      words
        .flatMap((w) => w.split(/[\s,]+/))
        .map((w) => w.toUpperCase().replace(/[^A-Z]/g, ""))
        .filter((w) => w.length > 3 && w.length < 18)
    ),
  ].slice(0, maxCount);

  return cleaned.map((word) => {
    const chars = word.split("");
    let scrambled = word;
    let tries = 0;
    while (scrambled === word && tries < 20) {
      for (let i = chars.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [chars[i], chars[j]] = [chars[j], chars[i]];
      }
      scrambled = chars.join("");
      tries++;
    }
    return { scrambled, solution: word };
  });
}

// 4. MAZE --------------------------------------------------------------------

export interface MazeCell {
  top: boolean;
  right: boolean;
  bottom: boolean;
  left: boolean;
}

export interface MazeGenerated {
  grid: MazeCell[][];
  solutionPath: { row: number; col: number }[];
  width: number;
  height: number;
}

export function generateMaze(width = 12, height = 12): MazeGenerated {
  const w = Math.max(4, Math.min(35, Math.floor(width)));
  const h = Math.max(4, Math.min(35, Math.floor(height)));

  const grid: (MazeCell & { visited: boolean })[][] = Array.from({ length: h }, () =>
    Array.from({ length: w }, () => ({ top: true, right: true, bottom: true, left: true, visited: false }))
  );

  const stack: { row: number; col: number }[] = [{ row: 0, col: 0 }];
  grid[0][0].visited = true;

  while (stack.length > 0) {
    const current = stack.pop()!;
    const { row, col } = current;
    const neighbors: { r: number; c: number; wall: keyof MazeCell; opp: keyof MazeCell }[] = [];

    if (row > 0 && !grid[row - 1][col].visited) neighbors.push({ r: row - 1, c: col, wall: "top", opp: "bottom" });
    if (row < h - 1 && !grid[row + 1][col].visited) neighbors.push({ r: row + 1, c: col, wall: "bottom", opp: "top" });
    if (col > 0 && !grid[row][col - 1].visited) neighbors.push({ r: row, c: col - 1, wall: "left", opp: "right" });
    if (col < w - 1 && !grid[row][col + 1].visited) neighbors.push({ r: row, c: col + 1, wall: "right", opp: "left" });

    if (neighbors.length > 0) {
      stack.push(current);
      const chosen = neighbors[Math.floor(Math.random() * neighbors.length)];
      grid[row][col][chosen.wall] = false;
      grid[chosen.r][chosen.c][chosen.opp] = false;
      grid[chosen.r][chosen.c].visited = true;
      stack.push({ row: chosen.r, col: chosen.c });
    }
  }

  // Remove ~12% of internal walls for interesting loops
  const removals = Math.floor(w * h * 0.12);
  for (let i = 0; i < removals; i++) {
    const r = Math.floor(Math.random() * h);
    const c = Math.floor(Math.random() * w);
    if (Math.random() > 0.5 && c < w - 1) {
      grid[r][c].right = false;
      grid[r][c + 1].left = false;
    } else if (r < h - 1) {
      grid[r][c].bottom = false;
      grid[r + 1][c].top = false;
    }
  }

  // BFS shortest path from (0,0) to (h-1, w-1)
  const seen: boolean[][] = Array.from({ length: h }, () => Array(w).fill(false));
  const queue: { row: number; col: number; path: { row: number; col: number }[] }[] = [
    { row: 0, col: 0, path: [{ row: 0, col: 0 }] },
  ];
  seen[0][0] = true;
  let solutionPath: { row: number; col: number }[] = [];

  while (queue.length > 0) {
    const { row, col, path } = queue.shift()!;
    if (row === h - 1 && col === w - 1) {
      solutionPath = path;
      break;
    }
    const cell = grid[row][col];
    if (!cell.top && row > 0 && !seen[row - 1][col]) {
      seen[row - 1][col] = true;
      queue.push({ row: row - 1, col, path: [...path, { row: row - 1, col }] });
    }
    if (!cell.bottom && row < h - 1 && !seen[row + 1][col]) {
      seen[row + 1][col] = true;
      queue.push({ row: row + 1, col, path: [...path, { row: row + 1, col }] });
    }
    if (!cell.left && col > 0 && !seen[row][col - 1]) {
      seen[row][col - 1] = true;
      queue.push({ row, col: col - 1, path: [...path, { row, col: col - 1 }] });
    }
    if (!cell.right && col < w - 1 && !seen[row][col + 1]) {
      seen[row][col + 1] = true;
      queue.push({ row, col: col + 1, path: [...path, { row, col: col + 1 }] });
    }
  }

  return {
    grid: grid.map((row) => row.map(({ top, right, bottom, left }) => ({ top, right, bottom, left }))),
    solutionPath,
    width: w,
    height: h,
  };
}

