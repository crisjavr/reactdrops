import type { EnamelBadgeSettings } from './enamel-badge';
import {
  clamp,
  dividerRadius,
  metals,
  pinMount,
  pinRadius,
  rimOverlap,
  type PreparedLogo,
} from './enamel-material';

// Both rendering paths use the same upright camera and projection. Keep
// the frame fixed during a turn so the visible thickness changes naturally.
export function badgeCamera(
  canvas: HTMLCanvasElement,
  s: EnamelBadgeSettings,
  w: number,
  h: number,
  unit: number,
  diameter: number,
) {
  const solid = s.mode === '3d';
  const rad = Math.PI / 180;
  const pitch = solid ? (s.tilt % 360) * rad : 0;
  const yaw = solid ? (s.yaw % 360) * rad : 0;
  const spin = s.rotation * rad;
  const cp = Math.cos(pitch),
    sp = Math.sin(pitch),
    cy = Math.cos(yaw),
    sy = Math.sin(yaw);
  const cr = Math.cos(spin),
    sr = Math.sin(spin);
  const a = cy * cr + sy * sp * sr,
    b = cp * sr,
    c = -cy * sr + sy * sp * cr,
    d = cp * cr;
  const det = a * d - b * c;
  const depth = solid ? unit * clamp(s.depth, 12) : 0;
  const dx = sy * cp * depth,
    dy = -sp * depth;
  const projectedW = Math.abs(a) * w + Math.abs(c) * h + Math.abs(dx);
  const projectedH = Math.abs(b) * w + Math.abs(d) * h + Math.abs(dy);
  // Fit the swept silhouette once. Its bounding radius is independent of
  // both viewing angles, so the camera never zooms while the pin turns.
  const pixel = Math.hypot(diameter, unit * 12) / (0.96 * Math.min(canvas.width, canvas.height));
  if (solid && s.shadow && canvas.parentElement) {
    const style = canvas.parentElement.style;
    style.setProperty('--contact-y', 50 + (50 * projectedH) / pixel / canvas.height + '%');
    style.setProperty('--contact-w', (104 * projectedW) / pixel / canvas.width + '%');
  }
  return { a, b, c, d, cp, sp, cy, sy, cr, sr, det, depth, dx, dy, pixel, projectedW, projectedH };
}

const vertex = `#version 300 es
void main(){
  vec2 uv = vec2((gl_VertexID<<1)&2,gl_VertexID&2);
  gl_Position=vec4(uv*2.-1.,0.,1.);
}`;

// Bake the light cards once, in camera space. The material color and
// Fresnel response still depend on the live surface normal and view.
const environment = `#version 300 es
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

const fragment = `#version 300 es
precision highp float;
precision highp sampler2D;
uniform sampler2D artwork, contours;
uniform highp samplerCube enamelMap, polishMap, satinMap;
uniform mat3 rotation;
uniform vec2 extent;
uniform vec2 tileCenter, size;
uniform vec3 alloy, base;
uniform float pixel, unit, rim, pad, depth, gloss, divider, overlap, halo;
uniform bool settle, original;
// Projected center and radius of the clutch, in artwork pixels.
uniform vec3 clutch;
out vec4 outColor;

float sat(float x){return clamp(x,0.,1.);}

