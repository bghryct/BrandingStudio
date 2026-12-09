/**
 * Branding Studio — core document model.
 *
 * All geometry is stored in PostScript points (1 pt = 1/72 in), the native unit of PDF and of
 * type sizes, so the text engine, the SVG/Canvas renderers and the PDF writer never round-trip
 * through a lossy conversion. Display units (mm, in …) are a view concern.
 *
 * A project holds a brand kit and a list of products. Each product is an instance of a
 * parametric template (a can, a carton, a tote …); the template turns the product's options
 * into a dieline made of one or more print surfaces. Artwork lives per surface. Coordinates of
 * an element are relative to the top-left corner of its surface's trim box, or — when the
 * element is anchored — to the top-left corner of a panel of that surface, so artwork follows
 * the panel when the dimensions change. Negative values or values past the cut reach into the
 * bleed.
 */

export type ID = string;
export type Unit = 'mm' | 'cm' | 'in' | 'pt' | 'pc' | 'px';

export type BlendMode =
  | 'normal' | 'multiply' | 'screen' | 'overlay' | 'darken' | 'lighten'
  | 'color-dodge' | 'color-burn' | 'hard-light' | 'soft-light'
  | 'difference' | 'exclusion' | 'hue' | 'saturation' | 'color' | 'luminosity';

/** CMYK in percent, 0–100. */
export interface CMYK { c: number; m: number; y: number; k: number }

export type ColorRole = 'primary' | 'secondary' | 'accent' | 'neutral' | 'background';

/** A palette colour (the brand palette doubles as the swatch list everywhere). */
export interface Swatch {
  id: ID;
  name: string;
  hex: string;
  /** Exact process build used by the PDF writer when the colour is used. */
  cmyk?: CMYK;
  /** Spot / solid ink reference, e.g. "Brand Red · 185 C". Printed as a separation on request. */
  spot?: string;
  role?: ColorRole;
}

/* ------------------------------------------------------------------------- */
/* Typography                                                                 */
/* ------------------------------------------------------------------------- */

export type TextAlign = 'left' | 'right' | 'center' | 'justify' | 'justify-all';
export type DropCapFrame = 'none' | 'gilded' | 'vine' | 'rubric' | 'box' | 'outline';

export interface DropCapStyle {
  enabled: boolean;
  lines: number;
  fontFamily: string | null;
  weight: number;
  color: string;
  frame: DropCapFrame;
  frameColor: string;
  gap: number;
}

export interface TextStyle {
  fontFamily: string;
  fontSize: number;        // pt
  leading: number;         // pt, baseline to baseline
  weight: number;          // 100–900 (drives `wght` on variable fonts)
  italic: boolean;
  tracking: number;        // thousandths of an em
  wordSpacing: number;
  align: TextAlign;
  color: string;
  axes: Record<string, number>;
  features: Record<string, boolean>;
  hyphenate: boolean;
  language: string;
  firstLineIndent: number;
  indentFirstParagraph: boolean;
  paragraphSpacing: number;
  opticalMargin: boolean;
  baselineGrid: boolean;
  direction: 'ltr' | 'rtl';
  writingMode: 'horizontal' | 'vertical';
  tateChuYoko: boolean;
  textTransform: 'none' | 'uppercase' | 'lowercase' | 'small-caps';
  firstLineSmallCaps: boolean;
  dropCap: DropCapStyle;
  avoidRunts: boolean;
  kerning?: KerningMode;
  leftIndent?: number;
  rightIndent?: number;
  wordSpaceMin?: number;
  wordSpaceMax?: number;
  hyphenMinWord?: number;
  hyphenBefore?: number;
  hyphenAfter?: number;
  hyphenLimit?: number;
  hyphenateCaps?: boolean;
}

export type KerningMode = 'metrics' | 'optical' | 'none';

export interface ParagraphStyleProps {
  fontFamily?: string;
  fontSize?: number;
  leading?: number;
  weight?: number;
  italic?: boolean;
  tracking?: number;
  color?: string;
  align?: TextAlign;
  firstLineIndent?: number;
  leftIndent?: number;
  rightIndent?: number;
  spaceBefore?: number;
  spaceAfter?: number;
  textTransform?: TextStyle['textTransform'];
  features?: Record<string, boolean>;
  hyphenate?: boolean;
  kerning?: KerningMode;
}

