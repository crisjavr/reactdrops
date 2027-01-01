import { bridgeFillet, maxBridges, tabFillet } from './chain-plate';

// Everything is lit by the same studio as Enamel Badge: a set of light cards
// baked once into cube maps, in camera space. Screen y points down.

export const fullscreen = `#version 300 es
void main(){
  vec2 uv=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
  gl_Position=vec4(uv*2.-1.,0.,1.);
}`;

// Bake the light cards once, in camera space. The material color and
// Fresnel response still depend on the live surface normal and view.
export const environment = `#version 300 es
precision highp float;
uniform int face, material;
uniform float resolution;
out vec4 outColor;
float bell(float x){return exp(-x*x);}
float panel(vec3 ray,vec3 axis,vec2 halfSize,float softness){
  vec3 N=normalize(axis);
  vec3 U=normalize(cross(vec3(.12,1.,.06),N));
  vec3 V=cross(N,U);
  float d=dot(ray,N);
  vec2 delta=abs(vec2(dot(ray,U),dot(ray,V))/max(.001,d))-halfSize;
  return (1.-smoothstep(-softness,softness,max(delta.x,delta.y)))*smoothstep(0.,.2,d);
}
// Rectangular diffusers, black flags, a warm floor and a cool rim light.
// Directions are in camera space. Screen y points down.
vec3 studio(vec3 r,float blur) {
  float floorLight=smoothstep(.08,.68,r.y);
  vec3 light=mix(vec3(.045,.049,.06),vec3(.69,.62,.55),floorLight);
  light+=vec3(.58,.62,.7)*smoothstep(.2,1.,-r.y);
  light*=1.-.88*bell((r.y+.04+.17*r.x)/.15);
  light+=vec3(.95,.96,1.)*panel(r,vec3(-.85,-1.,.23),vec2(.36,.105),blur)*10.5;
  light+=vec3(1.,.98,.91)*panel(r,vec3(-1.,-.18,-.26),vec2(.09,.61),blur)*5.5;
  light+=vec3(.85,.93,1.)*panel(r,vec3(.87,-.27,.4),vec2(.082,.78),blur)*5.4;
  light+=vec3(1.,.9,.76)*panel(r,vec3(.25,.8,-.72),vec2(.75,.19),blur)*1.6;
  light+=vec3(.52,.55,.61)*panel(r,vec3(.12,-.09,1.),vec2(.32,.24),.18+blur);
  light+=vec3(1.,.96,.89)*panel(r,vec3(-.71,-.91,.15),vec2(.14,.027),blur*.41)*8.;
  light+=vec3(.86,.93,1.)*panel(r,vec3(.42,.55,.3),vec2(.25,.036),blur*.5)*4.;
  return light;
}
vec3 metalLight(vec3 R, float softness){
  vec3 radiance=studio(R,.0414+softness*.185);
  // A broad white reflector and the narrow gaps between the light cards.
  radiance+=vec3(1.,.93,.79)*panel(R,vec3(-.3,-.45,.88),vec2(.54,.22),.12+softness*.18)*1.4;
  radiance*=1.-(.88-.37*softness)*bell((R.y+.52*R.x-.58)/(.08+.1*softness));
  radiance+=vec3(1.6,1.54,1.42)*bell((R.x+.23*R.y+.25)/(.049+.09*softness));
  radiance+=softness*vec3(.075,.064,.05);
  return radiance;
}
vec3 enamelLight(vec3 R){
  vec3 reflection=studio(R,.061);
  // Soft bounce from a large white card, visible across the dark pigments.
  reflection+=vec3(.58,.62,.67)*panel(R,vec3(-.65,-.66,.84),vec2(.68,.14),.18);
  reflection+=vec3(.89,.91,.94)*panel(R,vec3(-.87,-.84,.42),vec2(.29,.068),.06)*3.;
  return reflection;
}
void main(){
  vec2 uv=gl_FragCoord.xy*2./resolution-1.;
  float u=uv.x, v=uv.y;
  // Inverse of the WebGL cube sampler's +X, -X, +Y, -Y, +Z, -Z projection.
  vec3 r=face==0 ? vec3(1.,-v,-u) : face==1 ? vec3(-1.,-v,u)
        :face==2 ? vec3(u,1.,v) : face==3 ? vec3(u,-1.,-v)
        :face==4 ? vec3(u,-v,1.) : vec3(-u,-v,-1.);
  r=normalize(r);
  vec3 light=material==0 ? enamelLight(r) : metalLight(r,material==1 ? 0. : 1.);
  // Square-root encoding retains dark details and HDR highlights in RGBA8.
  outColor=vec4(sqrt(light/32.),1.);
}`;

