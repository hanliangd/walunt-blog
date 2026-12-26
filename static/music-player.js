const DEFAULT_LYRIC = "不坠青云之志";

function formatTime(value) {
  if (!Number.isFinite(value) || value < 0) {
    return "00:00";
  }

  const totalSeconds = Math.floor(value);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;

  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

function parseLrc(text) {
  const groupedLines = new Map();
  const linePattern = /^\[(\d{2,3}):(\d{2})(?:\.(\d{2,3}))?\](.*)$/;

  for (const rawLine of text.split(/\r?\n/)) {
    const match = rawLine.trim().match(linePattern);
    if (!match) {
      continue;
    }

    const [, minuteText, secondText, fractionText = "", lyricText] = match;
    const fraction = fractionText
      ? Number(fractionText) / 10 ** fractionText.length
      : 0;

    const time = Number(minuteText) * 60 + Number(secondText) + fraction;

    const content = lyricText.trim();
    if (!content) {
      continue;
    }

    const timeKey = time.toFixed(3);

    if (!groupedLines.has(timeKey)) {
      groupedLines.set(timeKey, {
        time,
        lines: [],
      });
    }

    groupedLines.get(timeKey).lines.push(content);
  }

  return Array.from(groupedLines.values()).sort((a, b) => a.time - b.time);
}

async function loadTracks() {
  const response = await fetch("/api/music", {
    headers: { Accept: "application/json" },
  });

  if (!response.ok) {
    throw new Error(`音乐接口请求失败：${response.status}`);
  }

  const tracks = await response.json();
  return Array.isArray(tracks) ? tracks : [];
}

async function initMusicPlayer() {
  const card = document.getElementById("musicCard");
  const lyricElement = document.getElementById("homeLyric");

  if (!card || !lyricElement) {
    return;
  }

  const defaultLyric = lyricElement.textContent.trim() || DEFAULT_LYRIC;
  lyricElement.textContent = defaultLyric;

  const audio = new Audio();
  audio.preload = "metadata";

  let tracks = [];
  let currentIndex = 0;
  let lyrics = [];
  let activeLyricIndex = -1;
  let isSeeking = false;
  let lyricRequestId = 0;

  try {
    tracks = await loadTracks();
    if (tracks.length === 0) {
      card.dataset.state = "empty";
      card.innerHTML = '<p class="music-loading">暂无音乐</p>';
      return;
    }

    renderPlayer(card, tracks[0]);

    const image = card.querySelector("[data-music-cover]");
    const title = card.querySelector("[data-music-title]");
    const artist = card.querySelector("[data-music-artist]");
    const status = card.querySelector("[data-music-status]");
    const toggle = card.querySelector("[data-music-toggle]");
    const playIcon = card.querySelector("[data-music-play-icon]");
    const currentTime = card.querySelector("[data-music-current]");
    const duration = card.querySelector("[data-music-duration]");
    const progress = card.querySelector("[data-music-progress]");
    const progressDot = card.querySelector("[data-music-dot]");
    const previousButton = card.querySelector("[data-music-prev]");
    const nextButton = card.querySelector("[data-music-next]");

    const canSwitchTrack = tracks.length > 1;
    audio.loop = !canSwitchTrack;

    for (const button of [previousButton, nextButton]) {
      button.classList.toggle("music-disabled", !canSwitchTrack);
      button.setAttribute("aria-disabled", String(!canSwitchTrack));
      button.tabIndex = canSwitchTrack ? 0 : -1;
    }

    function setStatus(text) {
      status.textContent = text;
    }

    function renderLyric(lines) {
      if (!lines || lines.length === 0) {
        lyricElement.textContent = defaultLyric;
        lyricElement.classList.remove("is-lyric");
        return;
      }

      const lineElements = lines.map((text) => {
        const line = document.createElement("span");
        line.className = "lyric-line";
        line.textContent = text;
        return line;
      });

      lyricElement.replaceChildren(...lineElements);
      lyricElement.classList.add("is-lyric");
    }

    function syncLyric() {
      if (audio.paused || lyrics.length === 0) {
        renderLyric(null);
        return;
      }

      let nextIndex = -1;

      for (let index = 0; index < lyrics.length; index += 1) {
        if (lyrics[index].time <= audio.currentTime + 0.05) {
          nextIndex = index;
        } else {
          break;
        }
      }

      if (nextIndex === activeLyricIndex) {
        return;
      }

      activeLyricIndex = nextIndex;

      renderLyric(nextIndex >= 0 ? lyrics[nextIndex].lines : null);
    }

    function updateProgress() {
      const current = Number.isFinite(audio.currentTime)
        ? audio.currentTime
        : 0;
      const total = Number.isFinite(audio.duration) ? audio.duration : 0;
      const ratio = total > 0 ? Math.min(current / total, 1) : 0;

      currentTime.textContent = formatTime(current);
      duration.textContent = formatTime(total);
      progressDot.style.left = `${ratio * 100}%`;
      progress.setAttribute("aria-valuenow", String(Math.round(ratio * 100)));

      syncLyric();
    }

    function setPlayingState(isPlaying) {
      card.classList.toggle("is-playing", isPlaying);
      card.dataset.state = isPlaying ? "playing" : "paused";

      playIcon.textContent = isPlaying ? "Ⅱ" : "▶";
      toggle.setAttribute("aria-label", isPlaying ? "暂停" : "播放");
      const playbackText = canSwitchTrack
        ? "正在播放 · 列表循环"
        : "正在播放 · 单曲循环";
      setStatus(isPlaying ? playbackText : "已暂停");
    }

    async function togglePlayback() {
      if (audio.paused) {
        try {
          await audio.play();
        } catch (error) {
          console.error(error);
          setStatus("浏览器阻止了播放，请再次点击");
        }
      } else {
        audio.pause();
      }
    }

    toggle.addEventListener("click", togglePlayback);
    toggle.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        togglePlayback();
      }
    });

    async function selectTrack(index, shouldPlay = false) {
      currentIndex = (index + tracks.length) % tracks.length;
      const track = tracks[currentIndex];

      audio.pause();
      activeLyricIndex = -1;
      lyrics = [];
      isSeeking = false;

      lyricElement.textContent = defaultLyric;
      lyricElement.classList.remove("is-lyric");

      image.src = track.cover_url;
      image.alt = `${track.title} - ${track.artist}`;
      title.textContent = track.title;
      artist.textContent = track.artist;

      currentTime.textContent = "00:00";
      duration.textContent = "00:00";
      progressDot.style.left = "0%";
      progress.setAttribute("aria-valuenow", "0");

      card.setAttribute("aria-label", `${track.title} 音乐播放器`);
      card.dataset.state = "ready";
      setStatus("点击播放");

      audio.src = track.audio_url;
      audio.load();
      loadLyrics(track.lyric_url);

      if (shouldPlay) {
        try {
          await audio.play();
        } catch (error) {
          if (error.name === "AbortError") {
            return;
          }

          console.error(error);
          setStatus("浏览器阻止了播放，请再次点击");
        }
      }
    }

    function moveTrack(step) {
      if (!canSwitchTrack) {
        return;
      }

      const shouldPlay = !audio.paused;
      selectTrack(currentIndex + step, shouldPlay);
    }

    function bindControl(element, handler) {
      element.addEventListener("click", handler);
      element.addEventListener("keydown", (event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          handler();
        }
      });
    }

    bindControl(previousButton, () => moveTrack(-1));
    bindControl(nextButton, () => moveTrack(1));

    function seekFromPointer(event) {
      if (!Number.isFinite(audio.duration) || audio.duration <= 0) {
        return;
      }

      const rect = progress.getBoundingClientRect();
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
      if (!Number.isFinite(audio.duration)) {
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

    audio.addEventListener("loadedmetadata", updateProgress);
    audio.addEventListener("durationchange", updateProgress);
    audio.addEventListener("timeupdate", updateProgress);

    audio.addEventListener("play", () => {
      setPlayingState(true);
    });

    audio.addEventListener("pause", () => {
      activeLyricIndex = -1;
      setPlayingState(false);
      syncLyric();
    });

    audio.addEventListener("ended", () => {
      if (canSwitchTrack) {
        selectTrack(currentIndex + 1, true);
      }
    });

    audio.addEventListener("error", () => {
      card.dataset.state = "error";
      card.classList.remove("is-playing");
      setStatus("音乐加载失败，请稍后重试");
      lyricElement.textContent = defaultLyric;
      lyricElement.classList.remove("is-lyric");
    });

    async function loadLyrics(url) {
      const requestId = ++lyricRequestId;

      if (!url) {
        lyrics = [];
        return;
      }

      try {
        const response = await fetch(url);
        if (!response.ok) {
          throw new Error(`歌词请求失败：${response.status}`);
        }

        const text = await response.text();
        const parsedLyrics = parseLrc(text);
        if (requestId === lyricRequestId) {
          lyrics = parsedLyrics;
        }
      } catch (error) {
        console.error(error);
        if (requestId === lyricRequestId) {
          lyrics = [];
        }
      }
    }

    await selectTrack(0);
  } catch (error) {
    console.error(error);
    card.dataset.state = "error";
    card.innerHTML = '<p class="music-loading">音乐加载失败，请稍后重试</p>';
    lyricElement.textContent = defaultLyric;
    lyricElement.classList.remove("is-lyric");
  }
}

