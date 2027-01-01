import { useEffect, useState } from 'react';
import { ballChainBadge } from '@reactdrops/catalog-data/catalog';
import {
  ballChainBadgeSourceFiles,
  ballChainBadgeUsage,
} from '@reactdrops/catalog-data/sources/ball-chain-badge';
import { ComponentDetailLayout, type ComponentPackageManager } from './component-detail-layout';
import { ControlField } from './controls-panel';
import { ExportButton, NumberControl, SelectControl, SwitchControl } from './customizer-controls';
import { ColorControl } from './color-control';
import { ImageUploadControl } from './image-upload-control';
// Keep the badge after the page layout. Bubble UI only type-checks when
// HTMLCanvasElement is known before OffscreenCanvas, which the badge brings in.
import {
  BallChainBadge,
  ballChainBadgeDefaults as defaults,
  type BallChainBadgeHandle,
  type BallChainBadgeSettings,
} from '../../components/src/ball-chain-badge';
import { badgeExamples } from './enamel-badge-examples';
// An asset import resolves on the server too; `new URL(…, import.meta.url)`
// throws in the Cloudflare Worker and would break a reload of this page.
import tuxNotice from './assets/enamel-badge/TUX-README.txt?url&no-inline';
import './catalog.css';
import './enamel-badge-page.css';
import './ball-chain-badge-page.css';

const labels = {
  rainbow: 'Rainbow Apple',
  google: 'Google',
  microsoft: 'Microsoft',
  meta: 'Meta',
  figma: 'Figma',
  spotify: 'Spotify',
  youtube: 'YouTube',
  amazon: 'Amazon',
  tux: 'Linux (Tux)',
};
type Example = keyof typeof labels;
const chainShapes = [
  { value: 'straight', label: 'Straight', spread: defaults.spread },
  { value: 'v', label: 'V', spread: 14 },
];
const examples = Object.keys(labels) as Example[];
const registryItem =
  ballChainBadge.status === 'draft'
    ? './registry/ball-chain-badge.json'
    : 'https://reactdrops.dev/r/ball-chain-badge.json';
const commands = Object.fromEntries(
  Object.entries({ npm: 'npx', pnpm: 'pnpm dlx', yarn: 'yarn dlx', bun: 'bunx --bun' }).map(
    ([manager, runner]) => [manager, `${runner} shadcn@latest add ${registryItem}`],
  ),
) as Record<ComponentPackageManager, string>;
const properties = [
  {
    name: 'logo',
    type: 'string',
    defaultValue: 'required',
    description:
      'Image URL, data URL or blob URL. Remote images require CORS permission for canvas.',
  },
  {
    name: 'alt',
    type: 'string',
    defaultValue: '""',
    description: 'Accessible name. Leave empty for a decorative badge.',
  },
  ...ballChainBadge.controls.map((c) => ({
    name: c.name,
    type: c.options?.join(' | ') ?? (c.type === 'color' ? 'string' : c.type),
    defaultValue: String(c.defaultValue),
    description: c.description ?? '',
  })),
  {
    name: 'onReady',
    type: '({ canvas, capture, drop }) => void',
    defaultValue: '—',
    description:
      'Called after the first paint. capture(2048) returns a transparent high-resolution canvas of the current pose. drop() lets go of the chain and a new one falls into place.',
  },
  {
    name: 'onViewChange',
    type: '({ yaw, tilt, rotation }) => void',
    defaultValue: '—',
    description: 'Reports the final angles in degrees after a drag that turns the view.',
  },
  {
    name: 'onLogoError',
    type: '() => void',
    defaultValue: '—',
    description:
      'Called when the image cannot be decoded or read. The original image is shown when available.',
  },
  {
    name: 'style / className',
    type: 'CSSProperties / string',
    defaultValue: '280px wide',
    description:
      'The frame is portrait (4:5). The chain comes in from its top edge, so give it room to swing.',
  },
];
export function ballChainBadgeMeta() {
  return [
    { title: 'Ball Chain Badge — ReactDrops' },
    { name: 'description', content: ballChainBadge.description },
  ];
}
function usage(settings: BallChainBadgeSettings) {
  const props = Object.entries(settings)
    .filter(([key, value]) => value !== defaults[key as keyof BallChainBadgeSettings])
    .map(([key, value]) => (typeof value === 'string' ? `${key}="${value}"` : `${key}={${value}}`));
  return props.length
    ? ballChainBadgeUsage.replace(
        'alt="Company logo" />',
        `alt="Company logo" ${props.join(' ')} />`,
      )
    : ballChainBadgeUsage;
}

