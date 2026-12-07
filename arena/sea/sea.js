/* The sea. WebGL2, no dependencies.
 * Long waves are analytic; everything a fin or a cursor does to the surface is a wave equation
 * solved on the GPU, so the wake and the ripples are computed, never drawn. */

const SIM = 512, SPAN = 22, DX = SPAN / SIM, STEP = 1 / 60;
const MAX_FINS = 6, MAX_DROPS = 8, MAX_BUOYS = 40;

/* ---------- small matrix kit (column major) ---------- */
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = a => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
function perspective(fovy, asp, n, f) {
  const t = 1 / Math.tan(fovy / 2);
  return [t / asp, 0, 0, 0, 0, t, 0, 0, 0, 0, (f + n) / (n - f), -1, 0, 0, 2 * f * n / (n - f), 0];
}
function lookAt(e, c, shiftX = 0) {
  const z = norm(sub(e, c)), up = Math.abs(z[1]) > .999 ? [0, 0, -1] : [0, 1, 0];
  const x = norm(cross(up, z)), y = cross(z, x);
  return [x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, e) + shiftX, -dot(y, e), -dot(z, e), 1];
}
function mul(a, b) {
  const o = new Array(16);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++)
    o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
  return o;
}
function invert(m) {
  const r = new Array(16), i = new Array(16);
  const s = [m[0] * m[5] - m[4] * m[1], m[0] * m[6] - m[4] * m[2], m[0] * m[7] - m[4] * m[3],
    m[1] * m[6] - m[5] * m[2], m[1] * m[7] - m[5] * m[3], m[2] * m[7] - m[6] * m[3]];
  const c = [m[8] * m[13] - m[12] * m[9], m[8] * m[14] - m[12] * m[10], m[8] * m[15] - m[12] * m[11],
    m[9] * m[14] - m[13] * m[10], m[9] * m[15] - m[13] * m[11], m[10] * m[15] - m[14] * m[11]];
  const d = 1 / (s[0] * c[5] - s[1] * c[4] + s[2] * c[3] + s[3] * c[2] - s[4] * c[1] + s[5] * c[0]);
  r[0] = (m[5] * c[5] - m[6] * c[4] + m[7] * c[3]) * d; r[1] = (-m[1] * c[5] + m[2] * c[4] - m[3] * c[3]) * d;
  r[2] = (m[13] * s[5] - m[14] * s[4] + m[15] * s[3]) * d; r[3] = (-m[9] * s[5] + m[10] * s[4] - m[11] * s[3]) * d;
  r[4] = (-m[4] * c[5] + m[6] * c[2] - m[7] * c[1]) * d; r[5] = (m[0] * c[5] - m[2] * c[2] + m[3] * c[1]) * d;
  r[6] = (-m[12] * s[5] + m[14] * s[2] - m[15] * s[1]) * d; r[7] = (m[8] * s[5] - m[10] * s[2] + m[11] * s[1]) * d;
  r[8] = (m[4] * c[4] - m[5] * c[2] + m[7] * c[0]) * d; r[9] = (-m[0] * c[4] + m[1] * c[2] - m[3] * c[0]) * d;
  r[10] = (m[12] * s[4] - m[13] * s[2] + m[15] * s[0]) * d; r[11] = (-m[8] * s[4] + m[9] * s[2] - m[11] * s[0]) * d;
  r[12] = (-m[4] * c[3] + m[5] * c[1] - m[6] * c[0]) * d; r[13] = (m[0] * c[3] - m[1] * c[1] + m[2] * c[0]) * d;
  r[14] = (-m[12] * s[3] + m[13] * s[1] - m[14] * s[0]) * d; r[15] = (m[8] * s[3] - m[9] * s[1] + m[10] * s[0]) * d;
  return r;
}

/* ---------- long waves, shared by CPU and GPU ---------- */
const WAVES = [[13, .30], [8.7, -.22], [6.2, .62], [4.4, -.5], [3.15, .15], [2.3, .95], [1.65, -.8], [1.2, .4]]
  .map(([L, a]) => { const k = 2 * Math.PI / L; return [Math.cos(a), Math.sin(a), k, L * .0062]; });

const GLSL_COMMON = `#version 300 es
precision highp float; precision highp sampler2D;
uniform vec3 uCam, uSun, uSunC, uSkyH, uSkyT, uDeep, uScat, uFogC;
uniform float uFog, uT, uFlow, uAmp, uExp, uDisc, uGrain; uniform vec2 uRes;
uniform vec4 uW[8];
float hash(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float vnoise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*f*(f*(f*6.-15.)+10.);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<5;i++){ s+=a*vnoise(p); p=mat2(1.6,1.2,-1.2,1.6)*p+7.3; a*=.5; } return s; }
vec3 skyBase(vec3 d){
  float y=max(d.y,0.);
  vec3 c=mix(uSkyH,uSkyT,1.-exp(-y*2.6));
  float s=max(dot(d,uSun),0.);
  c+=uSunC*(pow(s,60.)*.42+pow(s,14.)*.20+pow(s,3.5)*.11);
  return c;
}
vec3 skyFull(vec3 d){
  vec3 c=skyBase(d);
  float y=max(d.y,.0);
  vec2 q=d.xz/(y+.16);
  float n=fbm(q*.9+vec2(uT*.012,0.)+fbm(q*1.7)*.6);
  c*=mix(1.,.86+.26*n,smoothstep(.0,.16,y));
  float s=max(dot(d,uSun),0.);
  c+=uSunC*smoothstep(.99938,.99962,s)*1.0*uDisc*smoothstep(-.01,.05,y);
  return c;
}
vec3 fogged(vec3 c,vec3 p){
  float d=length(p-uCam);
  float f=1.-exp(-pow(d*uFog,1.35));
  vec3 dir=(p-uCam)/d; dir.y=abs(dir.y)*.2;
  return mix(c,skyBase(normalize(dir))*.985,f);
}
`;

const GLSL_OUT = `
vec3 finish(vec3 c){
  c*=uExp;
  c=(c*(2.51*c+.03))/(c*(2.43*c+.59)+.14);
  c=pow(clamp(c,0.,1.),vec3(1./2.2));
  vec2 u=gl_FragCoord.xy/uRes-.5; c*=1.-dot(u,u)*.22;
  c+=(hash(gl_FragCoord.xy+fract(uT)*61.)-.5)*uGrain;
  return c;
}
`;

const VS_FULL = `#version 300 es
in vec2 a; out vec2 vUv; void main(){ vUv=a*.5+.5; gl_Position=vec4(a,.99999,1.); }`;

