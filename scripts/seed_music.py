r"""批量新增或更新首页音乐曲目。

用法：
    .\.venv\Scripts\python.exe scripts\seed_music.py

以后新增歌曲时，只需要往 MUSIC_TRACKS 列表里追加一项。
脚本按 audio_url 判断是否已经存在，可以重复运行。
"""

from pathlib import Path
import sys

PROJECT_ROOT = Path(__file__).resolve().parents[1]
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from sqlalchemy import select

from models import MusicTrack, SessionLocal

MUSIC_TRACKS = [
    {
        "title": "晴天",
        "artist": "周杰伦",
        "cover_url": "/static/music/qingtian.jpg",
        "audio_url": "/static/music/qingtian.mp3",
        "lyric_url": "/static/music/qingtian.lrc",
        "sort_order": 0,
        "enabled": True,
    },
    {
        "title": "不问天",
        "artist": "说说Crystal",
        "cover_url": "/static/music/bu-wen-tian.jpg",
        "audio_url": "/static/music/bu-wen-tian.mp3",
        "lyric_url": "/static/music/bu-wen-tian.lrc",
        "sort_order": 1,
        "enabled": True,
    },
    {
        "title": "远航星的告别",
        "artist": "鸣潮先约电台",
        "cover_url": "/static/music/远航星的告别.jpg",
        "audio_url": "/static/music/远航星的告别.mp3",
        "lyric_url": "/static/music/远航星的告别.lrc",
        "sort_order": 2,
        "enabled": True,
    },
    {
        "title": "Against the Tide(逆潮)",
        "artist": "鸣潮先约电台",
        "cover_url": "/static/music/Against the Tide.jpg",
        "audio_url": "/static/music/Against the Tide.mp3",
        "lyric_url": "/static/music/Against the Tide.lrc",
        "sort_order": 3,
        "enabled": True,
    },
]

REQUIRED_FIELDS = (
    "title",
    "artist",
    "cover_url",
    "audio_url",
    "lyric_url",
)


def validate_track(track: dict) -> None:
    missing_fields = [field for field in REQUIRED_FIELDS if not track.get(field)]
    if missing_fields:
        raise ValueError(f"曲目缺少字段: {', '.join(missing_fields)}")

    for field in ("cover_url", "audio_url", "lyric_url"):
        value = track[field]
        if not value.startswith("/static/"):
            raise ValueError(f"{field} 必须是 /static/ 开头的站内路径: {value}")

        relative_path = value.removeprefix("/static/")
        file_path = PROJECT_ROOT / "static" / relative_path
        if not file_path.is_file():
            raise FileNotFoundError(f"静态文件不存在: {file_path}")


def sync_music_tracks(tracks: list[dict]) -> None:
    added_titles: list[str] = []
    updated_titles: list[str] = []
    seen_audio_urls: set[str] = set()

    for track_data in tracks:
        validate_track(track_data)
        audio_url = track_data["audio_url"]
        if audio_url in seen_audio_urls:
            raise ValueError(f"MUSIC_TRACKS 中存在重复 audio_url: {audio_url}")
        seen_audio_urls.add(audio_url)

    with SessionLocal() as session:
        for track_data in tracks:
            track = session.scalar(
                select(MusicTrack).where(
                    MusicTrack.audio_url == track_data["audio_url"]
                )
            )

            if track is None:
                track = MusicTrack(**track_data)
                session.add(track)
                added_titles.append(track_data["title"])
                continue

            track.title = track_data["title"]
            track.artist = track_data["artist"]
            track.cover_url = track_data["cover_url"]
            track.lyric_url = track_data["lyric_url"]
            track.sort_order = track_data.get("sort_order", 0)
            track.enabled = track_data.get("enabled", True)
            updated_titles.append(track_data["title"])

        session.commit()

    print(f"新增 {len(added_titles)} 首: {', '.join(added_titles) or '无'}")
    print(f"更新 {len(updated_titles)} 首: {', '.join(updated_titles) or '无'}")


if __name__ == "__main__":
    sync_music_tracks(MUSIC_TRACKS)
