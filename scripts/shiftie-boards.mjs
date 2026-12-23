// Shiftie's web boards are the app's boards: the proof, and the checksum that keeps it.
//
//   node scripts/shiftie-boards.mjs ../shift-game
//
// compiles the app's own Swift files, unedited, into a throwaway program and compares every
// board of every size for START and the DAYS after it, and some custom puzzles, with
// shiftie/play/engine.js; then the same days with the app repo's Python port. It reads the
// app's repository and writes only to a temporary folder. Run it when the app's generator or
// its Everyday words change, and put the checksum it prints below.
//
// scripts/check.mjs needs no Swift: it checks the engine against CHECKSUM.
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { customPuzzle, dailyPuzzle, dailySizes, SIZES, stampOf } from "../shiftie/play/engine.js";
import { shareText } from "../shiftie/play/game.js";
import { words } from "../shiftie/play/words.js";

const START = "2026-07-01";
const DAYS = 550;
export const CHECKSUM = "33c83d33e57a51bfd23cc3c1bdd6b3341be6c9423bba6f7c93be8686a99efdc9";

const CUSTOM = [
  [5, "1", ["CAT", "HOUSE"]],
  [6, "18446744073709551615", ["GARDEN", "SUN", "PLANT", "TREE", "RIVER", "CUP"]],
  [7, "987654321", ["KITCHEN"]],
  [8, "42", ["MOUNTAIN", "UMBRELLA", "DOG"]],
  [9, "7", ["LIGHTNING", "STORM"]],
  [10, "123456789012345", ["STRAWBERRY", "CREAM", "TEA"]],
].map(([edge, seed, list]) => Buffer.from(`1|${edge}|${seed}|${list.join(",")}`).toString("base64url"));

const line = (name, p) => [name, p.edge, p.par, p.words.join(","), p.cells, p.solution].join(" ");

/** One line per day (its daily sizes and its shared text), per board and per custom puzzle. */
export function dump() {
  const out = [];
  for (let i = 0; i < DAYS; i++) {
    const stamp = stampOf(new Date(Date.parse(START) + i * 86400000));
    const shared = shareText({ puzzle: dailyPuzzle(stamp, 5), day: stamp }, i + 1).split("\n");
    out.push(`${stamp} sizes ${dailySizes(stamp).join(",")} | ${shared[0]} | ${shared[1]}`);
    for (const edge of SIZES) out.push(line(stamp, dailyPuzzle(stamp, edge)));
  }
  for (const code of CUSTOM) out.push(line(code, customPuzzle(code)));
  return out;
}

export const checksum = () => createHash("sha256").update(dump().join("\n")).digest("hex");

const SWIFT_FILES = [
  "Core/Extensions/Calendar+ISO8601UTC", "Core/Models/BoardSize", "Core/Models/DifficultyRating",
  "Core/Models/DifficultyVector", "Core/Models/ShiftGrid", "Core/Models/ShiftMove", "Core/Models/ShiftPuzzle",
  "Core/Models/ThemePackID", "Core/Models/WinDetector", "Core/Models/WordPlacement",
  "Core/Services/CustomPuzzleCodec", "Core/Services/DailyCurve", "Core/Services/DailyGenerator",
  "Core/Services/DailySeed", "Core/Services/SeededGenerator", "Features/Game/ShiftShareFormat",
];