export interface CharacterStyleProps {
  fontFamily?: string;
  weight?: number;
  italic?: boolean;
  sizeScale?: number;
  tracking?: number;
  color?: string;
  textTransform?: TextStyle['textTransform'];
  position?: 'normal' | 'superscript' | 'subscript';
  baselineShift?: number;
  features?: Record<string, boolean>;
}

export interface ParagraphStyleDef { id: ID; name: string; props: ParagraphStyleProps }
export interface CharacterStyleDef { id: ID; name: string; props: CharacterStyleProps }

/* ------------------------------------------------------------------------- */
/* Elements                                                                   */
/* ------------------------------------------------------------------------- */

export type ElementType =
  | 'text' | 'image' | 'shape' | 'rule' | 'path' | 'svg'
  | 'gradient' | 'pattern' | 'drawing' | 'logo' | 'barcode' | 'qr' | 'nutrition';

/**
 * Print finishing. Foils, emboss/deboss and spot UV render in 3D and are separated onto named
 * spot plates in the PDF. `white-base` is an opaque white underprint: on bare aluminium, clear
 * film or glass it makes the item opaque instead of a transparent ink.
 */
export type Finish =
  | 'none' | 'gold-foil' | 'silver-foil' | 'copper-foil' | 'holo-foil'
  | 'emboss' | 'blind-deboss' | 'spot-gloss' | 'white-base';

export interface ElementBase {
  id: ID;
  type: ElementType;
  name: string;
  x: number; y: number; w: number; h: number; // pt
  rotation: number;  // degrees, about the box centre
  opacity: number;   // 0–1
  blend: BlendMode;
  locked: boolean;
  hidden: boolean;
  flipX?: boolean;
  flipY?: boolean;
  finish?: Finish;
  /** Panel of the surface this item is anchored to (x / y are relative to that panel). */
  anchor?: string | null;
  /**
   * The layout an option change last resized (its frame's size, its box and inner sizes) and what
   * the refit made of it: later refits work from that layout, so trying another shape and going
   * back restores it, until the element is moved or resized by hand (see model/refit.ts).
   */
  refit?: { fw: number; fh: number; base: number[]; out: number[] };
  /** Unused here (no threads); kept so shared text tooling stays compatible. */
  spreadAbove?: boolean;
}

export interface TextElement extends ElementBase {
  type: 'text';
  text: string;
  style: TextStyle;
  columns: number;
  columnGap: number;
  inset: number;
  verticalAlign: 'top' | 'middle' | 'bottom';
  /** Text threads are not used in Branding Studio; always null. */
  flowNext: ID | null;
  fill: string | null;
  paraStyle?: ID | null;
  /** Shrink the type to fit the frame (one line headlines, can wordmarks). */
  autoFit?: boolean;
}

export interface ImageElement extends ElementBase {
  type: 'image';
  assetId: ID | null;
  fit: 'cover' | 'contain' | 'fill';
  offsetX: number;
  offsetY: number;
  zoom: number;
  grayscale: boolean;
  duotone: [string, string] | null;
  placeholder?: boolean;
}

export interface GradientStopDef { offset: number; color: string }

/** A linear or radial gradient fill for shapes and paths. Angle in degrees (0 = left → right). */
export interface GradientFill {
  kind: 'linear' | 'radial';
  angle: number;
  stops: GradientStopDef[];
}

export type ShapeKind = 'rect' | 'ellipse' | 'polygon' | 'star' | 'triangle' | 'arc' | 'pill' | 'burst' | 'arch';

export interface StrokeStyle {
  fill: string | null;
  stroke: string | null;
  strokeWidth: number;
  dash: number[];
  cap: 'butt' | 'round' | 'square';
  join: 'miter' | 'round' | 'bevel';
}

export interface ShapeElement extends ElementBase, StrokeStyle {
  type: 'shape';
  shape: ShapeKind;
  radius: number;
  sides: number;
  innerRatio: number;
  /** Gradient fill (overrides `fill`). */
  gradient?: GradientFill | null;
}

export type RuleKind = 'single' | 'double' | 'scotch' | 'dotted' | 'wave' | 'zigzag' | 'greek-key' | 'chain';

export interface RuleElement extends ElementBase {
  type: 'rule';
  kind: RuleKind;
  stroke: string;
  strokeWidth: number;
  dash: number[];
  cap: 'butt' | 'round' | 'square';
}

