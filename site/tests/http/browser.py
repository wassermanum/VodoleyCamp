"""Smoke-test server-rendered pages against the disposable HTTP test database."""
import sys
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

origin, slug, session = sys.argv[1:]
paths = [
    "/", "/programs", "/programs/" + slug, "/sessions/" + session,
    "/photos", "/photos/" + slug, "/parents", "/parents/" + slug,
    "/news", "/news/" + slug, "/courses", "/courses/" + slug, "/about",
    "/contact", "/info", "/venues", "/team", "/reviews", "/videos",
]


def visit(page, path):
    response = page.goto(origin + path, wait_until="load")
    assert response.status == 200, (path, response.status)
    page.evaluate("document.fonts.ready")
    assert page.locator("main h1").count() == 1, path
    canonical = page.locator('link[rel="canonical"]').get_attribute("href")
    assert canonical and (urlsplit(canonical).path or "/") == urlsplit(path).path, (path, canonical)
    overflow = page.evaluate("document.documentElement.scrollWidth - innerWidth")
    assert overflow <= 1, (page.viewport_size, path, overflow)


with sync_playwright() as pw:
    browser = pw.chromium.launch()
    page = browser.new_page()
    for width in (320, 390, 768, 1440):
        page.set_viewport_size({"width": width, "height": 900})
        for path in paths:
            visit(page, path)
            if path == "/":
                logo = page.locator(".mast .brand img")
                expect(logo).to_have_attribute("src", "/journal/vodoleycamp.png")
                logo.evaluate("img => img.decode()")
                assert logo.evaluate("img => img.naturalWidth > 0 && img.clientWidth >= 120")
                if width <= 768:
                    summary = page.locator(".compact-menu summary")
                    summary.focus()
                    page.keyboard.press("Enter")
                    expect(page.locator(".compact-menu nav")).to_be_visible()
                    page.keyboard.press("Escape")
                    expect(page.locator(".compact-menu nav")).to_be_hidden()
                    expect(summary).to_be_focused()
                else:
                    expect(page.locator(".mast .main-links")).to_be_visible()
                positions = page.locator(".mast a:visible").evaluate_all(
                    "nodes => nodes.map(n => Math.round(n.getBoundingClientRect().top))")
                if width <= 640:
                    assert positions == sorted(positions), positions
            if path == "/programs":
                cover = page.locator(".catalog-entry img").first
                assert cover.get_attribute("loading") != "lazy"
                cover.evaluate("image => image.decode()")
                assert cover.evaluate("image => image.naturalWidth > 0")
            if path == "/sessions/" + session:
                assert page.locator("a[href='https://example.invalid/book']").count() == 1
                assert page.locator(f'main a[href="/photos/{slug}"]').count() == 1
            if path == "/photos/" + slug:
                assert page.locator("figure img").first.get_attribute("srcset")
                assert page.locator(f'main a[href="/sessions/{session}"]').count() == 1

    # Keep the family journey available even before Next.js has hydrated.
    page = browser.new_page(viewport={"width": 390, "height": 844},
                            reduced_motion="reduce", java_script_enabled=False)
    visit(page, "/")
    page.keyboard.press("Tab")
    expect(page.locator(".skip")).to_be_focused()
    page.keyboard.press("Enter")
    expect(page.locator("main")).to_be_focused()
    visit(page, "/sessions/" + session)
    season = page.locator('main a[href^="/seasons/"]').get_attribute("href")
    venue = page.locator('main a[href^="/venues?venue="]').get_attribute("href")
    visit(page, venue)
    assert page.locator("main article").count() == 1
    assert page.locator("#" + urlsplit(venue).fragment).count() == 1
    visit(page, season)
    age = page.locator("input[name=age]")
    button = page.get_by_role("button", name="Подобрать заезды")
    for value, matches in [("8", 1), ("14", 1), ("15", 0)]:
        age.fill(value)
        button.click()
        page.wait_for_url(origin + season + "?age=" + value + "#filter")
        expect(page.locator(f'.schedule a[href="/sessions/{session}"]')).to_have_count(matches)
    page.get_by_role("link", name="Весь сезон").click()
    expect(page.locator(f'.schedule a[href="/sessions/{session}"]')).to_have_count(1)
    visit(page, "/photos?program=" + slug + "&year=2020")
    expect(page.locator(f'.albums a[href="/photos/{slug}"]')).to_have_count(1)
    visit(page, "/programs?age=15")
    expect(page.locator(f'.schedule a[href="/sessions/{session}"]')).to_have_count(0)
    page.get_by_role("link", name="Сбросить фильтры").click()
    expect(page.locator(f'.schedule a[href="/sessions/{session}"]')).to_have_count(1)
    browser.close()
    print("Browser passed", len(paths) * 4, "page/viewport combinations and keyboard/filter checks")
