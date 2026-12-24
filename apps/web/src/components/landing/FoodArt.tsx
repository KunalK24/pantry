/**
 * Original flat illustrations for the landing page. Each drawing touches the bottom of its box, so a
 * row of them stands on a shelf. They are decoration, so screen readers skip them.
 */

const COLORS = {
  ink: "#1c2c24",
  cream: "#fff4df",
  tomato: "#dc5232",
  tomatoDark: "#b83c22",
  mustard: "#f2b63d",
  mustardDark: "#d99524",
  leaf: "#6aa861",
  leafDark: "#43804a",
  mint: "#cfe5cf",
  glass: "#e3f0e4",
  clay: "#cf7a55",
  clayDark: "#ae5d3c",
  plum: "#7a3350",
} as const;

const BEANS = [
  [22, 132, 20], [44, 136, -25], [68, 131, 15], [92, 135, -10], [30, 116, -35], [54, 118, 30],
  [80, 116, -20], [98, 118, 40], [20, 100, 10], [43, 101, -15], [67, 100, 35], [91, 101, -30],
  [31, 85, 25], [56, 84, -10], [82, 85, 15],
];

const drawings = {
  pasta: {
    width: 110,
    height: 214,
    art: <>
      <rect fill={COLORS.glass} height="188" rx="16" width="102" x="4" y="26" />
      {[16, 24, 32, 40, 48, 56, 64, 72, 80, 88].map((x, index) => (
        <rect fill={index % 2 ? COLORS.mustardDark : COLORS.mustard} height={150 - (index * 7) % 22} key={x} rx="3" width="6" x={x} y={56 + (index * 7) % 22} />
      ))}
      <rect fill={COLORS.cream} height="58" rx="4" width="102" x="4" y="112" />
      <path d="M30 141q12-20 25 0t25 0" fill="none" stroke={COLORS.tomato} strokeLinecap="round" strokeWidth="7" />
      <rect fill={COLORS.tomato} height="30" rx="7" width="86" x="12" y="0" />
      <rect fill={COLORS.tomatoDark} height="8" width="86" x="12" y="22" />
      <rect fill="#fff" height="50" opacity=".65" rx="4" width="7" x="13" y="48" />
    </>,
  },
  tomatoCan: {
    width: 112,
    height: 142,
    art: <>
      <path d="M4 14v114q0 14 52 14t52-14V14z" fill={COLORS.tomato} />
      <path d="M84 20v119q24-3 24-11V14z" fill={COLORS.tomatoDark} />
      <path d="M4 44q52 14 104 0v62q-52 14-104 0z" fill={COLORS.cream} />
      <circle cx="56" cy="84" fill={COLORS.tomato} r="22" />
      <path d="M56 70l-13-9 9-1 4-8 4 8 9 1z" fill={COLORS.leafDark} />
      <ellipse cx="56" cy="14" fill="#d8ded5" rx="52" ry="14" />
      <ellipse cx="56" cy="14" fill="#b4beb3" rx="42" ry="9" />
    </>,
  },
  oil: {
    width: 82,
    height: 236,
    art: <>
      <path d="M28 30h26v46q24 14 24 42v104q0 14-14 14H18q-14 0-14-14V118q0-28 24-42z" fill={COLORS.leafDark} />
      <path d="M10 142h62v78q0 10-9 10H19q-9 0-9-10z" fill="#c9b93f" />
      <rect fill={COLORS.cream} height="58" width="74" x="4" y="138" />
      <ellipse cx="34" cy="168" fill={COLORS.leaf} rx="9" ry="14" transform="rotate(25 34 168)" />
      <ellipse cx="51" cy="166" fill={COLORS.leafDark} rx="9" ry="14" transform="rotate(-25 51 166)" />
      <rect fill={COLORS.mustard} height="32" rx="5" width="34" x="24" y="0" />
      <rect fill="#fff" height="44" opacity=".35" rx="4" width="7" x="14" y="88" />
    </>,
  },
  lemons: {
    width: 150,
    height: 84,
    art: <>
      <path d="M4 48Q8 40 16 36 30 14 54 14t38 22q8 4 12 12-4 8-12 12-14 22-38 22T16 60Q8 56 4 48z" fill={COLORS.mustard} />
      <path d="M92 60q-14 22-38 22-20 0-33-15 38 8 66-31 13 6 17 12-4 8-12 12z" fill={COLORS.mustardDark} />
      <circle cx="110" cy="46" fill={COLORS.mustard} r="38" />
      <circle cx="110" cy="46" fill={COLORS.cream} r="32" />
      {[0, 45, 90, 135, 180, 225, 270, 315].map((angle) => (
        <path d="M110 42l-8-20q8-5 16 0z" fill={COLORS.mustard} key={angle} transform={`rotate(${angle} 110 46)`} />
      ))}
    </>,
  },
  tomatoes: {
    width: 168,
    height: 118,
    art: <>
      {[[84, 40, 36], [42, 78, 40], [124, 77, 41]].map(([x, y, r]) => (
        <g key={x} transform={`translate(${x} ${y})`}>
          <ellipse fill={COLORS.tomato} rx={r} ry={r - 2} />
          <path d={`M${r * 0.35} ${-r * 0.88}A${r} ${r - 2} 0 0 1 ${-r * 0.4} ${r * 0.87}Q${r * 0.75} ${r * 0.55} ${r * 0.35} ${-r * 0.88}`} fill={COLORS.tomatoDark} />
          <path d={`M0 ${-r + 12}l-20 5 11-10-9-9 14 3 4-9 5 9 14-3-9 9 11 10z`} fill={COLORS.leaf} />
          <ellipse cx={-r * 0.5} cy={-r * 0.15} fill="#fff" opacity=".45" rx="4" ry="9" transform="rotate(20)" />
        </g>
      ))}
    </>,
  },
  eggs: {
    width: 172,
    height: 122,
    art: <>
      {[[48, 46, -12], [122, 46, 12], [85, 38, 0]].map(([x, y, angle]) => (
        <path d="M0-38c18 0 28 26 28 44S16 34 0 34-28 24-28 6-18-38 0-38z" fill={x === 85 ? COLORS.cream : "#efc9a5"} key={x} transform={`translate(${x} ${y}) rotate(${angle})`} />
      ))}
      <path d="M4 56h164q0 50-46 62v4H50v-4Q4 106 4 56z" fill="#7fb2a5" />
      <path d="M168 56q0 50-46 62v4H96q46-18 48-66z" fill="#5a9184" />
      <path d="M12 74q74 16 148 0" fill="none" stroke={COLORS.cream} strokeDasharray="3 11" strokeLinecap="round" strokeWidth="6" />
    </>,
  },
  garlic: {
    width: 84,
    height: 96,
    art: <>
      <path d="M36 0h12q-2 22 8 32 26 14 26 38 0 26-40 26T2 70q0-24 26-38Q38 22 36 0z" fill={COLORS.cream} />
      <path d="M48 0q-2 22 8 32 26 14 26 38 0 26-40 26 20-8 20-30 0-24-16-34Q40 20 42 0z" fill="#ead3bd" />
      <path d="M40 36Q20 60 32 94M44 36q14 26 4 58" fill="none" stroke="#c9a5a0" strokeLinecap="round" strokeWidth="3" />
    </>,
  },
  basil: {
    width: 150,
    height: 206,
    art: <>
      <path d="M75 140V52M75 128L38 88M75 124l38-40" fill="none" stroke={COLORS.leafDark} strokeLinecap="round" strokeWidth="7" />
      {[[75, 32, 0, 1], [48, 52, -48, 0], [103, 50, 48, 1], [28, 86, -72, 1], [122, 84, 72, 0], [54, 98, -30, 1], [98, 100, 30, 0]].map(([x, y, angle, light]) => (
        <g key={`${x}-${y}`} transform={`translate(${x} ${y}) rotate(${angle})`}>
          <path d="M0-32Q26-8 0 28-26-8 0-32z" fill={light ? COLORS.leaf : COLORS.leafDark} />
          <path d="M0-20V22" stroke={light ? COLORS.leafDark : COLORS.leaf} strokeLinecap="round" strokeWidth="2.5" />
        </g>
      ))}
      <path d="M36 142h78l-10 64H46z" fill={COLORS.clay} />
      <path d="M88 142h26l-10 64H84z" fill={COLORS.clayDark} />
      <rect fill={COLORS.clay} height="22" rx="4" width="94" x="28" y="124" />
      <path d="M92 124h26q4 0 4 4v14q0 4-4 4H92z" fill={COLORS.clayDark} />
    </>,
  },
  milk: {
    width: 100,
    height: 196,
    art: <>
      <path d="M4 58h64v138H4z" fill={COLORS.cream} />
      <path d="M68 58h28v138H68z" fill="#d9d2bd" />
      <path d="M4 58l14-38h64L68 58z" fill="#3f8d8a" />
      <path d="M68 58l14-38 14 38z" fill="#2c6b6a" />
      <rect fill="#3f8d8a" height="18" rx="2" width="68" x="16" y="4" />
      <path d="M4 142q16-18 32 0t32 0v54H4z" fill="#3f8d8a" />
      <path d="M68 142q14-18 28 0v54H68z" fill="#2c6b6a" />
      <path d="M36 80q18 22 18 34a18 18 0 0 1-36 0q0-12 18-34z" fill={COLORS.mustard} />
    </>,
  },
  beans: {
    width: 118,
    height: 154,
    art: <>
      <rect fill={COLORS.glass} height="130" rx="18" width="110" x="4" y="24" />
      {BEANS.map(([x, y, angle]) => (
        <ellipse cx={x} cy={y} fill={(x + y) % 3 ? COLORS.plum : "#994766"} key={`${x}-${y}`} rx="13" ry="8" transform={`rotate(${angle} ${x} ${y})`} />
      ))}
      <rect fill={COLORS.mustard} height="28" rx="7" width="94" x="12" y="0" />
      <rect fill={COLORS.mustardDark} height="7" width="94" x="12" y="21" />
      <rect fill="#fff" height="40" opacity=".7" rx="4" width="7" x="14" y="42" />
    </>,
  },
  books: {
    width: 190,
    height: 92,
    art: <>
      <rect fill="#3f8d8a" height="30" rx="4" width="182" x="4" y="62" />
      <rect fill={COLORS.cream} height="18" width="22" x="164" y="68" />
      <rect fill={COLORS.mustard} height="6" width="70" x="26" y="74" />
      <rect fill={COLORS.tomato} height="32" rx="4" width="160" x="18" y="30" />
      <rect fill={COLORS.cream} height="20" width="18" x="18" y="36" />
      <rect fill={COLORS.cream} height="6" width="58" x="96" y="43" />
      <rect fill={COLORS.mustard} height="30" rx="4" width="138" x="10" y="0" />
      <rect fill={COLORS.cream} height="18" width="18" x="130" y="6" />
      <rect fill={COLORS.ink} height="6" width="50" x="30" y="12" />
    </>,
  },
  onion: {
    width: 100,
    height: 104,
    art: <>
      <path d="M46 0h9q0 18 9 25 34 12 34 40 0 39-48 39T2 65q0-28 34-40 10-7 10-25z" fill={COLORS.plum} />
      <path d="M55 0q0 18 9 25 34 12 34 40 0 39-48 39 26-10 26-40 0-26-22-40-5-10-4-24z" fill="#5c223b" />
      <path d="M46 28Q14 54 32 98M52 28q20 32 4 70" fill="none" stroke="#b56a88" strokeLinecap="round" strokeWidth="3" />
    </>,
  },
  cheese: {
    width: 156,
    height: 96,
    art: <>
      <path d="M4 44L116 2q34 10 36 42z" fill="#f8d078" />
      <path d="M4 44h148v52H4z" fill={COLORS.mustard} />
      <circle cx="42" cy="68" fill={COLORS.mustardDark} r="11" />
      <circle cx="88" cy="80" fill={COLORS.mustardDark} r="8" />
      <circle cx="118" cy="62" fill={COLORS.mustardDark} r="10" />
      <ellipse cx="98" cy="28" fill={COLORS.mustard} rx="13" ry="5" />
    </>,
  },
} as const;

export type FoodName = keyof typeof drawings;

export function Food({ name, className = "" }: { name: FoodName; className?: string }) {
  const { width, height, art } = drawings[name];

  return (
    <svg aria-hidden="true" className={`block shrink-0 ${className}`} focusable="false" height={height} viewBox={`0 0 ${width} ${height}`} width={width}>
      {/* Grouped so the page can wobble the drawing without touching the animation on the svg. */}
      <g>{art}</g>
    </svg>
  );
}
