/**
 * Real-time 3D product mockup (three.js), adapted from Book Design Studio's book scene: PBR
 * products in a lit studio (key/fill/rim rig, room environment, VSM key shadow, soft contact
 * shadow, studio sweep or table backdrops), auto-framing for any aspect ratio, a timeline of
 * product animations, and frame-exact rendering for stills and video.
 *
 * Scene graph:  root (pt → scene units) → slot.motion (lift, spin, tilt) → slot.layer (lying
 * on the side, travel) → slot.center → model.group (own roll / fold / open).
 */
import {
  ACESFilmicToneMapping, AgXToneMapping, BackSide, CircleGeometry, DoubleSide, FramebufferTexture, NoBlending, ShaderMaterial, Box3, Color, Euler, Group, Mesh, NeutralToneMapping, PerspectiveCamera, PlaneGeometry, PMREMGenerator, Scene, ShadowMaterial,
  SRGBColorSpace, Vector2, Vector3, VSMShadowMap, WebGLRenderer, type Texture, type ToneMapping, type WebGLProgramParametersWithUniforms, type WebGLRenderTarget,
} from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { Backdrop, DEFAULT_BACKDROP, glowCove, isSurface, resolveBackdrop, type ResolvedBackdrop } from './backdrop';
import { luminance, mix } from '../lib/color';
import { ContactShadow } from './contactShadow';
import { LightRig, goboCard, resolveLighting, type ResolvedLighting } from './lighting';
import { createCanvas } from './texutil';
import { mm } from '../model/units';
import { sampleTimeline, restSample, type CameraKey, type Sample, type ProductTraits } from './animation';
import type { AnimationMode, AnimationOptions, BackdropOptions, CameraOptions, LightingOptions, ToneMappingId } from './types';
import { ENV_INFO, disposeEnvironments, environmentEquirect, floorIrradiance, loadEnvironment, type EnvPreset } from './env';
import { InstancedMesh, Matrix4, MeshPhysicalMaterial, MeshStandardMaterial, type BufferGeometry, type Material, type Object3D } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { denoisePhoto, snapshotTexture, type DenoisedPhoto } from './photoDenoise';

export interface PhotoOptions {
  width: number;
  height: number;
  /** Path-tracing samples per pixel. */
  samples: number;
  /** Diffuse / specular bounces per path (default 8); transmission gets its own budget. */
  bounces?: number;
  /**
   * Guided denoising of the final image (default on; `false` = raw samples). `strength` 1 = the
   * full filter reach; lower keeps more of the raw grain.
   */
  denoise?: false | { strength?: number };
  onProgress?: (fraction: number, samples: number) => void;
  signal?: AbortSignal;
}

/**
 * Chrome on macOS runs WebGL through ANGLE on Metal, which compiles with fast math: the path
 * tracer's `isnan()` / `isinf()` guard is optimised away, and the occasional NaN sample (grazing
 * clearcoat lobes, refraction at total internal reflection) poisons its pixel's running average for
 * good, so every clearcoated or refracting surface came out black. Test the float bits instead,
 * which no optimiser can assume away, and drop such samples (alpha 0: the running average blends
 * them in with zero weight).
 */
function nanSafePathTracer(pt: unknown): void {
  const m = (pt as { _pathTracer?: { material?: { fragmentShader: string; needsUpdate: boolean } } })._pathTracer?.material;
  if (!m) return;
  const bad = (v: string, n: 3 | 4) => `any( greaterThanEqual( floatBitsToUint( ${v} ) & 0x7fffffffu, uvec${n}( 0x7f800000u ) ) )`;
  m.fragmentShader = m.fragmentShader
    // A path whose throughput went bad poisons the whole sample: flag it for the check below.
    .replace('if ( any( isnan( state.throughputColor ) ) || any( isinf( state.throughputColor ) ) ) {', `if ( ${bad('state.throughputColor', 3)} ) {\n\t\t\t\t\t\t\tgl_FragColor.rgb = vec3( uintBitsToFloat( 0x7fc00000u ) );`)
    .replace('gl_FragColor.a *= opacity;', `gl_FragColor.a *= opacity;\n\t\t\t\t\tif ( ${bad('gl_FragColor', 4)} ) gl_FragColor = vec4( 0.0 );`);
  m.needsUpdate = true;
}

/** Resolves once the GPU has finished the commands queued so far (polled, never blocking). */
async function gpuFinish(gl: WebGL2RenderingContext): Promise<void> {
  const sync = typeof gl.fenceSync === 'function' ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
  if (!sync) { await new Promise((r) => setTimeout(r, 0)); return; }
  gl.flush();
  try {
    for (;;) {
      const s = gl.clientWaitSync(sync, 0, 0);
      if (s === gl.ALREADY_SIGNALED || s === gl.CONDITION_SATISFIED || s === gl.WAIT_FAILED || gl.isContextLost()) return;
      await new Promise((r) => setTimeout(r, 1));
    }
  } finally {
    gl.deleteSync(sync);
  }
}

/** Instanced meshes (bubbles, splash) as plain merged meshes for the path tracer; returns an undo. */
function bakeInstances(root: Object3D): () => void {
  const undo: (() => void)[] = [];
  const list: InstancedMesh[] = [];
  root.traverseVisible((o) => { if ((o as InstancedMesh).isInstancedMesh) list.push(o as InstancedMesh); });
  const m = new Matrix4();
  for (const im of list) {
    const parts = [];
    for (let i = 0; i < Math.min(im.count, 4000); i++) {
      im.getMatrixAt(i, m);
      if (Math.abs(m.determinant()) < 1e-12) continue;
      parts.push(im.geometry.clone().applyMatrix4(m));
    }
    if (!parts.length) continue;
    const geo = mergeGeometries(parts, false);
    for (const g of parts) g.dispose();
    if (!geo) continue;
    const mesh = new Mesh(geo, im.material as Material);
    mesh.position.copy(im.position); mesh.quaternion.copy(im.quaternion); mesh.scale.copy(im.scale);
    im.parent?.add(mesh);
    im.visible = false;
    undo.push(() => { mesh.removeFromParent(); geo.dispose(); im.visible = true; });
  }
  return () => { for (const u of undo) u(); };
}
import { applyDew, DEW_OFF, type DewHandle, type DewOptions } from './dew';
import { buildIce, type IceSet } from './ice';
import { PourRig, type LiquidKind } from './pour';

/** "Refreshing" set dressing for drinks: dew on the product, ice on set, a glass to pour into. */
export interface RefreshOptions {
  dew: DewOptions;
  /** Ice cubes scattered on the floor around the product. */
  ice: number;
  /** The product stands in a bed of crushed ice. */
  iceBed: boolean;
  /** A glass beside the product (always there for the pour and fizz animations). */
  glass: boolean;
  liquid: LiquidKind;
  liquidColor: string | null;
  /** Ice cubes in the glass. */
  glassIce: number;
}

export const REFRESH_OFF: RefreshOptions = { dew: DEW_OFF, ice: 0, iceBed: false, glass: false, liquid: 'cola', liquidColor: null, glassIce: 0 };
import type { ProductModel } from './models';

export const SCENE_UNITS_PER_PT = 1 / mm(10);
/** Whether an object counts for framing: shown and not surroundings (`userData.surround`: the wall
 *  a sign is on), or a hidden box that stands for what will be shown (`userData.frame`). */
const frames = (o: Object3D) => !o.userData.surround && (o.visible || !!o.userData.frame);

/** The box of what a model shows. */
function contentBox(o: Object3D, box: Box3): Box3 {
  if (!frames(o)) return box;
  o.updateWorldMatrix(true, false);
  const im = o as InstancedMesh;
  const geo = (o as Mesh).geometry as Mesh['geometry'] | undefined;
  if (im.isInstancedMesh) {
    if (!im.boundingBox) im.computeBoundingBox();
    if (im.boundingBox && !im.boundingBox.isEmpty()) box.union(im.boundingBox.clone().applyMatrix4(o.matrixWorld));
  } else if (geo) {
    if (!geo.boundingBox) geo.computeBoundingBox();
    if (geo.boundingBox && !geo.boundingBox.isEmpty()) box.union(geo.boundingBox.clone().applyMatrix4(o.matrixWorld));
  }
  for (const c of o.children) contentBox(c, box);
  return box;
}

const MARGIN = 1.12;
/** Free space the default framing leaves around the product, per side (fraction of the frame). */
const PAD = 0.11;

interface Slot {
  model: ProductModel;
  traits: ProductTraits;
  motion: Group;
  layer: Group;
  center: Group;
  /** Rest size (pt) and height. */
  size: Vector3;
  /** The middle of the model's own bounds (pt): not always its origin. */
  mid: Vector3;
  x: number;
  /**
   * Depth position (pt), the turn (in a flat lay, on the table; in a line-up, a round pack's turn
   * to face the camera) and, in a flat lay, the height it rests at.
   */
  z: number;
  rot: number;
  y0: number;
}

/** The environment's bounce on a surface facing up, per unit of environment intensity. */
const FLAT_BOUNCE = 2.65;
/** The light on a well-lit pack face under the studio key (lamps and bounce, as irradiance() counts). */
const FLAT_TARGET = 3.2;

/**
 * For a material that mixes metal with enamel or ink (a metalness map): the room's light at full
 * strength on the metal only. The rest gets it at the strength the room has as an environment of its
 * own. Patches the shader once; returns the uniform for that ratio.
 */
