import type { LoadedAssets } from "./assets.ts";

/** Everything the renderer needs for one frame. Produced by the animator. */
export interface Frame {
  time: number;
  /** one weight per manifest layer (0..1). Mouth weights already sum to <= 1. */
  weights: Float32Array;
  yaw: number; // -1..1  (turn towards viewer's right when positive)
  pitch: number; // -1..1 (positive = looking up)
  roll: number; // radians
  shiftX: number; // bust px
  shiftY: number;
  breath: number; // scale multiplier ~1.002
  /** the head alone, against the still shoulders: tilt (radians) and shift (bust px) */
  headRoll: number;
  headX: number;
  headY: number;
  /** small movements of the upper face, 0..1 each: brows up, inner brows pinched, cheeks raised, lower lids squinting */
  browUp: number;
  browPinch: number;
  cheekUp: number;
  squint: number;
  /** cheeks pulled in by a pucker, and dropping with the jaw as the mouth opens, 0..1 */
  cheekIn: number;
  jawOpen: number;
  flicker: number; // ~1 +- 0.03
  lampX: number; // -1..1 lamp swing (changes light direction a touch)
  /** blink progress 0..1: the closed-eye image is wiped down over the eye (a lid), not faded in */
  blink: number;
  /** 0..1 extra darkening of dark outlines in the eye region while the eyes move */
  eyeDark: number;
  dust: Float32Array; // x,y,size,alpha * N in canvas fraction 0..1
  dustCount: number;
}

export interface RenderOptions {
  vignette: number;
  backdropDim: number;
  parallax: boolean;
}

/** Layer slots in the shader and texture arrays; the stage can ask for fewer (fallback). */
export const MAX_LAYERS = 24;

const VS_QUAD = `#version 300 es
in vec2 a_pos;
out vec2 v_uv;
void main() { v_uv = a_pos; gl_Position = vec4(a_pos * 2.0 - 1.0, 0.0, 1.0); }`;

const FS_BACKDROP = `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 o;
uniform sampler2D u_back;
uniform vec2 u_res;          // canvas px
uniform vec2 u_backSize;
uniform vec2 u_shift;        // backdrop parallax (uv)
uniform float u_dim;
uniform float u_flicker;
uniform vec2 u_pivot;        // bust pivot, canvas px (y down)
uniform float u_bustScale;   // canvas px per bust px
uniform float u_plinth;      // 1: a bust standing on a plinth (contact shadows); 0: a portrait that runs off the frame
uniform float u_lamp;        // strength of the warm pool of light behind the head
void main() {
  vec2 px = vec2(v_uv.x, 1.0 - v_uv.y) * u_res;
  // cover-fit
  float ra = u_res.x / u_res.y, rb = u_backSize.x / u_backSize.y;
  vec2 uv = vec2(v_uv.x, 1.0 - v_uv.y) - 0.5;
  if (ra > rb) uv.y *= rb / ra; else uv.x *= ra / rb;
  uv = (uv * 0.96 + 0.5) + u_shift;
  vec3 c = texture(u_back, uv).rgb;
  c = pow(c, vec3(1.18));
  c *= vec3(0.80, 0.66, 0.50) * u_dim;
  // warm pool of lamplight behind the head, upper left
  vec2 lampP = vec2(u_pivot.x - 0.10 * u_res.x, u_pivot.y - 0.62 * u_res.y);
  float d = length((px - lampP) / vec2(0.55 * u_res.x, 0.70 * u_res.y));
  c += vec3(0.34, 0.20, 0.09) * exp(-d * d * 1.7) * 0.55 * u_flicker * u_lamp;
  // contact shadow under / right of the bust
  vec2 sp = (px - (u_pivot + vec2(0.06 * u_res.x, 0.012 * u_res.y))) / vec2(0.30 * u_res.x, 0.045 * u_res.y);
  c *= 1.0 - 0.55 * u_plinth * exp(-dot(sp, sp) * 1.6);
  vec2 cs = (px - (u_pivot + vec2(0.20 * u_res.x, -0.26 * u_res.y))) / vec2(0.11 * u_res.x, 0.30 * u_res.y);
  c *= 1.0 - 0.28 * u_plinth * exp(-dot(cs, cs) * 1.2);
  o = vec4(c, 1.0);
}`;

const VS_BUST = `#version 300 es
in vec2 a_pos;               // 0..1 over the bust texture
out vec2 v_uv;
uniform mat3 u_m;            // bust px -> clip
void main() {
  v_uv = vec2(a_pos.x, 1.0 - a_pos.y);
  vec3 p = u_m * vec3(a_pos.x * 1024.0, (1.0 - a_pos.y) * 1024.0, 1.0);
  gl_Position = vec4(p.xy, 0.0, 1.0);
}`;

