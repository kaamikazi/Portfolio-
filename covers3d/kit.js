/* The building kit for the 3D covers, on top of Three.js: sky, light and fog shared by everything in a scene, plus
   grass, trees, cloth, water, stone, smoke, falling things and a soft glow over the finished picture. Units are metres. */
import * as T from './three.module.min.js';
T.ColorManagement.enabled = false; // colours are picked as they should look on screen
export { T };
export const TAU = Math.PI * 2, clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v, mix = (a, b, k) => a + (b - a) * k, sm = (a, b, v) => { v = clamp((v - a) / (b - a)); return v * v * (3 - 2 * v); };
export const rng = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const h2 = (x, y) => { const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return n - Math.floor(n); };
export const vn = (x, y) => { const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v); return mix(mix(h2(i, j), h2(i + 1, j), a), mix(h2(i, j + 1), h2(i + 1, j + 1), a), b); };
export const fbm = (x, y, o = 5) => { let v = 0, a = .5; for (let i = 0; i < o; i++) { v += a * vn(x, y); x = x * 2.03 + 17.1; y = y * 2.03 + 9.7; a *= .5; } return v; };
const rgb = h => { const n = parseInt(h, 16); return [(n >> 16) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; }, col = h => new T.Color(...rgb(h)), v3 = a => new T.Vector3(...a);

// ---------- shader pieces shared by every material ----------
const NOISE = `
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f*=f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+1.),f.x),f.y);}
float fbm(vec2 p){float v=0.,a=.5;for(int i=0;i<4;i++){v+=a*vn(p);p=p*2.03+17.1;a*=.5;}return v;}`;
const LIGHT = `
uniform float time,flash;uniform vec3 sunD,sunC,fogA,fogB,ambT,ambB,lampC;uniform vec4 fogP,lamps[4];
vec3 fogged(vec3 c,vec3 p){vec3 v=p-cameraPosition;float d=length(v);v/=d;float f=(1.-exp(-d*fogP.x))*exp(-max(0.,p.y-fogP.z)*fogP.y);return mix(c,mix(fogA,fogB,pow(max(0.,dot(v,sunD)),fogP.w))*(1.+flash*.6),clamp(f,0.,1.));}
vec3 lamplight(vec3 p,vec3 n){vec3 s=vec3(0);for(int i=0;i<4;i++){vec3 v=lamps[i].xyz-p;float d=length(v);s+=lampC*(.35+.65*max(0.,dot(n,v/max(d,.001))))*pow(max(0.,1.-d/max(lamps[i].w,.001)),2.)*step(.01,lamps[i].w);}return s;}`;
const SKY = `
uniform vec3 skyT,skyM,cloudL,cloudD,discC;uniform vec4 skyP,cloudP;
vec3 skyCol(vec3 d,float full){
  float y=max(d.y,0.),s=max(0.,dot(d,sunD));vec3 c=mix(skyM,skyT,smoothstep(.1,.46,y));c=mix(fogA,c,smoothstep(-.01,.17,y));
  c=mix(c,fogB,clamp(pow(s,fogP.w)*.85*(1.-y*.8),0.,1.))+discC*pow(s,60.)*skyP.w;
  if(skyP.z>0.){vec2 q=vec2(atan(d.x,-d.z),d.y)*95.;vec2 i=floor(q),f=fract(q)-.5;float h=h21(i),r=h21(i+7.7);f-=(vec2(r,fract(r*17.))-.5)*.6;c+=skyP.z*step(.86,h)*smoothstep(.17*(.3+r),0.,length(f))*(.55+.45*sin(time*(1.+r*2.)+h*90.))*smoothstep(.02,.2,y)*vec3(.95,.95,1.1);}
  float a=acos(clamp(dot(d,sunD),-1.,1.)),m=smoothstep(skyP.x+.0025,skyP.x-.001,a);
  if(skyP.x>0.){vec3 u=normalize(cross(vec3(0,1,0),sunD));vec2 e=vec2(dot(d,u),d.y-sunD.y)/skyP.x;float t=mix(1.,.72+.5*fbm(e*2.1+4.),skyP.y);c=mix(c,discC*t*(1.12-.12*a/skyP.x),m);}
  vec2 q=d.xz/(y+.16)*cloudP.z+vec2(time*cloudP.w,0.);float n=fbm(q+fbm(q*.6+3.)*1.3),k=smoothstep(cloudP.x,cloudP.x+cloudP.y,n)*smoothstep(.0,.13,d.y)*full;
  float l=clamp(.5+(n-fbm(q+sunD.xz*.35+fbm(q*.6+3.)*1.3))*3.2+pow(s,6.)*.35,0.,1.);return mix(c,mix(cloudD,cloudL,l)*(1.+flash*1.4),k*(1.-m*.55))*(1.+flash*.5);
}`;

const SOLID_V = `${NOISE}
attribute vec3 color,ex;varying vec3 wp,lp,vN,vC,vE;uniform float time;
#ifdef CLOTH
uniform vec3 flow;uniform vec4 cl;
#endif
void main(){vec3 p=position,n=normal;
#ifdef CLOTH
  float v=-p.y,s=p.x;vec3 L=flow*v+vec3(0,-1,0)*cl.x*v*(1.-v*.35);vec3 sd=normalize(cross(flow+vec3(0,-.3,.001),vec3(0,1,0)+vec3(.001)));
  float w=sin(v*6.-time*cl.z+s*2.3+cl.w)*.6+sin(v*11.-time*cl.z*1.7+s*5.+cl.w)*.25;p=vec3(s*(1.+v*.45),0,0)*vec3(cl.y>9.?0.:1.)+(cl.y>9.?vec3(0,s*(1.+v*.3),0):vec3(0))+L+(sd*w+vec3(0,w*.35,0))*mod(cl.y,10.)*v;p.z+=.03*sin(s*22.+v*2.)*v;n=vec3(0,0,1);
#endif
  vec4 q=vec4(p,1.);
#ifdef USE_INSTANCING
  q=instanceMatrix*q;n=mat3(instanceMatrix)*n;
#endif
  lp=q.xyz;q=modelMatrix*q;wp=q.xyz;vN=normalize(mat3(modelMatrix)*n);vC=color;vE=ex;gl_Position=projectionMatrix*viewMatrix*q;}`;
const SOLID_F = `${NOISE}${LIGHT}
varying vec3 wp,lp,vN,vC,vE;uniform float rimK,crack;
void main(){
  vec3 V=normalize(cameraPosition-wp),F=normalize(cross(dFdx(wp),dFdy(wp)));
#ifdef FLAT
  vec3 N=F;
#else
  vec3 N=normalize(vN);if(dot(N,F)<0.&&!gl_FrontFacing)N=-N;
#endif
  vec3 c=vC;float m=vE.x,sc=vE.z;vec2 u=abs(vN.y)>.75?lp.xz:abs(vN.x)>abs(vN.z)?lp.zy:lp.xy;u/=sc;float far=clamp(fwidth(u.y)*3.,0.,1.);
  if(m>.5&&m<1.5){float row=floor(u.y*2.4);vec2 b=vec2(u.x*1.3+mod(row,2.)*.5,u.y*2.4),f=fract(b);float t=h21(floor(b)+3.),e=smoothstep(0.,.07,f.x)*smoothstep(0.,.11,f.y);c*=mix(1.,(.68+.55*t)*mix(.5,1.,e),1.-far)*(.7+.6*fbm(u*.9));}
  else if(m>1.5&&m<2.5)c*=.45+1.1*fbm(vec2(u.x*7.,u.y*1.1));
  else if(m>2.5&&m<3.5){float row=floor(u.y*4.);vec2 f=fract(vec2(u.x*3.+mod(row,2.)*.5,u.y*4.));c*=mix(1.,(.75+.45*h21(vec2(floor(u.x*3.+mod(row,2.)*.5),row)))*mix(.55,1.,smoothstep(0.,.3,f.y)),1.-far);}
  else c*=.8+.4*fbm(lp.xz*1.7/sc+lp.y*1.3/sc);
  float nl=dot(N,sunD),d=smoothstep(-.2,1.,nl),k=max(0.,dot(-V,sunD));
  vec3 o=c*(mix(ambB,ambT,N.y*.5+.5)*(1.+flash*1.5)+sunC*d+lamplight(wp,N));o+=sunC*pow(1.-max(0.,dot(N,V)),3.)*(.12+k*k)*rimK;
  if(m>3.5){float n=abs(fbm(lp.xy*crack+lp.z*crack*.4)-.5)+abs(fbm(lp.zy*crack*2.3+9.)-.5)*.25;o+=vec3(2.6,.8,.16)*smoothstep(.028,.0,n)*(.7+.3*sin(time*1.4+lp.x));}
  o+=vC*vE.y;gl_FragColor=vec4(fogged(o,wp),1.);}`;

const GRASS_V = `${NOISE}
attribute vec4 o;attribute vec2 r;uniform float time,px;uniform vec3 wind;uniform vec4 G,run;uniform float shape;varying vec3 wp,k;
void main(){float s=position.y,e=position.x;vec3 g=o.xyz;if(run.x!=0.){float W=run.y+(run.w-g.z)*run.z;g.x=mod(g.x-run.x*time+W,2.*W)-W;}float dist=distance(cameraPosition,g),L=G.x*(.5+.7*r.x)*(.62+.7*vn(g.xz*.3+9.));
  float gust=fbm(g.xz*.11-wind.xy*time*.32)*1.9-.55;vec2 f=wind.xy*(G.z+max(-.3,gust)*wind.z)+(vec2(r.y,fract(r.y*7.3))-.5)*.75+vec2(sin(time*(2.1+r.x)+o.w*40.),cos(time*1.7+r.y*30.))*.07*wind.z;
  float b=length(f)+1e-3,ph=min(b,1.75)+.01;vec2 d=f/b,c=vec2(1.-cos(ph*s),sin(ph*s))*L/ph;vec3 P=g+vec3(d.x*c.x,c.y,d.y*c.x),tn=normalize(vec3(d.x*sin(ph*s),cos(ph*s)+.02,d.y*sin(ph*s))),S=normalize(cross(tn,normalize(cameraPosition-P)));
  float w=G.y*(.7+.6*r.y);if(shape>.5)w*=.3+smoothstep(.42,.6,s)*(1.-smoothstep(.8,1.,s))*2.7;else w*=pow(1.-s*.97,.7);
  P+=S*e*max(w,dist*px*(shape>.5&&s>.5?1.1:.55)*(1.-s*.4));wp=P;k=vec3(s,o.w,e);gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);}`;
const GRASS_F = `${NOISE}${LIGHT}
varying vec3 wp,k;uniform vec3 c0,c1,c2;uniform float shape;
void main(){float s=k.x;if(shape>.5&&s>.46&&abs(k.z)>.16&&fract(s*26.-abs(k.z)*1.5+k.y*9.)<abs(k.z)*.8)discard;vec3 V=normalize(cameraPosition-wp),c=mix(c0,c1,smoothstep(0.,.8,s));c=mix(c,c2,step(.72,k.y)*smoothstep(.25,.8,s)*.85);if(shape>.5)c=mix(c,c2,smoothstep(.5,.75,s));c*=(.72+.5*fract(k.y*13.7))*(.65+.6*vn(wp.xz*.35));
  float b=max(0.,dot(-V,sunD));vec3 o=c*(mix(.35,1.,s)*(ambT*1.05+sunC*.62)+lamplight(wp,vec3(0,1,0)))+mix(c,sunC,.35)*sunC*pow(b,5.)*s*s*.75;gl_FragColor=vec4(fogged(o,wp),1.);}`;

const LEAF_V = `${NOISE}
attribute vec4 o;attribute vec4 r;attribute vec3 cen;uniform float time;uniform vec2 L;uniform vec4 run;varying vec3 wp,n;varying vec2 u;varying float h;
void main(){float a=r.x*6.283+sin(time*(.8+r.y)+r.z*20.)*.12;vec2 q=mat2(cos(a),-sin(a),sin(a),cos(a))*position.xy*o.w;vec3 R=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]),U=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]);vec4 g=modelMatrix*vec4(o.xyz,1.);if(run.x!=0.){float W=run.y+(run.w-g.z)*run.z;g.x=mod(g.x-run.x*time+W,2.*W)-W;}
  float w=(fbm(g.xz*.16/L.y-vec2(time*.3,0.))-.4)*L.x;g.xyz+=vec3(w,sin(time*1.3+g.x)*.12*L.x,w*.3)+R*q.x*L.y+U*q.y*L.y;wp=g.xyz;n=normalize(mat3(modelMatrix)*(o.xyz-cen)+vec3(0,.001,0));u=position.xy+.5;h=r.w;gl_Position=projectionMatrix*viewMatrix*g;}`;
const LEAF_F = `${NOISE}${LIGHT}
varying vec3 wp,n;varying vec2 u;varying float h;uniform sampler2D map;uniform vec3 c0,c1,c2;uniform float glowK;
void main(){vec4 m=texture2D(map,u);if(m.a<.38)discard;vec3 V=normalize(cameraPosition-wp),N=normalize(n+vec3(m.r-.5,m.g-.5,0.)*.8);float d=smoothstep(-.55,1.,dot(N,sunD)),b=max(0.,dot(-V,sunD)),t=clamp(d*.75+(m.b-.5)*.7+(h-.5)*.55,0.,1.);
  vec3 c=t<.5?mix(c0,c1,t*2.):mix(c1,c2,t*2.-1.);vec3 o=c*(mix(ambB,ambT,N.y*.5+.5)+sunC*(.25+.75*d)+lamplight(wp,N))+c*sunC*pow(b,4.)*.7+c*glowK;gl_FragColor=vec4(fogged(o,wp),1.);}`;

const DROP_V = `
attribute vec4 o;uniform float time;uniform vec3 box,vel,mid;uniform vec4 D;varying vec2 u;varying float h,f;varying vec3 wp;
void main(){h=o.w;float k=.6+.8*fract(h*7.);vec3 p=mod(o.xyz*box+vel*time*k+vec3(sin(time*(.7+h)+h*50.),cos(time*.9+h*31.),sin(time*.6+h*77.))*D.y,box)-box*.5+mid;vec3 R=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]),U=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]);
  vec2 q=position.xy*D.x*(.5+fract(h*13.));if(D.w>1.){vec3 a=normalize(vel);p+=a*q.y*D.w+normalize(cross(a,cameraPosition-p))*q.x;}else{float a=time*D.z*(.5+h)+h*40.,b=time*D.z*1.4+h*90.;q.x*=mix(1.,cos(b),step(.01,D.z));p+=R*(q.x*cos(a)-q.y*sin(a))+U*(q.x*sin(a)+q.y*cos(a));}
  u=position.xy+.5;wp=p;f=smoothstep(.3,1.6,distance(p,cameraPosition));gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`;
const DROP_F = `${NOISE}${LIGHT}
varying vec2 u;varying float h,f;varying vec3 wp;uniform vec3 c0,c1;uniform vec2 K;
void main(){vec2 q=u-.5;float a=K.x<.5?step(length(q*vec2(1.,1.+.0))+abs(q.x)*.7*step(0.,q.y),.4):K.x<1.5?pow(max(0.,1.-length(q)*2.),2.):(1.-abs(q.x)*2.)*(1.-abs(q.y)*2.);vec3 c=mix(c0,c1,fract(h*9.));
  if(K.x<.5){if(a<.5)discard;gl_FragColor=vec4(fogged(c*(ambT+sunC*.8),wp),1.);}else gl_FragColor=vec4(c*(K.x<1.5?.55+.45*sin(time*(1.+h*2.)+h*60.):1.),a*K.y*f);}`;

const plainV = `varying vec2 u;varying vec3 wp;void main(){u=uv;vec4 p=modelMatrix*vec4(position,1.);wp=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}`;
const MIST_F = `${NOISE}${LIGHT}varying vec2 u;varying vec3 wp;uniform vec3 c0;uniform vec4 M;
void main(){float n=fbm(vec2(u.x*M.z-time*M.y,u.y*2.2+time*M.y*.3+M.w)),e=smoothstep(0.,.3,u.x)*smoothstep(1.,.7,u.x)*smoothstep(0.,.4,u.y)*smoothstep(1.,.35,u.y);gl_FragColor=vec4(c0*(1.+flash)+lamplight(wp,vec3(0,0,1))*.35,e*M.x*smoothstep(.2,.75,n));}`;
const BEAM_F = `${NOISE}varying vec2 u;uniform float time;uniform vec3 c0;uniform vec4 M;
void main(){float e=pow(sin(u.x*3.14159),M.z)*smoothstep(0.,.35,u.y)*mix(1.,smoothstep(1.,.6,u.y),M.w),n=.45+.9*fbm(vec2(u.x*5.+time*M.y,time*M.y*.7+u.y*.6));gl_FragColor=vec4(c0*e*n*M.x,1.);}`;
const WATER_F = `${NOISE}${LIGHT}${SKY}varying vec2 u;varying vec3 wp;uniform vec3 c0;uniform vec4 W;
void main(){vec3 v=wp-cameraPosition;float d=length(v);v/=d;vec2 q=wp.xz*W.x;float a=.09,k=W.y/(1.+d*.035);vec2 m=vec2(time*.35,time*.2);
  vec2 g=vec2(fbm(q+m+vec2(a,0))-fbm(q+m-vec2(a,0)),fbm(q-m.yx+vec2(0,a))-fbm(q-m.yx-vec2(0,a)))/a+.45*vec2(vn(q*4.3+m*3.)-.5,vn(q*4.3-m*3.+8.)-.5)*2.;vec3 n=normalize(vec3(g.x*k,1.,g.y*k*1.6)),r=reflect(v,n);r.y=abs(r.y);
  float fr=mix(.25,1.,pow(1.-max(0.,dot(-v,n)),4.));vec3 c=mix(c0*(ambT+.3),skyCol(r,.4),fr*W.z);c+=discC*pow(max(0.,dot(r,sunD)),W.w)*1.1;c+=lampC*.0;gl_FragColor=vec4(fogged(c,wp),1.);}`;

// ---------- geometry gathered into one mesh, with a colour, a surface and a glow for every point ----------
const nil = new T.Matrix3();
export class Build {
  constructor() { this.p = []; this.n = []; this.c = []; this.e = []; this.i = []; this.m = new T.Matrix4(); this.k = new T.Matrix3(); this.a = new T.Vector3(); this.b = new T.Vector3(); }
  at(x = 0, y = 0, z = 0, ry = 0, s = 1, rx = 0, rz = 0) { const S = Array.isArray(s) ? s : [s, s, s]; this.m.compose(new T.Vector3(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz, 'YXZ')), new T.Vector3(...S)); this.k.getNormalMatrix(this.m); return this; }
  v(x, y, z, nx, ny, nz, c, o) { this.a.set(x, y, z).applyMatrix4(this.m); this.b.set(nx, ny, nz).applyMatrix3(this.k).normalize(); this.p.push(this.a.x, this.a.y, this.a.z); this.n.push(this.b.x, this.b.y, this.b.z); this.c.push(...c); this.e.push(o.mat || 0, o.glow || 0, o.sc || 1); return this.p.length / 3 - 1; }
  // a round body through points [x, y, z, radius]; ez squashes it front to back
  tube(pts, c, o = {}) { const g = o.seg || 8, cs = Array.isArray(c) ? c.map(rgb) : [rgb(c), rgb(c)], ez = o.ez || 1, n = pts.length, X = new T.Vector3(), Y = new T.Vector3(), D = new T.Vector3(); let last = -1; X.set(1, 0, 0);
    if (o.round !== 0) { const f = (a, b, s) => { const l = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) || 1, u = [0, 1, 2].map(i => (a[i] - b[i]) / l); return [.5, .87, .99].map((h, i) => [a[0] + u[0] * a[3] * h * .85, a[1] + u[1] * a[3] * h * .85, a[2] + u[2] * a[3] * h * .85, a[3] * [.87, .5, .05][i]]); }; pts = [...f(pts[0], pts[1]).reverse(), ...pts, ...f(pts[n - 1], pts[n - 2])]; }
    pts.forEach((q, j) => { const a = pts[Math.max(0, j - 1)], b = pts[Math.min(pts.length - 1, j + 1)]; D.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]); const len = D.length() || 1; D.divideScalar(len); if (Math.abs(D.dot(X)) > .92) X.set(0, 0, 1); X.addScaledVector(D, -X.dot(D)).normalize(); Y.crossVectors(D, X); const sl = -(b[3] - a[3]) / len, f = j / (pts.length - 1), cc = [0, 1, 2].map(i => mix(cs[0][i], cs[1][i], f)), at = this.p.length / 3;
      for (let i = 0; i <= g; i++) { const w = i / g * TAU, u = Math.cos(w), v = Math.sin(w), nx = X.x * u + Y.x * v, ny = X.y * u + Y.y * v, nz = X.z * u + Y.z * v; this.v(q[0] + nx * q[3], q[1] + ny * q[3], q[2] + nz * q[3] * ez, nx + D.x * sl, ny + D.y * sl, nz / ez + D.z * sl, cc, o); }
      if (last >= 0) for (let i = 0; i < g; i++) this.i.push(last + i, last + i + 1, at + i, at + i, last + i + 1, at + i + 1); last = at; }); return this; }
  // a box standing on y; tx and tz narrow the top, so 0,0 is a pyramid and 1,0 a gable
  box(x, y, z, w, h, d, c, o = {}) { const tx = o.tx ?? 1, tz = o.tz ?? 1, cs = Array.isArray(c) ? c.map(rgb) : [rgb(c), rgb(c)], q = [[-1, 0, -1], [1, 0, -1], [1, 0, 1], [-1, 0, 1], [-1, 1, -1], [1, 1, -1], [1, 1, 1], [-1, 1, 1]].map(([a, b, e]) => [x + a * w / 2 * (b ? tx : 1), y + b * h, z + e * d / 2 * (b ? tz : 1)]), nx = w * (1 - tx) / 2 / h, nz = d * (1 - tz) / 2 / h;
    for (const [f, n] of [[[3, 2, 6, 7], [0, nz, 1]], [[1, 0, 4, 5], [0, nz, -1]], [[2, 1, 5, 6], [1, nx, 0]], [[0, 3, 7, 4], [-1, nx, 0]], [[7, 6, 5, 4], [0, 1, 0]], [[0, 1, 2, 3], [0, -1, 0]]]) { const a = f.map(i => this.v(...q[i], ...n, cs[i > 3 ? 1 : 0], o)); this.i.push(a[0], a[1], a[2], a[0], a[2], a[3]); } return this; }
  ball(x, y, z, rx, ry, rz, c, o = {}) { const a = o.seg || 12, b = a >> 1, at = this.p.length / 3, k = rgb(c); for (let j = 0; j <= b; j++) for (let i = 0; i <= a; i++) { const v = j / b * Math.PI, u = i / a * TAU, X = Math.sin(v) * Math.cos(u), Y = Math.cos(v), Z = Math.sin(v) * Math.sin(u); this.v(x + X * rx, y + Y * ry, z + Z * rz, X / rx, Y / ry, Z / rz, k, o); } for (let j = 0; j < b; j++) for (let i = 0; i < a; i++) { const p = at + j * (a + 1) + i, q = p + a + 1; this.i.push(p, p + 1, q, q, p + 1, q + 1); } return this; }
  get geo() { const g = new T.BufferGeometry(), f = (n, a, s) => g.setAttribute(n, new T.Float32BufferAttribute(a, s)); f('position', this.p, 3); f('normal', this.n, 3); f('color', this.c, 3); f('ex', this.e, 3); g.setIndex(this.i); return g; }
}

