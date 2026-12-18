export const radialEchoVertex = `#version 300 es
precision highp float;
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

export const radialEchoFragment = `#version 300 es
precision highp float;
uniform highp sampler2D uPaletteLut;
uniform float uPaletteSize;
uniform vec2 uSize;
uniform vec2 uSpan;
uniform vec2 uCenter;
uniform vec2 uRepeat;
uniform vec2 uGradient;
uniform vec2 uBlurCenter;
uniform float uRadius;
uniform float uRingLog;
uniform float uRotation;
uniform float uGradientRadius;
uniform float uGradientCurve;
uniform float uPhase;
uniform vec4 uAlignment; // strength, center phase, horizontal and vertical slopes
uniform vec4 uArc; // orientation, travel, drift, phase per layer
uniform bool uMirrorFan;
uniform float uBalance;
uniform float uBlur;
uniform int uBlurSamples;
uniform float uGrain;
uniform float uGrainSize;
uniform float uSeed;
uniform vec3 uDark;
uniform vec3 uBlue;
uniform vec3 uPink;
uniform vec3 uRed;
uniform vec3 uWine;
uniform vec4 uStops;
out vec4 outColor;

vec3 palette(float phase) {
  if (uPaletteSize>0.0) return texture(uPaletteLut,vec2(fract(phase)+.5/uPaletteSize,.5)).rgb;
  float t = fract(phase);
  t = pow(t, exp2(uBalance));
  if (t < uStops.x) return mix(uDark, uBlue, t / uStops.x);
  if (t < uStops.y) return mix(uBlue, uPink, (t-uStops.x)/(uStops.y-uStops.x));
  if (t < uStops.z) return mix(uPink, uRed, (t-uStops.y)/(uStops.z-uStops.y));
  if (t < uStops.w) return mix(uRed, uWine, (t-uStops.z)/(uStops.w-uStops.z));
  return mix(uWine, uDark, (t-uStops.w)/(1.0-uStops.w));
}

float gradientRamp(float d) {
  return pow(d,uGradientCurve);
}

// Each disc meets the passing color wave at a slightly different time.
// Anchor the timing near the middle of the visible stack.
float layerPhase(float offset, vec2 uv, float layer) {
  if (uAlignment.x==0.) return uPhase+offset;
  float sweep=uAlignment.y+dot(uv-.5,uAlignment.zw);
  float stagger=(layer-4.)*.05;
  return uPhase+mix(offset,sweep+stagger,uAlignment.x);
}

vec2 rotatePoint(vec2 p, float angle) {
  float c=cos(angle), s=sin(angle);
  return vec2(c*p.x-s*p.y, s*p.x+c*p.y);
}

// Continue the first band's spacing inward. Negative indices keep rotation
// and color phase continuous with the existing outer layers.
float innerLayer(inout vec2 q, inout float radius, vec2 shift, float spacing, float aa) {
  float layer=0.;
  for (int i=0; i<128; i++) {
    float nextRadius=radius-spacing;
    if (nextRadius<=aa) break;
    vec2 nextQ=q+shift;
    if (dot(nextQ,nextQ)>(nextRadius+aa)*(nextRadius+aa)) break;
    q=nextQ;
    radius=nextRadius;
    layer-=1.;
  }
  return layer;
}

// Repeater translation accumulates linearly, while radius grows geometrically.
// Find the first opaque circle containing this pixel without drawing meshes.
vec3 echoOriginal(vec2 p) {
  vec2 q = p-uCenter;
  float layer = 0.0;
  vec2 local=vec2(0.0);
  float radius=uRadius;
  float stepScale=exp(uRingLog);
  float aa=.8/min(uSize.x,uSize.y);
  float distanceToCenter=0.0;
  for (int i=0; i<128; i++) {
    local=q/radius;
    distanceToCenter=length(q);
    if (distanceToCenter<=radius+aa) break;
    q-=uRadius*uRepeat;
    radius*=stepScale;
    layer+=1.0;
  }
  float spacing=uRadius*(stepScale-1.);
  if (layer==0.) {
    layer=innerLayer(q,radius,uRadius*uRepeat,spacing,aa);
    local=q/radius;
    distanceToCenter=length(q);
  }
  local=rotatePoint(local,-uRotation*layer);
  float t=layerPhase(-gradientRamp(min(length(local-uGradient)/uGradientRadius,1.0)),p/uSpan,layer);
  vec3 color=palette(t);
  if (distanceToCenter>radius-aa) {
    float nextRadius=layer<0. ? radius+spacing : radius*stepScale;
    vec2 next=rotatePoint((q-uRadius*uRepeat)/nextRadius,-uRotation*(layer+1.0));
    float nextRamp=gradientRamp(min(length(next-uGradient)/uGradientRadius,1.0));
    vec3 outside=palette(layerPhase(-nextRamp,p/uSpan,layer+1.));
    float coverage=smoothstep(-aa,aa,radius-distanceToCenter);
    color=mix(outside,color,coverage);
  }
  return color;
}

