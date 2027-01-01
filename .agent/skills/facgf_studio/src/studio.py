#!/usr/bin/env python3
"""CLI client for The Fun Activity Coloring Guide Factory REST API.

Settings come only from the config `facgf-studio.json`, read through the agent's config skill
(.agent/skills/config/get_config.py):

    {"base_url": "http://127.0.0.1:3150", "agent_key": "", "agent_id": "henry-david"}

The address is not a secret, so with no config the CLI uses the app's default local address.
The agent key only ever comes from the config.

Output: JSON on stdout. Errors: JSON on stderr.
Exit codes: 0 done, 1 the Studio refused (HTTP error) or a local input problem,
2 bad arguments, 3 the Studio is unreachable.
--dry-run prints every write (method, path, body) without sending it; reads still run.
Any text option given as "-" is read from stdin (one per command).
"""

import argparse
import importlib.util
import json
import mimetypes
import os
import shutil
import subprocess
import tempfile
import sys
import urllib.error
import urllib.parse
import urllib.request
import uuid

CONFIG_FILE = "facgf-studio.json"
DEFAULT_BASE_URL = "http://127.0.0.1:3150"
DEFAULT_AGENT_ID = "henry-david"
# The standard config skill is a sibling of this skill: .agent/skills/config/get_config.py
_CONFIG_SKILL = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)),
                                             "..", "..", "config", "get_config.py"))

EXIT_REFUSED, EXIT_USAGE, EXIT_UNREACHABLE = 1, 2, 3
DRY_RUN = False


def read_settings(config_file=CONFIG_FILE):
    """The facgf-studio.json config as a dict ({} if it is not set or not valid JSON)."""
    if not os.path.isfile(_CONFIG_SKILL):
        return {}
    spec = importlib.util.spec_from_file_location("agent_config_skill", _CONFIG_SKILL)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    try:
        return json.loads(module.get(config_file) or "{}") or {}
    except ValueError:
        return {}


_SETTINGS = read_settings()
AGENT_ID = (_SETTINGS.get("agent_id") or "").strip() or DEFAULT_AGENT_ID
AGENT_KEY = (_SETTINGS.get("agent_key") or "").strip()


def fail(code, **info):
    print(json.dumps(info, indent=2), file=sys.stderr)
    sys.exit(code)


_STDIN_USED = False


def text_arg(value):
    """'-' means: read this value from stdin (once per command)."""
    global _STDIN_USED
    if value != "-":
        return value
    if _STDIN_USED:
        fail(EXIT_USAGE, error="Only one option per command can be read from stdin")
    _STDIN_USED = True
    return sys.stdin.read()


def json_arg(value, what="--data"):
    text = text_arg(value)
    try:
        return json.loads(text)
    except ValueError as e:
        fail(EXIT_USAGE, error=f"{what} is not valid JSON", detail=str(e))


DRY_SENT = []


def dry(method, url, body):
    """Record a write instead of sending it; return a stand-in so chained steps can be shown too."""
    DRY_SENT.append({"method": method, "url": url, "body": body})
    return {"dry_run": True, "asset": {"id": "<dry-run-asset>"}, "take": {"id": "<dry-run-take>"}}


def api_headers(extra=None):
    h = {
        "X-Agent-Id": AGENT_ID,
        "X-Client-Source": "api",
    }
    if AGENT_KEY:
        h["X-Agent-Key"] = AGENT_KEY
    if extra:
        h.update(extra)
    return h


def request_json(base_url, method, path, data=None, query=None):
    url = base_url.rstrip("/") + path
    if query:
        qs = urllib.parse.urlencode({k: v for k, v in query.items() if v is not None})
        if qs:
            url += "?" + qs
    body = None
    headers = api_headers()
    if data is not None:
        body = json.dumps(data).encode("utf-8")
        headers["Content-Type"] = "application/json"
    if DRY_RUN and method.upper() != "GET":
        return dry(method.upper(), url, data)
    req = urllib.request.Request(url, data=body, headers=headers, method=method.upper())
    try:
        with urllib.request.urlopen(req, timeout=30) as resp:
            raw = resp.read().decode("utf-8")
            try:
                return json.loads(raw)
            except json.JSONDecodeError:
                return {"text": raw}
    except urllib.error.HTTPError as e:
        fail(EXIT_REFUSED, error=f"HTTP {e.code}", detail=e.read().decode("utf-8", errors="replace"))
    except urllib.error.URLError as e:
        fail(EXIT_UNREACHABLE, error="Studio unreachable", detail=str(e.reason), base_url=base_url)