/** The face shader exactly as it was before the second image set (used by the original-bust fallback). */
const FS_BUST_ORIGINAL = `#version 300 es
precision highp float;
precision highp sampler2DArray;
in vec2 v_uv;
out vec4 o;
uniform sampler2D u_bust;
uniform sampler2D u_depth;
uniform sampler2DArray u_layers;
uniform sampler2DArray u_flows;
uniform vec4 u_crop;          // x,y,w,h in bust px
uniform float u_flowLimit;
uniform float u_w[16];
uniform int u_nMouth;         // layers [0, nMouth) are flowed mouth layers
uniform int u_nLayers;
uniform float u_yaw, u_pitch, u_flicker, u_lampX;
uniform float u_rimBoost;

vec2 decode(vec2 v) { return (v - 0.5) * 2.0 * u_flowLimit; }

void main() {
  vec2 uv = v_uv;
  // ---- 2.5D head turn: shift by depth ----
  float d = texture(u_depth, uv).r;
  vec2 par = vec2(u_yaw * 0.022, -u_pitch * 0.016) * (d - 0.42);
  vec2 uvp = uv - par;
  vec2 pxp = uvp * 1024.0;
  vec2 cuv = (pxp - u_crop.xy) / u_crop.zw;
  bool inCrop = cuv.x > 0.0 && cuv.x < 1.0 && cuv.y > 0.0 && cuv.y < 1.0;

  // ---- mouth: morph-blend. base is warped toward each active viseme, layers toward base ----
  vec2 disp = vec2(0.0);
  float tot = 0.0;
  vec3 acc = vec3(0.0);
  if (inCrop) {
    for (int i = 0; i < 16; i++) {
      if (i >= u_nMouth) break;
      float w = u_w[i];
      if (w < 0.003) continue;
      float m = texture(u_layers, vec3(cuv, float(i))).a;
      if (m < 0.002) continue;
      vec4 fl = texture(u_flows, vec3(cuv, float(i)));
      vec2 F = decode(fl.rg);   // base -> layer
      vec2 G = decode(fl.ba);   // layer -> base
      disp += w * m * G;
      vec2 lc = cuv + (1.0 - w) * F * m / u_crop.zw;
      acc += w * m * texture(u_layers, vec3(lc, float(i))).rgb;
      tot += w * m;
    }
  }
  vec4 b = texture(u_bust, uvp + disp / 1024.0);
  vec3 col = b.rgb;
  if (tot > 1.0) { acc /= tot; tot = 1.0; }
  col = col * (1.0 - tot) + acc;

  // ---- upper face layers: brows, frown, eyes (eyes last) ----
  if (inCrop) {
    for (int i = 0; i < 16; i++) {
      if (i < u_nMouth) continue;
      if (i >= u_nLayers) break;
      float w = u_w[i];
      if (w < 0.003) continue;
      vec4 L = texture(u_layers, vec3(cuv, float(i)));
      col = mix(col, L.rgb, clamp(w * L.a, 0.0, 1.0));
    }
  }

  // ---- oil-lamp lighting using normals from the synthetic depth ----
  vec2 e = vec2(1.5 / 1024.0);
  float dx = texture(u_depth, uvp + vec2(e.x, 0.0)).r - texture(u_depth, uvp - vec2(e.x, 0.0)).r;
  float dy = texture(u_depth, uvp + vec2(0.0, e.y)).r - texture(u_depth, uvp - vec2(0.0, e.y)).r;
  vec3 n = normalize(vec3(-dx * 9.0, dy * 9.0, 1.0));
  vec3 L = normalize(vec3(-0.55 + 0.25 * u_lampX + u_yaw * 0.25, 0.55 + u_pitch * 0.10, 0.62));
  vec3 L0 = normalize(vec3(-0.55, 0.55, 0.62));
  float shade = mix(1.0, clamp(dot(n, L) / max(dot(vec3(0.0, 0.0, 1.0), L0), 0.2), 0.7, 1.35), 0.45);
  col *= shade;
  col *= vec3(1.07, 0.98, 0.86) * u_flicker * 0.98;
  // cool rim on the shadow side of the silhouette
  float rim = smoothstep(0.30, 0.0, d) * b.a;
  col += vec3(0.10, 0.14, 0.20) * rim * u_rimBoost;
  col = clamp(col, 0.0, 1.0);
  o = vec4(col * b.a, b.a);   // premultiplied
}`;