const texs = {}, leafMap = kind => texs[kind] ??= (() => { const c = document.createElement('canvas'), g = c.getContext('2d'), r = rng(9); c.width = c.height = 128; g.lineCap = 'round'; g.translate(64, 64);
  const shade = (a, i) => `rgb(${130 + Math.cos(a) * 60},${130 - Math.sin(a) * 60},${60 + i})`;
  if (kind === 'daisy') { for (let i = 0; i < 11; i++) { const a = i / 11 * TAU + r() * .2; g.save(); g.rotate(a); g.scale(1, .55 + r() * .15); g.fillStyle = shade(a, 150 + r() * 70); g.beginPath(); g.ellipse(32, 0, 26, 13, 0, 0, TAU); g.fill(); g.restore(); } g.fillStyle = 'rgb(128,128,20)'; g.beginPath(); g.arc(0, 0, 11, 0, TAU); g.fill(); }
  else if (kind === 'lily') { for (let i = 0; i < 17; i++) { const a = i / 17 * TAU + r() * .2, l = 40 + r() * 18, x = Math.cos(a) * l, y = Math.sin(a) * l * .8 - 6; g.strokeStyle = shade(a, 60 + r() * 130); g.lineWidth = i % 2 ? 7 : 4; g.beginPath(); g.moveTo(0, 6); g.quadraticCurveTo(x * .55, y * .5 - 24, x, y); g.stroke(); } }
  else for (let i = 0; i < 42; i++) { const a = r() * TAU, d = Math.sqrt(r()) * 44, s = 9 + r() * 7; g.save(); g.translate(Math.cos(a) * d, Math.sin(a) * d); g.rotate(r() * TAU); g.fillStyle = shade(a, i * 4); g.beginPath(); kind === 'blossom' ? g.arc(0, 0, s * .8, 0, TAU) : g.ellipse(0, 0, s, s * .5, 0, 0, TAU); g.fill(); g.restore(); }
  const t = new T.CanvasTexture(c); t.minFilter = T.LinearMipmapLinearFilter; t.anisotropy = 4; return t; })();

