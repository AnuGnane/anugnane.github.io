// The rules of a game in the browser: moves, undo, the shared text and the links that open a
// board. No DOM in here; play.js draws it. "The app" is shift-game.
import { customPuzzle, dailyPuzzle, dailySizes, dateOf, dayNumber, findWords, SIZES, slide } from "./engine.js";

export const PLAY_URL = "https://anugnane.github.io/shiftie/play/";

/**
 * A board in play. `slide` is a drag: one move however far it goes, as in the app. `step` is
 * an arrow press: presses along the same line, one after another, are one move together, so
 * the arrows can match any drag. `undo` never lowers the count, as in the app's Daily.
 */
export function newGame(puzzle, saved) {
  const { edge, words } = puzzle;
  const { history, moves } = readSave(saved, edge);
  const game = {
    cells: history.reduce((cells, move) => slide(cells, edge, move), [...puzzle.cells]),
    moves,
    found: null,
    stepping: false,

    get solved() { return words.every((word) => game.found.has(word)); },
    get canUndo() { return history.length > 0 && !game.solved; },

    slide(move) {
      if (game.solved) return;
      if (move.offset % edge !== 0) {
        history.push(move);
        game.moves += 1;
      }
      game.stepping = false;
      settle(move);
    },

    step(move) {
      if (game.solved) return;
      const last = history.at(-1);
      if (game.stepping && last.axis === move.axis && last.index === move.index) {
        const offset = last.offset + move.offset;
        history.pop();
        // Back where the presses began: no move at all, like a drag that ends where it began.
        if (offset % edge === 0) game.moves -= 1;
        else history.push({ ...move, offset });
        game.stepping = offset % edge !== 0;
      } else {
        history.push(move);
        game.moves += 1;
        game.stepping = true;
      }
      settle(move);
    },

    /** Takes back the last move and returns the slide that did it, or null. */
    undo() {
      if (!game.canUndo) return null;
      const { offset, ...line } = history.pop();
      const back = { ...line, offset: -offset };
      game.stepping = false;
      settle(back);
      return back;
    },

    save: () => ({ moves: game.moves, history: history.map((m) => [m.axis, m.index, m.offset]) }),
  };

  function settle(move) {
    game.cells = slide(game.cells, edge, move);
    game.found = findWords(game.cells, edge, words);
  }
  game.found = findWords(game.cells, edge, words);
  return game;
}

/** A saved game's moves, or a fresh start when it is missing or makes no sense. */
function readSave(saved, edge) {
  const fresh = { moves: 0, history: [] };
  if (!Array.isArray(saved?.history) || !Number.isInteger(saved.moves) || saved.moves < saved.history.length ||
    !saved.history.every(Array.isArray)) return fresh;
  const history = saved.history.map(([axis, index, offset]) => ({ axis, index, offset }));
  const sound = history.every((m) =>
    ["row", "column"].includes(m.axis) && Number.isInteger(m.offset) && Number.isInteger(m.index) && m.index >= 0 && m.index < edge);
  return sound ? { moves: saved.moves, history } : fresh;
}

/**
 * What a link opens: today's boards with no query, `?size=`, a shared or challenge
 * `?day=yyyymmdd&size=&moves=`, or a friend's own puzzle `?code=`. A damaged link opens
 * today's 5×5 and says so. `rival` is the sender's move count, when it is a believable one.
 */
export function readLink(query, today) {
  const params = new URLSearchParams(query);
  const todays = (edge, broken) =>
    ({ puzzle: dailyPuzzle(today, edge), day: today, broken, sent: false, rival: null });
  const count = Number(params.get("moves"));
  const rival = Number.isInteger(count) && count >= 1 && count <= 9999 ? count : null;

  if (params.has("code")) {
    const code = params.get("code");
    const puzzle = customPuzzle(code);
    return puzzle ? { puzzle, code, broken: false, sent: true, rival } : todays(5, true);
  }
  const edge = Number(params.get("size") ?? 5);
  const day = params.get("day") ?? today;
  if (params.has("link") || !SIZES.includes(edge) || !dateOf(day)) return todays(5, true);
  // An undated size the day does not have, such as Sunday's 10×10 on a Monday, is not a daily.
  if (!params.has("day")) return todays(dailySizes(today).includes(edge) ? edge : 5, false);
  return { puzzle: dailyPuzzle(day, edge), day, broken: false, sent: true, rival };
}

export const movesPhrase = (moves) => `${moves} ${moves === 1 ? "move" : "moves"}`;

/** ShiftShareFormat.string for a solved board, then a link that opens the same board. */
export function shareText({ puzzle, day, code }, moves) {
  const { edge, par, words } = puzzle;
  const number = day && dayNumber(day);
  const total = words.length;
  const board = code ? `code=${encodeURIComponent(code)}` : `day=${day}&size=${edge}`;
  return [
    `Shiftie ${number ? `#${number} ` : ""}· ${edge}×${edge} · ${movesPhrase(moves)} (par ${par})`,
    `${"🟩".repeat(total)} ${total}/${total}`,
    `${PLAY_URL}?${board}&moves=${moves}`,
  ].join("\n");
}

/** ShiftCompletionOverlay.parVerdict, in the words VoiceOver gets for a miss. */
export function parVerdict(moves, par) {
  if (moves < par) return `Beat par by ${par - moves}`;
  return moves === par ? "Made par" : `${moves - par} over par`;
}

/** What a screen reader hears after a slide, as the app's slideAnnouncement. */
export function spokenSlide(game, { axis, index }, before) {
  const edge = Math.sqrt(game.cells.length);
  const letters = game.cells.filter((_, cell) => (axis === "row" ? Math.floor(cell / edge) : cell % edge) === index);
  const list = (label, from, without) => {
    const words = [...from.keys()].filter((word) => !without.has(word)).sort();
    return words.length ? ` ${label} ${words.join(", ")}.` : "";
  };
  return `${axis === "row" ? "Row" : "Column"} ${index + 1}: ${letters.join(" ")}. ${movesPhrase(game.moves)}.` +
    list("Found", game.found, before) + list("Lost", before, game.found);
}
