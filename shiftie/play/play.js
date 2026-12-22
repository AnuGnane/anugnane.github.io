// Draws the board and takes the player's drags, taps and keys. The rules are in game.js, the
// boards in engine.js. Progress stays in this browser; nothing is sent anywhere.
import { dailySizes, dateOf, dayNumber, findWords, lineCells, slide, stampOf, untilNextDay } from "./engine.js";
import { movesPhrase, newGame, parVerdict, readLink, shareText, spokenSlide } from "./game.js";

const $ = (id) => document.getElementById(id);
const today = stampOf(new Date());
const link = readLink(location.search, today);
const { puzzle, day, code, rival } = link;
const { edge, words, par } = puzzle;
const isToday = day === today;
const board = $("board");
const calm = matchMedia("(prefers-reduced-motion: reduce)");

// --- Progress, kept in this browser ----------------------------------------------------------

const STORE = "shiftie-play";
const KEPT = 30;
const keyFor = (stamp, size) => `${stamp}-${size}`;
const key = code ? `code-${code}` : keyFor(day, edge);

// Private windows and blocked storage throw; the game then simply forgets.
function readStore() {
  try {
    return JSON.parse(localStorage.getItem(STORE)) ?? {};
  } catch {
    return {};
  }
}
function save() {
  const { [key]: _, ...others } = readStore();
  const kept = Object.entries(others).slice(1 - KEPT);
  try {
    localStorage.setItem(STORE, JSON.stringify({ ...Object.fromEntries(kept), [key]: { ...game.save(), solved: game.solved } }));
  } catch {}
}

const game = newGame(puzzle, readStore()[key]);

// --- The page around the board ---------------------------------------------------------------

const sizeName = `${edge}×${edge}`;
const icon = (path) => `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="${path}"/></svg>`;

function drawPage() {
  $("game").hidden = false;
  $("game").classList.toggle("big", edge > 6);
  if (day) {
    const date = dateOf(day).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "long", timeZone: "UTC" });
    $("title").textContent = [dayNumber(day) && `No. ${dayNumber(day)}`, date].filter(Boolean).join(" · ");
  } else {
    $("title").textContent = "A friend’s puzzle";
  }

  const how = $("how").querySelector("span");
  if (matchMedia("(hover: hover) and (pointer: fine)").matches)
    how.textContent = "Or pick a tile with the arrow keys, and hold Shift to slide it.";

  const notice = link.broken ? "That link didn’t open. It may have been cut short. Here is today’s puzzle instead."
    : !link.sent ? ""
    : rival ? `A friend solved this ${sizeName} in ${movesPhrase(rival)}. Beat that.`
    : code ? `A friend made this ${sizeName} for you.`
    : isToday ? "" : `This is the ${sizeName} from another day.`;
  $("notice").textContent = notice;
  $("notice").hidden = !notice;
  if (link.sent && /iPhone/.test(navigator.userAgent)) {
    $("open-app").hidden = false;
    $("open-app").querySelector("a").href = code
      ? `shift://challenge?code=${encodeURIComponent(code)}`
      : `shift://challenge?seed=${day}&size=${edge}&kind=daily${rival ? `&moves=${rival}` : ""}`;
  }
  $("par").textContent = par;
  drawSizes();
}

function drawSizes() {
  if (!isToday) {
    $("sizes").innerHTML = `<a class="plain" href="./">Play today’s puzzle</a>`;
    return;
  }
  const store = readStore();
  $("sizes").replaceChildren(...dailySizes(today).map((size) => {
    const a = document.createElement("a");
    const solved = size === edge ? game.solved : store[keyFor(today, size)]?.solved === true;
    a.href = size === 5 ? "./" : `?size=${size}`;
    a.innerHTML = `${size}×${size}${solved ? icon("M3 8.5l3.2 3.2L13 5") : ""}`;
    a.ariaLabel = `${size} by ${size}${solved ? ", solved" : ""}`;
    if (size === edge) a.ariaCurrent = "page";
    return a;
  }));
}

// --- The board -------------------------------------------------------------------------------

board.style.setProperty("--edge", edge);
const tiles = Array.from({ length: edge * edge }, (_, cell) => {
  const tile = document.createElement("div");
  tile.className = "tile";
  tile.role = "gridcell";
  tile.tabIndex = -1;
  tile.dataset.cell = cell;
  return tile;
});
for (let r = 0; r < edge; r++) {
  const row = document.createElement("div");
  row.role = "row";
  row.append(...tiles.slice(r * edge, (r + 1) * edge));
  board.append(row);
}
tiles[0].tabIndex = 0;

const wordItems = new Map([...new Set(words)].map((word) => {
  const item = document.createElement("li");
  $("words").append(item);
  return [word, item];
}));

