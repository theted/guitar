import React from 'react';
import { cn } from '@/lib/utils';

type LampSwitchProps = {
  pressed: boolean;
  onClick: () => void;
  title: string;
  className?: string;
  children: React.ReactNode;
};

// An on/off switch with its lamp above the name, like a pedal's: lit means on.
export const LampSwitch: React.FC<LampSwitchProps> = ({ pressed, onClick, title, className, children }) => (
  <button
    type="button"
    aria-pressed={pressed}
    title={title}
    onClick={onClick}
    className={cn(
      'inline-flex h-14 min-w-14 flex-col items-center justify-center gap-2 whitespace-nowrap rounded-lg px-2.5 text-[0.8rem] font-semibold leading-none ring-1 ring-inset transition-colors',
      // On a tablet they pair up in two rows, lamp beside the name
      'sm:max-[85rem]:h-[1.65rem] sm:max-[85rem]:flex-row sm:max-[85rem]:justify-start',
      pressed
        ? 'bg-surface text-ink ring-ink-3 shadow-[inset_0_2px_3px_rgb(0_0_0/0.18)]'
        : 'text-ink-2 ring-line hover:text-ink',
      className
    )}
  >
    <span className="lamp" aria-hidden />
    {children}
  </button>
);
