from models import MusicTrack


def test_music_api_returns_enabled_tracks_in_sort_order(
    client,
    test_session_factory,
):
    with test_session_factory() as session:
        later_track = MusicTrack(
            title="排序靠后的歌",
            artist="测试歌手 A",
            cover_url="/static/music/later.webp",
            audio_url="/static/music/later.mp3",
            lyric_url="/static/music/later.lrc",
            sort_order=20,
            enabled=True,
        )
        first_track = MusicTrack(
            title="排序靠前的歌",
            artist="测试歌手 B",
            cover_url="/static/music/first.webp",
            audio_url="/static/music/first.mp3",
            lyric_url="/static/music/first.lrc",
            sort_order=0,
            enabled=True,
        )
        disabled_track = MusicTrack(
            title="禁用的歌",
            artist="测试歌手 C",
            cover_url="/static/music/disabled.webp",
            audio_url="/static/music/disabled.mp3",
            lyric_url="/static/music/disabled.lrc",
            sort_order=-100,
            enabled=False,
        )

        session.add_all(
            [
                later_track,
                first_track,
                disabled_track,
            ]
        )
        session.commit()

    response = client.get("/api/music")

    assert response.status_code == 200

    tracks = response.json()

    assert [track["title"] for track in tracks] == [
        "排序靠前的歌",
        "排序靠后的歌",
    ]
    assert [track["audio_url"] for track in tracks] == [
        "/static/music/first.mp3",
        "/static/music/later.mp3",
    ]
    assert all(track["title"] != "禁用的歌" for track in tracks)