const FS_SIM = `#version 300 es
precision highp float; precision highp sampler2D;
in vec2 vUv; out vec4 o;
uniform sampler2D uPrev; uniform int uShift; uniform float uC, uDt;
uniform vec4 uDrops[${MAX_DROPS}]; uniform int uNDrops;
uniform vec4 uFinS[${MAX_FINS}]; uniform vec2 uPatchC; uniform float uFinK[${MAX_FINS}], uPh;
vec4 at(ivec2 p){ p.x-=uShift; if(p.x<0||p.y<0||p.x>=${SIM}||p.y>=${SIM}) return vec4(0.); return texelFetch(uPrev,p,0); }
void main(){
  ivec2 p=ivec2(gl_FragCoord.xy);
  vec4 c=at(p);
  float l=at(p+ivec2(-1,0)).x,r=at(p+ivec2(1,0)).x,u=at(p+ivec2(0,1)).x,d=at(p+ivec2(0,-1)).x;
  float a=at(p+ivec2(-1,-1)).x,b=at(p+ivec2(1,-1)).x,e=at(p+ivec2(-1,1)).x,f=at(p+ivec2(1,1)).x;
  float lap=(4.*(l+r+u+d)+a+b+e+f-20.*c.x)/(6.*${DX.toFixed(8)}*${DX.toFixed(8)});
  float h=c.x,v=c.y,foam=c.z;
  vec2 w=(gl_FragCoord.xy/${SIM}.-.5)*${SPAN.toFixed(1)}+uPatchC;
  v+=uDt*uC*uC*lap;
  for(int i=0;i<uNDrops;i++){ vec2 q=w-uDrops[i].xy; float R=uDrops[i].z; float g=dot(q,q)/(R*R);
    v+=uDrops[i].w*(1.-g*.9)*exp(-g); foam+=abs(uDrops[i].w)*.018*exp(-g*1.4); }
  for(int i=0;i<${MAX_FINS};i++){ if(uFinK[i]<=0.) continue;
    vec2 q=(w-uFinS[i].xy)/max(uFinS[i].w,.3); float cs=cos(uFinS[i].z),sn=sin(uFinS[i].z); q=mat2(cs,sn,-sn,cs)*q;
    vec2 bow=q-vec2(-.58,0.),st=q-vec2(.56,0.);
    v+=uDt*uFinK[i]*(1.+.5*sin(uPh*8.3)+.28*sin(uPh*13.7+1.))*(4.6*exp(-dot(bow*vec2(5.,9.),bow*vec2(5.,9.)))-4.4*exp(-dot(st*vec2(4.,8.),st*vec2(4.,8.))));
    foam+=uDt*uFinK[i]*(9.*exp(-dot((q-vec2(.62,0.))*vec2(3.2,9.),(q-vec2(.62,0.))*vec2(3.2,9.)))
      +4.*exp(-dot((q-vec2(-.50,0.))*vec2(7.,9.),(q-vec2(-.56,0.))*vec2(7.,9.)))); }
  v*=exp(-uDt*.55); h+=uDt*v; h+=.020*lap*${(DX * DX).toFixed(9)}; h*=exp(-uDt*.10);
  foam+=uDt*1.2*smoothstep(1.3,4.,-lap*.6)*smoothstep(.01,.05,h);
  foam*=exp(-uDt*.42); foam=clamp(foam,0.,1.4);
  vec2 k=abs(gl_FragCoord.xy/${SIM}.-.5); float edge=smoothstep(.5,.43,max(k.x,k.y));
  h*=mix(.93,1.,edge); v*=mix(.9,1.,edge); foam*=mix(.96,1.,edge);
  o=vec4(clamp(h,-.4,.4),clamp(v,-4.,4.),foam,1.);
}`;

const GLSL_WAVES = `
float bigH(vec2 p,float t){ float h=0.; p.x-=uFlow;
  for(int i=0;i<8;i++){ vec4 w=uW[i]; h+=w.w*sin(w.z*dot(w.xy,p)-sqrt(9.81*w.z)*t); } return h*uAmp; }
/* one long swell. uSw: direction, how far along it the crest is, height. uSwB: width, crest length, centre of the crest */
uniform vec4 uSw,uSwB;
vec3 swell(vec2 p){ float l=dot(vec2(-uSw.y,uSw.x),p)-uSwB.z,g=(dot(uSw.xy,p)-uSw.z+l*l*.010+.34*sin(l*.47+1.)+.13*sin(l*1.13))/uSwB.x;
  float e=uSw.w*exp(-g*g)*exp(-l*l/(uSwB.y*uSwB.y)); return vec3((1.-.5*g*g)*e,-g*(3.-g*g)*e/uSwB.x,g); }
`;

const VS_WATER = GLSL_COMMON + GLSL_WAVES + `
in vec2 a; uniform mat4 uVP,uInv; uniform float uHor,uSplit; uniform sampler2D uSim,uSim2; uniform vec4 uPatch;
out vec3 vP; out vec2 vQ; out float vSide;
void main(){
  vec2 n=vec2((a.x*2.-1.)*1.3,mix(-1.3,uHor,a.y));
  vec4 p0=uInv*vec4(n,-1.,1.),p1=uInv*vec4(n,1.,1.);
  vec3 A=p0.xyz/p0.w,B=p1.xyz/p1.w,d=normalize(B-A);
  float t=d.y<-.0004?-uCam.y/d.y:4000.; t=min(t,4000.);
  vec3 P=uCam+d*t; P.y=0.; vQ=P.xz;
  float dist=length(P-uCam);
  float live=step(uSplit,n.x); vSide=n.x;
  float h=bigH(P.xz,uT)*exp(-dist*.012); if(uSw.w>.0005) h+=swell(P.xz).x;
  vec2 uv=(P.xz-uPatch.xy)/uPatch.z+.5;
  if(uv.x>0.&&uv.y>0.&&uv.x<1.&&uv.y<1.) h+=live>.5?textureLod(uSim,uv,0.).x:textureLod(uSim2,uv,0.).x;
  P.y=h; vP=P; gl_Position=uVP*vec4(P,1.);
}`;

