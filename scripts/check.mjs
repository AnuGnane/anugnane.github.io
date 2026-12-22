// The gate (HOLIDAY.md): every internal link and image (src, srcset and the og:image and
// twitter:image share picture) resolves, a page with og:image has a matching twitter:image,
// and every page has a <title> and a lang. A canonical link resolves and matches og:url,
// every JSON-LD block parses, sitemap.xml lists every page but 404.html and nothing that
// does not resolve, and robots.txt points to it. The browser Shiftie's boards are still the
// app's (scripts/shiftie-boards.mjs). Node only, no packages.
import { readdirSync, readFileSync, statSync, existsSync } from "node:fs";
import { join, dirname, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { CHECKSUM, checksum } from "./shiftie-boards.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const skip = new Set([".git", "node_modules"]);

function pages(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    if (skip.has(name)) continue;
    const path = join(dir, name);
    if (statSync(path).isDirectory()) out.push(...pages(path));
    else if (name.endsWith(".html")) out.push(path);
  }
  return out;
}

function resolves(from, ref) {
  const clean = decodeURIComponent(ref.split("#")[0].split("?")[0]);
  if (clean === "") return true;
  const target = clean.startsWith("/") ? join(root, clean) : resolve(dirname(from), clean);
  if (!existsSync(target)) return false;
  if (statSync(target).isDirectory()) return existsSync(join(target, "index.html"));
  return true;
}

const site = "https://anugnane.github.io/";
const problems = [];
let refs = 0;
const files = pages(root);

for (const file of files) {
  const rel = relative(root, file);
  const html = readFileSync(file, "utf8").replace(/<!--[\s\S]*?-->/g, "");
  const title = html.match(/<title>([\s\S]*?)<\/title>/i);
  if (!title || title[1].trim() === "") problems.push(`${rel}: no <title>`);
  if (!/<html[^>]*\slang="[^"]+"/i.test(html)) problems.push(`${rel}: no lang on <html>`);
  const found = [];
  for (const [, attr, ref] of html.matchAll(/\s(href|src)="([^"]*)"/gi)) found.push([attr, ref]);
  // A <source srcset> (the dark picture) is a comma list of "url [descriptor]".
  for (const [, list] of html.matchAll(/\ssrcset="([^"]*)"/gi))
    for (const part of list.split(",")) found.push(["srcset", part.trim().split(/\s+/)[0]]);
  // The share image is an absolute URL on this site, so check it as the root-relative path.
  for (const [, prop, url] of html.matchAll(/<meta\s+(?:property|name)="((?:og|twitter):image)"\s+content="https:\/\/anugnane\.github\.io(\/[^"]*)"/gi))
    found.push([prop, url]);
  // The canonical URL is absolute too: it resolves, and says the same as og:url.
  const canonical = html.match(/<link\s+rel="canonical"\s+href="([^"]*)"/i)?.[1];
  if (canonical !== undefined) {
    if (!canonical.startsWith(site)) problems.push(`${rel}: canonical "${canonical}" is not on ${site}`);
    else found.push(["canonical", canonical.slice(site.length - 1)]);
    const ogUrl = html.match(/<meta\s+property="og:url"\s+content="([^"]*)"/i)?.[1];
    if (ogUrl !== undefined && ogUrl !== canonical) problems.push(`${rel}: canonical "${canonical}" differs from og:url "${ogUrl}"`);
  }
  // Structured data for search engines has to be valid JSON to count at all.
  for (const [, json] of html.matchAll(/<script\s+type="application\/ld\+json">([\s\S]*?)<\/script>/gi)) {
    try { JSON.parse(json); } catch (e) { problems.push(`${rel}: JSON-LD does not parse (${e.message})`); }
  }
  // A page with a share image names the same picture for X (twitter:image) as for og:image.
  const metaContent = (prop) =>
    html.match(new RegExp(`<meta\\s+(?:property|name)="${prop}"\\s+content="([^"]*)"`, "i"))?.[1];
  const ogImage = metaContent("og:image");
  const twitterImage = metaContent("twitter:image");
  if (ogImage !== undefined && twitterImage === undefined) problems.push(`${rel}: og:image but no twitter:image`);
  else if (ogImage !== undefined && twitterImage !== ogImage)
    problems.push(`${rel}: twitter:image="${twitterImage}" differs from og:image="${ogImage}"`);
  for (const [attr, ref] of found) {
    if (/^(https?:|mailto:|tel:|data:|#)/i.test(ref) || ref.startsWith("//")) continue;
    refs++;
    if (!resolves(file, ref)) problems.push(`${rel}: ${attr}="${ref}" does not resolve`);
  }
}

// sitemap.xml lists every page by its public URL (a folder's index.html as the folder),
// except 404.html, which is no page of its own; every URL in it resolves.
const urlOf = (rel) => site + rel.split("\\").join("/").replace(/(^|\/)index\.html$/, "$1");
const sitemapPath = join(root, "sitemap.xml");
if (!existsSync(sitemapPath)) problems.push("sitemap.xml: missing");
else {
  const locs = [...readFileSync(sitemapPath, "utf8").matchAll(/<loc>([^<]*)<\/loc>/g)].map((m) => m[1].trim());
  for (const loc of locs) {
    refs++;
    if (!loc.startsWith(site) || !resolves(sitemapPath, "/" + loc.slice(site.length)))
      problems.push(`sitemap.xml: ${loc} does not resolve`);
  }
  for (const file of files) {
    const rel = relative(root, file);
    if (rel === "404.html") continue;
    if (!locs.includes(urlOf(rel))) problems.push(`sitemap.xml: ${urlOf(rel)} (${rel}) is not listed`);
  }
}
const robots = join(root, "robots.txt");
if (!existsSync(robots) || !readFileSync(robots, "utf8").includes(`Sitemap: ${site}sitemap.xml`))
  problems.push(`robots.txt: missing, or no "Sitemap: ${site}sitemap.xml" line`);

if (checksum() !== CHECKSUM)
  problems.push("shiftie/play: the boards no longer match the app's; run scripts/shiftie-boards.mjs");

for (const p of problems) console.error(p);
const line = `check: ${files.length} pages, ${refs} internal links and images, ${problems.length} problems`;
console.log(problems.length ? `${line} (FAIL)` : `${line} (OK)`);
process.exit(problems.length ? 1 : 0);
