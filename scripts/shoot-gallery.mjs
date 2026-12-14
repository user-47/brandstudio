#!/usr/bin/env node
/**
 * Saves the design gallery (/b/<brand>/gallery) as PNGs, for reviewing designs and comparing them
 * before and after a change. Needs `npm run dev` running and Chrome or Edge installed.
 *
 *   npm run gallery -- <brand> [--out <dir>] [--base http://localhost:3000] [--compare <dir>]
 *
 * Writes <out>/<style>.png (a sheet per design style) and <out>/specimens/<style>--<specimen>.png
 * (exact canvas pixels). --compare <dir> lists specimens whose pixels differ from an earlier run.
 * The password comes from STUDIO_PASSWORD or .env.local.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { chromium } from "playwright-core";

const args = process.argv.slice(2);
const flag = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : fallback;
};
const brand = args.find((a, i) => !a.startsWith("--") && !args[i - 1]?.startsWith("--"));
if (!brand) {
  console.error("Usage: npm run gallery -- <brand> [--out <dir>] [--base <url>] [--compare <dir>]");
  process.exit(1);
}
const base = flag("base", "http://localhost:3000");
const out = path.resolve(flag("out", path.join("exports", "gallery", brand)));
const compare = flag("compare");

function password() {
  if (process.env.STUDIO_PASSWORD) return process.env.STUDIO_PASSWORD;
  const env = existsSync(".env.local") ? readFileSync(".env.local", "utf8") : "";
  const m = env.match(/^STUDIO_PASSWORD=(.*)$/m);
  return m ? m[1].trim().replace(/^["']|["']$/g, "") : "";
}

async function launch() {
  for (const channel of ["chrome", "msedge"]) {
    try {
      return await chromium.launch({ channel });
    } catch {}
  }
  if (process.env.CHROME_PATH) return chromium.launch({ executablePath: process.env.CHROME_PATH });
  throw new Error("No Chrome or Edge found. Install one, or set CHROME_PATH.");
}

const browser = await launch();
try {
  const page = await browser.newPage({ viewport: { width: 1700, height: 1200 } });
  page.on("pageerror", (e) => console.error("Page error:", e.message));
  await page.goto(`${base}/login`);
  await page.fill('input[type="password"]', password());
  await Promise.all([page.waitForURL((u) => !u.pathname.startsWith("/login")), page.press('input[type="password"]', "Enter")]);
  const res = await page.goto(`${base}/b/${brand}/gallery`, { timeout: 180_000 });
  if (!res?.ok()) throw new Error(`Gallery returned ${res?.status()} (is the brand id right, and is this a dev server?)`);
  await page.waitForSelector('[data-gallery="done"]', { timeout: 180_000 });

  mkdirSync(path.join(out, "specimens"), { recursive: true });
  const specimens = await page.$$eval("canvas[data-specimen]", (els) => els.map((c) => [c.dataset.specimen, c.toDataURL("image/png")]));
  for (const [id, url] of specimens) writeFileSync(path.join(out, "specimens", `${id}.png`), Buffer.from(url.split(",")[1], "base64"));
  for (const section of await page.$$("section[data-style]")) {
    const id = await section.getAttribute("data-style");
    await section.screenshot({ path: path.join(out, `${id}.png`) });
  }
  const issues = await page.$$eval("#gallery-issues li", (els) => els.map((e) => e.textContent));
  console.log(`Saved ${specimens.length} specimens and ${(await page.$$("section[data-style]")).length} sheets to ${out}`);
  console.log(issues.length ? `Contrast issues (${issues.length}):\n  ${issues.join("\n  ")}` : "No contrast issues.");
  const warnings = await page.$$eval("#gallery-warnings li", (els) => els.map((e) => e.textContent));
  console.log(warnings.length ? `Template warnings (${warnings.length}):\n  ${warnings.join("\n  ")}` : "No template warnings.");

  if (compare) {
    const changed = specimens
      .map(([id]) => id)
      .filter((id) => {
        const a = path.join(path.resolve(compare), "specimens", `${id}.png`);
        return !existsSync(a) || !readFileSync(a).equals(readFileSync(path.join(out, "specimens", `${id}.png`)));
      });
    console.log(changed.length ? `Changed since ${compare} (${changed.length}):\n  ${changed.join("\n  ")}` : `Identical to ${compare}.`);
  }
  if (issues.length) process.exitCode = 2;
} finally {
  await browser.close();
}