/** Letters, lit words and the word list, for the game's board or a drag's preview of one. */
function paint(cells, found) {
  const wordAt = new Map([...found].flatMap(([word, line]) => line.map((cell) => [cell, word])));
  tiles.forEach((tile, cell) => {
    tile.textContent = cells[cell];
    tile.classList.toggle("lit", wordAt.has(cell));
    tile.ariaLabel = `${cells[cell]}, row ${Math.floor(cell / edge) + 1}, column ${(cell % edge) + 1}` +
      (wordAt.has(cell) ? `, in ${wordAt.get(cell)}` : "");
  });
  for (const [word, item] of wordItems) {
    item.className = found.has(word) ? "found" : "";
    item.innerHTML = `${word}${found.has(word) ? '<span class="spoken">, found</span>' : ""}`;
  }
}

function drawGame() {
  paint(game.cells, game.found);
  $("moves").textContent = game.moves;
  drawKeys();
}

// --- Sliding a line --------------------------------------------------------------------------

let strip = null;

/** Lifts a line off the board so it can move freely; the page sees two copies side by side. */
function lift(axis, index) {
  strip?.drop();
  const line = lineCells(edge, axis, index);
  const [first, second] = [tiles[line[0]], tiles[line[1]]];
  const side = axis === "row" ? "offsetLeft" : "offsetTop";
  const stride = second[side] - first[side];
  const lap = stride * edge;
  const node = document.createElement("div");
  node.id = "strip";
  node.className = axis;
  node.ariaHidden = "true";
  const long = `${lap * 2 - (stride - first.offsetWidth)}px`;
  const [across, down] = [`${first.offsetWidth}px`, `${first.offsetHeight}px`];
  Object.assign(node.style, {
    left: `${first.offsetLeft}px`, top: `${first.offsetTop}px`,
    width: axis === "row" ? long : across, height: axis === "row" ? down : long,
    [axis === "row" ? "gridAutoColumns" : "gridAutoRows"]: axis === "row" ? across : down,
  });
  const copies = [...line, ...line].map((cell) => {
    const copy = tiles[cell].cloneNode(true);
    copy.className = "tile";
    copy.removeAttribute("role");
    copy.removeAttribute("tabindex");
    return copy;
  });
  node.append(...copies);
  board.append(node);
  for (const cell of line) tiles[cell].classList.add("away");

  const place = (travel) => {
    const x = (((travel % lap) + lap) % lap) - lap;
    return axis === "row" ? `translateX(${x}px)` : `translateY(${x}px)`;
  };
  strip = {
    stride,
    /** Moves the line `travel` px from rest and lights each copy as the cell it would land in. */
    move(travel, steps, found) {
      node.style.transform = place(travel);
      const lit = new Set([...found.values()].flat());
      copies.forEach((copy, i) => copy.classList.toggle("lit", lit.has(line[(((i + steps) % edge) + edge) % edge])));
    },
    /** Glides from one travel to another, then gives the line back to the board. */
    async glide(from, to) {
      // One lap can hold both ends only when the glide does not cross it: shift both by whole laps.
      const base = Math.floor(Math.min(from, to) / lap) * lap + lap;
      const at = (travel) => (axis === "row" ? `translateX(${travel - base}px)` : `translateY(${travel - base}px)`);
      if (calm.matches || from === to) return this.drop();
      node.style.transform = at(to);
      const me = this;
      try {
        await node.animate([{ transform: at(from) }, { transform: at(to) }], { duration: 170, easing: "cubic-bezier(.2,.7,.3,1)" }).finished;
      } catch {}
      if (strip === me) me.drop();
    },
    drop() {
      node.remove();
      for (const cell of line) tiles[cell].classList.remove("away");
      strip = null;
    },
  };
  return strip;
}

/** After any move: draw it, say it, keep it, and finish if it solved the board. */
function settle(move, before, undone = false) {
  drawGame();
  save();
  $("live").textContent = (undone ? "Undid. " : "") + spokenSlide(game, move, before);
  if (game.solved) finish();
}

/** One arrow press, on the keyboard or the page. The picked tile goes with its letter. */
function step(axis, offset) {
  if (game.solved || drag || picked === null) return;
  const index = axis === "row" ? Math.floor(picked / edge) : picked % edge;
  const move = { axis, index, offset };
  const before = game.found;
  const lifted = lift(axis, index);
  game.step(move);
  lifted.move(0, offset, game.found);
  lifted.glide(0, offset * lifted.stride);
  follow(move);
  settle(move, before);
}

