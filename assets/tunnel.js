window.makeTunnel = (function(){
"use strict";
// ===== הגדרות – אפשר לשנות כאן =====
const LOOP = 36;                     // אורך הלופ בשניות (אם משנים – לשנות גם ב-render.mjs)
const LOGO_IN = 7, LOGO_OUT = 15.4;   // מתי הלוגו מגיע מהעומק ומתי הוא עף קדימה (שניות)
const LOGO_HEIGHT = 900;             // גובה הלוגו על המסך (מתוך 1080)
const TITLE = "";                    // כיתוב מתחת ללוגו. ריק = בלי כיתוב
const DATE = "";
const FLAMES = false;                // שמונה להבות
let LABELS = ["התו השמיני", "ראש בראש", "שלב ב׳", "ניגון", "קצב", "הרמוניה"];
// =====================================

const W = 1920, H = 1080, ASPECT = W/H, TAU = Math.PI * 2;
const cv = Object.assign(document.createElement("canvas"), {width:1920, height:1080});
const gl = cv.getContext("webgl", {antialias:false, preserveDrawingBuffer:false, alpha:false, premultipliedAlpha:true,
                                   powerPreference:"high-performance"});
const aniso = gl.getExtension("EXT_texture_filter_anisotropic");
gl.getExtension("OES_standard_derivatives");

function program(vs, fs){
  const p = gl.createProgram();
  for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    gl.attachShader(p, s);
  }
  gl.bindAttribLocation(p, 0, "a");
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  const loc = {};
  return {p, u:n => loc[n] ?? (loc[n] = gl.getUniformLocation(p, n))};
}

// ---------- המנהרה: קירות עם רשת ונקודות זוהרות, ואור בקצה ----------
const HALF = 7.5;          // חצי רוחב המנהרה
const STEP = 6;            // מרחק בין ריבוע לריבוע
const RINGS = 15;          // אחרי כמה ריבועים התבנית חוזרת
const PERIOD = STEP*RINGS; // 90
const TRAVEL = PERIOD*2;   // המרחק שהמצלמה עוברת בלופ אחד

const bg = program(
`attribute vec2 a; varying vec2 v; void main(){ v=a; gl_Position=vec4(a,0.,1.); }`,
`#extension GL_OES_standard_derivatives : enable
 precision highp float; varying vec2 v;
 uniform vec3 eye, rt, up, fw; uniform float tn, depth, ph;
 float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
 float noise(vec2 p, float per){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
   float x0=mod(i.x,per), x1=mod(i.x+1.,per);
   return mix(mix(hash(vec2(x0,i.y)),hash(vec2(x1,i.y)),f.x), mix(hash(vec2(x0,i.y+1.)),hash(vec2(x1,i.y+1.)),f.x), f.y); }
 float gridline(float x){ float w = fwidth(x); return (1.-smoothstep(0., w*1.6, abs(fract(x-.5)-.5))) * clamp(1.-w*2.,0.,1.); }
 void main(){
   vec3 dir = normalize(fw + rt*v.x*tn*1.7778 + up*v.y*tn);
   float tx = (sign(dir.x)*${HALF.toFixed(2)} - eye.x) / (abs(dir.x)<1e-4 ? 1e-4 : dir.x);
   float ty = (sign(dir.y)*${HALF.toFixed(2)} - eye.y) / (abs(dir.y)<1e-4 ? 1e-4 : dir.y);
   float t = min(tx, ty);
   vec3 hit = eye + dir*t;
   float side = tx < ty ? (dir.x<0. ? 0. : 1.) : (dir.y<0. ? 2. : 3.);
   float z = depth - hit.z;                       // מרחק לאורך המנהרה, מחזורי ב-90
   float w = tx < ty ? hit.y : hit.x;
   float fog = exp(-max(t,0.)*.030);
   vec3 col = mix(vec3(.006,.012,.085), vec3(.020,.055,.30), fog);
   // "יבשות" של נקודות זוהרות
   vec2 p = vec2(z, w + side*23.);
   float land = .55*noise(p*.1, 9.) + .28*noise(p*.2, 18.) + .17*noise(p*.4, 36.);
   land = smoothstep(.48,.64, land);
   vec2 id = floor(p/.25), q = fract(p/.25)-.5;
   id.x = mod(id.x, 360.);
   float d = smoothstep(.36,.08, length(q)) * step(.38, hash(id)) * (.35 + .65*hash(id+3.1));
   float spark = step(.986, hash(id+9.7)) * smoothstep(.5,.0,length(q)) * 2.2;
   float red = smoothstep(.52,.68, noise(p*.1 + vec2(0.,21.), 9.));
   col += mix(vec3(.10,.42,1.0), vec3(1.0,.07,.42), red) * land*(d*.9 + spark + .10) * fog * 1.15;
   // רשת: קו רוחבי בכל ריבוע, וקווים לאורך
   col += vec3(.16,.42,1.0) * (gridline(z/6.)*.55 + gridline(w/3.75)*.30) * fog;
   col += vec3(.08,.20,.70) * (gridline(z/1.5) + gridline(w/.9375)) * .045 * fog;
   // פינות זוהרות
   float corner = ${HALF.toFixed(2)} - abs(w);
   col += vec3(.30,.60,1.0) * exp(-corner*5.) * .55 * fog;
   // פעימות אור שרצות לעומק
   col += vec3(.10,.35,.95) * pow(.5+.5*sin(z*.2094 - ph*6.), 14.) * .20 * fog;
   // אור בקצה המנהרה
   float c = dot(dir, vec3(0.,0.,-1.));
   col += vec3(.10,.34,1.0) * pow(max(c,0.), 90.) * .75 + vec3(.75,.88,1.) * pow(max(c,0.), 900.) * .55;
   col *= 1. - .30*dot(v*vec2(.62,.75), v*vec2(.62,.75));
   col += (hash(gl_FragCoord.xy)-.5)/255.;
   gl_FragColor = vec4(col,1.);
 }`);

// ---------- מסכים ----------
const panel = program(
`attribute vec2 a; uniform mat4 mvp; varying vec2 v; void main(){ v=a; gl_Position=mvp*vec4(a,0.,1.); }`,
`precision highp float; varying vec2 v; uniform sampler2D tex; uniform float alpha, mode, shine;
 void main(){
   vec2 uv = vec2(v.x*.5+.5, .5-v.y*.5);
   if (mode > .5) { gl_FragColor = texture2D(tex, uv) * alpha; return; }
   vec3 c = texture2D(tex, uv).rgb;
   c = mix(c, c*vec3(.82,.90,1.12), .12);
   c += vec3(.55,.75,1.) * pow(max(0., sin(v.x*1.1 + v.y*.75 - shine)), 30.) * .22;
   float edge = max(smoothstep(.975,.995,abs(v.x)), smoothstep(.955,.990,abs(v.y)));
   c = mix(c, vec3(.75,.88,1.), edge*.85);
   gl_FragColor = vec4(c, 1.) * alpha;
 }`);

// ---------- אורות (חיבור אור) ----------
const glow = program(
`attribute vec2 a; uniform mat4 mvp; varying vec2 v; void main(){ v=a; gl_Position=mvp*vec4(a,0.,1.); }`,
`precision highp float; varying vec2 v; uniform vec3 color; uniform float kind, power;
 void main(){
   float k, e = max(abs(v.x), abs(v.y));
   if (kind < .5) {            // פס אור
     k = (exp(-v.y*v.y*14.)*.55 + exp(-v.y*v.y*500.)*1.1) * pow(max(0., 1.-v.x*v.x), 1.6);
   } else if (kind < 1.5) {    // נקודה
     k = exp(-dot(v,v)*7.);
   } else if (kind < 2.5) {    // ריבוע זכוכית
     k = (.30 + .70*smoothstep(.84,.96,e)) * (1.-step(.999,e));
   } else if (kind < 3.5) {    // מסגרת ריבועית זוהרת
     float d = e - .955;
     k = exp(-d*d*38000.)*1.15 + exp(-d*d*900.)*.30;
     float d2 = e - .905;
     k += exp(-d2*d2*90000.)*.35;
   } else {                    // זוויות בלבד
     float d = e - .955;
     k = (exp(-d*d*9000.) + exp(-d*d*600.)*.3) * smoothstep(.60,.64, min(abs(v.x), abs(v.y)));
   }
   gl_FragColor = vec4(color*k*power, 0.);
 }`);

// ---------- שכבות שטוחות: לוגו, כיתוב, להבות ----------
const flat = program(
`attribute vec2 a; uniform vec4 rect; uniform float rot; varying vec2 uv;
 void main(){
   uv = vec2(a.x*.5+.5, .5-a.y*.5);
   float c=cos(rot), s=sin(rot);
   vec2 o = a*rect.zw*.5; o = vec2(o.x*c-o.y*s, o.x*s+o.y*c);
   vec2 px = rect.xy + vec2(o.x, -o.y);
   gl_Position = vec4(px.x/960.-1., 1.-px.y/540., 0., 1.);
 }`,
`precision highp float; varying vec2 uv; uniform sampler2D tex; uniform float alpha, sweep;
 void main(){
   vec4 c = texture2D(tex, uv);
   float band = exp(-pow((uv.x + (uv.y-.5)*.25 - sweep)*14., 2.));
   c.rgb += vec3(1.,.93,.75) * band * smoothstep(.40,.80, c.r) * c.a * .55;
   gl_FragColor = c * alpha;
 }`);

const quad = gl.createBuffer();
gl.bindBuffer(gl.ARRAY_BUFFER, quad);
gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1, 1,-1, -1,1, 1,1]), gl.STATIC_DRAW);
gl.enableVertexAttribArray(0);
gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

