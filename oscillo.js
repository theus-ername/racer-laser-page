// Lines as light on the glass of a scope, the way sosci shows them: a beam with a soft edge, a trace that lingers, a tight halo and a wide one, and a heart that burns white.
// Written for this page after the light model of osci-render / sosci (James H. Ball, GPL-3.0), with the settings read in Rémy's own window.
export const LOOK = { focus: .9244, persistence: .6323, glow: .2121, afterglow: .458, overexposure: 1.1096, saturation: 5, noise: .3887, light: 17, exposure: .18 };
const VS = `#version 300 es
in vec2 q; out vec2 uv; void main() { uv = q * .5 + .5; gl_Position = vec4(q, 0., 1.); }`;
const LINE_VS = `#version 300 es
in vec2 q; in vec4 s; in vec3 c; uniform vec2 half_; uniform float sig; out vec3 at; out vec3 ink; // s: both ends, in half-widths of the glass
void main() { vec2 a = s.xy * half_.x, b = s.zw * half_.x, d = b - a; float l = length(d); d = l > 1e-4 ? d / l : vec2(1., 0.); vec2 n = vec2(-d.y, d.x); float r = 4. * sig; vec2 p = mix(a - d * r, b + d * r, q.x * .5 + .5) + n * q.y * r; at = vec3(dot(p - a, d), dot(p - a, n), l); ink = c; gl_Position = vec4(p / half_, 0., 1.); }`;
const LINE_FS = `#version 300 es
precision highp float; in vec3 at; in vec3 ink; uniform float sig; uniform float gain; out vec4 o;
float erf(float x) { float a = abs(x), t = 1. + (.278393 + (.230389 + .078108 * a * a) * a) * a; t *= t; return sign(x) * (1. - 1. / (t * t)); }
void main() { float k = 1. / (1.41421356 * sig), e = .5 * (erf((at.x + .4 * sig) * k) - erf((at.x - at.z - .4 * sig) * k)) * exp(-at.y * at.y / (2. * sig * sig)); o = vec4(ink * e * gain, 1.); }`;
const FADE = `#version 300 es
precision highp float; in vec2 uv; uniform sampler2D t; uniform float share, after, n; out vec4 o;
void main() { vec3 c = texture(t, uv).rgb; float l = max(max(c.r, c.g), c.b), g = after * 1.5, m = .1 * (1. - clamp(g / 10., 0., 1.)); o = vec4(c * pow(1. - clamp(share * ((1. - m) * tanh(min(l / g, 10.)) + m), 0., 1.), n), 1.); }`;
const SHRINK = `#version 300 es
precision highp float; in vec2 uv; uniform sampler2D t; uniform vec2 cell; out vec4 o; // every point of the picture counts: thin lines must not twinkle
void main() { vec4 s = vec4(0.); for (int j = 0; j < 4; j++) for (int i = 0; i < 4; i++) s += texture(t, uv + (vec2(float(i), float(j)) - 1.5) * .25 * cell); o = s / 16.; }`;
// A soft spot in one direction. Two neighbours are read at once, between the two, where the graphics chip mixes them in the right share by itself: half the readings, same light.
const PAIRS = (s, n) => { const g = i => Math.exp(-i * i / (2 * s * s)); let w = 1; for (let i = 1; i <= n; i++) w += 2 * g(i); const out = [0, 1 / w]; for (let i = 1; i < n; i += 2) out.push((i * g(i) + (i + 1) * g(i + 1)) / (g(i) + g(i + 1)), (g(i) + g(i + 1)) / w); return out; }, TIGHT = PAIRS(2.02, 8), WIDE = PAIRS(5.66, 18);
const BLUR = k => `#version 300 es
precision highp float; in vec2 uv; uniform sampler2D t; uniform vec2 dir; uniform vec2 k[${k.length / 2}]; out vec4 o;
void main() { vec4 a = texture(t, uv) * k[0].y; for (int i = 1; i < ${k.length / 2}; i++) { vec2 d = dir * k[i].x; a += (texture(t, uv + d) + texture(t, uv - d)) * k[i].y; } o = a; }`;
const JOIN = `#version 300 es
precision highp float; in vec2 uv; uniform sampler2D tight, wide; out vec4 o; // both halos in one small picture: the last pass, the largest, then has one less to read
void main() { o = vec4(texture(tight, uv).rgb * .53 + texture(wide, uv).rgb * .84, 1.); }`;
const OUT = `#version 300 es
precision highp float; in vec2 uv; uniform sampler2D line, halo; uniform float glow, exposure, over, sat, noise, time; out vec4 o;
void main() { vec3 light = texture(line, uv).rgb + glow * texture(halo, uv).rgb, t = 1. - exp(-exposure * light); float s = max(max(t.r, t.g), t.b); vec3 b = s > 1e-6 ? t / s : vec3(0.);
  vec3 c = mix(b, vec3(1.), clamp(.3 + s * s * s * over, 0., 1.)) * s; c = mix(c, vec3(dot(c, vec3(.299, .587, .114))), 1. - sat); float g = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233)) + time) * 43758.5453) - .5; o = vec4(clamp(c, 0., 1.) + noise * g, 1.); }`;
