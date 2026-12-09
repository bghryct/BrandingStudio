/**
 * Ice for refreshing shots, from the Blender asset (tools/blender/ice.py → public/models/ice.glb):
 * rounded, irregular cubes with a cloudy core of bubbles and cracks, scattered on the floor around
 * the product, a bed of crushed ice the product stands in, and cubes floating in a glass.
 */
import { BufferAttribute, Color, DoubleSide, Group, Mesh, MeshPhysicalMaterial, MeshStandardMaterial, Vector2, Vector3, type BufferGeometry } from 'three';
import { rng } from '../lib/random';
import { assetGeometry, tiledNormal } from './assets';

/**
 * Clear ice: fully transmissive at IOR 1.31 with a faint cyan body colour over its thickness, a
 * wet (clearcoated) surface and gentle melt relief, so it reads as water-clear, not frosted
 * plastic. `thickness` (asset mm) sets how far the raster refraction looks through: about half the
 * piece's size.
 */
export function iceMaterial(thickness = 12, box = false, internal = 1): MeshPhysicalMaterial {
  const m = new MeshPhysicalMaterial({
    color: 0xffffff, transmission: 1, ior: 1.31, thickness, roughness: 0.012, metalness: 0,
    attenuationColor: new Color('#d3f1f8'), attenuationDistance: 9, specularIntensity: 1, envMapIntensity: 1.3,
    clearcoat: 1, clearcoatRoughness: 0.02, side: DoubleSide,
  });
  m.normalMap = tiledNormal('ice', 1.2, 1.2);
  m.normalScale = new Vector2(0.25, 0.25);
  refractiveEdges(m, 0.8, { exponent: 1.6, internal, box });
  return m;
}

/**
 * Light through a cube of ice, traced in the shader: in through the face under the pixel
 * (refracted), across the block to the face it meets, out where it can leave and mirrored back
 * where it can't (total internal reflection past 49.8°), up to four times, each exit picking up
 * the studio environment in its direction. Screen-space transmission alone only shows the white
 * set straight behind a cube, which reads as frosted; this gives clear ice its dark refracted
 * edges, mirrored facets and bright streaks, driven by the HDRI. Object space; the block is the
 * mesh's box (attribute `iceHalf`, half extents slightly inside its rounded edges).
 */
const BOX_VERT = `
attribute vec3 iceHalf;
varying vec3 vIcePos;
varying vec3 vIceN;
varying vec3 vIceCam;
varying vec3 vIceHalf;`;
const BOX_VERT_MAIN = `
  vIcePos = transformed;
  vIceN = objectNormal;
  vIceHalf = iceHalf;
  vIceCam = ( inverse( modelMatrix ) * vec4( cameraPosition, 1.0 ) ).xyz;`;
const BOX_FRAG = `
#ifndef USE_TRANSMISSION
uniform mat4 modelMatrix;
#endif
varying vec3 vIcePos;
varying vec3 vIceN;
varying vec3 vIceCam;
varying vec3 vIceHalf;
#if defined( USE_ENVMAP ) && defined( ENVMAP_TYPE_CUBE_UV )
vec3 iceEnv( vec3 objDir, float rough ) {
  vec3 w = normalize( mat3( modelMatrix ) * objDir );
  return textureCubeUV( envMap, envMapRotation * w, rough ).rgb * envMapIntensity;
}
vec3 iceThrough() {
  vec3 I = normalize( vIcePos - vIceCam );
  vec3 N = normalize( vIceN );
  if ( dot( I, N ) > 0.0 ) N = - N;
  vec3 d = refract( I, N, 1.0 / 1.31 );
  if ( dot( d, d ) < 1e-6 ) d = reflect( I, N );
  vec3 p = vIcePos, h = vIceHalf, acc = vec3( 0.0 );
  float e = 1.0;
  for ( int k = 0; k < 4; k ++ ) {
    vec3 dd = d + vec3( 1e-5 ) * step( abs( d ), vec3( 1e-5 ) );
    vec3 tm = max( ( - h - p ) / dd, ( h - p ) / dd );
    float t = max( 0.0, min( min( tm.x, tm.y ), tm.z ) );
    vec3 q = p + d * t;
    vec3 n = tm.x <= tm.y && tm.x <= tm.z ? vec3( sign( d.x ), 0.0, 0.0 ) : ( tm.y <= tm.z ? vec3( 0.0, sign( d.y ), 0.0 ) : vec3( 0.0, 0.0, sign( d.z ) ) );
    vec3 o = refract( d, - n, 1.31 );
    float c = abs( dot( d, n ) );
    bool leaves = dot( o, o ) > 1e-6;
    float F = leaves ? 0.02 + 0.98 * pow( 1.0 - c, 5.0 ) : 1.0;
    if ( leaves ) { acc += e * ( 1.0 - F ) * iceEnv( o, 0.01 ); e *= F; }
    d = reflect( d, n );
    p = q - n * 0.02;
  }
  return acc + e * iceEnv( d, 0.01 ) * 0.5;
}
/** How much brighter or darker the traced view through the block is than the room on average. */
float iceContrast() {
  vec3 t = iceThrough();
  vec3 avg = iceEnv( normalize( vIcePos - vIceCam ), 1.0 );
  float r = dot( t, vec3( 0.2126, 0.7152, 0.0722 ) ) / ( dot( avg, vec3( 0.2126, 0.7152, 0.0722 ) ) + 1e-3 );
  return clamp( pow( r, 1.35 ), 0.12, 1.9 );
}
#endif`;