function texture(source, mip){
  const t = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, t);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
  if (mip) {
    gl.generateMipmap(gl.TEXTURE_2D);
    if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 8);
  }
  return t;
}
function canvas(w, h){ const c = document.createElement("canvas"); c.width = w; c.height = h; return [c, c.getContext("2d")]; }
const rnd = n => { const s = Math.sin(n*127.1 + 311.7)*43758.5453; return s - Math.floor(s); };
const frac = v => v - Math.floor(v);
const mod = (v, m) => ((v % m) + m) % m;
const clamp = (v, a=0, b=1) => Math.max(a, Math.min(b, v));
const smooth = (a, b, v) => { const t = clamp((v-a)/(b-a)); return t*t*(3-2*t); };

function eighthNote(x, cx, cy, s, fill){
  x.save(); x.translate(cx, cy); x.scale(s/100, s/100); x.fillStyle = fill;
  x.beginPath(); x.ellipse(-14, 32, 21, 15, -.42, 0, TAU); x.fill();
  x.fillRect(1, -48, 7, 78);
  x.beginPath(); x.moveTo(7, -48);
  x.bezierCurveTo(12, -26, 42, -22, 36, 8);
  x.bezierCurveTo(33, -10, 20, -16, 7, -20);
  x.closePath(); x.fill(); x.restore();
}

