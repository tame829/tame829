// Draws assets/activity-dark.svg and assets/activity-light.svg from GitHub's contribution calendar. No dependencies.
// Runs from .github/workflows/profile.yml. Set CALENDAR_FILE to a JSON list of days to preview without the API.
import { readFileSync, writeFileSync } from "node:fs";
import { text, width } from "./lib.mjs";

const LOGIN = "tame829";
const WEEKS = 26; // weeks shown in the skyline
const NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

async function calendar() {
  if (process.env.CALENDAR_FILE) return JSON.parse(readFileSync(process.env.CALENDAR_FILE, "utf8"));
  // No dates in the query: GitHub then uses the same 12 months as the count on the profile page.
  const query = `query($login:String!){user(login:$login){contributionsCollection{contributionCalendar{weeks{contributionDays{date contributionCount}}}}}}`;
  const res = await fetch("https://api.github.com/graphql", {
    method: "POST",
    headers: { authorization: `bearer ${process.env.PROFILE_TOKEN || process.env.GITHUB_TOKEN}`, "user-agent": LOGIN },
    body: JSON.stringify({ query, variables: { login: LOGIN } }),
  });
  const json = await res.json();
  if (!res.ok || json.errors || !json.data?.user) throw new Error(`GitHub API error ${res.status}`);
  return json.data.user.contributionsCollection.contributionCalendar.weeks.flatMap((w) => w.contributionDays);
}

const days = (await calendar()).map((d) => ({ date: d.date, n: d.contributionCount, dow: new Date(`${d.date}T00:00:00Z`).getUTCDay() }));
const total = days.reduce((s, d) => s + d.n, 0);
const month = days.at(-1).date.slice(0, 7);
const thisMonth = days.filter((d) => d.date.startsWith(month)).reduce((s, d) => s + d.n, 0);
const bestDay = Math.max(...days.map((d) => d.n));
let streak = 0;
// A day that has only just started doesn't break the streak.
for (let i = days.length - 1 - (days.at(-1).n ? 0 : 1); i >= 0 && days[i].n; i--) streak++;

const weeks = [];
for (const d of days) {
  if (!weeks.length || d.dow === 0) weeks.push([]);
  weeks.at(-1).push(d);
}
const shown = weeks.slice(-WEEKS);
const peak = Math.max(1, ...shown.flat().map((d) => d.n));

// Isometric grid: weeks run down to the right, days of the week run down to the left
const A = 30, B = 13.5, GAP = 0.88, TALL = 118;
const OX = 45 + 7 * A, OY = 138;
const at = (w, d) => [OX + (w - d) * A, OY + (w + d) * B];
const LEVELS = [ // top, left, right
  ["#FF4B86", "#B3245A", "#D9336F"],
  ["#FF6F5B", "#B83F35", "#DE5546"],
  ["#FF9A45", "#BA6322", "#E07F32"],
  ["#FFD05C", "#BD8D26", "#E3AE40"],
];
const f = (n) => +n.toFixed(1);
const poly = (pts, fill, extra = "") => `<path${extra} fill="${fill}" d="M${pts.map(([x, y]) => `${f(x)} ${f(y)}`).join("L")}z"/>`;

const themes = {
  dark: { bg: "#0C0F1D", glow: "#1F1A45", ink: "#F6F7FF", soft: "#A9B0D0", tile: ["#20264A", "#141934", "#1A1F3E"], num: "#FFB02E" },
  light: { bg: "#E9EBF5", glow: "#FFFFFF", ink: "#171A2E", soft: "#565D7E", tile: ["#D3D8EA", "#B4BBD6", "#C2C9E0"], num: "#E8344F" },
};
const W = 1080, H = 610;

