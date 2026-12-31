"""Build an isolated, unlisted Workers Static Assets preview from the audited release.
No credentials are read during assembly. No live HTML, manifest, DNS, or Pages changes.
See README for explicit free-plan opt-in and Worker-scoped credentials.
"""
import argparse
import hashlib
from html.parser import HTMLParser
import json
import os
from pathlib import Path
import re
import subprocess
import time
import urllib.error
import urllib.request

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "_cloudflare_preview"
CONFIG = ROOT / "_cloudflare_preview.wrangler.json"
WRAPPER = ROOT / "_cloudflare_preview.worker.mjs"
NAME = "pokkhi-assistant-preview"
ORIGIN = re.compile(r"https://pokkhi-assistant-preview\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.workers\.dev\Z")
MARKER = '<meta id="assistantEndpoint" content="">'
WRAPPER_CODE = """// Only the /ask path invokes inference. Existing assets stay static.
import ai from './release/assistant-preview/worker.mjs';
export default {async fetch(request,env){
 const path=new URL(request.url).pathname;
 if(path==='/ask')return ai.fetch(request,env);
 return env.ASSETS.fetch(request);
}};
"""

def origin_checked(value):
    value = value.strip().rstrip("/")
    if not ORIGIN.fullmatch(value):
        raise ValueError("Set the exact HTTPS workers.dev URL for the pokkhi-assistant-preview Worker, without a path.")
    return value

def preparation(origin, mode):
    origin = origin_checked(origin)
    if mode == "deploy":
        if os.environ.get("GITHUB_REF") != "refs/heads/assistant-preview":
            raise ValueError("Deployment permitted only from assistant-preview.")
        if os.environ.get("POKKHI_PREVIEW_DEPLOY_FREE") != "yes":
            raise ValueError("Free-plan deployment not explicitly enabled.")
    if any(path.exists() for path in (OUT, CONFIG, WRAPPER)):
        raise ValueError("Preview staging paths already exist; use a clean checkout.")
    # The original assembler checks every source digest before copying/hard-linking.
    subprocess.run(["python3", "release/assemble.py", str(OUT)], cwd=ROOT, check=True)
    source = ROOT / "release/web/index.html"
    src_sha = hashlib.sha256(source.read_bytes()).hexdigest()
    index = OUT / "index.html"
    data = index.read_text(encoding="utf-8")
    if data.count(MARKER) != 1:
        raise ValueError("Expected exactly one unconfigured assistant endpoint.")
    # Replace a temporary copy, never write through a hard link to the release source.
    staged = OUT / ".index.tmp"
    staged.write_text(data.replace(MARKER, f'<meta id="assistantEndpoint" content="{origin}/ask">', 1), encoding="utf-8")
    os.replace(staged, index)
    if hashlib.sha256(source.read_bytes()).hexdigest() != src_sha:
        raise ValueError("Original release HTML changed.")
    for rel in ("robots.txt", "_headers"):
        if (OUT / rel).exists():
            raise ValueError(f"Refusing to overwrite audited file: {rel}")
    (OUT / "robots.txt").write_text("User-agent: *\nDisallow: /\n", encoding="utf-8")
    (OUT / "_headers").write_text("/*\n  X-Robots-Tag: noindex, nofollow, noarchive\n  X-Content-Type-Options: nosniff\n", encoding="utf-8")
    files = [path for path in OUT.rglob("*") if path.is_file()]
    if len(files) > 20000 or any(path.stat().st_size > 25 * 1024 * 1024 for path in files):
        raise ValueError("Static assets exceed Workers Free limits.")
    WRAPPER.write_text(WRAPPER_CODE, encoding="utf-8")
    config = {
        "name": NAME,
        "main": WRAPPER.name,
        "compatibility_date": "2026-12-30",
        "workers_dev": True,
        "preview_urls": False,
        "assets": {"directory": OUT.name, "binding": "ASSETS", "run_worker_first": ["/ask"]},
        "ai": {"binding": "AI"},
        "ratelimits": [
            {"name": "IP_LIMIT", "namespace_id": "40120261", "simple": {"limit": 4, "period": 60}},
            {"name": "SERVICE_LIMIT", "namespace_id": "40120262", "simple": {"limit": 16, "period": 60}},
        ],
        "observability": {"enabled": False},
        "vars": {
            "ALLOWED_ORIGINS": origin + ",https://agayan401.github.io,https://pokkhi.in,https://www.pokkhi.in",
            "CONFIRM_WORKERS_FREE": "yes" if mode == "deploy" else "no",
        },
    }
    CONFIG.write_text(json.dumps(config, indent=2) + "\n", encoding="utf-8")
    # Confirm all unchanged files match the audited manifest after staging.
    checks = json.loads((ROOT / "release/checksums.json").read_text())
    for rel, digest in checks.items():
        if rel != "index.html" and hashlib.sha256((OUT / rel).read_bytes()).hexdigest() != digest:
            raise ValueError("Staged asset differs: " + rel)
    print(f"Prepared {len(files)} files ({sum(p.stat().st_size for p in files) / (1024*1024):.1f} MiB)."
          f" Target: {origin}. AI guard: {config['vars']['CONFIRM_WORKERS_FREE']}.")
    return config

class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def request(url, *, method="GET", payload=None, headers=None):
    req = urllib.request.Request(url, method=method, data=payload, headers=headers or {})
    try:
        with urllib.request.build_opener(NoRedirect).open(req, timeout=35) as result:
            return result.status, result.read(2_000_000), dict(result.headers)
    except urllib.error.HTTPError as error:
        return error.code, error.read(8192), dict(error.headers)

if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("mode", choices=["dry-run", "deploy"])
    parser.add_argument("origin")
    args = parser.parse_args()
    preparation(args.origin, args.mode)