function undo() {
  if (drag || !game.canUndo) return;
  const before = game.found;
  const [axis, index] = game.save().history.at(-1);
  const lifted = lift(axis, index);
  const back = game.undo();
  // The short way home: a slide of four on a 5×5 comes back as one.
  const offset = back.offset % edge;
  const short = Math.abs(offset) > edge / 2 ? offset - Math.sign(offset) * edge : offset;
  lifted.move(0, short, game.found);
  lifted.glide(0, short * lifted.stride);
  follow({ ...back, offset: short });
  settle(back, before, true);
}

// --- Picking a tile, for the arrows ----------------------------------------------------------

let picked = null;

function pick(cell, focus) {
  if (picked !== null) tiles[picked].classList.remove("picked");
  tiles.forEach((tile) => { tile.tabIndex = -1; });
  picked = cell;
  tiles[cell].tabIndex = 0;
  if (!game.solved) tiles[cell].classList.add("picked");
  if (focus) tiles[cell].focus({ preventScroll: true });
  drawKeys();
}

/** Keeps the picked tile with its letter through a slide. */
function follow({ axis, index, offset }) {
  const line = lineCells(edge, axis, index);
  const at = line.indexOf(picked);
  if (at >= 0) pick(line[(at + offset + edge) % edge], tiles.includes(document.activeElement));
}

const DIRECTION = { "row-1": "left", row1: "right", "column-1": "up", column1: "down" };

function drawKeys() {
  $("undo").disabled = !game.canUndo;
  for (const button of document.querySelectorAll("[data-axis]")) {
    const { axis, offset } = button.dataset;
    const index = axis === "row" ? Math.floor(picked / edge) : picked % edge;
    button.disabled = picked === null;
    button.ariaLabel = `Slide ${axis}${picked === null ? "" : ` ${index + 1}`} ${DIRECTION[axis + offset]}`;
  }
}

$("keys").addEventListener("click", (event) => {
  const button = event.target.closest("button");
  if (button?.id === "undo") undo();
  else if (button) step(button.dataset.axis, Number(button.dataset.offset));
});

board.addEventListener("click", (event) => {
  const tile = event.target.closest("[role=gridcell]");
  if (tile && !dragged && !game.solved) pick(Number(tile.dataset.cell), true);
});
board.addEventListener("focusin", (event) => {
  const cell = event.target.dataset.cell;
  if (cell !== undefined && picked === null && event.target.matches(":focus-visible")) pick(Number(cell), false);
});

const ARROWS = { ArrowLeft: ["row", -1], ArrowRight: ["row", 1], ArrowUp: ["column", -1], ArrowDown: ["column", 1] };

document.addEventListener("keydown", (event) => {
  if (event.altKey || event.target.matches("textarea")) return;
  if (event.key.toLowerCase() === "z" && !event.shiftKey) {
    if (!game.canUndo) return;
    event.preventDefault();
    return undo();
  }
  const arrow = ARROWS[event.key];
  // Arrows work from the board and its buttons, or from nowhere in particular so a player can just start.
  const free = event.target === document.body || board.contains(event.target) || $("keys").contains(event.target);
  if (!arrow || !free || game.solved && !board.contains(event.target) || event.ctrlKey || event.metaKey) return;
  event.preventDefault();
  if (picked === null) return pick(Number(event.target.dataset.cell ?? 0), true);
  if (event.shiftKey) return step(...arrow);
  const [axis, offset] = arrow;
  const [r, c] = [Math.floor(picked / edge), picked % edge];
  const within = (n) => Math.min(Math.max(n + offset, 0), edge - 1);
  pick(axis === "row" ? r * edge + within(c) : within(r) * edge + c, true);
});

// --- Dragging, with the app's numbers (BoardGeometry) ----------------------------------------

const DRAG_START = 6;
const RELEASE = 0.4;
let drag = null;
let dragged = false;

board.addEventListener("pointerdown", (event) => {
  dragged = false;
  if (game.solved || drag || !event.isPrimary || event.button !== 0) return;
  drag = { id: event.pointerId, x: event.clientX, y: event.clientY, line: null, travel: 0, steps: 0 };
});

// On the window: a mouse can leave the board, or let go, before the drag has begun.
addEventListener("pointermove", (event) => {
  if (event.pointerId !== drag?.id) return;
  const [dx, dy] = [event.clientX - drag.x, event.clientY - drag.y];
  if (!drag.line) {
    if (Math.hypot(dx, dy) < DRAG_START) return;
    const axis = Math.abs(dx) > Math.abs(dy) ? "row" : "column";
    const box = board.getBoundingClientRect();
    const along = axis === "row" ? drag.y - box.top : drag.x - box.left;
    const index = Math.min(Math.max(Math.floor((along / box.width) * edge), 0), edge - 1);
    drag.line = { axis, index };
    drag.lifted = lift(axis, index);
    drag.found = game.found;
    dragged = true;
    board.setPointerCapture(event.pointerId);
    board.classList.add("dragging");
  }
  // A finger's line lags it a little, as in the app; a mouse's stays under the pointer.
  drag.travel = (drag.line.axis === "row" ? dx : dy) * (event.pointerType === "mouse" ? 1 : 0.75);
  const steps = Math.trunc(drag.travel / drag.lifted.stride);
  if (steps !== drag.steps) preview(steps);
  drag.lifted.move(drag.travel, drag.steps, drag.found);
});