for (const [theme, C] of Object.entries(themes)) {
  let body = `<defs><radialGradient id="g" cx=".55" cy=".6" r=".75"><stop stop-color="${C.glow}"/><stop offset="1" stop-color="${C.bg}"/></radialGradient></defs><rect width="${W}" height="${H}" rx="18" fill="url(#g)"/>`;

  // Skyline, drawn back to front
  const cells = shown.flatMap((week, w) => week.map((d) => ({ ...d, w })));
  const lastDate = days.at(-1).date;
  cells.sort((a, b) => a.w + a.dow - (b.w + b.dow) || a.w - b.w);
  for (const { w, dow, n, date } of cells) {
    const [x, y] = at(w, dow);
    const a = A * GAP, b = B * GAP;
    const level = n ? Math.min(3, Math.floor(Math.sqrt(n / peak) * 4)) : -1;
    const [top, left, right] = n ? LEVELS[level] : C.tile;
    const h = n ? 10 + Math.sqrt(n / peak) * TALL : 4;
    const face = [[x, y - b - h], [x + a, y - h], [x, y + b - h], [x - a, y - h]];
    if (!n) {
      body += poly([[x - a, y - h], [x, y + b - h], [x, y + b], [x - a, y]], left) + poly([[x + a, y - h], [x, y + b - h], [x, y + b], [x + a, y]], right) + poly(face, top);
    } else {
      // The sides are skewed rectangles, so they can stretch up from the ground while the top rides on them
      const slope = (b / a).toFixed(3);
      const side = (dir, fill) => `<g transform="matrix(1 ${dir * slope} 0 1 ${f(x)} ${f(y + b)})"><rect class="s" x="${dir > 0 ? f(-a) : 0}" y="${f(-h)}" width="${f(a)}" height="${f(h)}" fill="${fill}"/></g>`;
      body += `<g style="--h:${f(h)}px;--d:${(w * 0.13 + dow * 0.05).toFixed(2)}s">${side(1, left)}${side(-1, right)}${poly(face, top, ' class="t"')}</g>`;
    }
    if (date === lastDate) {
      const ring = poly(face, "none", ` class="now" stroke="${C.ink}" stroke-width="3" stroke-linejoin="round"`);
      body += n ? `<g class="t" style="--h:${f(h)}px;--d:${(w * 0.13 + dow * 0.05).toFixed(2)}s">${ring}</g>` : ring;
    }
  }

  // Month names along the front edge
  let last = "";
  shown.forEach((week, w) => {
    const m = week[0].date.slice(0, 7);
    if (m === last) return;
    const first = !last;
    last = m;
    if (first && shown[2]?.[0].date.slice(0, 7) !== m) return; // too little of that month to label
    const [x, y] = at(w, 7);
    body += text(NAMES[+m.slice(5) - 1], f(x - 8), f(y + 16), 23, "r", C.soft, "middle");
  });

  // Numbers in the two empty corners
  body += text(total.toLocaleString("en-US"), 1030, 108, 92, "b", C.num, "end");
  body += text("contributions in 12 months", 1030, 150, 28, "r", C.soft, "end");
  const stats = [[thisMonth, "this month"], [bestDay, "best day"], [streak, streak === 1 ? "day in a row" : "days in a row"]];
  let x = 50;
  for (const [n, label] of stats) {
    const s = n.toLocaleString("en-US");
    body += text(s, x, 536, 46, "b", C.ink) + text(label, x, 570, 24, "r", C.soft);
    x += Math.max(width(s, 46, "b"), width(label, 24, "r")) + 38;
  }

  const style = `<style>.s{animation:r .8s var(--d) cubic-bezier(.2,.8,.3,1.2) backwards,s 5s calc(var(--d) + 1.2s) ease-in-out infinite}.t{animation:q .8s var(--d) cubic-bezier(.2,.8,.3,1.2) backwards,t 5s calc(var(--d) + 1.2s) ease-in-out infinite}@keyframes r{from{transform:scaleY(0)}}@keyframes q{from{transform:translateY(var(--h))}}@keyframes s{0%{transform:scaleY(1)}9%{transform:scaleY(0.3)}19%{transform:scaleY(1.14)}26%{transform:scaleY(0.96)}32%{transform:scaleY(1)}100%{transform:scaleY(1)}}@keyframes t{0%{transform:translateY(calc(var(--h)*0));filter:brightness(1)}9%{transform:translateY(calc(var(--h)*0.7));filter:brightness(1)}19%{transform:translateY(calc(var(--h)*-0.14));filter:brightness(1.35)}26%{transform:translateY(calc(var(--h)*0.04));filter:brightness(1)}32%{transform:translateY(calc(var(--h)*0));filter:brightness(1)}100%{transform:translateY(calc(var(--h)*0));filter:brightness(1)}}.now{animation:n 1.4s ease-in-out infinite}@keyframes n{50%{opacity:.1}}@media(prefers-reduced-motion:reduce){*{animation:none!important}}</style>`;
  writeFileSync(new URL(`../assets/activity-${theme}.svg`, import.meta.url),
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img"><title>${total} contributions in 12 months</title>${style}${body}</svg>\n`);
}
console.log(`Activity: ${total} contributions`);
