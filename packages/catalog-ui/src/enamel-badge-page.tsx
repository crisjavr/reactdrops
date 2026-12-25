import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  EnamelBadge,
  useEnamelBadgeCache,
  enamelBadgeDefaults as defaults,
  type EnamelBadgeSettings,
} from '../../components/src/enamel-badge';
import { enamelBadge } from '@reactdrops/catalog-data/catalog';
import {
  enamelBadgeSourceFiles,
  enamelBadgeUsage,
} from '@reactdrops/catalog-data/sources/enamel-badge';
import { ComponentDetailLayout, type ComponentPackageManager } from './component-detail-layout';
import { ControlField } from './controls-panel';
import { ExportButton, NumberControl, SelectControl, SwitchControl } from './customizer-controls';
import { ColorControl } from './color-control';
import { ImageUploadControl } from './image-upload-control';
import {
  animatePinBurst,
  type PinTurn,
  arrangePins,
  collageView,
  initialCollage,
  scatterPins,
} from './enamel-badge-collage';
import { badgeExamples } from './enamel-badge-examples';
// An asset import resolves on the server too; `new URL(…, import.meta.url)`
// throws in the Cloudflare Worker and broke a reload of this page.
import tuxNotice from './assets/enamel-badge/TUX-README.txt?url&no-inline';
import './catalog.css';
import './enamel-badge-page.css';

type Example = keyof typeof badgeExamples | 'collection';
const icons = [
  'rainbow',
  'google',
  'microsoft',
  'meta',
  'figma',
  'spotify',
  'youtube',
  'amazon',
  'tux',
] as const;
const defaultPins = icons.map((mark) => initialCollage[mark]);
const labels = {
  collection: 'All pins',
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
const registryItem =
  enamelBadge.status === 'draft'
    ? './registry/enamel-badge.json'
    : 'https://reactdrops.dev/r/enamel-badge.json';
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
  ...enamelBadge.controls.map((c) => ({
    name: c.name,
    type: c.options?.join(' | ') ?? (c.type === 'color' ? 'string' : c.type),
    defaultValue: String(c.defaultValue),
    description: c.description ?? '',
  })),
  {
    name: 'cache',
    type: 'ReturnType<typeof useEnamelBadgeCache>',
    defaultValue: '—',
    description:
      'Reuse GPU textures for stable logo URLs across visits. Create once in a parent with useEnamelBadgeCache(maxBytes).',
  },
  {
    name: 'onReady',
    type: '(canvas, capture, setYawOffset) => void',
    defaultValue: '—',
    description:
      'The forwarded ref points to the visible canvas. Call capture(2048) for a transparent high-resolution canvas at the current angle. Use setYawOffset(degrees) to animate a lateral turn.',
  },
  {
    name: 'onViewChange',
    type: '({ yaw, tilt, rotation }) => void',
    defaultValue: '—',
    description: 'Reports the final angles in degrees after an orbit or spin gesture.',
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
      'The frame is portrait (4:5) in 3D and square in 2D. The artwork keeps its proportions.',
  },
];
export function enamelBadgeMeta() {
  return [
    { title: 'Enamel Badge — ReactDrops' },
    { name: 'description', content: enamelBadge.description },
  ];
}
function usage(settings: EnamelBadgeSettings) {
  const props = Object.entries(settings)
    .filter(([key, value]) => value !== defaults[key as keyof EnamelBadgeSettings])
    .map(([key, value]) => (typeof value === 'string' ? `${key}="${value}"` : `${key}={${value}}`));
  return props.length
    ? enamelBadgeUsage.replace('alt="Company logo" />', `alt="Company logo" ${props.join(' ')} />`)
    : enamelBadgeUsage;
}
function PinCollage({
  cache,
  pins,
  values,
}: {
  cache: ReturnType<typeof useEnamelBadgeCache>;
  pins: ReturnType<typeof scatterPins>;
  values: EnamelBadgeSettings;
}) {
  const board = useRef<HTMLDivElement>(null);
  const [aspect, setAspect] = useState(0);
  const turns = useRef(new Map<number, PinTurn | undefined>());
  const [ready, setReady] = useState(false);
  function pinReady(index: number, turn?: PinTurn) {
    turns.current.set(index, turn);
    if (turns.current.size === pins.length) setReady(true);
  }
  useLayoutEffect(() => {
    if (ready && board.current) return animatePinBurst(board.current, turns.current);
  }, [ready, pins]);
  useEffect(() => {
    const resize = new ResizeObserver(([{ contentRect }]) => {
      if (contentRect.width && contentRect.height)
        setAspect(contentRect.width / contentRect.height);
    });
    resize.observe(board.current!);
    return () => resize.disconnect();
  }, []);
  const layout = useMemo(() => (aspect ? arrangePins(pins, aspect) : []), [pins, aspect]);
  return (
    <div className="enamel-collection" ref={board} style={{ opacity: ready ? 1 : 0 }}>
      {layout.map(({ left, top, width, angle, yawOffset, tiltOffset }, i) => (
        <EnamelBadge
          key={icons[i]}
          cache={cache}
          {...values}
          yaw={values.yaw + yawOffset}
          tilt={values.tilt + tiltOffset}
          rotation={values.rotation + angle}
          logo={badgeExamples[icons[i]]}
          alt={labels[icons[i]]}
          onReady={(_, __, turn) => pinReady(i, turn)}
          onLogoError={() => pinReady(i)}
          style={{
            position: 'absolute',
            aspectRatio: '1',
            // Keep every canvas in the same intersection area until all are drawn.
            left: ready ? left * 100 + '%' : '50%',
            top: ready ? top * 100 + '%' : '50%',
            width: width * 100 + '%',
            translate: '-50% -50%',
          }}
        />
      ))}
    </div>
  );
}

