# Radial Echo

A procedural radial gradient with expanding echoes, five colors, radial softness, and fixed grain. The animation is generated in the browser; it needs no video, image, or additional runtime package.

## Installation

```sh
npx shadcn@latest add https://reactdrops.dev/r/radial-echo.json
```

```tsx
import { RadialEcho } from './components/radial-echo';

<RadialEcho />
<RadialEcho compositionPreset="upperArcs" colorPreset="prism" />
<RadialEcho compositionPreset="lowerArcs" colorPreset="tidal" />
<RadialEcho motionPreset="sweep" />
<RadialEcho compositionPreset="upperFan" motionPreset="default" />
<RadialEcho colorPreset="aurora" />
<RadialEcho colorPreset="ember" compositionPreset="mirror" />
<RadialEcho speed={0.08} grain={0.04} />
<RadialEcho>
  <main style={{ padding: 48 }}><h1>Your foreground content</h1></main>
</RadialEcho>
```

## Composition and colors

**Stripe width (%)** is the first slider below the presets. Increasing it makes the bands wider. The control converts a percentage to `ringScale` using `1 + width / 100`. Original starts at 10% and both fans start at 20%.

`radius` sets the base circle radius relative to the shorter side. `zoom` scales the entire composition, while `ringScale` sets the size ratio between echoes and `ringRotation` rotates consecutive echoes in degrees. `repeatX` and `repeatY` shift the center of each repeated circle relative to its starting radius. `centerX` and `centerY` move the base center in normalized container coordinates.

`gradientX` and `gradientY` offset the color center relative to the circle radius; `gradientRadius` controls its spread. `gradientCurve` changes how quickly the colors spread outward; 1 gives a linear radial ramp. The **Colors** panel numbers the palette from **Color 1** to **Color 5**, corresponding to `darkColor`, `blueColor`, `pinkColor`, `redColor`, and `wineColor` in order. Each color can be any hue. Color 1 starts and ends the gradient. Under **Advanced**, `blueStop`, `pinkStop`, `redStop`, and `wineStop` set the positions of Colors 2 through 5 in order between 0 and 1. `colorBalance` shifts the overall distribution.

In the catalog, **Composition** groups the two preset selectors with ring size, rotation, radial softness, and grain. **Advanced** at the end of the panel holds the ring and gradient coordinates, gradient spread and falloff, color balance, and color positions. Switching compositions keeps all five colors, including manual edits. You can combine any palette with any layout.

Click or drag a point to set both coordinates together. **Softness center** is in **Composition**. **Echo center**, **Repeat shift**, and **Gradient center** are in **Advanced**. The outline in the two center controls marks the frame, so you can also position a center outside it. Arrow keys move the point in small steps. Hold Shift for larger steps. Each reset arrow restores that point for the selected composition. The generated code includes both coordinates.

`colorPreset` selects `sorbet`, `prism`, `tidal`, `guava`, `neon`, `ember`, `cobalt`, `aurora`, `sunset`, `lagoon`, `amethyst`, `solar`, `rose`, `glacier`, or `graphite`. It changes only the five colors. `compositionPreset` selects `original`, `upperArcs`, `lowerArcs`, `mirror`, `upperFan`, or `lowerFan`. Explicit props override the presets. `preset` remains a legacy palette alias.

`mirror`, `upperFan` and `lowerFan` run at the speed of `original` (0.035 cycles per second). `mirror` reflects the starting layout horizontally. `upperFan` opens from the upper left. `lowerFan` mirrors it from the lower right with the same stripe width throughout the loop.

`upperArcs` and `lowerArcs` place the center above or below the frame. Their bands and gradient ease together from 92% to 108% of the average speed and back. Each loop takes about 10.67 seconds at 0.09375 cycles per second. Set `motionSmoothness={1}` for constant speed. Leaving the arc and fan presets in the catalog restores the previous motion settings and blur.

The `prism` palette runs from blue through mint to lime and `sorbet` from purple through coral to apricot. The `tidal` palette pairs blue with turquoise and `guava` pairs pink with apricot.

`sorbet` is the default color preset. `aurora` combines mint and violet. The default composition is `original`. The `neon` color preset uses the blue, pink, and red palette. `ember` mixes warm orange and burgundy, `cobalt` explores blues, and `sunset` pairs peach with coral. `lagoon` uses teal and ocean blue, `amethyst` uses lilac and purple, `solar` uses amber and gold, `rose` uses soft pink, `glacier` uses icy blue, and `graphite` uses neutral grays. Every color theme shares the same default configuration and can be combined with any composition.

