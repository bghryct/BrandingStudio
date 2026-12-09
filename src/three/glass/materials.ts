/**
 * Materials for premium glass packaging: polished bottle glass with dark refracted edges, the
 * drink inside as its own volume (deep in the middle, light at the rim), its surface, cut crystal,
 * and the closure materials (natural cork, turned wood, polished stone, wire and foil hardware).
 */
import { Color, DoubleSide, FrontSide, MeshPhysicalMaterial } from 'three';
import { glassMaterial, type GlassKind } from '../build';
import type { Bag } from '../models/common';
import { glassFx, triplanar, type GlassFx } from './shader';
import { corkTextures, stoneTexture, woodTexture, type StoneKind, type WoodKind } from './textures';

/** Tinted glasses: their colour already darkens the edges, so they take the edge touches lighter. */
const DARK: Partial<Record<GlassKind, boolean>> = { amber: true, green: true, blue: true, black: true };

/**
 * Polished bottle glass: one crisp surface reflection (no clear-coat double image), dark refracted
 * edges and the given touches. `wall` sets how far it looks through (object units).
 */
export function polishedGlass(kind: GlassKind, wall: number, scale: number, fx: GlassFx): MeshPhysicalMaterial {
  const m = glassMaterial(kind, wall, scale);
  m.clearcoat = 0;
  m.specularIntensity = 1;
  m.envMapIntensity = kind === 'frosted' ? 1 : 1.35;
  m.ior = 1.52;
  glassFx(m, { edge: DARK[kind] ? 0.5 : 0.85, exponent: 2.2, edgeLight: 0.75, internal: DARK[kind] ? 0.35 : 0.7, sparkle: kind === 'frosted' ? 0 : 0.35, strips: kind === 'frosted' ? 6 : 18, ...fx });
  return m;
}

/** Cut crystal (caps, stoppers): heavy, bright, mirror-faceted. */
export function crystalMaterial(scale: number, size: number, tint = '#f6fbfa'): MeshPhysicalMaterial {
  const m = new MeshPhysicalMaterial({
    color: 0xffffff, metalness: 0, roughness: 0.01, transmission: 1, ior: 1.58, thickness: size,
    attenuationColor: new Color(tint), attenuationDistance: 400 * scale, specularIntensity: 1, envMapIntensity: 1.6, side: DoubleSide,
    dispersion: 0.25,
  });
  glassFx(m, { edge: 0.8, exponent: 1.7, internal: 1, sparkle: 0.6, strips: 14 });
  return m;
}

/**
 * The drink as its own volume inside the glass: its colour as attenuation over the path through it
 * (thin at the silhouette, deep in the middle), almost no reflection of its own (liquid against
 * glass). `depth` is the body's diameter; `darkness` deepens it (wine) or lightens it (perfume).
 */
export function liquidMaterial(color: string, depth: number, scale: number, glass: GlassKind, darkness = 1): MeshPhysicalMaterial {
  const c = new Color(color);
  // Tinted glass colours the light again on its way out through the far wall.
  const tint = GLASS_TINT[glass];
  if (tint) c.multiply(new Color(tint).lerp(new Color('#ffffff'), 0.35));
  const m = new MeshPhysicalMaterial({
    color: 0xffffff, metalness: 0, roughness: 0.015, transmission: 1, ior: 1.36, thickness: depth,
    attenuationColor: c, attenuationDistance: (depth * scale * 0.55) / Math.max(0.15, darkness), specularIntensity: 0.2, envMapIntensity: 0.6, side: DoubleSide,
  });
  glassFx(m, { thin: 0.15, backEdge: 0.95, exponent: 1.1, edgeLight: 0.6, ior: 1.36 });
  return m;
}

const GLASS_TINT: Partial<Record<GlassKind, string>> = { amber: '#a0501a', green: '#3d6a2d', blue: '#2850a8', black: '#2a2622' };

/**
 * The drink's surface seen from above (raster only: the volume's own top is hidden behind the
 * glass's front faces). A clean mirror of the room at grazing angles over the drink's colour.
 */
export function liquidSurfaceMaterial(color: string, depth: number, scale: number): MeshPhysicalMaterial {
  const m = new MeshPhysicalMaterial({
    color: 0xffffff, metalness: 0, roughness: 0.02, transmission: 1, ior: 1.36, thickness: depth * 0.5,
    attenuationColor: new Color(color), attenuationDistance: depth * scale * 0.4, specularIntensity: 1, envMapIntensity: 1.2, side: DoubleSide,
  });
  glassFx(m, { thin: 0.3 });
  return m;
}

