# Book Craft & Production Standards

## Supported Book Types
The Book Factory is a flexible book frame—not limited to one template:
1. **Coloring & Activity Books:** Classic themed entries + quotes + B&W line-art coloring spreads + puzzle suites.
2. **Illustrated Guides & Atlases:** e.g., *Bigfoot Across America* (50 state chapters with sighting summaries on left + illustrated state sighting maps on right).
3. **All-Puzzle / Activity Books:** Crosswords, Word Searches, Word Scrambles, Mazes, Quizzes, Draw by Grid, Dots & Boxes, and Notebook pages.
4. **All-Text / Narrative / History Books:** `single_text` layouts with crisp typography, TOC, and optional front/back matter.

## KDP Print & Typography Standards
- Supported KDP sizes: `letter` (8.5×11), `trade` (6×9), `novel` (5×8), `digest` (5.5×8.5), `a4`, `landscape` (8.25×6), `square` (8.25×8.25).
- Always keep `alternatingGutters: true` for print books (inside gutter ≥ 0.75 in for thick books, outside margin ≥ 0.5 in).
- Print output is pixel-perfect HTML (`GET /api/books/:bookId/print`) designed for crisp Chrome/Edge **Print → Save as PDF**.

## Coloring Art & ComfyUI Model Selection
When generating images with the `comfyui` skill (`generate.py`; run `model_check.py` to see what the server can run):
- **Coloring pages:** Enforce bold, clean black-and-white line art on pure white background, no gray shading/washes, closed shapes easy to color.
- **Kromoss Turbo:** Best for precision layouts, maps, and legible on-page labels/text.
- **MiniMax H3 Image:** Best for multi-reference character consistency across spreads (pass Project Persona reference sheets).
- **Qwen Image 2.1:** Strong general illustration & prompt fidelity.
- **FLUX.1 Schnell:** Rapid draft concepts (<5s) during Pilot Spread exploration.
- Always upload generated images with full provenance: `studio.py upload <output>` reads the `<output>.recipe.json` the comfyui skill writes (model, prompt, seed, workflow, inputs). Add `--input-assets <ids>` when Studio references (e.g. persona sheets, fetched with `asset-download`) were used as inputs.

