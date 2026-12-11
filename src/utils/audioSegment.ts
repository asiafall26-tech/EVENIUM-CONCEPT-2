/**
 * Plays only part of a track: from `start` to `end` (seconds), looping on that part by default.
 * `end` <= `start` (e.g. 0) means "until the end of the track".
 */
export interface AudioRange {
  start: number;
  end: number;
}

export interface BindSegmentOptions {
  /** Loop inside the chosen excerpt (default true). Set false for one-shot preview. */
  loop?: boolean;
  /** Called when a non-looping excerpt reaches its end. */
  onSegmentEnd?: () => void;
}

type AudioWithSync = HTMLAudioElement & { __evSyncSegment?: () => void };

/** Normalises a saved range (missing / negative values become 0) */
export function cleanRange(start?: number | null, end?: number | null): AudioRange {
  const s = Number.isFinite(start) && (start as number) > 0 ? Math.round((start as number) * 10) / 10 : 0;
  const e = Number.isFinite(end) && (end as number) > s ? Math.round((end as number) * 10) / 10 : 0;
  return { start: s, end: e };
}

/** Strips any `#t=...` media fragment so stored audio URLs stay clean */
export function stripAudioFragment(url?: string | null): string {
  return String(url || "").replace(/#t=[^#]*$/i, "");
}

/**
 * Appends a standard W3C Media Fragment (`#t=start,end`) when an excerpt is chosen,
 * giving mobile & desktop browsers a native hint to start buffering directly at `start`.
 */
export function withAudioFragment(url?: string | null, start?: number | null, end?: number | null): string {
  const clean = stripAudioFragment(url);
  if (!clean || /^blob:|^data:/i.test(clean)) return clean;
  const r = cleanRange(start, end);
  if (r.start <= 0 && r.end <= 0) return clean;
  return clean + "#t=" + r.start + (r.end > r.start ? "," + r.end : "");
}

/** Forces an audio element bound with `bindSegment` to re-align immediately with its current range */
export function syncSegment(audio?: HTMLAudioElement | null): void {
  (audio as AudioWithSync | null | undefined)?.__evSyncSegment?.();
}

/**
 * Keeps `audio` inside the range returned by `getRange` (read on every event, so it can change live).
 * Uses a temporary mute guard while seeking so 0:00 never leaks audibly on iOS Safari / Chrome.
 * Returns a cleanup function.
 */
export function bindSegment(
  audio: HTMLAudioElement,
  getRange: () => AudioRange,
  options?: BindSegmentOptions,
): () => void {
  const loop = options?.loop !== false;
  audio.loop = loop;
  let segMuted = false;

  const targetStart = (r: AudioRange) => {
    const dur = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : 0;
    return dur && r.start >= dur - 0.5 ? Math.max(0, dur - 0.5) : r.start;
  };

  const restoreMute = () => {
    if (!segMuted) return;
    segMuted = false;
    audio.muted = false;
  };

  const outside = () => {
    const r = getRange();
    const s = targetStart(r);
    const cur = audio.currentTime || 0;
    return (s > 0 && cur < s - 0.3) || (r.end > s && cur >= r.end - 0.05);
  };

  const seekToStart = (allowMute: boolean) => {
    const r = getRange();
    const s = targetStart(r);
    if (s <= 0) {
      restoreMute();
      return;
    }
    if (allowMute && !audio.muted) {
      segMuted = true;
      audio.muted = true;
    }
    try {
      audio.currentTime = s;
    } catch {
      // metadata not loaded yet: readiness events will retry
    }
    if (audio.currentTime >= s - 0.35) {
      restoreMute();
    }
  };

  const ensureStart = () => {
    const r = getRange();
    const s = targetStart(r);
    const cur = audio.currentTime || 0;
    if (s > 0 && cur < s - 0.3) {
      seekToStart(!audio.paused);
    } else if (r.end > s && cur >= r.end - 0.05) {
      if (loop) {
        seekToStart(!audio.paused);
      } else {
        audio.pause();
        seekToStart(false);
        restoreMute();
        options?.onSegmentEnd?.();
      }
    } else {
      restoreMute();
    }
  };

  const onPlay = () => {
    if (outside()) seekToStart(true);
  };

  const onSeeked = () => {
    const r = getRange();
    const s = targetStart(r);
    if (s <= 0 || audio.currentTime >= s - 0.35) restoreMute();
  };

  const onTime = () => {
    if (audio.paused) return;
    ensureStart();
  };

  const READY_EVENTS = [
    "loadedmetadata",
    "durationchange",
    "loadeddata",
    "canplay",
    "canplaythrough",
    "progress",
    "playing",
  ] as const;

  audio.addEventListener("play", onPlay);
  audio.addEventListener("seeked", onSeeked);
  audio.addEventListener("timeupdate", onTime);
  READY_EVENTS.forEach((ev) => audio.addEventListener(ev, ensureStart));

  (audio as AudioWithSync).__evSyncSegment = () => {
    const r = getRange();
    const s = targetStart(r);
    const cur = audio.currentTime || 0;
    if (cur < s - 0.3 || (r.end > s && cur >= r.end - 0.05)) {
      seekToStart(!audio.paused);
    }
  };

  if (audio.readyState >= 1) ensureStart();

  return () => {
    restoreMute();
    delete (audio as AudioWithSync).__evSyncSegment;
    audio.removeEventListener("play", onPlay);
    audio.removeEventListener("seeked", onSeeked);
    audio.removeEventListener("timeupdate", onTime);
    READY_EVENTS.forEach((ev) => audio.removeEventListener(ev, ensureStart));
  };
}

/** "75.4" → "1:15" */
export function formatTime(sec: number) {
  if (!Number.isFinite(sec) || sec < 0) sec = 0;
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}
