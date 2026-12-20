"""Smoke-test server-rendered pages against the disposable HTTP test database."""
import json
import sys
from urllib.parse import parse_qs, urlsplit

from playwright.sync_api import expect, sync_playwright

origin, slug, session, year = sys.argv[1:]
session_path = "/sessions/" + session
paths = [
    "/", "/sessions", session_path,
    "/photos", "/photos/" + slug, "/parents", "/parents/" + slug,
    "/news", "/news/" + slug, "/courses", "/courses/" + slug, "/about",
    "/contact", "/info", "/venues", "/team", "/reviews", "/videos",
]


def visit(page, path, destination=None):
    response = page.goto(origin + path, wait_until="load")
    assert response.status == 200, (path, response.status)
    expected = urlsplit(destination or path)
    actual = urlsplit(page.url)
    assert (actual.path, actual.query) == (expected.path, expected.query), (path, page.url)
    page.evaluate("document.fonts.ready")
    assert page.locator("main h1").count() == 1, path
    canonical = page.locator('link[rel="canonical"]').get_attribute("href")
    assert canonical and (urlsplit(canonical).path or "/") == expected.path, (path, canonical)
    if expected.path == "/sessions":
        assert parse_qs(urlsplit(canonical).query) == parse_qs(expected.query), (path, canonical)
    assert page.locator('a[href^="/programs"]').count() == 0, path
    overflow = page.evaluate("document.documentElement.scrollWidth - innerWidth")
    assert overflow <= 1, (page.viewport_size, path, overflow)


with sync_playwright() as pw:
    browser = pw.chromium.launch()
    page = browser.new_page()
    for width in (320, 390, 768, 1440):
        page.set_viewport_size({"width": width, "height": 900})
        for path in paths:
            visit(page, path, "/sessions" if path == "/courses" else None)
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
            if path in ("/", "/sessions"):
                cards = page.locator(".arrivals a")
                links = cards.evaluate_all("nodes => nodes.map(n => n.getAttribute('href'))")
                assert session_path in links and len(set(links)) == len(links), links
                assert all(link.startswith(("/sessions/", "/courses/")) for link in links), links
            if path == "/sessions":
                cover = page.locator(".session-grid img").first
                assert cover.get_attribute("loading") != "lazy"
                cover.evaluate("image => image.decode()")
                assert cover.evaluate("image => image.naturalWidth > 0")
            if path == session_path:
                art = page.locator(".season-art")
                assert art.count() >= 16
                assert art.evaluate_all("""nodes => nodes.every(n =>
                    n.alt === '' && n.getAttribute('aria-hidden') === 'true' &&
                    getComputedStyle(n).pointerEvents === 'none' &&
                    n.getBoundingClientRect().width > 0)""")
                for target in (".trip-program .season-peek", ".trip-team .season-pair",
                               ".trip-venue .season-cabin", ".trip-loyalty .season-gift",
                               ".session-parents .season-letter"):
                    expect(page.locator(target)).to_be_visible()
                # Decorative objects cannot intercept the booking or gallery links.
                page.locator(".session-actions a.action").click(trial=True)
                page.locator(".trip-program .rail-photos a").first.click(trial=True)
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
    visit(page, "/programs/" + slug, session_path)
    assert page.locator('main a[href^="/seasons/"], main a[href^="/venues?venue="]').count() == 0
    season = "/seasons/" + year + "/autumn"
    visit(page, season)
    age = page.locator("input[name=age]")
    button = page.get_by_role("button", name="Подобрать проекты")
    for value, matches in [("8", 1), ("14", 1), ("15", 0)]:
        age.fill(value)
        button.click()
        page.wait_for_url(origin + season + "?age=" + value + "#filter")
        expect(page.locator(f'.schedule a[href="/sessions/{session}"]')).to_have_count(matches)
    page.get_by_role("link", name="Весь сезон").click()
    expect(page.locator(f'.schedule a[href="/sessions/{session}"]')).to_have_count(1)
    visit(page, "/photos?program=" + slug + "&year=2020")
    expect(page.locator(f'.albums a[href="/photos/{slug}"]')).to_have_count(1)
    visit(page, "/programs?age=15", "/sessions?age=15")
    card = page.locator(f'.session-grid a[href="{session_path}"]')
    expect(card).to_have_count(0)
    page.get_by_role("link", name="Сбросить фильтры").click()
    expect(card).to_have_count(1)
    page.locator("select[name=season]").select_option("autumn")
    page.locator("input[name=age]").fill("8")
    page.get_by_role("button", name="Показать проекты").click()
    page.wait_for_url("**/sessions?**#filter")
    assert parse_qs(urlsplit(page.url).query) == {"season": ["autumn"], "age": ["8"]}
    expect(card).to_have_count(1)
    card.click()
    page.wait_for_url(origin + session_path)
    expect(page.locator('main a[href="/sessions#trips"]')).to_be_visible()
    accounts = json.load(sys.stdin)
    for role, credentials in accounts.items():
        staff = browser.new_page(locale="ru-RU")
        errors = []
        staff.on("pageerror", lambda exc: errors.append(str(exc)))
        response = staff.request.post(origin + "/api/users/login", data=credentials,
                                      headers={"Origin": origin})
        assert response.ok, (role, response.status)
        staff.goto(origin + "/admin")
        desk = staff.locator(".camp-desk")
        expect(desk).to_be_visible()
        assert ("Сотрудники и роли" in desk.inner_text()) == (role == "admin")
        assert ("Без допуска к публикации" in desk.inner_text()) == (role == "admin")
        expect(desk.locator('input[type="file"]')).to_have_attribute("multiple", "")
        for width in (390, 1366):
            staff.set_viewport_size({"width": width, "height": 900})
            assert staff.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")
        if role == "editor":
            # A quick edit must never publish the change or unpublish the current version.
            row = desk.locator(f'.camp-project:has(a[href="/admin/collections/sessions/{session}"])')
            row.locator("button").first.click()
            row.locator('input[name="places"]').fill("6")
            row.locator('button[type="submit"]').click()
            expect(row.get_by_role("status")).to_contain_text("Черновик сохранён")
            url = origin + "/api/sessions/" + session
            draft = staff.request.get(url + "?draft=true&depth=0", headers={"Origin": origin}).json()
            assert draft["_status"] == "draft" and draft["remainingPlaces"] == 6
            public = page.request.get(url + "?depth=0").json()
            assert public["_status"] == "published" and public.get("remainingPlaces") != 6
        staff.goto(origin + "/admin/collections/sessions")
        expect(staff.locator(f'tbody a[href="/admin/collections/sessions/{session}"]').first).to_be_visible()
        staff.goto(origin + "/admin/collections/sessions/create")
        staff.locator("#field-startDay").fill("2028-01-03")
        expect(staff.locator("#field-endDay")).to_have_attribute("min", "2028-01-03")
        assert not errors, (role, errors)
        staff.context.close()
    print("Admin and editor dashboards, calendars and draft isolation passed")
    browser.close()
    print("Browser passed", len(paths) * 4, "page/viewport combinations and keyboard/filter checks")