// ---------- תמונות לדוגמה (16:9) ----------
function sampleImage(i){
  const [c, x] = canvas(1280, 720);
  const sets = [["#2f6bd8","#0a1450"], ["#c2306c","#2a0b3c"], ["#1597b8","#062348"], ["#6a4bd6","#150c48"]];
  const [c1, c2] = sets[i % 4];
  const g = x.createLinearGradient(0, 0, 1280, 720);
  g.addColorStop(0, c1); g.addColorStop(1, c2);
  x.fillStyle = g; x.fillRect(0, 0, 1280, 720);
  for (let k = 0; k < 46; k++) {
    const r = 12 + rnd(i*91+k)*60, px = rnd(i*37+k+300)*1280, py = rnd(i*53+k+700)*720;
    const q = x.createRadialGradient(px, py, 0, px, py, r);
    q.addColorStop(0, "rgba(255,255,255,.22)"); q.addColorStop(1, "rgba(255,255,255,0)");
    x.fillStyle = q; x.fillRect(px-r, py-r, 2*r, 2*r);
  }
  x.fillStyle = "rgba(255,255,255,.20)";
  for (let k = 0; k < 40; k++) {
    const h = 40 + 190*Math.abs(Math.sin(k*.53 + i)*Math.cos(k*.19 + i*2));
    x.fillRect(20 + k*31.5, 720-h, 22, h);
  }
  x.shadowColor = "rgba(0,0,0,.45)"; x.shadowBlur = 24; x.shadowOffsetY = 10;
  const kind = i % 4, white = "#f4f8ff";
  if (kind === 0) eighthNote(x, 640, 300, 360, white);
  if (kind === 1) {
    x.fillStyle = white;
    for (let k = 0; k < 9; k++) x.fillRect(325 + k*71, 165, 66, 290);
    x.shadowColor = "transparent"; x.fillStyle = "#0b1130";
    for (const k of [0,1,3,4,5,7]) x.fillRect(325 + k*71 + 48, 165, 40, 175);
  }
  if (kind === 2) {
    x.fillStyle = white; x.beginPath(); x.roundRect(570, 120, 140, 230, 70); x.fill();
    x.strokeStyle = white; x.lineWidth = 22; x.lineCap = "round";
    x.beginPath(); x.arc(640, 275, 118, 0, Math.PI); x.stroke();
    x.beginPath(); x.moveTo(640, 393); x.lineTo(640, 465); x.moveTo(570, 468); x.lineTo(710, 468); x.stroke();
  }
  if (kind === 3) { eighthNote(x, 520, 320, 260, white); eighthNote(x, 760, 270, 300, white); }
  x.shadowColor = "transparent";
  return c;
}
function screenTexture(img){
  const [c, x] = canvas(1024, 512);
  let sw = img.width, sh = img.width*9/16;
  if (sh > img.height) { sh = img.height; sw = sh*16/9; }
  x.imageSmoothingQuality = "high";
  x.drawImage(img, (img.width-sw)/2, (img.height-sh)*.35, sw, sh, 0, 0, 1024, 512);
  return texture(c, true);
}
let offset = 0;
const seen = new Set();
function note(cam, model, tex, alpha){
  const n = photos.indexOf(tex);
  if (n < 0 || alpha < .5) return;
  const m = mul(cam.pv, model), w = m[15];
  if (w <= 0) return;
  const x = m[12]/w, y = m[13]/w;
  const wide = Math.hypot(m[0], m[1]*9/16)/w;        // חצי רוחב ביחידות מסך
  if (Math.abs(x) < .85 && Math.abs(y) < .85 && wide > .11) seen.add(n);
}
let photos = [];
// תמונות קבועות (img) נשמרות מוכנות; כרטיסי כיתוב (canvas) נוצרים בכל פעם מחדש
const kept = new Map(), made = new Map();
const keep = im => kept.get(im) || kept.set(im, screenTexture(im)).get(im);
function usePhotos(images){
  if (!images.length) return;
  const old = [...made.values()];
  made.clear();             // אותה תמונה בכמה מסגרות = אותה טקסטורה
  photos = images.map(im => im instanceof HTMLImageElement ? keep(im) : made.get(im) || made.set(im, screenTexture(im)).get(im));
  old.forEach(t => gl.deleteTexture(t));
}
// הכנה מראש, תמונה אחת בכל פריים, כדי שהמסך לא ייתקע
async function preload(images){
  for (const im of images) { keep(im); await new Promise(r => requestAnimationFrame(r)); }
}
function size(w, h){ if (cv.width !== w) { cv.width = w; cv.height = h; } }

