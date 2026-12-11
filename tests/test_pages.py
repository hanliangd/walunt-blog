# tests/test_pages.py
def test_homepage_renders(client):
    r = client.get("/")
    assert r.status_code == 200
    assert "walunt" in r.text


def test_post_page_renders(client):
    r = client.get("/post")
    assert r.status_code == 200
    assert "文章地图" in r.text


def test_note_page_renders(client):
    r = client.get("/notes/进度")
    assert r.status_code == 200
    assert "本页目录" in r.text


def test_note_md_route_still_serves_markdown(client):
    r = client.get("/notes/进度.md")
    assert r.status_code == 200
    assert "text/markdown" in r.headers["content-type"]
