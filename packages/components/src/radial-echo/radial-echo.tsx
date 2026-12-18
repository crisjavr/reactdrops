'use client';

import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  type CSSProperties,
  type ReactNode,
} from 'react';
import {
  createRadialEchoRenderer,
  normalizeRadialEcho,
  radialEchoDefaults,
  radialEchoArcDefaults,
  isRadialEchoArcPreset,
  radialEchoColorPresets,
  radialEchoCompositionPresets,
  radialEchoMotionFor,
  type RadialEchoMotionPreset,
  type RadialEchoTuning,
} from './radial-echo-renderer';
import './radial-echo.css';

// Accept older prop values without listing them in the color picker.
const compatibleColorPresets = {
  ...radialEchoColorPresets,
  original: radialEchoColorPresets.neon,
  upperArcs: radialEchoColorPresets.prism,
  lowerArcs: radialEchoColorPresets.sorbet,
  upperFan: radialEchoColorPresets.tidal,
  lowerFan: radialEchoColorPresets.guava,
};

export type RadialEchoHandle = {
  reset: () => void;
  seek: (seconds: number) => void;
  pause: () => void;
  play: () => void;
};
export type RadialEchoProps = Partial<RadialEchoTuning> & {
  /** Legacy palette alias; use colorPreset for new code. */
  preset?: keyof typeof compatibleColorPresets;
  colorPreset?: keyof typeof compatibleColorPresets;
  compositionPreset?: keyof typeof radialEchoCompositionPresets;
  motionPreset?: RadialEchoMotionPreset;
  height?: number | string;
  borderRadius?: number;
  children?: ReactNode;
  className?: string;
  style?: CSSProperties;
  'aria-label'?: string;
};

export const RadialEcho = forwardRef<RadialEchoHandle, RadialEchoProps>(function RadialEcho(
  {
    preset,
    colorPreset = preset,
    compositionPreset = 'original',
    motionPreset = radialEchoMotionFor(compositionPreset),
    height,
    borderRadius,
    children,
    className = '',
    style,
    'aria-label': label,
    ...overrides
  },
  ref,
) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const engine = useRef<ReturnType<typeof createRadialEchoRenderer>>(null);
  const arcPreset = isRadialEchoArcPreset(compositionPreset) ? compositionPreset : undefined;
  const tuning = normalizeRadialEcho({
    ...radialEchoDefaults,
    ...radialEchoCompositionPresets[compositionPreset],
    compositionPreset,
    motionPreset,
    ...(arcPreset && radialEchoArcDefaults[arcPreset]),
    ...(colorPreset && compatibleColorPresets[colorPreset]),
    ...overrides,
  });
  const key = JSON.stringify(tuning);
  const latest = useRef(tuning);
  latest.current = tuning;
  useImperativeHandle(
    ref,
    () => ({
      reset: () => engine.current?.reset(),
      seek: (seconds) => engine.current?.seek(seconds),
      pause: () => engine.current?.pause(),
      play: () => engine.current?.play(),
    }),
    [],
  );
  useEffect(() => {
    if (!canvas.current) return;
    const renderer = createRadialEchoRenderer(canvas.current, latest.current);
    engine.current = renderer;
    return () => {
      renderer?.dispose();
      engine.current = null;
    };
  }, []);
  useEffect(() => engine.current?.update(latest.current), [key]);
  const containerStyle = {
    height,
    borderRadius:
      borderRadius === undefined
        ? undefined
        : Number.isFinite(borderRadius)
          ? Math.max(0, borderRadius)
          : 0,
    '--echo-dark': tuning.darkColor,
    '--echo-blue': tuning.blueColor,
    '--echo-pink': tuning.pinkColor,
    '--echo-red': tuning.redColor,
    '--echo-wine': tuning.wineColor,
    ...style,
  } as CSSProperties;
  return (
    <div
      className={`radial-echo ${className}`.trim()}
      style={containerStyle}
      role={label && children === undefined ? 'img' : undefined}
      aria-label={label}
    >
      <canvas ref={canvas} aria-hidden="true" />
      {children !== undefined && <div className="radial-echo-content">{children}</div>}
    </div>
  );
});
