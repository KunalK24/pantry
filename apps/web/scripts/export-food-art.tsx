import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

import { foodArtNames } from "@pantry/shared/food-art";
import { renderToStaticMarkup } from "react-dom/server";
import sharp from "sharp";

import { drawings } from "@/components/FoodArt";

// The mobile app has no SVG renderer, so it uses PNG copies of the shelf drawings. Its largest one is 112 points tall.
const POINT_HEIGHT = 112;
const mobileRoot = path.resolve(import.meta.dirname, "../../mobile");
const imageFolder = path.join(mobileRoot, "assets/food");

async function run() {
  await mkdir(imageFolder, { recursive: true });
  const entries: string[] = [];
  for (const name of foodArtNames) {
    const { width, height, art } = drawings[name];
    const svg = Buffer.from(renderToStaticMarkup(
      <svg height={height} viewBox={`0 0 ${width} ${height}`} width={width} xmlns="http://www.w3.org/2000/svg">{art}</svg>,
    ));
    for (const scale of [1, 2, 3]) {
      const image = await sharp(svg, { density: 72 * 6 }).resize({ height: POINT_HEIGHT * scale }).png({ palette: true, quality: 90 }).toBuffer();
      await writeFile(path.join(imageFolder, `${name}${scale === 1 ? "" : `@${scale}x`}.png`), image);
    }
    entries.push(`  ${name}: { height: ${height}, ratio: ${Number((width / height).toFixed(4))}, source: require("../../assets/food/${name}.png") },`);
  }

  await writeFile(path.join(mobileRoot, "src/theme/food-images.ts"), `// Made by \`pnpm --filter @pantry/web food-art:export\`. Edit the drawings in the web app instead.
import type { FoodArtName } from "@pantry/shared/food-art";
import type { ImageSourcePropType } from "react-native";

/** \`height\` is how tall the food is beside the others; \`ratio\` is width divided by height. */
export const foodImages: Record<FoodArtName, { height: number; ratio: number; source: ImageSourcePropType }> = {
${entries.join("\n")}
};
`);
  console.log(`Exported ${foodArtNames.length} drawings to ${path.relative(process.cwd(), imageFolder)}`);
}

run().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