/** Natural cork on revolved parts (their UVs count texture tiles; `repeat` scales them). */
export function corkMaterial(bag: Bag, repeatU: number, repeatV: number, fine = false): MeshPhysicalMaterial {
  const t = corkTextures(fine);
  bag.texture(t.map); bag.texture(t.bump);
  t.map.repeat.set(repeatU, repeatV);
  t.bump.repeat.set(repeatU, repeatV);
  return new MeshPhysicalMaterial({ color: 0xffffff, map: t.map, bumpMap: t.bump, bumpScale: 2.2, roughness: 0.88, metalness: 0, sheen: 0.25, sheenRoughness: 0.8, sheenColor: new Color('#e8c9a0') });
}

/** Turned / carved wood with a satin lacquer (grain in object space, `perUnit` tiles per object unit). */
export function woodMaterial(bag: Bag, kind: WoodKind, perUnit: number): MeshPhysicalMaterial {
  const map = bag.texture(woodTexture(kind));
  const m = new MeshPhysicalMaterial({ color: 0xffffff, map, roughness: kind === 'ebony' ? 0.32 : 0.42, metalness: 0, clearcoat: 0.55, clearcoatRoughness: 0.22 });
  triplanar(m, perUnit);
  return m;
}

/** Polished stone (marble, onyx). */
export function stoneMaterial(bag: Bag, kind: StoneKind, perUnit: number): MeshPhysicalMaterial {
  const map = bag.texture(stoneTexture(kind));
  const m = new MeshPhysicalMaterial({ color: 0xffffff, map, roughness: 0.16, metalness: 0, clearcoat: 0.8, clearcoatRoughness: 0.06 });
  triplanar(m, perUnit);
  return m;
}

export type Hardware = 'gold' | 'silver' | 'black' | 'copper';

const HARDWARE: Record<Hardware, { color: string; rough: number; metal: number }> = {
  gold: { color: '#d9b45f', rough: 0.2, metal: 1 },
  silver: { color: '#d9dcdf', rough: 0.18, metal: 1 },
  black: { color: '#26262a', rough: 0.32, metal: 0.75 },
  copper: { color: '#d08a5e', rough: 0.22, metal: 1 },
};

/** Polished wire, plaques and collars. */
export function hardwareMaterial(kind: string, roughness?: number): MeshPhysicalMaterial {
  const h = HARDWARE[kind as Hardware] ?? HARDWARE.silver;
  return new MeshPhysicalMaterial({ color: new Color(h.color), metalness: h.metal, roughness: roughness ?? h.rough, envMapIntensity: 1.2 });
}

/** Foil / lacquered closure metal in a colour and finish (metallic, matte, gloss). */
export function finishMaterial(color: string, finish: string): MeshPhysicalMaterial {
  if (finish === 'metallic') return new MeshPhysicalMaterial({ color: new Color(color), metalness: 0.9, roughness: 0.3, envMapIntensity: 1.2 });
  if (finish === 'gloss') return new MeshPhysicalMaterial({ color: new Color(color), metalness: 0.15, roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.04 });
  return new MeshPhysicalMaterial({ color: new Color(color), metalness: 0.1, roughness: 0.62 });
}

/**
 * Capsule foil: aluminium under a coloured lacquer. The lacquer's gloss keeps a crisp highlight
 * on even a black capsule, which as bare dark metal went dead black on a dark set.
 */
export function foilMaterial(color: string, finish: string): MeshPhysicalMaterial {
  if (finish === 'gloss') return finishMaterial(color, 'gloss');
  if (finish === 'matte') return new MeshPhysicalMaterial({ color: new Color(color), metalness: 0.35, roughness: 0.5, clearcoat: 0.3, clearcoatRoughness: 0.4 });
  return new MeshPhysicalMaterial({ color: new Color(color), metalness: 0.85, roughness: 0.34, clearcoat: 1, clearcoatRoughness: 0.07, envMapIntensity: 1.25 });
}

/** Sealing wax: dense colour, soft sheen, a glossy skin. */
export function waxMaterial(color: string): MeshPhysicalMaterial {
  return new MeshPhysicalMaterial({
    color: new Color(color), metalness: 0, roughness: 0.4, clearcoat: 0.65, clearcoatRoughness: 0.18,
    sheen: 0.4, sheenRoughness: 0.45, sheenColor: new Color(color).lerp(new Color('#ffffff'), 0.35), side: FrontSide,
  });
}

/** Glazed porcelain (swing-top stoppers). */
export function porcelainMaterial(color: string): MeshPhysicalMaterial {
  return new MeshPhysicalMaterial({ color: new Color(color), metalness: 0, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.05 });
}

export const rubberMaterial = (color = '#b8362c') => new MeshPhysicalMaterial({ color: new Color(color), metalness: 0, roughness: 0.62, sheen: 0.3, sheenRoughness: 0.6 });

