import React from 'react';

export const ROLE_ICONS = { Raja: '👑', Mantri: '🏛️', Sipahi: '🚔', Chor: '🗡️' };
const ROLE_COLORS = {
  Raja: 'text-brass',
  Mantri: 'text-peacock',
  Sipahi: 'text-success',
  Chor: 'text-lacquer',
};
const ROLE_DESCRIPTIONS = {
  Raja: '1000 points',
  Mantri: '800 points',
  Sipahi: 'Catch the Chor',
  Chor: 'Stay hidden',
};

/**
 * A folded paper chit. Size comes from the stage (`.chit-sm` / `.chit-lg` use
 * container units), so four seats fit on any screen.
 */
export default function ChitCard({
  role,
  flipped,
  onFlip,
  disabled = false,
  size = 'lg',
  revealed = false,
  playerName = '',
  isMyCard = false,
}) {
  const isFlipped = flipped || revealed;
  const isInteractive = !!onFlip && !disabled;
  const small = size === 'sm';

  return (
    <div
      className={`chit-card-scene ${small ? 'chit-sm' : 'chit-lg'} ${
        isInteractive ? 'cursor-pointer hover:-translate-y-0.5 transition-transform' : ''
      } select-none`}
      onClick={isInteractive ? onFlip : undefined}
      onKeyDown={
        isInteractive
          ? (e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onFlip();
              }
            }
          : undefined
      }
      role={isInteractive ? 'button' : undefined}
      tabIndex={isInteractive ? 0 : undefined}
      aria-label={
        isMyCard
          ? isFlipped
            ? `Your role: ${role}. Select to fold it again.`
            : 'Select to look at your chit'
          : playerName
          ? `${playerName}'s chit${isFlipped && role ? `: ${role}` : ''}`
          : 'Chit'
      }
      aria-pressed={isMyCard && isInteractive ? isFlipped : undefined}
    >
      <div className={`chit-card-inner ${isFlipped ? 'flipped' : ''}`}>
        <div className="chit-card-face chit-card-back">
          <div className="text-center px-1.5 w-full">
            <div className="chit-icon mb-1" aria-hidden="true">
              📜
            </div>
            {isMyCard && !isFlipped && (
              <p className="font-bold text-lacquer text-xs sm:text-sm leading-tight">Tap to look</p>
            )}
            {!isMyCard && playerName && (
              <p className="font-bold text-ink text-[0.7rem] sm:text-xs leading-tight truncate">{playerName}</p>
            )}
          </div>
        </div>

        <div className="chit-card-face chit-card-front">
          <div className="text-center px-1.5 w-full">
            <div className="chit-icon mb-1" aria-hidden="true">
              {ROLE_ICONS[role] || '❓'}
            </div>
            <p className={`font-display font-black leading-tight ${small ? 'text-xs sm:text-sm' : 'text-base sm:text-xl'} ${ROLE_COLORS[role] || 'text-ink'}`}>
              {role || '?'}
            </p>
            {role && !small && (
              <p className="text-xs sm:text-sm text-muted mt-0.5 leading-tight">{ROLE_DESCRIPTIONS[role]}</p>
            )}
            {playerName && (
              <p className="text-[0.7rem] sm:text-xs font-bold text-ink mt-0.5 truncate">{playerName}</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