const SWIFT_MAIN = `
import Foundation
struct Pack: Decodable { let words: [String] }
let args = CommandLine.arguments
let pool = try JSONDecoder().decode(Pack.self, from: Data(contentsOf: URL(filePath: args[1]))).words
let start = try Date("${START}T00:00:00Z", strategy: .iso8601)
func line(_ name: String, _ p: ShiftPuzzle) -> String {
    [name, String(p.size.edge), String(p.par ?? -1), p.targetWords.joined(separator: ","),
     String(p.initialCells), String(p.solutionCells)].joined(separator: " ")
}
for i in 0..<${DAYS} {
    let date = start.addingTimeInterval(Double(i) * 86_400 + 43_200)
    let c = Calendar.iso8601UTC.dateComponents([.year, .month, .day], from: date)
    let stamp = String(c.year! * 10_000 + c.month! * 100 + c.day!)
    let sizes = BoardSize.dailySizes(on: date).map { String($0.edge) }.joined(separator: ",")
    let five = DailyGenerator.puzzle(for: date, size: .five, wordPool: pool), count = five.targetWords.count
    let shared = ShiftShareFormat.string(dayNumber: ShiftShareFormat.dayNumber(for: date), size: .five, moves: i + 1,
                                         wordsFound: count, wordsTotal: count, par: five.par)
    print("\\(stamp) sizes \\(sizes) | \\(shared.replacing("\\n", with: " | "))")
    for size in BoardSize.allCases { print(line(stamp, DailyGenerator.puzzle(for: date, size: size, wordPool: pool))) }
}
for code in args.dropFirst(2) {
    let spec = CustomPuzzleCodec.decode(code)!
    print(line(code, DailyGenerator.customPuzzle(id: code, size: spec.size, words: spec.words, seed: spec.seed)))
}
`;

// The Python port has no letters-on-the-board function, so its pieces are put together here.
const PYTHON = `
import datetime, sys
from pathlib import Path
root = Path(sys.argv[1]); sys.path.insert(0, str(root / "tools"))
import check_dailies as c
model, pool = c.read_model(root), c.read_pool(root, "everyday")
pool = pool["words"] if isinstance(pool, dict) else pool
for i in range(${DAYS}):
    date = datetime.date.fromisoformat("${START}") + datetime.timedelta(i)
    for edge in range(5, 11):
        words, par, moves = c.daily_scramble(date, edge, pool, model)
        rng = c.SeededGenerator(c.daily_base_seed(date, model) ^ ((edge * model["size_salt"]) & c.MASK), model["splitmix"])
        c.select_words(pool, len(words), edge, rng)
        cells = list("".join(w.ljust(edge) for w in words).ljust(edge * edge))
        cells = [c.ALPHABET[rng.next() % 26] if x == " " else x for x in cells]
        solution = "".join(cells)
        for move in moves: c.apply_move(cells, edge, move)
        print(date.strftime("%Y%m%d"), edge, par, ",".join(words), "".join(cells), solution)
`;

function compare(name, theirs, ours) {
  const at = ours.findIndex((l, i) => l !== theirs[i]);
  if (at < 0 && ours.length === theirs.length) return console.log(`${name}: ${ours.length} lines, all identical`);
  console.error(`${name}: DIFFERENT at line ${at + 1}\n  theirs ${theirs[at]}\n  ours   ${ours[at]}`);
  process.exitCode = 1;
}

function prove(game) {
  const app = join(game, "ShiftGame/ShiftGame");
  const pool = join(app, "Resources/LevelData/everyday.json");
  const temp = mkdtempSync(join(tmpdir(), "shiftie-boards-"));
  const run = (command, args) =>
    execFileSync(command, args, { encoding: "utf8", maxBuffer: 1 << 26 }).trimEnd().split("\n");
  try {
    writeFileSync(join(temp, "main.swift"), SWIFT_MAIN);
    const program = join(temp, "boards");
    run("swiftc", ["-O", "-o", program, join(temp, "main.swift"), ...SWIFT_FILES.map((f) => join(app, `${f}.swift`))]);
    const ours = dump();
    compare("the app's Swift", run(program, [pool, ...CUSTOM]), ours);
    const boards = ours.filter((l) => /^\d{8} \d/.test(l));
    compare("the app repo's Python", run("python3", ["-B", "-c", PYTHON, game]), boards);
    console.log(`${DAYS} days from ${START}, sizes ${SIZES.join(", ")}, ${CUSTOM.length} custom puzzles, ${words.length} words`);
    // The checksum is of this site's own boards, so it can equal CHECKSUM while the app's differ.
    const state = process.exitCode
      ? " (this site's boards only: the app's differ, see above)"
      : checksum() === CHECKSUM ? " (as recorded)" : " (CHECKSUM needs updating)";
    console.log(`checksum ${checksum()}${state}`);
  } finally {
    rmSync(temp, { recursive: true });
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (!process.argv[2]) throw new Error("usage: node scripts/shiftie-boards.mjs <path to shift-game>");
  prove(resolve(process.argv[2]));
}
