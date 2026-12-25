// WebGL2 renderer: painted world + SDF quads + bloom. Coordinates handed to
// quads are CSS pixels; perspective is done with a real w so UVs stay correct.
const VS = `#version 300 es
in vec2 p; out vec2 v; void main(){ v=p*.5+.5; gl_Position=vec4(p,0.,1.); }`;

const WORLD = `#version 300 es
precision highp float; in vec2 v; out vec4 o;
uniform sampler2D A,B; uniform float play,roll,mixv,hzA,hzB,vp,asp,time,beat,energy,vivid,nova,slide,calm,rays; uniform vec3 glow,hit;
float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
vec3 img(sampler2D t,vec2 u,float hz){ return texture(t,u).rgb; }
vec3 world(sampler2D t,float hz,vec2 q){
  float S=max(vp/hz,min(asp,.8)*1.5)*1.07; S*=1.+.018*beat*(1.-calm)+.01*sin(time*.21);
  vec2 k=vec2(1.5,1.)/S; vec2 c=vec2(.5+.012*sin(time*.17),hz);
  if(q.y<0.){
    vec2 u=c+q*k; float far=smoothstep(0.,-.3,q.y);
    u+=(vec2(n(u*7.+time*.16),n(u*7.+40.-time*.13))-.5)*.011*far*(1.+energy);
    vec3 col=img(t,u,hz);
    if(rays>.5){ vec2 d=(vec2(.5,hz*.55)-u)*.055; vec3 s=vec3(0.); vec2 w=u; for(int i=0;i<9;i++){ w+=d; vec3 x=texture(t,w).rgb; s+=x*x*(1.-float(i)*.09); } col+=s*(.022+.05*beat*(1.-calm)+.05*nova); }
    return col;
  }
  float d=q.y+.012; float per=1./d;
  float wave=(n(vec2(q.x*per*1.6,per*2.2+time*1.3))-.5)+(n(vec2(q.x*per*4.,per*6.-time*1.9))-.5)*.5;
  vec3 base=img(t,c+q*k,hz);
  vec2 r=vec2(q.x+wave*.05*(1.+energy*1.4+hit.z*1.5),-q.y*.62-abs(wave)*.02*(1.+energy));
  vec3 re=img(t,c+r*k,hz);
  return base*.75+re*(.62*exp(-q.y*2.1)+.05)*(1.+.5*beat*(1.-calm));
}
void main(){
  vec2 q=vec2((v.x-.5)*asp,(1.-v.y)-vp); float pv=.81-vp; q.y-=pv; q=mat2(cos(roll),-sin(roll),sin(roll),cos(roll))*q; q.y+=pv;
  vec3 a=world(A,hzA,q+vec2(slide*.25,0.)); vec3 c=a;
  if(mixv>.001) c=mix(a,world(B,hzB,q+vec2((slide-1.)*.25,0.)),smoothstep(0.,1.,mixv));
  float l=dot(c,vec3(.3,.59,.11)); c=mix(vec3(l)*vec3(.82,.88,1.05),c,.45+.72*vivid+.2*nova);
  c*=.74+.3*vivid;
  if(q.y<0.) c*=(1.-play*.12)/(1.+play*.62*max(c.r,max(c.g,c.b))); else c*=1.-play*.28;
  if(nova>0.){ float an=atan(q.y,q.x); float st=pow(n(vec2(an*9.,length(q)*2.-time*5.)),5.)*smoothstep(.1,.7,length(q)); c+=st*nova*.55*(.5+.5*cos(6.283*(an/6.283+time*.2+vec3(0.,.33,.66)))); }
  c+=glow*exp(-abs(q.y)*46.)*(.05+.35*beat*(1.-.6*calm)+.25*nova);
  o=vec4(c,1.);
}`;

