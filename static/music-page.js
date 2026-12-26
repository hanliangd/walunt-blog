import {
  DEFAULT_LYRIC,
  findActiveLyricIndex,
  formatTime,
  loadTracks,
  parseLrc,
} from "./music-core.js";

async function initMusicPage() {
  const page = document.getElementById("musicPagePlayer");
  const audio = document.getElementById("musicPageAudio");

  if (!page || !audio) {
    return;
  }

  const cover = document.getElementById("musicPageCover");
  const title = document.getElementById("musicPageTitle");
  const artist = document.getElementById("musicPageArtist");
  const status = document.getElementById("musicPageStatus");
  const toggle = document.getElementById("musicPageToggle");
  const playIcon = document.getElementById("musicPagePlayIcon");

  const previous = document.getElementById("musicPagePrev");
  const next = document.getElementById("musicPageNext");
  const playlistToggle = document.getElementById("musicPlaylistToggle");
  const playlist = document.getElementById("musicPlaylist");

  const currentTime = document.getElementById("musicPageCurrent");
  const duration = document.getElementById("musicPageDuration");
  const progress = document.getElementById("musicPageProgress");
  const progressDot = document.getElementById("musicPageProgressDot");

  const lyricElement = document.getElementById("musicLyrics");
  const lyricCard = document.getElementById("musicLyricsCard");
  const lyricTitle = document.getElementById("musicLyricsTitle");
  const lyricArtist = document.getElementById("musicLyricsArtist");
  const playlistItems = Array.from(
    document.querySelectorAll(".music-playlist-item"),
  );

  let tracks = [];
  let currentIndex = Number(page.dataset.currentIndex) || 0;
  let lyrics = [];
  let activeLyricIndex = -1;
  let lyricRequestId = 0;
  // lyrics 保存解析后的数据，lyricGroups 保存对应的 DOM 节点
  let lyricGroups = [];
  let isSeeking = false;

  function renderTrack(track) {
    cover.src = track.cover_url;
    cover.alt = `${track.title} - ${track.artist}`;

    title.textContent = track.title;
    artist.textContent = track.artist;
    lyricTitle.textContent = track.title;
    lyricArtist.textContent = track.artist;

    page.dataset.currentIndex = String(currentIndex);
    page.setAttribute("aria-label", `${track.title} 音乐播放器`);

    currentTime.textContent = "00:00";
    duration.textContent = "00:00";
    progressDot.style.left = "0%";
    progress.setAttribute("aria-valuenow", "0");

    for (const item of playlistItems) {
      const isCurrent = Number(item.dataset.trackIndex) === currentIndex;

      item.classList.toggle("is-active", isCurrent);

      if (isCurrent) {
        item.setAttribute("aria-current", "true");
      } else {
        item.removeAttribute("aria-current");
      }

      const icon = item.querySelector(".music-playlist-icon");
      if (icon) {
        icon.textContent = isCurrent
          ? "▶"
          : String(Number(item.dataset.trackIndex) + 1);
      }
    }

    audio.loop = tracks.length === 1;
    audio.src = track.audio_url;
    audio.load();
    loadLyrics(track.lyric_url);

    status.textContent = "点击播放";
    lyrics = [];
    lyricGroups = [];
    activeLyricIndex = -1;
  }
  async function selectTrack(index, shouldPlay = false) {
    currentIndex = (index + tracks.length) % tracks.length;

    audio.pause();

    const track = tracks[currentIndex];
    renderTrack(track);

    if (shouldPlay) {
      try {
        await audio.play();
      } catch (error) {
        console.error(error);
        status.textContent = "浏览器阻止了播放，请再次点击";
      }
    }
  }

  function moveTrack(step) {
    const shouldPlay = !audio.paused;
    selectTrack(currentIndex + step, shouldPlay);
  }
  function setPlayingState(isPlaying) {
    page.classList.toggle("is-playing", isPlaying);
    page.dataset.state = isPlaying ? "playing" : "paused";

    playIcon.textContent = isPlaying ? "Ⅱ" : "▶";
    toggle.setAttribute("aria-label", isPlaying ? "暂停" : "播放");
    status.textContent = isPlaying ? "正在播放" : "点击播放";
  }
  async function togglePlayback() {
    if (audio.paused) {
      try {
        await audio.play();
      } catch (error) {
        console.error(error);
        status.textContent = "浏览器阻止了播放，请再次点击";
      }
    } else {
      audio.pause();
    }
  }
  toggle.addEventListener("click", togglePlayback);

  previous.addEventListener("click", () => {
    moveTrack(-1);
  });

  next.addEventListener("click", () => {
    moveTrack(1);
  });

  for (const item of playlistItems) {
    item.addEventListener("click", () => {
      const index = Number(item.dataset.trackIndex);
      selectTrack(index, true);
      setPlaylistOpen(false);
    });
  }
  function setPlaylistOpen(isOpen) {
    playlist.hidden = !isOpen;
    playlistToggle.setAttribute("aria-expanded", String(isOpen));
    playlistToggle.setAttribute("aria-label", isOpen ? "关闭歌单" : "打开歌单");
  }

  playlistToggle.addEventListener("click", () => {
    setPlaylistOpen(playlist.hidden);
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !playlist.hidden) {
      setPlaylistOpen(false);
    }
  });
  document.addEventListener("click", (event) => {
    if (
      !playlist.hidden &&
      !playlist.contains(event.target) &&
      !playlistToggle.contains(event.target)
    ) {
      setPlaylistOpen(false);
    }
  });
  audio.addEventListener("play", () => {
    setPlayingState(true);
  });
  audio.addEventListener("pause", () => {
    setPlayingState(false);
  });
  audio.addEventListener("ended", () => {
    if (tracks.length > 1) {
      selectTrack(currentIndex + 1, true);
    }
  });
  try {
    tracks = await loadTracks();

    if (tracks.length === 0) {
      status.textContent = "暂无可播放音乐";
      return;
    }

    if (!tracks[currentIndex]) {
      currentIndex = 0;
    }

    renderTrack(tracks[currentIndex]);
    setPlayingState(false);
  } catch (error) {
    console.error(error);
    page.dataset.state = "error";
    status.textContent = "音乐加载失败，请稍后重试";
  }
  function updateProgress() {
    const current = Number.isFinite(audio.currentTime) ? audio.currentTime : 0;
    const total = Number.isFinite(audio.duration) ? audio.duration : 0;
    const ratio = total > 0 ? current / total : 0;

    currentTime.textContent = formatTime(current);
    duration.textContent = formatTime(total);
    progressDot.style.left = `${ratio * 100}%`;
    progress.setAttribute("aria-valuenow", String(Math.round(ratio * 100)));
    syncLyrics();
  }
  function showLyricMessage(text) {
    const message = document.createElement("p");
    message.className = "music-lyrics-placeholder";
    message.textContent = text;
    lyricElement.replaceChildren(message);
  }

  function renderLyrics(groups) {
    lyricGroups = groups.map((group, index) => {
      const element = document.createElement("div");
      element.className = "lyric-group";
      element.dataset.time = String(group.time);
      element.dataset.index = String(index);

      for (const text of group.lines) {
        const line = document.createElement("span");
        line.className = "lyric-line";
        line.textContent = text;
        element.appendChild(line);
      }

      return element;
    });

    lyricElement.replaceChildren(...lyricGroups);
    activeLyricIndex = -1;
  }
  function setActiveLyric(index) {
    if (index === activeLyricIndex) {
      return;
    }

    const previousGroup = lyricGroups[activeLyricIndex];

    if (previousGroup) {
      previousGroup.classList.remove("is-active");
    }

    activeLyricIndex = index;
    const currentGroup = lyricGroups[index];

    if (!currentGroup) {
      return;
    }

    currentGroup.classList.add("is-active");

    const viewportRect = lyricElement.getBoundingClientRect();
    const groupRect = currentGroup.getBoundingClientRect();

    const groupTopInScroll =
      lyricElement.scrollTop + groupRect.top - viewportRect.top;

    const targetTop =
      groupTopInScroll -
      (lyricElement.clientHeight - currentGroup.offsetHeight) / 2;

    const reduceMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;

    lyricElement.scrollTo({
      top: Math.max(targetTop, 0),
      behavior: reduceMotion ? "auto" : "smooth",
    });
  }

  function syncLyrics() {
    if (lyrics.length === 0) {
      return;
    }

    const nextIndex = findActiveLyricIndex(lyrics, audio.currentTime);

    setActiveLyric(nextIndex);
  }
  async function loadLyrics(url) {
    const requestId = ++lyricRequestId;

    lyrics = [];
    lyricGroups = [];
    activeLyricIndex = -1;
    showLyricMessage("歌词加载中…");

    if (!url) {
      showLyricMessage("这首歌暂时没有歌词");
      return;
    }

    try {
      const response = await fetch(url);

      if (!response.ok) {
        throw new Error(`歌词请求失败：${response.status}`);
      }

      const text = await response.text();
      const parsedLyrics = parseLrc(text);

      if (requestId !== lyricRequestId) {
        return;
      }

      lyrics = parsedLyrics;
      renderLyrics(parsedLyrics);

      if (lyrics.length === 0) {
        showLyricMessage("歌词内容为空");
        return;
      }

      syncLyrics();
    } catch (error) {
      if (requestId !== lyricRequestId) {
        return;
      }

      console.error(error);
      lyrics = [];
      lyricGroups = [];
      showLyricMessage("歌词加载失败");
    }
  }

  audio.addEventListener("loadedmetadata", updateProgress);
  audio.addEventListener("durationchange", updateProgress);
  audio.addEventListener("timeupdate", updateProgress);
  function seekFromPointer(event) {
    if (!Number.isFinite(audio.duration) || audio.duration <= 0) {
      return;
    }

    const rect = progress.getBoundingClientRect();

    if (rect.width <= 0) {
      return;
    }

    const ratio = Math.min(
      Math.max((event.clientX - rect.left) / rect.width, 0),
      1,
    );

    audio.currentTime = ratio * audio.duration;
    updateProgress();
  }
  progress.addEventListener("pointerdown", (event) => {
    if (!Number.isFinite(audio.duration) || audio.duration <= 0) {
      return;
    }

    isSeeking = true;
    progress.setPointerCapture(event.pointerId);
    seekFromPointer(event);
  });

  progress.addEventListener("pointermove", (event) => {
    if (isSeeking) {
      seekFromPointer(event);
    }
  });
  function stopSeeking(event) {
    if (!isSeeking) {
      return;
    }

    isSeeking = false;

    if (progress.hasPointerCapture(event.pointerId)) {
      progress.releasePointerCapture(event.pointerId);
    }
  }
  progress.addEventListener("pointerup", stopSeeking);
  progress.addEventListener("pointercancel", stopSeeking);
  progress.addEventListener("lostpointercapture", () => {
    isSeeking = false;
  });
  progress.addEventListener("keydown", (event) => {
    if (!Number.isFinite(audio.duration) || audio.duration <= 0) {
      return;
    }

    if (event.key === "ArrowLeft") {
      audio.currentTime = Math.max(audio.currentTime - 5, 0);
    } else if (event.key === "ArrowRight") {
      audio.currentTime = Math.min(audio.currentTime + 5, audio.duration);
    } else {
      return;
    }

    event.preventDefault();
    updateProgress();
  });
}

initMusicPage();