// A bead shades and is mirrored by the metal up to this many radii away. Both
// effects fade out before that, so that nothing pops when a bead comes or goes.
export const beadReach = 5;
// Most beads that one region of the badge can feel: a whole loose loop.
export const maxContacts = 28;

// Depth of an empty pixel, below any solid. Depths are stored as 1/256 texels.
export const emptyDepth = -1073741824;

const metal = `
uniform highp samplerCube enamelMap, polishMap, satinMap;
float sat(float x){return clamp(x,0.,1.);}
float bell(float x){return exp(-x*x);}
float random(vec2 p){
  vec3 h=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
  h+=dot(h,h.yzx+33.33);
  return fract((h.x+h.y)*h.z);
}
vec3 lightAt(highp samplerCube lightMap, vec3 direction){
  vec3 encoded=texture(lightMap,direction).rgb;
  return 32.*encoded*encoded;
}
vec3 metalAt(vec3 R,float softness){
  return mix(lightAt(polishMap,R),lightAt(satinMap,R),softness);
}
vec3 film(vec3 x){
  return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);
}`;

// The solid shape of the badge. Keep in step with buildPlate().
const shape = `
uniform sampler2D artwork, contours;
uniform mat3 rotation;
uniform vec3 origin;
uniform vec4 box, tab, bridges[${maxBridges}];
uniform vec2 size;
uniform vec3 alloy, base;
uniform float pixel, unit, rim, pad, depth, bridgeRadius;
uniform int bridgeCount;
vec2 sampleField(vec2 p) {
  vec2 q=abs(p)-size*.5;
  vec2 f=texture(contours,.5+p/size).rg;
  f.x+=length(max(q,0.));
  return f;
}
float blend(float a,float b,float k){
  float h=max(k-abs(a-b),0.)/k;
  return min(a,b)-h*h*k*.25;
}
// Distance to the metal: silhouette and rim, bars between loose parts and the
// ring for the chain, joined by soft fillets. The hole is cut from the ring.
float solid(vec2 p,float outline){
  float d=outline-pad-rim;
  for(int i=0;i<bridgeCount;i++){
    vec2 a=bridges[i].xy,ab=bridges[i].zw-a;
    float t=sat(dot(p-a,ab)/max(1e-4,dot(ab,ab)));
    d=blend(d,length(p-a-ab*t)-bridgeRadius,${bridgeFillet.toFixed(2)}*unit);
  }
  float r=length(p-tab.xy);
  return max(blend(d,r-tab.w,${tabFillet.toFixed(2)}*unit),tab.z-r);
}`;

