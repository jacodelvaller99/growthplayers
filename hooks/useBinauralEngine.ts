/**
 * useBinauralEngine — React hook wrapping lib/binaural.ts
 *
 * Audio handle lives at module level so it persists across component unmounts
 * (user navigates away → mini player still works).
 * Zustand store holds all reactive UI state.
 */
import { useCallback } from 'react';

import { createBinauralAudio, type BinauralAudioHandle } from '@/lib/binaural';
import { createNarrationPlayer, type NarrationHandle, type NarrationPhase } from '@/lib/narrationPlayer';
import type { AmbienceType } from '@/data/wellness';
import { useWellnessStore } from '@/store/wellnessStore';

// ─── Module-level audio singleton ────────────────────────────────────────────
let _handle: BinauralAudioHandle | null = null;
let _narration: NarrationHandle | null = null;
let _timer: ReturnType<typeof setInterval> | null = null;
let _startMs = 0;

/** Stop audio and timer globally (callable outside of React) */
export function stopBinauralGlobal(): void {
  if (_timer) { clearInterval(_timer); _timer = null; }
  _handle?.stop();
  _handle = null;
  _narration?.stop();
  _narration = null;
}

export interface BinauralConfig {
  carrierHz:     number;
  beatHz:        number;
  sessionName:   string;
  /** 'sleep' desde Sueño; por defecto, sonidos. */
  type?:         'binaural' | 'sleep';
  metadata?:     Record<string, unknown>;
  targetSeconds: number;    // 0 = infinite
  ambience?:     AmbienceType;
  waveVolume?:   number;    // 0–1
  bgVolume?:     number;    // 0–1
  musicUrl?:     string;    // cama musical Suno (opcional, degrada a nada)
  /**
   * Voz de Norman guiando la sesión encima de la cama. Las fases traen ya
   * resuelta su URL (`normanVoiceUrl`) y su duración — el engine no sabe de
   * catálogos, solo reproduce. Si falta, la sesión suena como siempre: cama
   * y binaural sin voz.
   */
  narration?:    NarrationPhase[];
}

// ─── Hook ─────────────────────────────────────────────────────────────────────
export function useBinauralEngine() {
  const startSession = useWellnessStore((s) => s.startSession);
  const stopSession  = useWellnessStore((s) => s.stopSession);
  const setElapsed   = useWellnessStore((s) => s.setElapsed);
  const setVolumes   = useWellnessStore((s) => s.setVolumes);
  const player       = useWellnessStore((s) => s.player);

  // ── start ──────────────────────────────────────────────────────────────────
  const start = useCallback((cfg: BinauralConfig) => {
    // Kill any running session first
    stopBinauralGlobal();

    const wv = cfg.waveVolume ?? 0.6;
    const bv = cfg.bgVolume   ?? 0.4;

    // Web: Web Audio oscillators + procedural ambience. Native: createBinauralAudio
    // degrades internally to a looped Suno music-bed via expo-av (see lib/binaural.ts).
    const h = createBinauralAudio(cfg.carrierHz, cfg.beatHz, cfg.musicUrl);
    if (h) {
      _handle = h;
      h.start();
      h.setVolume(wv);
      h.setAmbienceVolume(bv);
      if (cfg.ambience && cfg.ambience !== 'none') h.setAmbience(cfg.ambience);
    }

    // Voz de Norman por encima. El player de narración NO gestiona la cama
    // aquí (ya la lleva `_handle` con su propio timer y mini-player): solo
    // reproduce la voz y avisa por `onDuck` cuándo bajar el binaural, para
    // que la voz no compita con el tono.
    if (cfg.narration?.length) {
      const n = createNarrationPlayer({
        phases: cfg.narration,
        onDuck: (ducked) => _handle?.setVolume(ducked ? wv * 0.35 : wv),
      });
      if (n) { _narration = n; n.start(); }
    }

    startSession({
      type:          cfg.type ?? 'binaural',
      metadata:      cfg.metadata,
      sessionName:   cfg.sessionName,
      leftHz:        cfg.carrierHz,
      rightHz:       cfg.carrierHz + cfg.beatHz,
      bgTrack:       cfg.ambience ?? 'none',
      waveVolume:    wv,
      bgVolume:      bv,
      targetSeconds: cfg.targetSeconds,
    });

    // Timer
    _startMs = Date.now();
    const mia = useWellnessStore.getState().player.startedAt;
    _timer = setInterval(() => {
      // Empezó otra práctica: este sonido y su reloj ya no mandan.
      if (useWellnessStore.getState().player.startedAt !== mia) { stopBinauralGlobal(); return; }
      const elapsed = Math.round((Date.now() - _startMs) / 1000);
      setElapsed(elapsed);

      // Auto-stop when target reached (targetSeconds > 0)
      if (cfg.targetSeconds > 0 && elapsed >= cfg.targetSeconds) {
        stopBinauralGlobal();
        useWellnessStore.getState().stopSession();
      }
    }, 500);
  }, [startSession, setElapsed]);

  // ── stop ───────────────────────────────────────────────────────────────────
  const stop = useCallback(() => {
    stopBinauralGlobal();
    stopSession();
  }, [stopSession]);

  // ── set volumes (live) ─────────────────────────────────────────────────────
  const updateVolumes = useCallback((wave: number, bg: number) => {
    _handle?.setVolume(wave);
    _handle?.setAmbienceVolume(bg);
    setVolumes(wave, bg);
  }, [setVolumes]);

  // ── set ambience (live) ────────────────────────────────────────────────────
  const setAmbience = useCallback((type: AmbienceType) => {
    _handle?.setAmbience(type);
  }, []);

  return { start, stop, updateVolumes, setAmbience, player };
}
