"""Smoke-test server-rendered pages against the disposable HTTP test database."""
import base64
import json
import re
import sys
from pathlib import Path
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


def check_viewer(browser):
    """Follow the same album across the 24-photo page boundary, without leaving the dialog."""
    path = "/photos/" + slug + "-viewer"

    def frame(page, number):
        dialog = page.locator("dialog.photo-viewer[open]")
        expect(dialog.locator(".viewer-count")).to_have_text(f"{number} / 25")
        expect(dialog.locator(".viewer-caption")).to_have_text(f"Фото {number}")
        image = dialog.locator("img.viewer-image")
        expect(image).to_be_visible()
        image.evaluate("img => img.decode()")
        assert image.evaluate("img => img.naturalWidth > 0 && !img.closest('a')")
        return image

    desktop = browser.new_page(viewport={"width": 1366, "height": 900}, reduced_motion="reduce")
    try:
        visit(desktop, path)
        thumbnails = desktop.locator("main button[data-viewer-index]")
        expect(thumbnails).to_have_count(24)
        trigger = thumbnails.last
        trigger.press("Enter")
        dialog = desktop.locator("dialog.photo-viewer[open]")
        current = frame(desktop, 24).get_attribute("src")
        desktop.keyboard.press("ArrowRight")
        assert frame(desktop, 25).get_attribute("src") != current
        desktop.keyboard.press("ArrowLeft")
        assert frame(desktop, 24).get_attribute("src") == current
        for index, fraction, target in [(24, 0.25, 23), (23, 0.75, 24)]:
            box = frame(desktop, index).bounding_box()
            desktop.mouse.click(box["x"] + box["width"] * fraction, box["y"] + box["height"] / 2)
            frame(desktop, target)
        dialog.locator(".viewer-prev").click()
        frame(desktop, 23)
        dialog.locator(".viewer-next").click()
        frame(desktop, 24)
        desktop.keyboard.press("Escape")
        expect(dialog).to_have_count(0)
        expect(trigger).to_be_focused()
        expect(desktop).to_have_url(origin + path)
        assert len(desktop.context.pages) == 1
    finally:
        desktop.context.close()

    # Start on page two. Send a real touch sequence so pointer and touch
    # handlers get the same events as a finger moving across the photograph.
    mobile = browser.new_page(viewport={"width": 390, "height": 844}, is_mobile=True,
                              has_touch=True, reduced_motion="reduce")
    try:
        visit(mobile, path + "?page=2")
        mobile.locator("main button[data-viewer-index]").first.tap()
        box = frame(mobile, 25).bounding_box()
        x, y = box["x"] + box["width"] / 2, box["y"] + box["height"] / 2
        cdp = mobile.context.new_cdp_session(mobile)

        def gesture(points):
            for i, contacts in enumerate(points):
                cdp.send("Input.dispatchTouchEvent", {
                    "type": "touchMove" if i else "touchStart",
                    "touchPoints": [{"x": x + dx, "y": y + dy, "id": j}
                                    for j, (dx, dy) in enumerate(contacts)],
                })
            cdp.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})

        gesture([[(d, 0)] for d in range(0, 121, 20)])
        frame(mobile, 24)
        dialog = mobile.locator("dialog.photo-viewer[open]")
        # A fast swipe must not swallow the next tap.
        dialog.locator(".viewer-close").tap()
        expect(dialog).to_have_count(0)
        mobile.locator("main button[data-viewer-index]").first.tap()
        frame(mobile, 25)
        gesture([[(-d, 0), (d, 0)] for d in range(32, 90, 8)])
        expect(dialog.locator(".viewer-reset")).to_be_visible()
        assert frame(mobile, 25).bounding_box()["width"] > box["width"] * 1.5
        gesture([[(-d, 0)] for d in range(0, 121, 20)])
        frame(mobile, 25)
        dialog.locator(".viewer-reset").tap()
        expect(dialog.locator(".viewer-reset")).to_have_count(0)
        gesture([[(0, d)] for d in range(0, 121, 20)])
        expect(dialog).to_have_count(0)
        cdp.detach()
        expect(mobile).to_have_url(origin + path + "?page=2")
        assert len(mobile.context.pages) == 1
    finally:
        mobile.context.close()
    print("Photo viewer controls, focus return, touch swipe and album pagination passed")