export const badgeFragment = `#version 300 es
precision highp float;
precision highp sampler2D;
${metal}
${shape}
uniform vec2 tileCenter;
uniform float gloss, divider, overlap, halo;
uniform bool settle, original;
// The beads next to the badge, in its own axes, and the metal of the chain.
uniform vec4 beads[${maxContacts}];
uniform int beadCount;
uniform vec3 chainAlloy;
layout(location=0) out vec4 outColor;
layout(location=1) out highp int outDepth;

float lipDistance(vec2 field){
  if(divider==0.) return pad-field.x;
  return pad==0. ? field.y : min(pad-field.x,field.y);
}
// The original logo, premultiplied before filtering so that transparent texels
// add no dark fringe. It lies over the rim: solid ink is never trimmed, faint
// exported shadows fade out, and the rim covers what is left of a removed matte.
vec4 inkAt(vec2 p,float edge,float aa){
  ivec2 last=textureSize(artwork,0)-1;
  vec2 q=.5*vec2(last+1)+p-.5;
  vec2 f=fract(q);
  ivec2 i=ivec2(floor(q));
  vec4 sum=vec4(0.);
  for(int k=0;k<4;k++){
    ivec2 o=ivec2(k&1,k>>1);
    vec4 texel=texelFetch(artwork,clamp(i+o,ivec2(0),last),0);
    vec2 w=mix(1.-f,f,vec2(o));
    sum+=vec4(texel.rgb*texel.a,texel.a)*w.x*w.y;
  }
  if(halo>0.) return sum*(1.-smoothstep(-aa,aa,edge+halo));
  return sum*max(2.*sum.a-1.,1.-smoothstep(aa,max(2.*aa,.5*unit),edge-pad));
}
// Beads darken the metal they come close to, and it mirrors them.
float beadFade(float l2,float r2){
  float x=l2/(${beadReach * beadReach}.*r2);
  return sat(1.-x*x);
}
float beadShade(vec3 P,vec3 N){
  float light=1.;
  for(int i=0;i<beadCount;i++){
    vec3 d=beads[i].xyz-P;
    float l2=dot(d,d),r2=beads[i].w*beads[i].w;
    light*=1.-.85*sat(dot(N,d)/sqrt(l2))*min(1.,r2/l2)*beadFade(l2,r2);
  }
  return light;
}
vec4 beadImage(vec3 P,vec3 R){
  vec3 ray=transpose(rotation)*R;
  float nearest=1e9;
  vec4 image=vec4(0.);
  for(int i=0;i<beadCount;i++){
    vec3 d=beads[i].xyz-P;
    float along=dot(d,ray);
    if(along<=0. || along>=nearest) continue;
    float r2=beads[i].w*beads[i].w;
    float l2=dot(d,d);
    float h=l2-along*along;
    float fade=beadFade(l2,r2);
    if(h>=r2 || fade<=0.) continue;
    nearest=along;
    vec3 N=rotation*normalize(ray*(along-sqrt(r2-h))-d);
    vec3 light=chainAlloy*chainAlloy*metalAt(reflect(R,N),.4);
    image=vec4(light*mix(.35,1.,sat(sqrt(l2/r2)-1.)),smoothstep(0.,.25,1.-h/r2)*fade);
  }
  return image;
}
vec3 plate(vec3 N,vec3 view,float grain,float softness,vec4 image){
  vec3 R=reflect(-view,N);
  float grazing=pow(1.-sat(dot(view,N)),4.);
  vec3 tint=mix(alloy*alloy,vec3(1.),grazing*.75);
  vec3 radiance=mix(metalAt(R,softness),image.rgb,image.a);
  return sqrt(film(tint*radiance*(.86+grain*.085)));
}
// Intersect a camera ray with the extrusion in local coordinates.
// No inverse of the projected face is needed, even exactly edge-on.
vec3 eyeDirection(){
  return vec3(rotation[0].z,rotation[1].z,rotation[2].z);
}
vec3 entryPoint(vec2 screen, vec3 eye, out float span){
  vec3 offset=vec3(box.xy,0.);
  vec3 center=transpose(rotation)*vec3(screen,0.)-offset;
  vec3 halfBox=vec3(box.zw,depth*.5);
  vec3 dir=mix(eye,vec3(1e-7),lessThan(abs(eye),vec3(1e-7)));
  vec3 t0=(-halfBox-center)/dir, t1=(halfBox-center)/dir;
  vec3 nearPlane=max(t0,t1), farPlane=min(t0,t1);
  float first=min(nearPlane.x,min(nearPlane.y,nearPlane.z));
  float last=max(farPlane.x,max(farPlane.y,farPlane.z));
  span=first-last;
  return center+offset+first*eye;
}
// The centre sample already has its ray intersection and distance field.
vec4 shade(vec2 screen,vec3 start,float span,vec2 field,out float hitDepth){
  hitDepth=0.;
  vec3 eye=eyeDirection();
  if(span<0.) return vec4(0.);
  vec2 origin2=start.xy;
  vec2 ray=-eye.xy*span;
  float travel=length(ray);
  vec2 p=origin2;
  float d=solid(p,field.x);
  float aa=max(.45,pixel*.78);
  if(d>travel+aa) return vec4(0.);
  float frontD=d;
  float t=0.;
  if(d>0. && travel>.001) {
    for(int i=0;i<40;++i){
      t+=max(.18,d*.94)/travel;
      p=origin2+min(t,1.)*ray;
      field=sampleField(p);
      d=solid(p,field.x);
      if(d<.12 || t>=1.) break;
    }
  }
  float coverage=1.-smoothstep(-aa,aa,d);
  if(t>0. && t<1. && d<=.12) coverage=1.;
  if(coverage<.001) return vec4(0.);
  vec3 P=start-eye*span*min(t,1.);
  hitDepth=dot(eye,P)+origin.z;
  float border=field.x-pad;
  float wire=divider>0.?field.y:1e4;
  bool wall=frontD>0. && t>0.;
  vec4 ink=vec4(0.);
  if(original && !wall && eye.z>=0.){
    // Exact colors at every angle: no glaze, light or dividers on the logo.
    ink=inkAt(p,field.x,aa);
    if(-border>overlap+aa){
      float shadow=beadShade(P,vec3(0.,0.,1.));
      return vec4((ink.rgb+base*(1.-ink.a))*shadow,1.)*coverage;
    }
  }
  float radius=max(1.4,unit*(wall?1.2:.72));
  vec2 ex=vec2(radius,0.);
  vec2 ey=ex.yx;
  vec2 xp=sampleField(p+ex),xm=sampleField(p-ex);
  vec2 yp=sampleField(p+ey),ym=sampleField(p-ey);
  vec2 outward=vec2(xp.x-xm.x,yp.x-ym.x)/(2.*radius);
  // The outer edge has its own direction where the ring leaves the logo.
  vec2 rimward=vec2(solid(p+ex,xp.x)-solid(p-ex,xm.x),solid(p+ey,yp.x)-solid(p-ey,ym.x))/(2.*radius);

  vec3 view=normalize(vec3(-(screen+origin.xy)/(unit*355.),1.));
  vec3 color;
  if(wall){
    // A gently convex polished wall reflects broad light cards. Keep
    // the fine brushing on the front lip out of the side normal.
    vec2 edge=rimward/max(.025,length(rimward));
    float h=sat(.5-(start.z-t*span*eye.z)/max(depth,.001));
    float rolled=.54*exp(-h*18.)-.64*exp((h-1.)*17.)+.08*(.5-h);
    vec3 normal=normalize(rotation*vec3(edge,rolled));
    color=plate(normal,view,0.,1.,beadImage(P,reflect(-view,normal)));
    color*=.93-.39*h+.102*bell((h-.82)*15.);
    color+=alloy*.14*bell((h-.90)*29.);
    // Little light reaches the inside of the hole.
    float bore=1.-smoothstep(tab.z,tab.z+1.2*unit,length(p-tab.xy));
    color*=1.-.42*bore*bell((h-.55)*2.1);
    color*=mix(1.,beadShade(P,vec3(edge,0.)),.9);
  } else if(eye.z<0.){
    // Brushed metal reverse with a stamped perimeter and a rolled edge.
    float u=sat(1.+d/rim);
    float grain=random(floor(p*vec2(.065,1.65)))-.5;
    float bevel=1.3*exp(12.*(u-1.))-.19*bell((u-.24)*10.);
    vec2 slope=rimward*bevel+p/size*.24+vec2(0.,grain*.014);
    vec3 normal=normalize(rotation*vec3(slope,-1.));
    color=plate(normal,view,grain,.8-.72*u,beadImage(P,reflect(-view,normal)));
    color*=.92+grain*.08-.32*bell((u-.28)*20.);
    color+=alloy*(.065+.12*bell((u-.62)*15.));
    color*=beadShade(P,vec3(0.,0.,-1.));
  } else {
    float grain=random(floor(p))-.5;
    float dist=min(-border,wire-divider);
    float meniscus=max(.78,unit*1.22);
    float fromLip=max(0.,dist)/meniscus;
    float shadow=beadShade(P,vec3(0.,0.,1.));
    // A rounded resin meniscus, broad convex crown and minute manufacturing ripple.
    // Differentiate a single surface at junctions so two overlapping
    // bevels never add up to a spike in the reflection.
    vec2 lip=vec2(lipDistance(xm)-lipDistance(xp),lipDistance(ym)-lipDistance(yp))/(2.*radius);
    vec3 enamel=base;
    if(!original && dist > -aa){
      vec4 logo=texture(artwork,.5+p/vec2(textureSize(artwork,0)));
      vec3 pigment=mix(base,logo.rgb,logo.a);
      vec2 grad=lip*(.83*exp(-1.36*fromLip)+.065*exp(-.37*fromLip));
      grad+=p/size*.19;
      grad+=.004*sin(p.yx/(unit*2.4)+cos(p/(unit*3.6)))+grain*.002;
      // The raised printing on a colored backing catches a second, much finer glint.
      grad+=outward*.16*bell(field.x/max(.85,unit*.27))*smoothstep(0.,unit,pad);
      vec3 N=normalize(rotation*vec3(grad,1.));
      vec3 R=reflect(-view,N);
      float fresnel=.039+.961*pow(1.-sat(dot(N,view)),5.);
      float occlusion=1.-.56*exp(-3.5*fromLip);
      float key=dot(N,normalize(vec3(-.55,-.76,.86)));
      float diffuse=(.874+.166*key-.044*p.y/size.y)*occlusion*shadow;
      enamel=pigment*diffuse;
      vec4 image=beadImage(P,R);
      vec3 reflection=mix(lightAt(enamelMap,R),image.rgb,image.a);
      enamel+=gloss*reflection*(fresnel*1.55+.047*exp(-fromLip))*(1.-enamel*.77);
      enamel+=grain*.021;
      // Subtle unevenness in the resin and tiny pinpricks in the polish.
      enamel+=.004*sin(p.x/unit*.38+cos(p.y/unit*.43));
      enamel+=gloss*.29*pow(random(floor(p*1.35)),420.)*(.28+.72*sat(key));
      if(dist>aa) return vec4(clamp(enamel,0.,1.)*coverage,coverage);
    }
    // A crowned rim: an inner fillet next to the enamel, a flat polished land
    // that can be as wide as the ring, and a bevel rolling down onto the side.
    float width=rim+divider;
    float inner=max(0.,border+divider)/width;
    float outer=max(0.,-d)/width;
    float brushed=random(floor(p*vec2(.13,2.4)))-.5;
    float scratch=sin(3.6*p.y+.23*p.x+sin(p.x*.13))*.003;
    float land=divider>0. ? smoothstep(0.,.54*rim,border) : 1.;
    vec2 roll=outward*(-.98*exp(-10.*inner)-.13*exp(-3.*inner));
    roll+=rimward*(1.43*exp(-12.*outer)+.13*exp(-3.*outer));
    vec2 metalSlope=mix(-lip*min(1.,wire/max(.1,divider))*.64,roll+p/size*.22,land);
    vec3 metalNormal=normalize(rotation*vec3(metalSlope+vec2(scratch,grain*.009),1.));
    vec3 metal=plate(metalNormal,view,grain,0.,beadImage(P,reflect(-view,metalNormal)));
    metal*=mix(.74,.98+brushed*.034,land);
    metal+=vec3(.16)*bell((outer-.26)*19.)*land;
    metal*=1.-.28*land*bell((outer-.14)*29.);
    metal*=1.-.50*exp(-abs(dist)/max(.35,unit*.12));
    metal*=shadow;
    float weight=1.-smoothstep(-aa*.65,aa*.65,dist-overlap);
    color=mix(enamel,metal,weight);
    color=ink.rgb+color*(1.-ink.a);
  }
  return vec4(clamp(color,0.,1.)*coverage,coverage);
}

void main(){
  outColor=vec4(0.);
  outDepth=${emptyDepth};
  vec2 screen=(gl_FragCoord.xy-tileCenter)*vec2(pixel,-pixel)-origin.xy;
  // Shade broad enamel once in motion. Keep subpixel coverage for
  // raised dividers, the silhouette and the reflective outer bevel.
  vec3 eye=eyeDirection();
  float span;
  vec3 start=entryPoint(screen,eye,span);
  vec2 f=sampleField(start.xy);
  float footprint=pixel/max(.12,abs(eye.z));
  float border=f.x-pad;
  float edge=solid(start.xy,f.x);
  if(span>=0. && edge>length(eye.xy)*span+2.*footprint) return;
  bool bevel=border > -divider-1.5*footprint && edge > -rim-1.5*footprint;
  bool detail=border > -1.5*unit || (eye.z>=0. && divider>0. && f.y < divider+1.5*unit);
  int samples=bevel ? (settle ? 16 : 8) : (settle || detail || original ? 4 : 1);
  vec4 sum=vec4(0.);
  float depthSum=0.;
  // Stratified sample lattice with unique x and y for every tap.
  for(int i=0;i<samples;i++){
    vec2 point=screen;
    if(samples>1){
      vec2 tap=fract((float(i)+.5)*vec2(1.,samples==16?7.:3.)/float(samples))-.5;
      point+=tap*pixel;
      start=entryPoint(point,eye,span);
      f=sampleField(start.xy);
    }
    float z;
    vec4 color=shade(point,start,span,f,z);
    sum+=color;
    depthSum+=z*color.a;
  }
  if(sum.a<=0.) return;
  outColor=sum/float(samples);
  outDepth=int(depthSum/sum.a*256.);
}`;