// ---------- a scene and the things that can go in it ----------
export class Kit {
  // o: sky [top, middle, horizon, near the sun], sun direction, sunC, amb [top, below], fog [density, falloff, base height, sun tightness], disc [radius, colour, mottled], clouds [colour lit, colour dark, from, softness, scale, speed], stars
  constructor(o, q) { this.scene = new T.Scene(); this.q = q; this.tick = []; this.bin = []; this.o = o; const u = (v) => ({ value: v }), d = o.disc || [0, 'ffffff', 0], c = o.clouds || ['ffffff', '888888', 2, 1, 1, 0];
    this.U = { time: u(0), flash: u(0), px: u(.002), sunD: u(v3(o.sun).normalize()), sunC: u(col(o.sunC).multiplyScalar(o.sunK ?? 1)), fogA: u(col(o.sky[2])), fogB: u(col(o.sky[3])), ambT: u(col(o.amb[0])), ambB: u(col(o.amb[1])), fogP: u(new T.Vector4(...o.fog)), lampC: u(col(o.lampC || 'ffb060').multiplyScalar(o.lampK ?? 1.4)), lamps: u([0, 1, 2, 3].map(() => new T.Vector4())),
      skyT: u(col(o.sky[0])), skyM: u(col(o.sky[1])), cloudL: u(col(c[0])), cloudD: u(col(c[1])), discC: u(col(d[1]).multiplyScalar(d[3] ?? 1.15)), skyP: u(new T.Vector4(d[0], d[2], o.stars || 0, o.aura ?? .16)), cloudP: u(new T.Vector4(c[2], c[3], c[4], c[5])) };
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 1, 3, -1, 1, -1, 3, 1], 3)); const s = new T.Mesh(g, this.mat(`varying vec2 q;void main(){q=position.xy;gl_Position=vec4(position.xy,.99999,1.);}`, `${NOISE}${LIGHT}${SKY}varying vec2 q;uniform mat4 inv;void main(){vec4 p=inv*vec4(q,1.,1.);vec3 d=normalize(p.xyz/p.w-cameraPosition);gl_FragColor=vec4(skyCol(d,1.),1.);}`, { inv: this.inv = u(new T.Matrix4()) }, { depthWrite: false })); s.frustumCulled = false; s.renderOrder = -9; this.scene.add(s); this.sky = s; }
  mat(vertexShader, fragmentShader, uniforms = {}, o = {}) { const m = new T.ShaderMaterial({ vertexShader, fragmentShader, uniforms: { ...this.U, ...uniforms }, ...o }); this.bin.push(m); return m; }
  add(x, to = this.scene) { to.add(x); return x; }
  lamp(i, x, y, z, r) { this.U.lamps.value[i].set(x, y, z, r); }
  solid(b, o = {}, to) { const g = b.geo; this.bin.push(g); const key = 's' + (o.flat ? 1 : 0) + (o.rim ?? 1) + (o.crack || 0); const m = this[key] ??= this.mat(SOLID_V, SOLID_F, { rimK: { value: o.rim ?? 1 }, crack: { value: o.crack || 1 } }, { defines: o.flat ? { FLAT: 1 } : {}, side: T.DoubleSide }), x = new T.Mesh(g, m); return this.add(x, to); }
  // cloth hung from a line w wide: flow is where the wind carries it (metres), sag how far it falls; side=1 hangs it from a pole instead
  cloth({ w = .5, flow = [.6, 0, 0], sag = .5, amp = .1, c = '8a2030', c2, sp = 5, ph = 0, side = 0, tear = 0, bands }, to) { const nx = 8, ny = 14, b = new Build(), A = rgb(c), C = rgb(c2 || c), R = rng(7 + ph * 10); const cut = Array.from({ length: nx + 1 }, () => 1 - tear * R()); for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const v = j / ny, k = bands && bands.some(q => v > q && v < q + .09) ? rgb('b02a34') : A.map((a, n) => mix(a, C[n], v)); b.v((i / nx - .5) * w, -v * (v > .6 ? mix(1, cut[i], (v - .6) / .4) : 1), 0, 0, 0, 1, k, {}); } for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const p = j * (nx + 1) + i, q = p + nx + 1; b.i.push(p, q, p + 1, p + 1, q, q + 1); }
    const g = b.geo; this.bin.push(g); const x = new T.Mesh(g, this.mat(SOLID_V, SOLID_F, { flow: { value: v3(flow) }, cl: { value: new T.Vector4(sag, amp + (side ? 10 : 0), sp, ph) }, rimK: { value: .5 }, crack: { value: 1 } }, { defines: { CLOTH: 1, FLAT: 1 }, side: T.DoubleSide })); x.frustumCulled = false; return this.add(x, to); }
  inst(quad, attrs, n) { const g = new T.InstancedBufferGeometry(); g.setAttribute('position', quad.getAttribute('position')); if (quad.index) g.setIndex(quad.index); for (const [k, [a, s]] of Object.entries(attrs)) g.setAttribute(k, new T.InstancedBufferAttribute(new Float32Array(a), s)); g.instanceCount = n; this.bin.push(g); return g; }
  // blades fill a wedge in front of the camera: near z0, far z1, half as wide as a + b * distance
  grass({ n = 20000, z0 = 6, z1 = -40, a = 5, b = .9, h = .8, w = .012, c = ['26401c', '6a8a3a', 'c8c870'], wind = [1, .2, 1], lean = .3, y = () => 0, keep, shape = 0, seed = 1, near = 1.7, x = 0, run = 0 }) { n = Math.round(n * this.q); const R = rng(seed), o = [], r = []; let tries = 0; while (o.length < n * 4 && tries++ < n * 4) { const d = Math.pow(R(), near), Z = mix(z0, z1, d), X = x + (R() * 2 - 1) * (a + (z0 - Z) * b), k = R(); if (keep && !keep(X, Z, R)) continue; o.push(X, y(X, Z) - .02, Z, k); r.push(R(), R()); }
    const seg = 5, p = [], ix = []; for (let i = 0; i <= seg; i++) p.push(-1, i / seg, 0, 1, i / seg, 0); for (let i = 0; i < seg; i++) ix.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3); const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setIndex(ix);
    const m = this.mat(GRASS_V, GRASS_F, { wind: { value: v3(wind) }, G: { value: new T.Vector4(h, w, lean, 0) }, shape: { value: shape }, run: { value: new T.Vector4(run, a, b, z0) }, c0: { value: col(c[0]) }, c1: { value: col(c[1]) }, c2: { value: col(c[2]) } }, { side: T.DoubleSide }), x2 = new T.Mesh(this.inst(g, { o: [o, 4], r: [r, 2] }, o.length / 4), m); x2.frustumCulled = false; return this.add(x2); }
  // ground from a height function; c is [low, high]
  land({ x = 0, z = -40, w = 200, d = 120, nx = 120, nz = 70, y, c = ['20301a', '405028'], mat = 0, sc = 1, flat = 1, rim = .3, tint }) { const b = new Build(), A = rgb(c[0]), C = rgb(c[1]); let lo = 1e9, hi = -1e9; const H = []; for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const X = x + (i / nx - .5) * w, Z = z + (j / nz - .5) * d, h = y(X, Z); H.push([X, h, Z]); lo = Math.min(lo, h); hi = Math.max(hi, h); } for (const [X, h, Z] of H) { const k = tint ? tint(X, Z, h) : clamp((h - lo) / (hi - lo || 1)); b.v(X, h, Z, 0, 1, 0, Array.isArray(k) ? k : A.map((q, i) => mix(q, C[i], k)), { mat, sc }); } for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const p = j * (nx + 1) + i, q = p + nx + 1; b.i.push(p, q, p + 1, p + 1, q, q + 1); } return this.solid(b, { flat, rim }); }
  // a range of mountains around depth z
  range({ z = -300, d = 160, w = 900, h = 90, seed = 1, c = ['39404a', '8a909a'], f = .012, sharp = 1.6, base = -4, gap, sc = 14 }) { return this.land({ z, w, d, nx: Math.round(190 * (.6 + .4 * this.q)), nz: 26, c, sc, rim: .25, y: (X, Z) => { const e = Math.sin(clamp((Z - z) / d + .5) * Math.PI), n = fbm(X * f + seed * 13.7, Z * f * 1.3 + seed), r = 1 - Math.abs(fbm(X * f * 2.1 + seed, Z * f * 2 + 5, 4) * 2 - 1); return base + h * Math.pow(e, .8) * Math.pow(n * 1.25, sharp) * (.45 + r * .9) * (gap ? gap(X) : 1); } }); }
  tree({ x = 0, y = 0, z = 0, h = 4, r = .3, d = 5, fan = .75, seed = 1, bark = ['2a1c18', '6a4a34'], up = .25, leaf, spread = 1, n = 9, size = .8, sway = .12, kind, glow = 0, split = 3, droop = 0, barkGlow = 0 }) { const R = rng(seed), b = new Build().at(x, y, z), tips = [], go = (p, dir, l, w, k) => { const m = dir.clone().add(new T.Vector3((R() - .5) * .5, (R() - .5) * .2, (R() - .5) * .5)).normalize(), a = p.clone().addScaledVector(dir, l * .5), e = a.clone().addScaledVector(m, l * .5); b.tube([[p.x, p.y, p.z, w], [a.x, a.y, a.z, w * .84], [e.x, e.y, e.z, w * .66]], bark, { seg: k > 2 ? 9 : 5, mat: 2, sc: Math.max(.4, r * 2), glow: barkGlow, round: 0 }); if (k <= 2) tips.push([e, l]); if (!k) return; const s = k === d ? split + 1 : R() < .35 ? split : split - 1; for (let i = 0; i < s; i++) { const an = (i + R() * .7) / s * TAU, q = new T.Vector3(Math.cos(an) * fan * spread, up + R() * .35 - (d - k) * droop, Math.sin(an) * fan).addScaledVector(m, .8).normalize(); go(e, q, l * (.68 + R() * .16), w * .66, k - 1); } };
    for (let i = 0; i < 7; i++) { const a = i / 7 * TAU + R(); b.tube([[0, h * .12, 0, r * .8], [Math.cos(a) * r * 1.6, h * .03, Math.sin(a) * r * 1.6, r * .42], [Math.cos(a) * r * 3.4, -r * .4, Math.sin(a) * r * 3.4, r * .12]], bark, { seg: 6, mat: 2, sc: Math.max(.4, r * 2), glow: barkGlow, round: 0 }); } go(new T.Vector3(0, -.1, 0), new T.Vector3((R() - .5) * .2, 1, 0).normalize(), h * .55, r, d); const m = this.solid(b, { rim: .6 }); if (leaf) this.leaves(tips.flatMap(([e, l]) => Array.from({ length: Math.max(1, Math.round(n * (.5 + .5 * this.q))) }, () => { const a = R() * TAU, q = Math.acos(2 * R() - 1), s = l * .75 * Math.cbrt(R()); return [x + e.x + Math.sin(q) * Math.cos(a) * s, y + e.y + Math.cos(q) * s * .75, z + e.z + Math.sin(q) * Math.sin(a) * s, .7 + R() * .6]; })), { c: leaf, size, sway, kind, glow, seed }); return m; }
  leaves(pts, { c, size = .8, sway = .12, kind = 'leaf', glow = 0, seed = 3, cen, run }, to) { const R = rng(seed), o = [], r = [], q = [], m = cen || [0, 1, 2].map(i => pts.reduce((s, p) => s + p[i], 0) / pts.length); for (const p of pts) { o.push(p[0], p[1], p[2], p[3]); r.push(R(), R(), R(), R()); q.push(m[0], m[1] - size, m[2]); } const x = new T.Mesh(this.inst(new T.PlaneGeometry(1, 1), { o: [o, 4], r: [r, 4], cen: [q, 3] }, pts.length), this.mat(LEAF_V, LEAF_F, { L: { value: new T.Vector2(sway, size) }, map: { value: leafMap(kind) }, glowK: { value: glow }, run: { value: new T.Vector4(...(run || [0, 0, 0, 0])) }, c0: { value: col(c[0]) }, c1: { value: col(c[1]) }, c2: { value: col(c[2]) } }, { side: T.DoubleSide })); x.frustumCulled = false; return this.add(x, to); }
  blooms({ n = 4000, z0 = 5, z1 = -30, a = 5, b = .9, h = .5, y = () => 0, keep, c, kind = 'daisy', size = .16, seed = 5, near = 1.6, run }) { const R = rng(seed), p = []; n = Math.round(n * this.q); for (let i = 0; p.length < n && i < n * 5; i++) { const Z = mix(z0, z1, Math.pow(R(), near)), X = (R() * 2 - 1) * (a + (z0 - Z) * b); if (keep && !keep(X, Z, R)) continue; p.push([X, y(X, Z) + h * (.7 + R() * .5), Z, .6 + R() * .6]); } return this.leaves(p, { c, size, sway: .06, kind, seed, cen: [0, -60, 0], run: run && [run, a, b, z0] }); }
  // kind: leaf, glow or streak. Everything wraps round inside a box, so it never runs out
  drops({ n = 200, box = [20, 10, 16], mid = [0, 4, -2], vel = [1.5, -.4, 0], c = ['ff6a3a', 'ffc25a'], size = .08, wob = .5, spin = 3, long = 0, kind = 'leaf', a = 1, seed = 5 }) { const R = rng(seed), o = []; n = Math.round(n * (.4 + .6 * this.q)); for (let i = 0; i < n * 4; i++) o.push(R()); const k = { leaf: 0, glow: 1, streak: 2 }[kind], x = new T.Mesh(this.inst(new T.PlaneGeometry(1, 1), { o: [o, 4] }, n), this.mat(DROP_V, DROP_F, { box: { value: v3(box) }, vel: { value: v3(vel) }, mid: { value: v3(mid) }, D: { value: new T.Vector4(size, wob, k ? 0 : spin, long) }, K: { value: new T.Vector2(k, a) }, c0: { value: col(c[0]) }, c1: { value: col(c[1]) } }, { side: T.DoubleSide, transparent: k > 0, depthWrite: !k, blending: k ? T.AdditiveBlending : T.NormalBlending })); x.frustumCulled = false; x.renderOrder = 8; return this.add(x); }
  mist({ x = 0, y = 1, z = -20, w = 80, h = 8, c = 'ffffff', a = .5, sp = .02, f = 4, seed = 0 }) { const m = new T.Mesh(new T.PlaneGeometry(w, h), this.mat(plainV, MIST_F, { c0: { value: col(c) }, M: { value: new T.Vector4(a, sp, f, seed) } }, { transparent: true, depthWrite: false, side: T.DoubleSide })); m.position.set(x, y, z); m.renderOrder = 5; this.bin.push(m.geometry); return this.add(m); }
  beam({ x = 0, y = 8, z = -10, w = 3, h = 18, rz = 0, c = 'fff0c0', a = .4, sp = .06, tight = 1.5, soft = 0 }) { const m = new T.Mesh(new T.PlaneGeometry(w, h), this.mat(plainV, BEAM_F, { c0: { value: col(c) }, M: { value: new T.Vector4(a, sp, tight, soft) } }, { transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending })); m.position.set(x, y, z); m.rotation.z = rz; m.renderOrder = 6; this.bin.push(m.geometry); return this.add(m); }
  water({ y = 0, z = -60, w = 400, d = 200, x = 0, c = '0c1c3a', f = .5, k = .3, r = 1, gl = 220 }) { const m = new T.Mesh(new T.PlaneGeometry(w, d), this.mat(plainV, WATER_F, { c0: { value: col(c) }, W: { value: new T.Vector4(f, k, r, gl) } }, { side: T.DoubleSide })); m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); this.bin.push(m.geometry); return this.add(m); }
  // a soft round light that always faces the camera
  halo(x, y, z, s, c, a = 1, to) { const m = new T.Mesh(this.hg ??= new T.PlaneGeometry(1, 1), this.mat(`varying vec2 u;uniform float S;void main(){u=uv;vec4 p=viewMatrix*modelMatrix*vec4(0,0,0,1);p.xy+=position.xy*S;gl_Position=projectionMatrix*p;}`, `varying vec2 u;uniform vec3 c0;uniform float A;void main(){float d=max(0.,1.-length(u-.5)*2.);gl_FragColor=vec4(c0*(d*d*d*.8+pow(d,14.)*.9)*A,1.);}`, { S: { value: s }, A: { value: a }, c0: { value: col(c) } }, { transparent: true, depthWrite: false, blending: T.AdditiveBlending })); m.position.set(x, y, z); m.frustumCulled = false; m.renderOrder = 7; return this.add(m, to); }
  // a column of coloured smoke from a, blown towards b
  smoke({ a, b, c, n = 60, s = 3, life = 1, seed = 2, alpha = .8 }) { const R = rng(seed), o = []; for (let i = 0; i < n; i++) o.push(i / n, R(), R(), R()); const m = new T.Mesh(this.inst(new T.PlaneGeometry(1, 1), { o: [o, 4] }, n), this.mat(`${NOISE}attribute vec4 o;uniform float time;uniform vec3 A,B;uniform vec2 S;varying vec2 u;varying float f,h;void main(){f=fract(o.x+time*.012);h=o.y;vec3 p=mix(A,B,f);p.x+=f*f*(B.x-A.x)*.7+(o.z-.5)*S.x*f*.8+sin(f*9.+time*.2)*S.x*.2*f;p.y+=(o.w-.5)*S.x*f*.7;vec4 q=viewMatrix*vec4(p,1.);float a=o.y*6.3+time*.1;q.xy+=mat2(cos(a),-sin(a),sin(a),cos(a))*position.xy*S.x*(.35+f*1.6);u=position.xy+.5;gl_Position=projectionMatrix*q;}`, `${NOISE}varying vec2 u;varying float f,h;uniform vec3 c0,sunC;uniform vec2 S;void main(){float d=length(u-.5)*2.,n=fbm(u*3.+h*20.),a=smoothstep(1.,.2,d+(n-.5)*.9);gl_FragColor=vec4(c0*(.72+.55*n+.25*(u.y-.3)),a*S.y*smoothstep(0.,.04,f)*smoothstep(1.,.35,f));}`, { A: { value: v3(a) }, B: { value: v3(b) }, S: { value: new T.Vector2(s, alpha) }, c0: { value: col(c) } }, { transparent: true, depthWrite: false })); m.frustumCulled = false; m.renderOrder = 5; return this.add(m); }
  group(x = 0, y = 0, z = 0, ry = 0, s = 1, to) { const g = new T.Group(); g.position.set(x, y, z); g.rotation.y = ry; g.scale.setScalar(s); return this.add(g, to); }
  each(f) { this.tick.push(f); }
  dispose() { this.scene.traverse(o => o.geometry?.dispose()); for (const x of this.bin) x.dispose(); this.scene.clear(); }
}