float bell(float x){return exp(-x*x);}
float random(vec2 p){
  vec3 h=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
  h+=dot(h,h.yzx+33.33);
  return fract((h.x+h.y)*h.z);
}
vec2 sampleField(vec2 p) {
  vec2 q=abs(p)-size*.5;
  vec2 f=texture(contours,.5+p/size).rg;
  f.x+=length(max(q,0.));
  return f;
}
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
vec3 lightAt(highp samplerCube lightMap, vec3 direction){
  vec3 encoded=texture(lightMap,direction).rgb;
  return 32.*encoded*encoded;
}
vec3 film(vec3 x){
  return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);
}
vec3 plate(vec3 N,vec3 view,float grain,float softness){
  vec3 R=reflect(-view,N);
  float grazing=pow(1.-sat(dot(view,N)),4.);
  vec3 tint=mix(alloy*alloy,vec3(1.),grazing*.75);
  vec3 radiance=mix(lightAt(polishMap,R),lightAt(satinMap,R),softness);
  return sqrt(film(tint*radiance*(.86+grain*.085)));
}
// Intersect a camera ray with the extrusion in local coordinates.
// No inverse of the projected face is needed, even exactly edge-on.
vec3 eyeDirection(){
  return vec3(rotation[0].z,rotation[1].z,rotation[2].z);
}
vec3 entryPoint(vec2 screen, vec3 eye, out float span){
  vec3 center=transpose(rotation)*vec3(screen,0.);
  vec3 halfBox=vec3(size,depth)*.5;
  vec3 dir=mix(eye,vec3(1e-7),lessThan(abs(eye),vec3(1e-7)));
  vec3 t0=(-halfBox-center)/dir, t1=(halfBox-center)/dir;
  vec3 nearPlane=max(t0,t1), farPlane=min(t0,t1);
  float first=min(nearPlane.x,min(nearPlane.y,nearPlane.z));
  float last=max(farPlane.x,max(farPlane.y,farPlane.z));
  span=first-last;
  return center+first*eye;
}
// The centre sample already has its ray intersection and distance field.
vec4 shade(vec2 screen,vec3 start,float span,vec2 field){
  vec3 eye=eyeDirection();
  if(span<0.) return vec4(0.);
  vec2 origin=start.xy;
  vec2 ray=-eye.xy*span;
  float travel=length(ray);
  vec2 p=origin;
  float d=field.x-pad-rim;
  float aa=max(.45,pixel*.78);
  if(d>travel+aa) return vec4(0.);
  float frontD=d;
  float t=0.;
  if(d>0. && travel>.001) {
    for(int i=0;i<32;++i){
      t+=max(.18,d*.94)/travel;
      p=origin+min(t,1.)*ray;
      field=sampleField(p);
      d=field.x-pad-rim;
      if(d<.12 || t>=1.) break;
    }
  }
  float coverage=1.-smoothstep(-aa,aa,d);
  if(t>0. && t<1. && d<=.12) coverage=1.;
  if(coverage<.001) return vec4(0.);
  float border=field.x-pad;
  float wire=divider>0.?field.y:1e4;
  bool wall=frontD>0. && t>0.;
  vec4 ink=vec4(0.);
  if(original && !wall && eye.z>=0.){
    // Exact colors at every angle: no glaze, light or dividers on the logo.
    ink=inkAt(p,field.x,aa);
    if(-border>overlap+aa) return vec4(ink.rgb+base*(1.-ink.a),1.)*coverage;
  }
  float radius=max(1.4,unit*(wall?2.1:.72));
  vec2 ex=vec2(radius,0.);
  vec2 ey=ex.yx;
  vec2 xp=sampleField(p+ex),xm=sampleField(p-ex);
  vec2 yp=sampleField(p+ey),ym=sampleField(p-ey);
  vec2 outward=vec2(xp.x-xm.x,yp.x-ym.x)/(2.*radius);

  vec3 view=normalize(vec3(-screen/(unit*355.),1.));
  vec3 color;
  if(wall){
    // A gently convex polished wall reflects broad light cards. Keep
    // the fine brushing on the front lip out of the side normal.
    vec2 edge=outward/max(.025,length(outward));
    float h=sat(.5-(start.z-t*span*eye.z)/max(depth,.001));
    float rolled=.54*exp(-h*18.)-.64*exp((h-1.)*17.)+.08*(.5-h);
    vec3 normal=normalize(rotation*vec3(edge,rolled));
    color=plate(normal,view,0.,1.);
    color*=.93-.39*h+.102*bell((h-.82)*15.);
    color+=alloy*.14*bell((h-.90)*29.);
  } else if(eye.z<0.){
    // Brushed metal reverse with a stamped perimeter and a rolled edge.
    float u=sat(1.+d/rim);
    float grain=random(floor(p*vec2(.065,1.65)))-.5;
    float bevel=1.3*exp(12.*(u-1.))-.19*bell((u-.24)*10.);
    vec2 slope=outward*bevel+p/size*.24+vec2(0.,grain*.014);
    vec3 normal=normalize(rotation*vec3(slope,-1.));
    color=plate(normal,view,grain,.8-.72*u);
    color*=.92+grain*.08-.32*bell((u-.28)*20.);
    color+=alloy*(.065+.12*bell((u-.62)*15.));
  } else {
    float grain=random(floor(p))-.5;
    float dist=min(-border,wire-divider);
    float meniscus=max(.78,unit*1.22);
    float fromLip=max(0.,dist)/meniscus;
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
      float diffuse=(.874+.166*key-.044*p.y/size.y)*occlusion;
      enamel=pigment*diffuse;
      vec3 reflection=lightAt(enamelMap,R);
      enamel+=gloss*reflection*(fresnel*1.55+.047*exp(-fromLip))*(1.-enamel*.77);
      enamel+=grain*.021;
      // Subtle unevenness in the resin and tiny pinpricks in the polish.
      enamel+=.004*sin(p.x/unit*.38+cos(p.y/unit*.43));
      enamel+=gloss*.29*pow(random(floor(p*1.35)),420.)*(.28+.72*sat(key));
      if(dist>aa) return vec4(clamp(enamel,0.,1.)*coverage,coverage);
    }
    // The rim has a crowned cross-section with a flat polished land, a
    // small inner fillet, and a steeper bevel rolling down onto the side.
    float u=sat((border+divider)/(rim+divider));
    float brushed=random(floor(p*vec2(.13,2.4)))-.5;
    float scratch=sin(3.6*p.y+.23*p.x+sin(p.x*.13))*.003;
    float roll=-.98*exp(-10.*u)+.13*(2.*u-1.)+1.43*exp(12.*(u-1.));
    float land=divider>0. ? smoothstep(0.,.54*rim,border) : 1.;
    vec2 metalSlope=mix(-lip*min(1.,wire/max(.1,divider))*.64,outward*roll+p/size*.22,land);
    vec3 metalNormal=normalize(rotation*vec3(metalSlope+vec2(scratch,grain*.009),1.));
    vec3 metal=plate(metalNormal,view,grain,0.);
    metal*=mix(.74,.98+brushed*.034,land);
    metal+=vec3(.16)*bell((u-.74)*19.)*land;
    metal*=1.-.28*land*bell((u-.86)*29.);
    metal*=1.-.50*exp(-abs(dist)/max(.35,unit*.12));
    float weight=1.-smoothstep(-aa*.65,aa*.65,dist-overlap);
    color=mix(enamel,metal,weight);
    color=ink.rgb+color*(1.-ink.a);
  }
  return vec4(clamp(color,0.,1.)*coverage,coverage);
}

