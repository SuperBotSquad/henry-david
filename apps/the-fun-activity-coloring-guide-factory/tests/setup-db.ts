/**
 * Vitest global setup: the API tests write real rows and files, so they run against their own
 * throwaway database (prisma/test.db) and storage folder (.test-storage/), never the studio's
 * real data. Both are created fresh for each run and removed afterwards.
 */
import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

export const TEST_DATABASE_URL = "file:./test.db";
export const TEST_STORAGE_DIR = "./.test-storage";

const root = path.resolve(__dirname, "..");
const dbFile = path.join(root, "prisma", "test.db");
const storageDir = path.join(root, ".test-storage");

function clean() {
  for (const f of [dbFile, `${dbFile}-journal`]) {
    try {
      fs.rmSync(f, { force: true });
    } catch {
      // locked on Windows right after a run; the next run's db push resets it anyway
    }
  }
  fs.rmSync(storageDir, { recursive: true, force: true });
}

export default function setup() {
  clean();
  execSync("npx prisma db push --skip-generate --accept-data-loss", {
    cwd: root,
    env: { ...process.env, DATABASE_URL: TEST_DATABASE_URL },
    stdio: "ignore",
  });
  return clean;
}