export const beadVertex = `#version 300 es
precision highp float;
layout(location=0) in vec4 center;
layout(location=1) in vec4 before;
layout(location=2) in vec4 after;
layout(location=3) in vec4 cross_;
uniform vec4 toClip;
uniform vec3 shadow;
uniform float pixel;
flat out vec4 vCenter, vBefore, vAfter, vCross;
out vec2 vPoint;
void main(){
  vec2 corner=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.;
  // A bead fills its own radius. Links and the clasp also have a length.
  float reach=center.w+(before.w>.5 ? length(before.xyz) : 0.);
  vPoint=corner*(reach+shadow.z*2.2+1.5*pixel);
  vCenter=center; vBefore=before; vAfter=after; vCross=cross_;
  gl_Position=vec4((center.xy+shadow.xy*(center.z+shadow.z*2.)*step(.001,shadow.z)+vPoint)*toClip.xy+toClip.zw,0.,1.);
}`;

export const beadFragment = `#version 300 es
precision highp float;
precision highp sampler2D;
precision highp isampler2D;
${metal}
${shape}
uniform isampler2D badgeDepth;
uniform ivec2 tile;
uniform int inFront, samples;
uniform vec3 chainAlloy;
flat in vec4 vCenter, vBefore, vAfter, vCross;
in vec2 vPoint;
out vec4 outColor;

vec3 tone(vec3 radiance,float grazing){
  vec3 tint=mix(chainAlloy*chainAlloy,vec3(1.),grazing*.75);
  return sqrt(film(tint*radiance*.9));
}
// What a polished bead sees when it looks at the badge.
vec4 badgeImage(vec3 P,vec3 R){
  vec3 p=transpose(rotation)*(vCenter.xyz+P-origin);
  vec3 ray=transpose(rotation)*R;
  float face=sign(p.z);
  if(ray.z*face>-1e-3) return vec4(0.);
  float t=(face*depth*.5-p.z)/ray.z;
  if(t<0.) return vec4(0.);
  vec2 hit=p.xy+ray.xy*t;
  float outline=sampleField(hit).x;
  float d=solid(hit,outline);
  if(d>0.) return vec4(0.);
  vec3 bounce=reflect(R,rotation*vec3(0.,0.,face));
  vec3 light=alloy*alloy*metalAt(bounce,.75);
  if(face>0. && outline<pad){
    vec4 logo=texture(artwork,.5+hit/vec2(textureSize(artwork,0)));
    vec3 pigment=mix(base,logo.rgb,logo.a);
    light=pigment*pigment*.95+lightAt(enamelMap,bounce)*.05;
  }
  // The gap under a resting bead is dark.
  return vec4(light*mix(.22,1.,sat(t/(1.6*vCenter.w))),smoothstep(0.,-.4*unit,d));
}
vec3 viewAt(vec2 q){return normalize(vec3(-(vCenter.xy+q)/(unit*355.),1.));}

// Mirror image of the bead at the other end of a link, with its own reflection.
bool neighbour(vec3 P,vec3 R,vec3 C,float r,inout vec3 radiance){
  if(dot(C,C)<.01) return false;
  vec3 o=P-C;
  float b=dot(o,R);
  float h=b*b-dot(o,o)+r*r;
  if(b>0. || h<=0.) return false;
  vec3 N=(o+R*(-b-sqrt(h)))/r;
  // Facing sides only see each other, and lose light on every bounce.
  float facing=dot(N,-normalize(C));
  vec3 light=metalAt(reflect(R,N),.35)*chainAlloy*chainAlloy;
  light*=mix(1.,.05,smoothstep(.45,.97,facing));
  radiance=mix(radiance,light,.96);
  return true;
}
vec4 bead(vec2 q,out float z){
  float r=vCenter.w;
  z=0.;
  float h=r*r-dot(q,q);
  if(h<=0.) return vec4(0.);
  vec3 S=vec3(q,sqrt(h))/r;
  z=S.z*r;
  vec3 a=vBefore.xyz,b=vAfter.xyz;
  vec3 poleA=dot(a,a)>.01?normalize(a):vec3(0.),poleB=dot(b,b)>.01?normalize(b):vec3(0.);
  float ca=dot(S,poleA),cb=dot(S,poleB);
  float c=max(ca,cb);
  vec3 pole=ca>cb?poleA:poleB;
  float seed=vAfter.w;

  // Hollow shell rolled from a strip: an opening at each pole with a turned
  // edge, and a fine butt seam running from one to the other.
  float mouth=smoothstep(.914,.932,c);
  vec3 N=S+pole*1.05*smoothstep(.845,.925,c);
  vec3 axis=normalize(poleB-poleA+vec3(1e-5));
  vec3 across=cross(axis,vCross.xyz);
  float w=dot(S,across);
  float seam=step(0.,dot(S,vCross.xyz))*(1.-smoothstep(.8,.9,c));
  float line=max(.03,.75*pixel/r);
  N-=across*(w/line)*.62*seam*bell(w/line);
  // No two pressed beads are perfect spheres.
  N+=.04*sin(S.yzx*vec3(2.7,3.4,3.1)+seed*vec3(6.3,17.1,11.7));
  N+=.007*sin(S.zxy*vec3(11.,9.,13.)+seed*vec3(31.,5.,23.));
  N=normalize(N);

  vec3 view=viewAt(q);
  vec3 P=S*r;
  vec3 R=reflect(-view,N);
  float grazing=pow(1.-sat(dot(view,N)),4.);
  vec3 radiance=metalAt(R,.1+.12*fract(seed*7.3));
  // vCross.w fades the badge out of a bead that moves away from it.
  vec4 image=vCross.w>0.?badgeImage(P,R):vec4(0.);
  radiance=mix(radiance,image.rgb,image.a*vCross.w);
  if(!neighbour(P,R,a,r,radiance)) neighbour(P,R,b,r,radiance);
  // Neighbours also hide part of the room from the sides that face them.
  radiance*=1.-.5*smoothstep(.35,.9,c);
  vec3 color=tone(radiance,grazing);
  color*=1.-.5*seam*bell(w/(line*.55));
  // Fine handling marks, only visible inside the highlights.
  float mark=random(floor((S.xy*mat2(.8,.6,-.6,.8)+seed)*vec2(7.,90.)));
  color*=.985+.03*mark;
  color=mix(color,chainAlloy*.055*sat(1.-dot(S,pole)*.6+.3),mouth);
  return vec4(color,1.);
}
// The dumbbell pin between two shells.
vec4 link(vec2 q,out float z){
  z=0.;
  float extent=length(vBefore.xyz);
  vec3 u=vBefore.xyz/extent;
  float A=1.-u.z*u.z;
  if(A<.002) return vec4(0.);
  float s0=dot(q,u.xy);
  float B=-s0*u.z;
  float C=dot(q,q)-s0*s0-vCenter.w*vCenter.w;
  float h=B*B-A*C;
  if(h<=0.) return vec4(0.);
  z=(-B+sqrt(h))/A;
  vec3 P=vec3(q,z);
  float s=dot(P,u);
  if(abs(s)>extent) return vec4(0.);
  // It enters the openings of both beads, which hide the rest of it.
  for(int k=-1;k<2;k+=2){
    vec3 end=u*extent*float(k);
    vec2 d=q-end.xy;
    float cap=vAfter.y*vAfter.y-dot(d,d);
    if(cap>0. && end.z+sqrt(cap)>z) return vec4(0.);
  }
  vec3 N=normalize(P-u*s);
  vec3 view=viewAt(q);
  vec3 radiance=metalAt(reflect(-view,N),.55);
  // It sits in the shadow of both beads. vAfter.x is the free half length.
  float open=sat(1.-abs(s)/max(.001,vAfter.x));
  return vec4(tone(radiance*mix(.1,.62,open),0.),1.);
}

// Pressed coupling around two beads: a tube with a keyhole slot. x runs along
// the chain and the slot opens towards +y. The unit is one bead radius.
float claspShell(vec3 p,float gap){
  vec3 q=p;
  q.x-=clamp(q.x,-gap-.12,gap+.12);
  float shell=abs(length(q)-1.15)-.055;
  float waist=.36+.27*bell((abs(p.x)-gap)/.52);
  float slot=max(abs(p.z)-waist,-p.y);
  float open=length(p.yz)-.42;
  return max(max(shell,-slot),-open)-.012;
}
float claspBeads(vec3 p,float gap){
  float pair=length(vec3(abs(p.x)-gap,p.yz))-.99;
  float pin=max(length(p.yz)-.3,abs(p.x)-gap);
  return min(pair,pin);
}
float claspField(vec3 p,float gap){return min(claspShell(p,gap),claspBeads(p,gap));}
vec4 clasp(vec2 q,out float z){
  z=0.;
  float r=vCenter.w/1.3;
  float gap=vAfter.x/r;
  mat3 frame=mat3(normalize(vBefore.xyz),vCross.xyz,cross(normalize(vBefore.xyz),vCross.xyz));
  float reach=gap+1.4;
  float r2=dot(q,q)/(r*r);
  if(r2>reach*reach) return vec4(0.);
  float top=sqrt(reach*reach-r2);
  vec3 p=transpose(frame)*vec3(q/r,top);
  vec3 ray=transpose(frame)*vec3(0.,0.,-1.);
  float t=0.;
  for(int i=0;i<54;i++){
    float d=claspField(p,gap);
    if(d<.004){
      vec2 e=vec2(.006,0.);
      vec3 n=normalize(vec3(
        claspField(p+e.xyy,gap)-claspField(p-e.xyy,gap),
        claspField(p+e.yxy,gap)-claspField(p-e.yxy,gap),
        claspField(p+e.yyx,gap)-claspField(p-e.yyx,gap)));
      z=(top-t)*r;
      vec3 N=frame*n;
      vec3 view=viewAt(q);
      vec3 R=reflect(-view,N);
      vec3 bounce=transpose(frame)*R;
      bool inside=claspBeads(p,gap)<claspShell(p,gap);
      float ao=sat(claspField(p+.14*n,gap)/.14)*.5+.5*sat(claspField(p+.4*n,gap)/.4);
      float blocked=sat(claspField(p+.5*bounce,gap)/.32);
      vec3 radiance=metalAt(R,inside?.15:.3);
      // The strip is drawn lengthwise, which leaves faint straight lines.
      if(!inside) radiance*=.95+.1*random(vec2(floor(atan(p.z,p.y)*34.),3.));
      radiance*=mix(.3,1.,ao)*mix(.18,1.,blocked);
      return vec4(tone(radiance,pow(1.-sat(dot(view,N)),4.)),1.);
    }
    t+=d*.86;
    if(t>2.*top) break;
    p+=ray*(d*.86);
  }
  return vec4(0.);
}
void main(){
  int stored=texelFetch(badgeDepth,ivec2(gl_FragCoord.xy)-tile,0).r;
  float badge=stored==${emptyDepth}?-1e9:float(stored)/256.;
  vec4 sum=vec4(0.);
  for(int i=0;i<samples;i++){
    vec2 tap=fract((float(i)+.5)*vec2(1.,samples==16?7.:3.)/float(samples))-.5;
    vec2 q=vPoint+tap*pixel;
    float z;
    vec4 color=vBefore.w<.5 ? bead(q,z) : vBefore.w<1.5 ? link(q,z) : clasp(q,z);
    // Each sample belongs to one side of the badge, so a bead halfway through
    // the hole is cut exactly where the metal hides it.
    if((vCenter.z+z>badge)==(inFront==1)) sum+=color;
  }
  if(sum.a<=0.) discard;
  outColor=sum/float(samples);
}`;

