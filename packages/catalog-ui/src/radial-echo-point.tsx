import { useRef, type KeyboardEvent, type PointerEvent } from 'react';
import { requestComponentPreview } from './component-preview-miniature';
import { ControlField } from './controls-panel';

type Axis = { label: string; min?: number; max?: number; step?: number };
type Point = [number, number];

export function RadialEchoPoint({
  label,
  description,
  axes,
  value,
  initial,
  precision,
  onChange,
}: {
  label: string;
  description: string;
  axes: [Axis, Axis];
  value: Point;
  initial: Point;
  precision: number;
  onChange: (point: Point) => void;
}) {
  // Keep the full range available while giving small offsets more room near the origin.
  const grabOffset = useRef<Point>([0, 0]);
  const min = axes[0].min!;
  const max = axes[0].max!;
  const origin = (min + max) / 2;
  const extent = (max - min) / 2;
  const clamp = (n: number) => Math.max(min, Math.min(max, Number(n.toFixed(4))));
  const percent = (n: number) => {
    const offset = (n - origin) / extent;
    return 50 + 50 * Math.sign(offset) * Math.abs(offset) ** (1 / precision);
  };
  const coordinate = (t: number) => {
    const offset = t * 2 - 1;
    return clamp(origin + extent * Math.sign(offset) * Math.abs(offset) ** precision);
  };
  const move = (event: PointerEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const x = coordinate((event.clientX - rect.left - grabOffset.current[0]) / rect.width);
    const y = coordinate((event.clientY - rect.top - grabOffset.current[1]) / rect.height);
    if (value[0] === x && value[1] === y) return;
    requestComponentPreview(event.currentTarget);
    onChange([x, y]);
  };
  const nudge = (event: KeyboardEvent<HTMLDivElement>) => {
    const dx = Number(event.key === 'ArrowRight') - Number(event.key === 'ArrowLeft');
    const dy = Number(event.key === 'ArrowDown') - Number(event.key === 'ArrowUp');
    if (!dx && !dy) return;
    event.preventDefault();
    const step = (axes[0].step ?? 0.01) * (event.shiftKey ? 10 : 1);
    requestComponentPreview(event.currentTarget);
    onChange([
      dx ? clamp(value[0] + dx * step) : value[0],
      dy ? clamp(value[1] + dy * step) : value[1],
    ]);
  };

  return (
    <ControlField className="echo-point" label={label} description={description}>
      <button
        type="button"
        className="echo-point-reset"
        aria-label={`Reset ${label.toLowerCase()}`}
        disabled={value[0] === initial[0] && value[1] === initial[1]}
        onClick={(event) => {
          requestComponentPreview(event.currentTarget);
          onChange(initial);
        }}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M4 11a8 8 0 1 1 2 6M4 5v6h6" />
        </svg>
      </button>
      <div
        className="echo-point-plane"
        role="group"
        aria-label={label}
        onPointerDown={(event) => {
          if (!event.isPrimary || event.button !== 0) return;
          event.preventDefault();
          event.currentTarget.querySelector('input')?.focus({ preventScroll: true });
          event.currentTarget.setPointerCapture(event.pointerId);
          if (
            event.target instanceof Element &&
            event.target.classList.contains('echo-point-dot')
          ) {
            const dot = event.target.getBoundingClientRect();
            grabOffset.current = [
              event.clientX - dot.left - dot.width / 2,
              event.clientY - dot.top - dot.height / 2,
            ];
          } else {
            grabOffset.current = [0, 0];
            move(event);
          }
        }}
        onPointerMove={(event) => {
          if (event.isPrimary && event.currentTarget.hasPointerCapture(event.pointerId))
            move(event);
        }}
        onKeyDown={nudge}
      >
        {origin === 0.5 && (
          <span
            className="echo-point-frame"
            style={{ inset: `${percent(0)}%` }}
            aria-hidden="true"
          />
        )}
        <span
          aria-hidden="true"
          className="echo-point-dot"
          style={{ left: `${percent(value[0])}%`, top: `${percent(value[1])}%` }}
        />
        {axes.map((axis, index) => (
          <input
            key={axis.label}
            type="range"
            aria-label={axis.label}
            aria-orientation={index === 0 ? 'horizontal' : 'vertical'}
            min={min}
            max={max}
            step="any"
            value={value[index]}
            onChange={(event) => {
              requestComponentPreview(event.currentTarget);
              const next = event.currentTarget.valueAsNumber;
              onChange(index === 0 ? [next, value[1]] : [value[0], next]);
            }}
          />
        ))}
      </div>
    </ControlField>
  );
}