const fsBust = (MAX_LAYERS: number) => `#version 300 es
precision highp float;
precision highp sampler2DArray;
in vec2 v_uv;
out vec4 o;
uniform sampler2D u_bust;
uniform sampler2D u_depth;
uniform sampler2DArray u_layers;
uniform sampler2DArray u_flows;
uniform vec4 u_crop;          // x,y,w,h in bust px
uniform float u_flowLimit;
uniform float u_w[${MAX_LAYERS}];
uniform int u_nMouth;         // layers [0, nMouth) are flowed (morphed) layers: mouth shapes and eye directions
uniform int u_nLayers;
uniform float u_yaw, u_pitch, u_flicker, u_lampX;
uniform float u_rimBoost;
uniform int u_blinkIdx;       // layer index of the closed-eye image, or -1
uniform float u_blink;        // blink progress 0..1
uniform int u_gazeMask;       // bit i set when layer i is an eye-direction layer
uniform float u_eyeDark;
uniform vec2 u_blinkBand;     // lid travel, crop px: open lid top -> closed lid line
uniform float u_shadeAmt;     // how much the synthetic-depth lighting changes the picture
uniform vec3 u_tint;
uniform vec3 u_head;          // head tilt (radians), shift x, y (bust px): the head moves, the shoulders stay
uniform vec2 u_neck;          // where the head pivots (bust px), about the chin
uniform vec2 u_micro2;        // cheeks pulled in (pucker), cheeks following the jaw as it opens
uniform vec4 u_micro;         // brows up, brows pinched, cheeks raised, squint (0..1)
uniform float u_edgeY;        // rows below this run off the photograph's sides: feather those sides

vec2 decode(vec2 v) { return (v - 0.5) * 2.0 * u_flowLimit; }
float blob(vec2 p, vec2 c, float sx, float sy) { vec2 d = (p - c) / vec2(sx, sy); return exp(-dot(d, d)); }

void main() {
  vec2 uv = v_uv;
  // ---- the head moves on the neck: tilt and shift above the chin, fading out down the neck ----
  {
    vec2 p = uv * 1024.0;
    float h = smoothstep(u_neck.y + 75.0, u_neck.y - 45.0, p.y);
    float a = -u_head.x * h;
    vec2 q = p - u_neck - u_head.yz * h;
    q = vec2(cos(a) * q.x - sin(a) * q.y, sin(a) * q.x + cos(a) * q.y);
    uv = (q + u_neck) / 1024.0;
  }
  // ---- small movements of the upper face (positions measured on the base photograph's landmarks) ----
  {
    vec2 p = uv * 1024.0;
    float keep = 1.0 - smoothstep(345.0, 368.0, p.y);                       // the eyes themselves stay put
    vec2 D = vec2(0.0);
    D.y -= u_micro.x * keep * (5.0 * (blob(p, vec2(400.0, 335.0), 50.0, 20.0) + blob(p, vec2(633.0, 333.0), 50.0, 20.0))
                             + 2.0 * blob(p, vec2(516.0, 285.0), 130.0, 50.0));
    float iL = blob(p, vec2(462.0, 337.0), 28.0, 18.0), iR = blob(p, vec2(571.0, 336.0), 28.0, 18.0);
    D.y -= u_micro.y * 3.0 * (iL + iR);
    D.x += u_micro.y * 2.2 * (iL - iR);
    float cL = blob(p, vec2(415.0, 485.0), 58.0, 62.0), cR = blob(p, vec2(620.0, 483.0), 58.0, 62.0);
    D.y -= u_micro.z * 6.0 * (cL + cR);
    D.x += u_micro.z * 2.0 * (cR - cL);                                    // up and a little outward
    D.x += u_micro2.x * 4.0 * (cL - cR);                                   // a pucker draws them in
    D.y += u_micro2.y * 3.2 * (blob(p, vec2(418.0, 540.0), 52.0, 48.0) + blob(p, vec2(612.0, 538.0), 52.0, 48.0));   // they follow the jaw
    // lower lids rise (a squint) and the apples of the cheeks lift and bunch up under the eyes, a little outward
    float aL = blob(p, vec2(425.0, 430.0), 46.0, 30.0), aR = blob(p, vec2(610.0, 428.0), 46.0, 30.0);
    D.y -= u_micro.w * 3.2 * (blob(p, vec2(430.0, 392.0), 40.0, 12.0) + blob(p, vec2(600.0, 390.0), 40.0, 12.0));
    D.y -= u_micro.w * 5.0 * (aL + aR);
    D.x += u_micro.w * 1.6 * (aR - aL);
    uv -= D / 1024.0;
  }
  // ---- 2.5D head turn: shift by depth ----
  float d = texture(u_depth, uv).r;
  vec2 par = vec2(u_yaw * 0.022, -u_pitch * 0.016) * (d - 0.42);
  vec2 uvp = uv - par;
  vec2 pxp = uvp * 1024.0;
  vec2 cuv = (pxp - u_crop.xy) / u_crop.zw;
  bool inCrop = cuv.x > 0.0 && cuv.x < 1.0 && cuv.y > 0.0 && cuv.y < 1.0;

  // ---- mouth: morph-blend. base is warped toward each active viseme, layers toward base ----
  // Mip gradients are taken once, outside the loops: some graphics drivers refuse to compile
  // implicit-gradient texture reads inside loops with early exits.
  vec2 gx = dFdx(cuv), gy = dFdy(cuv);
  vec2 disp = vec2(0.0);
  float tot = 0.0, gm = 0.0;
  vec3 acc = vec3(0.0);
  if (inCrop) {
    for (int i = 0; i < ${MAX_LAYERS}; i++) {
      if (i >= u_nMouth) break;
      float w = u_w[i];
      if (w < 0.003) continue;
      float m = textureGrad(u_layers, vec3(cuv, float(i)), gx, gy).a;
      if (m < 0.002) continue;
      vec4 fl = textureLod(u_flows, vec3(cuv, float(i)), 0.0);
      vec2 F = decode(fl.rg);   // base -> layer
      vec2 G = decode(fl.ba);   // layer -> base
      disp += w * m * G;
      vec2 lc = cuv + (1.0 - w) * F * m / u_crop.zw;
      vec3 lcol = textureGrad(u_layers, vec3(lc, float(i)), gx, gy).rgb;
      if (((u_gazeMask >> i) & 1) == 1) {
        // The eye photographs are small and shown large, and morphing between two of them softens the iris:
        // sharpen them (unsharp mask on the layer itself), more while the eyes are moving.
        vec2 tx = 0.8 / u_crop.zw;
        vec3 bl = 0.25 * (textureGrad(u_layers, vec3(lc + vec2(tx.x, 0.0), float(i)), gx, gy).rgb
                        + textureGrad(u_layers, vec3(lc - vec2(tx.x, 0.0), float(i)), gx, gy).rgb
                        + textureGrad(u_layers, vec3(lc + vec2(0.0, tx.y), float(i)), gx, gy).rgb
                        + textureGrad(u_layers, vec3(lc - vec2(0.0, tx.y), float(i)), gx, gy).rgb);
        lcol = clamp(lcol + (0.9 + 1.3 * u_eyeDark) * (lcol - bl), 0.0, 1.0);
        gm += w * m;
      }
      acc += w * m * lcol;
      tot += w * m;
    }
  }
  vec4 b = texture(u_bust, uvp + disp / 1024.0);
  if (gm > 0.003) {
    // the base photograph under a moving eye is sharpened the same way
    vec2 bp = uvp + disp / 1024.0, t1 = vec2(0.8 / 1024.0);
    vec3 bl = 0.25 * (texture(u_bust, bp + vec2(t1.x, 0.0)).rgb + texture(u_bust, bp - vec2(t1.x, 0.0)).rgb
                    + texture(u_bust, bp + vec2(0.0, t1.y)).rgb + texture(u_bust, bp - vec2(0.0, t1.y)).rgb);
    b.rgb = clamp(b.rgb + (0.6 + 0.9 * u_eyeDark) * clamp(gm, 0.0, 1.0) * (b.rgb - bl), 0.0, 1.0);
  }
  {
    // where the photograph's sides cut through the habit, fade them so a smaller figure has no hard edge
    vec2 p = uvp * 1024.0;
    float side = smoothstep(0.0, 90.0, p.x) * smoothstep(1024.0, 934.0, p.x);
    b.a *= mix(1.0, side, smoothstep(u_edgeY - 90.0, u_edgeY + 10.0, p.y));
  }
  vec3 col = b.rgb;
  if (tot > 1.0) { acc /= tot; tot = 1.0; }
  col = col * (1.0 - tot) + acc;
  // eyes in motion: darken the dark outlines a little so the lids and lashes stay crisp through the transition
  if (gm > 0.003) {
    float lum = dot(col, vec3(0.299, 0.587, 0.114));
    float line = 1.0 - smoothstep(0.10, 0.50, lum);
    col *= 1.0 - u_eyeDark * clamp(gm, 0.0, 1.0) * line * 0.5;
  }

  // ---- upper face layers: brows, frown, eyes (eyes last) ----
  if (inCrop) {
    for (int i = 0; i < ${MAX_LAYERS}; i++) {
      if (i < u_nMouth) continue;
      if (i >= u_nLayers) break;
      float w = u_w[i];
      if (w < 0.003) continue;
      vec4 L = textureGrad(u_layers, vec3(cuv, float(i)), gx, gy);
      float cover = w;
      if (i == u_blinkIdx) {
        // the eyelid comes down from the brow and goes back up: wipe the closed-eye image top to bottom
        float ey = cuv.y * u_crop.w;
        float edge = mix(u_blinkBand.x, u_blinkBand.y, u_blink);
        cover = w * (1.0 - smoothstep(edge - 5.0, edge + 5.0, ey));
      }
      col = mix(col, L.rgb, clamp(cover * L.a, 0.0, 1.0));
    }
  }

  // ---- oil-lamp lighting using normals from the synthetic depth ----
  vec2 e = vec2(1.5 / 1024.0);
  float dx = texture(u_depth, uvp + vec2(e.x, 0.0)).r - texture(u_depth, uvp - vec2(e.x, 0.0)).r;
  float dy = texture(u_depth, uvp + vec2(0.0, e.y)).r - texture(u_depth, uvp - vec2(0.0, e.y)).r;
  vec3 n = normalize(vec3(-dx * 9.0, dy * 9.0, 1.0));
  vec3 L = normalize(vec3(-0.55 + 0.25 * u_lampX + u_yaw * 0.25, 0.55 + u_pitch * 0.10, 0.62));
  vec3 L0 = normalize(vec3(-0.55, 0.55, 0.62));
  float shade = mix(1.0, clamp(dot(n, L) / max(dot(vec3(0.0, 0.0, 1.0), L0), 0.2), 0.7, 1.35), u_shadeAmt);
  col *= shade;
  col *= u_tint * u_flicker * 0.98;
  // cool rim on the shadow side of the silhouette
  float rim = smoothstep(0.30, 0.0, d) * b.a;
  col += vec3(0.10, 0.14, 0.20) * rim * u_rimBoost;
  col = clamp(col, 0.0, 1.0);
  o = vec4(col * b.a, b.a);   // premultiplied
}`;

