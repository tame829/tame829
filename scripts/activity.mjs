// Draws assets/activity-dark.svg and assets/activity-light.svg from GitHub's contribution calendar. No dependencies.
// Runs from .github/workflows/profile.yml. Set CALENDAR_FILE to a JSON list of days to preview without the API.
import { readFileSync, writeFileSync } from "node:fs";
import { text, width } from "./lib.mjs";

const LOGIN = "tame829";
const LOOP = 26; // seconds the snake needs to cross the year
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
const peak = Math.max(1, ...days.map((d) => d.n));
const weeks = [];
for (const d of days) {
  if (!weeks.length || d.dow === 0) weeks.push([]);
  weeks.at(-1).push(d);
}

const W = 1080, H = 300, X = 50, Y = 118;
const P = 980 / weeks.length; // distance between cells
const S = P * 0.79; // cell size
const f = (n) => +n.toFixed(1);

// The snake goes down one week and up the next. It starts and ends outside the card.
const OUT = 8;
let path = `M${f(X + S / 2 - OUT * P)} ${f(Y + S / 2)}`;
weeks.forEach((_, i) => {
  const x = f(X + i * P + S / 2), top = f(Y + S / 2), bottom = f(Y + S / 2 + 6 * P);
  path += i % 2 ? `L${x} ${bottom}L${x} ${top}` : `L${x} ${top}L${x} ${bottom}`;
});
path += `h${f(OUT * P)}`;
const LENGTH = OUT + weeks.length * 7 - 1 + OUT; // in cells

const themes = {
  dark: { bg: "#0C0F1D", ink: "#F6F7FF", soft: "#9AA3C7", cell: "#171C36", levels: ["#5B2350", "#A62F63", "#F2556B", "#FFB347"], snake: "#3AD0FF", head: "#F6F7FF" },
  light: { bg: "#E9EBF5", ink: "#171A2E", soft: "#565D7E", cell: "#D5DAEB", levels: ["#F7B3BF", "#F57C93", "#E8344F", "#A3123F"], snake: "#1583D8", head: "#171A2E" },
};
for (const [theme, C] of Object.entries(themes)) {
  let body = `<clipPath id="c"><rect width="${W}" height="${H}" rx="18"/></clipPath><g clip-path="url(#c)"><rect width="${W}" height="${H}" fill="${C.bg}"/>`;
  let food = "";
  weeks.forEach((week, i) => {
    for (const { dow, n } of week) {
      const x = f(X + i * P), y = f(Y + dow * P);
      const cell = `x="${x}" y="${y}" width="${f(S)}" height="${f(S)}" rx="4"`;
      body += `<rect ${cell} fill="${C.cell}"/>`;
      if (!n) continue;
      const eaten = ((OUT + i * 7 + (i % 2 ? 6 - dow : dow)) / LENGTH) * LOOP;
      const level = Math.min(3, Math.floor(Math.sqrt(n / peak) * 4));
      food += `<rect class="f" style="animation-delay:${eaten.toFixed(2)}s;transform-origin:${f(X + i * P + S / 2)}px ${f(Y + dow * P + S / 2)}px" ${cell} fill="${C.levels[level]}"/>`;
    }
    const m = week[0].date.slice(5, 7);
    if (i && i < weeks.length - 1 && weeks[i - 1][0].date.slice(5, 7) !== m) body += text(NAMES[+m - 1], f(X + i * P), f(Y + 7 * P + 24), 19, "r", C.soft);
  });
  const stroke = `pathLength="${LENGTH}" d="${path}" fill="none" stroke-width="${f(S * 0.9)}" stroke-linecap="round" stroke-linejoin="round"`;
  body += food + `<path class="s" ${stroke} stroke="${C.snake}"/><path class="h" ${stroke} stroke="${C.head}"/>`;
  const sum = total.toLocaleString("en-US");
  body += text(sum, 50, 78, 58, "b", C.ink) + text("contributions in 12 months", f(50 + width(sum, 58, "b") + 16), 78, 25, "r", C.soft) + "</g>";

  const style = `<style>.f{animation:f ${LOOP}s infinite}@keyframes f{0%{transform:scale(1.5)}1.2%,55%{transform:scale(0)}58%{transform:scale(1.25)}60%,100%{transform:none}}.s{stroke-dasharray:6 ${LENGTH};stroke-dashoffset:6;animation:s ${LOOP}s linear infinite}@keyframes s{to{stroke-dashoffset:${6 - LENGTH}}}.h{stroke-dasharray:.1 ${LENGTH};animation:h ${LOOP}s linear infinite}@keyframes h{to{stroke-dashoffset:-${LENGTH}}}@media(prefers-reduced-motion:reduce){.f{animation:none}.s,.h{display:none}}</style>`;
  writeFileSync(new URL(`../assets/activity-${theme}.svg`, import.meta.url),
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img"><title>${total} contributions in 12 months</title>${style}${body}</svg>\n`);
}
console.log(`Activity: ${total} contributions`);
