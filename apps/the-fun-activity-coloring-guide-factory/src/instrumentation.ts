/** Runs once when the studio server starts. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  try {
    const { migrateRetiredPages } = await import("./server/migrations");
    const n = await migrateRetiredPages();
    if (n > 0) console.log(`Book Factory: converted ${n} page(s) of a retired type (e.g. Copyright Page -> Plain Page).`);
  } catch (e) {
    console.error("Book Factory: page type migration skipped:", (e as Error).message);
  }
}
