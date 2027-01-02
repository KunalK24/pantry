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

function spiceJar(main: string, dark: string) {
  return {
    width: 68,
    height: 108,
    art: <>
      <rect fill={COLORS.glass} height="82" rx="10" width="60" x="4" y="26" />
      <path d="M4 52h60v46q0 10-10 10H14q-10 0-10-10z" fill={main} />
      <path d="M50 52h14v46q0 10-10 10H40q10 0 10-10z" fill={dark} />
      <rect fill={COLORS.cream} height="26" rx="3" width="60" x="4" y="66" />
      <path d="M18 79h30" fill="none" stroke={COLORS.ink} strokeLinecap="round" strokeWidth="5" />
      <rect fill={COLORS.ink} height="24" rx="5" width="52" x="8" y="4" />
      <path d="M22 12h2M33 12h2M44 12h2" fill="none" stroke={COLORS.cream} strokeLinecap="round" strokeWidth="4" />
    </>,
  };
}

function bellPepper(main: string, dark: string) {
  return {
    width: 112,
    height: 124,
    art: <>
      <path d="M54 34Q28 18 12 36q-14 20-4 52 8 34 28 36 12 2 20-6 8 8 20 6 20-2 28-36 10-32-4-52Q84 18 54 34z" fill={main} />
      <path d="M100 36q14 20 4 52-8 34-28 36-12 2-20-6 22-20 20-84 14-6 24 2z" fill={dark} />
      <path d="M56 36q-12 40 0 80" fill="none" stroke={dark} strokeLinecap="round" strokeWidth="4" />
      <path d="M30 34q10-12 22-10-2-14 8-24l12 6q-8 8-6 18 12-2 20 10-28 10-56 0z" fill={COLORS.leafDark} />
      <ellipse cx="22" cy="62" fill="#fff" opacity=".5" rx="5" ry="13" transform="rotate(8 22 62)" />
    </>,
  };
}

function bulbOnion(main: string, dark: string, line: string) {
  return {
    width: 100,
    height: 104,
    art: <>
      <path d="M46 0h9q0 18 9 25 34 12 34 40 0 39-48 39T2 65q0-28 34-40 10-7 10-25z" fill={main} />
      <path d="M55 0q0 18 9 25 34 12 34 40 0 39-48 39 26-10 26-40 0-26-22-40-5-10-4-24z" fill={dark} />
      <path d="M46 28Q14 54 32 98M52 28q20 32 4 70" fill="none" stroke={line} strokeLinecap="round" strokeWidth="3" />
    </>,
  };
}

/** A glass shaker of salt or pepper. */
function shaker(main: string, dark: string, lid: string, holes: string) {
  return {
    width: 62,
    height: 104,
    art: <>
      <path d="M10 28h42l8 68q0 8-8 8H10q-8 0-8-8z" fill={COLORS.glass} />
      <path d="M7 54h48l5 42q0 8-8 8H10q-8 0-8-8z" fill={main} />
      <path d="M44 54h11l5 42q0 8-8 8H40q8 0 8-8z" fill={dark} />
      <path d="M8 30V18Q10 0 31 0t23 18v12z" fill={lid} />
      <path d="M22 12h1M31 9h1M40 12h1" fill="none" stroke={holes} strokeLinecap="round" strokeWidth="5" />
    </>,
  };
}

/** A glass jar with a screw lid. `inside` is drawn over the food: a label, or pieces of it. */
function glassJar(main: string, dark: string, lid: string, inside: ReactNode) {
  return {
    width: 96,
    height: 128,
    art: <>
      <path d="M14 20h68q10 8 10 20v74q0 14-14 14H18q-14 0-14-14V40q0-12 10-20z" fill={COLORS.glass} />
      <path d="M4 42h88v72q0 14-14 14H18q-14 0-14-14z" fill={main} />
      <path d="M78 42h14v72q0 14-14 14H64q14 0 14-14z" fill={dark} />
      {inside}
      <rect fill={lid} height="22" rx="6" width="76" x="10" y="2" />
      <path d="M26 8v10M42 8v10M58 8v10M72 8v10" fill="none" opacity=".35" stroke="#fff" strokeLinecap="round" strokeWidth="4" />
    </>,
  };
}

/** A box seen slightly from the side. `picture` is centred on its front at 41, 76. */
function groceryBox(main: string, dark: string, top: string, picture: ReactNode) {
  return {
    width: 104,
    height: 132,
    art: <>
      <path d="M4 16L20 2h80L82 16z" fill={top} />
      <path d="M4 16h78v116H4z" fill={main} />
      <path d="M82 16l18-14v114l-18 16z" fill={dark} />
      <path d="M14 30h58" fill="none" stroke={COLORS.cream} strokeLinecap="round" strokeWidth="7" />
      <circle cx="43" cy="80" fill={COLORS.cream} r="29" />
      {picture}
    </>,
  };
}

/** A round tin with a lid. `picture` is centred on its label at 48, 74. */
function bakingTin(main: string, dark: string, lid: string, picture: ReactNode) {
  return {
    width: 96,
    height: 126,
    art: <>
      <path d="M4 18v96q0 12 44 12t44-12V18z" fill={main} />
      <path d="M72 24v100q20-3 20-10V18z" fill={dark} />
      <path d="M4 46q44 11 88 0v54q-44 11-88 0z" fill={COLORS.cream} />
      <path d="M2 14v10q0 11 46 11t46-11V14z" fill={lid} />
      <ellipse cx="48" cy="14" fill="#d8ded5" rx="46" ry="12" />
      <ellipse cx="48" cy="14" fill={lid} rx="36" ry="7" />
      {picture}
    </>,
  };
}

/** A paper bag of sugar with two cubes beside it. */
function sugarBag(main: string, dark: string, sugar: string, sugarDark: string) {
  return {
    width: 148,
    height: 140,
    art: <>
      <path d="M8 18h88l4 114q0 8-8 8H12q-8 0-8-8z" fill={COLORS.cream} />
      <path d="M78 18h18l4 114q0 8-8 8H76q8 0 8-8z" fill="#e3d5bb" />
      <path d="M8 2h88v20H8z" fill={main} />
      <path d="M78 2h18v20H78z" fill={dark} />
      <path d="M6 54h92l2 50H4z" fill={main} />
      <path d="M81 54h17l2 50H83z" fill={dark} />
      <path d="M28 70q16-10 16 2t16 2M32 90h28" fill="none" stroke={COLORS.cream} strokeLinecap="round" strokeWidth="7" />
      {[[92, 108], [116, 108], [104, 76]].map(([x, y]) => (
        <g key={`${x}-${y}`} transform={`translate(${x} ${y})`}>
          <path d="M0 8h24v24H0z" fill={sugar} />
          <path d="M0 8l7-8h24l-7 8z" fill="#fff" opacity=".9" />
          <path d="M24 8l7-8v24l-7 8z" fill={sugarDark} />
        </g>
      ))}
    </>,
  };
}

/** A clear drinks bottle with a coloured drink, label and cap. */
function drinkBottle(drink: string, drinkDark: string, label: string, cap: string) {
  return {
    width: 66,
    height: 176,
    art: <>
      <path d="M22 18h22v16q18 12 18 34v94q0 14-14 14H18q-14 0-14-14V68q0-22 18-34z" fill={COLORS.glass} />
      <path d="M4 64h58v98q0 14-14 14H18q-14 0-14-14z" fill={drink} />
      <path d="M48 64h14v98q0 14-14 14H36q12 0 12-14z" fill={drinkDark} />
      <rect fill={label} height="42" width="58" x="4" y="84" />
      <path d="M14 108q9-14 19 0t19 0" fill="none" stroke={COLORS.cream} strokeLinecap="round" strokeWidth="6" />
      <rect fill={cap} height="20" rx="4" width="28" x="19" y="0" />
      <path d="M16 140v18" fill="none" opacity=".6" stroke="#fff" strokeLinecap="round" strokeWidth="6" />
    </>,
  };
}

/** The pleated paper case under a cupcake or muffin. */
function paperCase(main: string, dark: string) {
  return <>
    <path d="M12 62h88l-12 50H24z" fill={main} />
    <path d="M78 62h22l-12 50H70z" fill={dark} />
    <path d="M32 66l6 42M56 66v42M80 66l-6 42" fill="none" stroke={COLORS.cream} strokeLinecap="round" strokeWidth="4" />
  </>;
}