def upload_multipart(base_url, file_path, fields, path="/api/media", timeout=60):
    boundary = f"----FACGF{uuid.uuid4().hex}"
    chunks = []
    for k, v in fields.items():
        if v is None:
            continue
        chunks.append(f"--{boundary}\r\n".encode())
        chunks.append(f'Content-Disposition: form-data; name="{k}"\r\n\r\n'.encode())
        chunks.append(str(v).encode("utf-8"))
        chunks.append(b"\r\n")

    if not os.path.isfile(file_path):
        fail(EXIT_REFUSED, error="File not found", path=file_path)
    filename = os.path.basename(file_path)
    mime = mimetypes.guess_type(filename)[0] or "application/octet-stream"
    with open(file_path, "rb") as f:
        file_bytes = f.read()

    chunks.append(f"--{boundary}\r\n".encode())
    chunks.append(f'Content-Disposition: form-data; name="file"; filename="{filename}"\r\n'.encode())
    chunks.append(f"Content-Type: {mime}\r\n\r\n".encode())
    chunks.append(file_bytes)
    chunks.append(b"\r\n")
    chunks.append(f"--{boundary}--\r\n".encode())

    body = b"".join(chunks)
    headers = api_headers({"Content-Type": f"multipart/form-data; boundary={boundary}"})
    url = base_url.rstrip("/") + path
    if DRY_RUN:
        return dry("POST", url, {"file": file_path, "bytes": len(file_bytes), "fields": {k: v for k, v in fields.items() if v is not None}})
    req = urllib.request.Request(url, data=body, headers=headers, method="POST")
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            return json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        fail(EXIT_REFUSED, error=f"HTTP {e.code}", detail=e.read().decode("utf-8", errors="replace"))
    except urllib.error.URLError as e:
        fail(EXIT_UNREACHABLE, error="Studio unreachable", detail=str(e.reason), base_url=base_url)


def download_binary(base_url, path, out_path, query=None):
    """GET a binary endpoint and save it to out_path. Returns bytes written."""
    url = base_url.rstrip("/") + path
    if query:
        url += "?" + urllib.parse.urlencode(query)
    req = urllib.request.Request(url, headers=api_headers(), method="GET")
    try:
        with urllib.request.urlopen(req, timeout=300) as resp:
            data = resp.read()
    except urllib.error.HTTPError as e:
        fail(EXIT_REFUSED, error=f"HTTP {e.code}", detail=e.read().decode("utf-8", errors="replace"))
    except urllib.error.URLError as e:
        fail(EXIT_UNREACHABLE, error="Studio unreachable", detail=str(e.reason), base_url=base_url)
    if DRY_RUN:
        return len(data)  # a download writes only a local file; in a dry run it is not saved
    os.makedirs(os.path.dirname(os.path.abspath(out_path)), exist_ok=True)
    with open(out_path, "wb") as f:
        f.write(data)
    return len(data)


# Recipe files written by the comfyui skill (<output>.recipe.json) use neutral keys.
# Map them onto the Studio's asset provenance fields.
RECIPE_PARAM_KEYS = ("generator", "workflow", "fields", "inputs", "label", "prompt_id", "server", "submitted_at", "collected_at")


def recipe_fields(recipe_path):
    with open(recipe_path, "r", encoding="utf-8") as f:
        r = json.load(f)
    params = {k: r[k] for k in RECIPE_PARAM_KEYS if r.get(k) is not None}
    return {
        "sourceType": "generated",
        "generatorModel": r.get("model") or r.get("workflow"),
        "prompt": r.get("prompt"),
        "negativePrompt": r.get("negative_prompt"),
        "seed": None if r.get("seed") is None else str(r.get("seed")),
        "paramsJson": json.dumps(params) if params else None,
    }


def find_chrome():
    """Chrome / Edge / Chromium for headless 'print to PDF'. `chrome_path` in the config overrides."""
    configured = (_SETTINGS.get("chrome_path") or "").strip()
    if configured:
        return configured
    candidates = [
        r"C:\Program Files\Google\Chrome\Application\chrome.exe",
        r"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe",
        r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
        "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
        "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
    ]
    for c in candidates:
        if os.path.isfile(c):
            return c
    for name in ("google-chrome", "chromium", "chromium-browser", "microsoft-edge", "chrome"):
        found = shutil.which(name)
        if found:
            return found
    return None