export interface PathElement extends ElementBase, StrokeStyle {
  type: 'path';
  d: string;
  vw: number;
  vh: number;
  fillRule: 'nonzero' | 'evenodd';
  gradient?: GradientFill | null;
}

export interface SvgElement extends ElementBase {
  type: 'svg';
  assetId: ID | null;
  fillOverride: string | null;
  strokeOverride: string | null;
}

/** Soft tonal mesh gradient (after Koichi Sato). */
export interface GradientPoint { x: number; y: number; color: string; radius: number }
export interface GradientElement extends ElementBase {
  type: 'gradient';
  base: string;
  points: GradientPoint[];
  softness: number;
  grain: number;
  glow: boolean;
}

export type PatternKind =
  | 'stripes' | 'pinstripe' | 'dots' | 'checker' | 'gingham' | 'chevron' | 'waves' | 'scales'
  | 'triangles' | 'halftone' | 'terrazzo' | 'confetti' | 'grid' | 'diamonds' | 'sunburst' | 'type-repeat' | 'mark-repeat';

/** Repeat pattern for packaging grounds. `scale` is the repeat size in pt. */
export interface PatternElement extends ElementBase {
  type: 'pattern';
  kind: PatternKind;
  color: string;
  color2: string;
  background: string | null;
  scale: number;
  angle: number;
  /** Mark size relative to the repeat, 0–1. */
  density: number;
  seed: number;
  text: string;
  fontFamily: string;
}

export type BrushType =
  | 'pencil' | 'graphite' | 'charcoal' | 'crayon' | 'pastel' | 'marker'
  | 'highlighter' | 'fineliner' | 'ink' | 'calligraphy' | 'watercolor'
  | 'gouache' | 'airbrush' | 'stipple' | 'gold-leaf' | 'eraser';

export interface BrushStroke {
  id: ID;
  brush: BrushType;
  color: string;
  size: number;
  opacity: number;
  flow: number;
  hardness: number;
  grain: number;
  wetness: number;
  angle: number;
  seed: number;
  points: number[];
}

export interface DrawingElement extends ElementBase {
  type: 'drawing';
  strokes: BrushStroke[];
  paperGrain: number;
}

export type LogoVariant = 'lockup' | 'stacked' | 'wordmark' | 'mark' | 'badge' | 'monogram';

/** The brand's logo, drawn from the brand kit (uploaded artwork or the generated mark + wordmark). */
export interface LogoElement extends ElementBase {
  type: 'logo';
  variant: LogoVariant;
  /** null = brand primary / ink colour. */
  color: string | null;
  /** Mark / badge accent; null = brand accent. */
  color2: string | null;
  /** Override the wordmark text (defaults to the brand name). */
  text: string | null;
}

export interface BarcodeElement extends ElementBase {
  type: 'barcode';
  symbology: 'ean13' | 'upca';
  /** Digits without the check digit (it is computed). */
  code: string;
  color: string;
  background: string | null;
  showText: boolean;
}

/** A QR code: a web address or any text, drawn in the brand's style. */
export interface QrElement extends ElementBase {
  type: 'qr';
  /** What it encodes: a web address, or any text. */
  data: string;
  /** Error correction: L 7 %, M 15 %, Q 25 %, H 30 % of the code can be lost and still read. */
  ecc: 'L' | 'M' | 'Q' | 'H';
  /** How the modules are drawn. */
  style: 'square' | 'rounded' | 'dots';
  color: string;
  /** The three corner squares; null: the same as the code. */
  eyeColor: string | null;
  /** The ground and quiet zone; null leaves them clear. */
  background: string | null;
  /** The brand's mark in the middle (the code is then encoded at H). */
  logo: boolean;
}

/** What one serving holds (the amounts a US label prints; the EU table works out per 100 g / ml). */
export interface NutritionFacts {
  /** kcal */
  calories: number;
  /** g */
  fat: number;
  saturated: number;
  trans: number;
  /** mg */
  cholesterol: number;
  sodium: number;
  /** g */
  carbs: number;
  fibre: number;
  sugars: number;
  addedSugars: number;
  protein: number;
  /** mcg, mg, mg, mg */
  vitaminD: number;
  calcium: number;
  iron: number;
  potassium: number;
}

/**
 * A nutrition panel: the US FDA "Nutrition Facts" label (rounded the FDA's way, with % Daily
 * Values) or the EU / UK nutrition declaration (per 100 g or ml and per serving, energy in kJ and
 * kcal, salt from sodium). Laid out to the element's width; it shrinks to fit its height.
 */
