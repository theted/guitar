import React from 'react';
import { cn } from '@/lib/utils';

type KnobProps = {
  id?: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (value: number) => void;
  /** Spread the range evenly by ratio rather than by amount: for tempo and the like */
  logarithmic?: boolean;
  /** Drawn turned right down (a muted volume) without losing the value */
  off?: boolean;
  className?: string;
  'aria-label'?: string;
  'aria-valuetext'?: string;
};

/** The knob turns this far either side of straight up */
const SWEEP_DEG = 135;
/** Pixels of drag from one end of the range to the other */
const DRAG_PX = 220;

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/** Where `value` sits on the dial, 0–1 */
export const knobPosition = (value: number, min: number, max: number, logarithmic: boolean): number =>
  clamp(logarithmic ? Math.log(value / min) / Math.log(max / min) : (value - min) / (max - min), 0, 1);

/** The value at a place on the dial, on the nearest step */
export const knobValue = (position: number, min: number, max: number, step: number, logarithmic: boolean): number => {
  const t = clamp(position, 0, 1);
  const raw = logarithmic ? min * (max / min) ** t : min + t * (max - min);
  return clamp(Math.round(raw / step) * step, min, max);
};

/**
 * An amp knob. Drag up or right to turn it up, down or left to turn it down;
 * the wheel nudges it. Underneath is a range input, so the keyboard and
 * screen readers get a plain slider.
 */
export const Knob: React.FC<KnobProps> = ({
  id, value, min, max, step = 1, onChange, logarithmic = false, off = false, className,
  'aria-label': ariaLabel, 'aria-valuetext': valueText,
}) => {
  const dialRef = React.useRef<HTMLDivElement | null>(null);
  const drag = React.useRef<{ x: number; y: number; from: number } | null>(null);
  const position = off ? 0 : knobPosition(value, min, max, logarithmic);

  const onPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture?.(event.pointerId);
    drag.current = { x: event.clientX, y: event.clientY, from: position };
  };
  const onPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const start = drag.current;
    if (!start) return;
    const travelled = (event.clientX - start.x) - (event.clientY - start.y);
    const next = knobValue(start.from + travelled / DRAG_PX, min, max, step, logarithmic);
    if (next !== value) onChange(next);
  };
  const endDrag = () => { drag.current = null; };

  // Not React's onWheel, which is passive and can't keep the page from scrolling
  const nudge = React.useRef((_: number) => {});
  React.useEffect(() => {
    nudge.current = (direction) => onChange(clamp(value + direction * step, min, max));
  });
  React.useEffect(() => {
    const dial = dialRef.current;
    if (!dial) return;
    const onWheel = (event: WheelEvent) => {
      if (event.deltaY === 0) return;
      event.preventDefault();
      nudge.current(event.deltaY < 0 ? 1 : -1);
    };
    dial.addEventListener('wheel', onWheel, { passive: false });
    return () => dial.removeEventListener('wheel', onWheel);
  }, []);

  return (
    <div
      ref={dialRef}
      className={cn('knob', className)}
      style={{ '--turn': `${(position * 2 - 1) * SWEEP_DEG}deg`, '--level': `${position * SWEEP_DEG * 2}deg` } as React.CSSProperties}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
    >
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-label={ariaLabel}
        aria-valuetext={valueText}
        onChange={(event) => onChange(Number(event.target.value))}
        className="knob-input"
      />
      <span className="knob-scale" aria-hidden />
      <span className="knob-cap" aria-hidden><span className="knob-mark" /></span>
    </div>
  );
};