// Many faint layers add up in 8 bits. A little noise hides the steps.
const dither = `
float dithered(float a){
  float n=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
  return a<.002 ? 0. : a+(n-.5)/255.;
}`;

// A soft shadow on a wall behind the badge, evaluated instead of blurred.
export const beadShadowFragment = `#version 300 es
precision highp float;
uniform vec3 shadow;
uniform float strength;
${dither}
flat in vec4 vCenter, vBefore, vAfter, vCross;
in vec2 vPoint;
out vec4 outColor;
void main(){
  float r=vCenter.w,blur=shadow.z*.8;
  float spread=r*r+blur*blur;
  float a=strength*1.25*r*r/spread*exp(-dot(vPoint,vPoint)/spread);
  if(vBefore.w>.5 && vBefore.w<1.5) discard;
  outColor=vec4(0.,0.,0.,dithered(a));
}`;

export const badgeShadowFragment = `#version 300 es
precision highp float;
precision highp sampler2D;
float sat(float x){return clamp(x,0.,1.);}
${shape}
uniform vec2 tileCenter;
uniform vec3 shadow;
uniform float strength;
${dither}
out vec4 outColor;
void main(){
  vec2 wall=(gl_FragCoord.xy-tileCenter)*vec2(pixel,-pixel);
  // Follow the light from the wall to the middle plane of the badge.
  vec3 start=vec3(wall,-shadow.z*2.)-origin;
  vec3 light=vec3(-shadow.xy,1.);
  vec3 n=rotation[2];
  float slope=dot(n,light);
  slope=abs(slope)<.12?(slope<0.?-.12:.12):slope;
  vec3 p=transpose(rotation)*(start-light*dot(n,start)/slope);
  float d=solid(p.xy,sampleField(p.xy).x);
  outColor=vec4(0.,0.,0.,dithered(strength*(1.-smoothstep(-shadow.z,shadow.z,d))*sat(abs(slope)*2.)));
}`;

export const compositeFragment = `#version 300 es
precision highp float;
precision highp sampler2D;
uniform sampler2D badgeColor;
uniform ivec2 tile;
out vec4 outColor;
void main(){
  outColor=texelFetch(badgeColor,ivec2(gl_FragCoord.xy)-tile,0);
}`;
