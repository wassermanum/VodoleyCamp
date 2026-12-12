"""Smoke-test server-rendered pages against the disposable HTTP test database."""
import sys
from playwright.sync_api import sync_playwright

origin, slug, session = sys.argv[1:]
paths = ["/", "/programs", "/programs/" + slug, "/sessions/" + session,
         "/photos", "/photos/" + slug, "/parents", "/parents/" + slug,
         "/news/" + slug, "/courses/" + slug, "/about", "/contact"]
with sync_playwright() as pw:
    browser = pw.chromium.launch()
    page = browser.new_page()
    for width in (320, 390, 768, 1440):
        page.set_viewport_size({"width": width, "height": 900})
        for path in paths:
            response = page.goto(origin + path, wait_until="load")
            assert response.status == 200, (path, response.status)
            page.evaluate("document.fonts.ready")
            assert page.locator("main h1").count() == 1, (width, path)
            overflow = page.evaluate("document.documentElement.scrollWidth - innerWidth")
            assert overflow <= 1, (width, path, overflow)
            if path == "/":
                positions = page.locator(".mast a:visible").evaluate_all(
                    "nodes => nodes.map(n => Math.round(n.getBoundingClientRect().top))")
                if width <= 640:
                    assert positions == sorted(positions), positions
            if path == "/sessions/" + session:
                assert page.locator("a[href='https://example.invalid/book']").count() == 1
            if path == "/photos/" + slug:
                assert page.locator("figure img").first.get_attribute("srcset")
    browser.close()
    print("Browser passed", len(paths) * 4, "page/viewport combinations")
