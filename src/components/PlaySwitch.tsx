import React from 'react';
import cx from 'classnames';
import { useFormStore } from '@/store';
import { backingOn, toggleBacking } from '@/components/guitar/hooks/useBacking';
import { hasHarmony } from '@/theory/harmony';

const CHOICES = [
  { backing: false, label: 'Phrase', title: 'Play runs a phrase through the scale (B)' },
  { backing: true, label: 'Backing', title: 'Play strums chords for you to solo over (B)' },
] as const;

// What Play plays. Drawn as the pickup switch it stands in for: on a Les Paul
// its two ends read Rhythm and Treble.
const PlaySwitch: React.FC = () => {
  const on = useFormStore(backingOn);
  const possible = useFormStore((state) => hasHarmony(state.scale));
  const refs = React.useRef<Array<HTMLButtonElement | null>>([]);

  const choose = (backing: boolean) => { if (backing !== on) toggleBacking(); };

  // As in any radio group: one tab stop, and the arrows move the choice
  const onKeyDown = (event: React.KeyboardEvent) => {
    if (!possible || !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) return;
    event.preventDefault();
    toggleBacking();
    refs.current[on ? 0 : 1]?.focus();
  };

  return (
    <div role="radiogroup" aria-label="Play" onKeyDown={onKeyDown} className="play-switch">
      {CHOICES.map(({ backing, label, title }, index) => {
        const active = on === backing;
        const disabled = backing && !possible;
        return (
          <React.Fragment key={label}>
            {/* The lever itself: the two names are the control, this is a bigger place to hit */}
            {index === 1 && (
              <span className="switch-plate" aria-hidden data-on={on ? '' : undefined} onClick={() => choose(!on)}>
                <span className="switch-lever" />
              </span>
            )}
            <button
              ref={(element) => { refs.current[index] = element; }}
              type="button"
              role="radio"
              aria-checked={active}
              tabIndex={active ? 0 : -1}
              disabled={disabled}
              onClick={() => choose(backing)}
              title={disabled ? 'This scale has no chords of its own to play over' : title}
              aria-keyshortcuts="B"
              className={cx(
                'h-7 rounded-md px-1 text-xs font-semibold transition-colors',
                active ? 'text-ink' : 'text-ink-3 hover:text-ink',
                disabled && 'cursor-not-allowed opacity-45 hover:text-ink-3'
              )}
            >
              {label}
            </button>
          </React.Fragment>
        );
      })}
    </div>
  );
};

export default PlaySwitch;
