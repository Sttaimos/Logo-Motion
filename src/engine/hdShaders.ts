/**
 * WebGL GLSL fullscreen procedural HD stage background renderer (Phase 5).
 * Every mode uses closed trigonometric torus coordinates (cos(TAU*p), sin(TAU*p))
 * so phase=0 and phase=1 are mathematically identical for seamless looping exports.
 */
import { StudioConfig, TAU, hexToRgb } from './config';
import { ShaderBackgroundMode, shaderModeIndex } from './hdMath';

const VERTEX_SHADER = `
attribute vec2 aPos;
varying vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`;

const FRAGMENT_SHADER = `
precision highp float;
varying vec2 vUv;

uniform vec2 uRes;
uniform vec2 uLoop;
uniform vec2 uLoop2;
uniform vec3 uColorA;
uniform vec3 uColorB;
uniform vec3 uColorC;
uniform float uShimmer;
uniform float uLight;
uniform float uVignette;
uniform float uGrain;
uniform float uSeed;
uniform float uMode;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21) + uSeed * 0.013);
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

float fbm(vec2 p) {
  float v = 0.0;
  float amp = 0.52;
  mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
  for (int i = 0; i < 5; i++) {
    v += amp * noise(p);
    p = rot * p * 2.03 + vec2(1.7, 9.2);
    amp *= 0.5;
  }
  return v;
}

vec3 renderAurora(vec2 uv, vec2 p) {
  vec2 q = vec2(
    fbm(p * 1.45 + uLoop * 0.65),
    fbm(p * 1.45 + vec2(4.2, -2.8) + uLoop.yx * 0.55)
  );
  vec2 r = vec2(
    fbm(p * 1.8 + 2.3 * q + uLoop2 * 0.35),
    fbm(p * 1.8 + 2.1 * q + vec2(-3.1, 2.4) - uLoop * 0.45)
  );
  float f = fbm(p * 1.65 + 2.2 * r);

  // Flowing aurora curtain ribbons
  float ribbon = exp(-pow(p.y * 1.45 + (q.x - 0.5) * 1.35 + sin(p.x * 2.4 + uLoop.x * 1.2) * 0.25, 2.0) * 3.8);
  float ridge = pow(clamp(1.0 - abs(f * 2.0 - 1.0), 0.0, 1.0), 2.4);

  vec3 col = mix(uColorA * 0.72, uColorB, clamp(f * 1.15 * uShimmer, 0.0, 1.0));
  col = mix(col, uColorC, clamp((r.y * 0.85 + ribbon * 0.65) * uShimmer, 0.0, 1.0));
  col += mix(uColorB, uColorC, 0.6) * ridge * ribbon * (0.45 + 0.55 * uShimmer);

  // Soft stage horizon bounce
  float horizon = smoothstep(0.65, -0.55, uv.y - 0.5) * 0.16;
  col += uColorB * horizon * uShimmer;
  return col;
}

vec3 renderNebula(vec2 uv, vec2 p) {
  float rad = length(p * vec2(0.85, 1.05));
  vec2 warp = vec2(
    fbm(p * 1.9 + uLoop * 0.5),
    fbm(p * 1.9 + vec2(3.7, 1.9) - uLoop.yx * 0.5)
  );
  float cloud = fbm(p * 2.3 + warp * 2.1 + uLoop2 * 0.25);
  float wisps = fbm(p * 4.2 - warp * 1.7 + uLoop * 0.4);

  float core = exp(-rad * rad * 1.85);
  vec3 col = uColorA * 0.55;
  col += uColorB * cloud * (0.45 + 0.95 * core) * (0.35 + 0.75 * uShimmer);
  col += uColorC * pow(wisps, 2.1) * (0.55 + 0.65 * (1.0 - rad * 0.5)) * (0.3 + 0.8 * uShimmer);
  col += mix(uColorB, vec3(1.0, 0.94, 0.86), 0.35) * core * pow(cloud, 2.2) * 0.42;

  // Subtle deep-field star glints
  vec2 starCell = floor(uv * vec2(110.0, 62.0));
  vec2 starLocal = fract(uv * vec2(110.0, 62.0)) - 0.5;
  float h = hash21(starCell);
  if (h > 0.975) {
    float twinkle = 0.55 + 0.45 * sin(h * 60.0 + uLoop.x * 3.14159 + uLoop.y * 3.14159);
    float d = length(starLocal);
    col += vec3(0.96, 0.94, 1.0) * smoothstep(0.18, 0.0, d) * twinkle * 0.65;
  }
  return col;
}

vec3 renderPrism(vec2 p) {
  float angle = 0.55 + 0.25 * uLoop.x;
  mat2 rot = mat2(cos(angle), -sin(angle), sin(angle), cos(angle));
  vec2 rp = rot * p;

  float w1 = sin(rp.x * 4.6 + uLoop.x * 2.2 + sin(rp.y * 3.0 + uLoop.y * 1.6) * 0.85);
  float w2 = cos(rp.y * 5.2 - uLoop.y * 2.0 + cos(rp.x * 2.6 - uLoop.x * 1.8) * 0.75);
  float caustic = pow(clamp(0.5 + 0.5 * (w1 * w2), 0.0, 1.0), 3.2);

  // Subtle spectral dispersion offset across R/G/B
  float cR = pow(clamp(0.5 + 0.5 * sin((rp.x + 0.04) * 5.8 + uLoop.x * 2.6 + rp.y * 1.8), 0.0, 1.0), 4.0);
  float cG = pow(clamp(0.5 + 0.5 * sin(rp.x * 5.8 + uLoop.x * 2.6 + rp.y * 1.8), 0.0, 1.0), 4.0);
  float cB = pow(clamp(0.5 + 0.5 * sin((rp.x - 0.04) * 5.8 + uLoop.x * 2.6 + rp.y * 1.8), 0.0, 1.0), 4.0);
  vec3 spectral = vec3(cR, cG, cB);

  vec3 col = mix(uColorA * 0.65, uColorB * 0.9, caustic * (0.4 + 0.65 * uShimmer));
  col = mix(col, uColorC, smoothstep(0.35, 0.95, caustic) * 0.55 * uShimmer);
  col += spectral * mix(uColorB, uColorC, 0.5) * (0.28 + 0.35 * uShimmer);
  return col;
}

vec3 renderLaser(vec2 uv, vec2 p) {
  float haze = fbm(p * 2.1 + uLoop * 0.45);
  vec3 col = uColorA * (0.52 + 0.28 * haze);

  // Three volumetric concert-rig spotlight cones from top truss
  for (int i = 0; i < 3; i++) {
    float fi = float(i);
    vec2 origin = vec2(-0.68 + fi * 0.68, 0.98);
    vec2 d = p - origin;
    float dist = length(d) + 0.001;
    float dirAngle = atan(d.x, -d.y);
    float sweep = (fi - 1.0) * 0.34 + 0.28 * (fi == 1.0 ? uLoop.y : uLoop.x * (fi == 0.0 ? 1.0 : -1.0));
    float diff = dirAngle - sweep;
    float cone = exp(-diff * diff * 22.0) * exp(-dist * 0.72);
    float coreBeam = exp(-diff * diff * 180.0) * exp(-dist * 0.55);
    vec3 beamTint = (i == 1) ? uColorC : uColorB;
    col += beamTint * (cone * (0.55 + 0.45 * haze) + coreBeam * 0.42) * (0.4 + 0.75 * uShimmer);
  }

  // Stage floor ambient haze glow
  float floorMist = exp(-pow((uv.y - 0.12) * 3.4, 2.0)) * (0.45 + 0.55 * haze);
  col += mix(uColorB, uColorC, 0.5) * floorMist * 0.28 * uShimmer;
  return col;
}

vec3 renderSilk(vec2 p) {
  vec2 q = p * 1.45;
  for (int i = 0; i < 3; i++) {
    float fi = float(i) + 1.0;
    q += vec2(
      sin(q.y * (1.7 + fi * 0.35) + uLoop.x * fi * 1.15) * 0.32,
      cos(q.x * (1.6 + fi * 0.3) + uLoop.y * fi * 1.15) * 0.32
    );
  }
  float fold = 0.5 + 0.5 * sin(q.x * 2.5 + q.y * 1.8);
  float specular = pow(clamp(sin(q.x * 2.5 + q.y * 1.8 + 0.7), 0.0, 1.0), 6.0);
  float rim = pow(clamp(cos(q.y * 3.2 - q.x * 1.4), 0.0, 1.0), 4.0);

  vec3 col = mix(uColorA * 0.58, uColorB * 0.92, fold * (0.4 + 0.6 * uShimmer));
  col = mix(col, uColorC * 0.95, rim * 0.55 * uShimmer);
  col += mix(vec3(1.0, 0.95, 0.9), uColorC, 0.35) * specular * (0.28 + 0.38 * uShimmer);
  return col;
}

void main() {
  vec2 uv = vUv;
  float aspect = uRes.x / max(1.0, uRes.y);
  vec2 p = (uv - 0.5) * vec2(aspect, 1.0) * 2.0;

  vec3 col;
  if (uMode < 0.5) {
    col = renderAurora(uv, p);
  } else if (uMode < 1.5) {
    col = renderNebula(uv, p);
  } else if (uMode < 2.5) {
    col = renderPrism(p);
  } else if (uMode < 3.5) {
    col = renderLaser(uv, p);
  } else {
    col = renderSilk(p);
  }

  // Sweeping diagonal studio beam (strictly periodic)
  if (uLight > 0.001) {
    float beamCenter = 0.65 + 0.32 * uLoop.x;
    float bd = uv.x + 0.42 * (1.0 - uv.y) - beamCenter;
    float beam = exp(-bd * bd * 58.0) * uLight;
    col += vec3(0.24, 0.18, 0.13) * beam;
  }

  // Soft studio vignette
  vec2 vc = uv - 0.5;
  float rad2 = clamp((vc.x * vc.x + vc.y * vc.y) * 2.6, 0.0, 1.0);
  col *= (1.0 - rad2 * uVignette * 0.72);

  // Subtle coherent film grain (periodic modulation)
  if (uGrain > 0.001) {
    float g1 = hash21(gl_FragCoord.xy + vec2(17.0, 31.0)) - 0.5;
    float g2 = hash21(gl_FragCoord.xy + vec2(73.0, 19.0)) - 0.5;
    float g3 = hash21(gl_FragCoord.xy + vec2(41.0, 89.0)) - 0.5;
    float n = (g1 * uLoop.x + g2 * uLoop.y + g3 * 0.7) * uGrain * 0.085;
    col += vec3(n);
  }

  // Gentle Filmic tone shoulder so bright shader crests never harshly clip
  col = max(col, vec3(0.0));
  col = col / (vec3(1.0) + col * 0.18);

  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`;

