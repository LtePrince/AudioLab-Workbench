"use client";
import { useCallback, useEffect, useRef, useState } from "react";

export function usePlayback(duration: number) {
  const ref = useRef<HTMLAudioElement>(null);
  const [cursor, set] = useState(0);
  const [playing, play] = useState(false);
  const [muted, mute] = useState(false);
  const [failure, report] = useState("");

  useEffect(() => {
    const audio = ref.current;
    return () => audio?.pause();
  }, []);

  const sync = useCallback(() => {
    if (ref.current) set(Math.min(duration, ref.current.currentTime));
  }, [duration]);
  useEffect(() => {
    const audio = ref.current;
    if (!audio) return;
    const start = () => {
      play(true);
      report("");
    };
    const stop = () => {
      play(false);
      sync();
    };
    const fail = () =>
      report("浏览器无法播放此音频，请检查音频格式和服务连接。");
    audio.addEventListener("play", start);
    audio.addEventListener("pause", stop);
    audio.addEventListener("ended", stop);
    audio.addEventListener("timeupdate", sync);
    audio.addEventListener("seeked", sync);
    audio.addEventListener("error", fail);
    return () => {
      audio.removeEventListener("play", start);
      audio.removeEventListener("pause", stop);
      audio.removeEventListener("ended", stop);
      audio.removeEventListener("timeupdate", sync);
      audio.removeEventListener("seeked", sync);
      audio.removeEventListener("error", fail);
    };
  }, [sync]);
  useEffect(() => {
    if (!playing) return;
    let id = 0;
    const frame = () => {
      sync();
      id = requestAnimationFrame(frame);
    };
    id = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(id);
  }, [playing, sync]);

  const toggle = useCallback(async () => {
    const audio = ref.current;
    if (!audio) return;
    if (!audio.paused) {
      audio.pause();
      return;
    }
    try {
      await audio.play();
    } catch (e) {
      if ((e as Error).name !== "AbortError")
        report("播放失败，请检查音频格式或连接。");
    }
  }, []);
  const seekTo = useCallback(
    (seconds: number) => {
      if (!ref.current) return;
      const value = Math.max(0, Math.min(seconds, duration));
      ref.current.currentTime = value;
      set(value);
    },
    [duration],
  );
  const silence = () => {
    if (ref.current) {
      ref.current.muted = !muted;
      mute(!muted);
    }
  };
  return { ref, cursor, playing, muted, failure, toggle, seekTo, silence };
}