/**
 * Screen-space transmission shows only what lies straight behind; real ice and glass go dark and
 * mirror-like towards their silhouettes (total internal reflection), which is what makes them read
 * as clear solids. Darken and cool the transmitted light at grazing angles.
 *
 * `internal`: for double-sided solids. three.js draws their back faces into the transmission
 * buffer first (that pass compiles with FLIP_SIDED); inside faces met beyond the critical angle
 * reflect the dark interior instead of letting light out, so they are darkened there. Seen through
 * the front faces this gives ice its facets, dark refracted edges and depth.
 */
export function refractiveEdges(m: MeshPhysicalMaterial, strength: number, opts: { exponent?: number; internal?: number | boolean; box?: boolean; drink?: { tint: Color; top: { value: number }; cloudy?: boolean } } = {}): void {
  const exp = opts.exponent ?? 2.2;
  const drink = opts.drink;
  m.onBeforeCompile = (shader) => {
    if (opts.box) {
      shader.vertexShader = `${BOX_VERT}\n${shader.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>${BOX_VERT_MAIN}`)}`;
      shader.fragmentShader = shader.fragmentShader.replace('#include <transmission_pars_fragment>', `#include <transmission_pars_fragment>\n${BOX_FRAG}`);
    }
    if (drink) {
      shader.uniforms.drinkTint = { value: drink.tint };
      shader.uniforms.drinkTop = drink.top;
      shader.fragmentShader = `uniform vec3 drinkTint;\nuniform float drinkTop;\n${shader.fragmentShader}`;
    }
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
  float tirFacing = abs( dot( normalize( normal ), normalize( vViewPosition ) ) );
  float tirEdge = pow( 1.0 - tirFacing, ${exp.toFixed(3)} );
  outgoingLight = mix( outgoingLight, outgoingLight * vec3( 0.42, 0.5, 0.56 ), clamp( tirEdge * ${strength.toFixed(3)}, 0.0, 1.0 ) );
${opts.internal ? `#ifdef FLIP_SIDED
  // Inside faces past the critical angle (ice: 49.8°) mirror the room rather than letting the
  // set behind through: show the environment along the internally reflected ray. Dark corners
  // of the studio come back as the dark internal edges and facets of clear ice; the softboxes
  // as bright streaks.
  #ifdef USE_ENVMAP
    float tirMix = smoothstep( 0.74, 0.56, tirFacing ) * ${Number(opts.internal).toFixed(3)};
${opts.box ? `    // The face a cube rests on touches the table: no mirror there, the light comes up through it.
    // Mirrored, it showed the studio's dark ceiling and the lower half of every cube went black.
    tirMix *= 1.0 - smoothstep( 0.6, 0.9, inverseTransformDirection( normalize( normal ), viewMatrix ).y );
` : ''}    vec3 tirEnv = getIBLRadiance( normalize( vViewPosition ), normalize( normal ), 0.03 ) * vec3( 0.84, 0.93, 0.97 );
    outgoingLight = mix( outgoingLight, tirEnv, tirMix );
  #else
    outgoingLight = mix( outgoingLight, outgoingLight * vec3( 0.12, 0.16, 0.2 ), smoothstep( 0.9, 0.4, tirFacing ) );
  #endif
#endif` : ''}
${opts.box ? `#if !defined( FLIP_SIDED ) && defined( USE_ENVMAP ) && defined( ENVMAP_TYPE_CUBE_UV )
  {
    // The set seen through the face (screen-space transmission), modulated by the traced block:
    // where the light paths inside end up looking at darker parts of the room the ice goes dark,
    // with crisp boundaries where they switch faces; towards the softboxes it brightens.
    float iceFr = 0.04 + 0.96 * pow( 1.0 - tirFacing, 5.0 );
    outgoingLight = mix( outgoingLight, outgoingLight * iceContrast() * vec3( 0.95, 0.99, 1.0 ), 0.9 * ( 1.0 - iceFr ) );
  }
#endif` : ''}
${drink ? (drink.cloudy
    ? `  outgoingLight = mix( outgoingLight, drinkTint * ( 0.55 + 0.45 * outgoingLight ), 0.85 * smoothstep( drinkTop + 0.04, drinkTop - 0.04, vWorldPosition.y ) );`
    : `  outgoingLight *= mix( vec3( 1.0 ), drinkTint, smoothstep( drinkTop + 0.04, drinkTop - 0.04, vWorldPosition.y ) );`) : ''}