function compileShader(
  gl: WebGLRenderingContext,
  type: number,
  source: string
): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

export class HDShaderBackdrop {
  private canvas: HTMLCanvasElement;
  private gl: WebGLRenderingContext | null = null;
  private program: WebGLProgram | null = null;
  private buffer: WebGLBuffer | null = null;
  private uniforms: Record<string, WebGLUniformLocation | null> = {};
  private disposed = false;

  constructor(stageW: number, stageH: number) {
    // Cap internal shader resolution cleanly for responsive preview & crisp 4K export
    const ratio = Math.min(1, 1440 / Math.max(1, stageW));
    const sw = Math.max(2, Math.floor((stageW * ratio) / 2) * 2);
    const sh = Math.max(2, Math.floor((stageH * ratio) / 2) * 2);

    this.canvas = document.createElement('canvas');
    this.canvas.width = sw;
    this.canvas.height = sh;

    const gl =
      this.canvas.getContext('webgl', {
        alpha: false,
        antialias: false,
        depth: false,
        stencil: false,
        preserveDrawingBuffer: true,
      }) ||
      (this.canvas.getContext('experimental-webgl', {
        alpha: false,
        preserveDrawingBuffer: true,
      }) as WebGLRenderingContext | null);

    if (!gl) return;

    const vs = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER);
    const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER);
    if (!vs || !fs) {
      if (vs) gl.deleteShader(vs);
      if (fs) gl.deleteShader(fs);
      return;
    }

    const program = gl.createProgram();
    if (!program) {
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      return;
    }

    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    gl.deleteShader(vs);
    gl.deleteShader(fs);

    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      gl.deleteProgram(program);
      return;
    }

    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW
    );

    const aPos = gl.getAttribLocation(program, 'aPos');
    gl.useProgram(program);
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

    const uniformNames = [
      'uRes',
      'uLoop',
      'uLoop2',
      'uColorA',
      'uColorB',
      'uColorC',
      'uShimmer',
      'uLight',
      'uVignette',
      'uGrain',
      'uSeed',
      'uMode',
    ];
    for (const name of uniformNames) {
      this.uniforms[name] = gl.getUniformLocation(program, name);
    }

    this.gl = gl;
    this.program = program;
    this.buffer = buffer;
  }

  public isReady(): boolean {
    return !this.disposed && this.gl !== null && this.program !== null;
  }

  public renderTo2D(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    cfg: StudioConfig,
    mode: ShaderBackgroundMode,
    phase: number
  ): boolean {
    if (!this.isReady() || !this.gl || !this.program) return false;
    const gl = this.gl;

    const a = hexToRgb(cfg.bg_a);
    const b = hexToRgb(cfg.bg_b);
    const c = hexToRgb(cfg.bg_c);
    const speed = Math.max(1, Math.round(cfg.light_speed));
    const ang1 = TAU * phase * speed;
    const ang2 = TAU * phase * speed * 2;

    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.useProgram(this.program);
    gl.uniform2f(this.uniforms.uRes, this.canvas.width, this.canvas.height);
    gl.uniform2f(this.uniforms.uLoop, Math.cos(ang1), Math.sin(ang1));
    gl.uniform2f(this.uniforms.uLoop2, Math.cos(ang2), Math.sin(ang2));
    gl.uniform3f(this.uniforms.uColorA, a[0] / 255, a[1] / 255, a[2] / 255);
    gl.uniform3f(this.uniforms.uColorB, b[0] / 255, b[1] / 255, b[2] / 255);
    gl.uniform3f(this.uniforms.uColorC, c[0] / 255, c[1] / 255, c[2] / 255);
    gl.uniform1f(this.uniforms.uShimmer, Math.max(0, Math.min(1, cfg.shimmer / 100)));
    gl.uniform1f(this.uniforms.uLight, Math.max(0, Math.min(1, cfg.light / 100)));
    gl.uniform1f(this.uniforms.uVignette, Math.max(0, Math.min(1, cfg.vignette / 100)));
    gl.uniform1f(this.uniforms.uGrain, Math.max(0, Math.min(1, cfg.grain / 40)));
    gl.uniform1f(this.uniforms.uSeed, (cfg.seed % 997) + 1);
    gl.uniform1f(this.uniforms.uMode, shaderModeIndex(mode));

    gl.drawArrays(gl.TRIANGLES, 0, 6);

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(this.canvas, 0, 0, w, h);
    return true;
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    if (this.gl) {
      if (this.buffer) this.gl.deleteBuffer(this.buffer);
      if (this.program) this.gl.deleteProgram(this.program);
      this.gl.getExtension('WEBGL_lose_context')?.loseContext();
    }
    this.gl = null;
    this.program = null;
    this.buffer = null;
    this.canvas.width = 1;
    this.canvas.height = 1;
  }
}
