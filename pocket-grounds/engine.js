/* Pocket grounds engine: a round patch of ground drawn with WebGL2, no libraries.
   - blades: tens of thousands of instanced ribbons, placed and bent in the vertex shader
   - field:  a 96 x 96 grid of springs on the CPU that the pointer pushes around; blades and props both read it
   - props:  small lit meshes, instanced; sprites: glows, seeds, bubbles, rain */
const Ground = (() => {
  const TAU = Math.PI * 2, clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v, mix = (a, b, k) => a + (b - a) * k;
  const smooth = (a, b, v) => { v = clamp((v - a) / (b - a)); return v * v * (3 - 2 * v); };
  const rgb = h => [1, 3, 5].map(i => (parseInt(h.slice(i, i + 2), 16) / 255) ** 2.2);
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], norm = a => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  const mul = (a, b) => { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k]; return o; };

  // ---------- shaders ----------
  const NOISE = `
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f*=f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+1.),f.x),f.y);}
float fbm(vec2 p){float v=0.,a=.5;for(int i=0;i<4;i++){v+=a*vn(p);p=p*2.03+17.1;a*=.5;}return v;}`;
  const FINISH = `
vec3 finish(vec3 c){c*=1.08;float m=max(c.r,max(c.g,c.b));c*=1./(1.+max(0.,m-.55)*.55);c=(c*(2.51*c+.03))/(c*(2.43*c+.59)+.14);return pow(clamp(c,0.,1.),vec3(1./2.2));}`;
  const HEAD = `#version 300 es
precision highp float;precision highp int;`;
  // sunlight that moves over the patch as if through leaves or water
  const DAPPLE = `
uniform float t;uniform vec4 look; // sun strength, dapple contrast, caustics, ambient
float dapple(vec2 p){float d=smoothstep(.34,.66,fbm(p*1.25+vec2(t*.035,-t*.02)));if(look.z>0.){vec2 q=p*5.;float a=0.;for(int i=0;i<3;i++){q+=vec2(sin(q.y*1.3+t*.8),cos(q.x*1.2-t*.7))*.6;a+=1./(.35+abs(sin(q.x+q.y*.4)*6.));}d=mix(d,a*.55,look.z);}return mix(1.,d*1.5+.1,look.y);}`;

  const BLADE_VS = `${HEAD}
uniform mat4 VP;uniform vec3 eye;uniform float t,px;uniform sampler2D F;uniform vec4 A,B;uniform vec4 spots[4];uniform float wind;
out vec3 P,T;out vec3 k;out vec2 gp;${NOISE}
const int SEG=7;
float r1(uint n){n=(n^61u)^(n>>16u);n*=9u;n^=n>>4u;n*=668265261u;n^=n>>15u;return float(n)/4294967296.;}
void main(){
  uint i=uint(gl_InstanceID);vec2 q=vec2(i*3242174889u+99u,i*2447445414u+7u)/4294967296.;
  float R=sqrt(q.x),a=q.y*6.2831853;vec2 g=vec2(cos(a),sin(a))*R*.995;float h1=r1(i),h2=r1(i+91711u),h3=r1(i+500009u);
  float s=float(gl_VertexID/2)/float(SEG),e=float(gl_VertexID%2)*2.-1.;vec4 f=texture(F,g/2.2+.5);
  float L=A.x*(B.x>.5&&B.x<1.5?(h1>.965?1.12+.2*h3:.45+.5*h2):.55+.6*h1)*mix(1.,.55+.9*vn(g*3.1+B.w),.6)*(1.-smoothstep(.93,1.,R)*.35);
  if(B.x>3.5){float m=0.;for(int j=0;j<4;j++)m=max(m,1.-smoothstep(spots[j].z,spots[j].z+spots[j].w,length(g-spots[j].xy)+(vn(g*22.)-.5)*.07));L*=m;}
  // which way the ground cover flows, plus gusts that travel across it
  float fa=vn(g*.9+B.w*3.)*5.+B.y;vec2 flow=vec2(cos(fa),sin(fa));float gust=fbm(g*1.5-vec2(t*.33,t*.12)*B.z);
  vec2 b=flow*(A.w*(.6+.4*h2))+(vec2(vn(g*7.+B.w),vn(g*7.+31.))-.5)*1.1*min(1.,A.w)+vec2(.92,.38)*(gust*1.5-.45)*A.z*wind+vec2(sin(t*(1.3+h3)*B.z+h1*40.),cos(t*(1.1+h2)*B.z+h3*40.))*.07*A.z*wind;
  b+=f.xy*(.75+.5*h2)+(vec2(h3,h1)-.5)*.6+g*smoothstep(.86,1.,R)*.55;
  float bl=length(b);vec2 d=b/max(bl,1e-4);float ph=min(bl,2.1)*(1.-.55*f.z)+.02,p0=f.z*1.38;float an=p0+ph*s;
  vec2 c=vec2(cos(p0)-cos(an),sin(an)-sin(p0))*L/ph;
  P=vec3(g.x+d.x*c.x,c.y+.004+h2*.006,g.y+d.y*c.x);T=normalize(vec3(d.x*sin(an),cos(an),d.y*sin(an)));
  vec3 V=normalize(eye-P),S=normalize(cross(T,V));float w=A.y*(.7+.6*h3),tip;
  if(B.x>.5&&B.x<1.5&&h1>.965){float ear=smoothstep(.66,.74,s)*(1.-smoothstep(.93,1.,s));tip=.5*(1.-s*.4)+ear*.85;}
  else if(B.x>1.5&&B.x<2.5)tip=mix(1.15,.62,s)*(s>.99?.35:1.)+smoothstep(.75,.9,s)*(1.-smoothstep(.93,1.01,s))*.35;
  else tip=pow(1.-s*.97,.65);
  w=max(w*tip,px*distance(eye,P)*.42*(1.-s*.5));P+=S*e*w;k=vec3(s,e,h1);gp=g;gl_Position=VP*vec4(P,1.);if(L<A.x*.04)gl_Position=vec4(0,0,-9,1);
}`;
  const BLADE_FS = `${HEAD}
in vec3 P,T;in vec3 k;in vec2 gp;uniform vec3 eye,sun,sunC,sky,c0,c1,c2,c3;uniform vec4 B;uniform vec2 gloss;uniform sampler2D S;out vec4 o;${NOISE}${FINISH}${DAPPLE}
void main(){
  float s=k.x;vec4 L=texture(S,P.xz/2.2+.5);vec3 V=normalize(eye-P),H=normalize(sun+V);
  float dT=dot(T,sun),kd=sqrt(max(0.,1.-dT*dT)),kh=sqrt(max(0.,1.-pow(dot(T,H),2.)));
  vec3 al=mix(mix(c0,c1,smoothstep(0.,.62,s)),c2,smoothstep(.55,1.,s)*(.35+.65*k.z));al=mix(al,c3,step(.86,fract(k.z*7.31))*.75*smoothstep(.2,.8,s));al*=(.7+.55*fract(k.z*13.7))*mix(.5,1.25,vn(gp*vec2(8.,11.)+3.));
  float round_=1.;
  if(B.x>1.5&&B.x<2.5){round_=.5+.5*(1.-k.y*k.y)+.25*k.y;al+=c2*smoothstep(.8,1.,s)*.7;}else if(B.x>.5&&B.x<1.5&&k.z>.965&&s>.66)al=mix(al,c2*1.25,.8)*(.6+.6*step(.4,fract(s*38.+abs(k.y)*.8)));
  float ao=mix(.04,1.,pow(s,1.35)),d=dapple(gp),sh=1.-L.a;
  vec3 c=al*ao*(sky*look.w+sunC*look.x*d*sh*(.18+.82*kd)*round_)+al*sunC*look.x*d*sh*.35*pow(max(0.,dot(-V,sun)),3.)*s;
  c+=sunC*look.x*pow(kh,gloss.y)*gloss.x*s*s*d*sh+al*L.rgb*ao*3.+L.rgb*.1*s;
  o=vec4(finish(c),1.);
}`;
  // base disc, soil wall and the sand surface
  const BASE_VS = `${HEAD}
layout(location=0) in vec3 p;layout(location=1) in vec3 n;uniform mat4 VP;uniform sampler2D Z;uniform float sand;out vec3 P,N0;
void main(){P=p;N0=n;if(sand>0.&&n.y>.5)P.y+=texture(Z,p.xz/2.2+.5).r*sand+.012;gl_Position=VP*vec4(P,1.);}`;
  const BASE_FS = `${HEAD}
in vec3 P,N0;uniform vec3 eye,sun,sunC,sky,c0,c1,soilA,soilB;uniform sampler2D S,Z;uniform float sand;out vec4 o;${NOISE}${FINISH}${DAPPLE}
void main(){
  vec4 L=texture(S,P.xz/2.2+.5);vec3 c;
  if(N0.y>.5){
    if(sand>0.){vec2 u=P.xz/2.2+.5;float e=1./512.;float hx=texture(Z,u+vec2(e,0)).r-texture(Z,u-vec2(e,0)).r,hz=texture(Z,u+vec2(0,e)).r-texture(Z,u-vec2(0,e)).r;
      float g=h21(floor(P.xz*620.)),g2=h21(floor(P.xz*300.)+9.);vec3 N=normalize(vec3(-hx*sand/(2.2*2.*e)+(g-.5)*.25,1.,-hz*sand/(2.2*2.*e)+(g2-.5)*.25)),V=normalize(eye-P),H=normalize(sun+V);
      float d=dapple(P.xz),nl=max(0.,dot(N,sun));vec3 al=mix(c0,c1,.35+.5*fbm(P.xz*3.)+.3*(g-.5));
      c=al*(sky*look.w*(.7+.3*N.y)+sunC*look.x*d*(1.-L.a)*nl*1.25)+sunC*step(.985,g)*pow(max(0.,dot(N,H)),8.)*.5*d*(1.-L.a);
    }else c=c0*(.25+.5*fbm(P.xz*9.))*(sky*look.w+sunC*look.x*.3*dapple(P.xz)*(1.-L.a))+c0*L.rgb;
  }else{float a=atan(P.z,P.x);vec2 q=vec2(a*9.,P.y*26.);float f=fbm(q),r=smoothstep(.62,.7,vn(q*2.3));vec3 al=mix(soilA,soilB,f)*(.6+.6*vn(q*6.));al=mix(al,soilB*1.7,r*.6);
    al=mix(al,c1*.55,smoothstep(-.035,.0,P.y+(vn(vec2(a*60.,1.))-.5)*.05));float l=.35+.65*max(0.,dot(N0,normalize(vec3(sun.x,.1,sun.z))));c=al*(sky*look.w*.9+sunC*look.x*l*.55)*smoothstep(-.24,-.02,P.y);}
  o=vec4(finish(c),1.);
}`;
  const PROP_VS = `${HEAD}
layout(location=0) in vec3 p;layout(location=1) in vec3 n;layout(location=2) in mat4 M;layout(location=6) in vec4 col;layout(location=7) in vec4 ex;uniform mat4 VP;out vec3 P,N,Q;out vec4 C,E;
void main(){vec4 w=M*vec4(p,1.);P=w.xyz;mat3 m=mat3(M);N=m*(n/vec3(dot(m[0],m[0]),dot(m[1],m[1]),dot(m[2],m[2])));Q=p;C=col;E=ex;gl_Position=VP*w;}`;
  const PROP_FS = `${HEAD}
in vec3 P,N,Q;in vec4 C,E;uniform vec3 eye,sun,sunC,sky;uniform sampler2D S;out vec4 o;${NOISE}${FINISH}${DAPPLE}
void main(){ // E: pattern, translucency, shine, seed
  vec3 V=normalize(eye-P),n=normalize(N);if(dot(n,V)<0.)n=-n;vec3 al=C.rgb;float pat=E.x;
  if(pat>.5&&pat<1.5){float sp=0.;for(int j=0;j<26;j++){float fj=float(j),y=1.-(fj+.5)/26.*.92,a=fj*2.39996+E.w,q=sqrt(1.-y*y);float r=.075+.085*h21(vec2(fj,E.w));sp=max(sp,1.-smoothstep(r-.025,r+.01,length(normalize(vec3(Q.x,Q.y*1.35+.02,Q.z))-vec3(cos(a)*q,y,sin(a)*q))));}al=mix(al*(.75+.45*smoothstep(0.,.5,Q.y)),vec3(.95,.88,.74),sp*step(.02,Q.y));if(Q.y<.015)al=vec3(.6,.45,.32)*(.6+.4*sin(atan(Q.z,Q.x)*60.));}
  else if(pat<2.5&&pat>1.5){float b=smoothstep(.07,.05,abs(Q.z-.32))+smoothstep(.08,.06,abs(Q.z+.22));al=mix(al,vec3(.95,.93,.88),clamp(b,0.,1.));al=mix(al,vec3(.02),smoothstep(.1,.085,length(vec2(Q.z-.66,Q.y-.18))));al*=.75+.35*smoothstep(-.6,.5,Q.y);}
  else if(pat<3.5&&pat>2.5)al*=.72+.5*vn(vec2(Q.x*26.,Q.z*3.+E.w*20.))-.25*smoothstep(.35,.0,length(Q.xz));
  else if(pat<4.5&&pat>3.5)al*=.55+.8*fbm(Q.xz*2.6+Q.y*2.+E.w*31.)+.25*step(.7,h21(floor(Q.xy*40.)));
  else if(pat<5.5&&pat>4.5){float r=length(Q.yz);al=mix(al*.42,al*1.25,smoothstep(.0,.5,abs(Q.x)*1.6+.25*vn(Q.yz*14.)))*(.85+.25*sin(atan(Q.y,Q.z)*34.));al=mix(al,vec3(.95,.8,.58),smoothstep(.55,.1,r)*.45);}
  else if(pat<6.5&&pat>5.5)al*=.7+.5*vn(vec2(Q.x*20.+Q.z*20.,Q.y*2.5+E.w*9.));
  vec4 L=texture(S,P.xz/2.2+.5);float d=mix(1.,dapple(P.xz),.6),nl=dot(n,sun),sh=1.-L.a*smoothstep(.35,.0,P.y);vec3 H=normalize(sun+V);
  float df=mix(max(0.,nl),nl*.5+.5,E.y*.7+.15);vec3 c=al*(sky*look.w*(.75+.35*n.y)+sunC*look.x*d*sh*df)+al*sunC*look.x*E.y*pow(max(0.,-nl),1.)*.8*d;
  c+=sunC*look.x*pow(max(0.,dot(n,H)),36.)*E.z*sh+al*L.rgb*1.5+al*pow(1.-abs(dot(n,V)),3.)*sky*look.w*.9;c*=mix(.55,1.,smoothstep(-.02,.09,P.y));o=vec4(finish(c),1.);
}`;
  const SPR_VS = `${HEAD}
layout(location=0) in vec4 p;layout(location=1) in vec4 c;layout(location=2) in vec4 k;uniform mat4 VP;uniform vec3 X,Y;out vec2 u;out vec4 C;flat out float K;
void main(){u=vec2(gl_VertexID%2,gl_VertexID/2)*2.-1.;float a=k.y;vec2 q=mat2(cos(a),sin(a),-sin(a),cos(a))*(u*vec2(1.,k.z));vec3 w=p.xyz+(k.w>.5?vec3(q.x,0.,q.y):X*q.x+Y*q.y)*p.w;C=c;K=k.x;gl_Position=VP*vec4(w,1.);}`;
  const SPR_FS = `${HEAD}
in vec2 u;in vec4 C;flat in float K;out vec4 o;
void main(){float r=length(u),a=0.;vec3 c=pow(C.rgb,vec3(1./2.2));float add=0.;
  if(K<.5){a=pow(max(0.,1.-r),2.6)+smoothstep(.16,.05,r);add=1.;}
  else if(K<1.5){vec2 q=u-vec2(0.,.35);float R=length(q),an=atan(q.y,q.x);float ray=smoothstep(.55,.95,abs(cos(an*7.)))*step(q.y,2.);a=(ray*.75+.18)*smoothstep(.64,.52,R)*smoothstep(-.35,-.05,q.y)+smoothstep(.07,.02,abs(u.x))*step(u.y,.35)*step(-.8,u.y)*.8+smoothstep(.13,.08,length((u-vec2(0.,-.82))*vec2(1.2,.6)));if(u.y<-.62)c=vec3(.35,.22,.12);}
  else if(K<2.5){a=smoothstep(1.,.92,r)*(.12+.75*smoothstep(.62,.95,r))+smoothstep(.2,.1,length(u-vec2(-.4,.42)));}
  else if(K<3.5){a=smoothstep(1.,.0,abs(u.x))*(u.y*.5+.5)*.8;}
  else if(K<4.5){a=smoothstep(.12,.0,abs(r-.86));}
  else{a=smoothstep(1.,.8,r)*(.35+.5*smoothstep(.3,1.,r))+smoothstep(.3,.12,length(u-vec2(-.35,.35)));}
  a=clamp(a,0.,1.)*C.a;o=vec4(c*a,a*(1.-add));}`;
  const BG_VS = `${HEAD}
out vec2 u;void main(){u=vec2(gl_VertexID%2,gl_VertexID/2)*4.-1.;gl_Position=vec4(u,.9999,1.);}`;
  const BG_FS = `${HEAD}
in vec2 u;uniform float asp,t;uniform vec3 g0,g1,g2;uniform vec3 pool;out vec4 o;${NOISE}
void main(){vec2 p=u*vec2(asp,1.);float n=fbm(p*1.5+vec2(t*.012,3.)),m=fbm(p*vec2(2.2,3.6)+vec2(-t*.02,9.+n*2.));vec3 c=mix(g0,g1,smoothstep(.25,.8,n));c=mix(c,g2,smoothstep(.52,.8,m)*smoothstep(-.3,1.,u.y)*.75);
  vec2 q=(p-vec2(0.,pool.y))/vec2(pool.x,pool.x*pool.z);c*=1.-.72*smoothstep(1.25,.75,length(q));c*=1.-.35*dot(u*.62,u*.62);c+=(h21(gl_FragCoord.xy)-.5)*.012;o=vec4(pow(max(c,0.),vec3(1./2.2)),1.);}`;

  // ---------- meshes: flat arrays of position + normal, triangles only ----------
  const grid = (nu, nv, f) => { // surface from f(u,v) with smooth normals
    const P = [], out = [], at = (i, j) => P[j * (nu + 1) + i]; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const u = i / nu, v = j / nv, p = f(u, v), e = 1e-3, a = f(u + e, v), b = f(u, v + e), a2 = f(u - e, v), b2 = f(u, v - e); let n = norm(cross(sub(b, b2), sub(a, a2))); if (!isFinite(n[0]) || Math.hypot(...n) < .5) n = [0, 1, 0]; P.push([...p, ...n]); }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) out.push(...at(i, j), ...at(i + 1, j), ...at(i, j + 1), ...at(i + 1, j), ...at(i + 1, j + 1), ...at(i, j + 1)); return out;
  };
  const lathe = (prof, n = 20, m = 14) => { const q = v => { const x = clamp(v, 0, .9999) * (prof.length - 1), i = x | 0, f = x - i, s = f * f * (3 - 2 * f); return [mix(prof[i][0], prof[i + 1][0], f), mix(prof[i][1], prof[i + 1][1], f), s]; }; return grid(n, m, (u, v) => { const [r, y] = q(v); return [Math.cos(u * TAU) * r, y, Math.sin(u * TAU) * r]; }); };
  const SHAPES = {
    tube: grid(8, 1, (u, v) => [Math.cos(u * TAU), v, Math.sin(u * TAU)]),
    ball: grid(20, 14, (u, v) => { const a = u * TAU, b = v * Math.PI; return [Math.cos(a) * Math.sin(b), -Math.cos(b), Math.sin(a) * Math.sin(b)]; }),
    stone: grid(28, 18, (u, v) => { const a = u * TAU, b = v * Math.PI, d = [Math.cos(a) * Math.sin(b), -Math.cos(b), Math.sin(a) * Math.sin(b)], r = 1 + .13 * Math.sin(d[0] * 3 + 1) * Math.cos(d[2] * 2.6) + .07 * Math.sin(d[1] * 5 + d[0] * 4); return [d[0] * r, d[1] * r, d[2] * r]; }),
    petal: grid(8, 8, (u, v) => { const w = Math.sin(Math.min(v * 1.02, 1) ** .62 * Math.PI * .93 + .08) * .5, x = (u - .5) * 2 * w; return [x, .32 * v * v + x * x * .9, v]; }), // lies along +z, curls up
    poppy: grid(12, 8, (u, v) => { const a = (u - .5) * 1.9, r = v ** .8 * (1 - .22 * (2 * u - 1) ** 4) * (1 + .018 * Math.sin(u * 31) * v), q = Math.sin(u * 23) * .03 * v ** 3; return [Math.sin(a) * r, .3 * v * v + .22 * a * a * v + q, Math.cos(a) * r]; }), // one wide, crinkled petal
    shell: grid(16, 72, (u, v) => { const a = v * TAU * 2.7, k = Math.exp(-.2 * a), R = .62 * k, r = .44 * k * (1 - .25 * smooth(.04, 0, v)), b = u * TAU, d = R + r * Math.cos(b); return [r * Math.sin(b) * 1.05, .02 + Math.sin(-a - .5) * -d, Math.cos(-a - .5) * d]; }),
    vane: grid(5, 5, (u, v) => [(u - .5) * .62 * (1 - v * .35), Math.sin(u * 2.6) * .22 * (1 - v * .3), v]),
    cap: lathe([[0, 0], [.55, -.01], [.98, .0], [1.02, .07], [.93, .27], [.7, .47], [.38, .6], [0, .65]].map((p, i) => i ? p : [.12, .1]), 28, 21),
    stem: lathe([[.2, 0], [.15, .2], [.12, .55], [.13, 1]], 14, 9),
    fin: grid(4, 4, (u, v) => [(u - .5) * .06 * (1 - v), (u - .5) * (0.25 + v * 1.1), -v * .75 - Math.abs(u - .5) * v * .25]),
    leaf: (() => { // a maple leaf, folded a little along its veins
      const half = [[0, 1], [.1, .78], [.2, .82], [.17, .5], [.42, .66], [.48, .78], [.6, .62], [.8, .62], [.68, .44], [.8, .3], [.42, .12], [.55, -.08], [.5, -.2], [.16, -.16], [.03, -.22], [.025, -.62]], P = [...half, ...half.slice().reverse().map(([x, z]) => [-x, z])], o = [], y = (x, z) => .1 * Math.abs(x) + .05 * Math.sin(x * 9) * Math.abs(z);
      P.forEach((p, i) => { const q = P[(i + 1) % P.length], N = norm([-(p[0] + q[0]) * .25, 1, .05]); for (const v of [[0, 0], p, q]) o.push(v[0], y(v[0], v[1]), v[1], ...N); }); return o; })()
  };

  return { TAU, clamp, mix, smooth, rgb, sub, dot, cross, norm, mul, SHAPES, SH: { BLADE_VS, BLADE_FS, BASE_VS, BASE_FS, PROP_VS, PROP_FS, SPR_VS, SPR_FS, BG_VS, BG_FS } };
})();