const VS_VIG = VS_QUAD;
const FS_VIG = `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 o;
uniform float u_vig;
uniform float u_flicker;
void main() {
  vec2 p = v_uv * 2.0 - 1.0;
  float r = dot(p * vec2(0.9, 1.0), p * vec2(0.9, 1.0));
  float a = smoothstep(0.35, 1.9, r) * u_vig;
  o = vec4(vec3(0.015, 0.01, 0.008) * a, a);   // premultiplied dark
}`;

const VS_DUST = `#version 300 es
in vec4 a_d;   // x,y (0..1, y down), size px, alpha
out float v_a;
void main() {
  v_a = a_d.w;
  gl_Position = vec4(a_d.x * 2.0 - 1.0, 1.0 - a_d.y * 2.0, 0.0, 1.0);
  gl_PointSize = a_d.z;
}`;
const FS_DUST = `#version 300 es
precision mediump float;
in float v_a;
out vec4 o;
void main() {
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  float r = dot(p, p);
  float a = smoothstep(1.0, 0.0, r) * v_a;
  o = vec4(vec3(1.0, 0.82, 0.55) * a, a * 0.0 + a * 0.6);
}`;

function compile(gl: WebGL2RenderingContext, type: number, src: string): WebGLShader {
  const s = gl.createShader(type)!;
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error("shader: " + gl.getShaderInfoLog(s));
  return s;
}
function program(gl: WebGL2RenderingContext, vs: string, fs: string): WebGLProgram {
  const p = gl.createProgram()!;
  gl.attachShader(p, compile(gl, gl.VERTEX_SHADER, vs));
  gl.attachShader(p, compile(gl, gl.FRAGMENT_SHADER, fs));
  gl.bindAttribLocation(p, 0, "a_pos");
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error("link: " + gl.getProgramInfoLog(p));
  return p;
}