/** Simple shape for a gummy bear, standing on y = 0. */
const GUMMY = "M-14-62a8 8 0 0 1 11-7h6a8 8 0 0 1 11 7q5 12-3 19 14 2 12 11-2 7-11 5 1 6-1 11 9 4 7 11-2 5-8 5H-10q-6 0-8-5-2-7 7-11-2-5-1-11-9 2-11-5-2-9 12-11-8-7-3-19z";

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
    width: 88,
    height: 236,
    art: <>
      {/* A steel pouring nozzle in a stopper. */}
      <path d="M44 46V30Q44 16 60 9" fill="none" stroke="#a9b4a9" strokeLinecap="square" strokeWidth="10" />
      <path d="M41 44V30Q41 17 54 9" fill="none" stroke="#dfe5df" strokeLinecap="round" strokeWidth="3" />
      <path d="M32 42h24l-2 18H34z" fill={COLORS.ink} />
      <path d="M30 56h28v36q26 12 26 40v90q0 14-14 14H18q-14 0-14-14v-90q0-28 26-40z" fill={COLORS.glass} />
      <path d="M30 80h28v12q26 12 26 40v90q0 14-14 14H18q-14 0-14-14v-90q0-28 26-40z" fill="#f0c23e" />
      <path d="M58 92q26 12 26 40v90q0 14-14 14H56q14 0 14-14v-90q0-26-12-40z" fill="#d9a324" />
      <rect fill={COLORS.leafDark} height="10" rx="4" width="34" x="27" y="54" />
      <rect fill={COLORS.cream} height="58" width="80" x="4" y="146" />
      <path d="M26 190Q40 180 60 160" fill="none" stroke={COLORS.leafDark} strokeLinecap="round" strokeWidth="4" />
      <ellipse cx="36" cy="170" fill={COLORS.leaf} rx="7" ry="13" transform="rotate(10 36 170)" />
      <ellipse cx="54" cy="182" fill={COLORS.leafDark} rx="8" ry="12" transform="rotate(-30 54 182)" />
      <path d="M17 120q-4 6-4 14" fill="none" opacity=".7" stroke="#fff" strokeLinecap="round" strokeWidth="6" />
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
  onion: bulbOnion(COLORS.plum, "#5c223b", "#b56a88"),
  yellowOnion: bulbOnion("#dba04d", "#bd7f31", "#a3672a"),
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
      {/* Every stem runs from inside its leaf to the tie, so the leaves and stalks read as one bunch. */}
      <path d="M44 84Q58 104 64 113 60 132 50 150H106Q96 132 92 113 98 104 112 84L78 70z" fill="#b5d99c" />
      <path d="M66 90Q71 102 73 113 72 132 65 149M90 90Q85 102 83 113 84 132 91 149M78 84V149" fill="none" stroke="#86ba78" strokeLinecap="round" strokeWidth="3" />
      {[[36, 62, -38, 0], [120, 62, 38, 0], [55, 47, -17, 1], [101, 47, 17, 1], [78, 42, 0, 0]].map(([x, y, angle, light]) => (
        <g key={x} transform={`translate(${x} ${y}) rotate(${angle})`}>
          <path d="M0-40q14 4 16 16 12 8 8 22 6 14-5 24-6 10-13 17-4 7-6 7t-6-7q-7-7-13-17-11-10-5-24-4-14 8-22 2-12 16-16z" fill={light ? COLORS.leaf : COLORS.leafDark} />
          <path d="M0-24V44M0 0l10-8M0 0l-10-8M0 16l12-8M0 16l-12-8" fill="none" stroke={light ? COLORS.leafDark : COLORS.leaf} strokeLinecap="round" strokeWidth="3" />
        </g>
      ))}
      <rect fill={COLORS.tomato} height="12" rx="6" width="38" x="59" y="107" />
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
  pepper: bellPepper(COLORS.mustard, COLORS.mustardDark),
  redPepper: bellPepper(COLORS.tomato, COLORS.tomatoDark),
  greenPepper: bellPepper(COLORS.leaf, COLORS.leafDark),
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
  spice: spiceJar("#c4552d", "#9e3f1f"),
  goldSpice: spiceJar("#e3a32c", "#c07f17"),
  brownSpice: spiceJar("#8f5a38", "#6e4227"),
  paleSpice: spiceJar("#e6d3a6", "#cdb67f"),
  driedHerbs: spiceJar("#7d9a55", "#5f7a3d"),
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
  salt: shaker("#fff", "#dfe5df", "#a9b4a9", COLORS.ink),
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
    width: 158,
    height: 88,
    art: <>
      {/* A short cut piece behind two slices. */}
      <path d="M44 6h74q22 0 22 30t-22 30H44z" fill={COLORS.leafDark} />
      <path d="M60 15h54M62 28h66M62 42h60" fill="none" stroke={COLORS.leaf} strokeDasharray="20 9" strokeLinecap="round" strokeWidth="5" />
      <ellipse cx="44" cy="36" fill={COLORS.leafDark} rx="22" ry="30" />
      <ellipse cx="44" cy="36" fill="#dcebc4" rx="17" ry="25" />
      <path d="M44 22v5M44 45v5M35 36h3M50 36h3" fill="none" stroke="#9cc07f" strokeLinecap="round" strokeWidth="4" />
      {[[84, 56], [126, 60]].map(([x, y], index) => (
        <g key={x} transform={`translate(${x} ${y}) scale(${index ? 0.9 : 1})`}>
          <circle fill={COLORS.leafDark} r="31" />
          <circle fill="#dcebc4" r="26" />
          <circle fill="#c8e0a8" r="15" />
          {[0, 60, 120, 180, 240, 300].map((angle) => <ellipse cy="-10" fill="#fffdf0" key={angle} rx="2.5" ry="5" transform={`rotate(${angle})`} />)}
        </g>
      ))}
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
    width: 164,
    height: 104,
    art: <>
      {/* A peanut in its shell, an almond and a hazelnut. */}
      <g transform="translate(48 55) rotate(14)">
        <path d="M0-52q26 0 26 27 0 13-7 21 11 9 11 25 0 29-30 29t-30-29q0-16 11-25-7-8-7-21 0-27 26-27z" fill="#e3b573" />
        <path d="M8-51q18 4 18 26 0 13-7 21 11 9 11 25 0 29-30 29-6 0-11-2 28-4 27-28 0-14-9-24 9-10 9-22 0-15-8-25z" fill="#c48d4b" />
        <path d="M-13-34v9M0-38v9M-10-15v6M3-17v8M-17 14v10M-4 8v11M-11 34v8M4 30v9" fill="none" stroke="#a9713a" strokeLinecap="round" strokeWidth="4" />
      </g>
      <g transform="translate(99 50) rotate(10)">
        <path d="M0-44q32 26 27 62Q20 46 0 46T-27 18Q-32-18 0-44z" fill="#b5683a" />
        <path d="M0-44q32 26 27 62Q20 46 0 46 22 10 0-44z" fill="#8f4f2a" />
        <path d="M-11-10q-6 16-2 34M1-22q4 28 1 52" fill="none" stroke="#dd9f6c" strokeLinecap="round" strokeWidth="4" />
      </g>
      <circle cx="138" cy="79" fill="#8a4c28" r="25" />
      <path d="M113 78q-1-24 25-29 26 5 25 29-25-16-50 0z" fill="#e0b070" />
      <path d="M122 88q3 7 9 9" fill="none" stroke="#c98a5c" strokeLinecap="round" strokeWidth="5" />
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
  soda: {
    width: 78,
    height: 132,
    art: <>
      <path d="M14 4h50l10 16v94l-8 18H12l-8-18V20z" fill={COLORS.tomato} />
      <path d="M50 4h14l10 16v94l-8 18H48l8-18V20z" fill={COLORS.tomatoDark} />
      <path d="M4 82q18-34 36-18t34-20v24q-16 34-34 20T4 106z" fill={COLORS.cream} />
      <path d="M12 0h54v8H12zM10 126h58l-2 6H12z" fill="#b4beb3" />
      <path d="M15 28v18" fill="none" opacity=".45" stroke="#fff" strokeLinecap="round" strokeWidth="6" />
    </>,
  },
  water: drinkBottle("#bfe0ea", "#9ccbd9", "#3f7fa8", "#2f6488"),
  sportsDrink: drinkBottle("#f0913a", "#d97423", COLORS.leafDark, COLORS.ink),
  juice: {
    width: 100,
    height: 164,
    art: <>
      <path d="M4 50h64v114H4z" fill="#f0913a" />
      <path d="M68 50h28v114H68z" fill="#d97423" />
      <path d="M4 50l14-34h64L68 50z" fill={COLORS.cream} />
      <path d="M68 50l14-34 14 34z" fill="#e3d5bb" />
      <rect fill={COLORS.cream} height="16" rx="2" width="68" x="16" y="4" />
      <circle cx="42" cy="32" fill={COLORS.leafDark} r="9" />
      <circle cx="36" cy="106" fill={COLORS.cream} r="26" />
      {[0, 60, 120, 180, 240, 300].map((angle) => (
        <path d="M36 102l-8-16q8-6 16 0z" fill={COLORS.mustard} key={angle} transform={`rotate(${angle} 36 106)`} />
      ))}
    </>,
  },
  wine: {
    width: 64,
    height: 216,
    art: <>
      <path d="M22 20h20v52q18 12 18 34v98q0 12-12 12H16q-12 0-12-12v-98q0-22 18-34z" fill="#2f5a3f" />
      <path d="M42 72q18 12 18 34v98q0 12-12 12H36q12 0 12-12v-98q0-22-12-34z" fill="#21432e" />
      <path d="M20 4q0-4 4-4h16q4 0 4 4v42H20z" fill={COLORS.plum} />
      <rect fill={COLORS.cream} height="56" width="56" x="4" y="124" />
      {[[24, 142], [34, 142], [44, 142], [29, 151], [39, 151], [34, 160]].map(([x, y]) => <circle cx={x} cy={y} fill={COLORS.plum} key={`${x}-${y}`} r="6" />)}
      <path d="M34 136q2-6 9-7" fill="none" stroke={COLORS.leafDark} strokeLinecap="round" strokeWidth="4" />
    </>,
  },
  beer: {
    width: 124,
    height: 136,
    art: <>
      <path d="M90 56h12q16 0 16 16v24q0 16-16 16H90" fill="none" stroke="#b9d3c4" strokeWidth="11" />
      <path d="M8 34h84v88q0 14-14 14H22q-14 0-14-14z" fill={COLORS.mustard} />
      <path d="M74 34h18v88q0 14-14 14H60q14 0 14-14z" fill={COLORS.mustardDark} />
      <path d="M28 66v48M50 66v48M72 66v48" fill="none" stroke="#f8d078" strokeLinecap="round" strokeWidth="7" />
      <path d="M8 46Q-2 40 4 28 6 14 22 16 30 0 48 6 66-2 76 14 94 12 96 28 100 42 90 46 82 54 74 46 64 58 54 46 44 56 34 46 30 66 22 60 18 56 20 46z" fill={COLORS.cream} />
    </>,
  },
  spirits: {
    width: 96,
    height: 166,
    art: <>
      <path d="M36 26h24v28q32 4 32 28v72q0 12-12 12H16q-12 0-12-12V82q0-24 32-28z" fill={COLORS.glass} />
      <path d="M4 88h88v66q0 12-12 12H16q-12 0-12-12z" fill="#c4752f" />
      <path d="M74 88h18v66q0 12-12 12H62q12 0 12-12z" fill="#a0591f" />
      <path d="M16 100h64v44H16z" fill={COLORS.cream} />
      <path d="M48 106l5 10 11 1-8 8 2 11-10-5-10 5 2-11-8-8 11-1z" fill={COLORS.mustardDark} />
      <rect fill="#6b4a2f" height="28" rx="5" width="32" x="32" y="0" />
    </>,
  },
  tea: {
    width: 138,
    height: 104,
    art: <>
      <path d="M12 28L26 8h84l14 20z" fill={COLORS.leaf} />
      <path d="M12 28h84v76H12z" fill={COLORS.leafDark} />
      <path d="M96 28h28v76H96z" fill="#2f6238" />
      <circle cx="42" cy="66" fill={COLORS.cream} r="22" />
      <path d="M31 77q-2-22 22-22 2 22-22 22z" fill={COLORS.leaf} />
      <path d="M31 77l14-14" fill="none" stroke={COLORS.leafDark} strokeLinecap="round" strokeWidth="3" />
      <path d="M78 26q-4 14 4 26" fill="none" stroke={COLORS.cream} strokeWidth="3" />
      <path d="M70 58l12-8 12 8v32H70z" fill="#efe2c8" />
      <path d="M75 74h14v11H75z" fill="#a9643a" />
    </>,
  },
  smoothie: {
    width: 92,
    height: 164,
    art: <>
      <path d="M50 52L62 6h18" fill="none" stroke={COLORS.leafDark} strokeLinecap="round" strokeLinejoin="round" strokeWidth="8" />
      <path d="M12 58q0-32 34-32t34 32z" fill={COLORS.glass} />
      <path d="M10 62h72l-10 94q-1 8-9 8H29q-8 0-9-8z" fill="#e58aa0" />
      <path d="M64 62h18l-10 94q-1 8-9 8H47q8 0 9-8z" fill="#cc6a84" />
      <path d="M26 82l5 52" fill="none" stroke="#f7c3cf" strokeLinecap="round" strokeWidth="7" />
      <rect fill={COLORS.cream} height="13" rx="6" width="84" x="4" y="54" />
    </>,
  },
  iceCream: {
    width: 96,
    height: 158,
    art: <>
      <path d="M12 74h72l-36 84z" fill="#e0a458" />
      <path d="M62 74h22l-36 84z" fill="#c98645" />
      <path d="M28 78l34 46M50 78l22 28M68 78l-34 46M46 78l-22 28" fill="none" stroke="#a9643a" strokeLinecap="round" strokeWidth="3" />
      <circle cx="48" cy="38" fill="#f3b7c0" r="36" />
      <path d="M66 7a36 36 0 0 1-26 66q34-14 26-66z" fill="#e08c9c" />
      <path d="M8 66q-4 16 10 16 8 0 10-6 6 14 18 10 8-2 10-8 6 8 16 6 20-2 16-18-40-14-80 0z" fill="#f3b7c0" />
      <circle cx="48" cy="9" fill={COLORS.tomato} r="9" />
      <path d="M26 32q4-10 12-13" fill="none" stroke="#fff" strokeLinecap="round" strokeWidth="6" />
    </>,
  },
  popsicle: {
    width: 70,
    height: 150,
    art: <>
      <rect fill="#e0b77a" height="50" rx="7" width="16" x="27" y="100" />
      <path d="M4 36Q4 0 35 0t31 36v66q0 8-8 8H12q-8 0-8-8z" fill={COLORS.tomato} />
      <path d="M4 40h62v34H4z" fill={COLORS.cream} />
      <path d="M4 74h62v28q0 8-8 8H12q-8 0-8-8z" fill="#51659f" />
      <path d="M24 28v58M46 28v58" fill="none" opacity=".18" stroke={COLORS.ink} strokeLinecap="round" strokeWidth="8" />
    </>,
  },
  cake: {
    width: 148,
    height: 112,
    art: <>
      <path d="M6 48L104 14q34 8 38 34z" fill={COLORS.cream} />
      <path d="M6 48h136v64H6z" fill="#e9b76b" />
      <path d="M6 48h136v14q-10 14-20 0-10 16-22 0-12 14-22 0-12 16-24 0-12 12-22 0-12 12-26 0z" fill={COLORS.cream} />
      <path d="M6 80h136v11H6z" fill={COLORS.tomato} />
      <path d="M102 34q-20-10-18-22 6-8 18-2 12-6 18 2 2 12-18 22z" fill={COLORS.tomato} />
      <path d="M102 12l-12-5 9-1 3-6 3 6 9 1z" fill={COLORS.leafDark} />
    </>,
  },
  cupcake: {
    width: 112,
    height: 126,
    art: <>
      <g transform="translate(0 14)">{paperCase("#3f8d8a", "#2c6b6a")}</g>
      <path d="M10 82Q-2 60 20 54 18 36 38 34 40 14 58 10q-2 12 10 18 14 8 8 20 18 2 16 14 20 4 10 20z" fill="#f3b7c0" />
      <path d="M58 10q-2 12 10 18 14 8 8 20 18 2 16 14 20 4 10 20H74q10-14-4-22 6-14-8-22-8-6-4-28z" fill="#e08c9c" />
      <circle cx="57" cy="10" fill={COLORS.tomato} r="10" />
      <path d="M30 66l6 3M46 48l5-3M54 70l6-2M78 72l5 2" fill="none" stroke={COLORS.mustard} strokeLinecap="round" strokeWidth="5" />
    </>,
  },
  muffin: {
    width: 112,
    height: 112,
    art: <>
      {paperCase(COLORS.mustard, COLORS.mustardDark)}
      <path d="M8 68Q-6 44 16 32 24 4 56 4t40 28q22 12 8 36-48 10-96 0z" fill="#cd8f4e" />
      <path d="M74 7q16 6 22 25 22 12 8 36-14 3-30 4 26-26 0-65z" fill="#b07236" />
      <path d="M34 34h1M56 22h1M52 48h1M76 40h1M26 54h1M84 58h1" fill="none" stroke="#3a4a80" strokeLinecap="round" strokeWidth="12" />
    </>,
  },
  pie: {
    width: 176,
    height: 88,
    art: <>
      <path d="M14 48h148l-16 34q-3 6-10 6H40q-7 0-10-6z" fill="#b4beb3" />
      <path d="M130 48h32l-16 34q-3 6-10 6h-26q8 0 11-6z" fill="#94a195" />
      <path d="M12 46Q26 6 88 6t76 40z" fill="#e0a458" />
      <path d="M112 8q42 8 52 38h-34q-2-24-18-38z" fill="#c98645" />
      <path d="M88 16v14M62 22l6 12M114 22l-6 12" fill="none" stroke="#8f4f27" strokeLinecap="round" strokeWidth="6" />
      {[14, 35, 56, 77, 98, 119, 140, 161].map((x) => <circle cx={x} cy="48" fill="#eebd74" key={x} r="12" />)}
    </>,
  },
  donut: {
    width: 128,
    height: 122,
    art: <>
      <circle cx="64" cy="62" fill="none" r="41" stroke="#d99a52" strokeWidth="38" />
      <path d="M64 6q30-2 46 20 18 26 4 50-8 14-20 8-8 18-24 12-12 12-26 0-18 4-22-14-18-6-14-26Q14 8 64 6zm0 34a21 21 0 1 0 1 0z" fill="#e58aa0" fillRule="evenodd" />
      <path d="M36 32l7-5M66 20l8 3M94 38l3 8M26 58l2 8M100 66l-6 6M42 84l7 4M72 90l8-3" fill="none" stroke={COLORS.cream} strokeLinecap="round" strokeWidth="6" />
      <path d="M52 24l3 5M84 28l6 1M34 74l5-4M88 80l2-6" fill="none" stroke={COLORS.mustard} strokeLinecap="round" strokeWidth="6" />
    </>,
  },
  brownie: {
    width: 136,
    height: 92,
    art: <>
      <path d="M4 34L34 8h98l-28 26z" fill="#8a5a3c" />
      <path d="M4 34h100v58H4z" fill="#5a3426" />
      <path d="M104 34l28-26v56l-28 28z" fill="#432920" />
      <path d="M36 22l14-5M66 25l10-8M92 18l12-3M58 14l6-2" fill="none" stroke="#c98f63" strokeLinecap="round" strokeWidth="5" />
      <path d="M22 54h1M48 70h1M78 52h1M86 76h1M28 78h1" fill="none" stroke="#8a5a3c" strokeLinecap="round" strokeWidth="11" />
    </>,
  },
  croissant: {
    width: 168,
    height: 94,
    art: <>
      <path d="M6 88Q-6 50 30 28l26 38q-22 6-26 24-12 8-24-2z" fill="#c57a3c" />
      <path d="M162 88q12-38-24-60l-26 38q22 6 26 24 12 8 24-2z" fill="#a9592c" />
      <path d="M24 32Q38 12 62 8l12 54q-14 0-24 8z" fill="#d99a52" />
      <path d="M144 32Q130 12 106 8L94 62q14 0 24 8z" fill="#c57a3c" />
      <path d="M58 9q26-10 52 0L98 66q-14-6-28 0z" fill="#e9b76b" />
      <path d="M76 18l2 30M46 24l8 24M22 50l12 14" fill="none" stroke="#f7d79c" strokeLinecap="round" strokeWidth="5" />
    </>,
  },
  candy: {
    width: 156,
    height: 78,
    art: <>
      <path d="M46 40L6 12q10 12 4 24-8 12 2 32z" fill={COLORS.mustard} />
      <path d="M110 40l40-28q-10 12-4 24 8 12-2 32z" fill={COLORS.mustardDark} />
      <circle cx="78" cy="40" fill={COLORS.tomato} r="38" />
      <path d="M78 40Q70 16 86 3q16 4 24 17-22 0-32 20zM78 40q24-6 38 8-4 16-16 24-6-20-22-32zM78 40q12 22-2 38-18-2-28-14 20-4 30-24zM78 40q-22 8-38-4 2-18 16-27 6 20 22 31z" fill={COLORS.cream} />
    </>,
  },
  gummies: {
    width: 158,
    height: 88,
    art: <>
      {([[30, 0.94, "#6aa861", "#43804a"], [128, 0.94, "#f2b63d", "#d99524"], [79, 1.22, "#dc5232", "#b83c22"]] as const).map(([x, scale, main, dark]) => (
        <g key={x} transform={`translate(${x} 88) scale(${scale})`}>
          <path d={GUMMY} fill={main} />
          <ellipse cx="0" cy="-26" fill={dark} rx="9" ry="12" />
          <path d="M-5-54h.1M5-54h.1" fill="none" stroke={COLORS.ink} strokeLinecap="round" strokeWidth="4" />
          <path d="M-3-47h6" fill="none" stroke={dark} strokeLinecap="round" strokeWidth="4" />
        </g>
      ))}
    </>,
  },
  marshmallows: {
    width: 148,
    height: 98,
    art: <>
      {[[46, 6, 0], [4, 48, 1], [82, 48, 0]].map(([x, y, pink]) => (
        <g key={x} transform={`translate(${x} ${y})`}>
          <path d="M0 10h60v28q0 12-30 12T0 38z" fill={pink ? "#f3b7c0" : COLORS.cream} />
          <path d="M44 14l16-4v28q0 8-16 11z" fill={pink ? "#e08c9c" : "#e3d5bb"} />
          <ellipse cx="30" cy="10" fill={pink ? "#fbdbe0" : "#fffaf0"} rx="30" ry="10" />
        </g>
      ))}
    </>,
  },
  pudding: {
    width: 140,
    height: 96,
    art: <>
      <ellipse cx="70" cy="87" fill={COLORS.cream} rx="70" ry="9" />
      <path d="M36 18h68l18 62q-52 14-104 0z" fill="#f6d06c" />
      <path d="M84 18h20l18 62q-16 5-34 6 8-34-4-68z" fill="#dfae3f" />
      <path d="M36 18h68l8 26q-8 12-16 0-8 18-18 2-8 12-16 0-10 16-18-2-8 8-16 0z" fill="#8f4f27" />
      <ellipse cx="70" cy="17" fill="#b5693a" rx="35" ry="10" />
    </>,
  },
  popcorn: {
    width: 116,
    height: 148,
    art: <>
      {[[22, 46, 17], [94, 46, 17], [40, 26, 18], [76, 26, 18], [58, 16, 16], [58, 44, 22]].map(([x, y, r], index) => (
        <circle cx={x} cy={y} fill={index % 2 ? "#fbe6a4" : COLORS.cream} key={`${x}-${y}`} r={r} />
      ))}
      <path d="M34 26q6 6 12 0M70 30q6 6 12 0M52 14q6 5 12 0M50 40q8 7 16 0M20 44q4 4 9 0M88 44q5 4 9 0" fill="none" stroke={COLORS.mustard} strokeLinecap="round" strokeWidth="5" />
      <path d="M6 54h104l-14 94H20z" fill={COLORS.cream} />
      <path d="M6 54h20l8 94H20zM46 54h24l-4 94H50zM90 54h20l-14 94H82z" fill={COLORS.tomato} />
      <path d="M90 54h20l-14 94H82z" fill={COLORS.tomatoDark} />
    </>,
  },
  granolaBar: {
    width: 156,
    height: 76,
    art: <>
      <path d="M58 10h88q8 0 8 8v50q0 8-8 8H58z" fill="#c98645" />
      <path d="M58 62h96v6q0 8-8 8H58z" fill="#a9643a" />
      <path d="M96 26l8 4M124 22l8-3M112 46l8 3M138 42l6 5M92 50l6-4" fill="none" stroke="#f3dcae" strokeLinecap="round" strokeWidth="8" />
      <path d="M112 30h1M142 28h1M102 60h1M130 58h1" fill="none" stroke="#5a3426" strokeLinecap="round" strokeWidth="9" />
      <path d="M2 4l8 6 8-6h60l-7 9 9 9-9 9 9 9-9 9 9 9-9 9 7 9H18l-8-6-8 6z" fill={COLORS.leafDark} />
      <path d="M22 26h32v28H22z" fill={COLORS.cream} />
      <path d="M31 48q-2-16 14-16 2 16-14 16z" fill={COLORS.leaf} />
    </>,
  },
  riceCakes: {
    width: 132,
    height: 92,
    art: <>
      {[70, 47, 24].map((y, index) => (
        <g key={y} transform={`translate(${index % 2 ? 6 : 0} ${y - 24})`}>
          <path d="M2 20h122v14q0 12-61 12T2 34z" fill="#e3d0a6" />
          <path d="M14 36h1M32 40h1M52 41h1M74 41h1M94 39h1M112 35h1" fill="none" stroke={COLORS.cream} strokeLinecap="round" strokeWidth="8" />
          <ellipse cx="63" cy="20" fill={COLORS.cream} rx="61" ry="16" />
        </g>
      ))}
      <path d="M26 18h1M46 12h1M68 10h1M92 14h1M38 26h1M60 22h1M82 25h1M106 22h1" fill="none" stroke="#e3d0a6" strokeLinecap="round" strokeWidth="8" />
    </>,
  },
  jerky: {
    width: 140,
    height: 96,
    art: <>
      <path d="M8 30q30-20 58-10t62-8q12 14 2 26-30 14-58 6T14 54Q2 44 8 30z" fill="#7d3526" />
      <path d="M12 66q34-16 62-6t56-10q12 16 0 32-28 18-58 10t-58 4q-14-14-2-30z" fill="#9c4a34" />
      <path d="M28 34q20-8 38-2M88 34q14 2 26-6M30 76q18-8 36 0M86 78q16 2 30-6" fill="none" stroke="#c97a5a" strokeLinecap="round" strokeWidth="5" />
    </>,
  },
  raisins: {
    width: 118,
    height: 112,
    art: <>
      <path d="M6 14L20 0h58L64 14z" fill={COLORS.cream} />
      <path d="M6 14h58v98H6z" fill={COLORS.tomato} />
      <path d="M64 14L78 0v98l-14 14z" fill={COLORS.tomatoDark} />
      <circle cx="35" cy="58" fill={COLORS.mustard} r="23" />
      {[[29, 52], [41, 52], [35, 63]].map(([x, y]) => <circle cx={x} cy={y} fill={COLORS.plum} key={x} r="7" />)}
      {[[84, 104, 10], [104, 103, -15], [94, 91, 25]].map(([x, y, angle]) => (
        <g key={x} transform={`translate(${x} ${y}) rotate(${angle})`}>
          <ellipse fill="#4d2238" rx="11" ry="8" />
          <path d="M-5-1q5-4 10 0" fill="none" stroke="#94546f" strokeLinecap="round" strokeWidth="3" />
        </g>
      ))}
    </>,
  },
  cereal: {
    width: 116,
    height: 156,
    art: <>
      <path d="M4 14L20 0h92L92 14z" fill="#7fb2a5" />
      <path d="M4 14h88v142H4z" fill="#3f8d8a" />
      <path d="M92 14l20-14v142l-20 14z" fill="#2c6b6a" />
      <path d="M18 34h60M28 50h40" fill="none" stroke={COLORS.cream} strokeLinecap="round" strokeWidth="9" />
      {[[32, 88], [48, 80], [64, 88], [40, 98], [56, 98]].map(([x, y], index) => (
        <circle cx={x} cy={y} fill="none" key={x} r="7" stroke={index % 2 ? COLORS.tomato : COLORS.mustard} strokeWidth="6" />
      ))}
      <path d="M14 102h68q-2 28-22 36H36q-20-8-22-36z" fill={COLORS.cream} />
    </>,
  },
  pizza: {
    width: 148,
    height: 128,
    art: <>
      <path d="M12 26Q74-6 136 26L78 124q-4 6-8 0z" fill="#f8d078" />
      <path d="M108 16q14 4 28 10L78 124q-2 4-4 3 30-60 34-111z" fill={COLORS.mustard} />
      <path d="M12 28Q74-4 136 28" fill="none" stroke="#c98645" strokeLinecap="round" strokeWidth="22" />
      {[[56, 48, 13], [94, 52, 13], [73, 84, 12]].map(([x, y, r]) => <circle cx={x} cy={y} fill={COLORS.tomato} key={x} r={r} />)}
      <path d="M72 62q10-10 14 4-10 6-14-4zM52 72q2-8 10-4-2 8-10 4z" fill={COLORS.leafDark} />
    </>,
  },
  fries: {
    width: 108,
    height: 140,
    art: <>
      {[[12, 26, -9], [26, 8, -5], [40, 18, -2], [54, 2, 1], [68, 14, 3], [80, 6, 7], [90, 28, 10]].map(([x, y, angle], index) => (
        <rect fill={index % 2 ? COLORS.mustardDark : COLORS.mustard} height="84" key={x} rx="3" transform={`rotate(${angle} ${x} 90)`} width="13" x={x - 4} y={y} />
      ))}
      <path d="M4 52q50 34 100 0l-12 82q-1 6-8 6H24q-7 0-8-6z" fill={COLORS.tomato} />
      <path d="M78 64q14-4 26-12l-12 82q-1 6-8 6H68q8-36 10-76z" fill={COLORS.tomatoDark} />
      <circle cx="48" cy="104" fill={COLORS.cream} r="16" />
    </>,
  },
  waffles: {
    width: 148,
    height: 112,
    art: <>
      <ellipse cx="74" cy="103" fill={COLORS.cream} rx="74" ry="9" />
      <rect fill="#c98645" height="88" rx="16" width="104" x="22" y="14" />
      <rect fill="#e0a458" height="88" rx="16" width="104" x="22" y="8" />
      {[18, 46, 74].flatMap((y) => [32, 63, 94].map((x) => <rect fill="#b5743a" height="20" key={`${x}-${y}`} rx="4" width="22" x={x} y={y} />))}
      <path d="M58 32q18-8 34 0 14 4 8 16-4 6-4 18-6 8-10-2-2-10-10-8-4 22-12 14-2-14-10-20-6-12 4-18z" fill="#8f4f27" />
      <path d="M62 30l14-8 16 8-14 9z" fill="#fbe6a4" />
      <path d="M62 30l16 9v9l-16-9zM78 39l14-9v9l-14 9z" fill="#f6d06c" />
    </>,
  },
  pancakes: {
    width: 160,
    height: 104,
    art: <>
      <ellipse cx="80" cy="95" fill={COLORS.cream} rx="80" ry="9" />
      {[80, 62, 44].map((y, index) => (
        <g key={y}>
          <path d={`M18 ${y - 10}h124v8q0 14-62 14T18 ${y - 2}z`} fill="#f3dcae" />
          <ellipse cx="80" cy={y - 10} fill={index === 1 ? "#c98645" : "#d99a52"} rx="62" ry="14" />
        </g>
      ))}
      <path d="M46 32q34-12 68 0 10 4 6 14-2 18-10 16-6-2-6-14-24 4-32 2-2 26-10 24-8 0-8-26-14-8-8-16z" fill="#8f4f27" />
      <path d="M64 26l16-9 18 9-16 10z" fill="#fbe6a4" />
      <path d="M64 26l18 10v10L64 36zM82 36l16-10v10L82 46z" fill="#f6d06c" />
    </>,
  },
  bagel: {
    width: 136,
    height: 92,
    art: <>
      <ellipse cx="68" cy="50" fill="#a9643a" rx="66" ry="42" />
      <ellipse cx="68" cy="42" fill="#d99a52" rx="66" ry="38" />
      <ellipse cx="68" cy="40" fill="#8f4f27" rx="21" ry="11" />
      <path d="M48 44q20 14 40 0-4 10-20 10T48 44z" fill="#e9b76b" />
      <path d="M28 30l4 3M48 18l5-2M76 14l5 2M102 24l4 3M22 48l5-1M36 62l4 3M66 68l5-1M96 62l5-3M112 44l4 2" fill="none" stroke={COLORS.cream} strokeLinecap="round" strokeWidth="6" />
    </>,
  },
  watermelon: {
    width: 164,
    height: 88,
    art: <>
      <path d="M2 6h160q0 82-80 82T2 6z" fill={COLORS.leafDark} />
      <path d="M12 6h140q0 70-70 70T12 6z" fill={COLORS.mint} />
      <path d="M20 6h124q0 60-62 60T20 6z" fill={COLORS.tomato} />
      <path d="M44 20v5M66 34v5M82 16v5M98 36v5M120 20v5M82 50v4" fill="none" stroke={COLORS.ink} strokeLinecap="round" strokeWidth="6" />
    </>,
  },
  pineapple: {
    width: 92,
    height: 182,
    art: <>
      <path d="M46 78Q12 62 8 34q18 6 26 20Q24 26 46 0q22 26 12 54 8-14 26-20-4 28-38 44z" fill={COLORS.leafDark} />
      <path d="M46 78Q28 48 46 18q18 30 0 60z" fill={COLORS.leaf} />
      <path d="M46 68q42 0 42 56 0 58-42 58T4 124q0-56 42-56z" fill={COLORS.mustard} />
      <path d="M62 71q26 10 26 53 0 58-42 58 26-14 26-58 0-36-10-53z" fill={COLORS.mustardDark} />
      <path d="M8 104l58 70M18 82l64 76M42 70l44 52M84 104l-58 70M74 82l-64 76M50 70L6 122" fill="none" stroke="#a9643a" strokeLinecap="round" strokeWidth="3" />
    </>,
  },
  pepperShaker: shaker("#3b3430", "#26211f", "#a9b4a9", COLORS.ink),
  cinnamonSticks: {
    width: 164,
    height: 86,
    art: <>
      {[[14, 0], [4, 29], [12, 58]].map(([x, y]) => (
        <g key={y} transform={`translate(${x} ${y})`}>
          <rect fill="#b06a3c" height="28" rx="14" width="146" />
          <path d="M14 28q-10 0-13-9h142q-3 9-12 9z" fill="#8a4c28" />
          <circle cx="132" cy="14" fill="#d99a66" r="14" />
          <path d="M132 14q5-5 6 1-2 8-9 5-6-5-1-11 6-5 11-1" fill="none" stroke="#8a4c28" strokeLinecap="round" strokeWidth="3.5" />
        </g>
      ))}
      <path d="M62 0h14v86H62z" fill={COLORS.cream} />
      <path d="M70 0h6v86h-6z" fill="#ead3bd" />
    </>,
  },
  seeds: {
    width: 138,
    height: 96,
    art: <>
      <path d="M14 46Q34 6 69 6t55 40z" fill="#c99a5b" />
      {[[40, 34, 30], [58, 20, -20], [78, 18, 35], [96, 34, -30], [66, 36, 10], [84, 38, 60], [50, 42, -50], [108, 42, 20], [30, 44, -20]].map(([x, y, angle], index) => (
        <ellipse cx={x} cy={y} fill={index % 2 ? "#7a4b28" : "#f6e3bd"} key={x} rx="4" ry="7" transform={`rotate(${angle} ${x} ${y})`} />
      ))}
      <path d="M4 44h130q-2 52-52 52H56Q6 96 4 44z" fill="#4c8f8a" />
      <path d="M110 44h24q-2 52-52 52H64q44-8 46-52z" fill="#37726e" />
      <path d="M22 58q4 18 18 26" fill="none" opacity=".5" stroke="#fff" strokeLinecap="round" strokeWidth="5" />
    </>,
  },
  greenOnions: {
    width: 112,
    height: 186,
    art: <>
      {[[30, 12, 6], [46, 38, 0], [62, 70, 0], [80, 100, 8]].map(([x, top, y], index) => (
        <g key={x}>
          <path d={`M${x} 120Q${x} 60 ${top} ${y + 6}`} fill="none" stroke={index % 2 ? COLORS.leaf : COLORS.leafDark} strokeLinecap="round" strokeWidth="13" />
          <path d={`M${x} 112v50`} fill="none" stroke="#dcebc4" strokeLinecap="round" strokeWidth="13" />
          <ellipse cx={x} cy="166" fill={COLORS.cream} rx="10" ry="12" />
          <path d={`M${x - 4} 177l-2 7M${x} 178v7M${x + 4} 177l2 7`} fill="none" stroke="#d9c3a0" strokeLinecap="round" strokeWidth="2.5" />
        </g>
      ))}
      <rect fill={COLORS.tomato} height="12" rx="6" width="72" x="19" y="116" />
    </>,
  },
  celery: {
    width: 116,
    height: 186,
    art: <>
      {[[18, 34, 15], [58, 18, 18], [98, 34, 15]].map(([x, y, r]) => (
        <g key={x}>
          <circle cx={x - r * 0.7} cy={y + 8} fill={COLORS.leafDark} r={r * 0.75} />
          <circle cx={x + r * 0.7} cy={y + 8} fill={COLORS.leafDark} r={r * 0.75} />
          <circle cx={x} cy={y} fill={COLORS.leaf} r={r} />
        </g>
      ))}
      <path d="M10 46h18q2 40 20 70v70H38q-16 0-18-22Q20 90 10 46z" fill="#9ccb7c" />
      <path d="M106 46H88q-2 40-20 70v70h10q16 0 18-22 0-74 10-118z" fill="#7fb466" />
      <path d="M48 36h20l10 150H38z" fill="#b5d99c" />
      <path d="M53 56l-5 118M63 56l5 118M21 62q4 50 10 104M95 62q-4 50-10 104" fill="none" stroke="#6fa658" strokeLinecap="round" strokeWidth="3" />
    </>,
  },
  asparagus: {
    width: 112,
    height: 178,
    art: <>
      {[[20, 24, 30, 0], [92, 24, 82, 0], [38, 10, 43, 1], [74, 10, 69, 1], [56, 2, 56, 0]].map(([top, y, bottom, light]) => (
        <g key={top}>
          <path d={`M${top} ${y + 26}L${bottom} 171`} fill="none" stroke={light ? "#8fc274" : COLORS.leaf} strokeLinecap="round" strokeWidth="14" />
          <path d={`M${top} ${y}q14 18 9 36-9 10-18 0-5-18 9-36z`} fill={light ? COLORS.leaf : COLORS.leafDark} />
          <path d={`M${top - 1} ${y + 54}l6 9M${top + (bottom - top) * 0.45 + 1} ${y + 78}l-6 9`} fill="none" stroke={COLORS.leafDark} strokeLinecap="round" strokeWidth="4" />
        </g>
      ))}
      <rect fill={COLORS.tomato} height="13" rx="6" width="70" x="21" y="122" />
    </>,
  },
  cabbage: {
    width: 138,
    height: 118,
    art: <>
      <path d="M22 30Q-8 62 10 96q22 26 60 22h8q38 4 52-22 16-34-14-66z" fill={COLORS.leafDark} />
      <circle cx="69" cy="58" fill="#a9d48e" r="56" />
      <path d="M69 2q56 6 56 58 0 40-34 52 20-60-22-110z" fill="#86ba78" />
      <path d="M10 62q26 2 40 54-30-2-40-20-6-16 0-34z" fill={COLORS.leaf} />
      <path d="M69 114Q66 70 62 20M67 82Q48 70 36 48M67 72q20-10 30-34M65 48Q54 40 50 28" fill="none" stroke="#dcefcb" strokeLinecap="round" strokeWidth="4.5" />
    </>,
  },
  beets: {
    width: 128,
    height: 176,
    art: <>
      <path d="M62 94Q50 60 34 46M64 94V44M66 94q12-34 28-48" fill="none" stroke="#b03a5e" strokeLinecap="round" strokeWidth="8" />
      {[[30, 34, -34, 0], [98, 34, 34, 0], [64, 32, 0, 1]].map(([x, y, angle, light]) => (
        <g key={x} transform={`translate(${x} ${y}) rotate(${angle})`}>
          <path d="M0-32q22 14 18 38-4 20-18 24-14-4-18-24-4-24 18-38z" fill={light ? COLORS.leaf : COLORS.leafDark} />
          <path d="M0-16V28M0 2l8-8M0 2l-8-8M0 16l9-8M0 16l-9-8" fill="none" stroke="#c9566f" strokeLinecap="round" strokeWidth="3" />
        </g>
      ))}
      <path d="M64 84q46-4 48 34 0 32-38 42-6 4-10 16-4-12-10-16-38-10-38-42 2-38 48-34z" fill="#8c2749" />
      <path d="M84 87q28 6 28 31 0 32-38 42-6 4-10 16-2-6-4-9 42-26 24-80z" fill="#6b1b37" />
      <path d="M30 108q-4 14 4 26" fill="none" stroke="#c4708c" strokeLinecap="round" strokeWidth="6" />
    </>,
  },
  radishes: {
    width: 138,
    height: 138,
    art: <>
      <path d="M46 72Q40 40 24 24M48 72Q52 36 50 14M92 76q-2-34 10-50M94 76q12-26 28-34" fill="none" stroke={COLORS.leaf} strokeLinecap="round" strokeWidth="7" />
      {[[22, 24, -30, 0], [52, 20, 4, 1], [102, 26, 14, 0], [122, 44, 44, 1]].map(([x, y, angle, light]) => (
        <path d="M0-20q16 8 12 24-4 14-12 18-8-4-12-18-4-16 12-24z" fill={light ? COLORS.leaf : COLORS.leafDark} key={x} transform={`translate(${x} ${y}) rotate(${angle})`} />
      ))}
      {[[44, 96], [98, 100]].map(([x, y]) => (
        <g key={x} transform={`translate(${x} ${y})`}>
          <path d="M0-32q32 0 32 28 0 24-26 32-4 2-6 10-2-8-6-10-26-8-26-32 0-28 32-28z" fill="#d83a5e" />
          <path d="M14-29q18 6 18 25 0 24-26 32 16-26 8-57z" fill="#b02748" />
          <path d="M-20 18Q0 30 20 18 14 26 6 28 2 30 0 38-2 30-6 28-14 26-20 18z" fill={COLORS.cream} />
          <path d="M-20-10q0 8 3 13" fill="none" opacity=".55" stroke="#fff" strokeLinecap="round" strokeWidth="5" />
        </g>
      ))}
    </>,
  },
  zucchini: {
    width: 180,
    height: 92,
    art: <>
      {/* One whole, and one halved lengthwise to show the seeds. */}
      <path d="M150 12h20v18h-20z" fill="#a9cf8f" />
      <path d="M14 6Q84 0 152 8v26Q84 44 14 40 2 38 2 23T14 6z" fill="#39703f" />
      <path d="M20 15q60-5 124 0M16 28q64 6 126-2" fill="none" stroke="#7fb466" strokeDasharray="20 10 8 10" strokeLinecap="round" strokeWidth="4" />
      <path d="M158 58h20v18h-20z" fill="#a9cf8f" />
      <path d="M22 48q70-6 138 4v30q-68 12-138 8-16-2-16-21t16-21z" fill="#39703f" />
      <path d="M24 54q68-5 130 3v20q-62 9-130 6-12-2-12-14t12-15z" fill="#eef3cf" />
      <path d="M34 62q52-4 106 1v8q-54 6-106 3-9-6 0-12z" fill="#d8e3a8" />
      <path d="M42 68h6M62 66h6M82 69h6M102 66h6M122 68h6" fill="none" stroke="#a9b86e" strokeLinecap="round" strokeWidth="4" />
    </>,
  },
  squash: {
    width: 100,
    height: 162,
    art: <>
      <path d="M50 20V6" fill="none" stroke="#8d6233" strokeLinecap="round" strokeWidth="12" />
      <path d="M50 14q28 0 26 32-2 24 12 40 12 14 10 34-4 42-48 42T2 120q-2-20 10-34 14-16 12-40-2-32 26-32z" fill="#e9b566" />
      <path d="M58 15q20 4 18 31-2 24 12 40 12 14 10 34-4 42-48 42-6 0-10-1 36-8 36-45 0-16-12-32-12-18-8-40 2-18 2-29z" fill="#cf9340" />
      <path d="M36 36q-2 12-1 22M22 100q-8 12-6 24" fill="none" stroke="#f8dba6" strokeLinecap="round" strokeWidth="6" />
    </>,
  },
  pumpkin: {
    width: 148,
    height: 124,
    art: <>
      <path d="M74 32Q72 14 84 6" fill="none" stroke={COLORS.leafDark} strokeLinecap="round" strokeWidth="13" />
      <ellipse cx="38" cy="76" fill="#d96f26" rx="36" ry="46" />
      <ellipse cx="110" cy="76" fill="#c25d1c" rx="36" ry="46" />
      <ellipse cx="54" cy="75" fill="#ee8a3c" rx="32" ry="49" />
      <ellipse cx="94" cy="75" fill="#d96f26" rx="32" ry="49" />
      <ellipse cx="74" cy="75" fill="#f39a4c" rx="23" ry="49" />
      <path d="M17 62q-5 14-1 26" fill="none" stroke="#f6b77c" strokeLinecap="round" strokeWidth="6" />
    </>,
  },
  ginger: {
    width: 164,
    height: 96,
    art: <>
      <path d="M24 72L76 66l52 8M50 66L40 30M92 66l14-44M118 68l22-20" fill="none" stroke="#c79a5f" strokeLinecap="round" strokeLinejoin="round" strokeWidth="44" />
      <path d="M24 68l52-6 50 6M50 60l-9-28M92 60l13-37M118 62l20-15" fill="none" stroke="#dfb97f" strokeLinecap="round" strokeLinejoin="round" strokeWidth="34" />
      <path d="M30 42q9 4 20-2M96 42q9 8 21 5M62 54q-5 12 0 24M88 56q5 12-1 24" fill="none" stroke="#a87b43" strokeLinecap="round" strokeWidth="3.5" />
      <ellipse cx="146" cy="74" fill="#c79a5f" rx="17" ry="21" />
      <ellipse cx="147" cy="74" fill="#f7e2a0" rx="12" ry="16" />
    </>,
  },
  greenBeans: {
    width: 170,
    height: 86,
    art: <>
      {[["M12 70Q80 92 156 54", 0], ["M14 46Q70 80 158 74", 1], ["M20 20Q70 64 150 34", 0], ["M12 62Q84 22 152 12", 1]].map(([path, light]) => (
        <g key={path}>
          <path d={`${path}`} fill="none" stroke={light ? COLORS.leaf : COLORS.leafDark} strokeLinecap="round" strokeWidth="14" />
          <path d={`${path}`} fill="none" stroke={light ? "#9ccf6f" : COLORS.leaf} strokeDasharray="1 24" strokeDashoffset="-22" strokeLinecap="round" strokeWidth="7" />
        </g>
      ))}
      <path d="M150 34l12-8M152 12l12-6" fill="none" stroke="#3a6b3d" strokeLinecap="round" strokeWidth="5" />
    </>,
  },
  pear: {
    width: 96,
    height: 134,
    art: <>
      <path d="M48 32Q46 16 54 4" fill="none" stroke="#6b4a2f" strokeLinecap="round" strokeWidth="6" />
      <path d="M52 20Q62 0 86 6 80 28 52 20z" fill={COLORS.leafDark} />
      <path d="M48 24q20 0 22 24 2 18 16 32 10 12 8 26-4 28-46 28T2 106q-2-14 8-26 14-14 16-32 2-24 22-24z" fill="#b9cc58" />
      <path d="M56 25q12 4 14 23 2 18 16 32 10 12 8 26-4 28-46 28-4 0-8-1 34-4 34-33 0-14-10-26-12-16-8-49z" fill="#98ae3e" />
      <path d="M30 62Q26 76 18 86" fill="none" opacity=".55" stroke="#fff" strokeLinecap="round" strokeWidth="6" />
    </>,
  },
  peach: {
    width: 108,
    height: 112,
    art: <>
      <path d="M54 26q0-12 6-20" fill="none" stroke="#6b4a2f" strokeLinecap="round" strokeWidth="6" />
      <path d="M58 20Q74-2 100 8 90 32 58 20z" fill={COLORS.leaf} />
      <path d="M54 26Q30 12 12 34-6 62 14 90q18 22 40 22t40-22q20-28 2-56Q78 12 54 26z" fill="#f6ab6c" />
      <path d="M54 26q24-14 42 8 18 28-2 56-18 22-40 22-6 0-10-1 46-26 10-85z" fill="#e97f54" />
      <path d="M54 28q24 38 2 78" fill="none" stroke="#c95f3c" strokeLinecap="round" strokeWidth="4" />
      <ellipse cx="24" cy="56" fill="#fff" opacity=".45" rx="5" ry="11" transform="rotate(14 24 56)" />
    </>,
  },
  cherries: {
    width: 116,
    height: 124,
    art: <>
      <path d="M32 78Q40 34 74 6 84 44 84 86" fill="none" stroke={COLORS.leafDark} strokeLinecap="round" strokeLinejoin="round" strokeWidth="6" />
      <path d="M74 8q24-14 40 6-18 20-40-6z" fill={COLORS.leaf} />
      {[[30, 92], [84, 96]].map(([x, y]) => (
        <g key={x} transform={`translate(${x} ${y})`}>
          <path d="M0-22Q28-34 28-2 26 28 0 28T-28-2Q-28-34 0-22z" fill="#c22c3e" />
          <path d="M10-25q18 0 18 23-2 30-28 30-4 0-8-1Q20 20 10-25z" fill="#96202f" />
          <path d="M-17-8q-2 7 1 13" fill="none" opacity=".6" stroke="#fff" strokeLinecap="round" strokeWidth="5" />
        </g>
      ))}
    </>,
  },
  plum: {
    width: 152,
    height: 102,
    art: <>
      <path d="M50 20Q48 10 56 3" fill="none" stroke="#6b4a2f" strokeLinecap="round" strokeWidth="6" />
      <ellipse cx="48" cy="60" fill="#6d3f7d" rx="46" ry="42" />
      <path d="M58 19q36 6 36 41 0 42-46 42-6 0-10-1 52-20 20-82z" fill="#4e2a5c" />
      <path d="M48 20Q24 56 42 98" fill="none" stroke="#9a6fa8" strokeLinecap="round" strokeWidth="4" />
      <circle cx="116" cy="67" fill="#6d3f7d" r="35" />
      <circle cx="116" cy="67" fill="#f0b64f" r="29" />
      <ellipse cx="116" cy="67" fill="#a9643a" rx="11" ry="15" />
    </>,
  },
  mango: {
    width: 142,
    height: 104,
    art: <>
      <path d="M116 26l10-14" fill="none" stroke="#6b4a2f" strokeLinecap="round" strokeWidth="7" />
      <path d="M120 16Q96-6 72 10q20 20 48 6z" fill={COLORS.leafDark} />
      <path d="M118 24q28 22 14 50-18 30-64 30T6 76Q-2 50 28 40q30-4 48-16 24-12 42 0z" fill="#f3ad3c" />
      <path d="M118 24q28 22 14 50-18 30-64 30-20 0-36-6 58 2 72-30 8-24-4-51 10 0 18 7z" fill="#e0663c" />
      <path d="M22 60q6-8 18-9" fill="none" opacity=".6" stroke="#fff" strokeLinecap="round" strokeWidth="6" />
    </>,
  },
  kiwi: {
    width: 156,
    height: 84,
    art: <>
      <ellipse cx="48" cy="44" fill="#9a7444" rx="48" ry="40" />
      <path d="M70 9q26 10 26 35 0 40-48 40-12 0-22-4 58-10 44-71z" fill="#7c5a31" />
      <path d="M22 32l6 3M36 20l5 3M20 52l6 1M36 40l5 2M34 62l6-1" fill="none" stroke="#c39d68" strokeLinecap="round" strokeWidth="4" />
      <circle cx="114" cy="42" fill="#7c5a31" r="42" />
      <circle cx="114" cy="42" fill="#8fc14f" r="37" />
      <ellipse cx="114" cy="42" fill="#f1f3cd" rx="12" ry="14" />
      {[0, 36, 72, 108, 144, 180, 216, 252, 288, 324].map((angle) => (
        <ellipse cx="114" cy="21" fill={COLORS.ink} key={angle} rx="2.5" ry="4.5" transform={`rotate(${angle} 114 42)`} />
      ))}
    </>,
  },
  raspberries: {
    width: 138,
    height: 104,
    art: <>
      {[[42, 30, 1], [98, 34, 0.94]].map(([x, y, scale]) => (
        <g key={x} transform={`translate(${x} ${y}) scale(${scale})`}>
          <path d="M-30 6Q-30-10 0-10T30 6Q32 40 0 72-32 40-30 6z" fill="#b3264f" />
          {[[-22, 8], [0, 6], [22, 8], [-12, 24], [12, 24], [-21, 32], [21, 32], [0, 40], [-11, 50], [11, 50], [0, 62]].map(([cx, cy], index) => (
            <circle cx={cx} cy={cy} fill={index % 3 ? "#d8406c" : "#e5648a"} key={`${cx}-${cy}`} r="10" />
          ))}
          <path d="M0-12l-26 10 12-16-10-10 18 2 6-4 6 4 18-2-10 10 12 16z" fill={COLORS.leafDark} />
        </g>
      ))}
    </>,
  },
  coconut: {
    width: 164,
    height: 92,
    art: <>
      <circle cx="46" cy="46" fill="#855433" r="46" />
      <path d="M66 5q26 12 26 41 0 46-46 46-12 0-22-6 58-12 42-81z" fill="#643c22" />
      <path d="M18 30q8-6 14-6M14 50q8-4 16-3M24 70q8-2 14 1M44 20l10-3" fill="none" stroke="#b07f55" strokeLinecap="round" strokeWidth="4" />
      <path d="M74 46h88q-2 46-44 46T74 46z" fill="#855433" />
      <path d="M128 46h34q-2 46-44 46-5 0-9-1 26-10 19-45z" fill="#643c22" />
      <ellipse cx="118" cy="46" fill="#855433" rx="44" ry="17" />
      <ellipse cx="118" cy="46" fill="#fffaf0" rx="39" ry="13" />
      <ellipse cx="118" cy="49" fill="#dfe5df" rx="27" ry="7" />
    </>,
  },
  melon: {
    width: 172,
    height: 104,
    art: <>
      <circle cx="54" cy="52" fill="#d9c48c" r="52" />
      <path d="M78 6q28 14 28 46 0 52-52 52-12 0-22-5 66-12 46-93z" fill="#bda566" />
      <path d="M40 2q-24 48-4 98M58 0q16 52 0 104M6 34q46 16 96 0M4 66q50 16 98 2" fill="none" stroke="#f0e3ba" strokeLinecap="round" strokeWidth="3.5" />
      <path d="M78 52q8 52 48 52t46-52q-12 26-46 26T78 52z" fill="#8fae62" />
      <path d="M80 50q12 46 46 46t44-46q-14 20-44 20T80 50z" fill="#f4a660" />
      <path d="M104 72l3 5M118 76l2 5M134 76l-2 5M148 71l-3 5" fill="none" stroke={COLORS.cream} strokeLinecap="round" strokeWidth="4" />
    </>,
  },
  sauceJar: glassJar(COLORS.tomato, COLORS.tomatoDark, COLORS.leafDark, <>
    <rect fill={COLORS.cream} height="48" rx="4" width="88" x="4" y="58" />
    <circle cx="48" cy="85" fill={COLORS.tomato} r="17" />
    <path d="M48 74l-11-7 8-2 3-6 3 6 8 2z" fill={COLORS.leafDark} />
  </>),
  creamyJar: glassJar("#f8ecd0", "#e3d2ab", "#3f8d8a", <>
    <rect fill="#3f8d8a" height="40" rx="4" width="88" x="4" y="62" />
    <path d="M22 84q9-14 18 0t18 0 16-2" fill="none" stroke={COLORS.cream} strokeLinecap="round" strokeWidth="7" />
  </>),
  pickleJar: glassJar("#c5d99a", "#a3bd74", COLORS.mustardDark, <>
    {[[22, 86, -6], [46, 80, 5], [70, 88, -3]].map(([x, y, angle], index) => (
      <g key={x} transform={`translate(${x} ${y}) rotate(${angle})`}>
        <rect fill={index === 1 ? COLORS.leaf : "#4f7f3c"} height="66" rx="10" width="20" x="-10" y="-32" />
        <path d="M-3-20h1M4-8h1M-4 6h1M3 20h1" fill="none" stroke="#a9cf8f" strokeLinecap="round" strokeWidth="4" />
      </g>
    ))}
    <path d="M14 46v14" fill="none" opacity=".7" stroke="#fff" strokeLinecap="round" strokeWidth="5" />
  </>),
  honey: glassJar("#f0a92c", "#d18616", "#8d6233", <>
    <path d="M48 56l24 14v28l-24 14-24-14V70z" fill={COLORS.cream} />
    <path d="M36 86q0-13 12-13t12 13-12 13-12-13z" fill={COLORS.mustard} />
    <path d="M43 75v22M52 75v22" fill="none" stroke={COLORS.ink} strokeWidth="5" />
    <ellipse cx="41" cy="70" fill="#c9dfe0" rx="5" ry="8" transform="rotate(-35 41 70)" />
    <ellipse cx="55" cy="70" fill="#c9dfe0" rx="5" ry="8" transform="rotate(35 55 70)" />
  </>),
  jam: {
    width: 96,
    height: 122,
    art: <>
      <path d="M12 30h72q8 6 8 18v60q0 14-14 14H18q-14 0-14-14V48q0-12 8-18z" fill="#a8274a" />
      <path d="M70 30h14q8 6 8 18v60q0 14-14 14H64q14 0 14-14V48q0-12-8-18z" fill="#7f1a36" />
      <ellipse cx="46" cy="80" fill={COLORS.cream} rx="30" ry="25" />
      {[[38, 84], [54, 84], [46, 92], [46, 78]].map(([x, y]) => <circle cx={x} cy={y} fill="#a8274a" key={`${x}-${y}`} r="8" />)}
      <path d="M46 72q2-9 12-9-2 9-12 9z" fill={COLORS.leafDark} />
      <path d="M12 10Q48-6 84 10l10 24q-8 6-15 0-8 6-16 0-7 6-15 0-7 6-15 0-8 6-16 0-7 6-15 0z" fill={COLORS.cream} />
      <path d="M24 6l-7 30M42 2l-3 33M58 2l3 33M73 6l8 30M9 18q39-10 79 0" fill="none" stroke={COLORS.tomato} strokeWidth="5" />
    </>,
  },
  broth: {
    width: 104,
    height: 160,
    art: <>
      <path d="M4 18h74v142H4z" fill={COLORS.mustard} />
      <path d="M78 18l22-12v142l-22 12z" fill={COLORS.mustardDark} />
      <path d="M4 18L26 6h74L78 18z" fill="#f7d68b" />
      <rect fill={COLORS.tomato} height="12" rx="3" width="24" x="44" y="2" />
      <path d="M4 56h74v84H4z" fill={COLORS.cream} />
      <path d="M78 56l22-12v84l-22 12z" fill="#e3d5bb" />
      <path d="M12 100h58q-2 28-29 28T12 100z" fill={COLORS.tomato} />
      <path d="M28 90q-6-8 0-14t0-12M42 90q-6-8 0-14t0-12M56 90q-6-8 0-14t0-12" fill="none" stroke={COLORS.mustardDark} strokeLinecap="round" strokeWidth="5" />
    </>,
  },
  mustard: {
    width: 72,
    height: 156,
    art: <>
      <path d="M31 4h10l7 30H24z" fill={COLORS.tomato} />
      <path d="M16 34h40v16H16z" fill={COLORS.tomatoDark} />
      <path d="M14 48h44q10 10 10 24v70q0 14-14 14H18q-14 0-14-14V72q0-14 10-24z" fill="#f2c230" />
      <path d="M50 48h8q10 10 10 24v70q0 14-14 14H40q14 0 14-14V72q0-14-4-24z" fill="#d99f1c" />
      <rect fill={COLORS.cream} height="40" width="64" x="4" y="84" />
      <path d="M16 106q7-14 14 0t14 0 12-3" fill="none" stroke="#d99f1c" strokeLinecap="round" strokeWidth="6" />
    </>,
  },
  tofu: {
    width: 152,
    height: 92,
    art: <>
      <path d="M4 28L30 6h82L90 28z" fill="#fffaf0" />
      <path d="M4 28h86v64H4z" fill="#f4e8cf" />
      <path d="M90 28l22-22v62L90 92z" fill="#dcc9a3" />
      <path d="M18 46h1M36 62h1M62 44h1M74 72h1M26 78h1M52 80h1" fill="none" stroke="#dcc9a3" strokeLinecap="round" strokeWidth="5" />
      {[[92, 54], [116, 62]].map(([x, y]) => (
        <g key={x} transform={`translate(${x} ${y})`}>
          <path d={`M0 10L9 0h26l-9 10z`} fill="#fffaf0" />
          <path d={`M0 10h26v${92 - y - 10}H0z`} fill="#f4e8cf" />
          <path d={`M26 10l9-10v${92 - y - 10}l-9 10z`} fill="#dcc9a3" />
          <path d="M8 20h1" fill="none" stroke="#dcc9a3" strokeLinecap="round" strokeWidth="4" />
        </g>
      ))}
    </>,
  },
  crab: {
    width: 176,
    height: 108,
    art: <>
      <path d="M46 70L18 72 8 92M50 82L28 90l-4 16M130 70l28 2 10 20M126 82l22 8 4 16" fill="none" stroke={COLORS.tomatoDark} strokeLinecap="round" strokeLinejoin="round" strokeWidth="9" />
      <path d="M50 58Q30 54 30 36M126 58q20-4 20-22" fill="none" stroke={COLORS.tomato} strokeLinecap="round" strokeWidth="12" />
      <path d="M32 46Q4 44 6 18 10 4 24 2l2 20L40 6q14 12 6 30-4 8-14 10zM144 46q28-2 26-28-4-14-18-16l-2 20L136 6q-14 12-6 30 4 8 14 10z" fill={COLORS.tomato} />
      <path d="M74 46V30M102 46V30" fill="none" stroke={COLORS.tomatoDark} strokeLinecap="round" strokeWidth="7" />
      <circle cx="74" cy="28" fill={COLORS.ink} r="7" />
      <circle cx="102" cy="28" fill={COLORS.ink} r="7" />
      <path d="M36 72q4-32 52-32t52 32q-8 34-52 34T36 72z" fill={COLORS.tomato} />
      <path d="M124 48q14 8 16 24-8 34-52 34-10 0-18-2 58-6 54-56z" fill={COLORS.tomatoDark} />
      <path d="M76 82q12 9 24 0" fill="none" stroke={COLORS.cream} strokeLinecap="round" strokeWidth="5" />
      <path d="M58 60h1M70 54h1" fill="none" stroke="#f5a48c" strokeLinecap="round" strokeWidth="7" />
    </>,
  },
  lobster: {
    width: 150,
    height: 178,
    art: <>
      <path d="M68 60Q58 26 36 4M82 60q10-34 32-56" fill="none" stroke={COLORS.tomatoDark} strokeLinecap="round" strokeWidth="4" />
      <path d="M58 82Q34 82 28 62M92 82q24 0 30-20M56 98l-24 8M94 98l24 8M58 112l-20 14M92 112l20 14" fill="none" stroke={COLORS.tomatoDark} strokeLinecap="round" strokeWidth="8" />
      <path d="M30 68Q2 62 4 36 8 20 20 16l4 20 12-18q16 12 12 32-4 14-18 18zM120 68q28-6 26-32-4-16-16-20l-4 20-12-18q-16 12-12 32 4 14 18 18z" fill={COLORS.tomato} />
      <path d="M75 50q24 4 24 38 0 20-8 30H59q-8-10-8-30 0-34 24-38z" fill={COLORS.tomato} />
      <path d="M75 50q24 4 24 38 0 20-8 30H75q16-30 0-68z" fill={COLORS.tomatoDark} />
      <path d="M57 116h36l-2 14H59zM60 131h30l-2 13H62z" fill={COLORS.tomato} />
      <path d="M57 130h36M60 145h30" fill="none" stroke="#f5a48c" strokeWidth="3" />
      <path d="M75 144q-6 0-10 4-22 0-26 20 14 10 26 2 4 8 10 8t10-8q12 8 26-2-4-20-26-20-4-4-10-4z" fill={COLORS.tomato} />
      <path d="M65 152l-10 14M75 152v18M85 152l10 14" fill="none" stroke={COLORS.tomatoDark} strokeLinecap="round" strokeWidth="4" />
      <circle cx="66" cy="68" fill={COLORS.ink} r="5" />
      <circle cx="84" cy="68" fill={COLORS.ink} r="5" />
    </>,
  },
  clams: {
    width: 166,
    height: 94,
    art: <>
      {[[46, 52, -10, 0], [118, 50, 12, 1]].map(([x, y, angle, blue]) => (
        <g key={x} transform={`translate(${x} ${y}) rotate(${angle})`}>
          <path d="M-42 6Q-40-40 0-42 40-40 42 6 0 26-42 6z" fill={blue ? "#4a5578" : "#c9b08a"} />
          <path d="M-32 4Q-28-26 0-28 28-26 32 4M-20 6Q-16-12 0-14 16-12 20 6" fill="none" stroke={blue ? "#7d88ad" : "#a88b62"} strokeLinecap="round" strokeWidth="4" />
          <path d="M-42 6Q0 26 42 6 34 40 0 40T-42 6z" fill={blue ? "#333c5a" : "#a88b62"} />
          <path d="M-36 8Q0 26 36 8 28 28 0 28T-36 8z" fill={blue ? "#f0a65a" : "#ffe2cf"} />
        </g>
      ))}
    </>,
  },
  scallops: {
    width: 150,
    height: 104,
    art: <>
      <path d="M44 84H28l4 20h40l4-20z" fill="#d98b72" />
      <path d="M52 92Q20 76 6 48q-4-14 8-18 2-14 16-14Q36 4 52 4t22 12q14 0 16 14 12 4 8 18-14 28-46 44z" fill="#f2ab92" />
      <path d="M74 16q14 0 16 14 12 4 8 18-14 28-46 44 24-34 22-76z" fill="#e08c71" />
      <path d="M52 86V16M48 84L26 26M56 84l22-58M44 82L14 42M60 82l30-40" fill="none" stroke="#fbd9cb" strokeLinecap="round" strokeWidth="4" />
      <path d="M84 74v18q0 12 31 12t31-12V74z" fill="#ead3bd" />
      <ellipse cx="115" cy="74" fill={COLORS.cream} rx="31" ry="13" />
      <path d="M98 73q8-5 18-4M116 79q8 0 14-3" fill="none" stroke="#dcb78f" strokeLinecap="round" strokeWidth="4" />
    </>,
  },
  squid: {
    width: 146,
    height: 166,
    art: <>
      <path d="M52 110Q46 136 22 134 6 130 12 148M62 114q0 26-18 44M73 114v48M84 114q0 26 18 44M94 110q6 26 30 24 16-4 10 14" fill="none" stroke="#d98ba3" strokeLinecap="round" strokeWidth="11" />
      <path d="M73 4Q30 20 20 58q20 8 32-2h42q12 10 32 2Q116 20 73 4z" fill="#d98ba3" />
      <path d="M73 4q30 32 30 78v20q0 18-30 18t-30-18V82Q43 36 73 4z" fill="#efb2c2" />
      <path d="M73 4q30 32 30 78v20q0 18-30 18 18-10 18-40 0-44-18-76z" fill="#e298ae" />
      <circle cx="58" cy="96" fill="#fff" r="10" />
      <circle cx="88" cy="96" fill="#fff" r="10" />
      <circle cx="59" cy="97" fill={COLORS.ink} r="5" />
      <circle cx="87" cy="97" fill={COLORS.ink} r="5" />
      <path d="M62 48h1M76 36h1M70 64h1" fill="none" stroke="#c9738e" strokeLinecap="round" strokeWidth="7" />
    </>,
  },
  sugar: sugarBag("#4c8fb0", "#37708d", "#f4f1e8", "#d8d3c4"),
  brownSugar: sugarBag("#a9643a", "#84492a", "#c98f55", "#a56c38"),
  bakingPowder: bakingTin(COLORS.tomato, COLORS.tomatoDark, "#b4beb3", <>
    <path d="M32 92l14-14" fill="none" stroke={COLORS.ink} strokeLinecap="round" strokeWidth="6" />
    <path d="M44 80q-4-14 8-22 14-4 18 6-2 16-16 18-6 1-10-2zM46 78l20-16M48 72q6-10 20-10M52 80q12-4 16-16" fill="none" stroke={COLORS.ink} strokeLinejoin="round" strokeWidth="3.5" />
  </>),
  cocoa: bakingTin("#6e4227", "#4f2d19", COLORS.mustard, <>
    <path d="M26 64h38v28H26z" fill="#6e4227" />
    <path d="M26 78h38M39 64v28M52 64v28" fill="none" stroke="#a9744e" strokeWidth="3.5" />
  </>),
  bakingSoda: groceryBox("#ee8a3c", "#c96a22", "#f9b67d", <>
    {[[35, 88, 13], [54, 82, 9], [42, 66, 7], [56, 64, 4]].map(([x, y, r]) => <circle cx={x} cy={y} fill="#8fbdc9" key={`${x}-${y}`} r={r} />)}
    <path d="M28 86q1-5 5-6" fill="none" stroke="#fff" strokeLinecap="round" strokeWidth="3" />
  </>),
  cornstarch: groceryBox("#4c8fb0", "#37708d", "#9cc6d8", <>
    <path d="M43 56q12 8 12 26 0 14-12 20-12-6-12-20 0-18 12-26z" fill={COLORS.mustard} />
    <path d="M38 66v28M43 62v36M48 66v28" fill="none" stroke={COLORS.mustardDark} strokeDasharray="3 5" strokeWidth="3" />
    <path d="M43 104q-18-4-18-26 14 4 18 26zM43 104q18-4 18-26-14 4-18 26z" fill={COLORS.leafDark} />
  </>),
  bakingMix: groceryBox("#c9566f", "#a33f57", "#e79aab", <>
    <path d="M24 78l36-16v10L24 88z" fill="#8a4c28" />
    <path d="M24 78l20-16q10-4 16 0z" fill="#f2c6cf" />
    <path d="M24 84l36-12v22H24z" fill="#f0c98d" />
    <path d="M24 90l36-4" fill="none" stroke="#c9566f" strokeWidth="5" />
  </>),
  yeast: {
    width: 88,
    height: 116,
    art: <>
      <path d="M4 8l8-6 8 6 8-6 8 6 8-6 8 6 8-6 8 6 8-6 8 6v108H4z" fill={COLORS.mustard} />
      <path d="M68 8l8-6 8 6v108H68z" fill={COLORS.mustardDark} />
      <path d="M4 22h80M4 106h80" fill="none" stroke={COLORS.cream} strokeWidth="4" />
      <path d="M14 66q-4-26 28-28 32 2 28 28v24H14z" fill={COLORS.cream} />
      <path d="M20 64q-2-18 22-20 24 2 22 20v20H20z" fill="#c98f55" />
      <path d="M32 56l4 10M44 54l4 10" fill="none" stroke={COLORS.cream} strokeLinecap="round" strokeWidth="4" />
    </>,
  },
  vanilla: {
    width: 92,
    height: 130,
    art: <>
      <path d="M22 24h20v16q18 8 18 26v52q0 12-12 12H16q-12 0-12-12V66q0-18 18-26z" fill="#6b3f26" />
      <path d="M42 40q18 8 18 26v52q0 12-12 12H36q12 0 12-12V66q0-16-6-26z" fill="#4d2b18" />
      <rect fill={COLORS.cream} height="42" width="56" x="4" y="68" />
      <rect fill={COLORS.ink} height="24" rx="4" width="28" x="18" y="2" />
      {[0, 72, 144, 216, 288].map((angle) => <ellipse cx="32" cy="80" fill={COLORS.mustard} key={angle} rx="5" ry="9" transform={`rotate(${angle} 32 89)`} />)}
      <circle cx="32" cy="89" fill="#a9643a" r="4" />
      <path d="M74 126Q84 90 72 58M84 126q4-26 0-50" fill="none" stroke="#3d2417" strokeLinecap="round" strokeWidth="6" />
    </>,
  },
  sprinkles: {
    width: 72,
    height: 112,
    art: <>
      <rect fill={COLORS.glass} height="88" rx="12" width="64" x="4" y="24" />
      <path d="M4 42h64v58q0 12-12 12H16q-12 0-12-12z" fill="#fff" />
      {[[16, 54, 30], [32, 50, -40], [50, 54, 10], [58, 70, 60], [40, 68, -20], [22, 72, 80], [14, 90, -30], [32, 88, 40], [50, 90, -60], [42, 102, 10], [22, 104, 50]].map(([x, y, angle], index) => (
        <rect fill={["#dc5232", "#f2b63d", "#4c8fb0", "#6aa861", "#d8406c"][index % 5]} height="6" key={`${x}-${y}`} rx="3" transform={`rotate(${angle} ${x} ${y})`} width="15" x={x - 7} y={y - 3} />
      ))}
      <rect fill="#d8406c" height="24" rx="6" width="56" x="8" y="2" />
      <path d="M24 12h1M36 9h1M48 12h1" fill="none" stroke="#fff" strokeLinecap="round" strokeWidth="5" />
    </>,
  },
  pomegranate: {
    width: 158,
    height: 112,
    art: <>
      <path d="M36 20L30 2l12 8 8-10 8 10 12-8-6 18z" fill="#a8274a" />
      <circle cx="50" cy="64" fill="#cf3350" r="48" />
      <path d="M68 20q30 14 30 44 0 48-48 48-10 0-18-3 62-20 36-89z" fill="#a8274a" />
      <circle cx="116" cy="70" fill="#cf3350" r="42" />
      <circle cx="116" cy="70" fill="#fbe6c8" r="36" />
      {[[116, 48], [98, 58], [134, 58], [96, 78], [136, 78], [108, 92], [126, 92], [116, 70], [108, 62], [124, 62], [107, 77], [125, 77]].map(([x, y], index) => (
        <circle cx={x} cy={y} fill={index % 2 ? "#a8274a" : "#d83a5e"} key={`${x}-${y}`} r="7" />
      ))}
      <path d="M18 50q-5 12 0 24" fill="none" opacity=".55" stroke="#fff" strokeLinecap="round" strokeWidth="6" />
    </>,
  },
  figs: {
    width: 142,
    height: 108,
    art: <>
      <path d="M44 24Q42 12 48 4" fill="none" stroke="#6a8f46" strokeLinecap="round" strokeWidth="9" />
      <path d="M46 14q8 22 28 40 14 14 8 32-8 22-38 22T6 86q-6-18 8-32 20-18 28-40z" fill="#5c3a66" />
      <path d="M46 14q8 22 28 40 14 14 8 32-8 22-38 22 24-16 18-46-4-22-16-48z" fill="#432a4c" />
      <path d="M34 44Q20 60 20 80M44 40v52" fill="none" stroke="#8d6a98" strokeLinecap="round" strokeWidth="4" />
      <path d="M104 32q6 16 22 30 14 14 8 28-6 18-30 18t-30-18q-6-14 8-28 16-14 22-30z" fill="#5c3a66" />
      <path d="M104 44q6 12 18 23 10 10 6 20-5 13-24 13T80 87q-4-10 6-20 12-11 18-23z" fill="#f7e3c4" />
      <path d="M104 60q18 14 16 24-4 8-16 8t-16-8q-2-10 16-24z" fill="#d8536a" />
      <path d="M98 78h1M108 74h1M104 84h1M112 84h1M95 86h1" fill="none" stroke="#fbe6a8" strokeLinecap="round" strokeWidth="4" />
    </>,
  },
  dates: {
    width: 148,
    height: 100,
    art: <>
      <path d="M8 8Q70 0 138 16M36 8l-4 26M72 8v22M108 12l6 24" fill="none" stroke="#b98a3e" strokeLinecap="round" strokeWidth="6" />
      {[[30, 62, 8, 0], [74, 62, -3, 1], [118, 66, -10, 0]].map(([x, y, angle, light]) => (
        <g key={x} transform={`translate(${x} ${y}) rotate(${angle})`}>
          <path d="M0-34q22 2 22 34T0 34-22 0 0-34z" fill={light ? "#a5592c" : "#874420"} />
          <path d="M8-32q14 6 14 32 0 32-22 34 16-24 8-66z" fill={light ? "#874420" : "#652f14"} />
          <path d="M-12-14q-4 14 1 28M-2-20q-3 20 2 38" fill="none" stroke="#d08a55" strokeLinecap="round" strokeWidth="3.5" />
          <ellipse cy="-32" fill="#e3b668" rx="9" ry="5" />
        </g>
      ))}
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
