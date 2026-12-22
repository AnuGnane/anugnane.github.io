# anugnane.github.io

Anu Gnana's portfolio. Plain HTML and CSS served by GitHub Pages from the root of `main`. No build step, no framework, no dependencies; `.nojekyll` tells Pages to serve the files as they are.

The site lists Anu's projects, with case studies and the App Store link, support and privacy pages for Shiftie and Shunt. It is maintained by pull requests: each passes the check below, and Anu approves and merges it; a merge to `main` is live within a minute or two. `HOLIDAY.md` is the record of the October 2026 holiday (6 to 23 October), when scheduled cloud agents worked its queue one package a run and merged their own PRs under its rules.

## Layout

- `index.html` — the home page: the `<!-- Anu: your words here -->` intro block, the projects list and the "Also" list.
- **How these were built**, on the home page between Projects and "Also": one row in the projects' markup, with a `media-type` panel and no status pill, linking `projects/agent-workflow.html`, the case study on how the projects are built with AI agents; it is not a project, so it stays out of the status order.
- `projects/` — one case study per project, `projects/<name>.html`, plus an empty `projects/.gitkeep`.
- `shiftie/` — Shiftie's link pages: `index.html` (the **Get Shiftie** page), `privacy.html` and `support.html`, the App Store privacy and support URLs.
- `shiftie/play/` — Shiftie's daily puzzles in the browser, on the same boards as the app. `engine.js` is a port of the app's generator and `words.js` its Everyday words in order; `game.js` has the rules, the shared text and the links; `play.js` draws the board. `fraunces.woff2` is a subset of the app's font, under the licence beside it. If the app's generator or Everyday words change, change these too and run `node scripts/shiftie-boards.mjs <path to shift-game>`, which compiles the app's own Swift and compares every board.
- `shunt/` — Shunt's pages: `index.html` (the **Get Shunt** page), and `support.html` and `privacy.html`, the App Store support and privacy policy URLs. They began as the texts in section 1 of the Outbound repo's `docs/APPSTORE.md`; since 16 November 2026 these pages are the only copy, and that file says to change the privacy page whenever what Shunt sends to Game Center changes.
- **Game pages**: `shiftie/index.html` and `shunt/index.html` each carry a `rel="canonical"` link and a JSON-LD block (`VideoGame` and `MobileApplication`: name, description, price 0, the App Store link, author) for search engines; it holds no rating or review figures, since there are none to cite. Every Shiftie and Shunt page, case studies included, has the Smart App Banner meta (`apple-itunes-app`) with its app's App Store id, so Safari on an iPhone offers the app at the top of the page. `404.html` has none, as it would show on every unmatched path, not only on challenge links.
- `.well-known/apple-app-site-association` — the AASA file Apple's CDN fetches for Shiftie's `/challenge/*` Universal Links. `apple-app-site-association` at the root is the legacy fallback copy. Both are byte for byte the reference copies in the `shift-game` repo's `web/` folder, because the app ID and the paths are defined by that app; when they change there, copy them here unedited.
- `404.html` — GitHub Pages serves it for every unmatched path, so it is also where Shiftie's `/challenge/*` links land on a device without the app: a `/challenge/` path goes straight to the same board in `shiftie/play/`, which offers iPhones an **Open it there** `shift://` link; any other path shows "Not found". Its links are root-absolute because it is served at any depth.
- `.nojekyll` — serves the files as they are, which keeps `.well-known/` published.
- `img/` — the screenshots the home page and the case studies show, each from its project's own repo, live site or App Store screenshots (Shunt's dark-mode board is captured from the app the same way as its App Store screenshots), plus the 1200×630 Open Graph pictures: `share.jpg` for the home page and the pages outside `projects/`, and one `share-<name>.jpg` per case study, each set in the site's type and colours beside that project's own picture from `img/`.
- `sitemap.xml` — every page's public URL for search engines (a folder's `index.html` as the folder), all but `404.html`. `robots.txt` allows everything and names the sitemap.
- `favicon.svg` — the site icon.
- `styles.css` — the one stylesheet. Colours are tokens on `:root`, with a dark set under `prefers-color-scheme: dark`; `--accent` is the one accent colour.
- `scripts/check.mjs` — the gate. `scripts/shiftie-boards.mjs` — the proof that the browser Shiftie's boards are the app's, and the checksum the gate holds them to. `scripts/shiftie-play.test.mjs` — tests of its rules.
- `README.md` — this file. `HOLIDAY.md` — the holiday queue and its rules.

## Adding a project

1. Add an `<li class="project">` to `index.html` under **Projects** (`<ul class="projects">`). Each has a `<div class="media">` with a screenshot from the project's own repo or site in `img/` (about 960 px wide for a landscape picture, WebP, under 200 KB, with `width`, `height`, `loading="lazy"` and real alt text; a `<picture>` with a `prefers-color-scheme: dark` `<source>` where the repo has a dark one; no picture in the repo means a `media-type` panel set in the project's own words, never a placeholder), then a `<div class="body">` with an `<h3>` holding the name and a `<span class="status">` pill (`status-live` for Live or Released; plain for In App Review or In development), one line from the project's own README, and a `<p class="links">`: the primary action (live link, Play, App Store) as `<a class="button">`, then the case study, the game's own page (Shiftie and Shunt) and the repo as plain links. Leave out a link where none exists, and the repo link where the repo is private (Shiftie and Shunt have none).
2. For a case study, copy `index.html`'s `<head>` into `projects/<name>.html`, give it its own `<title>` (`<Name> — Anu Gnana`), its own description meta, saying only what the page says, a `<link rel="canonical">` with the same URL as `og:url`, and its own `img/share-<name>.jpg` as `og:image` (1200×630, under about 150 KB, in the style of the others) with an `og:image:alt` to match and the same URL as `twitter:image`, link the stylesheet as `../styles.css`, open `<main class="prose">` with the `<p class="crumb"><a href="../">Anu Gnana</a></p>` link home, end with a `<footer>` saying which of the project's docs the page is from, link the page from the row as "Case study", and add its URL to `sitemap.xml`.
3. Say only what the project's repo says. Screenshots only from the project's own repo or docs; never a placeholder.
4. Rows go in status order: Live, then App Store pending, then In development.
5. A project whose repo has no README goes under "Also" (`<ul class="also">`) by name only, with no link.
6. Leave the `<!-- Anu: your words here -->` block in `index.html` as it is; it is Anu's to fill.
7. Run the check.

## Check before you commit

```
node scripts/check.mjs
node --test scripts/
```

It walks every `.html` file, checks that every internal `href`, `src` and `srcset`, and every `og:image` and `twitter:image` on this site, resolves, that a page with `og:image` has a `twitter:image` with the same URL, that every page has a `<title>` and a `lang`, that a canonical link resolves and matches `og:url`, that every JSON-LD block parses, that `sitemap.xml` lists every page but `404.html` and nothing that does not resolve, that `robots.txt` names the sitemap, and that the browser Shiftie's boards still match the app's, prints one result line, and exits 1 on any problem.