const QVS = `#version 300 es
in vec3 p; in vec2 u; in vec4 c; in vec4 q; uniform vec2 res; out vec2 v; out vec4 k; flat out vec4 s;
void main(){ v=u; k=c; s=q; vec2 n=vec2(p.x/res.x*2.-1.,1.-p.y/res.y*2.); gl_Position=vec4(n*p.z,0.,p.z); }`;
const QFS = `#version 300 es
precision highp float; in vec2 v; in vec4 k; flat in vec4 s; out vec4 o; uniform float time;
float box(vec2 p,vec2 b,float r){ vec2 d=abs(p)-b+r; return length(max(d,0.))+min(max(d.x,d.y),0.)-r; }
void main(){
  int T=int(s.x+.5); vec3 c=k.rgb; float a=0.; float add=s.w; float r=length(v);
  if(T==0){ a=exp(-r*r*4.2)-.015; a*=smoothstep(1.,.8,r); }
  else if(T==1){ // note gem; s.y = aspect
    vec2 p=vec2(v.x*s.y,v.y); float d=box(p,vec2(s.y-.16,.8),.62); float px=fwidth(d);
    a=smoothstep(px,-px,d); float rim=smoothstep(.26,.06,abs(d+.14)); float core=smoothstep(.62,.0,length(vec2(p.x/s.y*1.15,p.y*1.1)));
    float shine=smoothstep(.12,.0,abs(p.y+.38))*smoothstep(s.y-.25,s.y-1.1,abs(p.x));
    c=mix(c*(.86-.2*v.y),vec3(1.),clamp(core*.3+rim*.62+shine*.55,0.,1.)); }
  else if(T==2){ float d=abs(r-(1.-s.y*1.5)); a=exp(-d*d/(s.y*s.y)*2.)*smoothstep(1.,.96,r); }
  else if(T==3){ float e=abs(v.x); float edge=smoothstep(.72,.92,e)*smoothstep(1.,.95,e); float fl=.5+.5*sin(v.y*42.-time*9.); a=smoothstep(1.,.95,e)*(.28+s.y*.22+.22*fl*(1.-e))+edge*.75; c=mix(c,vec3(1.),edge*.45+s.y*.25*(1.-e)); }
  else if(T==4){ a=exp(-v.x*v.x*3.4)*smoothstep(1.,-.1,v.y)*smoothstep(1.,.75,abs(v.x)); a*=a*.6+.4; }
  else if(T==5){ vec2 b=abs(v); float g=.028/(b.x*b.y*7.+.028)*smoothstep(1.,.1,r); a=clamp(g+exp(-r*r*26.),0.,1.); c=mix(c,vec3(1.),exp(-r*r*20.)); }
  else if(T==6){ float e=abs(v.y); a=exp(-e*e*30.)+.28*exp(-e*e*4.)-.006; }
  else if(T==7){ // highway floor: v.x lanes 0..4, v.y depth, s.y scroll, s.z beat pulse
    float w=fwidth(v.x)*1.1+.006; float g=abs(fract(v.x+.5)-.5); float ln=smoothstep(w,0.,g); float ed=smoothstep(w*3.+.03,0.,min(v.x,4.-v.x));
    float fade=smoothstep(9.,.4,v.y); 
    vec3 col=vec3(.012,.012,.03); a=.6*smoothstep(12.,1.,v.y);
    float glo=ln*.32+ed*(.75+.6*s.z); col+=c*glo; o=vec4(col*a+c*glo*fade*.6,a); o*=k.a; return; }
  else if(T==8){ vec2 p=vec2(v.x*s.y,v.y); float d=box(p,vec2(s.y-.12,.84),.62); float px=fwidth(d);
    float ln=smoothstep(.13+px,.0,abs(d+.06)); a=ln*.95+smoothstep(px,-px,d)*(.1+.5*s.z); c=mix(c,vec3(1.),ln*.35+s.z*.5); }
  else if(T==9){ a=smoothstep(1.,.97,abs(v.y))*(.7); a*=smoothstep(1.,.7,abs(v.x)); }
  else if(T==10){ // two chasing chevrons pointing along +x
    float m=0.; for(int i=0;i<2;i++){ float off=float(i)*.62-.42; float d=abs(v.x-off+abs(v.y)*.75-.2); float on=.55+.45*sin(time*9.-float(i)*1.5); m=max(m,smoothstep(.2,.1,d)*smoothstep(.78,.7,abs(v.y))*on); } a=m; }
  a=max(a,0.)*k.a; o=vec4(c*a,a*(1.-add));
}`;
const DOWN = `#version 300 es
precision mediump float; in vec2 v; out vec4 o; uniform sampler2D A; uniform vec2 px; uniform float th;
void main(){ vec3 c=(texture(A,v+px*vec2(-1,-1)).rgb+texture(A,v+px*vec2(1,-1)).rgb+texture(A,v+px*vec2(-1,1)).rgb+texture(A,v+px).rgb)*.25; float l=max(c.r,max(c.g,c.b)); o=vec4(c*smoothstep(th,th+.45,l),1.); }`;
const BLUR = `#version 300 es
precision mediump float; in vec2 v; out vec4 o; uniform sampler2D A; uniform vec2 px;
void main(){ vec3 c=texture(A,v).rgb*.227; c+=(texture(A,v+px*1.385).rgb+texture(A,v-px*1.385).rgb)*.316; c+=(texture(A,v+px*3.23).rgb+texture(A,v-px*3.23).rgb)*.0703; o=vec4(c,1.); }`;
const COMP = `#version 300 es
precision highp float; in vec2 v; out vec4 o; uniform sampler2D A,B,C; uniform float amt,ab,time,dim; uniform vec2 shake;
void main(){ vec2 u=v+shake; vec2 d=(u-.5)*ab; vec3 c=vec3(texture(A,u+d).r,texture(A,u).g,texture(A,u-d).b);
  c+=(texture(B,u).rgb*.55+texture(C,u).rgb*.75)*amt; c*=1.-dim;
  float g=smoothstep(1.25,.35,length((v-.5)*vec2(1.05,1.25))); c*=.55+.45*g; c=c/(1.+max(max(c.r,max(c.g,c.b))-.92,0.)*.75);
  c+=(fract(sin(dot(gl_FragCoord.xy+time,vec2(12.99,78.23)))*43758.5)-.5)*.018; o=vec4(c,1.); }`;