def save_pdf(base_url, args):
    """Print the book (or its KDP cover) to PDF with headless Chrome: page size comes from the page's CSS @page."""
    path = f"/api/books/{args.book_id}/cover" if args.cover else f"/api/books/{args.book_id}/print"
    url = base_url.rstrip("/") + path + (f"?pages={args.pages}" if args.cover and args.pages else "")
    chrome = find_chrome()
    if not chrome:
        fail(EXIT_REFUSED, error="Chrome, Edge or Chromium not found (set chrome_path in the facgf-studio.json config)")
    out = os.path.abspath(args.out)
    if DRY_RUN:
        return {"dry_run": True, "would_print": url, "to": out}
    os.makedirs(os.path.dirname(out), exist_ok=True)
    profile = tempfile.mkdtemp(prefix="facgf-pdf-")
    try:
        subprocess.run([chrome, "--headless=new", "--disable-gpu", "--no-pdf-header-footer", f"--user-data-dir={profile}",
                        "--virtual-time-budget=30000", "--run-all-compositor-stages-before-draw",
                        f"--print-to-pdf={out}", url], check=False, capture_output=True, timeout=300)
    finally:
        shutil.rmtree(profile, ignore_errors=True)
    if not os.path.isfile(out) or os.path.getsize(out) == 0:
        fail(EXIT_REFUSED, error="Chrome did not produce a PDF", url=url)
    result = {"saved": out, "bytes": os.path.getsize(out), "source": url}
    if args.cover:
        # Chrome rounds page sizes to 1/60in; KDP wants the exact calculated size. Trim the page box to it.
        spec = request_json(base_url, "GET", f"/api/books/{args.book_id}/cover",
                            query={"format": "json", "pages": args.pages})["cover"]
        result["kdp_size_in"] = [spec["widthIn"], spec["heightIn"]]
        try:
            from pypdf import PdfReader, PdfWriter
        except ImportError:
            result["warning"] = "pypdf not installed: PDF page is rounded up to 1/60in, not trimmed to the exact KDP size"
            return result
        reader = PdfReader(out)
        writer = PdfWriter()
        for page in reader.pages:
            w, h = spec["widthIn"] * 72, spec["heightIn"] * 72
            top = float(page.mediabox.top)
            for box in (page.mediabox, page.cropbox):
                box.lower_left = (0, top - h)
                box.upper_right = (w, top)
            writer.add_page(page)
        with open(out, "wb") as f:
            writer.write(f)
        result["bytes"] = os.path.getsize(out)
    return result