function renderPlayer(card, track) {
  card.innerHTML = `
    <div class="song">
      <img data-music-cover alt="" />
      <div class="media-name">
        <div>CLOUD MUSIC</div>
        <h2 data-music-title></h2>
        <span data-music-artist></span>
      </div>
    </div>

    <p data-music-status>正在准备音频…</p>

    <div class="timeline">
      <span data-music-current>00:00</span>
      <div
        class="music-progress"
        data-music-progress
        role="slider"
        tabindex="0"
        aria-label="播放进度"
        aria-valuemin="0"
        aria-valuemax="100"
        aria-valuenow="0"
      >
        <span data-music-dot></span>
      </div>
      <span data-music-duration>00:00</span>
    </div>

    <div class="control">
      <span
        class="iconfont music-disabled"
        data-music-prev
        role="button"
        tabindex="-1"
        aria-disabled="true"
        aria-label="上一首"
      >&#xe63c;</span>

      <div
        data-music-toggle
        role="button"
        tabindex="0"
        aria-label="播放"
      >
        <span data-music-play-icon>▶</span>
      </div>

      <span
        class="iconfont music-disabled"
        data-music-next
        role="button"
        tabindex="-1"
        aria-disabled="true"
        aria-label="下一首"
      >&#xe63e;</span>
    </div>
  `;

  card.setAttribute("aria-label", `${track.title} 音乐播放器`);
}

initMusicPlayer();