const STRIDE = 13, MAXQ = 4000;
export const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);

export class Gfx {
  constructor(canvas) {
    this.cv = canvas;
    const gl = this.gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance', desynchronized: false });
    if (!gl) throw new Error('webgl2');
    this.data = new Float32Array(MAXQ * 4 * STRIDE); this.tex = new Map(); this.q = 0; this.scale = 1; this.ft = 16;
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.lost = true; });
    canvas.addEventListener('webglcontextrestored', () => { this.lost = false; this.setup(); for (const [k, t] of this.tex) t.img && this.upload(k, t.img, t.hz); });
    this.setup();
  }
  setup() {
    const gl = this.gl;
    const prog = (vs, fs) => {
      const p = gl.createProgram();
      for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(h)); gl.attachShader(p, h); }
      gl.bindAttribLocation(p, 0, 'p'); gl.linkProgram(p); const u = {}; const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) || 0;
      for (let i = 0; i < n; i++) { const x = gl.getActiveUniform(p, i); u[x.name] = gl.getUniformLocation(p, x.name); }
      return { p, u };
    };
    this.pr = { world: prog(VS, WORLD), quad: prog(QVS, QFS), down: prog(VS, DOWN), blur: prog(VS, BLUR), comp: prog(VS, COMP) };
    this.vaoF = gl.createVertexArray(); gl.bindVertexArray(this.vaoF); const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    this.vaoQ = gl.createVertexArray(); gl.bindVertexArray(this.vaoQ); this.vb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, this.vb); gl.bufferData(gl.ARRAY_BUFFER, this.data.byteLength, gl.DYNAMIC_DRAW);
    let o = 0; for (const [n, s] of [['p', 3], ['u', 2], ['c', 4], ['q', 4]]) { const l = gl.getAttribLocation(this.pr.quad.p, n); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, s, gl.FLOAT, false, STRIDE * 4, o); o += s * 4; }
    const ix = new Uint16Array(MAXQ * 6); for (let i = 0; i < MAXQ; i++) ix.set([0, 1, 2, 2, 1, 3].map((x) => x + i * 4), i * 6);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, ix, gl.STATIC_DRAW); gl.bindVertexArray(null);
    this.fb = null; this.resize(true);
  }
  upload(id, img, hz) {
    const gl = this.gl, t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, img);
    gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.MIRRORED_REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    this.tex.set(id, { t, hz, img });
  }
  async loadArt(id, url, hz) {
    if (this.tex.has(id)) return; const im = new Image(); im.src = url; await im.decode(); if (!this.tex.has(id)) this.upload(id, im, hz);
  }
  drop(id) { const t = this.tex.get(id); if (t) { this.gl.deleteTexture(t.t); this.tex.delete(id); } }
  resize(force) {
    const w = this.cv.clientWidth || innerWidth, h = this.cv.clientHeight || innerHeight;
    let d = Math.min(devicePixelRatio || 1, 2.5); d = Math.min(d, Math.sqrt(2.4e6 / (w * h))) * this.scale;
    const W = Math.max(2, Math.round(w * d)), H = Math.max(2, Math.round(h * d)); this.w = w; this.h = h;
    if (!force && W === this.cv.width && H === this.cv.height && this.fb) return;
    this.cv.width = W; this.cv.height = H; const gl = this.gl;
    if (this.fb) for (const f of Object.values(this.fb)) { gl.deleteTexture(f.t); gl.deleteFramebuffer(f.f); }
    const mk = (w, h) => { w = Math.max(1, w | 0); h = Math.max(1, h | 0); const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); return { t, f, w, h }; };
    this.fb = { s: mk(W, H), a: mk(W / 4, H / 4), b: mk(W / 4, H / 4), c: mk(W / 12, H / 12), d: mk(W / 12, H / 12) };
  }
  // drop resolution on slow phones instead of dropping frames
  pace(dt) {
    if (dt > 120) return; this.ft += (dt - this.ft) * .04; this.age = (this.age || 0) + 1;
    if (this.age > 90 && this.ft > 21 && this.scale > .5) { this.scale *= .84; this.age = 0; this.ft = 16; this.resize(); }
  }
  // corners: [x,y,w] ×4 in order TL TR BL BR; uv rectangle u0..v1
  quad(a, b, c, d, u0, v0, u1, v1, col, al, t, p1 = 0, p2 = 0, add = 0) {
    if (this.q >= MAXQ || al <= .002) return; const D = this.data; let i = this.q++ * 4 * STRIDE;
    const put = (P, u, v) => { D[i++] = P[0]; D[i++] = P[1]; D[i++] = P[2]; D[i++] = u; D[i++] = v; D[i++] = col[0]; D[i++] = col[1]; D[i++] = col[2]; D[i++] = al; D[i++] = t; D[i++] = p1; D[i++] = p2; D[i++] = add; };
    put(a, u0, v0); put(b, u1, v0); put(c, u0, v1); put(d, u1, v1);
  }
  sprite(x, y, rx, ry, col, al, t, p1 = 0, p2 = 0, add = 1, rot = 0) {
    const c = Math.cos(rot), s = Math.sin(rot), f = (u, v) => [x + u * rx * c - v * ry * s, y + u * rx * s + v * ry * c, 1];
    this.quad(f(-1, -1), f(1, -1), f(-1, 1), f(1, 1), -1, -1, 1, 1, col, al, t, p1, p2, add);
  }
  line(x0, y0, x1, y1, w, col, al) {
    const dx = x1 - x0, dy = y1 - y0, l = Math.hypot(dx, dy) || 1, nx = -dy / l * w, ny = dx / l * w;
    this.quad([x0 + nx, y0 + ny, 1], [x1 + nx, y1 + ny, 1], [x0 - nx, y0 - ny, 1], [x1 - nx, y1 - ny, 1], -1, -1, 1, 1, col, al, 6, 0, 0, 1);
  }
  frame(st) {
    if (this.lost) { this.q = 0; return; }
    const gl = this.gl, P = this.pr, F = this.fb, A = this.tex.get(st.a) || this.tex.get(st.b) || this.tex.values().next().value; if (!A) { this.q = 0; return; }
    const B = this.tex.get(st.b) || A;
    const full = (pr, fb, tex, un) => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb ? fb.f : null); gl.viewport(0, 0, fb ? fb.w : this.cv.width, fb ? fb.h : this.cv.height); gl.useProgram(pr.p); gl.bindVertexArray(this.vaoF);
      tex.forEach((t, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(pr.u['ABC'[i]] ?? null, i); });
      for (const k in un) { const v = un[k], l = pr.u[k]; if (l === undefined) continue; Array.isArray(v) ? gl['uniform' + v.length + 'fv'](l, v) : gl.uniform1f(l, v); }
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    gl.disable(gl.BLEND);
    full(P.world, F.s, [A.t, B.t], { mixv: st.mix || 0, hzA: A.hz, hzB: B.hz, vp: st.vp, asp: this.w / this.h, time: st.time, play: st.play || 0, roll: st.roll || 0, beat: st.beat, energy: st.energy, vivid: st.vivid, nova: st.nova, slide: st.slide || 0, calm: st.calm ? 1 : 0, rays: this.scale > .6 ? 1 : 0, glow: st.glow, hit: [0, 0, st.hit || 0] });
    if (this.q) {
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.useProgram(P.quad.p); gl.uniform2f(P.quad.u.res, this.w, this.h); gl.uniform1f(P.quad.u.time, st.time % 1000);
      gl.bindVertexArray(this.vaoQ); gl.bindBuffer(gl.ARRAY_BUFFER, this.vb); gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.data.subarray(0, this.q * 4 * STRIDE)); gl.drawElements(gl.TRIANGLES, this.q * 6, gl.UNSIGNED_SHORT, 0); gl.disable(gl.BLEND); this.q = 0;
    }
    full(P.down, F.a, [F.s.t], { px: [1 / F.s.w, 1 / F.s.h], th: .74 });
    full(P.blur, F.b, [F.a.t], { px: [1 / F.a.w, 0] }); full(P.blur, F.a, [F.b.t], { px: [0, 1 / F.a.h] });
    full(P.down, F.c, [F.a.t], { px: [1 / F.a.w, 1 / F.a.h], th: -.5 });
    for (let i = 0; i < 2; i++) { full(P.blur, F.d, [F.c.t], { px: [(1 + i) / F.c.w, 0] }); full(P.blur, F.c, [F.d.t], { px: [0, (1 + i) / F.c.h] }); }
    full(P.comp, null, [F.s.t, F.a.t, F.c.t], { amt: .62 + .3 * st.nova, ab: st.calm ? 0 : (st.ab || 0), time: st.time % 10, dim: st.dim || 0, shake: st.calm ? [0, 0] : (st.shake || [0, 0]) });
  }
}