export class StageRenderer {
  private gl: WebGL2RenderingContext;
  private progBack: WebGLProgram;
  private progBust: WebGLProgram;
  private progVig: WebGLProgram;
  private progDust: WebGLProgram;
  private quad: WebGLBuffer;
  private dustBuf: WebGLBuffer;
  private texBack!: WebGLTexture;
  private texBust!: WebGLTexture;
  private texDepth!: WebGLTexture;
  private texLayers!: WebGLTexture;
  private texFlows!: WebGLTexture;
  private nMouth = 0;
  private blinkIdx = -1;
  private gazeMask = 0;
  private nLayers = 0;
  private locCache = new Map<string, WebGLUniformLocation | null>();
  scale = 1; // render scale (watchdog lowers it)
  opts: RenderOptions = { vignette: 0.55, backdropDim: 0.62, parallax: true };
  lost = false;

  private maxLayers: number;

  /** `original`: draw the original 14-layer bust with the original shader (fallback). */
  constructor(private canvas: HTMLCanvasElement, private assets: LoadedAssets, original = false) {
    const maxLayers = original ? 16 : MAX_LAYERS;
    this.maxLayers = maxLayers;
    if (assets.manifest.layers.length > maxLayers) throw new Error(`too many layers: ${assets.manifest.layers.length} > ${maxLayers}`);
    const gl = canvas.getContext("webgl2", { alpha: false, antialias: false, premultipliedAlpha: false, powerPreference: "high-performance" });
    if (!gl) throw new Error("WebGL2 not available");
    this.gl = gl;
    canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); this.lost = true; });
    canvas.addEventListener("webglcontextrestored", () => { this.lost = false; this.init(); });
    this.progBack = program(gl, VS_QUAD, FS_BACKDROP);
    this.progBust = program(gl, VS_BUST, original ? FS_BUST_ORIGINAL : fsBust(maxLayers));
    this.progVig = program(gl, VS_VIG, FS_VIG);
    this.progDust = (() => {
      const p = gl.createProgram()!;
      gl.attachShader(p, compile(gl, gl.VERTEX_SHADER, VS_DUST));
      gl.attachShader(p, compile(gl, gl.FRAGMENT_SHADER, FS_DUST));
      gl.bindAttribLocation(p, 0, "a_d");
      gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error("link dust: " + gl.getProgramInfoLog(p));
      return p;
    })();
    this.quad = gl.createBuffer()!;
    this.dustBuf = gl.createBuffer()!;
    this.init();
  }

  private uni(p: WebGLProgram, name: string) {
    const k = (p as unknown as { __id?: number }).__id ?? ((p as unknown as { __id: number }).__id = Math.random());
    const key = `${k}:${name}`;
    if (!this.locCache.has(key)) this.locCache.set(key, this.gl.getUniformLocation(p, name));
    return this.locCache.get(key)!;
  }

  private tex2d(bmp: ImageBitmap, mip: boolean): WebGLTexture {
    const gl = this.gl;
    const t = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, bmp);
    if (mip) gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  }

  private texArray(bitmaps: Array<ImageBitmap | null>, w: number, h: number, mip: boolean): WebGLTexture {
    const gl = this.gl;
    const t = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, t);
    const levels = mip ? Math.floor(Math.log2(Math.max(w, h))) + 1 : 1;
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY, levels, gl.RGBA8, w, h, this.maxLayers);
    bitmaps.forEach((b, i) => {
      if (b) gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, i, w, h, 1, gl.RGBA, gl.UNSIGNED_BYTE, b);
    });
    if (mip) gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  }

  private init() {
    const gl = this.gl;
    this.locCache.clear();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quad);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
    const a = this.assets;
    this.texBack = this.tex2d(a.backdrop, true);
    this.texBust = this.tex2d(a.bust, true);
    this.texDepth = this.tex2d(a.depth, true);
    const { w, h } = a.manifest.crop;
    this.texLayers = this.texArray(a.layers, w, h, true);
    this.texFlows = this.texArray(a.flows, w, h, false);
    this.nLayers = a.manifest.layers.length;
    this.nMouth = a.manifest.layers.filter((l) => !!l.flow).length;   // the preprocessor puts flowed layers first
    this.blinkIdx = a.manifest.layers.findIndex((l) => l.name === "eyes_closed");
    this.gazeMask = a.manifest.layers.reduce((m, l, i) => (l.name.startsWith("gaze_") && i < 31 ? m | (1 << i) : m), 0);
    const err = gl.getError();
    if (err !== gl.NO_ERROR) console.warn("[stage] WebGL reported error " + err + " while loading textures (continuing)");
  }

  /** CSS size -> backing size. */
  resize(cssW: number, cssH: number, dpr: number) {
    const s = Math.min(dpr, 2) * this.scale;
    const w = Math.max(2, Math.round(cssW * s));
    const h = Math.max(2, Math.round(cssH * s));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
  }

  draw(f: Frame) {
    const gl = this.gl;
    if (this.lost) return;
    const W = this.canvas.width, H = this.canvas.height;
    gl.viewport(0, 0, W, H);
    gl.disable(gl.DEPTH_TEST);
    gl.enableVertexAttribArray(0);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quad);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

    // bust placement
    const man = this.assets.manifest;
    const bb = man.bust.bbox;
    const look = lookOf(man);
    const px = man.bust.pivot[0], py = man.bust.pivot[1];
    let s: number, pivotX: number, pivotY: number;
    const size = man.bust.size;
    if (bb[3] >= size[1] - 4) {
      // A portrait that runs off the bottom of its picture: stand it on the bottom edge of the canvas
      // and make it at least as wide as the canvas, so no cut edge of the photograph ever shows.
      // When that would push the top of the head out of view (a wide, short phone strip), the head
      // keeps a small margin and the chest runs off the bottom instead.
      const over = 1.04;   // a little overscan: the head sway must not uncover an edge
      const edgeY = man.bust.edgeY ?? size[1];
      // ZOOM < 1 pulls back from the face a little: more of the room shows round him (the photograph's cut
      // sides are feathered in the shader, so a figure narrower than the screen has no hard edge)
      const ZOOM = 0.86;
      const sFull = (ZOOM * 0.93 * H) / (size[1] - bb[1]);
      let top: number;
      if (size[0] * sFull >= over * W * ZOOM) {
        // tall screen: the whole figure, standing on the bottom edge; on a tall, narrow phone not so large
        // that the face fills the width (the room shows above him instead)
        // Tall, narrow screen (a phone held upright): big enough that the room above his head is at most a
        // third of the screen.
        const sMin = W < 0.8 * H ? (0.667 * H) / (size[1] - bb[1]) : 0;
        s = Math.max(Math.min(sFull, (1.08 * W) / size[0]), (over * W * ZOOM) / size[0], sMin);
        top = H - size[1] * s + 0.012 * H;
      } else {
        // wide, short screen (a phone's face strip): head and shoulders down to just above the rows where the
        // photograph's side edges begin, so only the natural outline shows, never a cut edge.
        // On a phone's face strip he fills the width (so at most a few percent of the room shows at the sides)
        // with the chin still in view; on other wide screens he is a little further back.
        const strip = W < 1.9 * H ? Math.min((0.93 * W) / size[0], (0.88 * H) / (640 - bb[1])) : 0;
        s = Math.max(sFull, (0.8 * 0.94 * H) / (edgeY - bb[1]), strip);
        top = (strip ? 0.05 : 0.1) * H - bb[1] * s;
      }
      const headTop = top + bb[1] * s;
      if (headTop < 0.035 * H) top += 0.035 * H - headTop;
      pivotX = W / 2 + (px - size[0] / 2) * s;
      pivotY = top + py * s;
    } else {
      const fill = 0.79;
      s = (fill * H) / (bb[3] - bb[1]);
      const cxb = (bb[0] + bb[2]) / 2, cyb = (bb[1] + bb[3]) / 2;
      pivotX = W / 2 + (px - cxb) * s;
      pivotY = H * 0.465 + (py - cyb) * s;
    }

    // ---- backdrop ----
    gl.disable(gl.BLEND);
    gl.useProgram(this.progBack);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.texBack);
    gl.uniform1i(this.uni(this.progBack, "u_back"), 0);
    gl.uniform2f(this.uni(this.progBack, "u_res"), W, H);
    gl.uniform2f(this.uni(this.progBack, "u_backSize"), man.backdrop.size[0], man.backdrop.size[1]);
    gl.uniform2f(this.uni(this.progBack, "u_shift"), this.opts.parallax ? -f.yaw * 0.006 : 0, 0);
    gl.uniform1f(this.uni(this.progBack, "u_dim"), this.opts.backdropDim);
    gl.uniform1f(this.uni(this.progBack, "u_flicker"), f.flicker);
    gl.uniform2f(this.uni(this.progBack, "u_pivot"), pivotX, pivotY);
    gl.uniform1f(this.uni(this.progBack, "u_bustScale"), s);
    gl.uniform1f(this.uni(this.progBack, "u_plinth"), look.plinth);
    gl.uniform1f(this.uni(this.progBack, "u_lamp"), look.lamp);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

    // ---- bust ----
    // bust px -> canvas px: p' = pivot + R(roll) * (breath*s) * (p - pivotBust) + shift*s ; then -> clip
    const k = f.breath * s;
    const c = Math.cos(f.roll), si = Math.sin(f.roll);
    const sx = f.shiftX * s, sy = f.shiftY * s;
    // column-major mat3 (bust px -> clip)
    const a00 = (k * c) * 2 / W, a01 = (-k * si) * 2 / W;
    const a10 = -(k * si) * 2 / H, a11 = -(k * c) * 2 / H;   // y flip
    const tx = ((pivotX + sx - k * (c * px - si * py)) / W) * 2 - 1;
    const ty = 1 - ((pivotY + sy - k * (si * px + c * py)) / H) * 2;
    const m = new Float32Array([a00, a10, 0, a01, a11, 0, tx, ty, 1]);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(this.progBust);
    gl.uniformMatrix3fv(this.uni(this.progBust, "u_m"), false, m);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.texBust);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.texDepth);
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.texLayers);
    gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.texFlows);
    gl.uniform1i(this.uni(this.progBust, "u_bust"), 0);
    gl.uniform1i(this.uni(this.progBust, "u_depth"), 1);
    gl.uniform1i(this.uni(this.progBust, "u_layers"), 2);
    gl.uniform1i(this.uni(this.progBust, "u_flows"), 3);
    const cr = man.crop;
    gl.uniform4f(this.uni(this.progBust, "u_crop"), cr.x, cr.y, cr.w, cr.h);
    gl.uniform1f(this.uni(this.progBust, "u_flowLimit"), man.flowLimit);
    const wv = new Float32Array(this.maxLayers);
    wv.set(f.weights.subarray(0, Math.min(this.maxLayers, f.weights.length)));
    gl.uniform1fv(this.uni(this.progBust, "u_w[0]"), wv);
    gl.uniform1i(this.uni(this.progBust, "u_nMouth"), this.nMouth);
    gl.uniform1i(this.uni(this.progBust, "u_nLayers"), this.nLayers);
    gl.uniform1f(this.uni(this.progBust, "u_yaw"), this.opts.parallax ? f.yaw : 0);
    gl.uniform1f(this.uni(this.progBust, "u_pitch"), this.opts.parallax ? f.pitch : 0);
    gl.uniform1f(this.uni(this.progBust, "u_flicker"), f.flicker);
    gl.uniform1f(this.uni(this.progBust, "u_lampX"), f.lampX);
    gl.uniform1f(this.uni(this.progBust, "u_rimBoost"), look.rim);
    gl.uniform1f(this.uni(this.progBust, "u_shadeAmt"), look.shade);
    gl.uniform3f(this.uni(this.progBust, "u_tint"), look.tint[0], look.tint[1], look.tint[2]);
    const band = man.blink ? [man.blink[0] - cr.y, man.blink[1] - cr.y] : [36, 168];
    gl.uniform2f(this.uni(this.progBust, "u_blinkBand"), band[0], band[1]);
    gl.uniform1i(this.uni(this.progBust, "u_blinkIdx"), this.blinkIdx);
    gl.uniform1f(this.uni(this.progBust, "u_blink"), f.blink);
    gl.uniform1i(this.uni(this.progBust, "u_gazeMask"), this.gazeMask);
    gl.uniform1f(this.uni(this.progBust, "u_eyeDark"), f.eyeDark);
    gl.uniform3f(this.uni(this.progBust, "u_head"), f.headRoll, f.headX, f.headY);
    gl.uniform4f(this.uni(this.progBust, "u_micro"), f.browUp, f.browPinch, f.cheekUp, f.squint);
    gl.uniform2f(this.uni(this.progBust, "u_micro2"), f.cheekIn, f.jawOpen);
    const neck = man.bust.neck ?? [size[0] / 2, size[1] * 0.625];
    gl.uniform2f(this.uni(this.progBust, "u_neck"), neck[0], neck[1]);
    gl.uniform1f(this.uni(this.progBust, "u_edgeY"), man.bust.edgeY ?? size[1] + 200);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

    // ---- dust ----
    if (f.dustCount > 0) {
      gl.useProgram(this.progDust);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.dustBuf);
      gl.bufferData(gl.ARRAY_BUFFER, f.dust.subarray(0, f.dustCount * 4), gl.DYNAMIC_DRAW);
      gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0);
      gl.blendFunc(gl.ONE, gl.ONE);
      gl.drawArrays(gl.POINTS, 0, f.dustCount);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.quad);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    }

    // ---- vignette ----
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(this.progVig);
    gl.uniform1f(this.uni(this.progVig, "u_vig"), this.opts.vignette);
    gl.uniform1f(this.uni(this.progVig, "u_flicker"), f.flicker);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
}

/** How the picture is lit and staged. A marble bust gets the full oil-lamp treatment; a photograph only a light touch. */
export function lookOf(man: LoadedAssets["manifest"]) {
  const d = { shade: 0.45, tint: [1.07, 0.98, 0.86] as [number, number, number], rim: 1.0, plinth: 1, lamp: 1 };
  return { ...d, ...(man.look ?? {}) };
}