// Nested circles allow the containing copy to be carried along a blur ray.
// Keep the legacy lookup for non-nested controls and its 128-copy limit.
struct EchoCircle {
  int layer;
  float radius;
  float previousRadius;
};

void circleQ(vec2 p, int layer, vec2 shift, out vec2 q, out vec2 previousQ) {
  vec2 delta=p-uCenter;
  q=delta-shift*float(layer);
  previousQ=delta-shift*float(max(layer-1,0));
}

void rebuildCircle(vec2 p, float scale, vec2 shift, inout EchoCircle circle,
                   out vec2 q, out vec2 previousQ) {
  q=p-uCenter;
  previousQ=q;
  circle.radius=uRadius;
  circle.previousRadius=uRadius;
  for (int i=0; i<128; i++) {
    if (i>=circle.layer) break;
    previousQ=q;
    circle.previousRadius=circle.radius;
    q-=shift;
    circle.radius*=scale;
  }
}

bool locateCircle(vec2 p, float scale, vec2 shift, float aa,
                  inout EchoCircle circle, out vec2 q, out float distanceSquared) {
  vec2 previousQ;
  circleQ(p,circle.layer,shift,q,previousQ);
  distanceSquared=dot(q,q);
  float outer=circle.radius+aa;
  if (distanceSquared>outer*outer) {
    // If this circle misses, every smaller nested circle also misses.
    for (int i=0; i<128; i++) {
      circle.layer+=1;
      if (circle.layer>=128) return false;
      circle.previousRadius=circle.radius;
      q-=shift;
      circle.radius*=scale;
      distanceSquared=dot(q,q);
      outer=circle.radius+aa;
      if (distanceSquared<=outer*outer) return true;
    }
    return false;
  }
  // A ray can cross copies in either direction. Rebuild on a backwards step
  // to retain the original radius products instead of repeatedly dividing.
  for (int i=0; i<128; i++) {
    if (circle.layer<=0) break;
    outer=circle.previousRadius+aa;
    if (dot(previousQ,previousQ)>outer*outer) break;
    circle.layer-=1;
    rebuildCircle(p,scale,shift,circle,q,previousQ);
  }
  distanceSquared=dot(q,q);
  return true;
}

vec3 echoCoherent(vec2 p, float scale, vec2 shift, float aa,
                  inout bool enabled, inout EchoCircle circle,
                  inout int rotationLayer, inout vec2 rotation) {
  if (!enabled) return echoOriginal(p);
  vec2 q;
  float distanceSquared;
  if (!locateCircle(p,scale,shift,aa,circle,q,distanceSquared)) {
    // The legacy cap intentionally retains its final local coordinate. Keep
    // the complete original path, including that behavior, for this ray.
    enabled=false;
    return echoOriginal(p);
  }
  // The cache tracks only outward copies. Resolve inward bands per sample.
  if (circle.layer==0) return echoOriginal(p);
  // High copy counts magnify float coordinate differences; keep the exact
  // subtraction path for the complete ray in those uncommon custom settings.
  if (circle.layer>=16) {
    enabled=false;
    return echoOriginal(p);
  }
  if (rotationLayer!=circle.layer) {
    float angle=-uRotation*float(circle.layer);
    rotation=vec2(cos(angle),sin(angle));
    rotationLayer=circle.layer;
  }
  vec2 local=q/circle.radius;
  local=vec2(rotation.x*local.x-rotation.y*local.y,
             rotation.y*local.x+rotation.x*local.y);
  float d=min(length(local-uGradient)/uGradientRadius,1.0);
  // Retain exact coordinates at the singular center of custom ramps.
  if (d<.001) return echoOriginal(p);
  float t=layerPhase(-gradientRamp(d),p/uSpan,float(circle.layer));
  vec3 color=palette(t);
  float inner=circle.radius-aa;
  if (inner<0.0 || distanceSquared>inner*inner) {
    vec2 next=rotatePoint((q-shift)/(circle.radius*scale),
                          -uRotation*float(circle.layer+1));
    float nextRamp=gradientRamp(min(length(next-uGradient)/uGradientRadius,1.0));
    vec3 outside=palette(layerPhase(-nextRamp,p/uSpan,float(circle.layer+1)));
    float coverage=smoothstep(-aa,aa,circle.radius-sqrt(distanceSquared));
    color=mix(outside,color,coverage);
  }
  return color;
}