const FS_WATER = GLSL_COMMON + GLSL_OUT + GLSL_WAVES + `
in vec3 vP; in vec2 vQ; in float vSide; out vec4 o;
uniform sampler2D uSim,uSim2,uFinT,uBedT,uSharkT; uniform vec4 uPatch,uShade; float lv=1.; vec4 simAt(vec2 u){ return lv>.5?textureLod(uSim,u,0.):textureLod(uSim2,u,0.); } uniform float uSplit,uBed,uBedD,uBedS,uChop,uLampI,uFoamK,uIso; float gH=0.; uniform vec2 uBedC;
uniform vec4 uFins[${MAX_FINS}]; uniform vec3 uFinR[${MAX_FINS}]; uniform int uNFins; uniform vec3 uFinC,uLamp,uLampC;
void main(){
  vec3 V=uCam-vP; float dist=length(V); V/=dist;
  float px=max(length(dFdx(vQ)),length(dFdy(vQ)));
  float lost=0.; vec2 s=vec2(0.);
  vec2 p=vQ; p.x-=uFlow; float gusty=1.;
  if(uSw.w>.0005){ vec3 sw=swell(vQ); s+=uSw.xy*sw.y; float gz=(sw.z+1.1)*.55; gusty+=uSwB.w*exp(-gz*gz); }
  for(int i=0;i<8;i++){ vec4 w=uW[i]; float at=1.-smoothstep(.25,.9,px*w.z/3.14159);
    float ph=w.z*dot(w.xy,p)-sqrt(9.81*w.z)*uT; s+=w.xy*w.w*w.z*cos(ph)*at*uAmp; lost+=(1.-at)*.5*pow(w.w*w.z*uAmp,2.); }
  /* fine chop: sharp-crested waves, each bent by the ones before it */
  float k=4.6,amp=.047*uChop; vec2 q=p; float gust=(.40+1.0*smoothstep(.22,.8,fbm(p*.055+vec2(uT*.02,3.))))*gusty;
  q+=.55*vec2(vnoise(p*.43+uT*.05)-.5,vnoise(p*.43+19.-uT*.04)-.5);
  for(int i=0;i<24;i++){
    float fi=float(i); float da=(hash(vec2(fi*1.37,8.1))-.5)*4.6+.22; vec2 d=vec2(cos(da),sin(da));
    float at=1.-smoothstep(.30,1.1,px*k/3.14159);
    if(at>.002){ float ph=k*dot(d,q)-sqrt(9.81*k)*uT+fi*2.1; float e=exp(sin(ph)-1.);
      vec2 g=d*amp*gust*(e*cos(ph)*1.5+.35*cos(ph*.73+fi)); s+=g*at; q+=d*amp*e*.55/k*3.; }
    lost+=(1.-at)*.26*amp*amp*gust*gust; k*=1.168; amp*=.962;
  }
  float mic=exp(-dist*.16)*uChop; if(mic>.01){ vec2 mp=p*9.; float e0=vnoise(mp+uT*.8),e1=vnoise(mp+vec2(.07,0.)+uT*.8),e2=vnoise(mp+vec2(0.,.07)+uT*.8); s+=vec2(e1-e0,e2-e0)*.62*mic*gust;
    mp=p*27.; e0=vnoise(mp-uT*1.3);e1=vnoise(mp+vec2(.07,0.)-uT*1.3);e2=vnoise(mp+vec2(0.,.07)-uT*1.3); s+=vec2(e1-e0,e2-e0)*.40*mic*gust; }
  float live=step(uSplit,vSide);
  vec2 uv=(vQ-uPatch.xy)/uPatch.z+.5; float foam=0.,lapl=0.; vec2 sg=vec2(0.);
  if(uv.x>.003&&uv.y>.003&&uv.x<.997&&uv.y<.997){
    float e=1./${SIM}.;
    lv=live; vec4 c=simAt(uv); float l=simAt(uv-vec2(e,0)).x,r=simAt(uv+vec2(e,0)).x,dn=simAt(uv-vec2(0,e)).x,up=simAt(uv+vec2(0,e)).x;
    sg=vec2(r-l,up-dn)/(2.*${DX.toFixed(8)}); foam=c.z; gH=c.x; lapl=(l+r+up+dn-4.*c.x)/${(DX * DX).toFixed(9)};
    s+=sg;
  }
  /* where a fin cuts the water: froth piled at its leading edge, a little along its flank, a short trail behind */
  for(int i=0;i<uNFins;i++){ if(uFinR[i].z>.5) continue;
    vec2 d=vQ-uFins[i].xz; float cs=cos(uFinR[i].x),sn=sin(uFinR[i].x); vec2 l=vec2(d.x*cs-d.y*sn,d.x*sn+d.y*cs)/uFins[i].w;
    if(l.x<-.9||l.x>1.6||abs(l.y)>.5) continue;
    float b=exp(-(l.x+.56)*(l.x+.56)*60.),e=(l.x-clamp(l.x,-.56,.3))*(l.x<-.56?3.:1.),t=max(l.x-.3,0.),w=.05+.12*t;
    foam+=uFinR[i].y*(exp(-(e*e+l.y*l.y)/(.014+.028*b))*(.36+.7*b)+.55*step(.3,l.x)*exp(-t*2.)*exp(-l.y*l.y/(w*w))); }
  vec3 N=normalize(vec3(-s.x,1.,-s.y));
  float nv=max(dot(N,V),.0);
  if(dot(N,V)<.02){ N=normalize(N+V*(.02-dot(N,V))); nv=.02; }
  float sig=sqrt(lost+.0012);
  float F=.02+.98*pow(max(1.-nv,0.),5.)/(1.+14.*sig);
  vec3 R=reflect(-V,N); R.y=abs(R.y)+sig*.18; R=normalize(R);
  vec3 refl=skyBase(R);
  /* clouds only where the surface is close enough to resolve them */
  refl*=mix(1.,.88+.22*fbm(R.xz/(R.y+.2)*1.1+vec2(uT*.012,0.)),exp(-dist*.03));
  for(int i=0;i<uNFins;i++){
    vec3 fr=uFinR[i]; vec3 nf=vec3(sin(fr.x),0.,cos(fr.x)),tf=vec3(cos(fr.x),0.,-sin(fr.x));
    vec3 to=vec3(uFins[i].x,uFins[i].y,uFins[i].z)-vP; float den=dot(nf,R); float t=dot(nf,to)/(abs(den)<1e-4?1e-4:den);
    if(t>0.&&t<60.){ vec3 h=R*t-to; vec2 l=vec2(dot(h,tf),h.y)/uFins[i].w; vec2 fu=vec2(l.x/1.7+.5,l.y/1.5+.12);
      if(fu.x>0.&&fu.x<1.&&fu.y>0.&&fu.y<1.){ float m=textureLod(uFinT,fu,clamp(2.+log2(1.+t*sig*26.),0.,6.)).r; refl=fr.z>.5?mix(refl,uSkyH*1.35+uSunC*.20,m*.5*fr.y):mix(refl,uFinC,m*.93*fr.y); } }
  }
  /* body colour: dark from above, lit through the crests */
  float crest=clamp((vP.y-gH*.75)*2.6+.32+sg.x*.12,0.,1.1);
  float back=pow(max(dot(-V,normalize(vec3(uSun.x,.12,uSun.z))),0.),3.);
  vec3 body=mix(uDeep,uScat,.22*crest+.34*crest*back+.18*length(s)*back);
  if(uBed>.001){
    vec3 T=refract(-V,N,.752); float path=uBedD/max(-T.y,.12); vec3 Q=vP+T*path; vec2 bu=(Q.xz-uBedC)/uBedS;
    vec3 bed=texture(uBedT,vec2(bu.x+.5,.5-bu.y)).rgb;
    float sand=fbm(Q.xz*9.)*.5+fbm(Q.xz*41.)*.5; bed*=.90+.2*sand;
    vec2 cq=Q.xz*1.6; float ca=0.;
    for(int i=0;i<3;i++){ float fi=float(i); vec2 z=cq*(1.+fi*.55)+vec2(uT*.21,-uT*.17)*(1.+fi*.3)+s*.5; z+=.45*vec2(sin(z.y*1.7+uT*.6+fi),cos(z.x*1.5-uT*.5+fi)); float n=abs(sin(z.x)+sin(z.y*1.13+sin(z.x*.7))); ca+=pow(1.-min(n*.55,1.),6.)/(1.+fi*.4); }
    bed*=1.+ca*.34-clamp(lapl*.010,-.42,.5);
    if(uShade.w>.001){ vec2 sq=Q.xz-uShade.xy; float cs=cos(uShade.z),sn=sin(uShade.z); sq=vec2(sq.x*cs+sq.y*sn,-sq.x*sn+sq.y*cs)/4.5; float tail=smoothstep(-.12,.5,sq.x); sq.y+=sin(uT*2.6-sq.x*5.)*.055*tail; sq+=s*.02;
      vec2 su=sq+.5; if(su.x>0.&&su.y>0.&&su.x<1.&&su.y<1.) bed*=1.-.74*uShade.w*textureLod(uSharkT,su,2.2).r; }
    vec3 ab=exp(-vec3(.50,.17,.135)*path);
    body=mix(body,bed*ab+uDeep*1.15*(1.-ab),uBed);
  }
  vec3 col=mix(body,refl,clamp(F,0.,1.));
  /* sun on the water */
  vec3 H=normalize(uSun+V); float nh=max(dot(N,H),0.02); float t2=(1.-nh*nh)/(nh*nh);
  float a2=2.*lost+.0032; col+=uSunC*exp(-t2/a2)/a2*.0105*(.25+F*3.)*(1.-uBed*.6);
  if(uLampI>.001){ vec3 L=uLamp-vP; float ld=length(L); L/=ld; vec3 H2=normalize(L+V); float n2=max(dot(N,H2),.02); float tt=(1.-n2*n2)/(n2*n2);
    float a3=2.*lost+.006; col+=uLampC*uLampI*(min(exp(-tt/a3)/a3*.085*(.35+F*3.)/(1.+ld*ld*.02),.75)*smoothstep(2.,8.,dist)+.010*max(N.y*L.y+.08,0.)/(1.+ld*ld*.45)); }
  /* foam: broken into bubbles so it never reads as paint */
  vec2 fp=vQ; fp.x-=uFlow; float f1=fbm(fp*5.+s*1.2),f2=fbm(fp*19.+s*2.),f3=vnoise(fp*70.);
  float lace=smoothstep(.30,.72,f1*.62+f2*.42); float fm=smoothstep(.10,.85,foam*(.35+1.15*lace)-.30*(1.-f2))*uFoamK; fm*=.72+.28*f3;
  vec3 fcol=(uSkyH*1.05+uSunC*.18)*(.72+.38*f2); col=mix(col,fcol,clamp(fm,0.,.92));
  if(uIso>.002){ float hh=(bigH(vQ,uT)*.55+gH*1.25+.5*vnoise(vQ*.35+uT*.03)*.05)*42.; float w=fwidth(hh)*.85; float l=abs(fract(hh-.5)-.5); float ln=1.-smoothstep(w*.55,w*1.35,l);
    float h5=hh*.2,w5=fwidth(h5)*.85; float l5=1.-smoothstep(w5*1.1,w5*2.0,abs(fract(h5-.5)-.5)); ln*=(1.-smoothstep(.22,.6,w))*smoothstep(.0015,.010,w); l5*=1.-smoothstep(.2,.5,w5);
    col=mix(col,vec3(.80,.86,.87),clamp(ln*.34+l5*.62,0.,.9)*uIso); }
  col=fogged(col,vP);
  o=vec4(finish(col),1.);
}`;

