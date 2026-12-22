import { readFileSync } from "node:fs";
const G = JSON.parse(readFileSync(new URL("./glyphs.json", import.meta.url)));
export const C = { bg: "#0C0F1D", ink: "#F6F7FF", gold: "#FFB02E", aqua: "#3AD0FF", mid: "#262C4A", coral: "#FF4F79" };
export const width = (str, size, font) => [...str].reduce((n, ch) => n + G[font][ch][0], 0) * (size / 100);
export function text(str, x, y, size, font, fill, anchor = "start") {
  const s = size / 100;
  const w = width(str, size, font);
  let cx = anchor === "end" ? x - w : anchor === "middle" ? x - w / 2 : x;
  let out = "";
  for (const ch of str) {
    const [adv, d] = G[font][ch];
    if (d) out += `<path transform="translate(${cx.toFixed(1)} ${y}) scale(${s})" d="${d}"/>`;
    cx += adv * s;
  }
  return `<g fill="${fill}">${out}</g>`;
}