vec4 badge(vec2 screen){
  // Shade broad enamel once in motion. Keep subpixel coverage for
  // raised dividers, the silhouette and the reflective outer bevel.
  if(any(greaterThan(abs(screen),extent+2.*pixel))){
    return vec4(0.);
  }
  vec3 eye=eyeDirection();
  float span;
  vec3 start=entryPoint(screen,eye,span);
  vec2 f=sampleField(start.xy);
  float footprint=pixel/max(.12,abs(eye.z));
  float border=f.x-pad;
  if(span>=0. && border>rim+length(eye.xy)*span+2.*footprint){
    return vec4(0.);
  }
  bool bevel=border > -divider-1.5*footprint && border < rim+1.5*footprint;
  bool detail=border > -1.5*unit || (eye.z>=0. && divider>0. && f.y < divider+1.5*unit);
  int samples=bevel ? (settle ? 16 : 8) : (settle || detail || original ? 4 : 1);
  vec4 sum=vec4(0.);
  // Stratified sample lattice with unique x and y for every tap.
  for(int i=0;i<samples;i++){
    vec2 point=screen;
    if(samples>1){
      vec2 tap=fract((float(i)+.5)*vec2(1.,samples==16?7.:3.)/float(samples))-.5;
      point+=tap*pixel;
      start=entryPoint(point,eye,span);
      f=sampleField(start.xy);
    }
    sum+=shade(point,start,span,f);
  }
  return sum/float(samples);
}

