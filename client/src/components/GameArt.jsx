import React from 'react';

/**
 * Brass line drawings of each game's table, used on the hub and landing page.
 * Falls back to the game's emoji icon for games without a drawing.
 */
const ART = {
  tictactoe: (
    <>
      <path d="M38 14v72M62 14v72M14 38h72M14 62h72" className="stroke-brass" strokeWidth="3" strokeLinecap="round" />
      <path d="M20 20l12 12M32 20L20 32" className="stroke-lacquer" strokeWidth="4" strokeLinecap="round" />
      <circle cx="50" cy="50" r="6.5" className="stroke-peacock" strokeWidth="4" fill="none" />
      <path d="M68 68l12 12M80 68L68 80" className="stroke-lacquer" strokeWidth="4" strokeLinecap="round" />
      <circle cx="74" cy="26" r="6.5" className="stroke-peacock" strokeWidth="4" fill="none" />
    </>
  ),
  dotsandboxes: (
    <>
      <rect x="22" y="22" width="28" height="28" rx="3" className="fill-lacquer/25" />
      <rect x="50" y="50" width="28" height="28" rx="3" className="fill-peacock/25" />
      <path d="M22 22h28v28H22zM50 50h28v28H50z" className="stroke-ink" strokeWidth="3" fill="none" strokeLinejoin="round" />
      <path d="M50 22h28M78 22v28" className="stroke-lacquer" strokeWidth="3" strokeLinecap="round" />
      <path d="M22 50v28" className="stroke-brass" strokeWidth="2" strokeDasharray="3 5" strokeLinecap="round" />
      {[22, 50, 78].map((y) =>
        [22, 50, 78].map((x) => <circle key={`${x}-${y}`} cx={x} cy={y} r="4.5" className="fill-ink" />)
      )}
    </>
  ),
  bingo: (
    <>
      <rect x="18" y="18" width="64" height="64" rx="6" className="stroke-brass" strokeWidth="3" />
      <path d="M39.3 18v64M60.7 18v64M18 39.3h64M18 60.7h64" className="stroke-brass" strokeWidth="2" />
      {[
        [28.7, 50, 'fill-peacock/30'],
        [71.3, 28.7, 'fill-peacock/30'],
        [50, 71.3, 'fill-peacock/30'],
      ].map(([cx, cy, cls]) => (
        <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r="7" className={cls} />
      ))}
      <path d="M24 24l52 52" className="stroke-lacquer" strokeWidth="5" strokeLinecap="round" />
    </>
  ),
  snakesladders: (
    <>
      <rect x="16" y="16" width="68" height="68" rx="6" className="stroke-brass" strokeWidth="3" />
      <path d="M30 78L52 30M42 80L64 32" className="stroke-brass" strokeWidth="3" strokeLinecap="round" />
      <path d="M34 68l12 2M39 59l12 2M43 49l12 2M48 40l12 2" className="stroke-brass" strokeWidth="2.5" strokeLinecap="round" />
      <path d="M72 24c-14 6 8 20-6 30s-4 20-18 26" className="stroke-lacquer" strokeWidth="5" strokeLinecap="round" />
      <circle cx="72" cy="24" r="5" className="fill-lacquer" />
      <circle cx="26" cy="26" r="5" className="fill-peacock/30 stroke-peacock" strokeWidth="2" />
    </>
  ),
  liarsdice: (
    <>
      <path d="M34 16h24l8 44H26z" className="fill-lacquer/25 stroke-lacquer" strokeWidth="3" strokeLinejoin="round" />
      <path d="M20 60h52" className="stroke-brass" strokeWidth="4" strokeLinecap="round" />
      <rect x="62" y="62" width="22" height="22" rx="5" className="stroke-brass" strokeWidth="3" />
      <circle cx="67.5" cy="67.5" r="2.5" className="fill-ink" />
      <circle cx="73" cy="73" r="2.5" className="fill-ink" />
      <circle cx="78.5" cy="78.5" r="2.5" className="fill-ink" />
      <rect x="18" y="68" width="18" height="18" rx="4" className="stroke-peacock" strokeWidth="3" transform="rotate(-12 27 77)" />
      <circle cx="27" cy="77" r="2.5" className="fill-lacquer" />
    </>
  ),
  seabattle: (
    <>
      <rect x="16" y="16" width="68" height="68" rx="6" className="fill-peacock/15 stroke-peacock" strokeWidth="2.5" />
      <path d="M33 16v68M50 16v68M67 16v68M16 33h68M16 50h68M16 67h68" className="stroke-peacock/50" strokeWidth="2" />
      <rect x="20" y="37" width="44" height="9" rx="4.5" className="fill-brass/40 stroke-brass" strokeWidth="2.5" />
      <path d="M53 36l11 11M64 36L53 47" className="stroke-lacquer" strokeWidth="4" strokeLinecap="round" />
      <path d="M69 69l13 13M82 69L69 82" className="stroke-lacquer" strokeWidth="4" strokeLinecap="round" />
      <circle cx="24.5" cy="75.5" r="3" className="fill-ink" />
      <circle cx="75.5" cy="24.5" r="3" className="fill-ink" />
    </>
  ),
  memory: (
    <>
      <g transform="rotate(-10 34 52)">
        <rect x="16" y="26" width="36" height="50" rx="5" className="fill-lacquer/25 stroke-brass" strokeWidth="2.5" />
        <path d="M22 34l24 34M46 34L22 68" className="stroke-brass" strokeWidth="2" strokeLinecap="round" />
      </g>
      <g transform="rotate(10 66 52)">
        <rect x="48" y="26" width="36" height="50" rx="5" className="fill-surface stroke-lacquer" strokeWidth="2.5" />
        <path d="M66 40c-7 6-7 14 0 20c7-6 7-14 0-20zM56 50c2 8 6 10 10 10M76 50c-2 8-6 10-10 10" className="stroke-peacock" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      </g>
    </>
  ),
  ludo: (
    <>
      <rect x="14" y="14" width="29" height="29" rx="4" className="fill-p2/30" />
      <rect x="57" y="14" width="29" height="29" rx="4" className="fill-p3/30" />
      <rect x="14" y="57" width="29" height="29" rx="4" className="fill-p1/30" />
      <rect x="57" y="57" width="29" height="29" rx="4" className="fill-p4/30" />
      <rect x="14" y="14" width="72" height="72" rx="6" className="stroke-brass" strokeWidth="3" fill="none" />
      <path d="M43 14v72M57 14v72M14 43h72M14 57h72" className="stroke-brass" strokeWidth="2" />
      <path d="M43 43l14 14M57 43L43 57" className="stroke-brass" strokeWidth="2" />
      <path d="M50 80V62M44 68l6-6 6 6" className="stroke-lacquer" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" fill="none" />
      <circle cx="28.5" cy="71.5" r="6" className="stroke-lacquer" strokeWidth="4" fill="none" />
      <circle cx="71.5" cy="28.5" r="6" className="stroke-peacock" strokeWidth="4" fill="none" />
      <circle cx="28.5" cy="28.5" r="3.5" className="fill-ink" />
    </>
  ),
  mancala: (
    <>
      <rect x="8" y="30" width="84" height="40" rx="20" className="stroke-brass" strokeWidth="3" />
      <ellipse cx="18" cy="50" rx="5.5" ry="13" className="fill-peacock/25 stroke-brass" strokeWidth="2" />
      <ellipse cx="82" cy="50" rx="5.5" ry="13" className="fill-lacquer/25 stroke-brass" strokeWidth="2" />
      {[32, 45, 58, 71].map((x) =>
        [41, 59].map((y) => <circle key={`${x}-${y}`} cx={x} cy={y} r="5" className="stroke-brass" strokeWidth="2" />)
      )}
      <circle cx="44" cy="58" r="1.8" className="fill-lacquer" />
      <circle cx="46.5" cy="60.5" r="1.8" className="fill-peacock" />
      <circle cx="57" cy="40" r="1.8" className="fill-ink" />
      <circle cx="81" cy="47" r="2" className="fill-lacquer" />
      <circle cx="83" cy="53" r="2" className="fill-peacock" />
      <path d="M36 74q14 8 28 0" className="stroke-lacquer" strokeWidth="2.5" strokeLinecap="round" strokeDasharray="3 4" />
    </>
  ),
  pig: (
    <>
      <rect x="20" y="24" width="38" height="38" rx="8" className="fill-lacquer/25 stroke-brass" strokeWidth="3" transform="rotate(-12 39 43)" />
      <circle cx="39" cy="43" r="4.5" className="fill-lacquer" />
      <rect x="54" y="50" width="28" height="28" rx="6" className="stroke-brass" strokeWidth="2.5" transform="rotate(10 68 64)" />
      {[[62, 57], [68, 64], [74, 71]].map(([cx, cy]) => (
        <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r="2.8" className="fill-ink" />
      ))}
      <path d="M16 80h30" className="stroke-peacock" strokeWidth="4" strokeLinecap="round" />
      <path d="M16 80h18" className="stroke-lacquer" strokeWidth="4" strokeLinecap="round" />
    </>
  ),
  reversi: (
    <>
      <rect x="16" y="16" width="68" height="68" rx="6" className="fill-peacock/15 stroke-brass" strokeWidth="3" />
      <path d="M38.7 16v68M61.3 16v68M16 38.7h68M16 61.3h68" className="stroke-brass" strokeWidth="2" />
      <circle cx="27.3" cy="27.3" r="8" className="fill-lacquer" />
      <circle cx="50" cy="50" r="8" className="fill-lacquer" />
      <circle cx="72.7" cy="50" r="8" className="fill-brass" />
      <circle cx="50" cy="72.7" r="8" className="fill-brass" />
      <circle cx="72.7" cy="72.7" r="8" className="stroke-lacquer" strokeWidth="3" strokeDasharray="4 3" />
    </>
  ),
  checkers: (
    <>
      <rect x="18" y="18" width="64" height="64" rx="5" className="stroke-brass" strokeWidth="3" />
      {[[34, 18], [66, 18], [18, 34], [50, 34], [34, 50], [66, 50], [18, 66], [50, 66]].map(([x, y]) => (
        <rect key={`${x}-${y}`} x={x} y={y} width="16" height="16" className="fill-peacock/25" />
      ))}
      <circle cx="26" cy="74" r="6" className="fill-lacquer" />
      <circle cx="42" cy="58" r="6" className="fill-brass" />
      <path d="M27 68Q36 44 55 43" className="stroke-lacquer" strokeWidth="2.5" strokeDasharray="3 4" strokeLinecap="round" />
      <circle cx="58" cy="42" r="6" className="stroke-lacquer" strokeWidth="2.5" />
      <circle cx="74" cy="26" r="6.5" className="fill-lacquer" />
      <path d="M68.5 29l1-6.5 2.5 2.5 2-4 2 4 2.5-2.5 1 6.5z" className="fill-brass" />
    </>
  ),
  fourinarow: (
    <>
      <rect x="14" y="16" width="72" height="72" rx="6" className="stroke-brass" strokeWidth="3" />
      {[28, 44, 60, 76].map((cy) =>
        [26, 42, 58, 74].map((cx) => (
          <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r="6" className="stroke-brass" strokeWidth="1.5" />
        ))
      )}
      {[[42, 76], [58, 76], [74, 76], [58, 60], [74, 60], [74, 44]].map(([cx, cy]) => (
        <circle key={`p-${cx}-${cy}`} cx={cx} cy={cy} r="5.5" className="fill-peacock/25 stroke-peacock" strokeWidth="2.5" />
      ))}
      {[[26, 76], [42, 60], [58, 44], [74, 28]].map(([cx, cy]) => (
        <circle key={`l-${cx}-${cy}`} cx={cx} cy={cy} r="5.5" className="fill-lacquer/25 stroke-lacquer" strokeWidth="2.5" />
      ))}
      <path d="M26 76L74 28" className="stroke-brass" strokeWidth="3" strokeLinecap="round" />
    </>
  ),
  gomoku: (
    <>
      <rect x="12" y="12" width="76" height="76" rx="5" className="fill-brass/15 stroke-brass" strokeWidth="3" />
      <path
        d="M24 24h52M24 37h52M24 50h52M24 63h52M24 76h52M24 24v52M37 24v52M50 24v52M63 24v52M76 24v52"
        className="stroke-brass"
        strokeWidth="1.5"
      />
      {[[37, 50], [50, 63], [63, 63], [24, 50]].map(([cx, cy]) => (
        <circle key={`w-${cx}-${cy}`} cx={cx} cy={cy} r="5" className="fill-surface stroke-ink" strokeWidth="2" />
      ))}
      {[[24, 76], [37, 63], [50, 50], [63, 37], [76, 24]].map(([cx, cy]) => (
        <circle key={`b-${cx}-${cy}`} cx={cx} cy={cy} r="5" className="fill-ink" />
      ))}
      <path d="M24 76L76 24" className="stroke-lacquer" strokeWidth="3" strokeLinecap="round" />
    </>
  ),
  rmcs: (
    <>
      <g transform="rotate(-16 50 78)">
        <rect x="34" y="22" width="32" height="46" rx="4" className="fill-surface-2 stroke-brass" strokeWidth="2.5" />
      </g>
      <g transform="rotate(16 50 78)">
        <rect x="34" y="22" width="32" height="46" rx="4" className="fill-surface-2 stroke-brass" strokeWidth="2.5" />
      </g>
      <rect x="34" y="18" width="32" height="46" rx="4" className="fill-surface stroke-lacquer" strokeWidth="2.5" />
      <path d="M41 46l2-12 7 6 7-6 2 12z" className="fill-brass stroke-brass" strokeWidth="1.5" strokeLinejoin="round" />
      <path d="M42 52h16" className="stroke-lacquer" strokeWidth="2.5" strokeLinecap="round" />
    </>
  ),
};

export default function GameArt({ game, className = '' }) {
  const art = ART[game.id];
  if (!art) {
    return (
      <span className={`flex items-center justify-center text-4xl ${className}`} aria-hidden="true">
        {game.icon}
      </span>
    );
  }
  return (
    <svg viewBox="0 0 100 100" className={className} fill="none" aria-hidden="true">
      {art}
    </svg>
  );
}