def main():
    parser = argparse.ArgumentParser(
        description="Book Factory REST CLI. Exit codes: 0 done, 1 refused/input problem, 2 bad arguments, 3 Studio unreachable.")
    parser.add_argument("--base-url", default=(_SETTINGS.get("base_url") or "").strip() or DEFAULT_BASE_URL,
                        help="Studio address (default: base_url in the facgf-studio.json config)")
    parser.add_argument("--dry-run", action="store_true", help="print every write without sending it; reads still run")
    sub = parser.add_subparsers(dest="cmd", required=True)

    sub.add_parser("health")
    sub.add_parser("help")
    sub.add_parser("openapi")
    sub.add_parser("projects")

    p_inbox = sub.add_parser("inbox")
    p_inbox.add_argument("--project")
    p_inbox.add_argument("--book")

    p_pc = sub.add_parser("project-create")
    p_pc.add_argument("--title", required=True)
    p_pc.add_argument("--description")

    p_p = sub.add_parser("project")
    p_p.add_argument("project_id")

    p_per = sub.add_parser("persona-create")
    p_per.add_argument("project_id")
    p_per.add_argument("--name", required=True)
    p_per.add_argument("--character", required=True)
    p_per.add_argument("--description")
    p_per.add_argument("--constitution")
    p_per.add_argument("--website")

    p_bc = sub.add_parser("book-create")
    p_bc.add_argument("project_id")
    p_bc.add_argument("--title", required=True)
    p_bc.add_argument("--subtitle")
    p_bc.add_argument("--theme")
    p_bc.add_argument("--size", default="letter")
    p_bc.add_argument("--type", default="coloring_activity")
    p_bc.add_argument("--layout", default="spread_text_left")

    p_b = sub.add_parser("book")
    p_b.add_argument("book_id")

    p_pa = sub.add_parser("page-add")
    p_pa.add_argument("book_id")
    p_pa.add_argument("--section", default="chapter")
    p_pa.add_argument("--type", default="chapter")
    p_pa.add_argument("--title", required=True)
    p_pa.add_argument("--subtitle")
    p_pa.add_argument("--body")
    p_pa.add_argument("--quote")
    p_pa.add_argument("--layout")
    p_pa.add_argument("--status", default="ready_for_review")
    p_pa.add_argument("--data")

    p_pu = sub.add_parser("page-update")
    p_pu.add_argument("page_id")
    p_pu.add_argument("--title")
    p_pu.add_argument("--body")
    p_pu.add_argument("--quote")
    p_pu.add_argument("--status")
    p_pu.add_argument("--layout")

    p_pz = sub.add_parser("puzzle-generate")
    p_pz.add_argument("page_id")
    p_pz.add_argument("--data", help="JSON payload for puzzle generator")
    p_pz.add_argument("--data-file", help="Path to JSON file for puzzle generator (- for stdin)")

    p_up = sub.add_parser("upload")
    p_up.add_argument("file_path")
    p_up.add_argument("--project")
    p_up.add_argument("--recipe", help="Recipe JSON (e.g. <output>.recipe.json from the comfyui skill); default: <file>.recipe.json if present")
    p_up.add_argument("--no-recipe", action="store_true", help="Ignore a <file>.recipe.json sidecar")
    p_up.add_argument("--source-type", help="generated | uploaded (default: generated with a recipe, else uploaded)")
    p_up.add_argument("--model")
    p_up.add_argument("--prompt")
    p_up.add_argument("--negative-prompt")
    p_up.add_argument("--seed")
    p_up.add_argument("--input-assets", help="Comma-separated Studio asset ids used as inputs (provenance)")
    p_up.add_argument("--name")
    p_up.add_argument("--tags", help="Comma-separated tags")
    p_up.add_argument("--notes")
    p_up.add_argument("--font", action="store_true", help="Upload a font file (.ttf/.otf/.woff/.woff2) instead of an image")
    p_up.add_argument("--stage-page", help="Also stage the uploaded asset on this page as a take")
    p_up.add_argument("--slot", default="main", help="(with --stage-page) image slot")
    p_up.add_argument("--label", help="(with --stage-page) take label")
    p_up.add_argument("--active", action="store_true", help="(with --stage-page) make it the active take")

    font_roles = ["coverTitle", "coverSubTitle", "coverBylines", "frontMatterTitle", "heading", "chapterImageTitle",
                  "backMatterTitle", "body", "quote", "footer", "activityTitle", "puzzleGrid", "tocTitle", "tocEntry"]
    p_bf = sub.add_parser("book-font", help="Set the font of one or more text roles in a book")
    p_bf.add_argument("book_id")
    p_bf.add_argument("--role", action="append", required=True, choices=font_roles + ["titles", "all"],
                      help="Text role (repeatable); 'titles' = every title role, 'all' = every role")
    src = p_bf.add_mutually_exclusive_group()
    src.add_argument("--asset", help="Uploaded font asset id (from 'upload --font')")
    src.add_argument("--google", help="Google Font family name")
    p_bf.add_argument("--size", type=float, help="Size in pt")
    p_bf.add_argument("--weight", type=int)

    p_ie = sub.add_parser("image-edit")
    p_ie.add_argument("asset_id")
    p_ie.add_argument("--rotate", type=int, choices=[0, 90, 180, 270])
    p_ie.add_argument("--flip-h", action="store_true")
    p_ie.add_argument("--flip-v", action="store_true")
    p_ie.add_argument("--brightness", type=float, help="0.2-2.5")
    p_ie.add_argument("--contrast", type=float, help="0.2-3.0")
    p_ie.add_argument("--saturation", type=float, help="0-2.5")
    p_ie.add_argument("--clean-edges", action="store_true")
    p_ie.add_argument("--trim-and-square", action="store_true")
    p_ie.add_argument("--crop", help="left,top,width,height in pixels")
    p_ie.add_argument("--grayscale", action="store_true", help="Print prep: drop colour")
    p_ie.add_argument("--whiten", type=int, help="Print prep: 200-254, this light or lighter becomes pure white")
    p_ie.add_argument("--upscale-to", type=int, help="Print prep: long edge in px (enlarges toward 300 DPI)")
    p_ie.add_argument("--stage-page", help="Stage the edited image on this page as a take")
    p_ie.add_argument("--slot", default="main")
    p_ie.add_argument("--label")
    p_ie.add_argument("--inactive", action="store_true", help="(with --stage-page) do not make it the active take")

    p_ad = sub.add_parser("asset-download")
    p_ad.add_argument("asset_id")
    p_ad.add_argument("--out", required=True, help="File path to save to")

    p_im = sub.add_parser("import")
    p_im.add_argument("project_id")
    p_im.add_argument("--file", required=True, help="Backup .zip (restores everything) or .json")

    p_ex = sub.add_parser("export")
    p_ex.add_argument("book_id")
    p_ex.add_argument("--format", choices=["json", "zip"], default="zip")
    p_ex.add_argument("--out", required=True, help="File path to save to")

    p_st = sub.add_parser("stage")
    p_st.add_argument("page_id")
    p_st.add_argument("--asset", required=True)
    p_st.add_argument("--slot", default="main")
    p_st.add_argument("--label")
    p_st.add_argument("--active", action="store_true")

    p_cm = sub.add_parser("comment")
    p_cm.add_argument("--project")
    p_cm.add_argument("--book")
    p_cm.add_argument("--page")
    p_cm.add_argument("--text", required=True)
    p_cm.add_argument("--resolved", action="store_true")

    p_res = sub.add_parser("resolve")
    p_res.add_argument("comment_id")

    p_reo = sub.add_parser("reopen")
    p_reo.add_argument("comment_id")

    p_pr = sub.add_parser("print-html")
    p_pr.add_argument("book_id")
    p_pr.add_argument("--out")

    p_pf = sub.add_parser("preflight", help="KDP checks: page count, margins, image DPI/colour/grey boxes, answers, approval")
    p_pf.add_argument("book_id")
    p_pf.add_argument("--dpi", type=int, help="Target DPI (default 300)")
    p_pf.add_argument("--images", action="store_true", help="Also list every placed image with its DPI")

    p_pp = sub.add_parser("print-prep", help="Make low-res / colour / grey-box images print-ready (new active takes)")
    p_pp.add_argument("book_id")
    p_pp.add_argument("--plan", action="store_true", help="Only list what would change")
    p_pp.add_argument("--dpi", type=int)
    p_pp.add_argument("--whiten", type=int, help="200-254 (default 245)")
    p_pp.add_argument("--keep-colour", action="store_true")
    p_pp.add_argument("--page", action="append", help="Only this page (repeatable)")

    p_cv = sub.add_parser("cover", help="KDP full-wrap cover (back + spine + front)")
    p_cv.add_argument("book_id")
    p_cv.add_argument("--pages", type=int, help="Interior page count (default: from the print layout)")
    p_cv.add_argument("--guides", action="store_true", help="Show trim/spine/safe/barcode guides (not for upload)")
    p_cv.add_argument("--out", help="Save the cover HTML here (without --out: print the dimensions)")

    p_pdf = sub.add_parser("pdf", help="Save the print interior (or --cover) as a PDF with local Chrome/Edge")
    p_pdf.add_argument("book_id")
    p_pdf.add_argument("--out", required=True)
    p_pdf.add_argument("--cover", action="store_true")
    p_pdf.add_argument("--pages", type=int, help="(with --cover) interior page count")

    p_call = sub.add_parser("call")
    p_call.add_argument("method")
    p_call.add_argument("path")
    p_call.add_argument("--data", help="JSON body (- for stdin)")

    args = parser.parse_args()
    global DRY_RUN
    DRY_RUN = args.dry_run
    base = args.base_url
    for opt in ("description", "constitution", "body", "quote", "text", "notes", "prompt", "data"):
        if hasattr(args, opt) and opt != "data":
            setattr(args, opt, text_arg(getattr(args, opt)))

    if args.cmd == "health":
        out = request_json(base, "GET", "/api/health")
    elif args.cmd == "help":
        out = request_json(base, "GET", "/api/help")
    elif args.cmd == "openapi":
        out = request_json(base, "GET", "/api/openapi.json")
    elif args.cmd == "projects":
        out = request_json(base, "GET", "/api/projects")
    elif args.cmd == "inbox":
        out = request_json(base, "GET", "/api/inbox", query={"projectId": args.project, "bookId": args.book})
    elif args.cmd == "project-create":
        out = request_json(base, "POST", "/api/projects", {"title": args.title, "description": args.description})
    elif args.cmd == "project":
        out = request_json(base, "GET", f"/api/projects/{args.project_id}")
    elif args.cmd == "persona-create":
        out = request_json(
            base,
            "POST",
            f"/api/projects/{args.project_id}/personas",
            {
                "name": args.name,
                "characterName": args.character,
                "characterDescription": args.description,
                "constitution": args.constitution,
                "website": args.website,
                "isActive": True,
            },
        )
    elif args.cmd == "book-create":
        out = request_json(
            base,
            "POST",
            f"/api/projects/{args.project_id}/books",
            {
                "title": args.title,
                "subTitle": args.subtitle,
                "theme": args.theme,
                "bookSize": args.size,
                "bookType": args.type,
                "defaultLayout": args.layout,
            },
        )
    elif args.cmd == "book":
        out = request_json(base, "GET", f"/api/books/{args.book_id}")
    elif args.cmd == "page-add":
        payload = {
            "section": args.section,
            "pageType": args.type,
            "title": args.title,
            "subTitle": args.subtitle,
            "bodyText": args.body,
            "characterQuote": args.quote,
            "layout": args.layout,
            "status": args.status,
        }
        if args.data:
            payload["data"] = json_arg(args.data)
        out = request_json(base, "POST", f"/api/books/{args.book_id}/pages", {k: v for k, v in payload.items() if v is not None})
    elif args.cmd == "page-update":
        payload = {k: v for k, v in {"title": args.title, "bodyText": args.body, "characterQuote": args.quote, "status": args.status, "layout": args.layout}.items() if v is not None}
        out = request_json(base, "PATCH", f"/api/pages/{args.page_id}", payload)
    elif args.cmd == "puzzle-generate":
        if args.data_file and args.data_file != "-":
            with open(args.data_file, "r", encoding="utf-8") as f:
                pz_payload = json.load(f)
        else:
            pz_payload = json_arg("-" if args.data_file == "-" else (args.data or "{}"))
        out = request_json(base, "POST", f"/api/pages/{args.page_id}/puzzle/generate", pz_payload)
    elif args.cmd == "upload":
        fields = {}
        recipe_path = args.recipe or (None if args.no_recipe else args.file_path + ".recipe.json")
        if recipe_path and os.path.isfile(recipe_path):
            fields.update(recipe_fields(recipe_path))
        elif args.recipe:
            fail(EXIT_REFUSED, error="Recipe file not found", path=args.recipe)
        explicit = {
            "projectId": args.project,
            "sourceType": args.source_type,
            "generatorModel": args.model,
            "prompt": args.prompt,
            "negativePrompt": args.negative_prompt,
            "seed": args.seed,
            "name": args.name,
            "tags": args.tags,
            "notes": args.notes,
            "inputAssetIds": json.dumps([a.strip() for a in args.input_assets.split(",") if a.strip()]) if args.input_assets else None,
        }
        fields.update({k: v for k, v in explicit.items() if v is not None})
        fields.setdefault("sourceType", "uploaded")
        if args.font:
            fields["mediaType"] = "font"
            fields["sourceType"] = "uploaded"
        out = upload_multipart(base, args.file_path, fields)
        if args.stage_page:
            take = request_json(
                base,
                "POST",
                f"/api/pages/{args.stage_page}/takes",
                {"assetId": out["asset"]["id"], "slot": args.slot, "label": args.label, "isActive": args.active},
            )
            out = {"asset": out["asset"], "take": take.get("take", take)}
    elif args.cmd == "book-font":
        titles = ["coverTitle", "frontMatterTitle", "heading", "chapterImageTitle", "backMatterTitle", "activityTitle", "tocTitle"]
        roles = []
        for r in args.role:
            roles += font_roles if r == "all" else titles if r == "titles" else [r]
        patch = {"assetId": args.asset, "family": args.google, "source": "google" if args.google else None,
                 "sizePt": args.size, "weight": args.weight}
        patch = {k: v for k, v in patch.items() if v is not None}
        if not patch:
            fail(EXIT_USAGE, error="Give --asset, --google, --size or --weight")
        res = request_json(base, "PATCH", f"/api/books/{args.book_id}", {"fontRoles": {r: patch for r in dict.fromkeys(roles)}})
        fonts = {} if DRY_RUN else json.loads(res["book"].get("fontsJson") or "{}")
        out = {"bookId": args.book_id, "roles": {r: fonts.get(r) for r in dict.fromkeys(roles)}}
    elif args.cmd == "image-edit":
        payload = {
            "rotate": args.rotate,
            "flipH": args.flip_h or None,
            "flipV": args.flip_v or None,
            "brightness": args.brightness,
            "contrast": args.contrast,
            "saturation": args.saturation,
            "cleanEdges": args.clean_edges or None,
            "trimAndSquare": args.trim_and_square or None,
            "grayscale": args.grayscale or None,
            "whiten": args.whiten,
            "upscaleTo": args.upscale_to,
            "stageOnPageId": args.stage_page,
            "slot": args.slot,
            "label": args.label,
            "setActive": not args.inactive,
        }
        if args.crop:
            left, top, width, height = (float(x) for x in args.crop.split(","))
            payload["crop"] = {"left": left, "top": top, "width": width, "height": height}
        out = request_json(base, "POST", f"/api/media/{args.asset_id}/edit", {k: v for k, v in payload.items() if v is not None})
    elif args.cmd == "asset-download":
        n = download_binary(base, f"/api/media/{args.asset_id}/file", args.out)
        out = {"saved": args.out, "bytes": n}
    elif args.cmd == "import":
        out = upload_multipart(base, args.file, {}, path=f"/api/projects/{args.project_id}/books/import", timeout=600)
        if isinstance(out.get("book"), dict):
            out["book"] = {k: out["book"].get(k) for k in ("id", "title", "projectId", "status")}
    elif args.cmd == "export":
        n = download_binary(base, f"/api/books/{args.book_id}/export", args.out, {"format": args.format})
        out = {"saved": args.out, "format": args.format, "bytes": n}
    elif args.cmd == "stage":
        out = request_json(
            base,
            "POST",
            f"/api/pages/{args.page_id}/takes",
            {"assetId": args.asset, "slot": args.slot, "label": args.label, "isActive": args.active},
        )
    elif args.cmd == "comment":
        payload = {"content": args.text, "resolved": args.resolved}
        if args.project:
            payload["projectId"] = args.project
        if args.book:
            payload["bookId"] = args.book
        if args.page:
            payload["pageId"] = args.page
        out = request_json(base, "POST", "/api/comments", payload)
    elif args.cmd == "resolve":
        out = request_json(base, "PATCH", f"/api/comments/{args.comment_id}", {"resolved": True})
    elif args.cmd == "reopen":
        out = request_json(base, "PATCH", f"/api/comments/{args.comment_id}", {"resolved": False})
    elif args.cmd == "print-html":
        out = request_json(base, "GET", f"/api/books/{args.book_id}/print")
        if args.out and "text" in out and not DRY_RUN:
            with open(args.out, "w", encoding="utf-8") as f:
                f.write(out["text"])
            out = {"saved": args.out, "bytes": len(out["text"])}
    elif args.cmd == "preflight":
        out = request_json(base, "GET", f"/api/books/{args.book_id}/preflight", query={"dpi": args.dpi})
        if not args.images:
            out.pop("images", None)
    elif args.cmd == "print-prep":
        payload = {"dpi": args.dpi, "whiten": args.whiten, "grayscale": False if args.keep_colour else None,
                   "pageIds": args.page, "dryRun": args.plan or None}
        out = request_json(base, "POST", f"/api/books/{args.book_id}/print-prep", {k: v for k, v in payload.items() if v is not None})
    elif args.cmd == "cover":
        q = {"pages": args.pages, "guides": "1" if args.guides else None}
        if args.out:
            n = download_binary(base, f"/api/books/{args.book_id}/cover", args.out, {k: v for k, v in q.items() if v})
            out = {"saved": args.out, "bytes": n}
        else:
            out = request_json(base, "GET", f"/api/books/{args.book_id}/cover", query={**q, "format": "json"})
    elif args.cmd == "pdf":
        out = save_pdf(base, args)
    elif args.cmd == "call":
        payload = json_arg(args.data) if args.data else None
        out = request_json(base, args.method, args.path, payload)
    else:
        fail(EXIT_USAGE, error="Unknown command")

    if DRY_RUN:
        out = {"dry_run": True, "would_send": DRY_SENT}
    print(json.dumps(out, indent=2))


if __name__ == "__main__":
    main()