const FS_SKY = GLSL_COMMON + GLSL_OUT + `
in vec2 vUv; out vec4 o; uniform mat4 uInv;
void main(){ vec2 n=vUv*2.-1.; vec4 p0=uInv*vec4(n,-1.,1.),p1=uInv*vec4(n,1.,1.); vec3 d=normalize(p1.xyz/p1.w-p0.xyz/p0.w);
  float b=exp(-max(d.y,0.)*26.*(uFog*18.)); vec3 e=normalize(vec3(d.x,max(d.y,0.),d.z));
  vec3 c=mix(skyFull(e),skyBase(normalize(vec3(d.x,max(d.y,0.)*.2,d.z)))*.985,b);
  o=vec4(finish(c),1.); }`;

const GHOST = `/* what would have happened: the morning mist, holding a fin's shape */
vec4 ghost(vec3 N,vec3 V){ float nv=max(dot(N,V),0.),rim=pow(1.-nv,2.6); vec3 d=-V; vec3 mist=skyBase(normalize(vec3(d.x,abs(d.y)*.2,d.z)));
  float w=fbm(vec2(vP.x*1.5-uT*.14,vY*3.4+uT*.03)+fbm(vP.xy*1.2+uT*.04)*1.1);
  float lit=clamp(.30+1.3*N.x+.9*(w-.5)-.26*vY,0.,1.);
  vec3 c=mix(mix(uSkyH,vec3(dot(uSkyH,vec3(.333))),.25)*.60,mist*.74,lit)+(mist*.5+uSunC*.12)*rim;
  float a=(.86+.16*(w-.5)+.30*rim)*smoothstep(.02,.50,vY+.30*(w-.5));
  return vec4(c,clamp(a,0.,.95)); }
`;
/* day: with the pale fin and the grey of daylight. Without it this is exactly the gate's own shader, so nothing about the Arena can drift. */
const meshVS = day => GLSL_COMMON + `
in vec3 a,n; in vec4 iP; in vec4 iR; uniform mat4 uVP; out vec3 vP,vN; out float vY; out vec2 vF; flat out float vVis,vS${day ? ',vGhost' : ''};
void main(){ float c=cos(iR.x),s=sin(iR.x),cr=cos(iR.y),sr=sin(iR.y);
  vec3 p=a*iP.w,m=n; p=vec3(p.x,p.y*cr-p.z*sr,p.y*sr+p.z*cr); m=vec3(m.x,m.y*cr-m.z*sr,m.y*sr+m.z*cr);
  p=vec3(p.x*c+p.z*s,p.y,-p.x*s+p.z*c); m=vec3(m.x*c+m.z*s,m.y,-m.x*s+m.z*c);
  vY=a.y; vF=vec2(a.x,n.x); vS=iP.w; vP=p+iP.xyz; vN=m; vVis=iR.z;${day ? ' vGhost=iR.w;' : ''} gl_Position=uVP*vec4(vP,1.); }`;
const meshFS = day => GLSL_COMMON + GLSL_OUT + GLSL_WAVES + `
in vec3 vP,vN; in float vY; in vec2 vF; flat in float vVis,vS${day ? ',vGhost' : ''}; out vec4 o; uniform vec3 uAlb,uLamp,uLampC; uniform float uLampI,uRough,uFin;
${day ? GHOST : ''}void main(){ vec3 V=normalize(uCam-vP),N=normalize(vN); if(dot(N,V)<0.) N=-N;
${day ? `  if(vGhost>.5){ vec4 g=ghost(N,V); float k=clamp(vVis*1.9-.9*(1.-smoothstep(0.,.75,vY)),0.,1.); o=vec4(finish(g.rgb),g.a*k*k*(3.-2.*k)); return; }
` : ''}  /* a fin: the water meets it on a moving line, piled against the leading edge and ragged along the flank, not a level cut */
  float ha=vY,xe=1.;
  if(uFin>.5){ float wl=bigH(vP.xz,uT)*exp(-length(vec3(vP.x,0.,vP.z)-uCam)*.012); xe=vF.x+.62-.37*max(vY-(vP.y-wl)/vS,0.);
    ha=(vP.y-wl)/vS-.065*exp(-xe*xe*40.)-.024*vnoise(vec2(vF.x*7.-uT*1.1,vS*13.))-.012*vnoise(vec2(vF.x*23.-uT*3.,vS*7.)); if(ha<0.) discard; }
  vec2 sk=vec2(vP.x+vP.z*.6,vY); float n1=fbm(vec2(sk.x*1.7,sk.y*5.)),n2=fbm(vec2(sk.x*9.,sk.y*34.)),n3=vnoise(vec2(sk.x*60.,sk.y*190.));
  N=normalize(N+vec3((n1-.5)*1.3+(n2-.5)*.5,(n2-.5)*.5+(n3-.5)*.22,(n3-.5)*.2)*.085);
  float up=.5+.5*N.y; vec3 amb=mix(uDeep*.6+uSkyH*.13,uSkyT*.60+uSkyH*.26,up); amb*=mix(1.35,.50,smoothstep(0.,1.05,vY));
  float side=dot(N,normalize(vec3(uSun.x*.6-.75,.20,.05))); amb*=.50+.95*smoothstep(-.35,.75,side);
  float run=smoothstep(.45,.62,fbm(vec2(sk.x*16.,sk.y*3.-uT*.35)))*(1.-smoothstep(.05,.55,ha));
  float wet=clamp(1.-smoothstep(.02,.16,ha-.05*n1)+run*.55,0.,1.); vec3 alb=uAlb*(1.-.5*wet)*(.74+.40*n1+.16*n3);
  vec3 c=alb*amb*1.15+alb*uSunC*max(dot(N,uSun),0.)*.8;
  float nv=max(dot(N,V),0.); float F=.04+.96*pow(max(1.-nv,0.),4.2); vec3 R=reflect(-V,N);
  vec3 env=mix(mix(uDeep,skyBase(vec3(R.x,abs(R.y),R.z)),.25),skyBase(vec3(R.x,abs(R.y),R.z)),smoothstep(-.35,.35,R.y));
  c+=env*F*mix(.42,1.25,wet)*uRough; c+=(uSkyH*.55+uSunC*.5)*pow(max(1.-nv,0.),2.4)*.55*uRough*(.6+.7*n2);
  vec3 H=normalize(uSun+V); c+=uSunC*pow(max(dot(N,H),0.),70.)*.55*F*8.*uRough; c+=uSkyH*pow(max(dot(N,normalize(normalize(vec3(-.65,.55,.5))+V)),0.),22.)*(.05+.16*wet)*uRough*(.5+.9*n2);
  /* in the fog a fin's skin takes the fog's own light: more of it away from the dark sea and on the rounded leading edge,
     less where it is wet; flecks of light where the water wets it, and froth where the water piles at the leading edge */
  if(uFin>.5){ c+=uSkyH*(.02+.34*smoothstep(0.,.95,ha)+.36*smoothstep(.15,.8,-vF.y))*(.62+.76*n1)*(1.-.45*wet)
      +skyBase(normalize(vec3(R.x,abs(R.y)*.2,R.z)))*.9*(1.-smoothstep(0.,.025,ha))*smoothstep(.45,.7,n2);
    c=mix(c,(uSkyH*1.05+uSunC*.18)*(.72+.38*n2),exp(-xe*xe*60.)*(1.-smoothstep(0.,.07,ha))*smoothstep(.35,.75,n2)*.55); }
  if(uLampI>.001){ vec3 L=uLamp-vP; float d=length(L); c+=uLampC*uLampI*(alb*2.+.012)*max(dot(N,L/d),0.)/(1.+d*d*.9)*2.2; }
  c=mix(c,dot(c,vec3(.3,.6,.1))*vec3(.93,1.,1.07),.94); if(uLampI>.001){ vec3 L2=uLamp-vP; float d2=length(L2); c+=uLampC*uLampI*uAlb*max(dot(N,L2/d2),0.)/(1.+d2*d2*.9)*1.6; }
  c=fogged(c,vP);${day ? ' c=mix(c,dot(c,vec3(.3,.6,.1))*vec3(.93,1.,1.06),.86*uDisc);' : ''} o=vec4(finish(c),vVis); }`;

