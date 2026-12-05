"""Test the project chooser and validation without a real account or network."""
import io
import json
import mimetypes
import os
import zipfile
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright

BASE = Path(__file__).resolve().parents[1]
project = {"schemaVersion": 1, "title": "Borrador de prueba", "contentType": "episode",
           "panels": [{"items": []} for _ in range(4)]}
data = json.dumps(project).encode()
archive = io.BytesIO()
with zipfile.ZipFile(archive, "w", compression=zipfile.ZIP_STORED) as z:
    z.writestr("proyecto.json", data)
cases = [
    ({"name": "proyecto.mandarinita", "mimeType": "application/octet-stream", "buffer": archive.getvalue()}, project["title"]),
    ({"name": "proyecto.json", "mimeType": "application/json", "buffer": data}, project["title"]),
    ({"name": "imagen.png", "mimeType": "image/png", "buffer": b"not a project"}, None),
]
if original := os.getenv("TEST_PROJECT_FILE"):
    with zipfile.ZipFile(original) as zip_input:
        title = json.loads(zip_input.read("proyecto.json"))["title"]
    cases.append((original, title))

with sync_playwright() as p:
    browser = p.webkit.launch(executable_path=os.getenv("WEBKIT_EXECUTABLE"))
    for payload, title in cases:
        ctx = browser.new_context(**p.devices["iPad Pro 11"], service_workers="block")
        writes = []
        def serve(route):
            req = route.request
            url = urlparse(req.url)
            if url.hostname != "mandarinita.art":
                return route.abort()
            if req.method != "GET":
                writes.append((req.method, url.path))
                return route.fulfill(json={"ok": True})
            if url.path == "/api/auth/session":
                return route.fulfill(json={"configured": True, "user": {"login": "fixture"}})
            if url.path == "/api/projects":
                return route.fulfill(json={"projects": []})
            if url.path.startswith("/api/"):
                return route.fulfill(status=404)
            asset = BASE / ("editor.html" if url.path == "/editor" else url.path.lstrip("/"))
            if asset.is_file():
                return route.fulfill(path=asset, content_type=mimetypes.guess_type(asset)[0] or "application/octet-stream")
            return route.fulfill(status=404)
        ctx.route("**/*", serve)
        page = ctx.new_page()
        page.goto("https://mandarinita.art/editor")
        assert page.locator("#project-file").get_attribute("accept") is None
        assert page.locator("#asset-file").get_attribute("accept") == "image/*"
        with page.expect_file_chooser() as selection:
            page.locator("#import-project").click()
        selection.value.set_files(payload)
        if title:
            page.wait_for_function("(t) => document.querySelector('#project-title')?.textContent === t", arg=title)
            assert page.evaluate("title=>Object.keys(localStorage).some(key=>key.startsWith('mandarinita-editor-project-v1:')&&JSON.parse(localStorage.getItem(key)).title===title)", title)
            assert all(method == "PUT" and path.startswith("/api/projects/") for method, path in writes), writes
        else:
            page.get_by_text("El ZIP no contiene proyecto.json.", exact=False).wait_for()
            assert not writes
        ctx.close()
    browser.close()
print(f"{len(cases)} WebKit import cases passed")
