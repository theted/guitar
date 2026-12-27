import React from 'react';
import cx from 'classnames';
import { Picker, type PickerGroup } from '@/components/ui/select';
import { BEATS_PER_BAR } from '@/constants';
import { chordLabel, type DiatonicChord } from '@/theory/chords';
import { pretty } from '@/lib/notation';
import {
  clearBars, removeBar, setBar, showBar, usePlayhead, type Backing,
} from '@/components/guitar/hooks/useBacking';

type Props = {
  backing: Backing;
  /** Sound a chord as it's written in */
  onStrumChord?: (degree: number) => void;
};

const REMOVE = 'remove';

// "The same again", as a chart writes a bar that repeats the one before it
const Repeat: React.FC = () => (
  <svg viewBox="0 0 24 16" className="h-4 w-6" aria-hidden>
    <path d="M4.5 15 19.5 1" stroke="currentColor" strokeWidth="3" />
    <circle cx="6" cy="4" r="2" fill="currentColor" />
    <circle cx="18" cy="12" r="2" fill="currentColor" />
  </svg>
);

type BarProps = {
  index: number;
  chord: DiatonicChord;
  roman: string;
  name: string;
  /** It has the chord of the bar before */
  repeats: boolean;
  /** The bar whose chord the neck shows */
  shown: boolean;
  /** The beat of it being played, or null */
  beat: number | null;
  groups: PickerGroup[];
  tabStop: boolean;
  onChange: (value: string) => void;
  onKeyDown: (event: React.KeyboardEvent<HTMLButtonElement>) => void;
};

// A bar: its chord, and a slash for every beat that lights as it's played
const Bar: React.FC<BarProps> = React.memo(({ index, chord, roman, name, repeats, shown, beat, groups, tabStop, onChange, onKeyDown }) => (
  <Picker
    variant="bare"
    value={String(chord.degree)}
    onValueChange={onChange}
    onOpenChange={(open) => { if (open) showBar(index); }}
    onKeyDown={onKeyDown}
    tabIndex={tabStop ? 0 : -1}
    groups={groups}
    aria-label={`Bar ${index + 1}, ${name}`}
    title={`Bar ${index + 1}: ${pretty(name)} (${roman}). Click to change it.`}
    className={cx('chart-bar', shown && 'chart-bar-shown', beat !== null && 'chart-bar-playing')}
    display={
      <>
        <span className="chart-chord">
          {repeats ? <Repeat /> : (
            <>
              <span className="type-narrow text-[1.05rem] font-extrabold">{pretty(name)}</span>
              <span className="chart-roman text-[0.7rem] font-semibold text-ink-3">{roman}</span>
            </>
          )}
        </span>
        <span className="chart-beats" aria-hidden>
          {Array.from({ length: BEATS_PER_BAR }, (_, i) => (
            <span key={i} data-lit={beat !== null && i <= beat ? '' : undefined} />
          ))}
        </span>
      </>
    }
  />
));

/**
 * The backing as a chart: bar lines, a chord to a bar, four slashes to count
 * by. Each bar is a picker for the chord in it; new ones come from the row of
 * chords under the neck.
 */
const BackingChart: React.FC<Props> = ({ backing, onStrumChord }) => {
  const { chords, bars, sevenths } = backing;
  const { bar: playhead, beat } = usePlayhead();
  const shown = Math.min(playhead, bars.length - 1);

  // One tab stop for the chart; the arrows walk along it
  const [touched, setTouched] = React.useState(0);
  const tabStop = Math.min(touched, bars.length - 1);
  const ref = React.useRef<HTMLDivElement | null>(null);
  const focusBar = (index: number) => {
    setTouched(index);
    requestAnimationFrame(() => {
      ref.current?.querySelectorAll<HTMLElement>('.chart-bar')[index]?.focus();
    });
  };

  // Keep the bar being played in sight. Scrolled directly: scrollIntoView
  // could move the page as well
  React.useEffect(() => {
    const viewport = ref.current;
    const bar = viewport?.querySelectorAll<HTMLElement>('.chart-bar')[shown];
    if (!viewport || !bar) return;
    const left = bar.offsetLeft - (viewport.clientWidth - bar.offsetWidth) / 2;
    viewport.scrollTo?.({ left, behavior: 'auto' });
  }, [shown, bars.length]);

  const groups = React.useMemo<PickerGroup[]>(() => [
    {
      options: chords.map((chord) => {
        const { roman, name } = chordLabel(chord, sevenths);
        return { value: String(chord.degree), label: pretty(name), hint: roman };
      }),
    },
    { options: [{ value: REMOVE, label: 'Remove this bar' }] },
  ], [chords, sevenths]);

  if (bars.length === 0) {
    return (
      <p className="flex h-12 items-center text-sm text-ink-2">
        An empty chart. Tap the chords under the neck to write one, a bar at a time.
      </p>
    );
  }

  const remove = (index: number) => {
    removeBar(index);
    if (bars.length > 1) focusBar(Math.min(index, bars.length - 2));
  };

  return (
    <div ref={ref} className="chart quiet-scroll" role="group" aria-label={`Chart, ${bars.length} bars, repeated`}>
      <span className="chart-repeat" aria-hidden />
      {bars.map((degree, index) => {
        const chord = chords[degree - 1];
        const { roman, name } = chordLabel(chord, sevenths);
        return (
          <Bar
            key={index}
            index={index}
            chord={chord}
            roman={roman}
            name={name}
            repeats={index > 0 && bars[index - 1] === degree}
            shown={index === shown}
            beat={index === shown ? beat : null}
            groups={groups}
            tabStop={index === tabStop}
            onChange={(value) => {
              if (value === REMOVE) return remove(index);
              setBar(index, Number(value));
              onStrumChord?.(Number(value));
            }}
            onKeyDown={(event) => {
              const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
              if (step) {
                event.preventDefault();
                focusBar(Math.min(bars.length - 1, Math.max(0, index + step)));
              } else if (event.key === 'Delete' || event.key === 'Backspace') {
                event.preventDefault();
                remove(index);
              }
            }}
          />
        );
      })}
      <span className="chart-repeat chart-repeat-end" aria-hidden />
      <button
        type="button"
        onClick={clearBars}
        title="Empty the chart, to write your own"
        className="ml-1 h-9 shrink-0 self-center rounded-md px-2 text-xs font-semibold text-ink-3 transition-colors hover:bg-surface hover:text-ink"
      >
        Clear
      </button>
    </div>
  );
};

export default BackingChart;
