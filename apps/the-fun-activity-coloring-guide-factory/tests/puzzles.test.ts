import { describe, expect, it } from "vitest";
import { generateCrossword, generateMaze, generateWordScramble, generateWordSearch } from "@/server/puzzles";

describe("Deterministic Puzzle Generators", () => {
  it("generates a valid crossword with clues and cropped grid", () => {
    const cw = generateCrossword([
      { word: "BIGFOOT", clue: "Forest giant" },
      { word: "FOREST", clue: "Dense woods" },
      { word: "TRACKS", clue: "Footprints in mud" },
      { word: "OREGON", clue: "Pacific NW state" },
    ]);
    expect(cw).not.toBeNull();
    expect(cw!.width).toBeGreaterThan(3);
    expect(cw!.height).toBeGreaterThan(3);
    expect(cw!.clues.length).toBeGreaterThanOrEqual(2);
    expect(cw!.clues[0].clue.length).toBeGreaterThan(0);
  });

  it("generates a word search placing words in an uppercase grid", () => {
    const ws = generateWordSearch(["BIGFOOT", "CASCADES", "YETI", "SASQUATCH"], 14);
    expect(ws).not.toBeNull();
    expect(ws!.size).toBe(14);
    expect(ws!.grid.length).toBe(14);
    expect(ws!.words.length).toBeGreaterThanOrEqual(3);
  });

  it("generates word scrambles where scrambled differs from solution", () => {
    const scr = generateWordScramble(["BIGFOOT", "CASCADES", "CRYPTID"], 10);
    expect(scr.length).toBe(3);
    for (const item of scr) {
      expect(item.scrambled.length).toBe(item.solution.length);
      expect(item.scrambled).not.toBe(item.solution);
    }
  });

  it("generates a solvable maze with BFS solution path from start to finish", () => {
    const maze = generateMaze(8, 8);
    expect(maze.width).toBe(8);
    expect(maze.height).toBe(8);
    expect(maze.solutionPath.length).toBeGreaterThan(8);
    expect(maze.solutionPath[0]).toEqual({ row: 0, col: 0 });
    expect(maze.solutionPath[maze.solutionPath.length - 1]).toEqual({ row: 7, col: 7 });
  });
});