export default function BallChainBadgePage() {
  const [values, setValues] = useState(defaults);
  const [theme, setTheme] = useState('auto');
  const [example, setExample] = useState<Example>('rainbow');
  const [upload, setUpload] = useState<{ name: string; src: string }>();
  const [error, setError] = useState(false);
  const [handle, setHandle] = useState<BallChainBadgeHandle>();
  const [exportError, setExportError] = useState(false);
  useEffect(
    () => () => {
      if (upload) URL.revokeObjectURL(upload.src);
    },
    [upload],
  );
  function download() {
    if (!handle?.canvas.isConnected) return;
    handle.capture().toBlob((blob) => {
      if (!blob) {
        setExportError(true);
        return;
      }
      setExportError(false);
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = 'ball-chain-badge.png';
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    });
  }
  const code = usage(values);
  const prompt = (snippet: string) =>
    `Create an enamel badge on a ball chain with ReactDrops Ball Chain Badge. Keep the logo intact, with the hole in its own metal ring above it, realistic metal beads, gravity and reduced-motion support. Use this configuration.\n\n${snippet}`;
  function set<K extends keyof BallChainBadgeSettings>(name: K, next: BallChainBadgeSettings[K]) {
    setValues((old) => ({ ...old, [name]: next }));
  }
  function controls(...keys: (keyof BallChainBadgeSettings)[]) {
    return keys.map((name) => {
      const c = ballChainBadge.controls.find((item) => item.name === name)!;
      const value = values[name];
      const update = (next: string | number | boolean) => set(name, next as never);
      return (
        <ControlField
          key={name}
          label={c.label}
          description={c.description ?? ''}
          className={`is-${c.type}`}
        >
          {typeof value === 'boolean' ? (
            <SwitchControl label={c.label} checked={value} onChange={update} />
          ) : typeof value === 'number' ? (
            <NumberControl
              label={c.label}
              min={c.min}
              max={c.max}
              step={c.step}
              value={value}
              onChange={update}
            />
          ) : c.type === 'color' ? (
            <ColorControl label={c.label} value={value} onChange={update} />
          ) : (
            <SelectControl
              label={c.label}
              value={value}
              options={c.options!.map((v) => ({
                value: v,
                label: v[0].toUpperCase() + v.slice(1),
              }))}
              onChange={update}
            />
          )}
        </ControlField>
      );
    });
  }
  const shape = chainShapes.find(({ spread }) => spread === values.spread)?.value ?? 'custom';
  function restart() {
    setError(false);
    setHandle(undefined);
  }
  return (
    <ComponentDetailLayout
      componentName={ballChainBadge.name}
      componentSlug={ballChainBadge.slug}
      description={ballChainBadge.description}
      installCommands={commands}
      properties={properties}
      usage={
        <p className="enamel-credits">
          Demo artwork · <a href="https://commons.wikimedia.org/wiki/File:Tux.svg">Tux</a> by Larry
          Ewing with The GIMP, vectorized by Simon Budig and Garrett LeSage.{' '}
          <a href={tuxNotice}>Copyright notice</a>
        </p>
      }
      prompt={prompt(code)}
      defaultPrompt={prompt(ballChainBadgeUsage)}
      sourceFiles={[
        { id: 'usage', label: 'usage', code, language: 'typescript' },
        ...ballChainBadgeSourceFiles.map((file) => ({
          id: file.name,
          label: file.name,
          code: file.content,
          language: 'typescript' as const,
        })),
      ]}
      previewActions={
        <span className="ball-chain-actions">
          {values.hold === 'badge' && values.interactive && (
            <span className="enamel-actions" role="group" aria-label="Drag action">
              {(
                [
                  ['orbit', '3D', 'Drag to turn and tilt'],
                  ['spin', 'Spin', 'Drag around the center to spin (Shift + drag)'],
                ] as const
              ).map(([dragMode, label, title]) => (
                <button
                  key={dragMode}
                  type="button"
                  title={title}
                  aria-pressed={values.dragMode === dragMode}
                  onClick={() => set('dragMode', dragMode)}
                >
                  {label}
                </button>
              ))}
            </span>
          )}
          <span className="enamel-actions" role="group" aria-label="Held by">
            {(
              [
                ['chain', 'Hang', 'The badge hangs from the chain. Pull it and let go'],
                ['badge', 'Hold', 'The badge stays in place and the loose chain falls'],
              ] as const
            ).map(([hold, label, title]) => (
              <button
                key={hold}
                type="button"
                title={title}
                aria-pressed={values.hold === hold}
                onClick={() => set('hold', hold)}
              >
                {label}
              </button>
            ))}
          </span>
          <span className="enamel-actions">
            <button type="button" title="Let the chain fall again" onClick={() => handle?.drop()}>
              Drop
            </button>
          </span>
        </span>
      }
      preview={
        <div className="component-background-preview">
          <div className="enamel-board" data-mode="3d" data-appearance={theme}>
            <BallChainBadge
              {...values}
              logo={upload?.src ?? badgeExamples[example]}
              alt={upload?.name ?? labels[example]}
              onReady={setHandle}
              onViewChange={({ yaw, tilt, rotation }) =>
                setValues((old) => ({
                  ...old,
                  yaw: +yaw.toFixed(2),
                  tilt: +tilt.toFixed(2),
                  rotation: +rotation.toFixed(2),
                }))
              }
              onLogoError={() => setError(true)}
              style={{ position: 'absolute', inset: 0, width: '100%', aspectRatio: 'auto' }}
            />
            {!upload && (
              <div className="enamel-picker" role="group" aria-label="Choose a logo">
                {examples.map((mark) => (
                  <button
                    type="button"
                    key={mark}
                    aria-pressed={example === mark}
                    title={labels[mark]}
                    aria-label={labels[mark]}
                    onClick={() => {
                      if (mark === example) return;
                      restart();
                      setExample(mark);
                    }}
                  >
                    <img src={badgeExamples[mark]} alt="" />
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      }
      controls={
        <>
          <fieldset className="reveal-control-group">
            <legend className="reveal-group-heading">
              <h3>Artwork</h3>
            </legend>
            <div className="reveal-fields">
              <ControlField label="Example" description="Choose a logo to hang from the chain.">
                <SelectControl
                  label="Example"
                  value={upload ? 'custom' : example}
                  options={[
                    ...Object.entries(labels).map(([value, label]) => ({ value, label })),
                    ...(upload ? [{ value: 'custom', label: upload.name }] : []),
                  ]}
                  onChange={(value) => {
                    if (value === 'custom') return;
                    restart();
                    setUpload(undefined);
                    setExample(value as Example);
                  }}
                />
              </ControlField>
              <ImageUploadControl
                label="Logo"
                description="Drop an SVG, PNG, WebP or JPEG. Transparent artwork works best."
                accept="image/svg+xml,image/png,image/webp,image/jpeg"
                preview={upload?.src}
                fileName={upload?.name}
                fit="contain"
                surface="#888"
                onClear={() => {
                  restart();
                  setUpload(undefined);
                }}
                onFile={(file) => {
                  restart();
                  setUpload({ name: file.name, src: URL.createObjectURL(file) });
                }}
              />
              {error && (
                <span role="alert">Could not read this logo. Try a transparent PNG or SVG.</span>
              )}
              <ControlField
                label="Theme"
                description="Follow the site theme or choose a preview background. Black is solid with no gradient. PNG exports stay transparent."
              >
                <SelectControl
                  label="Theme"
                  value={theme}
                  options={[
                    { value: 'auto', label: 'Auto' },
                    { value: 'light', label: 'Light' },
                    { value: 'dark', label: 'Dark' },
                    { value: 'black', label: 'Black' },
                  ]}
                  onChange={setTheme}
                />
              </ControlField>
              {controls('variant', 'background')}
              <div className="reveal-export-action">
                <ExportButton
                  aria-label="Download PNG"
                  disabled={!handle || error}
                  onClick={download}
                  title="Save a transparent PNG at 2048 px without the wall shadow"
                >
                  Download PNG
                </ExportButton>
                {exportError && <span role="alert">Unable to create a PNG.</span>}
              </div>
            </div>
          </fieldset>
          <fieldset className="reveal-control-group">
            <legend className="reveal-group-heading">
              <h3>Chain</h3>
            </legend>
            <div className="reveal-fields">
              {controls('hold')}
              {values.hold === 'chain' && (
                <>
                  <ControlField
                    label="Chain shape"
                    description="Straight hangs the two strands side by side. V opens them above the badge."
                  >
                    <SelectControl
                      label="Chain shape"
                      value={shape}
                      options={[
                        ...chainShapes.map(({ value, label }) => ({ value, label })),
                        ...(shape === 'custom' ? [{ value: 'custom', label: 'Custom' }] : []),
                      ]}
                      onChange={(value) => {
                        const next = chainShapes.find((item) => item.value === value);
                        if (next) set('spread', next.spread);
                      }}
                    />
                  </ControlField>
                  {controls('spread')}
                </>
              )}
              {controls('chain', 'beadSize', 'holeOffset', 'gravity')}
            </div>
          </fieldset>
          <fieldset className="reveal-control-group">
            <legend className="reveal-group-heading">
              <h3>Material</h3>
            </legend>
            <div className="reveal-fields">
              {controls('finish', 'rim', 'depth', 'padding', 'backing')}
              {values.variant === 'enamel' && controls('seams', 'gloss')}
            </div>
          </fieldset>
          <fieldset className="reveal-control-group">
            <legend className="reveal-group-heading">
              <h3>View</h3>
            </legend>
            <div className="reveal-fields">
              {controls('yaw', 'tilt')}
              {values.hold === 'badge' && controls('rotation')}
              {controls('size', 'shadow', 'interactive')}
            </div>
          </fieldset>
        </>
      }
    />
  );
}