export interface NutritionElement extends ElementBase {
  type: 'nutrition';
  format: 'us' | 'eu';
  /** One serving, as the label names it ("1 can"). */
  servingLabel: string;
  servingSize: number;
  unit: 'g' | 'ml';
  /** Servings per container. */
  servings: number;
  facts: NutritionFacts;
  color: string;
  background: string | null;
}

export type Element =
  | TextElement | ImageElement | ShapeElement | RuleElement | PathElement | SvgElement
  | GradientElement | PatternElement | DrawingElement | LogoElement | BarcodeElement | QrElement | NutritionElement;

/* ------------------------------------------------------------------------- */
/* Brand kit                                                                  */
/* ------------------------------------------------------------------------- */

export type LogoMark = 'circle' | 'leaf' | 'wave' | 'star' | 'drop' | 'bolt' | 'sun' | 'diamond' | 'arch'
  | 'square' | 'hexagon' | 'shield' | 'mountain' | 'flower' | 'flame' | 'crown' | 'heart' | 'ring' | 'spark' | 'none';

/** The brand's words, used by every generated design (packaging, print, posts, the brand book). */
export interface BrandCopy {
  /**
   * Product, flavour or range names: one per product, in order. A name may say what that product
   * is after a dash ("Pils — Czech-style lager"); see model/variants.
   */
  variants: string[];
  /** Each name's own descriptor, in the same order ('' = the brand's descriptor); see model/variants. */
  variantDescriptors?: string[];
  /** What the product is, in a few words ("Sparkling citrus water"). */
  descriptor: string;
  /** A short story for backs of packs, posts and posters. */
  blurb: string;
  /** Ingredients, materials or the small print on a back panel. */
  ingredients: string;
  web: string;
  /** A short claim or slogan for headlines. */
  claim: string;
  contact: { name: string; title: string; phone: string; email: string; address: string };
}

export type SonicInstrument = 'bell' | 'glass' | 'marimba' | 'piano' | 'pluck' | 'synth';

/** The sonic logo (Identity › Sonic logo): everything it is synthesised from. */
export interface SonicSettings {
  seed: number;
  instrument: SonicInstrument;
  /** The key's root, semitones above C. */
  key: number;
  /** Beats per minute. */
  tempo: number;
  /** Reverb, 0–1. */
  space: number;
  /** End on a chord under the last note. */
  chord: boolean;
  /** Left out of the logo animation and the brand film (unset: it plays under both). */
  silent?: boolean;
}

export interface BrandKit {
  name: string;
  tagline: string;
  /** The sonic logo, once one is chosen. */
  sonic?: SonicSettings;
  /** The brand's own copy; fields left out follow the starter brand's, or a default from the name. */
  copy?: Partial<BrandCopy>;
  palette: Swatch[];
  fonts: { headline: string; body: string; accent: string };
  logo: {
    /** Uploaded logo artwork (SVG or bitmap); overrides the generated logo. */
    assetId: ID | null;
    mark: LogoMark;
    monogram: string;
    weight: number;
    /** Letter spacing of the wordmark, thousandths of an em. */
    tracking: number;
    uppercase: boolean;
  };
  /** Editing a kit colour or typeface updates every design that uses it. */
  propagate: boolean;
  /** The icon set (absent: suggested from the products, drawn to match the logo). */
  icons?: BrandIcons;
}

export type IconLook = 'line' | 'duotone' | 'badge';

/** The brand's icon set; fields left out follow the brand (see src/engine/icons.ts). */
export interface BrandIcons {
  /** Icon ids, in order. */
  picks?: string[];
  look?: IconLook;
  /** Line weight on the 24-unit grid. */
  stroke?: number;
  corners?: 'round' | 'square';
}

/* ------------------------------------------------------------------------- */
/* Products                                                                   */
/* ------------------------------------------------------------------------- */

export type OptionValue = number | string | boolean;

export interface SurfaceArt {
  elements: Element[];
  /** Ground colour printed under the artwork (null = the substrate shows: board, metal, fabric …). */
  background: string | null;
}

export interface Product {
  id: ID;
  name: string;
  /** Template id (see src/products). */
  template: string;
  /** Template options: dimensions in pt, choices, colours, toggles. */
  options: Record<string, OptionValue>;
  /** Artwork keyed by the template's surface id. */
  surfaces: Record<string, SurfaceArt>;
}

