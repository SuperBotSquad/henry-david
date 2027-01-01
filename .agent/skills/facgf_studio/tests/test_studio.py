"""Tests for the facgf_studio CLI.

Each test builds a throwaway agent root (this skill + the config skill, and a config folder),
starts a tiny fake Studio on a free local port, and runs the CLI as a subprocess against it.
Nothing touches the real app, the real config folder or the network.

    python -m pytest .agent/skills/facgf_studio/tests -q
"""

import json
import shutil
import subprocess
import sys
import threading
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path

import pytest

SKILLS = Path(__file__).resolve().parents[2]


class FakeStudio(BaseHTTPRequestHandler):
    calls = []

    def _answer(self):
        length = int(self.headers.get("Content-Length") or 0)
        body = self.rfile.read(length) if length else b""
        FakeStudio.calls.append({
            "method": self.command, "path": self.path, "body": body,
            "agent_id": self.headers.get("X-Agent-Id"), "agent_key": self.headers.get("X-Agent-Key"),
        })
        if self.path.startswith("/api/missing"):
            self.send_response(404)
            self.end_headers()
            self.wfile.write(b'{"error":"not found"}')
            return
        if self.path == "/api/media":
            payload = {"asset": {"id": "a1"}}
        elif self.path.endswith("/takes"):
            payload = {"take": {"id": "t1"}}
        else:
            payload = {"ok": True, "path": self.path}
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.end_headers()
        self.wfile.write(json.dumps(payload).encode())

    do_GET = do_POST = do_PATCH = do_DELETE = _answer

    def log_message(self, *args):
        pass


@pytest.fixture
def studio():
    FakeStudio.calls = []
    server = HTTPServer(("127.0.0.1", 0), FakeStudio)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    yield f"http://127.0.0.1:{server.server_port}"
    server.shutdown()


@pytest.fixture
def root(tmp_path):
    r = tmp_path / "agentroot"
    for name in ("facgf_studio", "config"):
        shutil.copytree(SKILLS / name, r / ".agent" / "skills" / name,
                        ignore=shutil.ignore_patterns("__pycache__", "tests"))
    (r / "config").mkdir()
    return r


def write_config(root, **settings):
    (root / "config" / "facgf-studio.json").write_text(json.dumps(settings), encoding="utf-8")


def run(root, *args, stdin=None):
    cli = root / ".agent" / "skills" / "facgf_studio" / "src" / "studio.py"
    return subprocess.run([sys.executable, str(cli), *args], input=stdin, capture_output=True,
                          text=True, cwd=root, timeout=60)


def test_settings_come_from_the_config(root, studio):
    write_config(root, base_url=studio, agent_key="k-123", agent_id="henry-david")
    r = run(root, "health")
    assert r.returncode == 0, r.stderr
    call = FakeStudio.calls[-1]
    assert call["path"] == "/api/health"
    assert call["agent_id"] == "henry-david" and call["agent_key"] == "k-123"


def test_no_config_uses_the_default_address(root):
    r = run(root, "--dry-run", "page-update", "p1", "--status", "ready_for_review")
    assert r.returncode == 0, r.stderr
    sent = json.loads(r.stdout)["would_send"][0]
    assert sent["url"] == "http://127.0.0.1:3150/api/pages/p1"


def test_dry_run_sends_no_write(root, studio):
    write_config(root, base_url=studio)
    r = run(root, "--dry-run", "call", "POST", "/api/projects", "--data", '{"title":"T"}')
    assert r.returncode == 0, r.stderr
    out = json.loads(r.stdout)
    assert out["dry_run"] is True and out["would_send"][0]["body"] == {"title": "T"}
    assert FakeStudio.calls == []


def test_dry_run_upload_and_stage_show_both_steps(root, studio, tmp_path):
    write_config(root, base_url=studio)
    img = tmp_path / "x.png"
    img.write_bytes(b"\x89PNG fake")
    r = run(root, "--dry-run", "upload", str(img), "--project", "pr1", "--stage-page", "pg1")
    assert r.returncode == 0, r.stderr
    sent = json.loads(r.stdout)["would_send"]
    assert [s["url"].split(studio)[1] for s in sent] == ["/api/media", "/api/pages/pg1/takes"]
    assert FakeStudio.calls == []


def test_body_from_stdin(root, studio):
    write_config(root, base_url=studio)
    r = run(root, "page-update", "p1", "--body", "-", stdin="Line one\nLine two\n")
    assert r.returncode == 0, r.stderr
    assert json.loads(FakeStudio.calls[-1]["body"]) == {"bodyText": "Line one\nLine two\n"}


def test_upload_reads_the_recipe(root, studio, tmp_path):
    write_config(root, base_url=studio)
    img = tmp_path / "out.png"
    img.write_bytes(b"\x89PNG fake")
    (tmp_path / "out.png.recipe.json").write_text(json.dumps(
        {"model": "flux_schnell", "prompt": "an owl", "seed": 7}), encoding="utf-8")
    r = run(root, "upload", str(img), "--project", "pr1")
    assert r.returncode == 0, r.stderr
    body = FakeStudio.calls[-1]["body"]
    assert b"flux_schnell" in body and b"an owl" in body and b'name="seed"' in body


def test_exit_codes(root, studio, tmp_path):
    write_config(root, base_url=studio)
    assert run(root, "call", "GET", "/api/missing").returncode == 1                  # refused
    assert run(root, "upload", str(tmp_path / "nope.png")).returncode == 1          # local input
    assert run(root, "page-add", "b1").returncode == 2                              # bad arguments
    assert run(root, "call", "POST", "/x", "--data", "{not json").returncode == 2   # bad JSON
    write_config(root, base_url="http://127.0.0.1:9")
    r = run(root, "health")
    assert r.returncode == 3 and "unreachable" in r.stderr                           # unreachable