#include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => `tir-${strength}-${exp}-${Number(opts.internal ?? 0)}-${opts.box ? 1 : 0}-${drink ? (drink.cloudy ? 2 : 1) : 0}`;
}

/** White internal fractures and bubble clusters (cut out, so they render with the opaque objects and show through the ice). */
export function coreMaterial(): MeshStandardMaterial {
  return new MeshStandardMaterial({ color: new Color('#f4f9fb'), roughness: 0.45, transparent: false, opacity: 0.55, alphaHash: true, side: DoubleSide });
}

export interface IceSet {
  group: Group;
  dispose(): void;
}

function cube(i: number, mat: MeshPhysicalMaterial, core: MeshStandardMaterial, k: number): Group | null {
  const g = assetGeometry('ice', `ice_cube_${i % 4}`), c = assetGeometry('ice', `ice_core_${i % 4}`);
  if (!g) return null;
  if (!g.getAttribute('iceHalf')) {
    // The block the shader traces: the cube's box, a little inside its rounded edges.
    g.computeBoundingBox();
    const b = g.boundingBox!, n = g.getAttribute('position').count;
    const hx = (b.max.x - b.min.x) * 0.47, hy = (b.max.y - b.min.y) * 0.47, hz = (b.max.z - b.min.z) * 0.47;
    const a = new Float32Array(n * 3);
    for (let j = 0; j < n; j++) { a[3 * j] = hx; a[3 * j + 1] = hy; a[3 * j + 2] = hz; }
    g.setAttribute('iceHalf', new BufferAttribute(a, 3));
  }
  const grp = new Group();
  const m = new Mesh(g, mat);
  m.castShadow = true;
  grp.add(m);
  if (c) { const cm = new Mesh(c, core); cm.castShadow = false; grp.add(cm); }
  grp.scale.setScalar(k);
  return grp;
}

/**
 * Cubes scattered around a product of radius `r` (pt), resting on the floor, plus (optionally) a
 * crushed-ice bed with the product in its middle. `mm` = pt per mm.
 */
/**
 * `row`: the footprints of a line-up's products (x, z, radius): the cubes go along the front of the
 * row and between the products, clear of each, instead of round one product.
 */
