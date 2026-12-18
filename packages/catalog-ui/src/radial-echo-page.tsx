import { useRef, useState } from 'react';
import {
  RadialEcho,
  radialEchoDefaults,
  radialEchoArcDefaults,
  isRadialEchoArcPreset,
  radialEchoColorPresets,
  radialEchoCompositionPresets,
  radialEchoMotionFor,
  type RadialEchoMotionPreset,
  type RadialEchoHandle,
  type RadialEchoTuning,
} from '@reactdrops/components/radial-echo';
import { radialEcho } from '@reactdrops/catalog-data/catalog';
import { radialEchoSourceFiles } from '@reactdrops/catalog-data/sources/radial-echo';
import {
  ComponentDetailLayout,
  type ComponentPackageManager,
  type ComponentSourceFile,
} from './component-detail-layout';
import { ControlField } from './controls-panel';
import { NumberControl, SelectControl, SwitchControl } from './customizer-controls';
import { RadialEchoPoint } from './radial-echo-point';
import { ColorControl } from './color-control';
import './catalog.css';
import './radial-echo-page.css';

type Values = RadialEchoTuning;
type NumericKey = {
  [K in keyof Values]: Values[K] extends number ? K : never;
}[keyof Values];
const defaults: Values = { ...radialEchoDefaults };

type Composition = keyof typeof radialEchoCompositionPresets;

function example(
  values = defaults,
  layout: Composition = 'original',
  motion = radialEchoMotionFor(layout),
) {
  return `import { RadialEcho } from './components/radial-echo';\n\nexport function Example() {\n  return (\n    <RadialEcho\n${layout !== 'original' ? `      compositionPreset="${layout}"\n` : ''}      motionPreset="${motion}"\n${Object.entries(
    values,
  )
    .map(([name, value]) => `      ${name}={${JSON.stringify(value)}}`)
    .join('\n')}\n    />\n  );\n}`;
}

export function radialEchoMeta() {
  return [
    { title: 'Radial Echo — ReactDrops' },
    { name: 'description', content: radialEcho.description },
  ];
}

