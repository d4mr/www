import type { ReactNode } from "react";
import satori from "satori";
import sharp from "sharp";
import fs from "node:fs/promises";
import path from "node:path";

export const OG_SIZE = { width: 1200, height: 630 };

const font = (file: string) => fs.readFile(path.join(process.cwd(), "src/assets/fonts", file));
const fonts = Promise.all([font("MonaSans-600.ttf"), font("MonaSans-400.ttf"), font("NotoSansJP-Regular.ttf")]).then(
  ([semibold, regular, jp]) => [
    { name: "Mona Sans", data: semibold, weight: 600 as const, style: "normal" as const },
    { name: "Mona Sans", data: regular, weight: 400 as const, style: "normal" as const },
    { name: "Noto Sans JP", data: jp, weight: 400 as const, style: "normal" as const },
  ],
);

type Style = Record<string, string | number>;
export const box = (style: Style, children: unknown) => ({
  type: "div",
  props: { style: { display: "flex", ...style }, children },
});

/** Draws the markup, optionally over a photograph that fills the card. */
export async function renderOg(markup: unknown, backdrop?: string) {
  const svg = await satori(markup as ReactNode, { ...OG_SIZE, fonts: await fonts });
  const text = await sharp(Buffer.from(svg)).png().toBuffer();
  const image = backdrop
    ? await sharp(path.join(process.cwd(), backdrop))
        .resize(OG_SIZE.width, OG_SIZE.height, { fit: "cover" })
        .composite([{ input: text }])
        .jpeg({ quality: 88 })
        .toBuffer()
    : text;
  return new Response(new Uint8Array(image), {
    headers: { "Content-Type": backdrop ? "image/jpeg" : "image/png", "Cache-Control": "public, max-age=31536000, immutable" },
  });
}
