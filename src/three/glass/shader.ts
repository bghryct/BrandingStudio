/**
 * Shader touches that make raster glass read as heavy, polished glass rather than clear plastic.
 * Screen-space transmission only shows what lies straight behind a surface; real glass bends the
 * view towards its silhouettes (where it sees the darker room beside the set, or mirrors it past
 * the critical angle), is deep in the middle and thin at the rim, and a hollow bottle shows its
 * wall as a dark band where the light inside the wall is totally reflected. These are injected into
 * a MeshPhysicalMaterial (object space, so they follow the model however it is placed); the path
 * tracer ignores them and traces the real geometry.
 */
import { ShaderChunk, Vector2, Vector3, Vector4, type MeshPhysicalMaterial, type MeshStandardMaterial, type WebGLProgramParametersWithUniforms } from 'three';

export interface GlassFx {
  /**
   * Towards the silhouette the view through the body bends away from the set behind: the
   * transmitted light gives way to the studio along the doubly refracted ray, darkened (0 … 1).
   */
  edge?: number;
  /** Falloff exponent of the edge (higher = a narrower rim). */
  exponent?: number;
  /** Darkness of what the edge shows (0 = black … 1 = the studio as is). */
  edgeLight?: number;
  /**
   * The same on back faces drawn into the transmission buffer (a drink's far side seen through
   * it: the lens of a filled bottle, its rim mirroring the room).
   */
  backEdge?: number;
  /** Index of refraction the edges bend with. */
  ior?: number;
  /**
   * Back faces drawn into the transmission buffer mirror the room past the critical angle: the
   * dark internal edges and bright streaks of thick solid glass. 0 … 1.
   */
  internal?: number;
  /**
   * A hollow revolved shell of this wall thickness (object units, about the y axis): above `from`
   * (object y, the liquid level) its inner wall totally reflects in a band at the silhouette.
   */
  hollow?: { wall: number; from: number; strength?: number; neck?: { wall: number; r0: number; r1: number } };
  /** Glass thicker below object height `y` (a heavy base): refraction offset and tint over `thickness`. */
  base?: { y: number; thickness: number };
  /**
   * Thickness follows how squarely the surface faces the viewer (path length through a round
   * body): `thin` is the fraction left at the silhouette. Liquids: deep in the middle, light at the rim.
   */
  thin?: number;
  /** Highlights: extra specular gain on the front faces (crisp softbox streaks on polished glass). */
  sparkle?: number;
  /**
   * Strip lights for the glass: two tall softboxes beside the camera (as glass is lit in a
   * studio), reflected with the glass's Fresnel as crisp vertical highlights; radiance.
   */
  strips?: number;
}

const f3 = (v: number) => v.toFixed(4);

const ENV_ALONG = `
vec3 glsEnvAlong( vec3 dirView, float rough ) {
#if defined( USE_ENVMAP ) && defined( ENVMAP_TYPE_CUBE_UV )
  vec3 w = inverseTransformDirection( normalize( dirView ), viewMatrix );
  return textureCubeUV( envMap, envMapRotation * w, rough ).rgb * envMapIntensity;
#else
  return vec3( 0.3 );
#endif
}`;

