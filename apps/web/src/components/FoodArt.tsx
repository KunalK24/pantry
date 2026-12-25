import type { FoodArtName } from "@pantry/shared/food-art";
import type { ReactNode } from "react";

/**
 * Original flat illustrations for Pantry's shelves. Each drawing touches the bottom of its box, so a
 * row of them stands on a shelf. They are decoration, so screen readers skip them.
 * After changing one, run `pnpm --filter @pantry/web food-art:export` to update the mobile app's copies.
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

/** A whole citrus fruit beside a cut half. */
function citrus(main: string, dark: string) {
  return {
    width: 156,
    height: 84,
    art: <>
      <circle cx="44" cy="42" fill={main} r="42" />
      <path d="M62 4a42 42 0 0 1-44 72q44 2 50-36 2-20-6-36z" fill={dark} />
      <circle cx="112" cy="42" fill={main} r="42" />
      <circle cx="112" cy="42" fill={COLORS.cream} r="35" />
      {[0, 45, 90, 135, 180, 225, 270, 315].map((angle) => (
        <path d="M112 38l-9-22q9-6 18 0z" fill={main} key={angle} transform={`rotate(${angle} 112 42)`} />
      ))}
    </>,
  };
}

function chili(main: string, dark: string) {
  return {
    width: 164,
    height: 66,
    art: <>
      <path d="M34 14q-14-2-20-14" fill="none" stroke={COLORS.leafDark} strokeLinecap="round" strokeWidth="8" />
      <path d="M26 22Q34 4 56 10q22 30 104 38 8 6-2 10-58 14-100-2-34-12-32-34z" fill={main} />
      <path d="M30 34q34 26 128 18 4 4-2 6-58 14-100-2-20-8-26-22z" fill={dark} />
      <path d="M22 26q2-20 24-20 14 0 16 8-14 0-20 10-10-4-20 2z" fill={COLORS.leafDark} />
    </>,
  };
}

function floret(main: string, dark: string, stem: string) {
  return {
    width: 128,
    height: 124,
    art: <>
      <path d="M46 62h38l-6 62H52z" fill={stem} />
      <path d="M50 84L26 62M80 84l24-22" fill="none" stroke={stem} strokeLinecap="round" strokeWidth="14" />
      {[[28, 50, 26], [100, 50, 26], [64, 62, 24]].map(([x, y, r]) => <circle cx={x} cy={y} fill={dark} key={x} r={r} />)}
      {[[44, 30, 26], [84, 30, 26], [64, 44, 22]].map(([x, y, r]) => <circle cx={x} cy={y} fill={main} key={x} r={r} />)}
      <path d="M36 24h1M52 18h1M80 18h1M94 28h1M64 40h1M22 48h1M104 50h1" fill="none" stroke={stem} strokeLinecap="round" strokeWidth="6" />
    </>,
  };
}