export default function EnamelBadgePage() {
  const cache = useEnamelBadgeCache();
  const [settings, setValues] = useState(defaults);
  const [theme, setTheme] = useState('auto');
  const [pose, setPose] = useState<Pick<EnamelBadgeSettings, 'yaw' | 'tilt' | 'rotation'>>();
  const [example, setExample] = useState<Example>('collection');
  const [upload, setUpload] = useState<{ name: string; src: string }>();
  const [pins, setPins] = useState(defaultPins);
  const [collectionView, setCollectionView] = useState(collageView);
  const collection = !upload && example === 'collection';
  const selected = example === 'collection' ? 'rainbow' : example;
  const values = { ...settings, ...(collection ? collectionView : pose) };
  const [error, setError] = useState(false);
  const [rendered, setRendered] = useState<{
    canvas: HTMLCanvasElement;
    capture: () => HTMLCanvasElement;
  }>();
  const [exportError, setExportError] = useState(false);
  // A single pin bursts in like the collage, once per logo. Start it from the
  // first paint, before the browser can show the pin at its resting size.
  const single = collection ? undefined : (upload?.src ?? badgeExamples[selected]);
  const entrance = useRef<() => void>(undefined);
  function enter(canvas: HTMLCanvasElement, turn: PinTurn) {
    entrance.current?.();
    entrance.current = animatePinBurst(
      canvas.closest<HTMLElement>('.enamel-board')!,
      new Map([[0, turn]]),
    );
  }
  useEffect(() => () => entrance.current?.(), [single]);
  function download() {
    if (!rendered?.canvas.isConnected) return;
    // Export the resting pose, even in the middle of the entrance.
    entrance.current?.();
    rendered.capture().toBlob((blob) => {
      if (!blob) {
        setExportError(true);
        return;
      }
      setExportError(false);
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = 'enamel-badge-' + values.mode + '.png';
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    });
  }
  useEffect(
    () => () => {
      if (upload) URL.revokeObjectURL(upload.src);
    },
    [upload],
  );
  const code = usage(values);
  const prompt = (snippet: string) =>
    `Create a die-cut enamel badge with ReactDrops Enamel Badge. Preserve the logo colors, transparent cutouts, polished rim and reduced-motion support. Use this configuration.\n\n${snippet}`;
  function controls(...keys: (keyof EnamelBadgeSettings)[]) {
    return keys.map((name) => {
      const c = enamelBadge.controls.find((item) => item.name === name)!;
      const value = values[name];
      const update = (next: string | number | boolean) => {
        if (collection && name in collageView)
          setCollectionView((old) => ({ ...old, [name]: next }));
        else if (pose && (name === 'yaw' || name === 'tilt' || name === 'rotation'))
          setPose({ ...pose, [name]: Number(next) });
        else setValues((old) => ({ ...old, [name]: next }));
      };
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
                label: name === 'mode' ? v.toUpperCase() : v[0].toUpperCase() + v.slice(1),
              }))}
              onChange={update}
            />
          )}
        </ControlField>
      );
    });
  }
  function chooseExample(next: Example) {
    if (next === 'collection') {
      setPins(collection ? scatterPins(icons.length) : defaultPins);
      setCollectionView(collageView);
    } else if (!upload && next === example) return;
    setError(false);
    setRendered(undefined);
    setUpload(undefined);
    setPose(undefined);
    setExample(next);
  }
  return (
    <ComponentDetailLayout
      componentName={enamelBadge.name}
      componentSlug={enamelBadge.slug}
      description={enamelBadge.description}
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
      defaultPrompt={prompt(enamelBadgeUsage)}
      sourceFiles={[
        { id: 'usage', label: 'usage', code, language: 'typescript' },
        ...enamelBadgeSourceFiles.map((file) => ({
          id: file.name,
          label: file.name,
          code: file.content,
          language: 'typescript' as const,
        })),
      ]}
      previewActions={
        values.mode === '3d' &&
        values.interactive && (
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
                onClick={() => setValues((old) => ({ ...old, dragMode }))}
              >
                {label}
              </button>
            ))}
          </span>
        )
      }
      preview={
        <div className="component-background-preview">
          <div className="enamel-board" data-mode={values.mode} data-appearance={theme}>
            {collection ? (
              <PinCollage cache={cache} pins={pins} values={values} />
            ) : (
              <EnamelBadge
                {...values}
                cache={upload ? undefined : cache}
                logo={single!}
                alt={upload?.name ?? labels[selected]}
                onReady={(canvas, capture, turn) => {
                  setRendered({ canvas, capture });
                  enter(canvas, turn);
                }}
                onViewChange={({ yaw, tilt, rotation }) =>
                  setPose({
                    yaw: +yaw.toFixed(2),
                    tilt: +tilt.toFixed(2),
                    rotation: +rotation.toFixed(2),
                  })
                }
                onLogoError={() => setError(true)}
                className="enamel-single"
                style={{ width: 'min(94cqw, 70cqh)' }}
              />
            )}
            {!upload && (
              <div className="enamel-picker" role="group" aria-label="Choose a logo">
                {(['collection', ...icons] as const).map((mark) => (
                  <button
                    type="button"
                    key={mark}
                    aria-pressed={example === mark}
                    title={collection && mark === 'collection' ? 'Shuffle pins' : labels[mark]}
                    aria-label={labels[mark]}
                    onClick={() => chooseExample(mark)}
                  >
                    {mark === 'collection' ? (
                      <svg
                        width="15"
                        height="15"
                        viewBox="0 0 16 16"
                        aria-hidden="true"
                        fill="currentColor"
                      >
                        <path d="M1 1h6v6H1zM9 1h6v6H9zM1 9h6v6H1zM9 9h6v6H9z" />
                      </svg>
                    ) : (
                      <img src={badgeExamples[mark]} alt="" />
                    )}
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
              <ControlField
                label="Example"
                description="Choose an icon or All pins for a 3D collage. Click the grid again to shuffle."
              >
                <SelectControl
                  label="Example"
                  value={upload ? 'custom' : example}
                  options={[
                    ...Object.entries(labels).map(([value, label]) => ({ value, label })),
                    ...(upload ? [{ value: 'custom', label: upload.name }] : []),
                  ]}
                  onChange={(value) => {
                    if (value !== 'custom') chooseExample(value as Example);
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
                  setPose(undefined);
                  setUpload(undefined);
                  setError(false);
                  setRendered(undefined);
                }}
                onFile={(file) => {
                  setError(false);
                  setRendered(undefined);
                  setPose(undefined);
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
              {controls('variant', 'mode')}
              {values.mode === '3d' && controls('yaw', 'pinBack')}
              {controls('background')}
              {!collection && (
                <div className="reveal-export-action">
                  <ExportButton
                    aria-label="Download PNG"
                    disabled={!rendered || error}
                    onClick={download}
                    title="Save a transparent PNG at 2048 px without the preview shadow"
                  >
                    Download PNG
                  </ExportButton>
                  {exportError && <span role="alert">Unable to create a PNG.</span>}
                </div>
              )}
            </div>
          </fieldset>
          <fieldset className="reveal-control-group">
            <legend className="reveal-group-heading">
              <h3>Material</h3>
            </legend>
            <div className="reveal-fields">
              {controls('finish', 'rim', 'padding', 'backing')}
              {values.variant === 'enamel' && controls('seams', 'gloss')}
            </div>
          </fieldset>
          <fieldset className="reveal-control-group">
            <legend className="reveal-group-heading">
              <h3>View</h3>
            </legend>
            <div className="reveal-fields">
              {controls('rotation', 'shadow')}
              {values.mode === '3d' && controls('depth', 'tilt', 'interactive')}
            </div>
          </fieldset>
        </>
      }
    />
  );
}
