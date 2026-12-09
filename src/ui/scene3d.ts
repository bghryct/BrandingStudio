import { create } from 'zustand';
import type { AnimationMode, LightingPreset, LightingOptions, BackdropPreset, ToneMappingId } from '../three/types';
import type { EnvPreset } from '../three/env';
import type { DrinkSetting } from '../engine/drink';

/** 3D scene settings, remembered per browser (kept apart from the viewer so the shell can toggle the panel without loading three.js). */
interface SceneSettings {
  mode: AnimationMode;
  loop: boolean;
  speed: number;
  lighting: LightingPreset;
  light: Partial<LightingOptions>;
  backdrop: BackdropPreset;
  color: string;
  color2: string;
  ground: boolean;
  /** A solid backdrop's background light (0–1): a glow behind the product. */
  glow: number;
  fov: number;
  panel: boolean;
  /** Show the brand's other products around the hero product. */
  lineup: boolean;
  /** The line-up: every product, or only those of the hero's kind (a range of flavours). */
  /** Everything, only this kind of product, or this product's category (a stationery set). */
  lineupKind: 'all' | 'same' | 'family';
  /** Reflections and bounce light: a studio HDRI, or 'auto' (follows the lighting preset). */
  env: 'auto' | EnvPreset;
  tone: ToneMappingId;
  /** Black and white: the live view, stills, photos and videos (the Noir look turns it on). */
  mono: boolean;
  /** Refreshing: condensation on cans, bottles and cups. */
  dew: number;
  dewSize: number;
  drips: boolean;
  frost: number;
  /** Ice cubes on the floor, crushed-ice bed, a glass on set and its drink. */
  ice: number;
  iceBed: boolean;
  glass: boolean;
  /** What a can or bottle pours: Automatic reads it off the product (beer for a beer can). */
  liquid: DrinkSetting;
  liquidColor: string | null;
  glassIce: number;
  /** Saved after Automatic existed (a saved Cola is then the user's own choice). */
  drinkAuto: boolean;
}

const DEFAULTS: SceneSettings = {
  mode: 'turntable', loop: true, speed: 1,
  lighting: 'studio', light: {}, backdrop: 'studio-sweep', color: '#d8d8d6', color2: '#b4b3b0', ground: true, glow: 0,
  fov: 30, panel: true, lineup: false, lineupKind: 'all',
  env: 'auto', tone: 'neutral', mono: false,
  dew: 0, dewSize: 1, drips: true, frost: 0.4, ice: 0, iceBed: false, glass: false, liquid: 'auto', liquidColor: null, glassIce: 2, drinkAuto: true,
};

function load(): SceneSettings {
  try {
    const raw = localStorage.getItem('brs.scene3d');
    if (!raw) return DEFAULTS;
    const saved = JSON.parse(raw);
    // Cola was the drink before Automatic existed: settings saved with it move to Automatic once.
    if (!saved.drinkAuto) { if (saved.liquid === 'cola') saved.liquid = 'auto'; saved.drinkAuto = true; }
    return { ...DEFAULTS, ...saved };
  } catch {
    return DEFAULTS;
  }
}

export const useScene3D = create<SceneSettings & { set: (p: Partial<SceneSettings>) => void }>((set, get) => ({
  ...load(),
  set: (p) => {
    set(p);
    try { const { set: _s, ...rest } = { ...get(), ...p }; void _s; localStorage.setItem('brs.scene3d', JSON.stringify(rest)); } catch { /* storage unavailable */ }
  },
}));
