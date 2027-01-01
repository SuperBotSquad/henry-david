# config/

Settings and keys for this install. Edit the values in these files; do not rename them. Never share or commit this folder once it holds your keys.

| File | Needed? | Used by | What goes in it |
|---|---|---|---|
| `henry-david-passphrase.txt` | Yes | agent rules | A phrase you choose. Henry may only change his own skills, workflows or identity when you give him this phrase. Change it from the default. |
| `facgf-studio.json` | Optional | `facgf_studio` skill | `base_url`: the book studio's address (the default is the app's own). `agent_key`: only if you start the app with agent keys switched on. `agent_id`: the name Henry's work is recorded under. `chrome_path`: only if Chrome or Edge is not found automatically for PDF printing. |
| `comfyui.json` | For artwork | `comfyui` skill | `base_url`: the address of your ComfyUI server |

Config names are full file names, extension included.

Skills read these through the config skill. The agent never opens this folder directly.

The bundled config skill is a starter: plain files, not encrypted. For real secrets on a shared machine, install a locking or vault-backed config skill with the same commands.