export function buildIce(opts: { cubes: number; bed: boolean; productRadius: number; mm: number; seed?: number; row?: { x: number; z: number; r: number }[] }): IceSet | null {
  const group = new Group();
  // Cubes are ~25 mm, crushed shards a few mm: each looks through about half its size.
  // Crushed shards: lighter on the mirrored inside faces, or they read as silver foil.
  const mat = iceMaterial(12, true), shardMat = iceMaterial(7, false, 0.45), core = coreMaterial();
  const owned: { dispose(): void }[] = [mat, shardMat, core, mat.normalMap!, shardMat.normalMap!];
  const r = rng(opts.seed ?? 7);
  const k = opts.mm; // asset units are mm
  let any = false;
  if (opts.bed) {
    const g = assetGeometry('ice', 'crushed_ice');
    if (g) {
      // The bed's hole (45 mm) fits the product; it spreads proportionally but stays a bed.
      const s = Math.max(0.6, (opts.productRadius / k + 4) / 45);
      const bed = new Mesh(g, shardMat);
      bed.scale.set(s * k, Math.min(1.4, Math.max(0.8, s)) * k, s * k);
      bed.castShadow = true;
      bed.receiveShadow = true;
      group.add(bed);
      // Cleavage planes inside some shards: white fractures in clear ice.
      const fr = assetGeometry('ice', 'crushed_ice_fractures');
      if (fr) { const fm = new Mesh(fr, core); fm.scale.copy(bed.scale); fm.castShadow = false; group.add(fm); }
      any = true;
    }
  }
  const placed: { x: number; z: number; rad: number }[] = [];
  for (let i = 0; i < opts.cubes; i++) {
    const c = cube(i, mat, core, k);
    if (!c) break;
    const rad = 16 * k;
    let x = 0, z = 0;
    const row = opts.row;
    for (let tries = 0; tries < 30; tries++) {
      if (row?.length) {
        const lo = Math.min(...row.map((p) => p.x - p.r)) - rad, hi = Math.max(...row.map((p) => p.x + p.r)) + rad;
        x = lo + r() * (hi - lo);
        const near = row.reduce((b, p) => (Math.abs(p.x - x) < Math.abs(b.x - x) ? p : b), row[0]);
        z = near.z + near.r * (0.2 + 0.7 * r()) + rad * (0.6 + r() * 1.4);
        if (!row.some((p) => Math.hypot(p.x - x, p.z - z) < p.r + rad * 1.05) && !placed.some((p) => Math.hypot(p.x - x, p.z - z) < p.rad + rad * 1.05)) break;
        continue;
      }
      const a = (r() - 0.5) * Math.PI * 1.7 + (i % 2 ? 0.4 : -0.4); // mostly in front and to the sides
      const d = opts.productRadius + rad * (1.3 + r() * 2.4) + (opts.bed ? 60 * k * Math.max(1, opts.productRadius / (45 * k)) * 0.75 : 0);
      x = Math.sin(a) * d; z = Math.cos(a) * d;
      if (!placed.some((p) => Math.hypot(p.x - x, p.z - z) < p.rad + rad * 1.05)) break;
    }
    placed.push({ x, z, rad });
    c.position.set(x, 14 * k * (0.92 + r() * 0.08), z);
    c.rotation.set((r() - 0.5) * 0.35, r() * Math.PI * 2, (r() - 0.5) * 0.35);
    group.add(c);
    any = true;
  }
  if (!any) { for (const o of owned) o.dispose(); return null; }
  return { group, dispose: () => { for (const o of owned) o.dispose(); } };
}

/**
 * Ice cubes floating at a liquid level inside a glass of inner radius `ri` (pt). `drink` tints the
 * submerged part in the live view: screen-space transmission cannot see the drink around a cube
 * (both are transmissive), so the cube would show the backdrop through cola. The path tracer sees
 * the real drink and ignores this.
 */
export function iceInGlass(n: number, ri: number, k: number, seed = 3, drink?: { color: Color; distance: number; cloudy?: boolean }): { group: Group; setLevel(y: number, floor: number): void; dispose(): void } | null {
  if (n <= 0 || !assetGeometry('ice', 'ice_cube_0')) return null;
  const group = new Group();
  const mat = iceMaterial(12, true), core = coreMaterial();
  const top = { value: Infinity };
  if (drink) {
    // A clear drink darkens what the cube shows by roughly the few cm a view through it crosses;
    // a cloudy one (juice) hides the submerged part in its own colour.
    const e = Math.min(8, 2.5 / Math.max(0.05, drink.distance));
    const t = drink.color; // already linear (three colour management)
    const tint = drink.cloudy ? t.clone() : new Color(Math.pow(t.r, e), Math.pow(t.g, e), Math.pow(t.b, e));
    refractiveEdges(mat, 0.8, { exponent: 1.6, internal: true, box: true, drink: { tint, top, cloudy: drink.cloudy } });
  }
  const r = rng(seed);
  const cubes: { g: Group; off: number; phase: number }[] = [];
  const s = Math.min(1, (ri * 0.62) / (15 * k));
  for (let i = 0; i < n; i++) {
    const c = cube(i + 1, mat, core, k * s)!;
    const a = (i / n) * Math.PI * 2 + r() * 0.6;
    const d = ri * (n > 1 ? 0.42 : 0);
    c.position.set(Math.sin(a) * d, 0, Math.cos(a) * d);
    c.rotation.set((r() - 0.5) * 0.9, r() * Math.PI * 2, (r() - 0.5) * 0.9);
    group.add(c);
    cubes.push({ g: c, off: (i % 2) * 9 * k * s, phase: r() });
  }
  const v = new Vector3();
  return {
    group,
    setLevel(y: number, floor: number) {
      // Floating: ~90 % submerged once the liquid can carry them, resting on the floor before.
      for (const c of cubes) c.g.position.y = Math.max(floor + 14 * k * s, y - 4 * k * s + c.off * 0.3);
      group.updateWorldMatrix(true, false);
      top.value = y > floor + 1e-6 ? v.set(0, y, 0).applyMatrix4(group.matrixWorld).y : -Infinity;
    },
    dispose: () => { mat.normalMap?.dispose(); mat.dispose(); core.dispose(); },
  };
}

export type { BufferGeometry };
