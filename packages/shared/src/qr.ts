export type QrCode = {
  /** How many squares fit along each side. Leave four empty squares around the code, so cameras can find it. */
  size: number;
  /** Dark stretches, one row at a time. */
  runs: { x: number; y: number; length: number }[];
};

/** Turns the generator's flat list of squares into stretches that are quick to draw. */
export function toQrCode(squares: Uint8Array): QrCode {
  const size = Math.sqrt(squares.length);
  const runs: QrCode["runs"] = [];
  squares.forEach((isDark, index) => {
    if (!isDark) return;
    const x = index % size;
    const y = Math.floor(index / size);
    const last = runs.at(-1);
    if (last?.y === y && last.x + last.length === x) last.length += 1;
    else runs.push({ x, y, length: 1 });
  });
  return { size, runs };
}
