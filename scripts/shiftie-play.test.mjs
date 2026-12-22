// The browser Shiftie's rules: node --test scripts/
import { test } from "node:test";
import assert from "node:assert/strict";
import { customPuzzle, dailyPuzzle, dailySizes, dateOf, untilNextDay } from "../shiftie/play/engine.js";
import { newGame, readLink, shareText, spokenSlide } from "../shiftie/play/game.js";

const puzzle = () => dailyPuzzle("20261222", 5);
const row = (index, offset) => ({ axis: "row", index, offset });

test("a drag is one move, however far, and undo keeps the count", () => {
  const game = newGame(puzzle());
  game.slide(row(0, 3));
  assert.equal(game.moves, 1);
  game.undo();
  assert.equal(game.cells.join(""), puzzle().cells);
  assert.equal(game.moves, 1);
  assert.equal(game.undo(), null);
});

test("a drag that ends where it began is no move", () => {
  const game = newGame(puzzle());
  game.slide(row(0, 5));
  assert.equal(game.moves, 0);
  assert.equal(game.canUndo, false);
});

test("arrow presses along one line are one move, as one long drag is", () => {
  const game = newGame(puzzle());
  game.step(row(2, 1));
  game.step(row(2, 1));
  assert.equal(game.moves, 1);
  game.step(row(3, 1));
  assert.equal(game.moves, 2);
  game.undo();
  game.undo();
  assert.equal(game.cells.join(""), puzzle().cells);
});

test("arrow presses that bring a line back cost nothing, and keep earlier moves", () => {
  const game = newGame(puzzle());
  game.slide(row(0, 1));
  game.step(row(2, 1));
  game.step(row(2, -1));
  assert.equal(game.moves, 1);
  game.step(row(0, 1));
  assert.equal(game.moves, 2, "a press never joins an earlier drag");
});

test("a press after an undo starts a new move", () => {
  const game = newGame(puzzle());
  game.step(row(1, 1));
  game.step(row(2, 1));
  game.undo();
  game.step(row(1, 1));
  assert.equal(game.moves, 3);
});

test("undoing the scramble solves the board, and a solved board stays put", () => {
  const p = customPuzzle(Buffer.from("1|5|1|CAT,HOUSE").toString("base64url"));
  const game = newGame({ ...p, cells: p.solution.slice(1, 5) + p.solution[0] + p.solution.slice(5) });
  assert.equal(game.solved, false);
  game.slide(row(0, 1));
  assert.equal(game.solved, true);
  assert.deepEqual([...game.found.keys()], ["CAT", "HOUSE"]);
  game.slide(row(0, 1));
  game.undo();
  assert.equal(game.moves, 1);
  assert.equal(game.solved, true);
});

test("a saved game comes back as it was; a damaged one starts afresh", () => {
  const game = newGame(puzzle());
  game.slide(row(0, 3));
  game.slide({ axis: "column", index: 1, offset: -2 });
  game.undo();
  const back = newGame(puzzle(), JSON.parse(JSON.stringify(game.save())));
  assert.deepEqual([back.cells, back.moves, back.canUndo], [game.cells, 2, true]);
  for (const bad of [null, {}, { moves: -1, history: [] }, { moves: 1, history: [["row", 9, 1]] }, { moves: "x", history: 3 }])
    assert.deepEqual([newGame(puzzle(), bad).moves, newGame(puzzle(), bad).cells.join("")], [0, puzzle().cells]);
});

test("the shared text is the app's, with a link to the same board", () => {
  const p = puzzle();
  assert.equal(shareText({ puzzle: p, day: "20261222" }, 4),
    "Shiftie #175 · 5×5 · 4 moves (par 5)\n🟩🟩🟩 3/3\nhttps://anugnane.github.io/shiftie/play/?day=20261222&size=5&moves=4");
  assert.match(shareText({ puzzle: p, code: "abc_-1" }, 1),
    /^Shiftie · 5×5 · 1 move \(par 5\)\n🟩🟩🟩 3\/3\nhttps:\/\/anugnane\.github\.io\/shiftie\/play\/\?code=abc_-1&moves=1$/);
});

