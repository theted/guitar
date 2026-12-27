import React from 'react';
import { KEYS_CHROMATIC, keyLabel } from '@/components/controls/options';
import { setFormState, useFormStore } from '@/store';
import { stepKey } from '@/hooks/useKeyboardShortcuts';
import { cn } from '@/lib/utils';

// The twelve keys as they lie along a string: one strip, the sharps and flats
// a shade back like the gaps between naturals. The chosen one is in the root's
// colour, as it is on the neck.
const KeyStrip: React.FC<{ className?: string }> = ({ className }) => {
  const tone = useFormStore((state) => state.tone);

  // One tab stop for the twelve keys; arrows move the selection, as in any
  // radio group (the global ←/→ shortcut does the same when nothing's focused)
  const ref = React.useRef<HTMLDivElement | null>(null);
  const onKeyDown = (event: React.KeyboardEvent) => {
    const delta = event.key === 'ArrowRight' || event.key === 'ArrowDown' ? 1
      : event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? -1 : 0;
    if (!delta) return;
    event.preventDefault();
    stepKey(delta);
    requestAnimationFrame(() => {
      ref.current?.querySelector<HTMLElement>('[aria-checked="true"]')?.focus();
    });
  };

  return (
    <div
      ref={ref}
      role="radiogroup"
      aria-label="Key"
      onKeyDown={onKeyDown}
      className={cn('flex w-full overflow-hidden rounded-xl bg-raised ring-1 ring-inset ring-line sm:w-auto', className)}
    >
      {KEYS_CHROMATIC.map((key) => {
        const active = key === tone;
        const natural = key.length === 1;
        return (
          <button
            key={key}
            type="button"
            role="radio"
            aria-checked={active}
            tabIndex={active ? 0 : -1}
            onClick={() => { if (!active) setFormState({ tone: key }); }}
            className={cn(
              'h-10 min-w-0 flex-1 text-center text-sm font-bold transition-colors focus-visible:-outline-offset-2 sm:flex-none',
              natural ? 'sm:w-12' : 'bg-ink/8 text-[0.82rem] sm:w-11',
              active ? 'bg-root text-note-ink' : natural ? 'text-ink hover:bg-surface' : 'text-ink-2 hover:text-ink'
            )}
          >
            {keyLabel(key)}
          </button>
        );
      })}
    </div>
  );
};

export default KeyStrip;
