import "server-only";
import { Evidence, analyzeConfig, analyzeCss } from "./css";
import { USER_AGENT, pool } from "./http";
import type { Progress, RepoSource } from "./types";

/**
 * Reads a brand's website repo on GitHub: design tokens (CSS variables, Tailwind config,
 * theme.json, Shopify settings), fonts (next/font, @font-face), brand docs and READMEs, page
 * copy, and logo files. Public repos need no token; private ones need a fine-grained token with
 * read-only Contents access (per brand, or GITHUB_TOKEN for the whole studio).
 *
 * Nothing from the repo is ever executed: configs are read as text.
 */

const MAX_FILES = 70;
const MAX_FILE_CHARS = 30_000;
const MAX_TOTAL_CHARS = 380_000;

export interface RepoRef {
  owner: string;
  repo: string;
  ref?: string;
  subpath?: string;
}

export function parseRepoUrl(input: string): RepoRef {
  const s = input.trim().replace(/\.git$/, "").replace(/\/$/, "");
  const m = s.match(/^(?:https?:\/\/)?(?:www\.)?github\.com\/([\w.-]+)\/([\w.-]+)(?:\/tree\/([^/]+)(?:\/(.+))?)?$/i) ?? s.match(/^([\w.-]+)\/([\w.-]+)$/);
  if (!m) throw new Error("Use a GitHub repo link like https://github.com/owner/repo");
  return { owner: m[1], repo: m[2], ref: m[3], subpath: m[4] };
}

const SKIP = /(^|\/)(node_modules|\.next|\.nuxt|\.svelte-kit|dist|build|out|vendor|coverage|\.git|\.github|\.vercel|\.netlify|__tests__|test|tests|e2e|cypress|storybook-static)\//i;
const SKIP_FILE = /(\.min\.|\.map$|lock\.(json|yaml)$|\.lock$|-lock\.|\.d\.ts$|\.test\.|\.spec\.|\.stories\.)/i;

/** How much a file is likely to tell us about the brand, or 0 to skip it. */
export function scoreFile(path: string, size: number): number {
  if (SKIP.test(path) || SKIP_FILE.test(path) || size > 400_000) return 0;
  const p = path.toLowerCase();
  const name = p.split("/").pop()!;
  if (/(^|\/)(brand|style[-_ ]?guide|voice|tone|guidelines?|identity|messaging|copy[-_ ]?guide)[^/]*\.(md|mdx|txt)$/.test(p)) return 100;
  if (/^tailwind\.config\.(js|ts|cjs|mjs)$/.test(name) || name === "theme.json") return 92;
  if (/(^|\/)config\/settings_(data|schema)\.json$/.test(p)) return 80; // Shopify themes
  if (/(^|\/)(tokens?|theme|colors?|palette|design[-_]?system|brand)\.(ts|js|json|css|scss)$/.test(p)) return 88;
  if (/\.(css|scss|sass|less)$/.test(name)) return /(global|main|theme|variables|tokens|base|app|style)s?\.(s?css|sass|less)$/.test(name) ? 85 : 25;
  if (/(^|\/)(app|src\/app)\/layout\.(tsx|jsx|js)$|(^|\/)pages\/_(app|document)\.(tsx|jsx|js)$|(^|\/)(app|src)\/fonts?\.(ts|js)$/.test(p)) return 75;
  if (p === "readme.md") return 60;
  if (/(^|\/)(locales?|i18n|messages)\/en[^/]*\.json$/.test(p)) return 50;
  if (name === "package.json" && !p.includes("/")) return 40;
  if (/(^|\/)(content|posts|blog|journal|docs|data)\/.*\.(md|mdx)$/.test(p)) return 34;
  if (/(^|\/)(app|src\/app|pages|src\/pages)\/.*(page|index)\.(tsx|jsx|astro|vue|svelte)$/.test(p)) return 32;
  if (/(^|\/)(components|sections|blocks)\/.*(hero|about|footer|header|mission|story|cta|features|services|testimonials?)[^/]*\.(tsx|jsx|astro|vue|svelte|liquid)$/.test(p)) return 28;
  if (/\.(md|mdx)$/.test(name) && !p.includes("/")) return 30;
  return 0;
}

export function isLogoPath(path: string) {
  return !SKIP.test(path) && /\.(svg|png)$/i.test(path) && /(logo|wordmark|emblem|brandmark|logotype|brand\/|mark\.svg|favicon\.svg)/i.test(path);
}

export interface RepoResult {
  repo: RepoSource;
  evidence: Evidence;
  logos: { path: string; fetch: () => Promise<Buffer | null> }[];
  warnings: string[];
}

