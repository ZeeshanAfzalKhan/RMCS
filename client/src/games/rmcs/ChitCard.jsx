import React from 'react';

const ROLE_ICONS = { Raja: '👑', Mantri: '🏛️', Sipahi: '🚔', Chor: '🗡️' };
const ROLE_COLORS = {
  Raja: 'text-gold-500',
  Mantri: 'text-blue-700',
  Sipahi: 'text-green-700',
  Chor: 'text-red-700',
};
const ROLE_DESCRIPTIONS = {
  Raja: '1000 pts always',
  Mantri: '800 pts always',
  Sipahi: 'Catch the Chor!',
  Chor: 'Avoid Sipahi!',
};

export default function ChitCard({
  role,
  flipped,
  onFlip,
  disabled = false,
  size = 'md',
  revealed = false,
  playerName = '',
  isMyCard = false,
}) {
  const sizeClasses = { sm: 'w-20 h-28', md: 'w-32 h-44', lg: 'w-40 h-56' };
  const isFlipped = flipped || revealed;
  const isInteractive = !!onFlip && !disabled;

  return (
    <div
      className={`chit-card-scene ${sizeClasses[size]} ${isInteractive ? 'cursor-pointer' : ''} select-none`}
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
            ? `Your role: ${role}. Click to hide.`
            : 'Click to reveal your chit'
          : playerName
          ? `${playerName}'s chit`
          : 'Chit card'
      }
      aria-pressed={isMyCard ? isFlipped : undefined}
    >
      <div className={`chit-card-inner ${isFlipped ? 'flipped' : ''}`}>
        {/* Back face */}
        <div className="chit-card-face chit-card-back">
          <div className="text-center px-2">
            <div className="text-3xl mb-2" aria-hidden="true">📜</div>
            {isMyCard && !isFlipped && (
              <p className="font-display text-xs font-bold text-maroon-700 leading-tight">
                Tap to View
              </p>
            )}
            {!isMyCard && playerName && (
              <p className="font-display text-xs font-bold text-maroon-700 leading-tight truncate max-w-full px-1">
                {playerName}
              </p>
            )}
          </div>
        </div>

        {/* Front face */}
        <div className="chit-card-face chit-card-front">
          <div className="text-center px-2 py-3 w-full">
            <div className="text-4xl mb-1" aria-hidden="true">
              {ROLE_ICONS[role] || '❓'}
            </div>
            <p className={`font-display text-sm font-black ${ROLE_COLORS[role] || 'text-maroon-700'}`}>
              {role || '?'}
            </p>
            {role && (
              <p className="font-body text-xs text-parchment-500 mt-1 italic leading-tight">
                {ROLE_DESCRIPTIONS[role]}
              </p>
            )}
            {playerName && (
              <p className="font-body text-xs text-maroon-600 mt-2 font-semibold truncate max-w-full px-1">
                {playerName}
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
