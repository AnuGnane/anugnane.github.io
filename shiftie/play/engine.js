// Shiftie's boards, ported from the app so that a day's board here is the app's board for that
// day. Each function names the Swift it follows (shift-game, ShiftGame/ShiftGame/Core).
// No DOM in here: scripts/check.mjs and the tests run it in Node.
import { words as everyday } from "./words.js";

const MASK = (1n << 64n) - 1n;
const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const DAY_MS = 86400000;

const DAILY_SIZES = [5, 6, 8];
/** BoardSize: every size a challenge link may name. */
export const SIZES = [5, 6, 7, 8, 9, 10];
/** BoardSize.sundayBoardStart: the first Sunday with a 10×10. */
const SUNDAY_BOARD_START = "20270103";
/** ShiftShareFormat.epochComponents: 1 July 2026 is day 1, for good. */
const EPOCH = Date.UTC(2026, 6, 1);

// --- Days: a "stamp" is yyyymmdd on the UTC calendar, as in the app's links ---------------

export function stampOf(date) {
  return date.toISOString().slice(0, 10).replaceAll("-", "");
}

/** The UTC midnight a stamp names, or null when it is not a real day. */
export function dateOf(stamp) {
  const m = /^(\d{4})(\d{2})(\d{2})$/.exec(stamp ?? "");
  if (!m) return null;
  const date = new Date(Date.UTC(+m[1], m[2] - 1, +m[3]));
  return !Number.isNaN(date.getTime()) && stampOf(date) === stamp ? date : null;
}

/** ShiftShareFormat.dayNumber, or null before day 1. */
export function dayNumber(stamp) {
  const days = (dateOf(stamp) - EPOCH) / DAY_MS;
  return days >= 0 ? days + 1 : null;
}

/** BoardSize.dailySizes(on:). */
export function dailySizes(stamp) {
  const sunday = dateOf(stamp).getUTCDay() === 0;
  return sunday && stamp >= SUNDAY_BOARD_START ? [...DAILY_SIZES, 10] : DAILY_SIZES;
}

/** Milliseconds from `now` to the next UTC midnight, when the boards change. */
export function untilNextDay(now) {
  return DAY_MS - (now % DAY_MS);
}

// --- Drawing a board ----------------------------------------------------------------------

/** SeededGenerator: SplitMix64. */
function generator(seed) {
  let state = seed & MASK;
  const next = () => {
    state = (state + 0x9e3779b97f4a7c15n) & MASK;
    let z = state;
    z = ((z ^ (z >> 30n)) * 0xbf58476d1ce4e5b9n) & MASK;
    z = ((z ^ (z >> 27n)) * 0x94d049bb133111ebn) & MASK;
    return z ^ (z >> 31n);
  };
  /** `Int(rng.next() % UInt64(n))` */
  return (n) => Number(next() % BigInt(n));
}

/** DailyCurve.range: [fewest words, most words, shallowest scramble, deepest scramble]. */
const CURVE = {
  5: [3, 4, 4, 8],
  6: [5, 6, 8, 14],
  7: [5, 7, 11, 18],
  8: [6, 8, 14, 22],
  9: [7, 9, 18, 28],
  10: [8, 10, 22, 34],
};

/** DailyCurve.interpolate: Monday is rank 0, Sunday rank 6. All positive, so Math.round agrees. */
const interpolate = (low, high, rank) => Math.round(low + (rank / 6) * (high - low));

/** DailyGenerator.selectWords. */
function selectWords(pool, count, longest, draw) {
  const bag = pool.filter((word) => word.length <= longest);
  const chosen = [];
  while (chosen.length < count && bag.length) {
    const [word] = bag.splice(draw(bag.length), 1);
    if (!chosen.some((other) => other.includes(word) || word.includes(other))) chosen.push(word);
  }
  return chosen;
}

/** DailyGenerator.scrambleMoves, one move. The three draws must stay in this order. */
function scrambleMove(edge, draw) {
  const axis = draw(2) === 0 ? "row" : "column";
  const index = draw(edge);
  return { axis, index, offset: draw(edge) || 1 };
}

