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
        "vars": {
            "ALLOWED_ORIGINS": origin + ",https://agayan401.github.io",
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

def smoke(origin):
    origin = origin_checked(origin)
    key = os.environ.get("PREVIEW_ACCESS_KEY", "")
    if len(key) < 24:
        raise ValueError("PREVIEW_ACCESS_KEY must be at least 24 characters.")
    # Static assets can take time to propagate after a successful Worker upload.
    # Read the actual endpoint meta element rather than assuming HTML attribute order.
    # Retry static checks only; never retry model inference.
    class PreviewMeta(HTMLParser):
        def __init__(self):
            super().__init__()
            self.endpoint = None
        def handle_starttag(self, tag, attrs):
            attrs = dict(attrs)
            if tag == "meta" and attrs.get("id") == "assistantEndpoint":
                self.endpoint = attrs.get("content")
    for attempt in range(13):
        try:
            status, raw, headers = request(origin + "/", headers={
                "Accept": "text/html", "User-Agent": "Pokkhi-Preview-Smoke/1.1",
                "Cache-Control": "no-cache"})
            parser = PreviewMeta()
            parser.feed(raw.decode("utf-8", errors="replace"))
            matched = parser.endpoint == origin + "/ask"
            if status == 200 and matched:
                print("PASS: static preview served with the expected AI endpoint.")
                break
            print(f"Static preview check {attempt+1}/13: HTTP {status}, endpoint matches: {matched}.")
        except (urllib.error.URLError, TimeoutError) as error:
            print(f"Static preview check {attempt+1}/13: {type(error).__name__}.")
        if attempt == 12:
            raise ValueError("Preview HTML is not yet served with the configured endpoint.")
        time.sleep(5)
    # The worker must protect inference even though static assets are public.
    body = json.dumps({"question": "How should I interpret a bird report?"}).encode()
    headers = {"Origin": origin, "Content-Type": "application/json"}
    status, _, _ = request(origin + "/ask", method="POST", payload=body, headers=headers)
    if status != 401:
        raise ValueError(f"Unauthenticated AI request did not return 401 (HTTP {status}). Check Free plan guard and secret.")
    status, _, _ = request(origin + "/ask", method="POST", payload=body,
                           headers={**headers, "Origin": "https://unapproved.invalid", "Authorization": "Bearer " + key})
    if status != 403:
        raise ValueError("Unapproved origin was not denied.")
    status, raw, _ = request(origin + "/ask", method="POST", payload=body,
                             headers={**headers, "Authorization": "Bearer " + key})
    if status == 429:
        raise ValueError("Authenticated gateway returned a free-quota/rate-limit response. Static preview still works.")
    if status != 200:
        raise ValueError(f"Authenticated gateway returned HTTP {status}. Static preview works; AI requires review.")
    answer = json.loads(raw)
    if not isinstance(answer, dict) or not any(isinstance(answer.get(x), str) and answer[x].strip() for x in ("suggestion", "explanation")):
        raise ValueError("AI response did not match the expected contract.")
    print("PASS: live static preview, unauthenticated rejection, origin restriction and one authenticated Workers AI response.")

if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("mode", choices=["dry-run", "deploy", "smoke"])
    parser.add_argument("origin")
    args = parser.parse_args()
    if args.mode == "smoke":
        smoke(args.origin)
    else:
        preparation(args.origin, args.mode)