export const drawings = {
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
  apple: {
    width: 100,
    height: 108,
    art: <>
      <path d="M50 30Q28 16 12 34-4 56 12 84q14 24 32 23 6-3 12 0 18 1 32-23 16-28 0-50Q72 16 50 30z" fill={COLORS.tomato} />
      <path d="M88 34q16 22 0 50-14 24-32 23-3-1-6-1 28-14 32-42 2-18-6-37 7 2 12 7z" fill={COLORS.tomatoDark} />
      <path d="M50 32Q48 16 56 4" fill="none" stroke="#6b4a2f" strokeLinecap="round" strokeWidth="6" />
      <path d="M56 18Q68-2 88 6 80 26 56 18z" fill={COLORS.leaf} />
      <ellipse cx="24" cy="54" fill="#fff" opacity=".45" rx="5" ry="11" transform="rotate(14 24 54)" />
    </>,
  },
  bread: {
    width: 172,
    height: 108,
    art: <>
      <path d="M8 46Q4 6 50 6h72q46 0 42 40-2 10-8 14v40q0 8-8 8H24q-8 0-8-8V60Q10 56 8 46z" fill="#c98645" />
      <path d="M122 6q46 0 42 40-2 10-8 14v40q0 8-8 8h-22q8 0 8-8V60q6-4 8-14Q146 6 104 6z" fill="#a9643a" />
      <path d="M44 22q-10 10-8 24M74 20q-10 10-8 26M104 20q-10 10-8 26" fill="none" stroke="#f3d3a0" strokeLinecap="round" strokeWidth="8" />
    </>,
  },
  bowl: {
    width: 176,
    height: 118,
    art: <>
      <ellipse cx="88" cy="40" fill="#e79a4b" rx="78" ry="22" />
      <circle cx="58" cy="34" fill={COLORS.cream} r="17" />
      <circle cx="58" cy="34" fill={COLORS.mustard} r="8" />
      <path d="M86 40q12-26 34-28-2 24-34 28z" fill={COLORS.leaf} />
      <path d="M104 42q20-14 38-6-12 16-38 6z" fill={COLORS.leafDark} />
      <path d="M4 40q84 34 168 0-2 50-44 68v10H48v-10Q6 90 4 40z" fill="#3f8d8a" />
      <path d="M172 40q-2 50-44 68v10h-24v-10q38-16 44-58 12-4 24-10z" fill="#2c6b6a" />
      <path d="M22 66q66 22 132 0" fill="none" stroke={COLORS.cream} strokeLinecap="round" strokeWidth="6" />
    </>,
  },
  carrots: {
    width: 178,
    height: 92,
    art: <>
      <path d="M126 46Q146 20 174 22M126 50q26-10 48-2M126 56q22 4 40 18" fill="none" stroke={COLORS.leafDark} strokeLinecap="round" strokeWidth="9" />
      <path d="M116 30q22 4 20 24-2 18-22 16L6 48q-6-6 2-8z" fill="#ee8a3c" />
      <path d="M130 66q22 4 14 20-2 6-12 6H20q-8-4 0-10z" fill="#d96f26" />
      <path d="M96 34l-4 12M72 48l-2 10M48 38l-3 9M96 74l-2 9M66 78l-1 8" fill="none" stroke="#fbb878" strokeLinecap="round" strokeWidth="4" />
    </>,
  },
  chicken: {
    width: 188,
    height: 112,
    art: <>
      <ellipse cx="94" cy="102" fill={COLORS.cream} rx="92" ry="10" />
      <path d="M22 78Q18 34 70 26q46-10 78 18 20 18 14 40-4 16-60 16-76 2-80-22z" fill="#cd7f3f" />
      <path d="M148 44q20 18 14 40-4 16-60 16-30 1-50-3 66 2 84-22 12-16 12-31z" fill="#a9592c" />
      <path d="M104 82q-6-26 20-32 24-4 30 14l18 6q10-6 12 4 2 6-6 8 2 10-8 8-6-2-6-8l-16-4q-22 18-44 4z" fill="#e39a55" />
      <path d="M46 46q12-10 28-10" fill="none" stroke="#f3c48b" strokeLinecap="round" strokeWidth="7" />
    </>,
  },
  fish: {
    width: 196,
    height: 92,
    art: <>
      <ellipse cx="98" cy="84" fill={COLORS.cream} rx="96" ry="8" />
      <path d="M8 48Q46 6 96 12q34 4 54 28l36-24q8 28 0 58l-36-20Q128 80 92 80 44 82 8 48z" fill="#e58a72" />
      <path d="M8 48q40 18 84 14 34-2 58-22l36-24q8 28 0 58l-36-20Q128 80 92 80 44 82 8 48z" fill="#cc6a55" />
      <circle cx="38" cy="42" fill={COLORS.cream} r="8" />
      <circle cx="38" cy="42" fill={COLORS.ink} r="4" />
      <path d="M64 26q12 18 2 40M88 34q8 6 0 16M108 32q8 6 0 16" fill="none" stroke="#f7c0ad" strokeLinecap="round" strokeWidth="4" />
    </>,
  },
  greens: {
    width: 156,
    height: 150,
    art: <>
      {[[34, 60, -34, 0], [122, 60, 34, 0], [56, 44, -14, 1], [100, 44, 14, 1], [78, 40, 0, 0]].map(([x, y, angle, light]) => (
        <g key={x} transform={`translate(${x} ${y}) rotate(${angle})`}>
          <path d="M0-40q14 4 16 16 12 8 8 22 6 14-6 22-6 14-18 14T-18 20q-12-8-6-22-4-14 8-22 2-12 16-16z" fill={light ? COLORS.leaf : COLORS.leafDark} />
          <path d="M0-22V34M0 0l10-8M0 0l-10-8M0 16l12-8M0 16l-12-8" fill="none" stroke={light ? COLORS.leafDark : COLORS.leaf} strokeLinecap="round" strokeWidth="3" />
        </g>
      ))}
      <path d="M52 82h52l-10 34 12 34H50l12-34z" fill={COLORS.mint} />
      <path d="M78 82v68M66 88l4 28-6 32M90 88l-4 28 6 32" fill="none" stroke={COLORS.leaf} strokeLinecap="round" strokeWidth="4" />
      <rect fill={COLORS.tomato} height="13" rx="6" width="46" x="55" y="109" />
    </>,
  },
  jar: {
    width: 96,
    height: 128,
    art: <>
      <path d="M12 28h72q8 6 8 18v68q0 14-14 14H18q-14 0-14-14V46q0-12 8-18z" fill={COLORS.clay} />
      <path d="M70 28h14q8 6 8 18v68q0 14-14 14H64q14 0 14-14V46q0-12-8-18z" fill={COLORS.clayDark} />
      <rect fill={COLORS.cream} height="42" rx="4" width="64" x="14" y="62" />
      <path d="M46 96q-18-10-14-20 6-6 14 2 8-8 14-2 4 10-14 20z" fill={COLORS.tomato} />
      <rect fill={COLORS.mustard} height="24" rx="6" width="84" x="6" y="4" />
      <path d="M12 10h12v12H12zM36 10h12v12H36zM60 10h12v12H60z" fill={COLORS.cream} />
    </>,
  },
  mushrooms: {
    width: 146,
    height: 112,
    art: <>
      <path d="M38 48h34q-4 30 4 64H32q10-30 6-64z" fill={COLORS.cream} />
      <path d="M60 48h12q-4 30 4 64H60q6-34 0-64z" fill="#ead3bd" />
      <path d="M2 54Q6 4 56 4t54 50q-54 16-108 0z" fill="#b06a48" />
      <path d="M110 54Q106 4 62 4q28 12 28 56 12-2 20-6z" fill="#8f5036" />
      <circle cx="36" cy="30" fill="#e3b08f" r="7" />
      <circle cx="62" cy="20" fill="#e3b08f" r="5" />
      <path d="M106 80h18q-2 16 2 32h-24q6-16 4-32z" fill="#ead3bd" />
      <path d="M86 84q2-30 29-30t29 30q-28 8-58 0z" fill="#c98a66" />
    </>,
  },
  pepper: {
    width: 112,
    height: 124,
    art: <>
      <path d="M54 34Q28 18 12 36q-14 20-4 52 8 34 28 36 12 2 20-6 8 8 20 6 20-2 28-36 10-32-4-52Q84 18 54 34z" fill={COLORS.mustard} />
      <path d="M100 36q14 20 4 52-8 34-28 36-12 2-20-6 22-20 20-84 14-6 24 2z" fill={COLORS.mustardDark} />
      <path d="M56 36q-12 40 0 80" fill="none" stroke={COLORS.mustardDark} strokeLinecap="round" strokeWidth="4" />
      <path d="M30 34q10-12 22-10-2-14 8-24l12 6q-8 8-6 18 12-2 20 10-28 10-56 0z" fill={COLORS.leafDark} />
      <ellipse cx="22" cy="62" fill="#fff" opacity=".5" rx="5" ry="13" transform="rotate(8 22 62)" />
    </>,
  },
  pot: {
    width: 208,
    height: 148,
    art: <>
      <rect fill={COLORS.ink} height="12" rx="6" width="28" x="90" y="0" />
      <path d="M36 42q4-32 68-32t68 32z" fill={COLORS.tomato} />
      <path d="M172 42q-4-32-68-32 40 8 42 32z" fill={COLORS.tomatoDark} />
      <path d="M30 70H12q-10 0-10 9t10 9h20M178 70h18q10 0 10 9t-10 9h-20" fill="none" stroke={COLORS.tomatoDark} strokeWidth="9" />
      <path d="M28 48h152v76q0 24-24 24H52q-24 0-24-24z" fill={COLORS.tomato} />
      <path d="M150 48h30v76q0 24-24 24h-30q24 0 24-24z" fill={COLORS.tomatoDark} />
      <rect fill={COLORS.cream} height="11" rx="5" width="164" x="22" y="40" />
      <rect fill="#fff" height="46" opacity=".4" rx="4" width="8" x="42" y="66" />
    </>,
  },
  potatoes: {
    width: 168,
    height: 104,
    art: <>
      <path d="M50 32q8-32 42-28 32 4 30 32-4 30-40 28-36-2-32-32z" fill="#d3a266" />
      <path d="M4 74q2-32 38-30 40 2 42 32 0 28-42 28Q2 104 4 74z" fill="#c08c50" />
      <path d="M78 76q0-28 42-32 42-2 44 28 2 32-42 32-44 0-44-28z" fill="#d3a266" />
      <path d="M30 66l6 2M56 84l6-2M30 88l5-1M108 66l6 2M134 82l6-2M116 90l5-1M84 22l6 2M104 38l5-2" fill="none" stroke="#8d6233" strokeLinecap="round" strokeWidth="5" />
    </>,
  },
  rice: {
    width: 124,
    height: 164,
    art: <>
      <path d="M16 26h92q-4 22 8 48 10 50 2 80-2 10-14 10H20q-12 0-14-10-8-30 2-80 12-26 8-48z" fill="#e9dcc0" />
      <path d="M86 26h22q-4 22 8 48 10 50 2 80-2 10-14 10H84q12 0 14-10 8-30-2-80-12-26-10-48z" fill="#cfbd97" />
      <path d="M12 4q50 14 100 0l-4 26q-46 10-92 0z" fill="#f6ecd6" />
      <path d="M16 28q46 10 92 0" fill="none" stroke={COLORS.tomato} strokeLinecap="round" strokeWidth="7" />
      <rect fill="#3f8d8a" height="58" rx="6" width="76" x="20" y="74" />
      {[[42, 94, 30], [60, 88, -20], [76, 98, 40], [48, 114, -30], [68, 116, 15]].map(([x, y, angle]) => (
        <ellipse cx={x} cy={y} fill={COLORS.cream} key={x} rx="8" ry="4" transform={`rotate(${angle} ${x} ${y})`} />
      ))}
    </>,
  },
  spice: {
    width: 68,
    height: 108,
    art: <>
      <rect fill={COLORS.glass} height="82" rx="10" width="60" x="4" y="26" />
      <path d="M4 52h60v46q0 10-10 10H14q-10 0-10-10z" fill="#c4552d" />
      <path d="M50 52h14v46q0 10-10 10H40q10 0 10-10z" fill="#9e3f1f" />
      <rect fill={COLORS.cream} height="26" rx="3" width="60" x="4" y="66" />
      <path d="M18 79h30" fill="none" stroke={COLORS.ink} strokeLinecap="round" strokeWidth="5" />
      <rect fill={COLORS.ink} height="24" rx="5" width="52" x="8" y="4" />
      <path d="M22 12h2M33 12h2M44 12h2" fill="none" stroke={COLORS.cream} strokeLinecap="round" strokeWidth="4" />
    </>,
  },
  bag: {
    width: 108,
    height: 134,
    art: <>
      <path d="M4 14l12-10 12 10L40 4l14 10L68 4l12 10L92 4l12 10v120H4z" fill="#d8b282" />
      <path d="M80 14L92 4l12 10v120H80z" fill="#bd9364" />
      <path d="M4 40h100" fill="none" stroke="#bd9364" strokeWidth="4" />
      <path d="M22 58v52M40 58v30" fill="none" stroke="#e8cba3" strokeLinecap="round" strokeWidth="5" />
    </>,
  },
  can: {
    width: 104,
    height: 126,
    art: <>
      <path d="M4 14v98q0 14 48 14t48-14V14z" fill="#b4beb3" />
      <path d="M4 34q48 12 96 0v60q-48 12-96 0z" fill="#3f8d8a" />
      <path d="M78 38q14-1 22-4v60q-8 3-22 5z" fill="#2c6b6a" />
      <path d="M24 60q26 5 40 2M24 76q16 4 28 2" fill="none" stroke={COLORS.cream} strokeLinecap="round" strokeWidth="6" />
      <ellipse cx="52" cy="14" fill="#d8ded5" rx="48" ry="13" />
      <ellipse cx="52" cy="14" fill="#b4beb3" rx="38" ry="8" />
    </>,
  },
  bottle: {
    width: 72,
    height: 194,
    art: <>
      <path d="M24 26h24v40q20 12 20 36v80q0 12-12 12H16q-12 0-12-12v-80q0-24 20-36z" fill="#5a3a2e" />
      <path d="M48 66q20 12 20 36v80q0 12-12 12H42q12 0 12-12v-80q0-24-14-36z" fill="#432920" />
      <rect fill={COLORS.cream} height="46" width="64" x="4" y="112" />
      <path d="M18 128h34M18 142h22" fill="none" stroke="#c9a5a0" strokeLinecap="round" strokeWidth="5" />
      <rect fill={COLORS.tomato} height="28" rx="5" width="32" x="20" y="0" />
      <rect fill="#fff" height="28" opacity=".3" rx="3" width="6" x="13" y="78" />
    </>,
  },
  tub: {
    width: 128,
    height: 92,
    art: <>
      <path d="M8 18h112l-10 66q-1 8-10 8H28q-9 0-10-8z" fill={COLORS.cream} />
      <path d="M92 18h28l-10 66q-1 8-10 8H80q8 0 9-8z" fill="#e3d5bb" />
      <path d="M11 38h106l-4 28H15z" fill="#7fb2a5" />
      <path d="M91 38h26l-4 28H89z" fill="#5a9184" />
      <rect fill="#3f8d8a" height="18" rx="6" width="128" x="0" y="4" />
    </>,
  },
  flour: {
    width: 108,
    height: 144,
    art: <>
      <path d="M8 18h92l4 118q0 8-8 8H12q-8 0-8-8z" fill={COLORS.cream} />
      <path d="M80 18h20l4 118q0 8-8 8H78q6 0 6-8z" fill="#e3d5bb" />
      <path d="M8 4h92v20H8z" fill="#efe2c8" />
      <path d="M8 24h92" fill="none" stroke="#d2bf9b" strokeWidth="4" />
      <path d="M46 124V62" fill="none" stroke={COLORS.mustardDark} strokeLinecap="round" strokeWidth="5" />
      {[62, 78, 94].map((y) => <path d={`M46 ${y + 14}q-18-2-18-18 16 0 18 18zM46 ${y + 14}q18-2 18-18-16 0-18 18z`} fill={COLORS.mustard} key={y} />)}
      <path d="M46 62q-9-10 0-22 9 12 0 22z" fill={COLORS.mustard} />
    </>,
  },
  salt: {
    width: 62,
    height: 104,
    art: <>
      <path d="M10 28h42l8 68q0 8-8 8H10q-8 0-8-8z" fill={COLORS.glass} />
      <path d="M7 54h48l5 42q0 8-8 8H10q-8 0-8-8z" fill="#fff" />
      <path d="M44 54h11l5 42q0 8-8 8H40q8 0 8-8z" fill="#dfe5df" />
      <path d="M8 30V18Q10 0 31 0t23 18v12z" fill="#a9b4a9" />
      <path d="M22 12h1M31 9h1M40 12h1" fill="none" stroke={COLORS.ink} strokeLinecap="round" strokeWidth="5" />
    </>,
  },
  coffee: {
    width: 92,
    height: 130,
    art: <>
      <path d="M8 14h76l4 108q0 8-8 8H12q-8 0-8-8z" fill="#5a3a2e" />
      <path d="M66 14h18l4 108q0 8-8 8H64q6 0 6-8z" fill="#432920" />
      <rect fill={COLORS.mustard} height="16" rx="3" width="82" x="5" y="4" />
      <circle cx="40" cy="74" fill={COLORS.cream} r="26" />
      <ellipse cx="40" cy="74" fill="#8a5a3c" rx="12" ry="17" transform="rotate(30 40 74)" />
      <path d="M47 61q-12 10-6 14t-8 13" fill="none" stroke={COLORS.cream} strokeLinecap="round" strokeWidth="3.5" />
    </>,
  },
  butter: {
    width: 150,
    height: 70,
    art: <>
      <rect fill="#7fb2a5" height="12" rx="6" width="150" x="0" y="58" />
      <path d="M16 24L34 8h102l-14 16z" fill="#fbe6a4" />
      <path d="M16 24h106v34H16z" fill="#f6d06c" />
      <path d="M122 24l14-16v36l-14 14z" fill="#dfae3f" />
      <path d="M48 24v34M80 24v34" fill="none" stroke="#dfae3f" strokeWidth="3" />
    </>,
  },
  meat: {
    width: 176,
    height: 96,
    art: <>
      <ellipse cx="88" cy="87" fill={COLORS.cream} rx="88" ry="9" />
      <path d="M12 58Q8 16 64 8q60-8 90 22 22 28-6 42-24 10-58 10-74 4-78-24z" fill="#f3d9c4" />
      <path d="M22 56q-2-30 46-38 52-6 78 18 14 20-8 28-22 8-50 8-62 4-66-16z" fill="#b8433a" />
      <path d="M60 24q-4 20 14 26M98 22q0 18 16 24M58 62q18-10 34-2" fill="none" stroke="#e79a8a" strokeLinecap="round" strokeWidth="5" />
      <ellipse cx="42" cy="48" fill={COLORS.cream} rx="10" ry="7" />
    </>,
  },
  sausage: {
    width: 168,
    height: 80,
    art: <>
      <path d="M14 26q70 34 140-4" fill="none" stroke="#8f3f2c" strokeLinecap="round" strokeWidth="26" />
      <path d="M14 56q70 24 140-2" fill="none" stroke="#b5563a" strokeLinecap="round" strokeWidth="24" />
      <path d="M50 58l8 12M82 60l8 12M114 56l8 12" fill="none" stroke="#e39a75" strokeLinecap="round" strokeWidth="5" />
    </>,
  },
  bacon: {
    width: 156,
    height: 78,
    art: <>
      {[14, 52].map((y) => (
        <g fill="none" key={y} strokeLinecap="round">
          <path d={`M12 ${y}q22-16 44 0t44 0 44 0`} stroke="#b8433a" strokeWidth="26" />
          <path d={`M12 ${y - 2}q22-16 44 0t44 0 44 0`} stroke="#f3c9b4" strokeWidth="8" />
          <path d={`M12 ${y + 9}q22-16 44 0t44 0 44 0`} stroke="#f3c9b4" strokeWidth="3" />
        </g>
      ))}
    </>,
  },
  shrimp: {
    width: 118,
    height: 100,
    art: <>
      <path d="M96 24Q58 4 32 30 6 60 34 82q14 10 34 6" fill="none" stroke="#f0907a" strokeLinecap="round" strokeWidth="24" />
      <path d="M66 74q26-4 32 8-4 16-30 18z" fill="#d96a55" />
      <path d="M58 10l6 20M34 22l14 16M18 48l22 4M24 76l16-12" fill="none" stroke="#ffd2c4" strokeLinecap="round" strokeWidth="5" />
      <circle cx="94" cy="22" fill={COLORS.ink} r="4" />
      <path d="M102 28q12 6 14 20" fill="none" stroke="#d96a55" strokeLinecap="round" strokeWidth="4" />
    </>,
  },
  cucumber: {
    width: 176,
    height: 70,
    art: <>
      <path d="M22 32Q90 4 156 26" fill="none" stroke={COLORS.leafDark} strokeLinecap="round" strokeWidth="38" />
      <path d="M36 24Q92 4 146 18" fill="none" stroke={COLORS.leaf} strokeLinecap="round" strokeWidth="6" />
      <circle cx="54" cy="44" fill={COLORS.leafDark} r="26" />
      <circle cx="54" cy="44" fill="#dcebc4" r="21" />
      <path d="M54 32v4M54 52v4M42 44h4M62 44h4M46 36l2 2M60 50l2 2M62 36l-2 2M46 52l2-2" fill="none" stroke="#9cc07f" strokeLinecap="round" strokeWidth="4" />
    </>,
  },
  broccoli: floret(COLORS.leaf, COLORS.leafDark, "#a9cf8f"),
  cauliflower: floret("#fbf3df", "#e8d9b8", "#a9cf8f"),
  peas: {
    width: 168,
    height: 64,
    art: <>
      <path d="M6 22Q84 84 162 18q2 46-78 46T6 22z" fill={COLORS.leafDark} />
      {[[40, 38, 13], [68, 44, 15], [99, 43, 15], [127, 35, 12]].map(([x, y, r]) => <circle cx={x} cy={y} fill="#9ccf6f" key={x} r={r} />)}
      <path d="M6 22q78 72 156-4-20 44-78 44T6 22z" fill={COLORS.leaf} />
      <path d="M160 20l6-14" fill="none" stroke={COLORS.leafDark} strokeLinecap="round" strokeWidth="6" />
    </>,
  },
  limes: citrus("#8fbf4d", "#6c9a35"),
  oranges: citrus("#f0913a", "#d97423"),
  sweetPotatoes: {
    width: 168,
    height: 104,
    art: <>
      <path d="M50 32q8-32 42-28 32 4 30 32-4 30-40 28-36-2-32-32z" fill="#d47a4a" />
      <path d="M4 74q2-32 38-30 40 2 42 32 0 28-42 28Q2 104 4 74z" fill="#b75f35" />
      <path d="M78 76q0-28 42-32 42-2 44 28 2 32-42 32-44 0-44-28z" fill="#d47a4a" />
      <path d="M30 66l6 2M56 84l6-2M30 88l5-1M108 66l6 2M134 82l6-2M116 90l5-1M84 22l6 2M104 38l5-2" fill="none" stroke="#8a4324" strokeLinecap="round" strokeWidth="5" />
    </>,
  },
  chilies: chili(COLORS.tomato, COLORS.tomatoDark),
  jalapenos: chili(COLORS.leaf, COLORS.leafDark),
  strawberries: {
    width: 100,
    height: 112,
    art: <>
      <path d="M50 24q42-14 46 18 2 40-46 70Q2 82 4 42 8 10 50 24z" fill={COLORS.tomato} />
      <path d="M74 20q20 0 22 22 2 40-46 70 34-44 24-92z" fill={COLORS.tomatoDark} />
      <path d="M50 30L22 36l8-16-14-8 22-2L50 0l12 10 22 2-14 8 8 16z" fill={COLORS.leafDark} />
      <path d="M26 52v3M46 48v3M66 54v3M34 70v3M56 72v3M46 90v3" fill="none" stroke={COLORS.mustard} strokeLinecap="round" strokeWidth="5" />
    </>,
  },
  blueberries: {
    width: 134,
    height: 82,
    art: <>
      {[[46, 24, 0], [90, 26, 1], [24, 58, 1], [66, 58, 0], [110, 58, 0]].map(([x, y, dark]) => (
        <g key={x} transform={`translate(${x} ${y})`}>
          <circle fill={dark ? "#3a4a80" : "#51659f"} r="24" />
          <path d="M0-14l3 6 7-1-4 6 4 6-7-1-3 6-3-6-7 1 4-6-4-6 7 1z" fill="#26325c" />
        </g>
      ))}
    </>,
  },
  grapes: {
    width: 104,
    height: 132,
    art: <>
      <path d="M52 30Q50 14 60 2" fill="none" stroke="#6b4a2f" strokeLinecap="round" strokeWidth="6" />
      <path d="M56 24Q72 0 96 12 86 34 56 24z" fill={COLORS.leaf} />
      {[[20, 46], [52, 42], [84, 46], [36, 70], [68, 70], [52, 94], [30, 92], [74, 92], [52, 114]].map(([x, y], index) => (
        <circle cx={x} cy={y} fill={index % 2 ? "#8b4a72" : COLORS.plum} key={`${x}-${y}`} r="18" />
      ))}
    </>,
  },
  banana: {
    width: 162,
    height: 88,
    art: <>
      <path d="M10 14q4 66 74 74 58 2 76-34-6-8-14-6-24 14-56 6Q44 44 28 8q-10-6-18 6z" fill={COLORS.mustard} />
      <path d="M10 14q4 66 74 74 58 2 76-34-32 26-74 20Q32 62 20 10q-6 0-10 4z" fill={COLORS.mustardDark} />
      <path d="M10 14L8 2l14-2 6 9z" fill="#6b4a2f" />
      <path d="M146 48q8-2 14 6l-6 7z" fill="#6b4a2f" />
    </>,
  },
  avocado: {
    width: 92,
    height: 118,
    art: <>
      <path d="M46 0q20 0 24 32 22 18 22 44 0 42-46 42T0 76q0-26 22-44Q26 0 46 0z" fill={COLORS.leafDark} />
      <path d="M46 9q13 0 16 29 20 16 20 38 0 32-36 32T10 76q0-22 20-38Q33 9 46 9z" fill="#dfe79a" />
      <circle cx="46" cy="78" fill="#8a5a3c" r="20" />
      <ellipse cx="39" cy="70" fill="#b78358" rx="5" ry="7" transform="rotate(30 39 70)" />
    </>,
  },
  corn: {
    width: 78,
    height: 148,
    art: <>
      <path d="M39 0q26 14 26 66 0 46-26 74-26-28-26-74Q13 14 39 0z" fill={COLORS.mustard} />
      <path d="M39 12v124M26 24v104M52 24v104M16 40q23 10 46 0M14 60q25 10 50 0M14 80q25 10 50 0" fill="none" stroke={COLORS.mustardDark} strokeWidth="3" />
      <path d="M4 54q30 24 35 94Q0 138 4 54z" fill={COLORS.leaf} />
      <path d="M74 54q-30 24-35 94 39-10 35-94z" fill={COLORS.leafDark} />
    </>,
  },
  eggplant: {
    width: 158,
    height: 82,
    art: <>
      <path d="M34 20q22-10 48-4 74 8 74 38 0 28-42 28Q50 82 28 40z" fill="#5c2f55" />
      <path d="M28 40q40 26 128 12 2 30-42 30Q50 82 28 40z" fill="#42203d" />
      <path d="M26 24L8 8M22 34q-8-10 2-18 18-10 36 0-14 2-14 12-2 14-18 16 4-8-6-10z" fill={COLORS.leafDark} stroke={COLORS.leafDark} strokeLinecap="round" strokeLinejoin="round" strokeWidth="6" />
      <path d="M78 28q30 0 48 14" fill="none" stroke="#a678a0" strokeLinecap="round" strokeWidth="6" />
    </>,
  },
  tortillas: {
    width: 164,
    height: 64,
    art: <>
      {[52, 42, 32].map((y, index) => <ellipse cx="82" cy={y} fill={index % 2 ? "#e8c995" : "#cfa565"} key={y} rx="82" ry="12" />)}
      <ellipse cx="82" cy="20" fill="#f3dcae" rx="82" ry="18" />
      <path d="M42 18q10-5 18 0M90 12q10-4 18 1M74 28q12-4 22 0M122 22q6-3 12 0" fill="none" stroke="#c98f4c" strokeLinecap="round" strokeWidth="5" />
    </>,
  },
  crackers: {
    width: 134,
    height: 94,
    art: <>
      <rect fill="#c98645" height="72" rx="8" transform="rotate(-8 44 54)" width="72" x="10" y="16" />
      <rect fill="#e9b76b" height="78" rx="8" width="78" x="54" y="16" />
      <path d="M74 36h1M93 36h1M112 36h1M74 55h1M93 55h1M112 55h1M74 74h1M93 74h1M112 74h1" fill="none" stroke="#a9643a" strokeLinecap="round" strokeWidth="7" />
    </>,
  },
  cookies: {
    width: 142,
    height: 86,
    art: <>
      <circle cx="98" cy="42" fill="#b87838" r="42" />
      <circle cx="44" cy="44" fill="#d99a52" r="42" />
      <path d="M30 26h1M58 24h1M44 46h1M22 54h1M62 60h1M40 70h1M104 22h1M122 42h1M106 58h1" fill="none" stroke="#5a3a2e" strokeLinecap="round" strokeWidth="12" />
    </>,
  },
  chips: {
    width: 104,
    height: 136,
    art: <>
      <path d="M10 10q-8 60 0 116h84q8-60 0-116z" fill={COLORS.tomato} />
      <path d="M76 10h18q8 56 0 116H74q8-58 2-116z" fill={COLORS.tomatoDark} />
      <path d="M6 0h92v14H6zM6 122h92v14H6z" fill={COLORS.mustard} />
      <path d="M20 68q8-28 40-24 26 8 20 32-10 22-38 16-24-6-22-24z" fill="#f8d078" />
      <path d="M34 66q12-10 28 0M38 80q12-8 26-2" fill="none" stroke={COLORS.mustardDark} strokeLinecap="round" strokeWidth="4" />
    </>,
  },
  pretzel: {
    width: 146,
    height: 104,
    art: <>
      <path d="M50 92L98 40q22-32 36-6 10 38-34 56-27 10-54 0Q2 72 12 34q14-26 36 6l48 52" fill="none" stroke="#8f4f27" strokeLinecap="round" strokeLinejoin="round" strokeWidth="22" />
      <path d="M50 88L98 36q22-32 36-6 10 38-34 56-27 10-54 0Q2 68 12 30q14-26 36 6l48 52" fill="none" stroke="#c57a3c" strokeLinecap="round" strokeLinejoin="round" strokeWidth="15" />
      <path d="M16 40h1M30 74h1M72 90h1M116 74h1M130 42h1M56 46h1M90 48h1M73 64h1" fill="none" stroke={COLORS.cream} strokeLinecap="round" strokeWidth="6" />
    </>,
  },
  nuts: {
    width: 144,
    height: 98,
    art: <>
      {[[34, 38, -30], [60, 26, 15], [88, 28, -20], [114, 38, 30], [74, 44, 80], [48, 46, 50], [100, 48, -50]].map(([x, y, angle], index) => (
        <g key={x} transform={`translate(${x} ${y}) rotate(${angle})`}>
          <path d="M0-20q18 12 14 28-4 12-14 12T-14 8Q-18-8 0-20z" fill={index % 2 ? "#d99a52" : "#a9643a"} />
          <path d="M0-10V12M-6-2v10M6-2v10" fill="none" stroke={index % 2 ? "#a9643a" : "#d99a52"} strokeLinecap="round" strokeWidth="2.5" />
        </g>
      ))}
      <path d="M2 48h140q-2 36-36 50H38Q4 84 2 48z" fill={COLORS.clay} />
      <path d="M142 48q-2 36-36 50H82q32-16 34-50z" fill={COLORS.clayDark} />
    </>,
  },
  chocolate: {
    width: 92,
    height: 134,
    art: <>
      <rect fill="#5a3426" height="80" rx="5" width="80" x="6" y="0" />
      {[[13, 7], [48, 7], [13, 36], [48, 36]].map(([x, y]) => <rect fill="#7a4a35" height="24" key={`${x}-${y}`} rx="3" width="30" x={x} y={y} />)}
      <path d="M2 66l11-8 11 8 11-8 11 8 11-8 11 8 11-8 11 8v62q0 6-6 6H8q-6 0-6-6z" fill={COLORS.tomato} />
      <path d="M70 64l9-6 11 8v62q0 6-6 6H70z" fill={COLORS.tomatoDark} />
      <rect fill={COLORS.cream} height="26" rx="3" width="50" x="12" y="86" />
    </>,
  },
} satisfies Record<FoodArtName, { width: number; height: number; art: ReactNode }>;

/** Set the height with a class; the width follows. */
export function Food({ name, className = "" }: { name: FoodArtName; className?: string }) {
  const { width, height, art } = drawings[name];

  return (
    <svg aria-hidden="true" className={`block shrink-0 ${className}`} focusable="false" height={height} viewBox={`0 0 ${width} ${height}`} width={width}>
      {/* Grouped so the page can wobble the drawing without touching the animation on the svg. */}
      <g>{art}</g>
    </svg>
  );
}