export async function readRepo(input: string, token: string | undefined, progress: Progress): Promise<RepoResult> {
  const ref = parseRepoUrl(input);
  const auth = token || process.env.GITHUB_TOKEN;
  const headers: Record<string, string> = { "user-agent": USER_AGENT, accept: "application/vnd.github+json", "x-github-api-version": "2022-11-28" };
  if (auth) headers.authorization = `Bearer ${auth}`;
  const api = async (path: string) => {
    const r = await fetch(`https://api.github.com${path}`, { headers, signal: AbortSignal.timeout(20_000) });
    if (r.status === 404) throw new Error(auth ? "Repo not found, or the token can't read it." : "Repo not found. If it's private, add a GitHub token with read access.");
    if (r.status === 401) throw new Error("GitHub rejected the token.");
    if (r.status === 403 || r.status === 429) throw new Error("GitHub rate limit reached. Add a token or try again later.");
    if (!r.ok) throw new Error(`GitHub answered ${r.status}.`);
    return r.json();
  };

  progress(`Opening github.com/${ref.owner}/${ref.repo}`);
  const meta = (await api(`/repos/${ref.owner}/${ref.repo}`)) as { default_branch: string; description: string | null; homepage: string | null; private: boolean };
  const branch = ref.ref ?? meta.default_branch;
  const tree = (await api(`/repos/${ref.owner}/${ref.repo}/git/trees/${encodeURIComponent(branch)}?recursive=1`)) as { tree: { path: string; type: string; size?: number }[]; truncated: boolean };
  const warnings: string[] = [];
  if (tree.truncated) warnings.push("The repo is very large; only part of its file list was read.");

  const prefix = ref.subpath ? ref.subpath.replace(/\/$/, "") + "/" : "";
  const blobs = tree.tree.filter((t) => t.type === "blob" && t.path.startsWith(prefix)).map((t) => ({ path: t.path, rel: t.path.slice(prefix.length), size: t.size ?? 0 }));

  const raw = async (path: string): Promise<Buffer | null> => {
    const url = auth
      ? `https://api.github.com/repos/${ref.owner}/${ref.repo}/contents/${path.split("/").map(encodeURIComponent).join("/")}?ref=${encodeURIComponent(branch)}`
      : `https://raw.githubusercontent.com/${ref.owner}/${ref.repo}/${encodeURIComponent(branch)}/${path.split("/").map(encodeURIComponent).join("/")}`;
    const r = await fetch(url, { headers: auth ? { ...headers, accept: "application/vnd.github.raw" } : { "user-agent": USER_AGENT }, signal: AbortSignal.timeout(20_000) }).catch(() => null);
    return r?.ok ? Buffer.from(await r.arrayBuffer()) : null;
  };

  const picks = blobs
    .map((b) => ({ ...b, score: scoreFile(b.rel, b.size) }))
    .filter((b) => b.score > 0)
    .sort((a, b) => b.score - a.score || a.size - b.size);
  // Keep variety: at most 12 CSS files and 14 content files.
  const caps = { css: 12, content: 14 };
  const chosen: typeof picks = [];
  for (const p of picks) {
    if (chosen.length >= MAX_FILES) break;
    const kind = /\.(s?css|sass|less)$/.test(p.rel) ? "css" : p.score <= 34 ? "content" : null;
    if (kind && caps[kind]-- <= 0) continue;
    chosen.push(p);
  }

  progress(`Reading ${chosen.length} files from the repo`);
  const ev = new Evidence();
  const files: { path: string; content: string }[] = [];
  let total = 0;
  const contents = await pool(chosen, 6, async (f) => ({ f, body: await raw(f.path) }));
  for (const { f, body } of contents) {
    if (!body) continue;
    const text = body.toString("utf8");
    if (/\.(s?css|sass|less)$/.test(f.rel)) analyzeCss(text, ev, f.rel);
    else analyzeConfig(text, ev, f.rel);
    if (total >= MAX_TOTAL_CHARS) continue;
    const content = text.length > MAX_FILE_CHARS ? text.slice(0, MAX_FILE_CHARS) + "\n[…trimmed]" : text;
    total += content.length;
    files.push({ path: f.rel, content });
  }

  const logos = blobs
    .filter((b) => isLogoPath(b.rel) && b.size < 2_000_000)
    .sort((a, b) => Number(b.rel.endsWith(".svg")) - Number(a.rel.endsWith(".svg")) || a.rel.length - b.rel.length)
    .slice(0, 6)
    .map((b) => ({ path: b.rel, fetch: () => raw(b.path) }));

  return {
    repo: {
      url: `https://github.com/${ref.owner}/${ref.repo}`,
      description: meta.description ?? "",
      homepage: meta.homepage ?? "",
      files,
      tree: blobs.filter((b) => !SKIP.test(b.rel)).map((b) => b.rel).slice(0, 400),
    },
    evidence: ev,
    logos,
    warnings,
  };
}
