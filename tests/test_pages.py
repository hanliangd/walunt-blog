# tests/test_pages.py
from models import MusicTrack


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


def test_music_page_renders_enabled_tracks(
    client,
    test_session_factory,
):
    with test_session_factory() as session:
        enabled_track = MusicTrack(
            title="启用测试歌曲",
            artist="测试歌手",
            cover_url="/static/music/test-cover.jpg",
            audio_url="/static/music/test-enabled.mp3",
            lyric_url="/static/music/test-enabled.lrc",
            sort_order=0,
            enabled=True,
        )
        disabled_track = MusicTrack(
            title="禁用测试歌曲",
            artist="测试歌手",
            cover_url="/static/music/test-cover.jpg",
            audio_url="/static/music/test-disabled.mp3",
            lyric_url="/static/music/test-disabled.lrc",
            sort_order=-100,
            enabled=False,
        )

        session.add_all([enabled_track, disabled_track])
        session.commit()

    response = client.get("/music")

    assert response.status_code == 200
    assert 'id="musicPagePlayer"' in response.text
    assert 'id="musicPlaylistToggle"' in response.text
    assert 'id="musicLyrics"' in response.text
    assert "/static/music-page.js" in response.text
    assert "启用测试歌曲" in response.text
    assert "禁用测试歌曲" not in response.text


def test_music_page_renders_empty_state(client):
    response = client.get("/music")

    assert response.status_code == 200
    assert "暂时没有音乐" in response.text
    assert 'id="musicPagePlayer"' not in response.text