export interface Asset {
  id: ID;
  kind: 'image' | 'svg';
  name: string;
  mime: string;
  src: string;
  width: number;
  height: number;
  /** Made by the app (a 3D shot placed on a post), not uploaded: kept out of the client's library. */
  generated?: boolean;
}

export interface UploadedFontMeta {
  id: ID;
  family: string;
  fileName: string;
  weight: number;
  italic: boolean;
}

/** User-placed ruler guides on one surface, in that surface's coordinates. */
export interface Guides { x: number[]; y: number[] }

/* ------------------------------------------------------------------------- */
/* Brand book                                                                 */
/* ------------------------------------------------------------------------- */

export type BookFormat = 'a4' | 'letter' | 'slides';

export type BookSectionId =
  | 'cover' | 'contents' | 'story' | 'strategy' | 'logo' | 'variations' | 'clearspace' | 'misuse'
  | 'colour' | 'typography' | 'graphics' | 'icons' | 'photography' | 'illustration' | 'applications' | 'social' | 'motion' | 'stationery' | 'contact';

/** How the brand draws (the brand book's illustration direction). */
export type IllustrationStyle = 'flat' | 'soft' | 'line' | 'geometric' | 'cut-paper';

export interface BrandValue { title: string; text: string }

/**
 * The brand book's settings and its written copy. Copy left unset (undefined) follows the brand:
 * suggestions derived from the name, tagline and starter copy, so a renamed brand stays in step
 * until someone writes their own.
 */
export interface BrandBookSettings {
  format?: BookFormat;
  /** Section ids in reading order (sections added in later versions are appended). */
  order?: BookSectionId[];
  /** Section ids left out of the book. */
  off?: BookSectionId[];
  mission?: string;
  vision?: string;
  values?: BrandValue[];
  /** Tone-of-voice words ("Warm", "Direct" …). */
  tone?: string[];
  voiceDo?: string[];
  voiceDont?: string[];
  /** Contact lines on the back cover. */
  contact?: string;
  website?: string;
  /** Edition line on the cover, e.g. "Version 1.0 · March 2027". */
  edition?: string;
  /** 3D mockups on the applications pages. */
  mockups?: boolean;
  /** The brand board's range as 3D mockups rather than flat artwork. */
  boardMockups?: boolean;
  /** The mood board: the client's reference images (asset ids), in order. */
  mood?: { images?: ID[] };
  /** The illustration style (unset: read from the tone of voice). */
  illustration?: IllustrationStyle;
}

export interface Project {
  version: 1;
  app: 'branding-studio';
  id: ID;
  name: string;
  unit: Unit;
  brand: BrandKit;
  products: Product[];
  assets: Record<ID, Asset>;
  fonts: UploadedFontMeta[];
  paragraphStyles?: ParagraphStyleDef[];
  characterStyles?: CharacterStyleDef[];
  /** Ruler guides keyed by surface (`<productId>/<surfaceId>`). */
  guides?: Record<SurfaceKey, Guides>;
  guidesHidden?: boolean;
  guidesLocked?: boolean;
  /** Brand book settings and copy (absent until the book is first edited). */
  book?: BrandBookSettings;
  /** The naming brief and shortlist (Identity › Naming; absent until first used). */
  naming?: NamingBrief;
  /** Personas and positioning (Identity › Strategy; absent until first edited: suggestions show). */
  strategy?: BrandStrategy;
  /** Interview, survey and shelf-visit findings (Identity › Research; absent until the first note). */
  research?: BrandResearch;
  /** The brand film (Film view; absent until a clip is added). */
  reel?: Reel;
  /** The social launch plan (Social › Launch plan; absent until first changed: a default plan shows). */
  launch?: LaunchSettings;
  /** Uploaded videos and music (the bytes are kept in the browser and embedded in project files). */
  media?: MediaMeta[];
}

/* ------------------------------------------------------------------------- */
/* Film                                                                       */
/* ------------------------------------------------------------------------- */

export type ReelFrame = 'story' | 'portrait' | 'square' | 'landscape';
export type ReelClipKind = 'logo' | 'title' | 'product' | 'post' | 'image' | 'video';
/** How a clip comes in after the one before. */
export type ReelTransition = 'cut' | 'fade' | 'slide' | 'zoom' | 'wipe';
/** A slow camera move over a photo or video (Ken Burns). */
export type ReelMove = 'none' | 'in' | 'out' | 'left' | 'right';
export type ReelFill = 'primary' | 'secondary' | 'accent' | 'neutral' | 'background';