// ---------- the finished picture: glow around bright things, darker edges, a little grain ----------
export class Lens {
  constructor(r, smooth = 4) { this.r = r; const half = r.extensions.has('EXT_color_buffer_float') || r.extensions.has('EXT_color_buffer_half_float'), t = (s = 0) => new T.WebGLRenderTarget(4, 4, { type: half ? T.HalfFloatType : T.UnsignedByteType, samples: s, depthBuffer: !!s, minFilter: T.LinearFilter, magFilter: T.LinearFilter }); this.a = t(smooth); this.b = [t(), t(), t(), t()]; this.cam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1); const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); this.m = new T.Mesh(g); this.m.frustumCulled = false;
    const f = (fs, u) => new T.ShaderMaterial({ vertexShader: 'varying vec2 u;void main(){u=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: fs, uniforms: u, depthTest: false, depthWrite: false }), u = v => ({ value: v });
    this.pick = f('varying vec2 u;uniform sampler2D s;uniform float lo;void main(){vec3 c=texture2D(s,u).rgb;float m=max(c.r,max(c.g,c.b));gl_FragColor=vec4(min(c,vec3(4.))*smoothstep(lo,lo+.5,m),1.);}', { s: u(null), lo: u(.8) });
    this.blur = f('varying vec2 u;uniform sampler2D s;uniform vec2 d;void main(){vec3 c=texture2D(s,u).rgb*.227;c+=(texture2D(s,u+d*1.385).rgb+texture2D(s,u-d*1.385).rgb)*.316+(texture2D(s,u+d*3.23).rgb+texture2D(s,u-d*3.23).rgb)*.0702;gl_FragColor=vec4(c,1.);}', { s: u(null), d: u(new T.Vector2()) });
    this.end = f('varying vec2 u;uniform sampler2D s,b0,b1;uniform float t,k,v,sat;void main(){vec3 c=texture2D(s,u).rgb+(texture2D(b0,u).rgb*.55+texture2D(b1,u).rgb*.75)*k;vec2 q=u-.5;c*=1.-dot(q,q)*v;c=mix(vec3(dot(c,vec3(.3,.59,.11))),c,sat);c=c/(1.+max(vec3(0.),c-.75)*.62);c+=(fract(sin(dot(gl_FragCoord.xy+t,vec2(12.9898,78.233)))*43758.5453)-.5)*.022;gl_FragColor=vec4(c,1.);}', { s: u(null), b0: u(null), b1: u(null), t: u(0), k: u(1), v: u(.7), sat: u(1.08) }); }
  size(w, h) { this.a.setSize(w, h); this.b.forEach((t, i) => t.setSize(Math.max(2, w >> (i < 2 ? 2 : 4)), Math.max(2, h >> (i < 2 ? 2 : 4)))); }
  pass(m, to) { this.m.material = m; this.r.setRenderTarget(to); this.r.render(this.m, this.cam); }
  draw(scene, cam, o, t) { const { r, a, b, pick, blur, end } = this; r.setRenderTarget(a); r.clear(); r.render(scene, cam); pick.uniforms.s.value = a.texture; pick.uniforms.lo.value = o.from ?? .85; this.pass(pick, b[0]);
    const soft = (x, y, k) => { blur.uniforms.s.value = x.texture; blur.uniforms.d.value.set(k / x.width, 0); this.pass(blur, y); blur.uniforms.s.value = y.texture; blur.uniforms.d.value.set(0, k / x.height); this.pass(blur, x); }; soft(b[0], b[1], 1); blur.uniforms.s.value = b[0].texture; blur.uniforms.d.value.set(1 / b[0].width, 1 / b[0].height); this.pass(blur, b[2]); soft(b[2], b[3], 1); soft(b[2], b[3], 2.2);
    const e = end.uniforms; e.s.value = a.texture; e.b0.value = b[0].texture; e.b1.value = b[2].texture; e.t.value = t % 10; e.k.value = o.glow ?? .7; e.v.value = o.dark ?? .8; e.sat.value = o.sat ?? 1.08; this.pass(end, null); }
  dispose() { this.a.dispose(); this.b.forEach(t => t.dispose()); for (const m of [this.pick, this.blur, this.end]) m.dispose(); this.m.geometry.dispose(); }
}
