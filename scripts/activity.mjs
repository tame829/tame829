// Draws assets/activity.svg from GitHub's contribution calendar. No dependencies.
// Runs every 2 hours from .github/workflows/profile.yml.
import { writeFileSync } from "node:fs";
import { C, text } from "./lib.mjs";

const LOGIN = "tame829";
const PER_STITCH = 20; // one diamond = 20 contributions
const NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const now = new Date();
const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 11, 1));
const query = `query($login:String!,$from:DateTime!,$to:DateTime!){user(login:$login){contributionsCollection(from:$from,to:$to){contributionCalendar{weeks{contributionDays{date contributionCount}}}}}}`;
const res = await fetch("https://api.github.com/graphql", {
  method: "POST",
  headers: { authorization: `bearer ${process.env.PROFILE_TOKEN || process.env.GITHUB_TOKEN}`, "user-agent": LOGIN },
  body: JSON.stringify({ query, variables: { login: LOGIN, from: start.toISOString(), to: now.toISOString() } }),
});
const json = await res.json();
if (!res.ok || json.errors || !json.data?.user) throw new Error(`GitHub API error ${res.status}`);
const days = json.data.user.contributionsCollection.contributionCalendar.weeks.flatMap((w) => w.contributionDays);

const sums = new Map();
for (let i = 0; i < 12; i++) sums.set(new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + i, 1)).toISOString().slice(0, 7), 0);
for (const d of days) {
  const key = d.date.slice(0, 7);
  if (sums.has(key)) sums.set(key, sums.get(key) + d.contributionCount);
}
const data = [...sums];
const total = data.reduce((n, [, v]) => n + v, 0);
const best = Math.max(...data.map(([, v]) => v));
const last30 = days.slice(-30).map((d) => d.contributionCount);

const diamond = (x, y, rx, ry, fill, extra = "") =>
  `<path${extra} fill="${fill}" d="M${x} ${(y - ry).toFixed(1)}l${rx} ${ry.toFixed(1)}l${-rx} ${ry.toFixed(1)}l${-rx} ${(-ry).toFixed(1)}z"/>`;

let body = `<clipPath id="c"><rect width="1080" height="580" rx="18"/></clipPath><g clip-path="url(#c)"><rect width="1080" height="580" fill="${C.bg}"/>`;
body += text(total.toLocaleString("en-US"), 50, 104, 84, "b", C.gold);
body += text("contributions in 12 months", 50, 148, 30, "r", C.ink);

// Pulse line: the last 30 days, with a spark that keeps travelling along it
const max30 = Math.max(1, ...last30);
const pts = last30.map((v, i) => `${(560 + i * (470 / 29)).toFixed(1)} ${(112 - Math.sqrt(v / max30) * 66).toFixed(1)}`);
const line = `M${pts.join("L")}`;
body += `<path d="${line}" fill="none" stroke="${C.mid}" stroke-width="5" stroke-linejoin="round"/>`;
body += `<path class="s" pathLength="100" d="${line}" fill="none" stroke="${C.coral}" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"/>`;
body += text(`Last 30 days: ${last30.reduce((a, b) => a + b, 0).toLocaleString("en-US")}`, 1030, 148, 27, "r", C.ink, "end");

// Woven columns: stitches drop in one by one, then a wave of light keeps climbing them
const base = 462;
const tallest = Math.max(1, Math.ceil(best / PER_STITCH));
const step = Math.min(15, 225 / tallest);
data.forEach(([key, value], i) => {
  const x = 78 + i * 84;
  const top = value === best && best > 0;
  const n = Math.ceil(value / PER_STITCH);
  body += `<path d="M${x - 30} ${base}h60" stroke="${C.mid}" stroke-width="3"/>`;
  for (let j = 0; j < n; j++) {
    const drop = (i * 0.07 + j * 0.06).toFixed(2);
    const wave = (2.2 + i * 0.12 + j * 0.09).toFixed(2);
    body += `<g class="b" style="animation-delay:${drop}s">${diamond(x, base - 12 - j * step, 27, step * 0.62, top ? C.gold : C.aqua, ` class="${top ? "y" : "z"}" style="animation-delay:${wave}s"`)}</g>`;
  }
  if (value) body += text(String(value), x, +(base - 27 - (n - 1) * step).toFixed(1), 25, "b", C.ink, "middle");
  body += text(NAMES[+key.slice(5) - 1], x, 498, 26, "r", C.ink, "middle");
});
body += `<rect y="528" width="1080" height="52" fill="${C.dark}"/><g class="w">`;
for (let x = 0; x <= 1134; x += 54)
  body += diamond(x, 554, 20, 20, C.gold) + diamond(x, 554, 13, 13, C.dark) + diamond(x, 554, 6, 6, C.coral) + diamond(x + 27, 554, 5, 5, C.aqua);
body += `</g></g>`;
const style = `<style>.b{animation:u .55s cubic-bezier(.2,.8,.3,1.2) both}@keyframes u{from{transform:translateY(-120px);opacity:.1}}.z{animation:z 3.6s infinite}@keyframes z{0%,30%,100%{fill:${C.aqua}}12%{fill:#fff}}.y{animation:y 3.6s infinite}@keyframes y{0%,30%,100%{fill:${C.gold}}12%{fill:#FFF1CC}}.s{stroke-dasharray:14 86;animation:s 3.4s linear infinite}@keyframes s{from{stroke-dashoffset:14}to{stroke-dashoffset:-100}}.w{animation:w 3s linear infinite}@keyframes w{to{transform:translateX(-54px)}}@media(prefers-reduced-motion:reduce){*{animation:none!important}.s{stroke-dasharray:none}}</style>`;
writeFileSync(new URL("../assets/activity.svg", import.meta.url),
  `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="580" viewBox="0 0 1080 580" role="img"><title>${total} contributions in 12 months</title>${style}${body}</svg>\n`);
console.log(`activity.svg: ${total} contributions`);