// The clutch has its own small coordinate system, with z measured away
// from the back plate. Fold x to form the two opposing spring tabs.
float roundedSection(vec2 q,float r){
  return length(max(q,0.))+min(max(q.x,q.y),0.)-r;
}
// One radius is 5.5 mm. The rolled flange and bridge span 7 mm in
// height, plus the short standoff between the badge and the clutch.
float hardware(vec3 p){
  vec2 q=abs(p.xy);
  float r=length(q);
  float foot=roundedSection(vec2(r-.31,abs(p.z-.045)-.018),.032);
  float post=roundedSection(vec2(r-.067,abs(p.z-.35)-.27),.022);
  float base=roundedSection(vec2(r-.91,abs(p.z-.268)-.016),.03);
  float lip=length(vec2(r-.944,p.z-.293))-.056;
  float body=min(min(foot,post),min(base,lip));

  // Two pairs of square impressions on each side of the stamped disc.
  vec2 stamp=vec2(abs(dot(q,vec2(.8,-.6))-.055)-.165,dot(q,vec2(.6,.8))-.657);
  float facet=max(abs(stamp.x),abs(stamp.y));
  body=min(body,(abs(p.z-.287)+.69*facet-.111)*.81);

  // Cut two windows in a domed shell. The rolled edges merge into a
  // narrow bridge over the post and flare out at the circular flange.
  float crown=length(vec2(r,(p.z-.302)*.785))-.896;
  float window=roundedSection(vec2(.352-q.x,q.y-.385+.09*q.x*q.x),.281);
  float bridge=roundedSection(vec2(abs(crown)-.012,-window),.032);
  body=min(body,max(bridge,.304-p.z));

  // Two leaves bend out from a common pierced seat. A small embossed
  // rib follows the bend of each spring below its rounded thumb pad.
  float seat=roundedSection(vec2(r-.188,abs(p.z-.395)-.054),.036);
  float collar=length(vec2(r-.125,p.z-.5))-.037;
  float u=q.x-.14;
  float rise=.423+u*(.42+u*(3.55-3.69*u))+.63*q.y*q.y;
  float taper=.098*(1.-smoothstep(.19,.53,q.x));
  float pad=roundedSection(vec2(abs(q.x-.392)-.113,q.y-.17+taper),.154);
  float rib=roundedSection(vec2(abs(q.x-.423)-.067,q.y-.008),.045);
  float emboss=.047*(1.-smoothstep(-.029,.029,rib));
  float leaf=roundedSection(vec2(abs(p.z-rise-emboss)*.51-.009,pad),.018);
  return min(body,min(leaf,min(collar,seat)));
}
vec4 hitPin(vec2 offset,vec3 ray){
  // Start at the enclosing sphere. The whole operation is restricted
  // to the projected hardware, even with the badge exactly edge-on.
  float r2=dot(offset,offset);
  if(r2>1.3456) return vec4(0.);
  float halfSpan=sqrt(1.3456-r2);
  vec3 p=transpose(rotation)*vec3(offset,0.);
  p.z=.8-p.z;
  p+=ray*halfSpan;
  float travel=0.;
  float eps=clamp(pixel/clutch.z*.085,.0007,.009);
  for(int i=0;i<60;i++){
    float dist=hardware(p);
    if(dist<eps) {
      vec2 e=vec2(.004,0.);
      vec3 n=normalize(vec3(
        hardware(p+e.xyy)-hardware(p-e.xyy),
        hardware(p+e.yxy)-hardware(p-e.yxy),
        hardware(p+e.yyx)-hardware(p-e.yyx)));
      vec3 N=rotation*vec3(n.xy,-n.z);
      vec3 view=normalize(vec3(-(clutch.xy+offset*clutch.z)/(unit*355.),1.));
      float grain=random(floor(p.xy*clutch.z))-.5;
      vec3 metal=plate(N,view,grain,.19);
      float ao=sat(hardware(p+.16*n)/.16);
      float cavity=sat(hardware(p+.37*n)/.37);
      metal*=mix(.53,1.,ao)*mix(.73,1.,cavity);
      metal+=alloy*(.16+.11*sat(-N.y));
      return vec4(metal,1.);
    }
    travel+=dist*.84;
    if(travel>halfSpan*2.) break;
    p-=ray*(dist*.84);
  }
  return vec4(0.);
}
void main(){
  vec2 screen=(gl_FragCoord.xy-tileCenter)*vec2(pixel,-pixel);
  vec4 body=badge(screen);
  vec3 eye=eyeDirection();
  vec2 delta=screen-clutch.xy;
  if(clutch.z<=0. || (eye.z>=0. && body.a>=1.)){
    outColor=body;
    return;
  }
  if(eye.z<0. && body.a>0.){
    // Contact occlusion belongs to the plate only, never to the background.
    vec2 contact=delta/clutch.z-.8*rotation[2].xy;
    float r2=dot(contact,contact);
    body.rgb*=1.-.33*exp(-1.65*r2)-.28*exp(-6.*r2);
  }
  float bound=clutch.z*1.16+pixel;
  if(dot(delta,delta)>bound*bound){
    outColor=body;
    return;
  }
  vec4 pin=vec4(0.);
  int taps=settle ? 4 : 2;
  for(int i=0;i<taps;i++){
    vec2 tap=fract((float(i)+.5)*vec2(1.,3.)/float(taps))-.5;
    pin+=hitPin((delta+tap*pixel)/clutch.z,vec3(eye.xy,-eye.z));
  }
  pin/=float(taps);
  // The rear plane separates the two solids, so their depth order
  // depends only on the camera direction, even through transparent holes.
  outColor=eye.z<0. ? pin+body*(1.-pin.a) : body+pin*(1.-body.a);
}`;

function compileProgram(gl: WebGL2RenderingContext, fragment: string) {
  const program = gl.createProgram()!;
  for (const [type, code] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ] as const) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, code);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS))
      throw new Error(gl.getShaderInfoLog(shader) ?? 'Shader compilation failed');
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS))
    throw new Error(gl.getProgramInfoLog(program) ?? 'Shader linking failed');
  gl.useProgram(program);
  return program;
}

const lightMaps = ['enamelMap', 'polishMap', 'satinMap'] as const;

function bakeReflections(gl: WebGL2RenderingContext) {
  const program = compileProgram(gl, environment);
  const frame = gl.createFramebuffer();
  const size = 256;
  const face = gl.getUniformLocation(program, 'face');
  const material = gl.getUniformLocation(program, 'material');
  gl.uniform1f(gl.getUniformLocation(program, 'resolution'), size);
  gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
  gl.viewport(0, 0, size, size);
  // Units 0 and 1 change per logo. Leave these three shared cubes bound.
  lightMaps.forEach((_, i) => {
    gl.activeTexture(gl.TEXTURE2 + i);
    const cube = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_CUBE_MAP, cube);
    gl.texStorage2D(gl.TEXTURE_CUBE_MAP, 1, gl.RGBA8, size, size);
    gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.uniform1i(material, i);
    for (let side = 0; side < 6; side++) {
      gl.framebufferTexture2D(
        gl.FRAMEBUFFER,
        gl.COLOR_ATTACHMENT0,
        gl.TEXTURE_CUBE_MAP_POSITIVE_X + side,
        cube,
        0,
      );
      gl.uniform1i(face, side);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
  });
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.deleteFramebuffer(frame);
  gl.deleteProgram(program);
}

function createStudio() {
  const target = document.createElement('canvas');
  const gl = target.getContext('webgl2', {
    antialias: false,
    depth: false,
    alpha: true,
    premultipliedAlpha: true,
  });
  if (!gl) return;
  bakeReflections(gl);
  const program = compileProgram(gl, fragment);
  const locations = new Map<string, WebGLUniformLocation | null>();
  const uniform = (name: string) => {
    if (!locations.has(name)) locations.set(name, gl.getUniformLocation(program, name));
    return locations.get(name)!;
  };
  gl.uniform1i(uniform('artwork'), 0);
  gl.uniform1i(uniform('contours'), 1);
  lightMaps.forEach((name, i) => gl.uniform1i(uniform(name), 2 + i));
  return { gl, target, uniform };
}

// Keep all draws ahead of the first WebGL → 2D copy. Interleaving those
// operations forces the browser to synchronize the GPU once per pin.
export type BadgeTile = {
  canvas: HTMLCanvasElement;
  paint: (x: number, y: number) => void;
};

export function drawTiles(tiles: BadgeTile[]) {
  if (!studio || !tiles.length) return;
  const { target } = studio;
  let width = 0,
    height = 0;
  for (const { canvas } of tiles) {
    width = Math.max(width, canvas.width);
    height = Math.max(height, canvas.height);
  }
  // Bound the scratch surface even for many large independent badges.
  const columns = Math.min(
    Math.ceil(Math.sqrt(tiles.length)),
    Math.max(1, Math.floor(4096 / width)),
  );
  const rows = Math.min(Math.ceil(tiles.length / columns), Math.max(1, Math.floor(4096 / height)));
  if (target.width !== width * columns) target.width = width * columns;
  if (target.height !== height * rows) target.height = height * rows;
  const capacity = columns * rows;
  for (let first = 0; first < tiles.length; first += capacity) {
    const count = Math.min(capacity, tiles.length - first);
    for (let i = 0; i < count; i++) {
      tiles[first + i].paint((i % columns) * width, Math.floor(i / columns) * height);
    }
    for (let i = 0; i < count; i++) {
      const { canvas } = tiles[first + i];
      const ctx = canvas.getContext('2d')!;
      const x = (i % columns) * width;
      const y = Math.floor(i / columns) * height;
      const { width: w, height: h } = canvas;
      ctx.clearRect(0, 0, w, h);
      ctx.drawImage(target, x, y, w, h, 0, 0, w, h);
    }
  }
}

function uploadTextures(
  gl: WebGL2RenderingContext,
  { width, height, margin, colors, outline, wires }: PreparedLogo,
) {
  // The contour field needs working space for extrusion and padding. Artwork
  // only needs one transparent texel beyond the ink for bilinear sampling.
  const trim = margin - 1;
  const artWidth = width - trim * 2,
    artHeight = height - trim * 2;
  const bytes = artWidth * artHeight * 4 + width * height * (wires ? 4 : 2);
  const textures = [gl.createTexture(), gl.createTexture()];
  textures.forEach((texture, i) => {
    gl.activeTexture(gl.TEXTURE0 + i);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    if (i === 0) {
      gl.pixelStorei(gl.UNPACK_ROW_LENGTH, width);
      try {
        gl.texImage2D(
          gl.TEXTURE_2D,
          0,
          gl.RGBA,
          artWidth,
          artHeight,
          0,
          gl.RGBA,
          gl.UNSIGNED_BYTE,
          colors,
          trim * (width + 1) * 4,
        );
      } finally {
        gl.pixelStorei(gl.UNPACK_ROW_LENGTH, 0);
      }
    } else if (!wires)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, width, height, 0, gl.RED, gl.FLOAT, outline);
    else {
      const distances = new Float32Array(outline.length * 2);
      for (let j = 0; j < outline.length; j++) {
        distances[2 * j] = outline[j];
        distances[2 * j + 1] = wires[j];
      }
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG16F, width, height, 0, gl.RG, gl.FLOAT, distances);
    }
  });

  return { textures, bytes };
}

let studio: ReturnType<typeof createStudio>;
export function uploadBadge(logo: PreparedLogo) {
  if (!studio || studio.gl.isContextLost()) studio = createStudio();
  if (!studio) return;
  const { gl, target, uniform } = studio;
  const { width, height, unit, margin, radius, halo } = logo;
  const mount = pinMount(logo);
  const divider = logo.wires ? dividerRadius(unit) : 0;
  const { textures, bytes } = uploadTextures(gl, logo);

  function paint(
    canvas: HTMLCanvasElement,
    s: EnamelBadgeSettings,
    settle: boolean,
    x: number,
    y: number,
  ) {
    const rim = unit * clamp(s.rim, 4, 0.4),
      pad = unit * clamp(s.padding, 14);
    const w = width - 2 * (margin - pad - rim),
      h = height - 2 * (margin - pad - rim);
    const { a, b, c, d, cp, sp, cy, sy, cr, sr, depth, projectedW, projectedH, pixel } =
      badgeCamera(canvas, s, w, h, unit, 2 * (radius + rim + pad));
    const bottom = target.height - y - canvas.height;
    gl.viewport(x, bottom, canvas.width, canvas.height);
    textures.forEach((texture, i) => {
      gl.activeTexture(gl.TEXTURE0 + i);
      gl.bindTexture(gl.TEXTURE_2D, texture);
    });
    gl.uniformMatrix3fv(uniform('rotation'), false, [
      a,
      b,
      -sy * cr + cy * sp * sr,
      c,
      d,
      sy * sr + cy * sp * cr,
      sy * cp,
      -sp,
      cy * cp,
    ]);
    const radius3d = s.mode === '3d' && s.pinBack ? pinRadius(mount, unit, pad + rim) : 0;
    const z = depth / 2 + 0.8 * radius3d;
    gl.uniform3f(
      uniform('clutch'),
      a * mount.x + c * mount.y - sy * cp * z,
      b * mount.x + d * mount.y + sp * z,
      radius3d,
    );
    gl.uniform2f(uniform('extent'), projectedW * 0.5, projectedH * 0.5);
    gl.uniform2f(uniform('tileCenter'), x + canvas.width / 2, bottom + canvas.height / 2);
    gl.uniform2f(uniform('size'), width, height);
    gl.uniform3fv(uniform('alloy'), metals[s.finish]);
    const rgb = parseInt(s.backing.slice(1), 16);
    gl.uniform3f(
      uniform('base'),
      ((rgb >> 16) & 255) / 255,
      ((rgb >> 8) & 255) / 255,
      (rgb & 255) / 255,
    );
    gl.uniform1f(uniform('unit'), unit);
    gl.uniform1f(uniform('pixel'), pixel);
    gl.uniform1f(uniform('pad'), pad);
    gl.uniform1f(uniform('rim'), rim);
    gl.uniform1f(uniform('depth'), depth);
    gl.uniform1f(uniform('gloss'), clamp(s.gloss));
    const original = s.variant === 'original';
    gl.uniform1f(uniform('divider'), s.seams && !original ? divider : 0);
    gl.uniform1f(uniform('overlap'), original && pad === 0 ? rimOverlap + halo : 0);
    gl.uniform1f(uniform('halo'), halo);
    gl.uniform1i(uniform('original'), Number(original));
    gl.uniform1i(uniform('settle'), Number(settle));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  return {
    bytes,
    dispose() {
      textures.forEach((texture) => gl.deleteTexture(texture));
    },
    draw(canvas: HTMLCanvasElement, s: EnamelBadgeSettings, settle: boolean, batch?: BadgeTile[]) {
      if (gl.isContextLost()) return false;
      const tile: BadgeTile = { canvas, paint: (x, y) => paint(canvas, s, settle, x, y) };
      if (batch) batch.push(tile);
      else drawTiles([tile]);
      return true;
    },
  };
}
