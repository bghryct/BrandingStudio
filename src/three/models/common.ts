import { Group, Mesh, type Material, type Object3D, type Texture } from 'three';
import type { Dieline, Opts } from '../../products/types';
import type { SurfaceTextures } from '../types';
import type { Composite } from '../finishing';
import type { DewTarget } from '../dew';
import type { PourSource } from '../pour';

/**
 * Have a material mirror the lit studio room instead of the look's environment (the scene does it:
 * ProductScene.roomReflections). For flat metal seen square on, which otherwise mirrors the dim
 * space in front of it and reads as one dull colour (brass as mustard). `metalOnly`: the material
 * mixes metal with enamel or ink through a metalness map, and only the metal takes the extra light.
 */
export function mirrorRoom<T extends Material>(m: T, strength: number, metalOnly = false): T {
  m.userData.roomReflections = strength;
  if (metalOnly) m.userData.roomMetalOnly = true;
  return m;
}

export interface PoseParams {
  /** 0 = flat sheet … 1 = assembled (cartons, pillow). */
  fold: number;
  /** 0 = closed … 1 = open / pulled out (tube lid, sleeve tray). */
  open: number;
  /** Rotation of a rolling product about its own axis (rad). */
  roll: number;
  /** Pour progress (0 = not pouring … 1): bottles drop their closure and empty. */
  pour?: number;
}

export interface ModelInput {
  template: string;
  options: Opts;
  dieline: Dieline;
  /** Scene units per pt (thickness and attenuation distances in physical units). */
  scale: number;
  anisotropy: number;
  /** The brand, for sample copy some models show in 3D only (the typed letter on a letterhead). */
  brand?: { name: string; bodyFamily: string };
}

export interface ProductModel {
  readonly group: Group;
  pose(p: PoseParams): void;
  applyTextures(tex: SurfaceTextures): void;
  dispose(): void;
  info: {
    /** Lies on the ground rather than standing (cards, letterhead, pillow). */
    lying?: boolean;
    /** Radius of a cylinder that can roll on its side (cans). */
    rollRadius?: number;
    /** A round body whose artwork wraps it, its middle at the front (+z); set where rollRadius isn't. */
    round?: boolean;
    /** Its label is on the front face (a flacon): in a line-up it turns to the lens like a round pack. */
    faceLens?: boolean;
    /** Clear glass with liquid inside: on a dark set it needs light behind it to read at all. */
    glass?: boolean;
    /** Fixed to a wall (a reception sign): seen nearly front-on and never turned round. Meshes
     *  flagged `userData.surround` (the wall) fill the view but don't set its frame. */
    mounted?: boolean;
    /** Camera elevation at rest (radians), for a pack whose main face is its top (a sleeve, a mailer). */
    elevation?: number;
    /** Lying, and laid out as a flat lay of its own (a folder open beside a closed one): seen from higher. */
    spread?: boolean;
    hasFold?: boolean;
    hasOpen?: boolean;
    /** Revolved outer surface and materials that take condensation. */
    dew?: DewTarget;
    /** Where it pours from (cans and bottles). */
    pour?: PourSource;
  };
}

/** Owns GPU resources of a model so dispose() frees them all. */
export class Bag {
  private readonly items = new Set<{ dispose(): void }>();
  composites = new Map<string, Composite>();
  add<T extends { dispose(): void }>(x: T): T { this.items.add(x); return x; }
  mesh(geometry: Mesh['geometry'], material: Material | Material[], parent?: Object3D, shadow = true): Mesh {
    const m = new Mesh(geometry, material);
    m.castShadow = shadow;
    m.receiveShadow = shadow;
    this.add(geometry);
    for (const mat of Array.isArray(material) ? material : [material]) this.add(mat);
    parent?.add(m);
    return m;
  }
  texture(t: Texture): Texture { this.items.add(t); return t; }
  setComposite(key: string, c: Composite) { this.composites.get(key)?.dispose(); this.composites.set(key, c); }
  /** Resources made for `key` on each texture pass: the previous pass's are disposed (they piled up until the model went). */
  private readonly keyed = new Map<string, { dispose(): void }[]>();
  keep<T extends { dispose(): void }>(key: string, ...items: T[]): T[] {
    for (const x of this.keyed.get(key) ?? []) if (!items.includes(x as T)) x.dispose();
    this.keyed.set(key, items);
    return items;
  }
  /** One resource per key for the model's life (made on first use). */
  once<T extends { dispose(): void }>(key: string, make: () => T): T {
    const hit = this.keyed.get(key)?.[0] as T | undefined;
    return hit ?? this.keep(key, make())[0];
  }
  dispose() {
    for (const x of this.items) x.dispose();
    this.items.clear();
    for (const list of this.keyed.values()) for (const x of list) x.dispose();
    this.keyed.clear();
    for (const c of this.composites.values()) c.dispose();
    this.composites.clear();
  }
}
