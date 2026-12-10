# tests/test_pages.py
def test_homepage_renders(client):
    r = client.get("/")
    assert r.status_code == 200
    assert "walunt" in r.text


def test_post_page_renders(client):
    r = client.get("/post")
    assert r.status_code == 200
    assert "文章地图" in r.text