export interface ReelClip {
  id: ID;
  kind: ReelClipKind;
  /** Seconds on screen; the transition in is inside them. */
  seconds: number;
  transition: ReelTransition;
  /** A line over the clip, in the brand's colour and type. */
  caption?: string;
  /** product, post: which one. */
  productId?: ID;
  /** product: the 3D animation (turntable, hero, pour …). */
  mode?: string;
  /** logo, post: the motion style (rise, pop, wipe, focus). */
  style?: string;
  /** logo: the ground (primary, light, dark). */
  ground?: string;
  /** image: the picture. */
  assetId?: ID;
  /** video: the uploaded file. */
  mediaId?: ID;
  /** video: where the clip starts in the file (s). */
  start?: number;
  /** image, video: the camera move. */
  move?: ReelMove;
  /** image, video: fill the frame (cropping), or show it whole over a soft blur of itself. */
  fit?: 'fill' | 'fit';
  /** title: the lines and the ground. */
  title?: string;
  subtitle?: string;
  fill?: ReelFill;
}

export interface Reel {
  frame: ReelFrame;
  clips: ReelClip[];
  /** The soundtrack (an uploaded audio file), faded out at the end. */
  music?: ID | null;
  /** Soundtrack volume, 0–1. */
  volume?: number;
}

export interface MediaMeta {
  id: ID;
  kind: 'video' | 'audio';
  name: string;
  mime: string;
  /** Seconds. */
  duration: number;
  width: number;
  height: number;
  bytes: number;
}

/** Someone the brand is made for. */
export interface Persona {
  name: string;
  age: string;
  /** What they do and how they live, in a line. */
  role: string;
  /** Something they would say. */
  quote: string;
  needs: string;
  frustrations: string;
  /** Where they would come across the brand. */
  where: string;
}

/** A competitor (or a kind of competitor) on the positioning map. */
export interface Competitor {
  name: string;
  /** Their main colour. */
  colour: string;
  /** On the map, −1 (low end) … 1 (high end) each way. */
  x: number;
  y: number;
  /** What they stand for, in a line. */
  note: string;
}

export interface BrandStrategy {
  /** The category the suggestions are for (absent: the naming brief's, or the one the products point to). */
  category?: string;
  personas?: Persona[];
  competitors?: Competitor[];
  /** The map's axes: the low end and the high end. */
  axisX?: [string, string];
  axisY?: [string, string];
  /** Where the brand stands on the map, −1 … 1 each way. */
  x?: number;
  y?: number;
  /** The positioning statement (empty: written from the rest). */
  statement?: string;
}

/**
 * The social launch: the day it goes live and what was changed in the plan written for it. Slots are
 * keyed `<days from launch>:<channel>` ("-3:stories", "0:instagram"), so they survive a new date.
 */
export interface LaunchSettings {
  /** Launch day, YYYY-MM-DD (absent: a Thursday a week or more away). */
  day?: string;
  /** Weeks in the plan, the teaser week included. */
  weeks?: number;
  /** Channels left out of the plan. */
  off?: string[];
  /** Words rewritten by hand: `<slot>#<part>` → text. */
  words?: Record<string, string>;
  /** Artwork picked by hand: slot → social product id. */
  art?: Record<string, string>;
}

export type ResearchKind = 'interview' | 'survey' | 'shelf' | 'desk';

/** Something heard or seen in the research: a quote, an observation or a number. */
export interface ResearchNote {
  id: string;
  kind: ResearchKind;
  /** Who said it or where it was seen ("Ana, 34, runs a café", "Mercadona, Valencia"). */
  source: string;
  text: string;
  /** Said word for word (set in quotation marks). */
  quote: boolean;
  /** The theme it is sorted under; empty: not sorted yet. */
  theme: string;
}

/** What the research found (Identity › Research). */
export interface BrandResearch {
  notes: ResearchNote[];
  /** What each theme means for the brand, keyed by theme name. */
  insights?: Record<string, string>;
}

/** The brief name ideas are drawn from, and the names the user starred. */
export interface NamingBrief {
  what?: string;
  keywords?: string;
  /** A category id from the start screen's categories. */
  category?: string;
  personalities?: string[];
  shortlist?: string[];
}

/** `<productId>/<surfaceId>` */
export type SurfaceKey = string;
