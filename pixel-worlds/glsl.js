/* Lit plates: each scene gives a shape and its colours; this marches rays through it and returns a picture. */
const GL_LIB = `precision highp float;
uniform vec2 uR; uniform float uT; uniform vec4 uP; uniform sampler2D A,B;
#define TAU 6.2831853
#define sat(x) clamp(x,0.,1.)
float h1(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float h3(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yzx+33.33);return fract((p.x+p.y)*p.z);}
float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y);}
float n3(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}
const mat2 M2=mat2(.8,.6,-.6,.8);
float f2(vec2 p){float s=0.,a=.5;for(int i=0;i<5;i++){s+=a*n2(p);p=M2*p*2.03;a*=.5;}return s;}
float f3(vec3 p){float s=0.,a=.5;for(int i=0;i<5;i++){s+=a*n3(p);p.xz=M2*p.xz;p=p*2.03+7.1;a*=.5;}return s;}
float rg(vec2 p,int o){float s=0.,a=.5,w=1.;for(int i=0;i<10;i++){if(i>=o)break;float n=1.-abs(n2(p)*2.-1.);n*=n;s+=a*n*w;w=sat(n*1.6);p=M2*p*2.05+3.7;a*=.5;}return s;}
float smin(float a,float b,float k){float h=sat(.5+.5*(b-a)/k);return mix(b,a,h)-k*h*(1.-h);}
float smax(float a,float b,float k){return -smin(-a,-b,k);}
mat2 ro(float a){float c=cos(a),s=sin(a);return mat2(c,-s,s,c);}
float box(vec3 p,vec3 b){vec3 q=abs(p)-b;return length(max(q,0.))+min(max(q.x,max(q.y,q.z)),0.);}
float cyl(vec3 p,float r,float h){vec2 d=abs(vec2(length(p.xz),p.y))-vec2(r,h);return min(max(d.x,d.y),0.)+length(max(d,0.));}
float cone(vec3 p,float r,float h){vec2 q=vec2(length(p.xz),p.y);vec2 n=normalize(vec2(h,r));float d=dot(q-vec2(0,h),n);return max(d,-p.y);}
float cap(vec3 p,vec3 a,vec3 b,float r1,float r2){vec3 pa=p-a,ba=b-a;float h=sat(dot(pa,ba)/dot(ba,ba));return length(pa-ba*h)-mix(r1,r2,h);}
float ell(vec3 p,vec3 r){float k0=length(p/r),k1=length(p/(r*r));return k0*(k0-1.)/k1;}
// a round tower with a corbelled top, battlements and an optional spire; returns distance, id: 0 stone 1 roof 2 lit window
vec2 tower(vec3 p,float r,float h,float rf){float d=cyl(p-vec3(0,h*.5,0),r*(1.+.12*sat(1.-p.y/h)),h*.5),a=atan(p.z,p.x);d=min(d,cyl(p-vec3(0,h,0),r*1.22,r*.24));vec3 q=p-vec3(0,h+r*.42,0);float cr=max(cyl(q,r*1.22,r*.22),-cyl(q,r*1.02,r));cr=max(cr,-(abs(fract(a*1.592)-.5)-.24)*r*.7);d=min(d,cr);float m=0.;if(rf>0.){float c=cone(p-vec3(0,h+r*.3,0),r*1.16,rf);c=min(c,cap(p,vec3(0,h+rf,0),vec3(0,h+rf*1.18,0),r*.05,r*.01));if(c<d){d=c;m=1.;}}
 return vec2(d,m);}
// noise that drifts by v and comes back to where it began, k times a loop
float lf(vec2 p,vec2 v,float k){float f=fract(uT*k),a=f2(p-v*f),b=f2(p-v*(f-1.));return .5+(mix(a,b,f)-.5)/sqrt(f*f+(1.-f)*(1.-f));}
vec3 tone(vec3 c){c=max(c,0.);c=c/(1.+c*.18);return pow(sat(c*1.06),vec3(.86));}
mat3 look(vec3 o,vec3 a){vec3 f=normalize(a-o),r=normalize(cross(vec3(0,1,0),f));return mat3(r,cross(f,r),f);}
float hx(vec2 p){p=abs(p);return max(p.x*.866+p.y*.5,p.y);}
`;
// comes after a scene's own map: normals, soft shadow, contact shade
const MARCH = `
vec3 nr(vec3 p,float e){vec2 k=vec2(e,0);return normalize(vec3(mp(p+k.xyy).x-mp(p-k.xyy).x,mp(p+k.yxy).x-mp(p-k.yxy).x,mp(p+k.yyx).x-mp(p-k.yyx).x));}
float shd(vec3 p,vec3 l,float k,float mx){float t=.06,s=1.;for(int i=0;i<48;i++){float d=mp(p+l*t).x;s=min(s,k*d/t+.02);t+=clamp(d,.05,mx*.08);if(s<.01||t>mx)break;}return sat(s);}
float ao(vec3 p,vec3 n,float s){float a=0.,w=1.;for(int i=1;i<6;i++){float h=s*float(i);a+=w*max(0.,h-mp(p+n*h).x);w*=.62;}return sat(1.-a*.9/s*.5);}
vec2 march(vec3 o,vec3 d,float mx,float e){float t=.05;vec2 h=vec2(1.);for(int i=0;i<260;i++){h=mp(o+d*t);if(h.x<e*t+.0004)return vec2(t,h.y);t+=h.x;if(t>mx)return vec2(-1.);}return vec2(t,h.y);}
`;
// one GL context, any number of shaders; textures are canvases given by name
const GLX = (() => { const c = document.createElement('canvas'), g = c.getContext('webgl', { preserveDrawingBuffer: true, premultipliedAlpha: false, antialias: false }); g.pixelStorei(g.UNPACK_FLIP_Y_WEBGL, true); g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer()); g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), g.STATIC_DRAW); g.enableVertexAttribArray(0); g.enable(g.SCISSOR_TEST);
  const sh = (t, s) => { const x = g.createShader(t); g.shaderSource(x, s); g.compileShader(x); if (!g.getShaderParameter(x, g.COMPILE_STATUS)) { const m = g.getShaderInfoLog(x), n = +(/0:(\d+)/.exec(m) || [])[1]; throw Error(m + '\n' + s.split('\n')[n - 1]?.slice(0, 400)); } return x; };
  return (src, w, h, tex = []) => { const p = g.createProgram(); g.attachShader(p, sh(g.VERTEX_SHADER, 'attribute vec2 a;void main(){gl_Position=vec4(a,0,1);}')); g.attachShader(p, sh(g.FRAGMENT_SHADER, GL_LIB + src)); g.bindAttribLocation(p, 0, 'a'); g.linkProgram(p); const T = tex.map(q => { const x = g.createTexture(); g.bindTexture(g.TEXTURE_2D, x); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, q); for (const [a, b] of [[g.TEXTURE_MIN_FILTER, g.LINEAR], [g.TEXTURE_MAG_FILTER, g.LINEAR], [g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE]]) g.texParameteri(g.TEXTURE_2D, a, b); return x; }), U = n => g.getUniformLocation(p, n);
    return (t = 0, v = [0, 0, 0, 0], keep = true) => { if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } g.useProgram(p); g.vertexAttribPointer(0, 2, g.FLOAT, false, 0, 0); g.viewport(0, 0, w, h); g.uniform2f(U('uR'), w, h); g.uniform1f(U('uT'), t); g.uniform4f(U('uP'), ...v); T.forEach((x, i) => { g.activeTexture(g.TEXTURE0 + i); g.bindTexture(g.TEXTURE_2D, x); g.uniform1i(U('AB'[i]), i); }); g.activeTexture(g.TEXTURE0); const n = keep ? 60 : h; for (let y = 0; y < h; y += n) { g.scissor(0, y, w, n); g.drawArrays(g.TRIANGLES, 0, 3); g.finish(); } if (!keep) return c; const k = document.createElement('canvas'); k.width = w; k.height = h; k.getContext('2d').drawImage(c, 0, 0); return k; }; }; })();
