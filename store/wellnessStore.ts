/**
 * Global wellness player store (Zustand v5).
 * Holds mini-player state that persists across tab navigation.
 */
import { create } from 'zustand';
import type { AmbienceType } from '@/data/wellness';
import type { FinDePractica } from '@/lib/practicaLogic';

export type SessionType = 'binaural' | 'meditation' | 'breathing' | 'movement' | 'sleep' | null;
export type SubscriptionTier = 'free' | 'premium' | 'premium_plus';

// ─── Weekly activity: index 0 = Monday, 6 = Sunday ────────────────────────────
export type WeeklyActivity = [boolean, boolean, boolean, boolean, boolean, boolean, boolean];

export interface WellnessPlayer {
  isPlaying: boolean;
  isPaused: boolean;
  type: SessionType;
  sessionName: string;
  leftHz: number;
  rightHz: number;
  bgTrack: AmbienceType;
  waveVolume: number;
  bgVolume: number;
  elapsedSeconds: number;
  targetSeconds: number;   // 0 = infinite
  minimized: boolean;
  /** Date.now() del inicio: identifica la práctica al guardarla. */
  startedAt: number;
  metadata?: Record<string, unknown>;
}

export interface WellnessUser {
  subscriptionTier: SubscriptionTier;
  streak: number;
  totalWellnessMinutes: number;
  weeklyActivity: WeeklyActivity;
  favorites: string[];  // sessionName identifiers
}

interface WellnessStore {
  player: WellnessPlayer;
  user: WellnessUser;

  startSession: (config: {
    type: Exclude<SessionType, null>;
    sessionName: string;
    leftHz?: number;
    rightHz?: number;
    bgTrack?: AmbienceType;
    waveVolume?: number;
    bgVolume?: number;
    targetSeconds?: number;
    metadata?: Record<string, unknown>;
  }) => void;

  /** Termina la práctica y la guarda (components/RegistroPracticas), entera o a medias. */
  stopSession: (fin?: FinDePractica) => void;
  pauseSession: () => void;
  resumeSession: () => void;
  minimizePlayer: () => void;
  expandPlayer: () => void;
  setVolumes: (wave: number, bg: number) => void;
  setElapsed: (seconds: number) => void;
  setUserData: (data: Partial<WellnessUser>) => void;
  toggleFavorite: (sessionName: string) => void;
}

// ─── Defaults ─────────────────────────────────────────────────────────────────
const defaultPlayer: WellnessPlayer = {
  isPlaying:      false,
  isPaused:       false,
  type:           null,
  sessionName:    '',
  leftHz:         200,
  rightHz:        210,
  bgTrack:        'none',
  waveVolume:     0.6,
  bgVolume:       0.4,
  elapsedSeconds: 0,
  targetSeconds:  600,
  minimized:      false,
  startedAt:      0,
};

// Quien guarda: uno solo, en la raíz. Ninguna pantalla guarda por su cuenta.
type AlTerminar = (p: WellnessPlayer, fin?: FinDePractica) => void;
let alTerminar: AlTerminar | null = null;
export function alTerminarPractica(fn: AlTerminar): () => void {
  alTerminar = fn;
  return () => { if (alTerminar === fn) alTerminar = null; };
}

const defaultUser: WellnessUser = {
  subscriptionTier:    'free',
  streak:              0,
  totalWellnessMinutes: 0,
  weeklyActivity:      [false, false, false, false, false, false, false],
  favorites:           [],
};

// ─── Store ────────────────────────────────────────────────────────────────────
export const useWellnessStore = create<WellnessStore>((set, get) => ({
  player: { ...defaultPlayer },
  user:   { ...defaultUser   },

  startSession: (config) => {
    const previa = get().player;
    if (previa.type) alTerminar?.(previa); // empezar otra no borra la que iba
    set(() => ({
      player: {
        ...defaultPlayer,
        ...config,
        isPlaying:      true,
        elapsedSeconds: 0,
        leftHz:         config.leftHz  ?? 200,
        rightHz:        config.rightHz ?? 210,
        bgTrack:        config.bgTrack ?? 'none',
        waveVolume:     config.waveVolume ?? 0.6,
        bgVolume:       config.bgVolume   ?? 0.4,
        targetSeconds:  config.targetSeconds ?? 600,
        minimized:      false,
        startedAt:      Date.now(),
      },
    }));
  },

  stopSession: (fin) => {
    const p = get().player;
    set(() => ({ player: { ...defaultPlayer } }));
    if (p.type) alTerminar?.(p, fin);
  },

  pauseSession: () =>
    set((s) => ({ player: { ...s.player, isPaused: true, isPlaying: false } })),

  resumeSession: () =>
    set((s) => ({ player: { ...s.player, isPaused: false, isPlaying: true } })),

  minimizePlayer: () =>
    set((s) => ({ player: { ...s.player, minimized: true } })),

  expandPlayer: () =>
    set((s) => ({ player: { ...s.player, minimized: false } })),

  setVolumes: (wave, bg) =>
    set((s) => ({ player: { ...s.player, waveVolume: wave, bgVolume: bg } })),

  setElapsed: (seconds) =>
    set((s) => ({ player: { ...s.player, elapsedSeconds: seconds } })),

  setUserData: (data) =>
    set((s) => ({ user: { ...s.user, ...data } })),

  toggleFavorite: (sessionName) =>
    set((s) => {
      const favs = s.user.favorites ?? [];
      const next = favs.includes(sessionName)
        ? favs.filter((f) => f !== sessionName)
        : [...favs, sessionName];
      return { user: { ...s.user, favorites: next } };
    }),
}));