`blur` softens the radial detail; `blurCenterX` and `blurCenterY` place its origin in normalized container coordinates. The blur distance is capped relative to the shorter side so distant echoes keep their definition, including in wide containers. `grain` controls texture strength, `grainSize` controls its size, and `seed` makes the texture repeatable.

The rings continue inward from the base circle at the first ring’s spacing, so the pattern fills the frame even when the base circle enters the view.

The default echoes use `ringScale={1.1}`, `ringRotation={3}`, and `centerY={0.1}` with `colorBalance={0.6}` for more closely spaced, consistent strips. Radial softness defaults to `blur={0.04}` centered at `(0.5, 0.45)`.

## Motion and layout

Choose **Default** or **Sweep** under **Motion preset** for any composition. `motionPreset="default"` keeps the individual gradients moving independently. `motionPreset="sweep"` brings the gradients closer together once per cycle. Each disc reaches the passing color at a slightly different time so the bands remain distinct. Mirror, Upper fan and Lower fan start with Sweep. The other compositions start with Default. The selector remembers the choice for each layout while the page is open. Changing motion preserves speed, colors and playback position.

`phase` selects the starting position in the motion cycle from 0 to 1. `colorPhase` shifts the palette independently. `flow` controls how much the geometry moves; zero holds the geometry still. With smooth motion, the palette advances at constant speed independently of that deformation.

`motionSmoothness` blends between keyed cadence frames (0) and a constant palette clock with gentle harmonic deformation (1, the default). The smooth path maintains visible movement of the arcs and constant palette speed, avoiding discrete step pauses, with matching position and all derivatives at the cycle boundary. `speed` sets cycles per second; a negative value reverses motion, and zero holds it. `paused` holds the current frame. The ref exposes `reset()`, `seek(seconds)`, `pause()`, and `play()`.

`RadialEcho` fills its parent’s width and height, with square corners by default. Give the parent a defined height, such as `style={{ height: '100svh' }}` for a full-screen background. `className`, `style`, and `children` customize the container and foreground. The gradient is decorative unless it has an `aria-label`.

## Performance

`maxFps` accepts 1–120 and defaults to 120, following the display refresh rate. Changing the catalog preset preserves your chosen frame rate. Defaults use `resolutionScale={0.8}`, `maxDpr={1.5}`, a 1,080,000 pixel budget per frame, and 25 blur samples. `resolutionScale` changes the rendering resolution, `maxDpr` caps pixel density, and `maxPixels` caps the total rendering area. `blurSamples` balances radial softness quality against work per pixel. Lower resolution and frame rate reduce the work per second; the CSS display size stays the same.

The renderer caches the RGB palette in one 4096×1 `RGBA16F` lookup texture, limited by the device's maximum texture size. At full size, its reusable half-float CPU buffer and GPU texture each occupy 32 KiB: 64 KiB total for this cache. It rebuilds and uploads the lookup only when resolved colors, palette stops, or `colorBalance` change, and after context restoration. Animation, resizing, clock controls, and `gradientCurve` edits reuse it. The gradient ramp is always calculated analytically with `pow(d, gradientCurve)` to preserve the original gradient response and avoid velocity changes caused by half-float quantization.

During radial blur, nested circles share the containing-circle lookup and rotation sine/cosine across samples along each ray. Circle coordinates are calculated directly from the copy index. The original coordinate path handles copy indices of 16 or higher, the singular gradient core (`d < 0.001`), `gradientCurve < 0.5`, `gradientRadius < 0.25`, and non-nested or nearly tangent circles. The original 128-copy limit and edge coverage formula, `smoothstep(-aa, aa, radius - distanceToCenter)` with `aa = 0.8 / min(renderWidth, renderHeight)`, are retained. Concentrated palettes use analytic color calculations. These optimizations preserve the animation clock, 120 fps cap, rendering resolution, and number of blur samples.

The component honors reduced motion, pauses outside the viewport and when the document is hidden, releases its rendering resources on unmount, and has a static fallback when WebGL is unavailable. The registry distributes the React wrapper, renderer, shader, and CSS as four local files. The catalog route is `/components/background/radial-echo`.