export class Oscillo {
  constructor(canvas) {
    const g = this.g = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, powerPreference: 'high-performance', preserveDrawingBuffer: false }); if (!g || !g.getExtension('EXT_color_buffer_float') && !g.getExtension('EXT_color_buffer_half_float')) throw new Error('WebGL2 sans image flottante'); g.getExtension('OES_texture_float_linear'); this.canvas = canvas; this.look = { ...LOOK };
    const make = (v, f) => { const p = g.createProgram(); for (const [k, s] of [[g.VERTEX_SHADER, v], [g.FRAGMENT_SHADER, f]]) { const h = g.createShader(k); g.shaderSource(h, s); g.compileShader(h); if (!g.getShaderParameter(h, g.COMPILE_STATUS)) throw new Error(g.getShaderInfoLog(h)); g.attachShader(p, h); } ['q', 's', 'c'].forEach((n, i) => g.bindAttribLocation(p, i, n)); g.linkProgram(p); if (!g.getProgramParameter(p, g.LINK_STATUS)) throw new Error(g.getProgramInfoLog(p)); const u = {}; for (let i = 0, n = g.getProgramParameter(p, g.ACTIVE_UNIFORMS); i < n; i++) { const a = g.getActiveUniform(p, i); u[a.name] = g.getUniformLocation(p, a.name); } return { p, u }; };
    this.line = make(LINE_VS, LINE_FS); this.fade = make(VS, FADE); this.shrink = make(VS, SHRINK); this.tight = make(VS, BLUR(TIGHT)); this.wide = make(VS, BLUR(WIDE)); this.join = make(VS, JOIN); this.out = make(VS, OUT);
    const quad = g.createBuffer(); g.bindBuffer(g.ARRAY_BUFFER, quad); g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), g.STATIC_DRAW); this.flat = g.createVertexArray(); g.bindVertexArray(this.flat); g.enableVertexAttribArray(0); g.vertexAttribPointer(0, 2, g.FLOAT, false, 0, 0);
    this.vao = g.createVertexArray(); g.bindVertexArray(this.vao); g.enableVertexAttribArray(0); g.vertexAttribPointer(0, 2, g.FLOAT, false, 0, 0); this.buf = g.createBuffer(); g.bindBuffer(g.ARRAY_BUFFER, this.buf); g.enableVertexAttribArray(1); g.vertexAttribPointer(1, 4, g.FLOAT, false, 28, 0); g.vertexAttribDivisor(1, 1); g.enableVertexAttribArray(2); g.vertexAttribPointer(2, 3, g.FLOAT, false, 28, 16); g.vertexAttribDivisor(2, 1); this.data = new Float32Array(7 * 4096); this.w = 0;
  }
  size(w, h) { // the picture, then two small copies for the halos: as fine as sosci's, whose square is 512 and 128 points
    if (this.w === w && this.h === h) return; const g = this.g; this.w = this.canvas.width = w; this.h = this.canvas.height = h; for (const t of this.all || []) { g.deleteTexture(t.t); g.deleteFramebuffer(t.f); }
    const make = (w, h) => { w = Math.max(1, Math.round(w)); h = Math.max(1, Math.round(h)); const t = g.createTexture(), f = g.createFramebuffer(); g.bindTexture(g.TEXTURE_2D, t); g.texStorage2D(g.TEXTURE_2D, 1, g.RGBA16F, w, h); for (const [k, v] of [[g.TEXTURE_MIN_FILTER, g.LINEAR], [g.TEXTURE_MAG_FILTER, g.LINEAR], [g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE]]) g.texParameteri(g.TEXTURE_2D, k, v); g.bindFramebuffer(g.FRAMEBUFFER, f); g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, t, 0); g.clearColor(0, 0, 0, 1); g.clear(g.COLOR_BUFFER_BIT); return { t, f, w, h }; };
    const S = this.S = Math.min(w, h * 4 / 3), a = 512 / S, b = 128 / S; this.all = [this.lit = make(w, h), this.back = make(w, h), this.t1 = make(w * a, h * a), this.t2 = make(w * a, h * a), this.w1 = make(w * b, h * b), this.w2 = make(w * b, h * b)];
  }
  // lines: { p: [[x, y], ...], c: [r, g, b], i: light 0..1 }, in half-widths of the glass, y up. dt: seconds since the last picture.
  paint(lines, dt = 1 / 60) {
    const g = this.g, L = this.look, pass = (p, to, tex, set) => { g.bindFramebuffer(g.FRAMEBUFFER, to ? to.f : null); g.viewport(0, 0, to ? to.w : this.w, to ? to.h : this.h); g.useProgram(p.p); tex.forEach(([n, t], i) => { g.activeTexture(g.TEXTURE0 + i); g.bindTexture(g.TEXTURE_2D, t.t); g.uniform1i(p.u[n], i); }); set(p.u); g.drawArrays(g.TRIANGLE_STRIP, 0, 4); };
    let n = 0, D = this.data; for (const l of lines) { const i = l.i ?? 1, c = l.c; if ((n + l.p.length) * 7 > D.length) { const big = new Float32Array(Math.max(D.length * 2, (n + l.p.length) * 14)); big.set(D); D = this.data = big; } for (let k = 1; k < l.p.length; k++) { const o = n++ * 7, a = l.p[k - 1], b = l.p[k]; D[o] = a[0]; D[o + 1] = a[1]; D[o + 2] = b[0]; D[o + 3] = b[1]; D[o + 4] = c[0] * i; D[o + 5] = c[1] * i; D[o + 6] = c[2] * i; } }
    // sosci takes the same share of light away at each of its sixty pictures a second; here pictures may come slower
    const share = Math.min(1, .5 ** (L.persistence - 1.33) * .4), n60 = Math.max(.25, Math.min(8, dt * 60)), fade = 1 - (1 - share) ** n60; g.bindVertexArray(this.flat); g.disable(g.BLEND); [this.lit, this.back] = [this.back, this.lit]; pass(this.fade, this.lit, [['t', this.back]], u => { g.uniform1f(u.share, share); g.uniform1f(u.n, n60); g.uniform1f(u.after, L.afterglow); });
    g.enable(g.BLEND); g.blendFunc(g.ONE, g.ONE); g.useProgram(this.line.p); g.bindVertexArray(this.vao); g.bindBuffer(g.ARRAY_BUFFER, this.buf); g.bufferData(g.ARRAY_BUFFER, D.subarray(0, n * 7), g.DYNAMIC_DRAW); g.uniform2f(this.line.u.half_, this.w / 2, this.h / 2); g.uniform1f(this.line.u.sig, Math.max(.75, .8 * L.focus / 100 / 5 * this.S / 2)); g.uniform1f(this.line.u.gain, L.light * fade); g.drawArraysInstanced(g.TRIANGLE_STRIP, 0, 4, n); g.disable(g.BLEND); g.bindVertexArray(this.flat);
    const soft = (from, a, b, p, k) => { pass(this.shrink, a, [['t', from]], u => g.uniform2f(u.cell, 1 / a.w, 1 / a.h)); pass(p, b, [['t', a]], u => { g.uniform2f(u.dir, 1 / a.w, 0); g.uniform2fv(u['k[0]'], k); }); pass(p, a, [['t', b]], u => { g.uniform2f(u.dir, 0, 1 / a.h); g.uniform2fv(u['k[0]'], k); }); }; soft(this.lit, this.t1, this.t2, this.tight, TIGHT); soft(this.t1, this.w1, this.w2, this.wide, WIDE); pass(this.join, this.t2, [['tight', this.t1], ['wide', this.w1]], () => {});
    pass(this.out, null, [['line', this.lit], ['halo', this.t2]], u => { g.uniform1f(u.glow, 1.75 * (L.glow * 3) ** 1.5); g.uniform1f(u.exposure, L.exposure); g.uniform1f(u.over, L.overexposure); g.uniform1f(u.sat, L.saturation); g.uniform1f(u.noise, L.noise / 5); g.uniform1f(u.time, Math.random() * 100); }); this.drawn = n;
  }
}
