import React, { useEffect, useId, useRef, useState } from 'react';
import { enableAudio, playSfx, updateSettings, useAudioState, useSoundSettings } from '../audio/useSound.js';

function SpeakerIcon({ off }) {
  return (
    <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M11 5 6 9H3v6h3l5 4V5Z" />
      {off ? (
        <path d="m22 9-6 6M16 9l6 6" />
      ) : (
        <>
          <path d="M15.5 8.5a5 5 0 0 1 0 7" />
          <path d="M18.5 5.5a9 9 0 0 1 0 13" />
        </>
      )}
    </svg>
  );
}

/** One volume row: label, slider, value and a mute toggle. */
function VolumeRow({ label, value, muted, onChange, onMute, onRelease }) {
  const id = useId();
  const silent = muted || value === 0;
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={id} className="text-sm font-bold text-ink">
          {label}
        </label>
        <span className="text-xs font-bold tabular-nums text-muted" aria-hidden="true">
          {muted ? 'Muted' : `${value}%`}
        </span>
      </div>
      <div className="flex items-center gap-2">
        <input
          id={id}
          type="range"
          min="0"
          max="100"
          step="5"
          value={value}
          onChange={(e) => onChange(Number(e.target.value))}
          onPointerUp={onRelease}
          onKeyUp={onRelease}
          aria-valuetext={muted ? `${value}%, muted` : `${value}%`}
          className={`accent-lacquer cursor-pointer h-6 flex-1 min-w-0 ${muted ? 'opacity-45' : ''}`}
        />
        <button
          type="button"
          onClick={onMute}
          aria-pressed={muted}
          className={`btn-quiet min-h-[36px] px-2.5 text-xs gap-1 flex-shrink-0 ${muted ? 'text-lacquer' : ''}`}
        >
          <SpeakerIcon off={silent} />
          <span>Mute</span>
        </button>
      </div>
    </div>
  );
}

/**
 * Header button that opens the sound panel: separate volumes (and mutes) for
 * music and sound effects, saved in this browser.
 */
export default function SoundButton({ className = '' }) {
  const s = useSoundSettings();
  const audioState = useAudioState();
  const [open, setOpen] = useState(false);
  const wrapRef = useRef(null);
  const buttonRef = useRef(null);
  const panelRef = useRef(null);
  const panelId = useId();

  useEffect(() => {
    if (!open) return undefined;
    panelRef.current?.querySelector('input')?.focus();
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOpen(false);
        buttonRef.current?.focus();
      }
    };
    const onDown = (e) => {
      if (!wrapRef.current?.contains(e.target)) setOpen(false);
    };
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('pointerdown', onDown, true);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('pointerdown', onDown, true);
    };
  }, [open]);

  const allOff = (s.musicMuted || s.music === 0) && (s.sfxMuted || s.sfx === 0);

  return (
    <div ref={wrapRef} className="relative">
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpen((o) => !o)}
        className={`inline-flex items-center justify-center w-10 h-10 rounded-full text-muted hover:text-ink hover:bg-surface/50 transition ${open ? 'text-ink bg-surface/50' : ''} ${className}`}
        aria-label="Sound settings"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        title="Sound"
      >
        <SpeakerIcon off={allOff} />
      </button>

      {open && (
        <div
          ref={panelRef}
          id={panelId}
          role="dialog"
          aria-label="Sound settings"
          className="absolute right-0 top-full mt-2 z-50 w-[min(18rem,calc(100vw-1.5rem))] glass-sheet rounded-panel p-4 flex flex-col gap-4 animate-pop-in text-left"
        >
          <div className="flex items-center justify-between">
            <h2 className="font-display font-bold text-ink">Sound</h2>
            <button
              type="button"
              className="btn-quiet min-h-[32px] px-2 text-xs"
              onClick={() => {
                setOpen(false);
                buttonRef.current?.focus();
              }}
            >
              Done
            </button>
          </div>
          <VolumeRow
            label="Music"
            value={s.music}
            muted={s.musicMuted}
            onChange={(music) => updateSettings({ music, musicMuted: false })}
            onMute={() => updateSettings({ musicMuted: !s.musicMuted })}
          />
          <VolumeRow
            label="Sound effects"
            value={s.sfx}
            muted={s.sfxMuted}
            onChange={(sfx) => updateSettings({ sfx, sfxMuted: false })}
            onMute={() => updateSettings({ sfxMuted: !s.sfxMuted })}
            onRelease={() => playSfx('place', { minGapMs: 150 })}
          />
          {audioState === 'locked' && (
            <div className="rounded-tile border border-warn/50 bg-warn/10 p-2.5 flex flex-col gap-2" role="status">
              <p className="text-xs text-ink leading-snug">Your browser is holding sound back until you allow it.</p>
              <button
                type="button"
                className="btn-primary min-h-[36px] text-sm"
                onClick={() => {
                  enableAudio();
                  setTimeout(() => playSfx('turn'), 120);
                }}
              >
                Turn on sound
              </button>
            </div>
          )}
          {audioState === 'unsupported' && (
            <p className="text-xs text-warn leading-snug" role="status">This browser can't play the game's sound.</p>
          )}
          <p className="text-xs text-muted leading-snug">
            Saved on this device. If you still hear nothing, check that this tab and your device aren't muted.
          </p>
        </div>
      )}
    </div>
  );
}