def check_photos(staff, browser, admin):
    """Use only the disposable HTTP fixtures. Remove the album before its files."""
    origin_headers = {"Origin": origin}
    uploads = []
    albums = []

    def remember(response):
        if response.status != 201 or response.request.method != "POST":
            return
        path = urlsplit(response.url).path
        if path in ("/api/media", "/api/albums"):
            (uploads if path == "/api/media" else albums).append(response.json()["doc"]["id"])

    staff.on("response", remember)
    try:
        image = (Path(__file__).parents[2] / "public/journal/icon.png").read_bytes()
        picker = staff.locator(".photo-tools")
        picker.get_by_placeholder("Например, песни у костра").fill(slug)
        picker.locator("input[type=file]").set_input_files([
            {"name": slug + ".png", "mimeType": "image/png", "buffer": image},
            {"name": "пропустить.txt", "mimeType": "text/plain", "buffer": b"test"},
            {"name": slug + "-2.png", "mimeType": "image/png", "buffer": image},
        ])
        expect(picker.get_by_role("status")).to_contain_text("Загружено 2 из 3")
        expect(picker.get_by_role("alert")).to_contain_text("пропустить.txt")
        staff.get_by_role("link", name="Открыть медиатеку").click()
        staff.wait_for_url("**/admin/photos")
        tiles = staff.locator(".photo-tile")
        staff.locator(".photo-header input").fill(slug + " ·")
        expect(tiles).to_have_count(2)
        staff.get_by_role("button", name="Выбрать страницу").click()
        staff.get_by_role("button", name="Изменить данные").click()
        staff.locator(".photo-editor input").fill("2018")
        staff.locator(".photo-editor select").first.select_option("autumn")
        staff.get_by_role("button", name="Применить к выбранным").click()
        expect(staff.locator(".photo-browser")).to_contain_text("Обновлено фотографий — 2")
        staff.locator(".photo-header select").first.select_option("2018")
        staff.locator(".photo-header select").nth(1).select_option("autumn")
        expect(staff.locator(".photo-actions strong")).to_have_text("Найдено — 2")
        for width in (390, 1366):
            staff.set_viewport_size({"width": width, "height": 900})
            assert staff.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")
        staff.get_by_role("link", name="Новый альбом").click()
        staff.locator("#field-title").fill("Проверка " + slug)
        staff.locator("#field-year").fill("2019")
        staff.locator("label[for=field-general]").click()
        picker.locator("input[type=text]").fill("Вечер на поляне")
        drop = staff.evaluate_handle("""({png, slug}) => {
            const transfer = new DataTransfer()
            const bytes = Uint8Array.from(atob(png), c => c.charCodeAt(0))
            for(const i of [1,2]) transfer.items.add(new File([bytes], slug+'-drop'+i+'.png', {type:'image/png'}))
            return transfer
        }""", {"png": base64.b64encode(image).decode(), "slug": slug})
        picker.locator(".photo-drop").dispatch_event("drop", {"dataTransfer": drop})
        expect(picker.get_by_role("status")).to_contain_text("Добавлено в альбом 2 из 2")
        captions = staff.locator("input[name*=caption]")
        expect(captions.nth(1)).to_have_value("Вечер на поляне · 2")
        captions.first.fill("Первый кадр")
        picker.get_by_role("button", name="Из медиатеки").click()
        picker.locator(".photo-header input").fill(slug)
        expect(staff.locator(".photo-tile.used")).to_have_count(2)
        # Also filter out the separate image fixture created by public-site.mjs.
        picker.locator(".photo-header input").fill(slug + " ·")
        expect(tiles).to_have_count(2)
        staff.get_by_role("button", name="Выбрать страницу").click()
        staff.get_by_role("button", name="Добавить в альбом (2)").click()
        expect(captions).to_have_count(4)
        expect(captions.first).to_have_value("Первый кадр")
        staff.get_by_role("button", name="Сохранить черновик", exact=True).first.click()
        staff.wait_for_url(re.compile("/admin/collections/albums/[0-9]+$"))
        album_id = int(staff.url.rsplit("/", 1)[1])
        if album_id not in albums:
            albums.append(album_id)
        endpoint = origin + "/api/albums/" + str(album_id)
        doc = staff.request.get(endpoint + "?draft=true&depth=1", headers=origin_headers).json()
        assert [p["file"]["photoYear"] for p in doc["photos"]] == [2019, 2019, 2018, 2018]
        assert doc["photos"][0]["caption"] == "Первый кадр"
        assert doc["photos"][1]["caption"] == "Вечер на поляне · 2"
        assert len(set(uploads)) == 4
        assert {p["file"]["id"] for p in doc["photos"]} == set(uploads)
        staff.reload()
        expect(captions).to_have_count(4)
        with staff.expect_response(lambda r: r.url.startswith(endpoint) and r.request.method in ("PATCH","POST")) as change:
            staff.get_by_role("button", name="Опубликовать изменения", exact=True).first.click()
        assert change.value.ok
        guest = browser.new_context()
        published = guest.request.get(endpoint + "?depth=1").json()
        assert published["cover"]["id"] == doc["photos"][0]["file"]["id"]
        assert guest.request.get(origin + "/photos/" + published["slug"]).ok
        assert guest.request.get(origin + "/api/media/library-options").status == 401
        guest.close()
        print("Photo selection, drop, filters, batch editing, draft and album publication passed")
    finally:
        staff.remove_listener("response", remember)
        cleanup = browser.new_context()
        assert cleanup.request.post(origin + "/api/users/login", data=admin, headers=origin_headers).ok
        for collection, items in [("albums", albums), ("media", uploads)]:
            for item in set(items):
                assert cleanup.request.delete(origin + "/api/" + collection + "/" + str(item), headers=origin_headers).ok
        cleanup.close()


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
                # Decorative objects cannot intercept the booking or gallery controls.
                page.locator(".session-actions a.action").click(trial=True)
                rail = page.locator(".trip-program .rail-photos button[data-viewer-index]").first
                rail.click(trial=width != 1440)
                if width == 1440:
                    dialog = page.locator("dialog.photo-viewer[open]")
                    expect(dialog.locator("img.viewer-image")).to_be_visible()
                    expect(dialog.locator(".viewer-prev, .viewer-next")).to_have_count(0)
                    dialog.locator(".viewer-close").click()
                    expect(dialog).to_have_count(0)
                    expect(page).to_have_url(origin + session_path)
                assert page.locator("a[href='https://example.invalid/book']").count() == 1
                assert page.locator(f'main a[href="/photos/{slug}"]').count() == 1
            if path == "/photos/" + slug:
                assert page.locator("figure img").first.get_attribute("srcset")
                assert page.locator(f'main a[href="/sessions/{session}"]').count() == 1

    check_viewer(browser)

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
        expect(staff.locator('a[href*="/admin/collections/archive-entries"]')).to_have_count(0)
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
            check_photos(staff, browser, accounts["admin"])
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