/** Shows the words a drag would find if it were let go here. */
function preview(steps) {
  drag.steps = steps;
  const cells = slide(game.cells, edge, { ...drag.line, offset: steps });
  drag.found = findWords(cells, edge, words);
  paint(cells, drag.found);
}

function release(event, cancelled) {
  if (event.pointerId !== drag?.id) return;
  const { line, lifted, travel, steps } = drag;
  drag = null;
  board.classList.remove("dragging");
  if (!line) return;
  const left = travel - steps * lifted.stride;
  const bump = Math.abs(left) > lifted.stride * RELEASE ? Math.sign(left) : 0;
  const move = { ...line, offset: cancelled ? 0 : steps + bump };
  const before = game.found;
  const moves = game.moves;
  game.slide(move);
  lifted.move(travel, move.offset, game.found);
  lifted.glide(travel, move.offset * lifted.stride);
  if (game.moves !== moves) settle(move, before);
  else drawGame();
}
addEventListener("pointerup", (event) => release(event, false));
addEventListener("pointercancel", (event) => release(event, true));

// iPhone Safari drops the click of the first tap after a drag when that tap lands where nothing
// listens for touches: Share, after a solve. Listening everywhere is enough (seen on iOS 27.2).
document.addEventListener("touchstart", () => {}, { passive: true });

// --- The end ---------------------------------------------------------------------------------

function drawResult() {
  board.classList.add("over");
  if (picked !== null) tiles[picked].classList.remove("picked");
  $("controls").hidden = true;
  $("result").hidden = false;
  $("solved").textContent = `Solved in ${movesPhrase(game.moves)}`;
  const against = !rival ? ""
    : game.moves < rival ? ` You beat your friend’s ${rival}.`
    : game.moves === rival ? " You matched your friend."
    : ` Your friend took ${rival}.`;
  $("verdict").textContent = `${parVerdict(game.moves, par)}.${against}`;

  if (isToday) {
    const store = readStore();
    const next = dailySizes(today).find((size) => size !== edge && !store[keyFor(today, size)]?.solved);
    if (next) $("next").innerHTML = `<a href="${next === 5 ? "./" : `?size=${next}`}" aria-label="Next: ${next} by ${next}">Next: ${next}×${next}</a>`;
    drawCountdown();
    setInterval(drawCountdown, 20000);
  } else {
    $("next").innerHTML = `<a href="./">Play today’s puzzle</a>`;
  }
}

function finish() {
  drawResult();
  drawSizes();
  [...game.found.values()].flat().forEach((cell, turn) => tiles[cell].style.setProperty("--turn", turn));
  // After the last slide has landed: the ripple, then the result, for eyes and screen readers.
  setTimeout(() => board.classList.add("won"), calm.matches ? 0 : 190);
  setTimeout(() => {
    $("solved").focus({ preventScroll: true });
    $("result").scrollIntoView({ block: "nearest", behavior: calm.matches ? "auto" : "smooth" });
  }, calm.matches ? 0 : 900);
}

function drawCountdown() {
  if (stampOf(new Date()) !== today) {
    $("next").textContent = "";
    $("countdown").innerHTML = `<a href="./">New puzzles are ready</a>`;
    return;
  }
  const minutes = Math.floor(untilNextDay(Date.now()) / 60000);
  const [h, m] = [Math.floor(minutes / 60), minutes % 60];
  $("countdown").textContent = minutes < 1 ? "New puzzles any moment" : `New puzzles in ${h ? `${h} h ` : ""}${m} min`;
}

$("share").addEventListener("click", async () => {
  const text = shareText(link, game.moves);
  if (navigator.share && matchMedia("(pointer: coarse)").matches) {
    try {
      return await navigator.share({ text });
    } catch (error) {
      if (error.name === "AbortError") return;
    }
  }
  try {
    await navigator.clipboard.writeText(text);
    $("shared").textContent = "Copied. Paste it to a friend.";
  } catch {
    $("copy").value = text;
    $("copy").hidden = false;
    $("copy").select();
  }
});

// A tab left open overnight: an untouched board gives way to the new day's.
document.addEventListener("visibilitychange", () => {
  if (!document.hidden && !link.sent && game.moves === 0 && stampOf(new Date()) !== today) location.reload();
});

drawPage();
drawGame();
if (game.solved) {
  $("intro").hidden = !rival && !link.broken;
  $("how").hidden = true;
  drawResult();
}