export default function RadialEchoPage() {
  const ref = useRef<RadialEchoHandle>(null);
  const [values, setValues] = useState<Values>(defaults);
  const set = <K extends keyof Values>(key: K, value: Values[K]) =>
    setValues((old) => ({ ...old, [key]: value }));
  const [layout, setLayout] = useState<Composition>('original');
  const arc = isRadialEchoArcPreset(layout) ? layout : undefined;
  const previous = useRef<Values>(defaults);
  const [motionByLayout, setMotionByLayout] = useState<
    Partial<Record<Composition, RadialEchoMotionPreset>>
  >({});
  const motion = motionByLayout[layout] ?? radialEchoMotionFor(layout);
  const usage = example(values, layout, motion);
  function selectComposition(value: string) {
    const next = value as Composition;
    const composition = radialEchoCompositionPresets[next];
    setLayout(next);
    if (isRadialEchoArcPreset(value)) {
      if (!arc) previous.current = values;
      setValues({ ...values, ...composition, ...radialEchoArcDefaults[value] });
    } else {
      // Restore only the settings borrowed by the arc and fan compositions.
      const restored = arc
        ? Object.fromEntries(
            Object.keys(radialEchoArcDefaults[arc]).map((key) => [
              key,
              previous.current[key as keyof Values],
            ]),
          )
        : {};
      setValues({ ...values, ...composition, ...restored });
    }
  }
  const selectedPreset = (presets: Record<string, Partial<Values>>) =>
    Object.entries(presets).find(([, settings]) =>
      Object.entries(settings).every(([key, value]) => values[key as keyof Values] === value),
    )?.[0] ?? 'custom';
  const presetControl = (
    label: string,
    description: string,
    presets: Record<string, Partial<Values>>,
    onSelect?: (value: string) => void,
  ) => (
    <ControlField label={label} description={description}>
      <SelectControl
        label={label}
        value={selectedPreset(presets)}
        options={[
          ...Object.keys(presets).map((value) => ({
            value,
            label:
              value[0].toUpperCase() +
              value.slice(1).replace(/[A-Z]/g, (letter) => ' ' + letter.toLowerCase()),
          })),
          { value: 'custom', label: 'Custom' },
        ]}
        onChange={(value) => {
          if (value !== 'custom' && presets[value]) {
            if (onSelect) return onSelect(value);
            setValues((old) => ({ ...old, ...presets[value] }));
          }
        }}
      />
    </ControlField>
  );
  const commands = Object.fromEntries(
    Object.entries({ npm: 'npx', pnpm: 'pnpm dlx', yarn: 'yarn dlx', bun: 'bunx --bun' }).map(
      ([manager, runner]) => [
        manager,
        `${runner} shadcn@latest add https://reactdrops.dev/r/radial-echo.json`,
      ],
    ),
  ) as Record<ComponentPackageManager, string>;
  const prompt = (code: string) =>
    `Install the existing ReactDrops component "Radial Echo" (ID: "radial-echo") with:\n\n${commands.npm}\n\nUse the installed files as the source of truth. Preserve the expanding radial echoes, five-color gradient, radial softness, stable grain, responsive sizing, reduced-motion support, visibility pausing, and static fallback. Integrate the downloaded component with this configuration:\n\n${code}`;
  const files: ComponentSourceFile[] = [
    { id: 'usage', label: 'usage', code: usage, language: 'typescript' },
    ...radialEchoSourceFiles.map((file) => ({
      id: file.name,
      label: file.name,
      code: file.content,
      language: file.name.endsWith('.css') ? ('css' as const) : ('typescript' as const),
    })),
  ];
  const stopLimits: Partial<Record<NumericKey, [number, number]>> = {
    blueStop: [0.005, Math.min(0.98, values.pinkStop - 0.005)],
    pinkStop: [values.blueStop + 0.005, Math.min(0.985, values.redStop - 0.005)],
    redStop: [values.pinkStop + 0.005, Math.min(0.99, values.wineStop - 0.005)],
    wineStop: [values.redStop + 0.005, 0.995],
  };
  const point = (
    name: 'center' | 'repeat' | 'gradient' | 'blurCenter',
    label: string,
    help: string,
  ) => {
    const x = `${name}X` as const;
    const y = `${name}Y` as const;
    const initial = { ...defaults, ...radialEchoCompositionPresets[layout] };
    return (
      <RadialEchoPoint
        label={label}
        description={help}
        axes={[
          radialEcho.controls.find((c) => c.name === x)!,
          radialEcho.controls.find((c) => c.name === y)!,
        ]}
        value={[values[x], values[y]]}
        initial={[initial[x], initial[y]]}
        precision={name === 'repeat' ? 3 : name === 'gradient' ? 1 : 2}
        onChange={([left, top]) => setValues((old) => ({ ...old, [x]: left, [y]: top }))}
      />
    );
  };
  const numbers = (names: NumericKey[]) =>
    names.map((name) => {
      const control = radialEcho.controls.find((item) => item.name === name)!;
      const limits = stopLimits[name];
      // The renderer stores stripe width as a scale ratio (20% = 1.2).
      const width = name === 'ringScale';
      const percent = (scale: number) => Number(((scale - 1) * 100).toFixed(6));
      return (
        <ControlField
          key={name}
          className="is-number"
          label={control.label}
          description={control.description ?? ''}
        >
          <NumberControl
            label={control.label}
            value={width ? percent(values[name]) : values[name]}
            min={width ? 1 : (limits?.[0] ?? control.min)}
            max={width ? 100 : (limits?.[1] ?? control.max)}
            step={
              width
                ? 1
                : (arc === 'upperArcs' || arc === 'lowerArcs') && name === 'speed'
                  ? 0.00025
                  : control.step
            }
            normalizeValue={
              name === 'blurSamples'
                ? Math.round
                : name === 'phase' || name === 'colorPhase'
                  ? (value) => ((value % 1) + 1) % 1
                  : undefined
            }
            onChange={(value) => set(name, width ? (100 + value) / 100 : value)}
          />
        </ControlField>
      );
    });

  return (
    <ComponentDetailLayout
      componentName="Radial Echo"
      componentSlug="radial-echo"
      description={radialEcho.description}
      installCommands={commands}
      prompt={prompt(usage)}
      defaultPrompt={prompt(example())}
      sourceFiles={files}
      onReplay={() => ref.current?.reset()}
      preview={
        <div className="radial-echo-demo component-background-preview">
          <RadialEcho
            ref={ref}
            compositionPreset={layout}
            motionPreset={motion}
            {...values}
            aria-label="Expanding radial gradient"
          />
        </div>
      }
      previewActions={
        <button
          type="button"
          className="component-replay-button"
          aria-pressed={values.paused}
          onClick={() => set('paused', !values.paused)}
        >
          {values.paused ? 'Play' : 'Pause'}
        </button>
      }
      controls={
        <>
          <fieldset className="reveal-control-group">
            <legend className="reveal-group-heading">
              <h3>Composition</h3>
            </legend>
            <div className="reveal-fields">
              <div className="radial-echo-presets">
                {presetControl(
                  'Composition preset',
                  'Change the ring layout while keeping your colors. Adjust the animation under Motion.',
                  radialEchoCompositionPresets,
                  selectComposition,
                )}
                {presetControl(
                  'Color preset',
                  'Choose only the five colors. Your composition and animation stay the same.',
                  radialEchoColorPresets,
                )}
              </div>
              {numbers([
                'ringScale',
                'zoom',
                'radius',
                'ringRotation',
                'blur',
                'grain',
                'grainSize',
                'seed',
              ])}
              {point(
                'blurCenter',
                'Softness center',
                'Drag the point to move the origin of radial softness. The outline marks the visible area.',
              )}
            </div>
          </fieldset>
          <fieldset className="reveal-control-group">
            <legend className="reveal-group-heading">
              <h3>Colors</h3>
            </legend>
            <div className="reveal-fields">
              {(['darkColor', 'blueColor', 'pinkColor', 'redColor', 'wineColor'] as const).map(
                (name) => {
                  const control = radialEcho.controls.find((item) => item.name === name)!;
                  return (
                    <ControlField
                      key={name}
                      className="is-color"
                      label={control.label}
                      description={control.description ?? ''}
                    >
                      <ColorControl
                        label={control.label}
                        value={values[name]}
                        onChange={(value) => set(name, value)}
                      />
                    </ControlField>
                  );
                },
              )}
            </div>
          </fieldset>
          <fieldset className="reveal-control-group">
            <legend className="reveal-group-heading">
              <h3>Motion</h3>
            </legend>
            <div className="reveal-fields">
              <ControlField
                label="Motion preset"
                description="Default keeps the bands moving independently. Sweep brings their colors closer together and apart without merging the rings."
              >
                <SelectControl
                  label="Motion preset"
                  value={motion}
                  options={[
                    { value: 'default', label: 'Default' },
                    { value: 'sweep', label: 'Sweep' },
                  ]}
                  onChange={(value) => {
                    if (value === 'default' || value === 'sweep') {
                      setMotionByLayout((old) => ({ ...old, [layout]: value }));
                    }
                  }}
                />
              </ControlField>
              {numbers(['speed', 'phase', 'colorPhase', 'flow', 'motionSmoothness'])}
              <ControlField
                className="is-boolean"
                label="Paused"
                description="Hold the current frame. Turn off to continue from the same position."
              >
                <SwitchControl
                  label="Paused"
                  checked={values.paused}
                  onChange={(value) => set('paused', value)}
                />
              </ControlField>
            </div>
          </fieldset>
          <fieldset className="reveal-control-group">
            <legend className="reveal-group-heading">
              <h3>Performance</h3>
            </legend>
            <div className="reveal-fields">
              {numbers(['maxFps', 'resolutionScale', 'maxDpr', 'maxPixels', 'blurSamples'])}
            </div>
          </fieldset>
          <fieldset className="reveal-control-group">
            <legend className="reveal-group-heading">
              <h3>Advanced</h3>
            </legend>
            <div className="reveal-fields">
              <div className="echo-points">
                {point(
                  'center',
                  'Echo center',
                  'Drag to position the rings. Move outside the outline to place their center beyond the frame.',
                )}
                {point(
                  'repeat',
                  'Repeat shift',
                  'Drag to shift each ring relative to the previous one. The middle keeps the rings concentric.',
                )}
                {point(
                  'gradient',
                  'Gradient center',
                  'Drag to move the center of the gradient inside each ring.',
                )}
              </div>
              {numbers([
                'gradientRadius',
                'gradientCurve',
                'colorBalance',
                'blueStop',
                'pinkStop',
                'redStop',
                'wineStop',
              ])}
            </div>
          </fieldset>
        </>
      }
      properties={[
        {
          name: 'colorPreset',
          type: Object.keys(radialEchoColorPresets).join(' | '),
          defaultValue: 'sorbet',
          description: 'Choose the five colors. Explicit color props override the palette.',
        },
        {
          name: 'compositionPreset',
          type: Object.keys(radialEchoCompositionPresets).join(' | '),
          defaultValue: 'original',
          description:
            'Choose the ring layout and its initial motion while keeping the current palette.',
        },
        {
          name: 'motionPreset',
          type: 'default | sweep',
          defaultValue: 'default',
          description:
            'Mirror and both fans start with Sweep. Override the motion without changing the speed or colors.',
        },
        {
          name: 'preset',
          type: Object.keys(radialEchoColorPresets).join(' | '),
          defaultValue: 'sorbet',
          description: 'Legacy alias for colorPreset.',
        },
        ...radialEcho.controls.map((control) => ({
          name: control.name,
          type: control.type === 'color' ? 'string' : control.type,
          defaultValue: String(defaults[control.name as keyof Values] ?? control.defaultValue),
          description: control.description ?? '',
        })),
        {
          name: 'ref',
          type: 'RadialEchoHandle',
          defaultValue: '—',
          description:
            'reset() returns to phase. seek(seconds) chooses a playback time; pause() and play() control motion.',
        },
        {
          name: 'children',
          type: 'ReactNode',
          defaultValue: '—',
          description: 'Content layered above the gradient.',
        },
        {
          name: 'className / style',
          type: 'string / CSSProperties',
          defaultValue: '—',
          description: 'Customize the outer container and its responsive size.',
        },
        {
          name: 'aria-label',
          type: 'string',
          defaultValue: '—',
          description: 'Optional image description. Omit for a decorative background.',
        },
      ]}
    />
  );
}