function wordLayer(text){
  const [c, x] = canvas(1024, 160);
  x.direction = "rtl"; x.textAlign = "center"; x.textBaseline = "middle";
  x.font = "300 96px 'Segoe UI', Arial";
  x.shadowColor = "rgba(80,160,255,.9)"; x.shadowBlur = 16;
  x.fillStyle = "rgba(220,236,255,.92)"; x.fillText(text, 512, 74);
  x.shadowBlur = 0; x.fillStyle = "rgba(220,236,255,.55)"; x.fillRect(262, 140, 500, 2);
  return c;
}

// ---------- הלוגו: הזהב נשאר אטום, הרקע הכחול נעשה שקוף-למחצה ודוהה בשוליים ----------
async function logoLayer(){
  const img = new Image();
  img.src = window.LOGO_DATA;
  await img.decode();
  const [c, x] = canvas(img.width, img.height);
  x.drawImage(img, 0, 0);
  const data = x.getImageData(0, 0, c.width, c.height), d = data.data;
  const cw = c.width, ch = c.height, alpha = new Float32Array(cw*ch);
  for (let py = 0; py < ch; py++) for (let px = 0; px < cw; px++) {
    const n = py*cw + px, i = n*4, r = d[i], g = d[i+1], b = d[i+2];
    const gold = smooth(12, 55, r - b) * smooth(45, 90, r);       // זהב וקרם
    const white = smooth(150, 220, Math.min(r, g, b));            // ניצוצות
    const far = Math.pow(Math.pow(Math.abs(px/cw - .49)/.49, 3) + Math.pow(Math.abs(py/ch - .52)/.47, 3), 1/3);
    const halo = .62 * (1 - smooth(.55, 1.0, far));               // הרקע שסביב הציור
    const edge = smooth(0, .04, Math.min(px, py, cw-1-px, ch-1-py) / cw);
    alpha[n] = Math.max(gold, white, halo) * edge;
  }
  // פנים הסרט הכהה (בתחתית): ממלאים בין קו הזהב העליון לתחתון, כדי שהכיתוב יישאר קריא
  for (let px = Math.round(.19*cw); px < .80*cw; px++) {
    let top = -1, bottom = -1;
    for (let py = Math.round(.68*ch); py < .875*ch; py++) {
      const i = (py*cw + px)*4;
      if (d[i] - d[i+2] > 45 && d[i] > 90) { if (top < 0) top = py; bottom = py; }
    }
    if (bottom - top > .06*ch)
      for (let py = top; py <= bottom; py++) alpha[py*cw + px] = Math.max(alpha[py*cw + px], .97);
  }
  for (let n = 0; n < alpha.length; n++) d[n*4+3] = Math.round(255*alpha[n]);
  x.putImageData(data, 0, 0);
  return {tex: texture(c, false), aspect: c.width / c.height};
}
function softDisc(){
  const [c, x] = canvas(256, 256);
  const g = x.createRadialGradient(128, 128, 0, 128, 128, 128);
  g.addColorStop(0, "rgba(1,6,30,.90)"); g.addColorStop(.55, "rgba(1,6,30,.72)"); g.addColorStop(1, "rgba(1,6,30,0)");
  x.fillStyle = g; x.fillRect(0, 0, 256, 256);
  return c;
}
function captionLayer(){
  const [c, x] = canvas(W, 200);
  x.direction = "rtl"; x.textAlign = "center";
  x.shadowColor = "rgba(0,0,30,.95)"; x.shadowBlur = 14;
  x.fillStyle = "#f4f8ff"; x.font = "bold 66px David, serif"; x.fillText(TITLE, W/2, 80);
  x.fillStyle = "#ffe3a1"; x.font = "bold 52px David, serif"; x.fillText(DATE, W/2, 150);
  return c;
}
function flameSprite(){
  const [c, x] = canvas(64, 128);
  const halo = x.createRadialGradient(32, 80, 0, 32, 80, 32);
  halo.addColorStop(0, "rgba(255,170,40,.55)"); halo.addColorStop(1, "rgba(255,140,20,0)");
  x.fillStyle = halo; x.fillRect(0, 48, 64, 64);
  const drop = (s, color) => {
    x.fillStyle = color; x.beginPath(); x.moveTo(32, 96 - 74*s);
    x.bezierCurveTo(32+6*s, 96-48*s, 32+19*s, 96-36*s, 32+16*s, 96-16*s);
    x.bezierCurveTo(32+13*s, 96+4*s, 32-13*s, 96+4*s, 32-16*s, 96-16*s);
    x.bezierCurveTo(32-19*s, 96-36*s, 32-6*s, 96-48*s, 32, 96-74*s);
    x.fill();
  };
  drop(1, "#ff9d1c"); drop(.68, "#ffd34a"); drop(.36, "#fff8dc");
  return c;
}
let logo, discTex, captionTex, flameTex, wordTex = [];

