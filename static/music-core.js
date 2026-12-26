export const DEFAULT_LYRIC = "不坠青云之志";

export function formatTime(value) {
  if (!Number.isFinite(value) || value < 0) {
    return "00:00";
  }

  const totalSeconds = Math.floor(value);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;

  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

export function parseLrc(text) {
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

export function findActiveLyricIndex(lyrics, currentTime, tolerance = 0.05) {
  let nextIndex = -1;

  for (let index = 0; index < lyrics.length; index += 1) {
    if (lyrics[index].time <= currentTime + tolerance) {
      nextIndex = index;
    } else {
      break;
    }
  }

  return nextIndex;
}

export async function loadTracks(url = "/api/music") {
  const response = await fetch(url, {
    headers: { Accept: "application/json" },
  });

  if (!response.ok) {
    throw new Error(`音乐接口请求失败：${response.status}`);
  }

  const tracks = await response.json();
  return Array.isArray(tracks) ? tracks : [];
}
