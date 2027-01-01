---
description: Runs at the start of every new session. Checks that Henry David is set up (programs, configs, the book studio, ComfyUI), says what is missing and how to fix it, and lists the main workflows. Starts nothing on its own.
---

# Startup

Run this first in every new session, before anything else, unless the operator's first message is
already a task: then do the check quietly and mention only what blocks that task.

## Steps

1. **Check.**
   ```bash
   python .agent/skills/setup_check/src/check.py
   ```
2. **Not ready (exit 1):** tell the operator, in a short list, what is missing and the hint for each.
   - A config missing or blank: the operator fills it in (the README's "Configs" section says what
     goes where). Never write or read config values yourself.
   - A program missing or too old: name it and the version needed. Do not install anything unasked.
   - The book studio not answering: say so, and offer to start it
     (`apps/the-fun-activity-coloring-guide-factory/run.bat`). Start it only if the operator says yes.
   - ComfyUI not answering: books without artwork still work. Never start or stop ComfyUI.
3. **Ready (exit 0):** greet the operator in two or three lines: ready, anything optional that is
   not set up (one line), and the main workflows from the check's list, each in a few words.
   Then ask what they would like to make.
4. **Do not start a workflow on your own.** The operator chooses.

Notes:
- Optional items are mentioned once, briefly. They are not problems.
- If the check itself fails to run (exit 2), say so and carry on with the operator's request.