/** DailyGenerator: lay the words in rows, fill the rest, then scramble until it is unsolved. */
function build(words, edge, depth, draw) {
  let cells = words.flatMap((word) => [...word.padEnd(edge)]);
  while (cells.length < edge * edge) cells.push(" ");
  cells = cells.map((letter) => (letter === " " ? ALPHABET[draw(26)] : letter));
  const solution = cells.join("");
  // The app draws every scramble move before it applies one; drawing as we go is the same order.
  for (let i = 0; i < depth; i++) cells = slide(cells, edge, scrambleMove(edge, draw));
  for (let i = 0; i < edge * edge && isSolved(cells, edge, words); i++)
    cells = slide(cells, edge, scrambleMove(edge, draw));
  return { edge, words, par: depth, cells: cells.join(""), solution };
}

/** DailyGenerator.puzzle(for:size:): the board every player has for this day and size. */
export function dailyPuzzle(stamp, edge) {
  const date = dateOf(stamp);
  const [year, month, day] = [date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate()].map(BigInt);
  // DailySeed.seed, then the per-size salt.
  const seed = ((year * 73856093n) & MASK) ^ ((month * 19349663n) & MASK) ^ day;
  const draw = generator(seed ^ ((BigInt(edge) * 0x100000001b3n) & MASK));
  const rank = (date.getUTCDay() + 6) % 7;
  const [fewest, most, shallow, deep] = CURVE[edge];
  const words = selectWords(everyday, interpolate(fewest, most, rank), edge, draw);
  return build(words, edge, interpolate(shallow, deep, rank), draw);
}

/** CustomPuzzleCodec.decode and ChallengeLoader's checks: a friend's own puzzle, or null. */
export function customPuzzle(code) {
  let payload;
  try {
    payload = atob(code.replaceAll("-", "+").replaceAll("_", "/"));
  } catch {
    return null;
  }
  const [version, size, seed, list, ...rest] = payload.split("|");
  if (version !== "1" || rest.length || !/^\d{1,2}$/.test(size) || !/^\d{1,20}$/.test(seed ?? "")) return null;
  const edge = Number(size);
  if (!SIZES.includes(edge) || BigInt(seed) > MASK) return null;
  const words = (list ?? "").split(",").filter(Boolean);
  // Letters only, as the app's Create screen allows; the words arrive in a link anyone can write.
  const fits = words.every((word) => /^[A-Z]+$/.test(word) && word.length >= 3 && word.length <= edge);
  if (!words.length || words.length > edge || !fits) return null;
  return build(words, edge, edge * 3, generator(BigInt(seed)));
}

// --- Playing a board ----------------------------------------------------------------------

/** The cells of a row, left to right, or a column, top to bottom. */
export function lineCells(edge, axis, index) {
  return Array.from({ length: edge }, (_, i) => (axis === "row" ? index * edge + i : i * edge + index));
}

/** ShiftGrid.apply: positive slides right or down, and letters wrap. Returns new cells. */
export function slide(cells, edge, { axis, index, offset }) {
  const line = lineCells(edge, axis, index);
  const moved = [...cells];
  line.forEach((cell, i) => {
    moved[line[(((i + offset) % edge) + edge) % edge]] = cells[cell];
  });
  return moved;
}

/** WinDetector.placements: each found word with the cells it reads along, rows before columns. */
export function findWords(cells, edge, words) {
  const lines = ["row", "column"].flatMap((axis) =>
    Array.from({ length: edge }, (_, index) => lineCells(edge, axis, index)));
  const read = lines.map((line) => line.map((cell) => cells[cell]).join(""));
  const found = new Map();
  for (const word of words) {
    const at = read.findIndex((letters) => letters.includes(word));
    if (at < 0) continue;
    const start = read[at].indexOf(word);
    found.set(word, lines[at].slice(start, start + word.length));
  }
  return found;
}

function isSolved(cells, edge, words) {
  return findWords(cells, edge, words).size === words.length;
}