function roomMetalOnly(m: MeshStandardMaterial): { value: number } {
  const u = (m.userData.roomUniform ??= { value: 1 }) as { value: number };
  // Other patches (dew, fine relief) may have replaced the hook since: patch again on top of theirs.
  if (m.userData.roomPatch === m.onBeforeCompile) return u;
  const before = m.onBeforeCompile.bind(m), key = m.customProgramCacheKey.bind(m);
  const patch: typeof m.onBeforeCompile = (shader, renderer) => {
    before(shader, renderer);
    shader.uniforms.roomDielectric = u;
    shader.fragmentShader = `uniform float roomDielectric;\n${shader.fragmentShader.replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
#if defined( USE_ENVMAP )
\tiblIrradiance *= roomDielectric;
\tradiance *= mix( roomDielectric, 1.0, metalnessFactor );
\t#ifdef USE_CLEARCOAT
\t\tclearcoatRadiance *= roomDielectric;
\t#endif
#endif`)}`;
  };
  m.onBeforeCompile = patch;
  m.userData.roomPatch = patch;
  m.customProgramCacheKey = () => `${key()}|room-metal-only`;
  m.needsUpdate = true;
  return u;
}

export class ProductScene {
  readonly canvas: HTMLCanvasElement;
  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(30, 1, 0.5, 3000);
  private readonly controls: OrbitControls;
  private readonly pmrem: PMREMGenerator;
  private readonly envTarget: WebGLRenderTarget;
  private readonly lights = new LightRig();
  private readonly ground: Mesh<PlaneGeometry, ShadowMaterial>;
  private readonly groundFade = { value: 30 };
  private readonly contact = new ContactShadow(512);
  private readonly backdrop = new Backdrop();
  private readonly root = new Group();
  private slots: Slot[] = [];
  /** Props on set besides the products (glass, ice) that the framing and the camera guard include. */
  private extras: Group[] = [];

  private envPreset: EnvPreset = 'room';
  private envRequest = 0;
  /** World box of what is on set right now (no squaring), for the camera guard and clip planes. */
  private tight = new Box3();
  private lightingOpts: LightingOptions = { preset: 'studio' };
  private lighting: ResolvedLighting = resolveLighting({ preset: 'studio' });
  private backdropState: ResolvedBackdrop = DEFAULT_BACKDROP;
  private span = 20;

  private mode: AnimationMode = 'none';
  private animOpts: AnimationOptions = {};
  private playing = false;
  private playStart = 0;
  private playFrom = 0;
  private time = 0;
  private userCamera = false;
  private manual = { fold: 1, open: 0, pour: 1 };
  private refresh: RefreshOptions = REFRESH_OFF;
  private refreshKey = '';
  private dew: DewHandle | null = null;
  private iceSet: IceSet | null = null;
  private pourRig: PourRig | null = null;
  /** Everything the pour sweeps through (set coordinates), so its framing holds still. */
  private pourFrame: Box3 | null = null;
  /** Time (s) of the sample being applied, for the pour's stream and bubbles. */
  private sampleTime = 0;
  private restCam: CameraKey = { az: -0.5, el: 0.2, zoom: 1 };
  /** Every product on set lies flat: they are arranged as a flat lay (see layFlat). */
  private flatLay = false;

  private sample: Sample = restSample({});
  private corners: Vector3[] = [];
  private center = new Vector3();
  private dirty = true;
  private shadowDirty = true;
  /**
   * Glass and liquid programs already compiled twice. In Chrome on a Mac (ANGLE over Metal), the
   * first program compiled for a glass variant could render its see-through parts black: after
   * switching a bottle from green glass to clear, or to another shape, its empty shoulders and
   * neck were black glass until the next rebuild, while every material, uniform, texture and
   * shader source three.js held for it matched a correct render. The same program compiled again
   * renders correctly, so a transmissive variant new to this renderer is compiled a second time
   * after its first frame (once per variant per session; later rebuilds share the good program).
   */
  private primed = new Set<string>();
  private reprime: Material[] = [];
  private raf = 0;
  private offline = false;
  private disposed = false;
  /** Exports in progress: the canvas belongs to them, so a resize of the view waits. */
  private exports = 0;
  private resizeDeferred = false;
  private live = { w: 300, h: 150, pr: 1 };
  private lastPose = '';
  private readonly tmpV = new Vector3();

  constructor(canvas: HTMLCanvasElement, opts?: { preserveDrawingBuffer?: boolean }) {
    this.canvas = canvas;
    const r = new WebGLRenderer({ canvas, antialias: true, alpha: true, premultipliedAlpha: true, preserveDrawingBuffer: !!opts?.preserveDrawingBuffer, powerPreference: 'high-performance' });
    this.renderer = r;
    r.outputColorSpace = SRGBColorSpace;
    r.toneMapping = ACESFilmicToneMapping;
    r.toneMappingExposure = 1;
    r.shadowMap.enabled = true;
    r.shadowMap.type = VSMShadowMap;
    r.shadowMap.autoUpdate = false;
    this.pmrem = new PMREMGenerator(r);
    const room = new RoomEnvironment();
    this.envTarget = this.pmrem.fromScene(room, 0.04);
    room.dispose();
    this.scene.environment = this.envTarget.texture;
    this.scene.add(...this.lights.objects);

    this.ground = new Mesh(new PlaneGeometry(600, 600).rotateX(-Math.PI / 2), new ShadowMaterial({ opacity: 0.22 }));
    const fade = this.groundFade;
    this.ground.material.onBeforeCompile = (shader: WebGLProgramParametersWithUniforms) => {
      shader.uniforms.fadeRadius = fade;
      shader.vertexShader = `varying vec2 vGroundXZ;\n${shader.vertexShader.replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\n\tvGroundXZ = ( modelMatrix * vec4( transformed, 1.0 ) ).xz;')}`;
      shader.fragmentShader = `uniform float fadeRadius;\nvarying vec2 vGroundXZ;\n${shader.fragmentShader.replace(
        'gl_FragColor = vec4( color, opacity * ( 1.0 - getShadowMask() ) );',
        'gl_FragColor = vec4( color, opacity * ( 1.0 - getShadowMask() ) * ( 1.0 - smoothstep( 0.5, 0.92, length( vGroundXZ ) / fadeRadius ) ) );',
      )}`;
    };
    // Pulled toward the camera in depth so it never fights the backdrop floor under it.
    this.ground.material.polygonOffset = true;
    this.ground.material.polygonOffsetFactor = -1;
    this.ground.material.polygonOffsetUnits = -4;
    // A shadow overlay: it needn't occlude anything, and the contact shadow above it must not
    // fight its depth.
    this.ground.material.depthWrite = false;
    this.ground.position.y = -0.002;
    this.ground.receiveShadow = true;
    this.ground.castShadow = true;
    this.scene.add(this.ground, this.contact.group, this.backdrop.group);
    this.root.scale.setScalar(SCENE_UNITS_PER_PT);
    this.scene.add(this.root);

    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.addEventListener('start', () => { this.userCamera = true; this.dirty = true; });
    this.controls.addEventListener('change', () => { this.dirty = true; this.onCameraChange?.(); });

    this.applyLighting();
    this.applyBackdrop();
    this.resize(canvas.clientWidth || 300, canvas.clientHeight || 150, typeof window !== 'undefined' ? window.devicePixelRatio : 1);
    this.raf = requestAnimationFrame(this.frame);
  }

  /* ----------------------------------------------------------------------- */
  /* Content                                                                  */
  /* ----------------------------------------------------------------------- */

  /** Replace the products on set (one hero, or a line-up left to right). */
  setModels(models: ProductModel[]): void {
    for (const s of this.slots) { this.root.remove(s.motion); s.model.dispose(); }
    this.slots = [];
    let x = 0;
    const sizes: Vector3[] = [], mids: Vector3[] = [];
    for (const m of models) {
      m.pose({ fold: 1, open: 0, roll: 0 });
      m.group.updateMatrixWorld(true);
      const b = contentBox(m.group, new Box3());
      const size = b.getSize(new Vector3());
      sizes.push(size);
      mids.push(b.getCenter(new Vector3()));
    }
    const gap = models.length > 1 ? Math.max(...sizes.map((s) => Math.max(s.x, s.z))) * 0.25 : 0;
    models.forEach((m, i) => {
      const motion = new Group(), layer = new Group(), center = new Group();
      motion.rotation.order = 'YXZ';
      center.add(m.group);
      layer.add(center);
      motion.add(layer);
      this.root.add(motion);
      m.group.traverse((o) => {
        const mm = (o as Mesh).material;
        if (mm) for (const q of Array.isArray(mm) ? mm : [mm]) if ((q as MeshPhysicalMaterial).transmission > 0.5 && !this.primed.has(q.customProgramCacheKey())) this.reprime.push(q);
      });
      const size = sizes[i];
      const slot: Slot = { model: m, traits: m.info, motion, layer, center, size, mid: mids[i], x: x + size.x / 2, z: 0, rot: 0, y0: 0 };
      x += size.x + gap;
      this.slots.push(slot);
    });
    const shift = x - gap;
    for (const s of this.slots) s.x -= shift / 2;
    const maxDim = Math.max(1, ...sizes.map((s) => Math.max(s.x, s.y, s.z)));
    this.span = Math.max(shift, maxDim) * SCENE_UNITS_PER_PT;
    // A set of flat things (a stationery set, a run of flyers) is laid out as a flat lay instead.
    this.flatLay = this.slots.length > 1 && this.slots.every((s) => s.traits.lying);
    if (this.flatLay) this.span = this.layFlat() * SCENE_UNITS_PER_PT;
    const mixed = !this.flatLay && this.slots.some((s) => s.traits.lying) && this.slots.some((s) => !s.traits.lying);
    if (mixed) this.span = this.composeMixed() * SCENE_UNITS_PER_PT;
    else if (!this.flatLay) { const w = this.composeTiered(); if (w) this.span = Math.max(w, maxDim) * SCENE_UNITS_PER_PT; }
    const t = this.slots[0]?.traits ?? {};
    // A round pack on its own rests nearly square on to its label (which wraps away from a three-
    // quarter view); boxes, flat things and line-ups keep the three-quarter view.
    const round = this.slots.length === 1 && !t.lying && !!(t.rollRadius || t.round);
    // A sign on a wall is seen nearly square on, from about eye level.
    const mounted = this.slots.length === 1 && !!t.mounted;
    this.restCam = { az: mounted ? -0.24 : round ? -0.16 : -0.5, el: this.flatLay || (t.lying && t.spread) ? 0.86 : mixed ? 0.42 : this.slots.length === 1 && t.elevation != null ? t.elevation : t.lying ? 0.62 : mounted ? 0.08 : 0.22, zoom: 1 };
    // In a line-up the boxes keep the three-quarter view, but a round pack's label faces straight
    // ahead and its edge wrapped out of sight ("Ethiopi"): each turns to face the camera, as a
    // photographer turns a can or a cup to the lens.
    if (this.slots.length > 1 && !this.flatLay) {
      for (const sl of this.slots) if (!sl.traits.lying && (sl.traits.rollRadius || sl.traits.round || sl.traits.faceLens)) sl.rot = this.restCam.az;
    }
    this.placeShadowFrustum();
    this.applyLighting();
    this.applyBackdrop();
    this.lastPose = '';
    this.shadowDirty = true;
    this.refreshKey = '';
    this.buildRefresh();
    this.applyCurrent();
  }

  /** Dew, ice and the glass for drinks. */
  setRefresh(o: RefreshOptions): void {
    this.refresh = o;
    this.buildRefresh();
    this.applyCurrent();
  }

  private buildRefresh(): void {
    const o = this.refresh;
    const hero = this.slots.length === 1 ? this.slots[0] : null;
    const wantsGlass = !!hero?.model.info.pour && (o.glass || this.mode === 'pour' || this.mode === 'fizz');
    const key = JSON.stringify([o, wantsGlass, hero ? this.slots.indexOf(hero) : -1, hero?.model.group.uuid, this.slots.map((s) => [s.model.group.uuid, Math.round(s.x), Math.round(s.z)])]);
    if (key === this.refreshKey) return;
    this.refreshKey = key;
    this.dew?.undo(); this.dew = null;
    if (this.iceSet) { this.root.remove(this.iceSet.group); this.iceSet.dispose(); this.iceSet = null; }
    if (this.pourRig) { this.root.remove(this.pourRig.group); this.pourRig.dispose(); this.pourRig = null; }
    this.extras = [];
    if (!hero) {
      // A line-up of standing packs gets its ice along the front of the row, clear of every product
      // (condensation stays a single product's).
      if (o.ice > 0 && !this.flatLay && this.slots.every((s) => !s.traits.lying)) {
        const row = this.slots.map((s) => ({ x: s.x, z: s.z, r: Math.max(s.size.x, s.size.z) / 2 }));
        this.iceSet = buildIce({ cubes: Math.round(o.ice) + this.slots.length - 1, bed: false, productRadius: 0, mm: mm(1), row });
        if (this.iceSet) { this.root.add(this.iceSet.group); this.extras.push(this.iceSet.group); }
      }
      return;
    }
    const info = hero.model.info;
    if (info.dew && (o.dew.amount > 0 || o.dew.frost > 0)) { this.dew = applyDew(hero.model.group, info.dew, o.dew); this.aimDewGlints(); }
    const radius = Math.max(hero.size.x, hero.size.z) / 2;
    if (o.ice > 0 || o.iceBed) {
      this.iceSet = buildIce({ cubes: Math.round(o.ice), bed: o.iceBed, productRadius: radius, mm: mm(1) });
      if (this.iceSet) { this.root.add(this.iceSet.group); this.extras.push(this.iceSet.group); }
    }
    this.pourFrame = null;
    if (wantsGlass && info.pour) {
      this.pourRig = new PourRig(info.pour, { liquid: o.liquid, color: o.liquidColor, ice: o.glassIce });
      this.pourRig.place(radius);
      this.root.add(this.pourRig.group);
      this.extras.push(this.pourRig.group);
      // The whole pour's extent, sampled once.
      const frame = new Box3();
      const m = hero.motion;
      const pos = m.position.clone(), rot = m.rotation.clone();
      for (let i = 0; i <= 24; i++) {
        const pose = this.pourRig.productPose(i / 24);
        m.position.copy(pose.position); m.rotation.set(0, 0, -pose.tilt);
        this.root.updateMatrixWorld(true);
        frame.expandByObject(m);
      }
      m.position.copy(pos); m.rotation.copy(rot);
      this.root.updateMatrixWorld(true);
      frame.expandByObject(this.pourRig.group);
      this.pourFrame = frame;
    }
    this.shadowDirty = true;
  }

  /** Call after the models' textures changed. */
  invalidate(): void {
    this.shadowDirty = true;
    this.dirty = true;
  }

  get traits(): ProductTraits { return this.slots[0]?.traits ?? {}; }

  /** Static fold / open amounts (when no animation is playing). */
  setManual(p: { fold?: number; open?: number; pour?: number }): void {
    this.manual = { ...this.manual, ...p };
    if (this.mode === 'none' || !this.playing) this.applyCurrent();
  }

  private placeShadowFrustum(): void {
    const span = this.span;
    const reach = span * 1.4;
    const dist = span * 3;
    const cam = this.lights.key.shadow.camera;
    cam.left = -reach; cam.right = reach; cam.top = reach; cam.bottom = -reach;
    cam.near = dist * 0.3; cam.far = dist * 2;
    cam.updateProjectionMatrix();
    this.lights.key.shadow.normalBias = 0.0006 * span;
    this.groundFade.value = reach;
    // The shadow-catching floor (600 units square) reaches past where its shadows fade out, even
    // under a van or a billboard.
    this.ground.scale.setScalar(Math.max(1, (reach * 2.2) / 600));
    const h = Math.max(...this.slots.map((s) => s.size.y), 1) * SCENE_UNITS_PER_PT;
    this.contact.setArea(0, 0, span * 2.6, span * 2.6, Math.max(h, span * 0.3) * 0.9);
    // Flat things lying on the floor (cards, letterheads) only darken a hairline at their edges;
    // the standard blur, scaled to their large footprint, would spread a dark halo around them.
    const flat = h < span * 0.06;
    this.contact.blur = flat ? 0.3 : 2.2;
    this.contact.opacity = flat ? 0.5 : 0.85;
    this.controls.minDistance = span * 0.25;
    this.controls.maxDistance = span * 14;
    this.renderer.shadowMap.needsUpdate = true;
  }

  /* ----------------------------------------------------------------------- */
  /* Lighting, backdrop, camera                                               */
  /* ----------------------------------------------------------------------- */

  setLighting(o: LightingOptions): void {
    this.lightingOpts = o.preset ? { ...o } : { ...this.lightingOpts, ...o };
    const wasGlow = this.stage.glow;
    this.applyLighting();
    // The lighting darkens or lifts the set, which can turn glass's automatic glow on or off.
    if (this.stage.glow !== wasGlow) this.applyBackdrop();
  }

  setBackdrop(o: BackdropOptions): void {
    this.backdropState = resolveBackdrop(o, this.backdropState);
    this.applyBackdrop();
  }

  hasTransparentBackground(): boolean { return this.backdropState.preset === 'transparent'; }

  /** Studio HDRI (or the procedural room) for reflections and bounce light. */
  setEnvironment(preset: EnvPreset): Promise<void> {
    const req = ++this.envRequest;
    this.envPreset = preset;
    if (preset === 'room') {
      this.scene.environment = this.envTarget.texture;
      this.applyLighting();
      return Promise.resolve();
    }
    return loadEnvironment(this.renderer, preset).then((rt) => {
      if (this.disposed || req !== this.envRequest) return;
      if (!rt) { this.envPreset = 'room'; this.scene.environment = this.envTarget.texture; }
      else this.scene.environment = rt.texture;
      this.applyLighting();
      this.shadowDirty = true;
    });
  }

  /** Black and white: a last pass over whatever was drawn to the canvas (live, stills, photos, video). */
  private mono = false;
  private monoQuad: FullScreenQuad | null = null;
  private monoTex: FramebufferTexture | null = null;

  setMono(on: boolean): void {
    if (this.mono === on) return;
    this.mono = on;
    this.dirty = true;
  }

  private monoPass(): void {
    if (!this.mono || this.disposed) return;
    const r = this.renderer;
    const size = r.getDrawingBufferSize(new Vector2());
    const w = Math.max(1, Math.floor(size.x)), h = Math.max(1, Math.floor(size.y));
    if (!this.monoTex || this.monoTex.image.width !== w || this.monoTex.image.height !== h) {
      this.monoTex?.dispose();
      this.monoTex = new FramebufferTexture(w, h);
    }
    if (!this.monoQuad) {
      this.monoQuad = new FullScreenQuad(new ShaderMaterial({
        uniforms: { tDiffuse: { value: null } },
        vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
        // Luminance of the display image (premultiplied), with a gentle film curve: deeper blacks,
        // brighter highlights, the midtones where they were.
        fragmentShader: `uniform sampler2D tDiffuse; varying vec2 vUv;
          void main() {
            vec4 c = texture2D(tDiffuse, vUv);
            float a = c.a;
            float y = a > 0.0 ? clamp(dot(c.rgb, vec3(0.2126, 0.7152, 0.0722)) / a, 0.0, 1.0) : 0.0;
            y = mix(y, y * y * (3.0 - 2.0 * y), 0.35);
            gl_FragColor = vec4(vec3(y * a), a);
          }`,
        depthTest: false, depthWrite: false, blending: NoBlending, toneMapped: false,
      }));
    }
    const prev = r.getRenderTarget();
    r.setRenderTarget(null);
    r.copyFramebufferToTexture(this.monoTex);
    (this.monoQuad.material as ShaderMaterial).uniforms.tDiffuse.value = this.monoTex;
    this.monoQuad.render(r);
    r.setRenderTarget(prev);
  }

  setToneMapping(id: ToneMappingId): void {
    const tm: ToneMapping = id === 'agx' ? AgXToneMapping : id === 'aces' ? ACESFilmicToneMapping : NeutralToneMapping;
    if (this.renderer.toneMapping === tm) return;
    this.renderer.toneMapping = tm;
    // Materials compile the tone mapping in; recompile.
    this.scene.traverse((o) => { const m = (o as Mesh).material; if (m) for (const x of Array.isArray(m) ? m : [m]) x.needsUpdate = true; });
    this.dirty = true;
  }

  private applyLighting(): void {
    const l = resolveLighting(this.lightingOpts);
    this.lighting = l;
    this.lights.apply(l, new Vector3(0, this.span * 0.2, 0), this.span, false, true);
    this.aimDewGlints();
    // The environment's own key (softbox / window) turns with the key light, so reflections and
    // the cast shadow agree.
    const env = ENV_INFO[this.envPreset];
    this.scene.environmentIntensity = env.intensity * l.ambient;
    this.renderer.toneMappingExposure = l.exposure * this.flatLayGain();
    const turn = ((l.azimuth - env.keyAz) * Math.PI) / 180;
    this.scene.environmentRotation = new Euler(0, turn, 0);
    this.applyShadowStrength();
    this.applyBackground();
    this.renderer.shadowMap.needsUpdate = true;
    this.dirty = true;
  }

  /**
   * Cards, letterheads and stickers lying on the floor face the key light square on, so under a
   * high key they catch far more of it than a pack standing up, and their colours wash out toward
   * pastel. A photographer exposes for the flat lay: when the light falling on a surface facing up
   * (lamps and the environment's bounce) is more than a well-lit pack face gets, the exposure comes
   * down to match, in proportion to how much of the set lies flat. Low-key looks keep their mood.
   */
  private flatLayGain(): number {
    const lying = this.slots.filter((s) => s.traits.lying).length;
    if (!lying) return 1;
    const up = this.lights.irradiance(new Vector3(0, 1, 0)) + FLAT_BOUNCE * this.scene.environmentIntensity;
    const gain = Math.max(0.5, Math.min(1, FLAT_TARGET / Math.max(1e-6, up)));
    return 1 + (lying / this.slots.length) * (gain - 1);
  }

  /**
   * Arrange the slots as a flat lay: the largest piece in the middle, the others around it, each
   * overlapping its edge and turned a few degrees, the smaller ones resting on top of
   * what they overlap. Returns the set's width (pt).
   */
  /**
   * A mixed set (packs and merchandise standing, cards and letterheads lying) set as a photographer
   * would: the standing pieces in a row, the tallest in the middle stepping down to each side, and
   * the flat pieces in a row in front of them, the largest in the middle. In one row at their real
   * sizes the flat pieces lay edge on to the camera between the packs. Returns the set's width (pt).
   */
  private composeMixed(): number {
    const { pyramid, row } = ProductScene;
    const standing = this.slots.filter((sl) => !sl.traits.lying), flat = this.slots.filter((sl) => sl.traits.lying);
    // Standing pieces of very different sizes in two rows (see composeTiered), the flat ones in front.
    const tiers = ProductScene.tiers(standing);
    const reach = Math.max(...standing.map((sl) => Math.max(sl.size.x, sl.size.z)));
    let width: number, edge: number, near: number;
    if (tiers) {
      width = Math.max(tiers.back, tiers.front); edge = tiers.edge; near = tiers.reachSmall;
    } else {
      width = row(pyramid(standing, (sl) => sl.size.y), reach * 0.18, 0);
      edge = Math.max(...standing.map((sl) => sl.size.z)) / 2; near = reach;
    }
    const deepFront = Math.max(...flat.map((sl) => sl.size.z));
    const front = row(pyramid(flat, (sl) => sl.size.x * sl.size.z), near * 0.12, edge + near * 0.15 + deepFront / 2);
    return Math.max(width, front);
  }

  /**
   * Standing pieces in two rows when their sizes differ widely: the large ones behind, tallest in
   * the middle, the small ones in a row in front, each row spaced by its own sizes. Null when the
   * sizes are close enough for one row. `edge` is the front row's near edge (z, pt).
   */
  private static tiers(list: Slot[]): { back: number; front: number; edge: number; reachSmall: number } | null {
    if (list.length < 3) return null;
    const h = (sl: Slot) => sl.size.y;
    const tallest = Math.max(...list.map(h));
    const big = list.filter((sl) => h(sl) >= tallest * 0.45), small = list.filter((sl) => h(sl) < tallest * 0.45);
    if (!big.length || !small.length || tallest < 2.5 * Math.min(...small.map(h))) return null;
    const { pyramid, row } = ProductScene;
    const reachBig = Math.max(...big.map((sl) => Math.max(sl.size.x, sl.size.z)));
    const reachSmall = Math.max(...small.map((sl) => Math.max(sl.size.x, sl.size.z)));
    const back = row(pyramid(big, h), reachBig * 0.1, 0);
    const deepBack = Math.max(...big.map((sl) => sl.size.z)), deepFront = Math.max(...small.map((sl) => sl.size.z));
    const z = deepBack / 2 + reachSmall * 0.5 + deepFront / 2;
    const front = row(pyramid(small, h), reachSmall * 0.3, z);
    return { back, front, edge: z + deepFront / 2, reachSmall };
  }

  /** The tallest in the middle, stepping down to each side. */
  private static pyramid(list: Slot[], big: (s: Slot) => number): Slot[] {
    const out: Slot[] = [];
    [...list].sort((a, b) => big(b) - big(a)).forEach((sl, i) => (i % 2 ? out.unshift(sl) : out.push(sl)));
    return out;
  }

  /** Set the slots in a row centred on x = 0 at depth z; returns the row's width (pt). */
  private static row(list: Slot[], gap: number, z: number): number {
    let x = 0;
    for (const sl of list) { sl.x = x + sl.size.x / 2 - sl.mid.x; sl.z = z - sl.mid.z; x += sl.size.x + gap; }
    const w = x - gap;
    for (const sl of list) sl.x -= w / 2;
    return w;
  }

  /**
   * A standing line-up of very different sizes (a can, a bottle and a pint beside a T-shirt and a
   * tote) in two rows, as a photographer sets it: the large pieces behind, tallest in the middle,
   * and the small packs in a row in front, each row spaced by its own sizes. In one row, spaced
   * for the T-shirt, the packs were specks at one end. Returns the set's width (pt), or 0 when the
   * sizes are close enough for one row (a range of flavours keeps its order).
   */
  private composeTiered(): number {
    const t = ProductScene.tiers(this.slots);
    return t ? Math.max(t.back, t.front) : 0;
  }

  private layFlat(): number {
    const TURNS = [-0.05, 0.11, -0.13, 0.08, -0.1, 0.15, -0.06];
    // Around the first: front right, back left, front left, back right, right, left.
    const AROUND = [25, 205, 150, -30, 0, 180].map((d) => (d * Math.PI) / 180);
    // Flat pieces first, largest first; anything standing up (an open greeting card) goes round the edge.
    const standing = (i: number) => (this.slots[i].size.y > 0.25 * Math.min(this.slots[i].size.x, this.slots[i].size.z) ? 1 : 0);
    const area = (i: number) => this.slots[i].size.x * this.slots[i].size.z;
    const order = this.slots.map((_, i) => i).sort((a, b) => standing(a) - standing(b) || area(b) - area(a));
    type Laid = { x: number; z: number; hw: number; hd: number; top: number };
    const laid: Laid[] = [];
    order.forEach((idx, k) => {
      const sl = this.slots[idx];
      const rot = TURNS[k % TURNS.length];
      const c = Math.abs(Math.cos(rot)), s = Math.abs(Math.sin(rot));
      // The model's own footprint may sit off its origin (a card shows its front and back apart).
      const mid = sl.mid;
      const hw = (c * sl.size.x + s * sl.size.z) / 2, hd = (s * sl.size.x + c * sl.size.z) / 2;
      let x = 0, z = 0;
      if (k > 0) {
        const a0 = laid[0], u = AROUND[(k - 1) % AROUND.length];
        const ux = Math.cos(u), uz = Math.sin(u);
        const reachA = Math.abs(ux) * a0.hw + Math.abs(uz) * a0.hd;
        const reachB = Math.abs(ux) * hw + Math.abs(uz) * hd;
        // Bounds are looser than the paper (a card shows its front and back apart), so the pieces
        // come in well past the first one's edge to overlap it.
        const d = reachA * 0.72 + reachB * 0.5 + (k > AROUND.length ? reachB : 0);
        x = a0.x + ux * d; z = a0.z + uz * d;
      }
      // Rest on whatever it overlaps.
      let y0 = 0;
      for (const o of laid) if (Math.abs(o.x - x) < o.hw + hw && Math.abs(o.z - z) < o.hd + hd) y0 = Math.max(y0, o.top + 0.4);
      // Place the footprint's middle (turned) at (x, z).
      const cr = Math.cos(rot), sr = Math.sin(rot);
      sl.x = x - (mid.x * cr + mid.z * sr);
      sl.z = z - (-mid.x * sr + mid.z * cr);
      sl.rot = rot;
      sl.y0 = y0;
      laid.push({ x, z, hw, hd, top: y0 + sl.size.y });
    });
    // Centre the set.
    const minX = Math.min(...laid.map((l) => l.x - l.hw)), maxX = Math.max(...laid.map((l) => l.x + l.hw));
    const minZ = Math.min(...laid.map((l) => l.z - l.hd)), maxZ = Math.max(...laid.map((l) => l.z + l.hd));
    const cx = (minX + maxX) / 2, cz = (minZ + maxZ) / 2;
    for (const sl of this.slots) { sl.x -= cx; sl.z -= cz; }
    return Math.max(maxX - minX, maxZ - minZ);
  }

  /** Point the dew's glints at the key and rim lights. */
  private aimDewGlints(): void {
    if (!this.dew) return;
    const dir = (l: { position: Vector3; target: { position: Vector3 } }) => l.position.clone().sub(l.target.position).normalize();
    this.dew.setLights(dir(this.lights.key), dir(this.lights.rim));
  }

  /**
   * The backdrop as set, but glass (a perfume, a bottle of beer) on a dark solid set always gets a
   * soft glow behind it: glass and liquid only read against light, and on Spotlight or Noir a
   * flacon was a black shape with its name lost in it. Photographers backlight glass for this.
   */
  private get stage(): ResolvedBackdrop {
    const st = this.backdropState;
    const glassy = this.slots.some((sl) => sl.traits.glass);
    const dim = Math.min(1, this.lighting.backdrop);
    const dark = st.showGround && luminance(st.color) * dim < 0.05;
    if (!glassy || !dark || st.glow >= 0.5) return st;
    if (st.preset === 'solid') return { ...st, glow: 0.5 };
    // A dark gradient (the Beauty look) can't carry a glow: the same colours as a solid set can.
    if (st.preset === 'gradient' && luminance(st.color2) * dim < 0.05) return { ...st, preset: 'solid', glow: 0.5 };
    return st;
  }

  private applyBackdrop(): void {
    const st = this.stage;
    this.backdrop.build(st, this.span, 8);
    this.ground.material.colorWrite = st.showGround;
    this.ground.material.depthWrite = st.showGround;
    this.contact.group.visible = st.showGround;
    this.controls.maxPolarAngle = st.showGround ? Math.PI / 2 - 0.03 : Math.PI;
    this.applyShadowStrength();
    this.applyBackground();
    this.renderer.shadowMap.needsUpdate = true;
    this.shadowDirty = true;
    this.dirty = true;
  }

  private applyShadowStrength(): void {
    const p = this.backdropState.preset;
    const textured = isSurface(p) || p === 'studio-sweep';
    this.ground.material.opacity = (0.3 - 0.12 * this.lighting.shadowSoftness) * (textured ? 1.6 : 1);
  }

  private applyBackground(): void {
    const bg: Color | Texture | null = this.backdrop.background(this.lighting.backdrop);
    this.scene.background = bg;
    if (bg === null) this.renderer.setClearColor(0x000000, 0);
    else if (bg instanceof Color) this.renderer.setClearColor(bg, 1);
    else this.renderer.setClearColor(0x000000, 1);
    this.dirty = true;
  }

  setCamera(o: CameraOptions): void {
    if (o.fov != null && Number.isFinite(o.fov)) {
      const prev = this.camera.fov;
      const fov = Math.max(15, Math.min(75, o.fov));
      this.camera.fov = fov;
      this.camera.updateProjectionMatrix();
      if (this.userCamera) {
        const k = Math.tan((prev * Math.PI) / 360) / Math.tan((fov * Math.PI) / 360);
        const offset = this.camera.position.clone().sub(this.controls.target).multiplyScalar(k);
        this.camera.position.copy(this.controls.target).add(offset);
        this.controls.update();
      } else this.applyCurrent();
      this.dirty = true;
    }
  }

  resetCamera(): void {
    this.userCamera = false;
    this.applyCurrent();
    this.controls.update();
  }

  /* ----------------------------------------------------------------------- */
  /* Animation                                                                */
  /* ----------------------------------------------------------------------- */

  setAnimation(mode: AnimationMode, opts: AnimationOptions = {}): void {
    this.mode = mode;
    this.animOpts = { ...opts };
    this.buildRefresh();
    this.time = 0;
    this.playStart = performance.now();
    this.playFrom = 0;
    if (mode === 'none') this.playing = false;
    else this.userCamera = false;
    this.applyCurrent();
  }

  play(): void {
    if (this.mode === 'none') return;
    const d = this.getAnimationDuration();
    if (this.animOpts.loop === false && this.time >= d) this.time = 0;
    this.playing = true;
    this.playFrom = this.time;
    this.playStart = performance.now();
    this.dirty = true;
  }

  pause(): void { this.playing = false; }
  isPlaying(): boolean { return this.playing; }
  getAnimationDuration(): number { return this.animOpts.duration ?? 6; }
  /** Playhead position in seconds. */
  getTime(): number { return this.time; }

  seek(t: number): void {
    this.time = Number.isFinite(t) ? t : 0;
    if (this.playing) { this.playFrom = this.time; this.playStart = performance.now(); }
    this.applyAt(this.time, true);
  }

  private timelineSample(t: number): Sample {
    if (this.mode === 'none') { const r = restSample(this.traits, this.manual.fold, this.manual.open); r.pour = this.pourRig ? this.manual.pour : -1; return r; }
    return sampleTimeline(this.mode, t, this.getAnimationDuration(), this.traits, this.animOpts.loop !== false);
  }

  private applyAt(t: number, camera: boolean): void {
    this.sampleTime = t;
    const s = this.timelineSample(t);
    if (this.mode !== 'none' && !this.playing && this.time === 0 && (this.mode === 'fold')) s.fold = Math.max(s.fold, 0);
    this.applySample(s);
    if (camera && (!this.userCamera)) this.frameCamera(s.cam ?? this.restCam);
  }

  private applyCurrent(): void { this.applyAt(this.time, !this.userCamera); }

  private applySample(s: Sample): void {
    const multi = this.slots.length > 1;
    for (const slot of this.slots) {
      const sz = Math.max(slot.size.x, slot.size.y, slot.size.z);
      const r = slot.traits.rollRadius ?? 0;
      const lying = !multi && r ? s.lying : 0;
      if (this.flatLay) {
        // The whole flat lay turns as one, about the middle of the set.
        const c = Math.cos(s.spin), sn = Math.sin(s.spin);
        slot.motion.position.set(slot.x * c + slot.z * sn, slot.y0 + s.lift * sz, -slot.x * sn + slot.z * c);
        slot.motion.rotation.set(s.tilt, s.spin + slot.rot, 0);
      } else {
        slot.motion.position.set(slot.x, s.lift * sz, slot.z);
        slot.motion.rotation.set(s.tilt, s.spin + slot.rot, 0);
      }
      slot.center.position.set(0, -lying * slot.size.y / 2, 0);
      slot.layer.rotation.set(0, 0, lying * Math.PI / 2);
      const travel = lying ? s.travel * sz : 0;
      slot.layer.position.set(lying * 0, lying * r, travel);
      slot.model.group.rotation.y = lying && r ? -travel / r : 0;
      slot.model.pose({ fold: multi ? 1 : s.fold, open: multi ? 0 : s.open, roll: 0, pour: 0 });
    }
    // The pour: the hero tilts over the glass, which fills.
    const rig = this.pourRig, hero = this.slots[0];
    if (rig && hero && !multi) {
      const p = s.pour >= 0 ? s.pour : this.manual.pour;
      const animated = this.mode === 'pour' || (this.mode === 'none' && p < 1);
      const pose = rig.productPose(animated ? p : 1);
      let mouth: Vector3 | null = null;
      if (animated && pose.tilt > 1e-3) {
        hero.motion.position.copy(pose.position);
        hero.motion.rotation.set(0, 0, -pose.tilt);
        hero.model.pose({ fold: 1, open: 0, roll: 0, pour: p });
        hero.motion.updateMatrixWorld(true);
        mouth = hero.model.info.pour!.mouth.clone().applyMatrix4(hero.motion.matrix);
      }
      rig.update(this.mode === 'fizz' ? 1 : p, this.sampleTime, mouth, pose.tilt);
    }
    this.root.updateMatrixWorld(true);
    this.measure(s.cam?.stable ?? false);
    const key = [s.spin, s.tilt, s.lift, s.lying, s.travel, s.fold, s.open, s.pour, this.manual.pour].map((v) => v.toFixed(4)).join('|');
    if (key !== this.lastPose) { this.lastPose = key; this.shadowDirty = true; }
    this.sample = s;
    this.dirty = true;
  }

  /** World corners of the content (squared in plan for stable, rotation-proof framing). */
  private measure(stable: boolean): void {
    const box = new Box3();
    for (const s of this.slots) contentBox(s.motion, box);
    for (const o of this.extras) if (o.visible) box.expandByObject(o);
    if (box.isEmpty()) box.set(new Vector3(-5, 0, -5), new Vector3(5, 10, 5));
    this.tight.copy(box);
    // A pour frames its whole sweep, so the camera does not pump as the product lifts and turns.
    const sweep = !!this.pourFrame && (this.mode === 'pour' || this.mode === 'fizz' || (this.mode === 'none' && this.manual.pour < 1));
    if (sweep) box.union(this.pourFrame!);
    const c = box.getCenter(new Vector3());
    const min = box.min.clone(), max = box.max.clone();
    const squared = stable && this.slots.length === 1;
    if (squared) {
      const s = this.slots[0];
      const half = (Math.hypot(s.size.x, s.size.z) / 2) * SCENE_UNITS_PER_PT;
      min.x = Math.min(min.x, c.x - half); max.x = Math.max(max.x, c.x + half);
      min.z = Math.min(min.z, c.z - half); max.z = Math.max(max.z, c.z + half);
      if (this.mode === 'roll') { min.z -= half * 1.5; }
    }
    this.center.set((min.x + max.x) / 2, (min.y + max.y) / 2, (min.z + max.z) / 2);
    this.corners = [];
    for (const x of [min.x, max.x]) for (const y of [min.y, max.y]) for (const z of [min.z, max.z]) this.corners.push(new Vector3(x, y, z));
    // Without a rotation-proof frame, fit the content itself: every mesh's own box, transformed
    // (much tighter than the world box around things set at an angle, such as two flyers).
    if (!squared && this.slots.length) {
      const hull: Vector3[] = [];
      const add = (o: Object3D): void => {
        if (!frames(o)) return;
        const m = o as Mesh;
        const im = o as InstancedMesh;
        if (m.isMesh) {
          if (im.isInstancedMesh) { if (!im.boundingBox) im.computeBoundingBox(); }
          else if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
          const b = im.isInstancedMesh ? im.boundingBox : m.geometry.boundingBox;
          if (b && !b.isEmpty()) for (const x of [b.min.x, b.max.x]) for (const y of [b.min.y, b.max.y]) for (const z of [b.min.z, b.max.z]) hull.push(new Vector3(x, y, z).applyMatrix4(m.matrixWorld));
        }
        for (const c of o.children) add(c);
      };
      for (const sl of this.slots) add(sl.motion);
      for (const o of this.extras) if (o.visible) add(o);
      if (hull.length) this.corners = sweep ? [...hull, ...this.corners] : hull;
    }
  }

  private static viewDir(az: number, el: number): Vector3 {
    return new Vector3(Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az));
  }

  private fitDistance(f: Vector3, aspect: number, center: Vector3): number {
    const tanV = Math.tan((this.camera.fov * Math.PI) / 360);
    const tanH = tanV * aspect;
    const up = Math.abs(f.y) > 0.999 ? new Vector3(0, 0, -1) : new Vector3(0, 1, 0);
    const r = up.cross(f).normalize();
    const u = new Vector3().crossVectors(f, r);
    const d = new Vector3();
    let dist = 0.5;
    for (const p of this.corners) {
      d.subVectors(p, center);
      const depth = d.dot(f);
      dist = Math.max(dist, depth + Math.abs(d.dot(r)) / tanH, depth + Math.abs(d.dot(u)) / tanV);
    }
    return dist * MARGIN;
  }

  /**
   * The framing for a view direction: the closest distance at which every corner of the content
   * projects inside the frame less PAD on each side, and the aim panned (across the view) so the
   * projected content sits centred, which perspective alone does not do (a tall box seen from
   * above reaches further down the frame than up). Exact for the box's corners: for each axis of
   * the image, the corners i, j bound the distance D by
   *   (x_i − x_j) / (2·L·tan) + (z_i + z_j) / 2,
   * x across and z toward the camera, L = 1 − 2·PAD the share of the frame the content may use.
   */
  private fitView(f: Vector3, aspect: number, center: Vector3, zoom: number): { dist: number; target: Vector3 } {
    const tanV = Math.tan((this.camera.fov * Math.PI) / 360);
    const tanH = tanV * aspect;
    const up = Math.abs(f.y) > 0.999 ? new Vector3(0, 0, -1) : new Vector3(0, 1, 0);
    const r = up.cross(f).normalize();
    const u = new Vector3().crossVectors(f, r);
    const L = 1 - 2 * PAD;
    const d = new Vector3();
    const px: number[] = [], py: number[] = [], pz: number[] = [];
    for (const p of this.corners) {
      d.subVectors(p, center);
      px.push(d.dot(r)); py.push(d.dot(u)); pz.push(d.dot(f));
    }
    const kx = L * tanH, ky = L * tanV;
    // The pair bound separates: max over i of (x_i / 2Lt + z_i / 2) plus max over j of (−x_j / 2Lt + z_j / 2).
    let ax = -Infinity, bx = -Infinity, ay = -Infinity, by = -Infinity, front = -Infinity;
    for (let i = 0; i < pz.length; i++) {
      const hz = pz[i] / 2;
      ax = Math.max(ax, px[i] / (2 * kx) + hz); bx = Math.max(bx, -px[i] / (2 * kx) + hz);
      ay = Math.max(ay, py[i] / (2 * ky) + hz); by = Math.max(by, -py[i] / (2 * ky) + hz);
      front = Math.max(front, pz[i]);
    }
    const dist = Math.max(0.5, front + 0.05 * this.span, ax + bx, ay + by) * zoom;
    // The pan that centres the projected content at that distance.
    const centre = (q: number[], k: number) => {
      let lo = -Infinity, hi = Infinity;
      for (let i = 0; i < q.length; i++) { const reach = k * (dist - pz[i]); lo = Math.max(lo, q[i] - reach); hi = Math.min(hi, q[i] + reach); }
      return (lo + hi) / 2;
    };
    const target = center.clone().addScaledVector(r, centre(px, kx)).addScaledVector(u, centre(py, ky));
    return { dist, target };
  }

  private frameCamera(cam: CameraKey): void {
    const el = Math.max(0.02, Math.min(1.45, cam.el));
    const f = ProductScene.viewDir(cam.az, el);
    const { dist, target } = this.fitView(f, this.camera.aspect, this.center, cam.zoom);
    if (cam.aimY) {
      const h = Math.max(...this.corners.map((p) => p.y)) - Math.min(...this.corners.map((p) => p.y));
      target.y += h * cam.aimY;
    }
    this.camera.position.copy(target).addScaledVector(f, dist);
    this.camera.lookAt(target);
    this.controls.target.copy(target);
    this.dirty = true;
    this.onCameraChange?.();
  }

  private refitUserCamera(fromAspect: number, toAspect: number): void {
    const target = this.controls.target;
    const offset = this.camera.position.clone().sub(target);
    const dist = offset.length();
    if (dist < 1e-6) return;
    const f = offset.clone().normalize();
    const ratio = dist / this.fitDistance(f, fromAspect, target);
    this.camera.position.copy(target).addScaledVector(f, ratio * this.fitDistance(f, toAspect, target));
    this.camera.lookAt(target);
  }

  /* ----------------------------------------------------------------------- */
  /* Rendering                                                                */
  /* ----------------------------------------------------------------------- */

  /**
   * An export (still, photo, video) takes the canvas: until `endExport`, resizing the view only
   * records the new size. (A resize mid-photo reset the path tracer to the view's size, and the
   * photo came out stretched.)
   */
  beginExport(): void { this.exports++; }
  endExport(): void {
    this.exports = Math.max(0, this.exports - 1);
    if (!this.exports && this.resizeDeferred && !this.disposed) {
      this.resizeDeferred = false;
      this.resize(this.live.w, this.live.h, this.live.pr);
    }
  }
  get exporting(): boolean { return this.exports > 0; }

  resize(width: number, height: number, pixelRatio?: number): void {
    const w = Math.max(1, Math.round(width)), h = Math.max(1, Math.round(height));
    const pr = Math.min(2, Math.max(0.5, pixelRatio ?? (typeof window !== 'undefined' ? window.devicePixelRatio : 1)));
    if (this.exports > 0) { this.live = { w, h, pr }; this.resizeDeferred = true; return; }
    this.offline = false;
    const fromAspect = this.camera.aspect;
    this.live = { w, h, pr };
    this.renderer.setPixelRatio(pr);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    if (!this.userCamera) this.applyCurrent();
    else if (Math.abs(fromAspect - this.camera.aspect) > 1e-3) this.refitUserCamera(fromAspect, this.camera.aspect);
    this.dirty = true;
  }

  render(): void { this.renderNow(); }

  private prepareOffline(w: number, h: number): void {
    if (this.canvas.width !== w || this.canvas.height !== h || this.renderer.getPixelRatio() !== 1) {
      this.renderer.setPixelRatio(1);
      this.renderer.setSize(w, h, false);
    }
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  /** Video export: pose at t, render exactly w × h into the scene canvas and return it. */
  /** `lift`: raise the picture by that share of its height (room for a caption under the product). */
  renderFrame(t: number, width: number, height: number, lift = 0): HTMLCanvasElement {
    if (this.disposed) throw new DOMException('The 3D view was closed during the export.', 'AbortError');
    this.offline = true;
    const w = Math.max(2, Math.round(width)), h = Math.max(2, Math.round(height));
    const liveAspect = this.live.w / this.live.h;
    const pos = this.camera.position.clone(), tgt = this.controls.target.clone();
    this.prepareOffline(w, h);
    if (this.mode !== 'none' || !this.userCamera) this.applyAt(t, true);
    else {
      this.applyAt(t, false);
      this.camera.position.copy(pos); this.controls.target.copy(tgt);
      this.refitUserCamera(liveAspect, w / h);
    }
    if (lift) this.camera.setViewOffset(w, h, 0, Math.round(lift * h), w, h);
    this.renderNow();
    if (lift) this.camera.clearViewOffset();
    return this.canvas;
  }

  /** A still of the current pose and camera at exactly w × h, returned as a separate 2D canvas. */
  renderStill(width: number, height: number): HTMLCanvasElement {
    const w = Math.max(2, Math.round(width)), h = Math.max(2, Math.round(height));
    const wasOffline = this.offline;
    this.offline = true;
    const position = this.camera.position.clone(), target = this.controls.target.clone();
    const liveAspect = this.live.w / this.live.h;
    this.prepareOffline(w, h);
    if (this.userCamera) this.refitUserCamera(liveAspect, w / h);
    else this.frameCamera(this.sample.cam ?? this.restCam);
    this.shadowDirty = true;
    this.renderNow();
    const out = createCanvas(w, h);
    out.getContext('2d')?.drawImage(this.canvas, 0, 0, w, h);
    this.renderer.setPixelRatio(this.live.pr);
    this.renderer.setSize(this.live.w, this.live.h, false);
    this.camera.aspect = this.live.w / this.live.h;
    this.camera.updateProjectionMatrix();
    this.camera.position.copy(position);
    this.controls.target.copy(target);
    this.camera.lookAt(target);
    this.offline = wasOffline;
    this.dirty = true;
    if (!wasOffline) this.renderNow();
    return out;
  }

  /**
   * A path-traced photograph of the current shot (three-gpu-pathtracer): the same studio HDRI,
   * real refraction through glass, liquids, ice and water drops, soft shadows on the set. Renders
   * progressively to `samples` and returns a w × h canvas; the live view stays rasterised.
   */
  async renderPhoto(o: PhotoOptions): Promise<HTMLCanvasElement> {
    const { WebGLPathTracer } = await import('three-gpu-pathtracer');
    const w = Math.max(2, Math.round(o.width)), h = Math.max(2, Math.round(o.height));
    const wasOffline = this.offline;
    this.offline = true;
    const position = this.camera.position.clone(), target = this.controls.target.clone();
    const liveAspect = this.live.w / this.live.h;
    this.prepareOffline(w, h);
    if (this.userCamera) this.refitUserCamera(liveAspect, w / h);
    else this.frameCamera(this.sample.cam ?? this.restCam);
    this.fitClipPlanes();
    // Raster-only parts out, path-tracer stand-ins in.
    const restore: (() => void)[] = [];
    const env = this.scene.environment;
    const eq = await environmentEquirect(this.renderer, this.envPreset);
    this.scene.environment = eq;
    restore.push(() => { this.scene.environment = env; });
    // The tracer wraps a texture background round the set as a panorama: a solid backdrop's glow
    // (a screen-space pool behind the product) would come out as a band above a horizon. The photo
    // keeps the backdrop's plain colour and, with a glow, sets the product in a cove whose wall
    // gives off the pool where the live view paints it.
    let cove: ReturnType<typeof glowCove> | null = null;
    // The set as staged (a dark gradient behind glass is staged as a solid with a glow).
    const stage = this.stage;
    if (stage.preset === 'solid' && !(this.scene.background instanceof Color) && this.scene.background) {
      const bgLive = this.scene.background;
      this.scene.background = new Color(stage.color).multiplyScalar(Math.max(0, Math.min(1, this.lighting.backdrop)));
      restore.push(() => { this.scene.background = bgLive; });
      if (stage.glow > 0 && stage.showGround) {
        const cam = this.camera.position, c = this.center;
        const turn = Math.atan2(cam.x - c.x, cam.z - c.z);
        // The live pool's centre is just below the middle of the frame and reaches about 0.59 of
        // the frame's width: find where that ray meets the wall, and the frame's width there.
        const wallZ = -this.span * 2.2;
        const toLocal = (v: Vector3) => v.clone().sub(c).applyAxisAngle(new Vector3(0, 1, 0), -turn);
        const eye = toLocal(cam), aim = toLocal(new Vector3(0, -0.04, 0.5).unproject(this.camera));
        const d = aim.sub(eye);
        const t = d.z < -1e-6 ? (wallZ - eye.z) / d.z : 0;
        const centreY = Math.max(this.span * 0.3, c.y + eye.y + d.y * t);
        const width = 2 * Math.tan((this.camera.fov * Math.PI) / 360) * this.camera.aspect * Math.max(1, eye.z - wallZ);
        cove = glowCove(stage, this.span, this.lighting.backdrop, centreY, width * 0.586);
        cove.position.set(c.x, -0.004, c.z);
        cove.rotation.y = turn;
        this.scene.add(cove);
        const made = cove;
        restore.push(() => { made.removeFromParent(); made.geometry.dispose(); made.material.emissiveMap?.dispose(); made.material.dispose(); });
      }
    }
    const hidden: Object3D[] = [this.ground, this.contact.group];
    // Raster stand-ins that only cast shadows (garment hem caps) would be solid to the tracer, and
    // live-only touches (a beer's rising bubbles, instanced) it can't take.
    this.scene.traverse((x) => { if (x.userData.shadowOnly || x.userData.liveOnly) hidden.push(x); });
    // Raster tricks with a physical twin for the tracer (a frame's glass: an additive reflection
    // live, thin transmissive glass in the photo).
    this.scene.traverse((x) => {
      const mesh = x as Mesh, twin = x.userData.photoMaterial as Material | undefined;
      if (!mesh.isMesh || !twin) return;
      const live = mesh.material;
      mesh.material = twin;
      restore.push(() => { mesh.material = live; });
    });
    // Geometry twins for the tracer (a bottle's glass with the inside of its wall, so the space
    // above the drink is air).
    this.scene.traverse((x) => {
      const mesh = x as Mesh, twin = x.userData.photoGeometry as BufferGeometry | undefined;
      if (!mesh.isMesh || !twin) return;
      const live = mesh.geometry;
      mesh.geometry = twin;
      restore.push(() => { mesh.geometry = live; });
    });
    for (const obj of hidden) { const v = obj.visible; obj.visible = false; restore.push(() => { obj.visible = v; }); }
    // The HDRI's softboxes light the photo; the raster rig's point-like key would cast hard
    // shadows, so it is only a gentle accent here. Looks led by their lamps over a plain HDRI
    // (golden hour's low sun and window light over daylight, dramatic and night over a strip) lose
    // the look without them: the photo came out flat and neutral, or nearly black. Those keep more
    // of the lamps, the less ambient light the look has. The sets made for a look (stage, backlit,
    // neon, sunset, blinds, beauty) carry its lights in the environment already.
    const lampLed = this.envPreset === 'daylight' || this.envPreset === 'studio-strip';
    const keep = lampLed ? Math.max(0.25, Math.min(1, 1.25 - this.lighting.ambient)) : 0.25;
    // A spot carrying a gobo is the look itself (Noir's blinds, Dappled sun's leaves): it stays whole.
    for (const l of [this.lights.key, this.lights.fill, this.lights.rim, this.lights.spot]) { const i = l.intensity; l.intensity = i * (l === this.lights.spot && this.lighting.gobo ? 1 : keep); restore.push(() => { l.intensity = i; }); }
    // The tracer has no projected spot textures, so a gobo (Noir's blinds, Dappled sun's leaves)
    // becomes what a photographer would rig: a card cut to the pattern in front of the lamp, a
    // third of the way to the product and as wide as the beam there.
    const sp = this.lights.spot;
    if (this.lighting.gobo && sp.visible && sp.intensity > 0) {
      const from = sp.getWorldPosition(new Vector3()), to = sp.target.getWorldPosition(new Vector3());
      const d = from.distanceTo(to) * 0.34, size = 2 * d * Math.tan(sp.angle) * 1.2;
      // Blinds and leaves are cut shapes. Water's net passes light by degree (the dim cells between
      // its lines still let some through): that card is see-through by its alpha, not cut at 0.5,
      // which drew thick lines over black cells.
      const soft = this.lighting.gobo === 'caustics';
      const mat = new MeshStandardMaterial({ color: 0x000000, roughness: 1, alphaMap: goboCard(this.lighting.gobo), alphaTest: soft ? 0 : 0.5, transparent: soft, side: DoubleSide });
      const flag = new Mesh(new PlaneGeometry(size, size), mat);
      flag.position.copy(from).lerp(to, 0.34);
      flag.lookAt(from);
      this.scene.add(flag);
      restore.push(() => { flag.removeFromParent(); flag.geometry.dispose(); mat.dispose(); });
    }
    // On plain and gradient backdrops the live view's floor is the backdrop itself, with the
    // product's shadow over it. This tracer's matte (shadow catcher) flag only cuts a hole, which
    // came out black in the photo, so the floor is a real matte surface, its colour set so that
    // under this photo's environment and lamps it shows the backdrop's colour where it meets it:
    // seamless at the horizon, with the shadows and reflections falling on it.
    if (stage.showGround && !this.backdrop.group.children.length && !cove) {
      const b = stage;
      // The tracer wraps a gradient round the set, so the horizon shows its middle.
      const seen = (this.scene.background instanceof Color ? this.scene.background.clone() : new Color(b.preset === 'gradient' ? mix(b.color, b.color2, 0.5) : '#dddddd')).multiplyScalar(this.scene.backgroundIntensity);
      const sky = eq ? floorIrradiance(eq) : null;
      const bg = seen.clone(), glow = new Color(0, 0, 0);
      if (sky) {
        const e = sky.map((v) => v * this.scene.environmentIntensity);
        // The directional lamps light the whole floor; the spot only its pool.
        for (const l of [this.lights.key, this.lights.fill, this.lights.rim]) {
          if (!l.visible || l.intensity <= 0) continue;
          const up = Math.max(0, l.position.clone().sub(l.target.position).normalize().y) * l.intensity;
          e[0] += l.color.r * up; e[1] += l.color.g * up; e[2] += l.color.b * up;
        }
        // Under a low-key look no matte colour reflects enough: the floor then reflects what it can,
        // keeping the backdrop's hue, and gives off the rest (its shadows grow fainter, not off-colour).
        const c = [seen.r, seen.g, seen.b];
        const t = Math.min(1, ...c.map((v, i) => (v > 1e-4 ? e[i] / (Math.PI * v) : 1)));
        bg.setRGB(...(c.map((v, i) => Math.min(1, (t * Math.PI * v) / Math.max(1e-4, e[i]))) as [number, number, number]));
        glow.copy(seen).multiplyScalar(1 - t);
      }
      // No sheen: the specular term grows toward the horizon, where it came out as a grainy band.
      const mat = new MeshPhysicalMaterial({ color: bg, roughness: 1, emissive: glow, specularIntensity: 0 });
      // Within the camera's far plane (the denoiser's guides end there: the floor past it stayed
      // grainy); beyond it the backdrop, the same colour, carries on to the horizon.
      const floor = new Mesh(new CircleGeometry(this.span * 10, 96).rotateX(-Math.PI / 2), mat);
      floor.position.set(this.center.x, -0.003, this.center.z);
      this.scene.add(floor);
      restore.push(() => { floor.removeFromParent(); floor.geometry.dispose(); mat.dispose(); });
    }
    // Hashed alpha (ice fractures, perfume decorations) is stochastic transparency to the path
    // tracer only when the material says transparent. Finely tiled micro-relief normal maps (knit,
    // weave, paper tooth, brushing) go: the tracer samples textures without mipmaps, so a map
    // repeated a hundred times across a garment aliases into dark blotches, and the relief is
    // below the photo's resolution anyway.
    const seen = new Set<Material>();
    this.scene.traverse((x) => {
      const mats = (x as Mesh).material as Material | Material[] | undefined;
      if (!mats) return;
      for (const q of Array.isArray(mats) ? mats : [mats]) {
        if (seen.has(q)) continue;
        seen.add(q);
        if (q.alphaHash && !q.transparent) {
          q.transparent = true;
          restore.push(() => { q.transparent = false; });
        }
        const pm = q as MeshStandardMaterial;
        const nm = pm.normalMap;
        if (nm && nm.repeat.x * nm.repeat.y > 24) {
          pm.normalMap = null;
          restore.push(() => { pm.normalMap = nm; });
        }
      }
    });
    // Multi-material meshes are split into one mesh per group: this path tracer (0.0.24) gives
    // each mesh one material slot while listing every material of an array, so the materials of
    // all later meshes would shift (a card's print came out on the wrong face). It also ignores
    // material.visible: hidden groups (a card's extrusion caps, coplanar with its printed faces)
    // are left out, and meshes with nothing visible go.
    const hiddenNow: Mesh[] = [];
    const split: Mesh[] = [];
    this.scene.traverseVisible((x) => { if ((x as Mesh).isMesh && !(x as InstancedMesh).isInstancedMesh) split.push(x as Mesh); });
    for (const m of split) {
      const mats = Array.isArray(m.material) ? m.material : [m.material];
      if (!Array.isArray(m.material)) { if (!m.material.visible) hiddenNow.push(m); continue; }
      hiddenNow.push(m);
      const g = m.geometry, src = g.index;
      const groups = g.groups.length ? g.groups : [{ start: 0, count: Infinity, materialIndex: 0 }];
      const total = src ? src.count : g.getAttribute('position').count;
      for (const gr of groups) {
        const mat = mats[gr.materialIndex ?? 0];
        if (!mat?.visible) continue;
        const idx: number[] = [];
        for (let i = gr.start, end = Math.min(total, gr.start + gr.count); i < end; i++) idx.push(src ? src.getX(i) : i);
        if (!idx.length) continue;
        const sg = g.clone();
        sg.clearGroups();
        sg.setIndex(idx);
        const part = new Mesh(sg, mat);
        part.matrixAutoUpdate = false;
        part.matrix.copy(m.matrix);
        part.castShadow = m.castShadow;
        part.receiveShadow = m.receiveShadow;
        m.parent!.add(part);
        restore.push(() => { part.removeFromParent(); sg.dispose(); });
      }
    }
    for (const m of hiddenNow) { m.visible = false; restore.push(() => { m.visible = true; }); }
    // Inside surfaces drawn as a BackSide twin of the outside's geometry (garment insides, label
    // backings) are coplanar with it: the tracer may hit the twin first, skip it as the wrong side
    // and then miss the outside too, seeing into the garment (dark blotches). Nudge the twins
    // a fraction of a millimetre inward for the photo.
    const byGeo = new Map<unknown, Mesh[]>();
    this.scene.traverseVisible((x) => { const m = x as Mesh; if (m.isMesh) byGeo.set(m.geometry, [...(byGeo.get(m.geometry) ?? []), m]); });
    for (const list of byGeo.values()) {
      if (list.length < 2) continue;
      for (const m of list) {
        const mat = m.material as Material;
        if (Array.isArray(m.material) || mat.side !== BackSide || !m.geometry.getAttribute('normal')) continue;
        const g = m.geometry.clone();
        const pos = g.getAttribute('position'), nor = g.getAttribute('normal');
        const eps = 0.02 / Math.max(1e-6, m.getWorldScale(this.tmpV).x); // 0.2 mm in scene units (cm)
        for (let i = 0; i < pos.count; i++) pos.setXYZ(i, pos.getX(i) - nor.getX(i) * eps, pos.getY(i) - nor.getY(i) * eps, pos.getZ(i) - nor.getZ(i) * eps);
        const orig = m.geometry;
        m.geometry = g;
        restore.push(() => { m.geometry = orig; g.dispose(); });
      }
    }
    const drops = this.dew?.photoDrops();
    if (drops) { drops.visible = true; restore.push(() => { drops.visible = false; }); }
    restore.push(bakeInstances(this.scene));
    this.scene.updateMatrixWorld(true);
    // three-gpu-pathtracer 0.0.24 still passes three-mesh-bvh a deprecated option (a warning per
    // BVH): name the new one instead, and keep the warning from its constructor's empty scene out
    // of the console.
    const warn = console.warn;
    console.warn = (...a: unknown[]) => { if (!(typeof a[0] === 'string' && a[0].includes('maxLeafTris'))) warn(...a); };
    let pt: InstanceType<typeof WebGLPathTracer>;
    try { pt = new WebGLPathTracer(this.renderer); } finally { console.warn = warn; }
    (pt as unknown as { _generator: { bvhOptions: Record<string, unknown> } })._generator.bvhOptions = { maxLeafTris: 0, maxLeafSize: 1 };
    nanSafePathTracer(pt);
    let aborted = false;
    try {
      // Samples accumulate off screen; the canvas is only refreshed for previews and at the end.
      pt.renderToCanvas = false;
      pt.rasterizeScene = false;
      pt.minSamples = 0;
      pt.renderDelay = 0;
      pt.fadeDuration = 0;
      pt.dynamicLowRes = false;
      pt.bounces = o.bounces ?? 8;
      pt.transmissiveBounces = 10;
      pt.filterGlossyFactor = 0.3;
      // Modest tiles (~60k px) to start: one long GPU submission is what the OS kills, while tiny
      // tiles waste the GPU. The grid is refined below from measured GPU time.
      let tiles = Math.max(1, Math.min(16, Math.ceil(Math.sqrt((w * h) / 60_000))));
      pt.tiles.set(tiles, tiles);
      // Material textures share one array: size it to how many there are.
      const textures = new Set<unknown>();
      this.scene.traverseVisible((x) => { const mm = (x as Mesh).material as Material | Material[] | undefined; if (!mm) return; for (const q of Array.isArray(mm) ? mm : [mm]) for (const v of Object.values(q)) if (v && (v as { isTexture?: boolean }).isTexture) textures.add(v); });
      const ts = textures.size <= 6 ? 4096 : textures.size <= 14 ? 3072 : 2048;
      pt.textureSize.set(ts, ts);
      // BVH built on the main thread (no worker to set up); a beat for the UI first.
      await new Promise((r) => setTimeout(r, 0));
      pt.setScene(this.scene, this.camera);
      // Paced against the GPU: queueing samples faster than the GPU finishes them lets one
      // submission grow past the driver's watchdog and the context is lost (a black photo). Each
      // batch of tiles waits for its fence; the batch grows while tiles are cheap and the tile
      // grid gets finer when a single tile takes too long.
      const gl = this.renderer.getContext() as WebGL2RenderingContext;
      let lost = false;
      const onLost = () => { lost = true; };
      this.canvas.addEventListener('webglcontextlost', onLost);
      restore.push(() => this.canvas.removeEventListener('webglcontextlost', onLost));
      const present = () => {
        // Draw the accumulated image to the canvas without tracing another tile.
        pt.renderToCanvas = true;
        pt.pausePathTracing = true;
        pt.renderSample();
        pt.pausePathTracing = false;
        pt.renderToCanvas = false;
        this.monoPass();
      };
      let batch = 1, tunedPass = -1, shown = performance.now();
      // The image at half the samples, kept for the denoiser's per-pixel noise estimate.
      let half: DenoisedPhoto | null = null;
      restore.push(() => half?.dispose());
      while (pt.samples < o.samples) {
        // Stopped, or the 3D view was closed (its renderer is gone).
        if (o.signal?.aborted || this.disposed) { aborted = true; break; }
        if (lost) throw new Error('The GPU reset during the photo render; try fewer samples or a smaller size.');
        const t0 = performance.now(), before = pt.samples;
        let n = 0;
        for (; n < batch && pt.samples < o.samples; n++) pt.renderSample();
        await gpuFinish(gl);
        const ms = performance.now() - t0, perTile = ms / Math.max(1, n);
        // Submissions of ~60–160 ms keep the GPU busy and the page responsive. Nothing renders
        // while the shaders compile, so batches grow only on measured work.
        if (pt.samples === before) batch = 1;
        else if (ms < 60 && batch < 256) batch *= 2;
        else if (ms > 160 && batch > 1) batch = Math.max(1, batch >> 1);
        // The tile grid is read at the start of each pass, so it can be retuned any time (once a pass).
        const pass = Math.floor(pt.samples);
        if (pass > tunedPass && pt.samples > before) {
          const next = perTile > 140 ? Math.ceil(tiles * 1.4) : perTile < 12 && tiles > 1 ? Math.floor(tiles / 1.4) : tiles;
          if (next !== tiles && next >= 1 && next <= 40) { tiles = next; pt.tiles.set(tiles, tiles); tunedPass = pass; }
        }
        if (!half && o.samples >= 16 && pt.samples >= o.samples / 2) half = snapshotTexture(this.renderer, pt.target.texture, w, h);
        if (performance.now() - shown > 500) { present(); shown = performance.now(); }
        o.onProgress?.(Math.min(1, pt.samples / o.samples), pt.samples);
      }
      if (aborted) throw new DOMException('Photo render cancelled', 'AbortError');
      if (lost) throw new Error('The GPU reset during the photo render; try fewer samples or a smaller size.');
      if (o.denoise !== false) {
        // Guided by albedo, normals and depth of this very view: grain goes, print stays sharp.
        const dn = denoisePhoto(this.renderer, this.scene, this.camera, pt.target.texture, w, h, o.denoise?.strength ?? 1, half?.texture ?? null);
        const plain = pt.renderToCanvasCallback;
        pt.renderToCanvasCallback = (target, renderer, quad) => {
          (quad.material as unknown as { map: unknown }).map = dn.texture;
          plain(target, renderer, quad);
        };
        try { present(); } finally { pt.renderToCanvasCallback = plain; dn.dispose(); }
      } else present();
      o.onProgress?.(1, pt.samples);
      const out = createCanvas(w, h);
      out.getContext('2d')?.drawImage(this.canvas, 0, 0, w, h);
      return out;
    } finally {
      pt.dispose();
      for (const r of restore.reverse()) r();
      this.renderer.setPixelRatio(this.live.pr);
      this.renderer.setSize(this.live.w, this.live.h, false);
      this.camera.aspect = this.live.w / this.live.h;
      this.camera.updateProjectionMatrix();
      this.camera.position.copy(position);
      this.controls.target.copy(target);
      this.camera.lookAt(target);
      this.offline = wasOffline;
      this.shadowDirty = true;
      this.dirty = true;
    }
  }

  snapshot(): string {
    this.renderNow();
    return this.canvas.toDataURL('image/png');
  }

  private renderNow(): void {
    if (this.disposed) return;
    const c = this.center;
    this.backdrop.follow(c.x, c.z, Math.atan2(this.camera.position.x - c.x, this.camera.position.z - c.z));
    if (this.shadowDirty) {
      if (this.backdropState.showGround && this.slots.length) {
        // Clear films (vinyl stickers, window film) let the light through: no contact shadow.
        const hide: Object3D[] = [this.ground, this.backdrop.group];
        for (const s of this.slots) s.model.group.traverse((x) => { if (x.userData.noContactShadow) hide.push(x); });
        this.contact.render(this.renderer, this.scene, hide);
      }
      this.renderer.shadowMap.needsUpdate = true;
      this.shadowDirty = false;
    }
    this.fitClipPlanes();
    this.roomReflections();
    this.renderer.info.render.frame++;
    this.renderer.render(this.scene, this.camera);
    this.monoPass();
    this.dirty = false;
    if (this.reprime.length) {
      // See `primed`: every material on a new variant lets go of its program, so it is compiled afresh.
      for (const m of this.reprime) { this.primed.add(m.customProgramCacheKey()); m.dispose(); }
      this.reprime = [];
      this.dirty = true;
    }
  }

  /**
   * Flat metal (brushed letters on a wall) mirrors what is in front of it, which a studio
   * environment leaves dim: a face square to the camera reads as a flat, dull colour, brass as
   * mustard. Materials that ask for it (userData.roomReflections, a strength) mirror the
   * procedural room instead (bright panels overhead and around, as in a lobby), at a strength that
   * follows the look's ambient light so night and noir stay dark. Checked on each frame: models
   * build their meshes late (letters arrive with the artwork) and reuse the materials.
   */
  private roomReflections(): void {
    const level = this.lighting.ambient, room = this.envTarget.texture;
    this.root.traverse((o) => {
      const m = (o as Mesh).material;
      if (!m) return;
      for (const x of Array.isArray(m) ? m : [m]) {
        const k = x.userData.roomReflections, std = x as MeshStandardMaterial;
        if (typeof k !== 'number') {
          // No longer asked for (the foil was taken off the print): back to the look's environment.
          if (std.envMap === room) std.envMap = null;
          const u = x.userData.roomUniform as { value: number } | undefined;
          if (u) u.value = 1;
          continue;
        }
        std.envMap = room;
        std.envMapIntensity = k * level;
        if (x.userData.roomMetalOnly) roomMetalOnly(std).value = ENV_INFO.room.intensity / k;
      }
    });
  }

  private readonly frame = (now: number): void => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.frame);
    if (this.offline) return;
    if (this.playing && this.mode !== 'none') {
      let t = this.playFrom + (now - this.playStart) / 1000;
      const d = this.getAnimationDuration();
      if (this.animOpts.loop === false && t >= d) { t = d; this.playing = false; }
      this.time = t;
      this.applyAt(t, !this.userCamera);
    }
    this.guardCamera();
    if (this.controls.update()) this.dirty = true;
    if (this.dirty) this.renderNow();
  };

  /**
   * Keep the orbiting camera out of the products: the closest the controls may dolly in is where
   * the view ray from the target leaves the content's box (plus a few millimetres), so zooming in
   * never ends inside a can, a box or a garment.
   */
  private guardCamera(): void {
    const b = this.tight;
    const floor = this.span * 0.04;
    if (b.isEmpty()) { this.controls.minDistance = floor; return; }
    const t = this.controls.target;
    const dir = this.tmpV.subVectors(this.camera.position, t);
    const len = dir.length();
    if (len < 1e-6) return;
    dir.divideScalar(len);
    const margin = Math.max(0.12, this.span * 0.012);
    let exit = Infinity;
    for (const ax of ['x', 'y', 'z'] as const) {
      const lo = b.min[ax] - margin, hi = b.max[ax] + margin, o = t[ax], d = dir[ax];
      if (o < lo || o > hi) { exit = 0; break; }
      if (Math.abs(d) > 1e-9) exit = Math.min(exit, ((d > 0 ? hi : lo) - o) / d);
    }
    this.controls.minDistance = Math.max(floor, Number.isFinite(exit) ? exit : 0);
  }

  /**
   * Near / far planes hugging the shot (after Book Design Studio): the near plane as far out as
   * the products and the floor in front of the lens allow, the far plane just past the set. Depth
   * precision then stays fine enough that the shadow catcher, contact shadow and backdrop floor
   * (fractions of a millimetre apart) and labels on glass never fight, at any distance.
   */
  private fitClipPlanes(): void {
    const cam = this.camera;
    cam.updateMatrixWorld();
    const toBox = this.tight.isEmpty() ? 0.5 : this.tight.distanceToPoint(cam.position);
    const floorGap = Math.max(Math.abs(cam.position.y), 0.02 * this.span) * 0.6;
    const near = Math.max(0.01, 0.5 * Math.min(toBox > 0 ? toBox : 0.02, floorGap));
    const far = cam.position.distanceTo(this.center) + this.span * 12;
    if (Math.abs(near - cam.near) > 1e-6 || Math.abs(far - cam.far) > 1e-6) {
      cam.near = near;
      cam.far = far;
      cam.updateProjectionMatrix();
    }
  }

  /**
   * Texture density the hero product needs in the current view (px per pt of artwork), for
   * re-rasterising its art when the camera comes close; rendered at width × height (drawing buffer
   * by default).
   */
  getTextureDemand(width?: number, height?: number): number {
    const size = width && height ? new Vector2(width, height) : this.renderer.getDrawingBufferSize(new Vector2());
    const s = this.slots[0];
    if (!s) return 0;
    const box = new Box3().setFromObject(s.motion);
    if (box.isEmpty()) return 0;
    const d = Math.max(box.distanceToPoint(this.camera.position), this.span * 0.05);
    const pxPerUnit = size.y / (2 * d * Math.tan((this.camera.fov * Math.PI) / 360));
    return pxPerUnit * SCENE_UNITS_PER_PT * 1.2;
  }

  /** Called after the camera moved (orbit, zoom, framing); the viewer re-checks texture sharpness. */
  onCameraChange: (() => void) | null = null;

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.monoQuad?.dispose();
    (this.monoQuad?.material as ShaderMaterial | undefined)?.dispose();
    this.monoTex?.dispose();
    this.controls.dispose();
    for (const s of this.slots) s.model.dispose();
    this.slots = [];
    this.dew?.undo();
    this.iceSet?.dispose();
    this.pourRig?.dispose();
    this.contact.dispose();
    this.backdrop.dispose();
    this.ground.geometry.dispose();
    this.ground.material.dispose();
    this.envTarget.dispose();
    this.pmrem.dispose();
    void disposeEnvironments(this.renderer);
    this.scene.clear();
    this.renderer.dispose();
  }
}
