import React from 'react';
import cx from 'classnames';
import Guitar from '@/components/guitar/Guitar';
import Header from '@/components/Header';
import Transport from '@/components/Transport';
import ControlsPanel from '@/components/controls/ControlsPanel';
import HelpDialog from '@/components/HelpDialog';
import { setFormState, useFormStore } from '@/store';
import { toneAnimationManager } from '@/lib/tone-animation';
import { ensureAudioInitialized, setMasterVolume, setReverbLevel, REVERB_LEVELS } from '@/audio';
import { usePlayback } from '@/hooks/usePlayback';
import { useKeyboardShortcuts } from '@/hooks/useKeyboardShortcuts';
import { useShareableUrl } from '@/hooks/useShareableUrl';
import { useStandView } from '@/hooks/useStandView';
import { useWakeLock } from '@/hooks/useWakeLock';

const App: React.FC = () => {
  const [panelOpen, setPanelOpen] = React.useState(false);
  const [helpOpen, setHelpOpen] = React.useState(false);
  const openHelp = React.useCallback(() => setHelpOpen(true), []);
  const closeHelp = React.useCallback(() => setHelpOpen(false), []);

  // Warm up AudioContext on the first user interaction anywhere on the page.
  // This ensures the context is already running (and the pipeline primed) before
  // the user clicks Play — avoiding the "must click a fret first" workaround.
  React.useEffect(() => {
    const warmUp = () => { ensureAudioInitialized().catch(() => {}); };
    document.addEventListener('pointerdown', warmUp, { once: true });
    return () => document.removeEventListener('pointerdown', warmUp);
  }, []);

  // "fret" mode flashes single locations (see usePlayback); the registry mode
  // only matters for pitch-wide flashes
  const flashMode = useFormStore((s) => s.flashMode);
  React.useEffect(() => {
    toneAnimationManager.setMode(flashMode === 'all' ? 'pitch-class' : 'octave-specific');
  }, [flashMode]);

  const reduceAnimations = useFormStore((s) => s.reduceAnimations);
  React.useEffect(() => {
    toneAnimationManager.setReducedMotion(reduceAnimations);
  }, [reduceAnimations]);

  // The glow colour is a CSS token, so changing it re-renders nothing
  const glowColor = useFormStore((s) => s.glowColor);
  React.useEffect(() => {
    document.documentElement.style.setProperty('--glow', glowColor);
  }, [glowColor]);

  const volume = useFormStore((s) => s.volume);
  const muted = useFormStore((s) => s.muted);
  React.useEffect(() => {
    setMasterVolume(muted ? 0 : volume / 100);
  }, [volume, muted]);

  // The Room setting is the reverb return level, so it reaches tails already ringing
  const reverb = useFormStore((s) => s.reverb);
  React.useEffect(() => {
    setReverbLevel(REVERB_LEVELS[reverb]);
  }, [reverb]);

  const { isPlaying, togglePlay, stopAllPlayback, playNote, strumChord, events, maxOctaves, count } = usePlayback();

  const { stand, short } = useStandView();
  // Both hands are on the guitar: nobody is there to touch the screen awake
  useWakeLock(stand || isPlaying);
  const toggleStand = React.useCallback(() => {
    setFormState({ standView: !useFormStore.getState().standView });
  }, []);
  // A phone on its side is always in stand view: there's nothing to toggle
  const onToggleStand = short ? undefined : toggleStand;
  // Esc stops the music; with nothing playing it leaves the stand view
  const escape = React.useCallback(() => {
    if (!isPlaying && !short) setFormState({ standView: false });
    stopAllPlayback();
  }, [isPlaying, short, stopAllPlayback]);

  useKeyboardShortcuts({ togglePlay, stop: escape, panelOpen: panelOpen || helpOpen, openHelp, toggleStand: onToggleStand });
  useShareableUrl();

  return (
    <div className={cx('flex h-dvh flex-col', stand && 'stand')}>
      {/* A size container: the neck's strings share out its height (index.css) */}
      <main className="view min-h-0 flex-1 overflow-y-auto">
        <div className={cx('mx-auto flex min-h-full max-w-[1680px] flex-col px-4 sm:px-6', stand ? 'gap-2 pb-3' : 'gap-5 pb-5')}>
          <Header
            onOpenSettings={() => setPanelOpen(true)}
            onOpenHelp={openHelp}
            stand={stand}
            onToggleStand={onToggleStand}
          />
          {/* The neck sits in the middle of whatever room is left */}
          <div className="flex flex-1 flex-col justify-center">
            <Guitar onPlayNote={playNote} onStrumChord={strumChord} events={events} stand={stand} count={count} />
          </div>
        </div>
      </main>

      <Transport
        isPlaying={isPlaying}
        onTogglePlay={togglePlay}
        events={events}
        maxOctaves={maxOctaves}
        compact={stand}
        count={count}
        onStrumChord={strumChord}
      />

      <ControlsPanel
        open={panelOpen}
        onClose={() => setPanelOpen(false)}
      />

      <HelpDialog open={helpOpen} onClose={closeHelp} />
    </div>
  );
};

export default App;