// ---------- מטריצות ----------
function mul(a, b){
  const o = new Float32Array(16);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++)
    o[c*4+r] = a[r]*b[c*4] + a[4+r]*b[c*4+1] + a[8+r]*b[c*4+2] + a[12+r]*b[c*4+3];
  return o;
}
const chain = (...m) => m.reduce(mul);
const move = (x,y,z) => new Float32Array([1,0,0,0, 0,1,0,0, 0,0,1,0, x,y,z,1]);
const rotX = a => new Float32Array([1,0,0,0, 0,Math.cos(a),Math.sin(a),0, 0,-Math.sin(a),Math.cos(a),0, 0,0,0,1]);
const rotY = a => new Float32Array([Math.cos(a),0,-Math.sin(a),0, 0,1,0,0, Math.sin(a),0,Math.cos(a),0, 0,0,0,1]);
const rotZ = a => new Float32Array([Math.cos(a),Math.sin(a),0,0, -Math.sin(a),Math.cos(a),0,0, 0,0,1,0, 0,0,0,1]);
const scale = (x,y) => new Float32Array([x,0,0,0, 0,y,0,0, 0,0,1,0, 0,0,0,1]);
function perspective(fov, n, f){
  const t = 1/Math.tan(fov/2);
  return new Float32Array([t/ASPECT,0,0,0, 0,t,0,0, 0,0,(f+n)/(n-f),-1, 0,0,2*f*n/(n-f),0]);
}
const dot = (a,b) => a[0]*b[0] + a[1]*b[1] + a[2]*b[2];
const cross = (a,b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
const norm = a => { const l = Math.hypot(...a); return a.map(v => v/l); };

// ---------- טיסה פנימה ----------
const FOV = 66*Math.PI/180;
// כמה התקדמנו: קצב משתנה (תאוצה והאטה 6 פעמים בלופ), ובסוף הלופ בדיוק פעמיים התבנית
const travel = u => TRAVEL*u + TRAVEL/(TAU*6)*.55*Math.sin(TAU*6*u);
// המסלול מתפתל בעדינות; מסכי הכניסה ממוקמים בדיוק עליו
const pathX = s => 1.5*Math.sin(TAU*s/PERIOD);
const pathY = s => 0.9*Math.sin(TAU*2*s/PERIOD);
function camera(u){
  const s = mod(travel(u), PERIOD);
  const eye = [pathX(s), pathY(s), 0];
  const target = [pathX(s+14)*.8 + eye[0]*.2, pathY(s+14)*.8 + eye[1]*.2, -14];
  const fw = norm(target.map((v,i) => v - eye[i]));
  const r0 = norm(cross(fw, [0,1,0])), u0 = cross(r0, fw);
  const roll = .16*Math.sin(TAU*u*2) + .05*Math.sin(TAU*u*5);
  const c = Math.cos(roll), sn = Math.sin(roll);
  const rt = r0.map((v,i) => v*c + u0[i]*sn), up = u0.map((v,i) => v*c - r0[i]*sn);
  const view = new Float32Array([rt[0],up[0],-fw[0],0, rt[1],up[1],-fw[1],0, rt[2],up[2],-fw[2],0,
                                 -dot(rt,eye), -dot(up,eye), dot(fw,eye), 1]);
  return {s, eye, rt, up, fw, pv: mul(perspective(FOV, .15, 220), view)};
}

// ---------- ציור ----------
function drawPanel(cam, model, tex, alpha, mode, shine=0){
  if (alpha <= .004) return;
  if (!mode) note(cam, model, tex, alpha);
  gl.useProgram(panel.p);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.uniformMatrix4fv(panel.u("mvp"), false, mul(cam.pv, model));
  gl.uniform1f(panel.u("alpha"), alpha);
  gl.uniform1f(panel.u("mode"), mode);
  gl.uniform1f(panel.u("shine"), shine);
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
}
function drawGlow(cam, model, color, kind, power){
  if (power <= .004) return;
  gl.useProgram(glow.p);
  gl.blendFunc(gl.ONE, gl.ONE);
  gl.uniformMatrix4fv(glow.u("mvp"), false, mul(cam.pv, model));
  gl.uniform3fv(glow.u("color"), color);
  gl.uniform1f(glow.u("kind"), kind);
  gl.uniform1f(glow.u("power"), power);
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
}
function sprite(tex, x, y, w, h, alpha, sweep=-1, add=false){
  gl.useProgram(flat.p);
  gl.blendFunc(gl.ONE, add ? gl.ONE : gl.ONE_MINUS_SRC_ALPHA);
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.uniform4f(flat.u("rect"), x, y, w, h);
  gl.uniform1f(flat.u("alpha"), alpha);
  gl.uniform1f(flat.u("rot"), 0);
  gl.uniform1f(flat.u("sweep"), sweep);
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
}

const BLUE = [.16,.52,1.0], ICE = [.55,.80,1.0], PINK = [1.0,.12,.45], GOLD = [1.0,.70,.28];
const AHEAD = 22;   // כמה ריבועים רואים קדימה

// הכול מחזורי לפי LOOP, ולכן הסוף מתחבר להתחלה
function render(time, local, withLogo){
  const t = mod(time, LOOP), u = t/LOOP, ph = u*TAU;
  const cam = camera(u);
  gl.viewport(0, 0, cv.width, cv.height);
  gl.disable(gl.BLEND);
  gl.useProgram(bg.p);
  gl.uniform3fv(bg.u("eye"), cam.eye); gl.uniform3fv(bg.u("rt"), cam.rt);
  gl.uniform3fv(bg.u("up"), cam.up);   gl.uniform3fv(bg.u("fw"), cam.fw);
  gl.uniform1f(bg.u("tn"), Math.tan(FOV/2));
  gl.uniform1f(bg.u("depth"), cam.s);
  gl.uniform1f(bg.u("ph"), ph);
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  gl.enable(gl.BLEND);

  // כמה הלוגו נוכח כרגע (0..1) – משמש גם לעמעום מסכי הכניסה
  const present = withLogo ? smooth(LOGO_IN - 1.5, LOGO_IN + 1, local) * (1 - smooth(LOGO_OUT, LOGO_OUT + 1.2, local)) : 0;

  const first = Math.floor(cam.s/STEP);
  for (let j = first + AHEAD; j >= first - 1; j--) {      // מהרחוק לקרוב
    const k = mod(j, RINGS);
    const d = j*STEP - cam.s;                              // מרחק מהמצלמה אל הריבוע
    const fade = Math.exp(-Math.max(d,0)*.018) * (1 - smooth(AHEAD*STEP*.75, AHEAD*STEP, d));
    const twist = .30*Math.sin(TAU*k/RINGS) + .10*Math.sin(TAU*3*k/RINGS);

    // --- מסכים על הקירות, באמצע הדרך לריבוע הבא ---
    const dm = d + STEP*.5, zm = -dm;
    if (dm > -1) {
      const wallFade = Math.exp(-Math.max(dm,0)*.020) * smooth(-1, 2.5, dm) * (1 - smooth(AHEAD*STEP*.75, AHEAD*STEP, dm));
      const lift = .9*Math.sin(TAU*k/RINGS*4);
      const list = k % 2 === 0
        ? [chain(move(-HALF+1.0, lift, zm), rotY( 1.05)), chain(move(HALF-1.0, -lift, zm), rotY(-1.05))]
        : [chain(move(lift*1.6, -HALF+1.0, zm), rotX(-1.05)), chain(move(-lift*1.6, HALF-1.0, zm), rotX(1.05))];
      list.forEach((m, n) => {
        const body = mul(m, scale(2.5, 1.406));
        drawPanel(cam, body, photos[mod(k*2 + n + offset, photos.length)], wallFade, 0, ph*8 + k + n*2);
        drawGlow(cam, mul(m, scale(2.85, 1.72)), ICE, 4, .75*wallFade);
      });
      if (k % 3 === 1)
        drawPanel(cam, chain(move(k % 2 ? 4.4 : -4.4, k % 4 < 2 ? -3.1 : 3.1, zm + 1.5), scale(2.0, .3125)),
                  wordTex[mod(k, wordTex.length)], .80*wallFade, 1);
    }

    // --- ריבועים שצפים בחלל ---
    for (let q = 0; q < 7; q++) {
      const n = k*13 + q*7;
      const dq = d + rnd(n)*STEP;
      if (dq < -.5) continue;
      const ang = rnd(n+1)*TAU, r = 2.6 + rnd(n+2)*4.2;
      const size = .10 + Math.pow(rnd(n+3), 2)*.55;
      const spin = rnd(n+4)*TAU + ph*(rnd(n+5) < .5 ? 2 : -2);
      const f = Math.exp(-Math.max(dq,0)*.025) * smooth(-.5, 3, dq);
      drawGlow(cam, chain(move(Math.cos(ang)*r, Math.sin(ang)*r, -dq), rotZ(spin), rotY(.5*Math.sin(spin)), scale(size, size)),
               q === 0 ? PINK : q === 1 ? GOLD : ICE, q % 3 === 0 ? 3 : 2, (q % 3 === 0 ? .9 : .22)*f);
    }
    for (let q = 0; q < 12; q++) {                          // חלקיקי אור
      const n = k*31 + q*3 + 500;
      const dq = d + rnd(n)*STEP;
      if (dq < 0) continue;
      const ang = rnd(n+1)*TAU, r = 1.8 + rnd(n+2)*5.5, size = .03 + rnd(n+3)*.06;
      drawGlow(cam, chain(move(Math.cos(ang)*r, Math.sin(ang)*r, -dq), scale(size, size*(1 + 5*rnd(n+4)))),
               rnd(n+5) > .8 ? PINK : ICE, 1, .85*Math.exp(-dq*.02)*smooth(0, 3, dq));
    }
    // פסי אור לאורך המנהרה
    if (k % 2 === 0) {
      const ang = rnd(k+60)*TAU, r = 6.2;
      drawGlow(cam, chain(move(Math.cos(ang)*r, Math.sin(ang)*r, -d - 3), rotZ(ang), rotY(TAU/4), scale(5.5, .16)),
               k % 4 === 0 ? PINK : BLUE, 0, .9*fade);
    }

    if (d < .05) continue;
    // --- הריבוע (השער) שנכנסים דרכו ---
    const near = smooth(.05, 2.5, d);
    const pulse = .65 + .35*Math.pow(.5 + .5*Math.sin(TAU*k/5 - ph*12), 3);
    const color = k % 5 === 0 ? PINK : k % 5 === 3 ? GOLD : k % 2 ? ICE : BLUE;
    drawGlow(cam, chain(move(0,0,-d), rotZ(twist), scale(6.9, 6.9)), color, 3, 1.05*pulse*fade*near);
    drawGlow(cam, chain(move(0,0,-d - 2), rotZ(-twist*1.7), scale(5.4, 5.4)), BLUE, 4, .60*fade*near);
    drawGlow(cam, chain(move(0,0,-d - 4), rotZ(twist*2.4 + TAU/8), scale(4.3, 4.3)), ICE, 3, .16*fade*near);

    // --- מסך כניסה: מתקרבים אליו ועוברים דרכו ---
    if (k % 3 === 2) {
      const s = j*STEP;
      const model = chain(move(pathX(s), pathY(s), -d), rotZ(twist*.35), scale(3.5, 1.97));
      const seen = smooth(1.2, 9, d) * (1 - smooth(55, 80, d)) * (1 - present);
      drawPanel(cam, model, photos[mod((k - 2)/3 + 30 + offset, photos.length)], .97*seen, 0, ph*5 + k);
      drawGlow(cam, mul(model, scale(1.14, 1.20)), ICE, 3, .9*seen);
      // ריבועים מתרחבים ברגע הכניסה
      const burst = smooth(0, 2, d) * (1 - smooth(2, 9, d)) * (1 - present);
      for (let q = 0; q < 3; q++)
        drawGlow(cam, mul(model, scale(1.25 + q*.28, 1.35 + q*.36)), q % 2 ? PINK : ICE, 3, burst*(.8 - q*.2));
    }
  }

  // ---------- הלוגו: מגיע מהעומק, שוהה, ועף קדימה ----------
  if (present > 0) {
    const arrive = clamp((local - LOGO_IN)/3.2);
    const ease = 1 - Math.pow(1 - arrive, 3);
    const leave = smooth(LOGO_OUT, LOGO_OUT + 1.2, local);
    const grow = (.10 + .90*ease) * (1 + .05*smooth(LOGO_IN + 3, LOGO_OUT, local)) * (1 + 2.6*leave*leave);
    const shown = smooth(LOGO_IN, LOGO_IN + .8, local) * (1 - leave);
    const caption = TITLE || DATE;
    const h = LOGO_HEIGHT*grow, w = h*logo.aspect, cy = H/2 - (caption ? 70 : FLAMES ? 28 : 0);
    sprite(discTex, W/2, cy, w*1.55, h*1.30, present*.92);
    // ריבועים שרצים לאחור סביב הלוגו
    for (let q = 0; q < 5; q++) {
      const p = frac(u*18 + q/5);
      const size = 2.2 + 9*p*p;
      drawGlow(cam, chain(move(cam.eye[0] + cam.fw[0]*14, cam.eye[1] + cam.fw[1]*14, cam.fw[2]*14), rotZ(p*.5), scale(size*1.15, size)),
               q % 2 ? GOLD : BLUE, 3, present*.45*Math.sin(p*Math.PI));
    }
    if (shown > 0) {
      sprite(logo.tex, W/2, cy, w, h, shown, -.3 + frac(u*12)*2.4);
      if (caption) sprite(captionTex, W/2, cy + h/2 + 55, W, 200, shown*smooth(.8, 1, arrive));
    }
  }
}


const ready = document.fonts.ready.then(async () => {
  const img = new Image(); img.src = window.VOTE_LOGO; await img.decode();   // הלוגו כבר עם רקע שקוף
  logo = {tex: texture(img, false), aspect: img.width / img.height};
  discTex = texture(softDisc()); captionTex = texture(captionLayer());
  wordTex = LABELS.map(w => texture(wordLayer(w)));
});
return {
  canvas: cv, gl, ready, seen,
  preload, size,
  setImages(images){ usePhotos(images); },
  setLabels(list){ if (String(list) === String(LABELS) && wordTex.length) return; LABELS = list; wordTex.forEach(t => gl.deleteTexture(t)); wordTex = LABELS.map(w => texture(wordLayer(w))); },
  refresh(i, source){ if (!photos[i]) return; gl.bindTexture(gl.TEXTURE_2D, photos[i]);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source); gl.generateMipmap(gl.TEXTURE_2D); },
  draw(time, off, local, withLogo){ offset = off; render(time, local, withLogo); }
};
});
