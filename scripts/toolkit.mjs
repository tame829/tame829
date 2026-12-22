// Finds the tools used in repositories where I have commits, and adds new ones to the README.
// Private repositories need the PROFILE_TOKEN secret. Only tool names are published:
// repository names are never written to the README, to tools.json or to the public log.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { C, text, width } from "./lib.mjs";

const LOGIN = "tame829";
const root = new URL("../", import.meta.url);
const read = (p) => readFileSync(new URL(p, root), "utf8");
const catalog = JSON.parse(read("scripts/catalog.json"));
const token = process.env.PROFILE_TOKEN || process.env.GITHUB_TOKEN;

async function api(path, raw = false) {
  const res = await fetch(`https://api.github.com/${path}`, {
    headers: { authorization: `bearer ${token}`, "user-agent": LOGIN, accept: raw ? "application/vnd.github.raw+json" : "application/vnd.github+json" },
  });
  if ([404, 409, 451].includes(res.status)) return null; // gone, empty or blocked
  if (!res.ok) throw new Error(`GitHub API error ${res.status}`);
  return raw ? res.text() : res.json();
}

async function repositories() {
  const base = process.env.PROFILE_TOKEN ? "user/repos?affiliation=owner,collaborator,organization_member" : `users/${LOGIN}/repos?type=all`;
  const all = [];
  for (let page = 1; ; page++) {
    const batch = await api(`${base}&per_page=100&page=${page}`);
    all.push(...(batch ?? []));
    if (!batch || batch.length < 100) break;
  }
  return all.filter((r) => !r.fork && r.full_name.toLowerCase() !== `${LOGIN}/${LOGIN}`);
}

const MANIFEST = /(^|\/)(package\.json|pubspec\.yaml|requirements[^/]*\.txt|pyproject\.toml|composer\.json|pom\.xml|build\.gradle(\.kts)?)$/;
function dependencies(path, body) {
  if (/(package|composer)\.json$/.test(path)) {
    try {
      const j = JSON.parse(body);
      return Object.keys({ ...j.dependencies, ...j.devDependencies, ...j.require, ...j["require-dev"] });
    } catch { return []; }
  }
  if (path.endsWith("pubspec.yaml")) return [...body.matchAll(/^ {2}([a-z_0-9]+):/gm)].map((m) => m[1]);
  if (path.endsWith(".txt")) return [...body.matchAll(/^([A-Za-z0-9_.-]+)/gm)].map((m) => m[1].toLowerCase());
  if (path.endsWith(".toml")) return [...body.matchAll(/^\s*"?([A-Za-z0-9_-]+)(?=[\s"'=<>~![])/gm)].map((m) => m[1].toLowerCase());
  return [...body.matchAll(/spring-boot-starter(-web)?/g)].map((m) => m[0]);
}

async function toolsIn(repo) {
  const mine = await api(`repos/${repo.full_name}/commits?author=${LOGIN}&per_page=1`);
  if (!mine?.length) return [];
  const [langs, tree] = await Promise.all([
    api(`repos/${repo.full_name}/languages`),
    api(`repos/${repo.full_name}/git/trees/${encodeURIComponent(repo.default_branch)}?recursive=1`),
  ]);
  const paths = (tree?.tree ?? []).filter((f) => f.type === "blob" && !/(^|\/)(node_modules|vendor)\//.test(f.path)).map((f) => f.path);
  const deps = new Set();
  for (const path of paths.filter((p) => MANIFEST.test(p)).slice(0, 40)) {
    const body = await api(`repos/${repo.full_name}/contents/${path.split("/").map(encodeURIComponent).join("/")}`, true);
    if (body) for (const d of dependencies(path, body)) deps.add(d);
  }
  // Mobile projects contain generated native code. It doesn't count as a language I wrote.
  const generated = deps.has("flutter") || deps.has("react-native") ? ["Java", "Kotlin", "Swift", "C++", "HTML"] : [];
  const languages = Object.keys(langs ?? {}).filter((l) => !generated.includes(l));
  return catalog.filter((t) =>
    t.langs.includes("*") || t.langs.some((l) => languages.includes(l)) || t.deps.some((d) => deps.has(d)) ||
    (t.files && paths.some((p) => new RegExp(t.files).test(p)))).map((t) => t.id);
}

const known = new Set(JSON.parse(read("scripts/tools.json")));
const before = known.size;
const repos = await repositories();
let used = 0;
for (const repo of repos) {
  const found = await toolsIn(repo);
  if (found.length) used++;
  for (const id of found) known.add(id); // tools are only ever added, never dropped
}
const tools = catalog.filter((t) => known.has(t.id));

mkdirSync(new URL("assets/toolkit/", root), { recursive: true });
const colours = { Languages: C.gold, Web: C.aqua, Mobile: C.coral, Backend: "#B9E38B", Data: C.gold, "Testing and delivery": C.aqua };
tools.forEach((t, i) => {
  const w = Math.round(width(t.label, 21, "m") + 68);
  const col = colours[t.group];
  const delay = ((i % 9) * 0.35).toFixed(2);
  const style = `<style>.i{animation:i 3.2s ${delay}s ease-in-out infinite;transform-origin:26px 24px}@keyframes i{0%,40%,100%{transform:none}12%{transform:translateY(-4px) rotate(-10deg) scale(1.12)}26%{transform:translateY(1px) rotate(6deg)}}.e{stroke-dasharray:16 84;animation:e 4s ${delay}s linear infinite}@keyframes e{to{stroke-dashoffset:-100}}@media(prefers-reduced-motion:reduce){*{animation:none!important}}</style>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="48" viewBox="0 0 ${w} 48" role="img"><title>${t.label}</title>${style}<rect x="1" y="1" width="${w - 2}" height="46" rx="11" fill="${C.bg}" stroke="${C.mid}" stroke-width="2"/><rect class="e" pathLength="100" x="1" y="1" width="${w - 2}" height="46" rx="11" fill="none" stroke="${col}" stroke-width="2" stroke-linecap="round"/><g class="i"><path transform="translate(14 12)" fill="${col}" d="${t.icon}"/></g>${text(t.label, 50, 31, 21, "m", C.ink)}</svg>\n`;
  writeFileSync(new URL(`assets/toolkit/${t.id}.svg`, root), svg);
});

const block = [...new Set(tools.map((t) => t.group))].map((g) =>
  `**${g}**\n\n<p>\n${tools.filter((t) => t.group === g).map((t) => `  <img src="assets/toolkit/${t.id}.svg" height="38" alt="${t.label}" />`).join("\n")}\n</p>`).join("\n\n");
const readme = read("README.md");
const next = readme.replace(/<!-- toolkit:start -->[\s\S]*<!-- toolkit:end -->/, () => `<!-- toolkit:start -->\n${block}\n<!-- toolkit:end -->`);
if (!next.includes("toolkit:start")) throw new Error("Toolkit markers are missing from README.md");
writeFileSync(new URL("README.md", root), next);
writeFileSync(new URL("scripts/tools.json", root), JSON.stringify(tools.map((t) => t.id), null, 1) + "\n");
console.log(`Toolkit: ${tools.length} tools (${tools.length - before} new) from ${used} repositories with my commits`);