/** Install the glass touches (replaces the material's onBeforeCompile; dew chains onto it). */
export function glassFx(m: MeshPhysicalMaterial, fx: GlassFx): void {
  const edge = fx.edge ?? 0, exp = fx.exponent ?? 2.2, internal = fx.internal ?? 0, thin = fx.thin ?? 1, sparkle = fx.sparkle ?? 0;
  const back = fx.backEdge ?? 0, light = fx.edgeLight ?? 0.7, ior = fx.ior ?? m.ior ?? 1.5, strips = fx.strips ?? 0;
  const h = fx.hollow;
  // Sizes and levels are uniforms (a fill-level drag must not compile a program per value); the
  // program only varies with which touches are on and their look.
  const key = ['gls3', edge, exp, internal, thin, sparkle, back, light, ior, strips, h ? 'h' : '-', h?.neck ? 'n' : '-', fx.base ? 'b' : '-'].map((v) => (typeof v === 'number' ? f3(v) : v)).join('|');
  const hollowU = { value: new Vector4(h?.wall ?? 0, h?.from ?? 0, h?.strength ?? 0.85, 0) };
  const neckU = { value: new Vector3(h?.neck?.wall ?? 0, h?.neck?.r0 ?? 0, h?.neck?.r1 ?? 1) };
  const baseU = { value: new Vector2(fx.base?.y ?? 0, fx.base?.thickness ?? 0) };
  m.onBeforeCompile = (shader: WebGLProgramParametersWithUniforms) => {
    shader.uniforms.glsHollow = hollowU;
    shader.uniforms.glsNeck = neckU;
    shader.uniforms.glsBase = baseU;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vGlsObj;')
      .replace('#include <project_vertex>', '#include <project_vertex>\n  vGlsObj = transformed;');
    const defs = [
      'uniform vec4 glsHollow;\nuniform vec3 glsNeck;\nuniform vec2 glsBase;',
      h ? '#define GLS_HOLLOW\n#define GLS_WALL glsHollow.x\n#define GLS_FROM glsHollow.y\n#define GLS_HOLLOW_K glsHollow.z' : '',
      h?.neck ? '#define GLS_NECK_WALL glsNeck.x\n#define GLS_NECK_R0 glsNeck.y\n#define GLS_NECK_R1 glsNeck.z' : '',
      fx.base ? '#define GLS_BASE\n#define GLS_BASE_Y glsBase.x\n#define GLS_BASE_T glsBase.y' : '',
    ].join('\n');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vGlsObj;\n${defs}`)
      .replace('#include <clipping_planes_pars_fragment>', `#include <clipping_planes_pars_fragment>\n${ENV_ALONG}`)
      .replace('#include <transmission_fragment>', ShaderChunk.transmission_fragment.replace(
        'material.thickness = thickness;',
        `material.thickness = thickness * mix( ${f3(thin)}, 1.0, abs( dot( normalize( normal ), normalize( vViewPosition ) ) ) );
#ifdef GLS_BASE
  material.thickness = mix( GLS_BASE_T, material.thickness, smoothstep( GLS_BASE_Y - 3.0, GLS_BASE_Y + 3.0, vGlsObj.y ) );
#endif`,
      ))
      .replace('#include <opaque_fragment>', `{
  vec3 glsV = normalize( vViewPosition );
  vec3 glsN = normalize( normal );
  float glsF = abs( dot( glsN, glsV ) );
#ifdef USE_TRANSMISSION
  vec3 glsDeep = attenuationColor * attenuationColor;
#else
  vec3 glsDeep = vec3( 1.0 );
#endif
  vec3 glsT = totalDiffuse;
#ifdef FLIP_SIDED
  ${back > 0 ? `{
    // Leaving the body through its far side: refracted out, or mirrored back past the critical angle.
    vec3 glsD = refract( - glsV, glsN, ${f3(ior)} );
    if ( dot( glsD, glsD ) < 1e-4 ) glsD = reflect( - glsV, glsN );
    float glsE = clamp( pow( 1.0 - glsF, ${f3(exp)} ) * ${f3(back)}, 0.0, 1.0 );
    glsT = mix( glsT, glsEnvAlong( glsD, 0.08 ) * glsDeep * ${f3(light)}, glsE );
  }` : ''}
  ${internal > 0 ? `{
    // Inside faces past the critical angle mirror the room instead of letting the set through.
    float glsI = smoothstep( 0.74, 0.5, glsF ) * ${f3(internal)};
    glsT = mix( glsT, glsEnvAlong( reflect( - glsV, glsN ), 0.05 ) * mix( vec3( 1.0 ), glsDeep, 0.6 ), glsI );
  }` : ''}
#else
  ${edge > 0 ? `{
    // Through the body and out of its far side, bent twice: towards the rim it looks at the room.
    vec3 glsD = refract( - glsV, glsN, ${f3(1 / ior)} );
    glsD = normalize( 2.0 * glsD + glsV );
    float glsE = clamp( pow( 1.0 - glsF, ${f3(exp)} ) * ${f3(edge)}, 0.0, 1.0 );
    glsT = mix( glsT, glsEnvAlong( glsD, 0.06 ) * glsDeep * ${f3(light)}, glsE );
  }` : ''}
  #ifdef GLS_HOLLOW
  {
    // Seen through a hollow wall of thickness w on a radius r, light inside the wall meets the
    // inner surface past the critical angle wherever the sight line passes within w of the
    // outside: a dark (mirroring) band at the silhouette, as wide as the wall, with a bright
    // refracted line along its inner edge.
    float glsR = length( vGlsObj.xz );
    #ifdef GLS_NECK_WALL
    float glsW = mix( GLS_NECK_WALL, GLS_WALL, smoothstep( GLS_NECK_R0, GLS_NECK_R1, glsR ) );
    #else
    float glsW = GLS_WALL;
    #endif
    float glsK = clamp( 1.0 - glsW / max( glsR, 1e-3 ), 0.0, 1.0 );
    float glsRim = sqrt( max( 0.0, 1.0 - glsK * glsK ) );
    float glsH = smoothstep( GLS_FROM, GLS_FROM + 4.0, vGlsObj.y );
    float glsTir = ( 1.0 - smoothstep( glsRim * 0.7, glsRim * 1.02, glsF ) ) * glsH;
    float glsLine = exp( - pow( ( glsF - glsRim * 1.12 ) / ( 0.04 + 0.08 * glsRim ), 2.0 ) ) * glsH;
    vec3 glsM = glsEnvAlong( reflect( - glsV, glsN ), 0.06 ) * glsDeep * 0.5;
    glsT = mix( glsT, glsM, glsTir * GLS_HOLLOW_K );
    glsT += glsT * glsLine * 0.18;
  }
  #endif
  ${sparkle > 0 ? `outgoingLight += max( totalSpecular - vec3( 0.04 ), vec3( 0.0 ) ) * ${f3(sparkle)};` : ''}
  ${strips > 0 ? `{
    // Strip softboxes left and right of the camera, reflected: vertical streaks that follow the form.
    vec3 glsR = reflect( - glsV, glsN );
    float glsAz = atan( glsR.x, glsR.z );
    float glsS = smoothstep( 0.2, 0.12, abs( glsAz + 1.22 ) ) + 0.55 * smoothstep( 0.13, 0.07, abs( glsAz - 1.4 ) );
    glsS *= smoothstep( 0.82, 0.55, abs( glsR.y ) );
    float glsFr = 0.04 + 0.96 * pow( 1.0 - glsF, 5.0 );
    outgoingLight += vec3( glsS * glsFr * ${f3(strips)} );
  }` : ''}
#endif
  outgoingLight += glsT - totalDiffuse;
}
#include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => key;
  m.needsUpdate = true;
}

/**
 * Triplanar mapping of the material's colour map in object space (`scale` repeats per object
 * unit): wood, stone and cork on turned and carved parts without hand-made UVs.
 */
export function triplanar(m: MeshStandardMaterial, scale: number, sharp = 4): void {
  const key = `tri|${f3(scale)}|${sharp}`;
  m.onBeforeCompile = (shader: WebGLProgramParametersWithUniforms) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vTriP;\nvarying vec3 vTriN;')
      .replace('#include <project_vertex>', '#include <project_vertex>\n  vTriP = transformed;\n  vTriN = objectNormal;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vTriP;\nvarying vec3 vTriN;')
      .replace('#include <map_fragment>', `#ifdef USE_MAP
  {
    vec3 triW = pow( abs( normalize( vTriN ) ), vec3( ${sharp.toFixed(1)} ) );
    triW /= ( triW.x + triW.y + triW.z );
    vec3 triP = vTriP * ${f3(scale)};
    vec4 triC = texture2D( map, triP.zy + vec2( 0.31, 0.17 ) ) * triW.x + texture2D( map, triP.xz + vec2( 0.53, 0.71 ) ) * triW.y + texture2D( map, triP.xy ) * triW.z;
    diffuseColor *= triC;
  }
#endif`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = roughness;
#ifdef USE_ROUGHNESSMAP
  {
    vec3 triW = pow( abs( normalize( vTriN ) ), vec3( ${sharp.toFixed(1)} ) );
    triW /= ( triW.x + triW.y + triW.z );
    vec3 triP = vTriP * ${f3(scale)};
    roughnessFactor *= texture2D( roughnessMap, triP.zy + vec2( 0.31, 0.17 ) ).g * triW.x + texture2D( roughnessMap, triP.xz + vec2( 0.53, 0.71 ) ).g * triW.y + texture2D( roughnessMap, triP.xy ).g * triW.z;
  }
#endif`);
  };
  m.customProgramCacheKey = () => key;
  m.needsUpdate = true;
}