vec3 arcColor(vec2 uv, float layer, float spacing) {
  // Sweep across each band in its own coordinates so adjacent colors
  // stay staggered even while the entire stack drifts.
  if (uMirrorFan) uv.x=1.-uv.x;
  vec2 local=vec2(uv.x-layer*.088, .055+layer*spacing-uv.y);
  vec2 delta=rotatePoint(local-.5,-layer*uRotation)+.5-uGradient;
  float ramp=gradientRamp(length(delta)/uGradientRadius);
  return palette(layerPhase(ramp+layer*uArc.w,uv,layer));
}

// A fixed portrait design space keeps the same arc count on wide and tall
// canvases. Each copy adds the same radius increment rather than compounding.
vec3 echoArcs(vec2 uv) {
  vec2 center=uCenter;
  if (uArc.x<0.0) {
    uv.y=1.0-uv.y;
    center.y=1.0-center.y;
  }
  center+=uArc.zy;
  float spacing=uRadius*(exp(uRingLog)-1.0);
  vec2 q=(uv-center)*vec2(.75,1.);
  vec2 shift=uRadius*uRepeat*vec2(1.,uArc.x);
  float radius=uRadius;
  float aa=.8/uSize.y;
  float layer=0.;
  for (int i=0;i<128;i++) {
    if (dot(q,q)<=(radius+aa)*(radius+aa)) break;
    q-=shift;
    radius+=spacing;
    layer+=1.;
  }
  if (layer==0.) layer=innerLayer(q,radius,shift,spacing,aa);
  float edge=length(q)-radius;
  vec3 color=arcColor(uv,layer,spacing);
  if (edge>-aa) color=mix(color,arcColor(uv,layer+1.,spacing),smoothstep(-aa,aa,edge));
  return color;
}

float noise(vec2 p) {
  vec3 p3=fract(vec3(p.xyx)*.1031+uSeed*.0137);
  p3+=dot(p3,p3.yzx+33.33);
  return fract((p3.x+p3.y)*p3.z);
}

void main() {
  vec2 uv=vec2(gl_FragCoord.x/uSize.x,1.0-gl_FragCoord.y/uSize.y);
  vec2 p=uv*uSpan;
  vec3 color;
  if (uArc.x!=0.0) {
    if (uBlur<=0.00001) {
      color=echoArcs(uv);
    } else {
      vec2 ray=p-uBlurCenter;
      ray*=uBlur/(max(length(ray),1.)*uSpan);
      color=vec3(0.);
      for (int i=0;i<64;i++) {
        if (i>=uBlurSamples) break;
        color+=echoArcs(uv-ray*((float(i)+.5)/float(uBlurSamples)));
      }
      color/=float(uBlurSamples);
    }
  } else if (uBlur<=0.00001) {
    color=echoOriginal(p);
  } else {
    float scale=exp(uRingLog);
    float aa=.8/min(uSize.x,uSize.y);
    vec2 shift=uRadius*uRepeat;
    float nesting=scale-1.0;
    // Steep custom gradients and near-tangent circles retain exact geometry.
    bool cacheEnabled=uPaletteSize>0.0 && uGradientCurve>=.5 && uGradientRadius>=.25 && scale>1.0 && dot(uRepeat,uRepeat)<nesting*nesting*.99999;
    EchoCircle circle;
    circle.layer=0;
    circle.radius=uRadius;
    circle.previousRadius=uRadius;
    int rotationLayer=-1;
    vec2 rotation=vec2(1.0,0.0);
    // Share circle/rotation work along each radial ray in the color pass.
    color=vec3(0.0);
    vec2 ray=p-uBlurCenter;
    // Bound the blur footprint so distant echoes retain the same definition.
    // The unnormalized inner ray keeps the softness center continuous.
    ray/=max(length(ray),1.0);
    for (int i=0;i<64;i++) {
      if (i>=uBlurSamples) break;
      float samplePosition=(float(i)+.5)/float(uBlurSamples);
      color+=echoCoherent(p-ray*uBlur*samplePosition,scale,shift,aa,cacheEnabled,circle,rotationLayer,rotation);
    }
    color/=float(uBlurSamples);
  }
  if (uGrain>0.0) {
    float fleck=noise(floor(uv*uSize/uGrainSize))-.5;
    color+=fleck*uGrain;
  }
  outColor=vec4(clamp(color,0.0,1.0),1.0);
}`;