test("links: today's, a day's, a friend's, a custom puzzle and damaged ones", () => {
  const today = "20261222";
  const read = (query) => readLink(query, today);
  const brief = ({ puzzle: p, ...rest }) => ({ ...rest, edge: p.edge });
  assert.deepEqual(brief(read("")), { day: today, edge: 5, broken: false, sent: false, rival: null });
  assert.deepEqual(brief(read("?size=8")), { day: today, edge: 8, broken: false, sent: false, rival: null });
  assert.deepEqual(brief(read("?day=20261220&size=10&moves=17")), { day: "20261220", edge: 10, broken: false, sent: true, rival: 17 });
  assert.equal(read("?day=20261220&size=6&moves=0").rival, null);
  assert.equal(read("?day=20261220&size=6&moves=99999").rival, null);
  const code = Buffer.from("1|6|9|GARDEN,SUN").toString("base64url");
  assert.deepEqual(brief(read(`?code=${code}`)), { code, edge: 6, broken: false, sent: true, rival: null });
  for (const bad of ["?day=20261301", "?day=2026122", "?day=20261222&size=4", "?day=20261222&size=five", "?size=4", "?code=@@", "?code=", "?link=broken"])
    assert.deepEqual(brief(read(bad)), { day: today, edge: 5, broken: true, sent: false, rival: null }, bad);
});

test("custom codes that would not fit a board, or carry anything but letters, are refused", () => {
  const code = (payload) => customPuzzle(Buffer.from(payload).toString("base64url"));
  assert.ok(code("1|5|0|CAT"));
  for (const bad of ["2|5|0|CAT", "1|4|0|CAT", "1|11|0|CAT", "1|5|x|CAT", "1|5|18446744073709551616|CAT", "1|5|0|", "1|5|0|AT",
    "1|5|0|GARDEN", "1|5|0|<b>", "1|5|0|CAT,DOG,SUN,CUP,KEY,MAP", "1|5|0|CAT|", "1|5"]) assert.equal(code(bad), null, bad);
});

test("the big board is a Sunday's, from 3 January 2027", () => {
  assert.deepEqual(dailySizes("20261227"), [5, 6, 8]);
  assert.deepEqual(dailySizes("20270103"), [5, 6, 8, 10]);
  assert.deepEqual(dailySizes("20270104"), [5, 6, 8]);
});

test("days are UTC days", () => {
  assert.equal(dateOf("20270229"), null);
  assert.equal(untilNextDay(Date.parse("2026-12-22T23:59:00Z")), 60000);
});

test("a slide is spoken in the app's words", () => {
  const game = newGame(puzzle());
  const before = game.found;
  const move = row(0, 1);
  game.slide(move);
  assert.equal(spokenSlide(game, move, before), `Row 1: ${game.cells.slice(0, 5).join(" ")}. 1 move.`);
  assert.equal(spokenSlide(game, move, new Map([["CAT", []]])), `Row 1: ${game.cells.slice(0, 5).join(" ")}. 1 move. Lost CAT.`);
});

test("an undated size opens only on a day that has it; a dated one always opens", () => {
  assert.equal(readLink("?size=10", "20270103").puzzle.edge, 10);
  for (const query of ["?size=10", "?size=7"]) {
    const link = readLink(query, "20270104");
    assert.deepEqual([link.puzzle.edge, link.broken], [5, false]);
  }
  assert.equal(readLink("?day=20270103&size=10", "20270104").puzzle.edge, 10);
});

test("a friend's puzzle that repeats a word can be solved", () => {
  const { puzzle } = readLink("?code=MXw1fDF8Q0FULENBVA", "20261222");
  assert.deepEqual(puzzle.words, ["CAT", "CAT"]);
  assert.equal(newGame({ ...puzzle, cells: puzzle.solution }).solved, true);
});

test("a save that makes no sense starts afresh", () => {
  const { puzzle } = readLink("", "20261222");
  for (const history of [[null], [7], [["row", 9, 1]]])
    assert.equal(newGame(puzzle, { moves: 3, history }).moves, 0);
});