class Patch {
  constructor(canvas, quality = 1) {
    const gl = this.gl = canvas.getContext('webgl2', { antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: false }); if (!gl) throw new Error('no-webgl');
    this.canvas = canvas; this.n = 96; const n2 = this.n * this.n; this.t = 0; this.wind = 1; this.count = Math.round(62000 * quality); this.speed = 0;
    for (const k of ['bx', 'bz', 'vx', 'vz', 'pr', 'ax', 'az']) this[k] = new Float32Array(n2); this.field = new Float32Array(n2 * 4); this.light = new Float32Array(n2 * 4);
    this.ptr = { x: 0, z: 0, px: 0, pz: 0, on: false, down: false, held: 0, vx: 0, vz: 0, seen: -9 }; this.tilt = [0, 0];
    const SH = Ground.SH, prog = (v, f) => { const p = gl.createProgram(); for (const [ty, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const o = gl.createShader(ty); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); gl.attachShader(p, o); } gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p)); const u = {}; for (let i = 0, c = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < c; i++) { const nm = gl.getActiveUniform(p, i).name.replace('[0]', ''); u[nm] = gl.getUniformLocation(p, nm); } return { p, u }; };
    this.P = { blade: prog(SH.BLADE_VS, SH.BLADE_FS), base: prog(SH.BASE_VS, SH.BASE_FS), prop: prog(SH.PROP_VS, SH.PROP_FS), spr: prog(SH.SPR_VS, SH.SPR_FS), bg: prog(SH.BG_VS, SH.BG_FS) };
    const tex = (w, unit) => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); return t; };
    tex(0, 0); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, this.n, this.n, 0, gl.RGBA, gl.FLOAT, null); tex(0, 1); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, this.n, this.n, 0, gl.RGBA, gl.FLOAT, null);
    this.zn = 512; this.z = new Float32Array(512 * 512); tex(0, 2); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, 512, 512, 0, gl.RED, gl.FLOAT, this.z); this.zDirty = true;
    this.empty = gl.createVertexArray();
    // base: top disc and soil wall
    const b = [], ring = 60, seg = 120; const pt = (i, j) => { const r = i / ring, a = j / seg * Math.PI * 2; return [Math.cos(a) * r, 0, Math.sin(a) * r, 0, 1, 0]; };
    for (let i = 0; i < ring; i++) for (let j = 0; j < seg; j++) b.push(...pt(i, j), ...pt(i + 1, j), ...pt(i + 1, j + 1), ...pt(i, j), ...pt(i + 1, j + 1), ...pt(i, j + 1));
    for (let j = 0; j < seg; j++) { const w = (k, y) => { const a = k / seg * Math.PI * 2, r = 1 + (y < -.1 ? -.035 : .004); return [Math.cos(a) * r, y, Math.sin(a) * r, Math.cos(a), 0, Math.sin(a)]; }; for (const [y0, y1] of [[.012, -.08], [-.08, -.19]]) b.push(...w(j, y0), ...w(j, y1), ...w(j + 1, y1), ...w(j, y0), ...w(j + 1, y1), ...w(j + 1, y0)); }
    this.base = this.mesh(b, false); this.meshes = {}; for (const k in Ground.SHAPES) this.meshes[k] = this.mesh(Ground.SHAPES[k], true);
    this.sp = { buf: gl.createBuffer(), vao: gl.createVertexArray(), a: new Float32Array(12 * 4000), n: 0 }; gl.bindVertexArray(this.sp.vao); gl.bindBuffer(gl.ARRAY_BUFFER, this.sp.buf); gl.bufferData(gl.ARRAY_BUFFER, this.sp.a.byteLength, gl.DYNAMIC_DRAW); for (let i = 0; i < 3; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 48, i * 16); gl.vertexAttribDivisor(i, 1); }
    gl.bindVertexArray(null); gl.enable(gl.DEPTH_TEST);
  }
  mesh(data, inst) {
    const gl = this.gl, m = { n: data.length / 6, vao: gl.createVertexArray(), a: new Float32Array(24 * 64), c: 0 }; gl.bindVertexArray(m.vao); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
    for (let i = 0; i < 2; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 24, i * 12); }
    if (inst) { m.buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, m.buf); for (let i = 0; i < 6; i++) { gl.enableVertexAttribArray(2 + i); gl.vertexAttribPointer(2 + i, 4, gl.FLOAT, false, 96, i * 16); gl.vertexAttribDivisor(2 + i, 1); } } return m;
  }
  // add one prop: position, up direction, heading, scale, colour, pattern/translucency/shine/seed
  add(kind, p, up, yaw, s, c, ex = [0, 0, 0, 0]) {
    const { cross, norm } = Ground, m = this.meshes[kind]; if ((m.c + 1) * 24 > m.a.length) { const a = new Float32Array(m.a.length * 2); a.set(m.a); m.a = a; }
    const y = norm(up); let f = Array.isArray(yaw) ? yaw : [Math.sin(yaw), 0, Math.cos(yaw)]; if (!Array.isArray(yaw) && Math.abs(Ground.dot(f, y)) > .98) f = [Math.cos(yaw), .1, -Math.sin(yaw)]; const x = norm(cross(y, f)), z = cross(x, y), o = m.c++ * 24, [a, b, d] = typeof s === 'number' ? [s, s, s] : s;
    m.a.set([x[0] * a, x[1] * a, x[2] * a, 0, y[0] * b, y[1] * b, y[2] * b, 0, z[0] * d, z[1] * d, z[2] * d, 0, p[0], p[1], p[2], 1, c[0], c[1], c[2], 1, ...ex], o);
  }
  // a stalk that bends like the blades around it; returns its tip and direction
  stalk(x, z, len, r, c, lean = [0, 0], ex = [6, .3, .1, 0]) {
    const f = this.at(x, z), bx = lean[0] + f[0] * .55, bz = lean[1] + f[1] * .55, B = Math.min(Math.hypot(bx, bz), 1.5) + 1e-4, d = [bx / Math.hypot(bx, bz), bz / Math.hypot(bx, bz)], K = 5; let p = [x, 0, z], dir = [0, 1, 0];
    for (let i = 0; i < K; i++) { const a = f[2] * 1.2 + B * (i + .5) / K; dir = [d[0] * Math.sin(a), Math.cos(a), d[1] * Math.sin(a)]; const l = len / K; this.add('tube', p, dir, 0, [r, l * 1.06, r], c, ex); p = [p[0] + dir[0] * l, p[1] + dir[1] * l, p[2] + dir[2] * l]; } return { p, dir };
  }
  sprite(kind, x, y, z, size, c, a, ang = 0, stretch = 1, flat = 0) { const s = this.sp; if (s.n < 4000) s.a.set([x, y, z, size, c[0], c[1], c[2], a, kind, ang, stretch, flat], s.n++ * 12); }
  cell(x, z) { const n = this.n; return [Ground.clamp((x / 2.2 + .5) * n - .5, 0, n - 1.001), Ground.clamp((z / 2.2 + .5) * n - .5, 0, n - 1.001)]; }
  at(x, z) { const [a, b] = this.cell(x, z), i = (b | 0) * this.n + (a | 0); return [this.bx[i], this.bz[i], this.pr[i], Math.hypot(this.vx[i], this.vz[i])]; }
  each(x, z, r, f) { const n = this.n, [a, b] = this.cell(x, z), R = r / 2.2 * n; for (let j = Math.max(0, Math.ceil(b - R)); j <= Math.min(n - 1, b + R); j++) for (let i = Math.max(0, Math.ceil(a - R)); i <= Math.min(n - 1, a + R); i++) { const d = Math.hypot(i - a, j - b) / R; if (d < 1) f(j * n + i, (1 - d * d) ** 2, i, j); } }
  push(x, z, fx, fz, r = .2) { this.each(x, z, r, (i, w) => { this.vx[i] += fx * w; this.vz[i] += fz * w; }); }
  press(x, z, r, a) { this.each(x, z, r, (i, w) => { this.pr[i] = Math.max(this.pr[i], Math.min(1, a * w * 1.6)); }); }
  shade(x, z, r, a) { this.each(x, z, r, (i, w) => { this.light[i * 4 + 3] = 1 - (1 - this.light[i * 4 + 3]) * (1 - a * w); }); }
  lamp(x, z, r, c, a) { this.each(x, z, r, (i, w) => { for (let k = 0; k < 3; k++) this.light[i * 4 + k] += c[k] * a * w; }); }

  use(scene) {
    this.sc = scene; for (const k of ['bx', 'bz', 'vx', 'vz', 'pr']) this[k].fill(0); this.t = 20; this.z.fill(0); this.zDirty = true; this.s = scene.init(this) ?? {}; for (const k in this.meshes) this.meshes[k].c = 0; this.sp.n = 0;
  }
  // where on the ground the pointer is
  aim(cx, cy) {
    const { cross, norm, sub } = Ground, c = this.cam ?? this.camera(), w = this.canvas.clientWidth, h = this.canvas.clientHeight, X = (cx / w * 2 - 1) * c.tan * w / h, Y = (1 - cy / h * 2) * c.tan, d = norm([0, 1, 2].map(i => c.f[i] + c.x[i] * X + c.y[i] * Y)), k = (.1 - c.eye[1]) / d[1]; return [c.eye[0] + d[0] * k, c.eye[2] + d[2] * k];
  }
  camera() {
    const { norm, cross, sub, dot, mul } = Ground, asp = this.canvas.width / this.canvas.height || 1, fov = .56, tan = Math.tan(fov / 2), dist = Math.max(1.24 / (tan * asp), 1.2 / tan), el = .82, az = -.22 + this.tilt[0] * .1, e2 = el - this.tilt[1] * .05;
    const eye = [Math.sin(az) * Math.cos(e2) * dist, Math.sin(e2) * dist, Math.cos(az) * Math.cos(e2) * dist], at = [0, asp > 1 ? -.07 : -.02, 0], f = norm(sub(at, eye)), x = norm(cross(f, [0, 1, 0])), y = cross(x, f), n = .3, F = 20;
    const V = new Float32Array([x[0], y[0], -f[0], 0, x[1], y[1], -f[1], 0, x[2], y[2], -f[2], 0, -dot(x, eye), -dot(y, eye), dot(f, eye), 1]), Pm = new Float32Array([1 / (tan * asp), 0, 0, 0, 0, 1 / tan, 0, 0, 0, 0, (F + n) / (n - F), -1, 0, 0, 2 * F * n / (n - F), 0]); return this.cam = { eye, f, x, y, tan, asp, dist, VP: mul(Pm, V) };
  }
  step(dt) {
    const n = this.n, { bx, bz, vx, vz, pr, ax, az } = this, sc = this.sc, p = this.ptr, S = sc.spring ?? { k: 26, c: 3.2, spread: 5, rise: .5 }; this.t += dt;
    // a wandering breeze plays with the patch until someone touches it
    if (this.t - p.seen > 6 && p.seen !== Infinity) { const a = this.t * .55; p.on = true; p.auto = true; p.x = Math.sin(a) * .62 + Math.sin(a * 2.3) * .14; p.z = Math.sin(a * 1.37 + 1) * .6; p.down = sc.autoHold ? sc.autoHold(this.t) : false; }
    const k = Math.min(1, dt * 14), dx = p.x - p.px, dz = p.z - p.pz; p.vx += (dx / Math.max(dt, .004) - p.vx) * k; p.vz += (dz / Math.max(dt, .004) - p.vz) * k; const sp = Math.hypot(p.vx, p.vz), inside = Math.hypot(p.x, p.z) < 1.12; this.speed += (Math.min(sp, 4) * (p.on && inside ? 1 : 0) - this.speed) * k; p.held = p.down && inside ? p.held + dt : 0;
    if (p.on && inside && sp > .02) { const m = Math.min(3, Math.hypot(dx, dz) / .07 | 0) + 1, q = Math.min(1, 3.2 / (sp + .01)) * (p.auto ? .5 : 1); for (let i = 1; i <= m; i++) this.push(p.px + dx * i / m, p.pz + dz * i / m, p.vx * q * dt * 26 / m, p.vz * q * dt * 26 / m, sc.brush ?? .24); }
    if (p.on && inside) sc.touch?.(this, this.s, dt, p, sp); p.px = p.x; p.pz = p.z;
    for (let j = 1; j < n - 1; j++) for (let i = 1; i < n - 1; i++) { const q = j * n + i; ax[q] = bx[q - 1] + bx[q + 1] + bx[q - n] + bx[q + n] - 4 * bx[q]; az[q] = bz[q - 1] + bz[q + 1] + bz[q - n] + bz[q + n] - 4 * bz[q]; }
    const dm = Math.exp(-S.c * dt), rise = Math.exp(-S.rise * dt); for (let q = 0; q < n * n; q++) { vx[q] = (vx[q] + (ax[q] * S.spread * 9 - bx[q] * S.k) * dt) * dm; vz[q] = (vz[q] + (az[q] * S.spread * 9 - bz[q] * S.k) * dt) * dm; bx[q] = Ground.clamp(bx[q] + vx[q] * dt, -2.4, 2.4); bz[q] = Ground.clamp(bz[q] + vz[q] * dt, -2.4, 2.4); pr[q] *= rise; }
    sc.step?.(this, this.s, dt);
  }
  draw() {
    const gl = this.gl, sc = this.sc, L = sc.look, c = this.camera(), n2 = this.n * this.n, F = this.field, G = Ground; gl.viewport(0, 0, this.canvas.width, this.canvas.height); this.light.fill(0); this.sp.n = 0; for (const k in this.meshes) this.meshes[k].c = 0;
    sc.props?.(this, this.s); for (let i = 0; i < n2; i++) { F[i * 4] = this.bx[i]; F[i * 4 + 1] = this.bz[i]; F[i * 4 + 2] = this.pr[i]; }
    gl.activeTexture(gl.TEXTURE0); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, this.n, this.n, gl.RGBA, gl.FLOAT, F); gl.activeTexture(gl.TEXTURE1); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, this.n, this.n, gl.RGBA, gl.FLOAT, this.light); if (this.zDirty) { gl.activeTexture(gl.TEXTURE2); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 512, 512, gl.RED, gl.FLOAT, this.z); this.zDirty = false; }
    const sun = G.norm(L.sun), on = P => { const u = P.u; gl.useProgram(P.p); u.VP && gl.uniformMatrix4fv(u.VP, false, c.VP); u.eye && gl.uniform3fv(u.eye, c.eye); u.sun && gl.uniform3fv(u.sun, sun); u.sunC && gl.uniform3fv(u.sunC, L.sunC); u.sky && gl.uniform3fv(u.sky, L.sky); u.t && gl.uniform1f(u.t, this.t); u.look && gl.uniform4fv(u.look, L.k); u.F && gl.uniform1i(u.F, 0); u.S && gl.uniform1i(u.S, 1); u.Z && gl.uniform1i(u.Z, 2); u.c0 && gl.uniform3fv(u.c0, L.c[0]); u.c1 && gl.uniform3fv(u.c1, L.c[1]); u.c2 && gl.uniform3fv(u.c2, L.c[2]); u.c3 && gl.uniform3fv(u.c3, L.c[3]); return u; };
    gl.disable(gl.BLEND); gl.depthMask(true); gl.clear(gl.DEPTH_BUFFER_BIT | gl.COLOR_BUFFER_BIT);
    let u = on(this.P.bg); gl.uniform1f(u.asp, c.asp); ['g0', 'g1', 'g2'].forEach((k, i) => gl.uniform3fv(u[k], L.bg[i])); const R = 1.18 / (c.dist * c.tan); gl.uniform3fv(u.pool, [R, -.17 * R, .8]); gl.bindVertexArray(this.empty); gl.depthMask(false); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); gl.depthMask(true);
    u = on(this.P.base); if (L.sandC) { gl.uniform3fv(u.c0, L.sandC[0]); gl.uniform3fv(u.c1, L.sandC[1]); } gl.uniform1f(u.sand, sc.sand ?? 0); gl.uniform3fv(u.soilA, L.soil[0]); gl.uniform3fv(u.soilB, L.soil[1]); gl.bindVertexArray(this.base.vao); gl.drawArrays(gl.TRIANGLES, 0, this.base.n);
    u = on(this.P.prop); for (const k in this.meshes) { const m = this.meshes[k]; if (!m.c) continue; gl.bindVertexArray(m.vao); gl.bindBuffer(gl.ARRAY_BUFFER, m.buf); gl.bufferData(gl.ARRAY_BUFFER, m.a.subarray(0, m.c * 24), gl.DYNAMIC_DRAW); gl.drawArraysInstanced(gl.TRIANGLES, 0, m.n, m.c); }
    const b = sc.blade; if (b) { u = on(this.P.blade); gl.uniform1f(u.px, 2 * c.tan / this.canvas.height); gl.uniform1f(u.wind, this.wind); gl.uniform4fv(u.A, [b.h, b.w, b.wind, b.lean]); gl.uniform4fv(u.B, [b.kind, b.dir, b.pace ?? 1, b.seed ?? 0]); gl.uniform2fv(u.gloss, b.gloss); u.spots && gl.uniform4fv(u.spots, b.spots ?? new Float32Array(16)); gl.bindVertexArray(this.empty); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 16, Math.round(this.count * (b.n ?? 1))); }
    if (this.sp.n) { u = on(this.P.spr); gl.uniform3fv(u.X, c.x); gl.uniform3fv(u.Y, c.y); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); gl.bindVertexArray(this.sp.vao); gl.bindBuffer(gl.ARRAY_BUFFER, this.sp.buf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.sp.a.subarray(0, this.sp.n * 12)); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.sp.n); gl.depthMask(true); }
  }
}