const FS_GLOW = GLSL_COMMON + GLSL_OUT + `
in vec2 vUv; out vec4 o; uniform vec3 uG; uniform vec3 uLampC; uniform float uLampI;
void main(){ vec2 d=(gl_FragCoord.xy-uG.xy)/uRes.y; float r=length(d)*uG.z; float g=exp(-r*r*5200.)*3.2+.20/(1.+r*r*620.)+.03*exp(-r*6.);
  vec3 c=uLampC*g*uLampI; c=1.-exp(-c*1.4); c+=(hash(gl_FragCoord.xy+uT)-.5)*.012*min(1.,g*8.*uLampI); o=vec4(max(c,0.),1.); }`;

/* ---------- the fin: the logo's sweep drawn as a dorsal fin (a full leading edge, a hooked trailing edge), lofted ---------- */
const bez = (p, t) => { const u = 1 - t; return [0, 1].map(i => u * u * u * p[0][i] + 3 * u * u * t * p[1][i] + 3 * u * t * t * p[2][i] + t * t * t * p[3][i]); };
const LEAD = [[5.36, 26], [8.05, 18.2], [13.27, 8.07], [23.69, 4.56]], TRAIL = [[24.77, 26], [20.45, 22.88], [19.02, 14.31], [23.69, 4.56]];
const toLocal = ([x, y]) => [(x - 16.5) / 23 * 1.28, (26 - y) / 23 * 1.18], TOP = toLocal(LEAD[3])[1];
function edgeAt(curve) {
  const pts = []; for (let i = 0; i <= 240; i++) pts.push(toLocal(bez(curve, i / 240)));
  return y => { if (y <= 0) return pts[0][0]; for (let i = 1; i < pts.length; i++) if (pts[i][1] >= y) { const a = pts[i - 1], b = pts[i], f = (y - a[1]) / ((b[1] - a[1]) || 1); return a[0] + (b[0] - a[0]) * f; } return pts[240][0]; };
}
function finMesh() {
  const L = edgeAt(LEAD), T = edgeAt(TRAIL), rows = 64, around = 72, V = [], I = [];
  const pt = (j, i) => {
    const f = j / rows, y = -.4 + (TOP + .4) * (1 - Math.pow(1 - f, 1.35)); let x0 = L(Math.max(y, 0)), x1 = T(Math.max(y, 0));
    if (y < 0) { x0 -= -y * .32; x1 += -y * .1; } const ch = Math.max(x1 - x0, .002);
    const a = i / around * 2 * Math.PI, u = .5 + .5 * Math.cos(a), sgn = Math.sin(a) >= 0 ? 1 : -1;
    const tau = (.150 + .012 * Math.max(0, 1 - y / .5)) * Math.min(1, ch / .22 + .25);
    const th = 5 * tau * ch * (.2969 * Math.sqrt(u) - .126 * u - .3516 * u * u + .2843 * u * u * u - .1036 * u * u * u * u);
    return [x0 + ch * u, Math.min(y, TOP), sgn * Math.max(th, Math.min(.007, ch * .2))];
  };
  const g = []; for (let j = 0; j <= rows; j++) { g.push([]); for (let i = 0; i <= around; i++) g[j].push(pt(j, i)); }
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= around; i++) {
    const a = g[j][(i + 1) % around] || g[j][1], b = g[j][(i - 1 + around) % around], c = g[Math.min(j + 1, rows)][i], d = g[Math.max(j - 1, 0)][i];
    let n = norm(cross(sub(c, d), sub(a, b))); const s = g[j][i][2] >= 0 ? 1 : -1; if (n[2] * s < 0) n = n.map(v => -v);
    V.push(...g[j][i], ...n);
  }
  const w = around + 1; for (let j = 0; j < rows; j++) for (let i = 0; i < around; i++) { const q = j * w + i; I.push(q, q + w, q + 1, q + 1, q + w, q + w + 1); }
  return { V: new Float32Array(V), I: new Uint32Array(I) };
}
function sphereMesh() {
  const V = [], I = [], R = 20, S = 28;
  for (let j = 0; j <= R; j++) for (let i = 0; i <= S; i++) { const t = j / R * Math.PI, f = i / S * 2 * Math.PI, n = [Math.sin(t) * Math.cos(f), Math.cos(t), Math.sin(t) * Math.sin(f)]; V.push(n[0], n[1], n[2], ...n); }
  for (let j = 0; j < R; j++) for (let i = 0; i < S; i++) { const q = j * (S + 1) + i; I.push(q, q + S + 1, q + 1, q + 1, q + S + 1, q + S + 2); }
  return { V: new Float32Array(V), I: new Uint32Array(I) };
}
function mastMesh() {
  const V = [], I = [], S = 14; for (let j = 0; j <= 1; j++) for (let i = 0; i <= S; i++) { const f = i / S * 2 * Math.PI, n = [Math.cos(f), 0, Math.sin(f)], r = .011 - j * .004; V.push(n[0] * r, j, n[2] * r, ...n); }
  for (let i = 0; i < S; i++) I.push(i, i + S + 1, i + 1, i + 1, i + S + 1, i + S + 2);
  return { V: new Float32Array(V), I: new Uint32Array(I) };
}
/* a turned shape from [radius, height] points, bottom to top: the light's float */
function latheMesh(prof, S = 32) {
  const V = [], I = [];
  prof.forEach(([r, y], j) => {
    const a = prof[Math.max(j - 1, 0)], b = prof[Math.min(j + 1, prof.length - 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nr = (b[1] - a[1]) / l, ny = (a[0] - b[0]) / l;
    for (let i = 0; i <= S; i++) { const f = i / S * 2 * Math.PI, c = Math.cos(f), s = Math.sin(f); V.push(r * c, y, r * s, nr * c, ny, nr * s); }
  });
  for (let j = 0; j < prof.length - 1; j++) for (let i = 0; i < S; i++) { const q = j * (S + 1) + i; I.push(q, q + S + 1, q + 1, q + 1, q + S + 1, q + S + 2); }
  return { V: new Float32Array(V), I: new Uint32Array(I) };
}
const CAN = [[0, -.6], [.78, -.6], [.96, -.5], [1, -.3], [1, .42], [.95, .6], [.78, .7], [.4, .75], [0, .76]];
/* the rope from one float to the next: a thin line along x, one unit long */
function ropeMesh() {
  const V = [], I = [], S = 8; for (let j = 0; j <= 1; j++) for (let i = 0; i <= S; i++) { const f = i / S * 2 * Math.PI, c = Math.cos(f), s = Math.sin(f); V.push(j, c * .0095, s * .0095, 0, c, s); }
  for (let i = 0; i < S; i++) I.push(i, i + S + 1, i + 1, i + 1, i + S + 1, i + S + 2);
  return { V: new Float32Array(V), I: new Uint32Array(I) };
}
function finSilhouette() {
  const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d');
  g.fillStyle = 'black'; g.fillRect(0, 0, 512, 512); g.fillStyle = 'white'; g.beginPath();
  const X = ([x, y]) => [(x / 1.7 + .5) * 512, 512 - (y / 1.5 + .12) * 512];
  for (let i = 0; i <= 80; i++) g.lineTo(...X(toLocal(bez(LEAD, i / 80)))); for (let i = 80; i >= 0; i--) g.lineTo(...X(toLocal(bez(TRAIL, i / 80))));
  const b = X([toLocal(TRAIL[0])[0] + .02, -.18]), a = X([toLocal(LEAD[0])[0] - .08, -.18]); g.lineTo(...b); g.lineTo(...a); g.closePath(); g.fill(); return c;
}

/* a shark from above, as the shadow it throws on the sand: nose to the left */
function sharkShadow() {
  const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d'); g.fillStyle = 'black'; g.fillRect(0, 0, 512, 512); g.filter = 'blur(7px)'; g.fillStyle = 'white'; g.beginPath();
  g.moveTo(40, 256); g.bezierCurveTo(70, 214, 130, 206, 196, 212); g.lineTo(196, 212); g.bezierCurveTo(214, 190, 236, 150, 268, 128); g.bezierCurveTo(264, 162, 262, 196, 268, 222); g.bezierCurveTo(320, 230, 356, 238, 392, 246); g.bezierCurveTo(414, 232, 440, 196, 470, 176); g.bezierCurveTo(462, 212, 448, 240, 440, 256);
  g.bezierCurveTo(448, 272, 456, 296, 462, 322); g.bezierCurveTo(436, 304, 414, 280, 392, 266); g.bezierCurveTo(356, 274, 320, 282, 268, 290); g.bezierCurveTo(262, 316, 264, 350, 268, 384); g.bezierCurveTo(236, 362, 214, 322, 196, 300); g.bezierCurveTo(130, 306, 70, 298, 40, 256); g.fill(); return c;
}

export const LOOKS = {
  dawn: { sun: [.378, .056, -1], sunC: [1.55, .98, .62], skyH: [.465, .515, .540], skyT: [.150, .205, .250], deep: [.007, .016, .021], scat: [.070, .118, .128], fog: .0125, exp: .98, disc: 1, grain: .022, finA: [.022, .026, .029], rough: 1 },
  slate: { sun: [.25, .16, -1], sunC: [.62, .58, .52], skyH: [.46, .505, .525], skyT: [.135, .178, .200], deep: [.008, .020, .026], scat: [.070, .120, .132], fog: .010, exp: .95, disc: 0, grain: .022, finA: [.016, .019, .021], rough: .9 },
  shoal: { sun: [.3, .5, -1], sunC: [.26, .24, .19], skyH: [.50, .60, .61], skyT: [.22, .34, .375], deep: [.018, .150, .172], scat: [.10, .27, .28], fog: .006, exp: .93, disc: 0, grain: .020, finA: [.05, .056, .06], rough: 1 },
  reef: { sun: [.4, .4, -1], sunC: [.06, .09, .09], skyH: [.17, .26, .275], skyT: [.045, .095, .108], deep: [.003, .028, .036], scat: [.02, .08, .09], fog: .010, exp: 1.0, disc: 0, grain: .022, finA: [.03, .035, .036], rough: 1 },
  night: { sun: [.2, .3, -1], sunC: [.018, .024, .030], skyH: [.026, .033, .039], skyT: [.0065, .0090, .0115], deep: [.0020, .0034, .0042], scat: [.0065, .0105, .0125], fog: .030, exp: 1.5, disc: 0, grain: .026, finA: [.012, .013, .014], rough: .8 }
};

export function createSea(canvas, { quality = 1 } = {}) {
  const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' });
  if (!gl || !(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'))) return null;
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); document.documentElement.classList.add('still'); }); canvas.addEventListener('webglcontextrestored', () => location.reload());
  const aniso = gl.getExtension('EXT_texture_filter_anisotropic');
  const sh = (p, t, src) => { const o = gl.createShader(t); gl.shaderSource(o, src); gl.compileShader(o); gl.attachShader(p, o); return o; };
  const prog = (v, f, attrs) => { const p = gl.createProgram(), a = sh(p, gl.VERTEX_SHADER, v), b = sh(p, gl.FRAGMENT_SHADER, f); attrs.forEach((n, i) => gl.bindAttribLocation(p, i, n)); gl.linkProgram(p); return { p, a, b }; };
  const ready = o => {
    if (!gl.getProgramParameter(o.p, gl.LINK_STATUS)) throw new Error([gl.getShaderInfoLog(o.a), gl.getShaderInfoLog(o.b), gl.getProgramInfoLog(o.p)].join('\n'));
    o.u = {}; for (let i = 0, n = gl.getProgramParameter(o.p, gl.ACTIVE_UNIFORMS); i < n; i++) { const a = gl.getActiveUniform(o.p, i); o.u[a.name.replace('[0]', '')] = gl.getUniformLocation(o.p, a.name); }
  };
  const P = { sim: prog(VS_FULL, FS_SIM, ['a']), sky: prog(VS_FULL, FS_SKY, ['a']), water: prog(VS_WATER, FS_WATER, ['a']), mesh: prog(meshVS(true), meshFS(true), ['a', 'n', 'iP', 'iR']), gate: prog(meshVS(false), meshFS(false), ['a', 'n', 'iP', 'iR']), glow: prog(VS_FULL, FS_GLOW, ['a']) };
  Object.values(P).forEach(ready);
  const buf = (d, t = gl.ARRAY_BUFFER, use = gl.STATIC_DRAW) => { const b = gl.createBuffer(); gl.bindBuffer(t, b); gl.bufferData(t, d, use); return b; };
  const tri = gl.createVertexArray(); gl.bindVertexArray(tri); buf(new Float32Array([-1, -1, 3, -1, -1, 3])); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  /* screen-space grid projected on to the water */
  const gx = Math.round(260 * quality), gy = Math.round(300 * quality), gv = [], gi = [];
  for (let j = 0; j <= gy; j++) for (let i = 0; i <= gx; i++) gv.push(i / gx, j / gy);
  for (let j = 0; j < gy; j++) for (let i = 0; i < gx; i++) { const q = j * (gx + 1) + i; gi.push(q, q + 1, q + gx + 1, q + 1, q + gx + 2, q + gx + 1); }
  const grid = gl.createVertexArray(); gl.bindVertexArray(grid); buf(new Float32Array(gv)); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); buf(new Uint32Array(gi), gl.ELEMENT_ARRAY_BUFFER); const gridN = gi.length;
  const mesh = (m, max) => {
    const va = gl.createVertexArray(); gl.bindVertexArray(va); buf(m.V); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 12);
    const inst = buf(new Float32Array(max * 8), gl.ARRAY_BUFFER, gl.DYNAMIC_DRAW); for (const [l, o] of [[2, 0], [3, 16]]) { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 4, gl.FLOAT, false, 32, o); gl.vertexAttribDivisor(l, 1); }
    buf(m.I, gl.ELEMENT_ARRAY_BUFFER); return { va, inst, n: m.I.length };
  };
  const M = { fin: mesh(finMesh(), MAX_FINS), ball: mesh(sphereMesh(), MAX_BUOYS + 1), mast: mesh(mastMesh(), 2), can: mesh(latheMesh(CAN), 2), rope: mesh(ropeMesh(), MAX_BUOYS) };
  const tex2d = (src, mip = true) => {
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    if (mip) gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    if (aniso) gl.texParameteri(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 8); return t;
  };
  const finT = tex2d(finSilhouette()), sharkT = tex2d(sharkShadow()); const blank = document.createElement('canvas'); blank.width = blank.height = 4; const bg = blank.getContext('2d'); bg.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--sea-bed').trim() || 'gray'; bg.fillRect(0, 0, 4, 4); let bedT = tex2d(blank); const beds = {};
  const mk = () => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, SIM, SIM, 0, gl.RGBA, gl.HALF_FLOAT, null); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); return { t, f }; };
  let A = mk(), B = mk(), A2 = mk(), B2 = mk(), acc = 0, flowX = 0, time = 40, drops = [], resScale = 1, W = 0, H = 0, cam, VP, INV;

  const S = {
    look: { ...LOOKS.dawn }, eye: [0, 1, 7], at: [0, .4, 0], fov: 32, shift: 0,
    patch: [5.5, 0], flow: 1, amp: 1, chop: 1, split: -2, foam: 1, iso: 0, swell: null, bed: 0, bedD: .8, bedS: 6, bedC: [0, 0], bedName: null,
    fins: [{ x: 0, z: 0, s: 1, yaw: 0, vis: 1, wake: 1 }], buoys: [], lamp: null, lampI: 0, lampC: [1, .085, .045], wakeC: .86
  };
  const waveH = (x, z) => { let h = 0; for (const w of WAVES) h += w[3] * Math.sin(w[2] * (w[0] * (x - flowX) + w[1] * z) - Math.sqrt(9.81 * w[2]) * time); return h * S.amp; };

  /* same curve as the shader's swell() */
  const swellH = (x, z) => { const w = S.swell; if (!w) return 0; const l = -w.dz * x + w.dx * z - w.c, g = (w.dx * x + w.dz * z - w.q + l * l * .010 + .34 * Math.sin(l * .47 + 1) + .13 * Math.sin(l * 1.13)) / w.w; return w.a * (1 - .5 * g * g) * Math.exp(-g * g - l * l / (w.l * w.l)); };

  function resize(force) {
    const dpr = Math.min(window.devicePixelRatio || 1, quality < 1 ? 1.6 : 1.45) * resScale, w = Math.round(canvas.clientWidth * dpr), h = Math.round(canvas.clientHeight * dpr);
    if (force || w !== W || h !== H) { W = canvas.width = Math.max(2, w); H = canvas.height = Math.max(2, h); }
  }
  function simStep() {
    acc += S.flow * S.flowU * STEP / DX; const shift = Math.floor(acc + 1e-6); acc -= shift; flowX += S.flow * S.flowU * STEP; time += STEP;
    gl.viewport(0, 0, SIM, SIM); gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.useProgram(P.sim.p); gl.bindVertexArray(tri); gl.activeTexture(gl.TEXTURE0);
    const u = P.sim.u; gl.uniform1i(u.uPrev, 0); gl.uniform1i(u.uShift, shift); gl.uniform1f(u.uC, S.wakeC); gl.uniform1f(u.uDt, STEP); gl.uniform1f(u.uPh, time); gl.uniform2f(u.uPatchC, S.patch[0], S.patch[1]);
    const pass = (from, to, fins, d) => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, to.f); gl.bindTexture(gl.TEXTURE_2D, from.t); gl.uniform1i(u.uNDrops, d.length); if (d.length) gl.uniform4fv(u.uDrops, new Float32Array(d.flat()));
      const fs = new Float32Array(MAX_FINS * 4), fk = new Float32Array(MAX_FINS); fins.slice(0, MAX_FINS).forEach((f, i) => { fs.set([f.x, f.z, f.yawNow || f.yaw, f.s || 1], i * 4); fk[i] = f.wake; }); gl.uniform4fv(u.uFinS, fs); gl.uniform1fv(u.uFinK, fk); gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    const waking = S.fins.filter(f => f.wake > 0 && f.vis > 0);
    pass(A, B, waking.filter(f => !f.recorded), drops.splice(0, MAX_DROPS)); [A, B] = [B, A];
    const rec = waking.filter(f => f.recorded); if (rec.length) { pass(A2, B2, rec, []); [A2, B2] = [B2, A2]; }
  }
  S.flowU = DX / STEP;
  function common({ u }) {
    const L = S.look; gl.uniform3fv(u.uCam, cam); gl.uniform3fv(u.uSun, norm(L.sun)); for (const [n, k] of [['uSunC', 'sunC'], ['uSkyH', 'skyH'], ['uSkyT', 'skyT'], ['uDeep', 'deep'], ['uScat', 'scat']]) if (u[n]) gl.uniform3fv(u[n], L[k]);
    for (const [n, v] of [['uFog', L.fog], ['uT', time], ['uFlow', flowX], ['uAmp', S.amp], ['uExp', L.exp], ['uDisc', L.disc], ['uGrain', L.grain], ['uLampI', S.lamp ? S.lampI : 0]]) if (u[n]) gl.uniform1f(u[n], v);
    if (u.uRes) gl.uniform2f(u.uRes, W, H); if (u.uW) gl.uniform4fv(u.uW, new Float32Array(WAVES.flat())); if (u.uVP) gl.uniformMatrix4fv(u.uVP, false, VP); if (u.uInv) gl.uniformMatrix4fv(u.uInv, false, INV);
    if (u.uLamp && S.lamp) gl.uniform3fv(u.uLamp, S.lamp); if (u.uLampC) gl.uniform3fv(u.uLampC, S.lampC);
  }
  function render() {
    resize(); cam = S.eye; const asp = W / H; VP = mul(perspective(S.fov * Math.PI / 180, asp, .05, 6000), lookAt(S.eye, S.at)); if (S.shift) { for (let c = 0; c < 4; c++) VP[c * 4] += S.shift * VP[c * 4 + 3]; } INV = invert(VP);
    const fw = norm([S.at[0] - cam[0], 0, S.at[2] - cam[2]]), far = [cam[0] + fw[0] * 4e4, 0, cam[2] + fw[2] * 4e4]; const cy = VP[1] * far[0] + VP[5] * far[1] + VP[9] * far[2] + VP[13], cw = VP[3] * far[0] + VP[7] * far[1] + VP[11] * far[2] + VP[15]; const hor = cw > 0 ? Math.min(cy / cw, 1.3) : 1.3;
    for (const f of S.fins) { const sw = f.sway === undefined ? 1 : f.sway; const [px, pz] = f.ph || [f.x, f.z]; f.yawNow = f.yaw + Math.sin(time * .83 + px * 3.1) * .045 * sw; f.rollNow = Math.sin(time * .61 + pz * 2.3) * .05 * sw + (f.roll || 0); f.y = waveH(f.x, f.z) * .6 - .10 + (f.sink || 0) + (f.ghost || !S.swell ? 0 : (swellH(f.x - .9, f.z - 1.1) + swellH(f.x, f.z) * 2 + swellH(f.x + .9, f.z + 1.1)) * .22); }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H); gl.disable(gl.BLEND); gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.disable(gl.DEPTH_TEST); gl.useProgram(P.sky.p); common(P.sky); gl.bindVertexArray(tri); gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.useProgram(P.water.p); common(P.water); const u = P.water.u;
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, A.t); gl.uniform1i(u.uSim, 0); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, finT); gl.uniform1i(u.uFinT, 1); gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, beds[S.bedName] || bedT); gl.uniform1i(u.uBedT, 2); gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, A2.t); gl.uniform1i(u.uSim2, 3); gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, sharkT); gl.uniform1i(u.uSharkT, 4); gl.uniform4fv(u.uShade, S.shade || [0, 0, 0, 0]);
    gl.uniform4f(u.uPatch, S.patch[0] - acc * DX * 0, S.patch[1], SPAN, 0); gl.uniform1f(u.uHor, hor); gl.uniform1f(u.uSplit, S.split); gl.uniform1f(u.uBed, S.bed); gl.uniform1f(u.uBedD, S.bedD); gl.uniform1f(u.uBedS, S.bedS); gl.uniform2fv(u.uBedC, S.bedC); gl.uniform1f(u.uChop, S.chop); gl.uniform1f(u.uFoamK, S.foam); gl.uniform1f(u.uIso, S.iso); const sl = S.swell; gl.uniform4fv(u.uSw, sl ? [sl.dx, sl.dz, sl.q, sl.a] : [1, 0, 0, 0]); gl.uniform4fv(u.uSwB, sl ? [sl.w, sl.l, sl.c, sl.gust] : [1, 1, 0, 0]);
    const fins = S.fins.filter(f => f.vis > .01).slice(0, MAX_FINS).sort((a, b) => !!b.ghost - !!a.ghost), fp = new Float32Array(MAX_FINS * 4), fr = new Float32Array(MAX_FINS * 3); fins.forEach((f, i) => { fp.set([f.x, f.y, f.z, f.s], i * 4); fr.set([f.yawNow, f.vis, f.ghost ? 1 : 0], i * 3); }); gl.uniform4fv(u.uFins, fp); gl.uniform3fv(u.uFinR, fr); gl.uniform1i(u.uNFins, fins.length); const fa = S.look.finA; gl.uniform3f(u.uFinC, fa[0] * .9 + S.look.deep[0] * .6, fa[1] * .9 + S.look.deep[1] * .6, fa[2] * .9 + S.look.deep[2] * .6);
    gl.bindVertexArray(grid); gl.drawElements(gl.TRIANGLES, gridN, gl.UNSIGNED_INT, 0);
    const PM = S.look.disc > 0 ? P.mesh : P.gate; gl.useProgram(PM.p); common(PM); gl.uniform1f(PM.u.uRough, S.look.rough); gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    const draw = (m, list, alb) => { if (!list.length) return; gl.bindVertexArray(m.va); gl.bindBuffer(gl.ARRAY_BUFFER, m.inst); gl.bufferSubData(gl.ARRAY_BUFFER, 0, new Float32Array(list.flat())); gl.uniform3fv(PM.u.uAlb, alb); gl.drawElementsInstanced(gl.TRIANGLES, m.n, gl.UNSIGNED_INT, 0, list.length); };
    gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK); const inst = g => fins.filter(f => !f.ghost === !g).map(f => [f.x, f.y, f.z, f.s, f.yawNow, f.rollNow, f.vis, g]); gl.uniform1f(PM.u.uFin, 1); gl.depthMask(false); draw(M.fin, inst(1), S.look.finA); gl.depthMask(true); draw(M.fin, inst(0), S.look.finA); gl.uniform1f(PM.u.uFin, 0); gl.disable(gl.CULL_FACE);
    if (S.buoys.length) draw(M.ball, S.buoys.slice(0, MAX_BUOYS).map(b => [b.x, waveH(b.x, b.z) * .9 + (b.y || 0), b.z, b.s, 0, 0, 1, 0]), S.buoyA || [.05, .05, .052]);
    if (S.post) { const p = S.post; draw(M.can, [[p.x, waveH(p.x, p.z) * .9 + (p.y || 0), p.z, p.s, 0, 0, 1, 0]], p.a || S.buoyA || [.05, .05, .052]); }
    /* each length of rope runs from a float to the next at the water's height, turned to point at it */
    if (S.rope && S.rope.length) draw(M.rope, S.rope.slice(0, MAX_BUOYS).map(([a, b]) => [a.x, (waveH(a.x, a.z) + waveH(b.x, b.z)) * .45 + .018, a.z, Math.hypot(b.x - a.x, b.z - a.z), Math.atan2(a.z - b.z, b.x - a.x), 0, 1, 0]), S.buoyA || [.05, .05, .052]);
    if (S.lamp) { const y = waveH(S.lamp[0], S.lamp[2]) * .9; draw(M.mast, [[S.lamp[0], y, S.lamp[2], S.lamp[1] - y, 0, 0, 1, 0]], [.02, .02, .021]); }
    if (S.lamp && S.lampI > .002) { const p = S.lamp, c = [0, 1, 2, 3].map(r => VP[r] * p[0] + VP[4 + r] * p[1] + VP[8 + r] * p[2] + VP[12 + r]); if (c[3] > 0) { gl.disable(gl.DEPTH_TEST); gl.blendFunc(gl.ONE, gl.ONE); gl.useProgram(P.glow.p); common(P.glow); gl.uniform3f(P.glow.u.uG, (c[0] / c[3] * .5 + .5) * W, (c[1] / c[3] * .5 + .5) * H, S.glowZ || 1); gl.bindVertexArray(tri); gl.drawArrays(gl.TRIANGLES, 0, 3); } }
    gl.disable(gl.BLEND);
  }
  let carry = 0;
  return {
    S, LOOKS, render, time: () => time, waveH, scale(f) { const was = resScale; resScale = Math.min(1, Math.max(.5, resScale * f)); return Math.abs(resScale - was) > .001; },
    project(x, y, z) { if (!VP) return null; const c = [0, 1, 2, 3].map(r => VP[r] * x + VP[4 + r] * y + VP[8 + r] * z + VP[12 + r]); return c[3] > 0 ? [c[0] / c[3] * .5 + .5, .5 - c[1] / c[3] * .5] : null; },
    step(n = 1) { for (let i = 0; i < n; i++) simStep(); },
    frame(dt) { carry = Math.min(carry + dt, STEP * 4); while (carry >= STEP) { simStep(); carry -= STEP; } render(); },
    drop(x, z, r, w) { if (drops.length < 48) drops.push([x, z, r, w]); },
    hit(nx, ny) { if (!INV) return null; const un = z => { const q = [0, 1, 2, 3].map(r => INV[r] * nx + INV[4 + r] * ny + INV[8 + r] * z + INV[12 + r]); return [q[0] / q[3], q[1] / q[3], q[2] / q[3]]; }; const a = un(-1), b = un(1), d = norm(sub(b, a)); if (d[1] > -.004) return null; const t = -a[1] / d[1]; return [a[0] + d[0] * t, a[2] + d[2] * t]; },
    ray(nx, ny) { if (!INV) return null; const un = z => { const q = [0, 1, 2, 3].map(r => INV[r] * nx + INV[4 + r] * ny + INV[8 + r] * z + INV[12 + r]); return [q[0] / q[3], q[1] / q[3], q[2] / q[3]]; }; const a = un(-1); return [a, norm(sub(un(1), a))]; },
    addBed(name, cnv) { beds[name] = tex2d(cnv); }, clear() { for (const X of [A, B, A2, B2]) { gl.bindFramebuffer(gl.FRAMEBUFFER, X.f); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); } }, gl
  };
}
