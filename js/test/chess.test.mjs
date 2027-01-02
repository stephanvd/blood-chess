import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { Chess } from "chess.js";
import { ChessError, destinations, loadChess } from "blood-chess";

const chess = await loadChess();
const START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

test("a game is plain data that plays on from a serialised copy", () => {
  const start = chess.open();
  assert.equal(start.fen, START);
  assert.equal(start.legal.length, 20);
  const next = chess.play(structuredClone(chess.play(start, "e4")), "c7c5");
  assert.deepEqual(next.moves, ["e2e4", "c7c5"]);
  assert.deepEqual(next.sans, ["e4", "c5"]);
  assert.deepEqual(start.moves, []);
  assert.deepEqual(chess.undo(next), chess.play(start, "e4"));
  assert.deepEqual(chess.undo(next, 9), start);
  assert.deepEqual(chess.open(JSON.parse(JSON.stringify(next))), next);
});

test("illegal moves and malformed input raise ChessError and leave the instance usable", () => {
  for (const act of [
    () => chess.play("startpos", "e5"),
    () => chess.play("startpos", "e2e5"),
    () => chess.play("startpos", "♞\0"),
    () => chess.play("startpos", ""),
    () => chess.open("nonsense"),
    () => chess.open({ moves: [1] }),
    () => chess.readPgn(""),
    () => chess.readPgn("1. e4 e4"),
    () => chess.perft(START, -1),
    () => chess.writePgn("startpos", { result: "won" }),
    () => chess.writePgn("startpos", { tags: { FEN: "x" } }),
  ]) assert.throws(act, ChessError);
  assert.equal(chess.perft(START, 4), 197281);
});

test("outcomes distinguish finished games from draw claims", () => {
  const mate = chess.open({ moves: ["f2f3", "e7e5", "g2g4", "d8h4"] });
  assert.equal(mate.outcome, "Checkmate");
  assert.ok(mate.over && mate.check);
  const shuffle = ["g1f3", "g8f6", "f3g1", "f6g8"];
  const claim = chess.open({ moves: [...shuffle, ...shuffle] });
  assert.equal(claim.outcome, "ThreefoldClaim");
  assert.equal(claim.over, false);
  const five = chess.open({ moves: Array(4).fill(shuffle).flat() });
  assert.equal(five.outcome, "FivefoldRepetition");
  assert.equal(five.over, true);
});

test("destinations group promotion choices under one square", () => {
  const game = chess.open("7k/1P6/8/8/8/8/8/K7 w - - 0 1");
  assert.deepEqual(destinations(game).get("b7"), ["b8"]);
  assert.deepEqual(game.legal.filter(m => m.promotion).map(m => m.promotion), ["q", "r", "b", "n"]);
});

test("PGN keeps variations, comments and tags", () => {
  const game = chess.readPgn('[White "Ada \\"C\\""] 1. e4 {best ☕} e5 (1... c5 2. Nf3) 2. Nf3 1-0');
  assert.deepEqual(game.tags, { White: 'Ada "C"' });
  assert.equal(game.result, "1-0");
  assert.deepEqual(game.moves, ["e2e4", "e7e5", "g1f3"]);
  assert.equal(game.nodes[1].comment, "best ☕");
  assert.equal(game.nodes[1].children.length, 2);
  assert.equal(chess.open(game).sans.join(" "), "e4 e5 Nf3");
  const text = chess.writePgn(game, { tags: game.tags, result: game.result });
  assert.deepEqual(chess.readPgn(text).tags, game.tags);
  assert.equal(chess.readPgn(text).result, "1-0");
});

test("an engine trap restarts the instance", async t => {
  const bytes = await readFile(new URL("../chess.wasm", import.meta.url));
  const Real = WebAssembly.Instance;
  let boots = 0;
  t.after(() => { WebAssembly.Instance = Real; });
  WebAssembly.Instance = function (...args) {
    const { exports } = new Real(...args);
    if (boots++ > 0) return { exports };
    return { exports: { ...exports, chess_perft() { throw new WebAssembly.RuntimeError("unreachable"); } } };
  };
  const own = await loadChess(bytes);
  assert.throws(() => own.perft(START, 3), ChessError);
  assert.equal(boots, 2);
  assert.equal(own.perft(START, 3), 8902);
});

test("a perft total beyond the safe integer range is refused", async t => {
  const bytes = await readFile(new URL("../chess.wasm", import.meta.url));
  const Real = WebAssembly.Instance;
  let total;
  t.after(() => { WebAssembly.Instance = Real; });
  WebAssembly.Instance = function (...args) {
    const { exports } = new Real(...args);
    const reply = () => new TextEncoder().encode(`{"ok":${total}}`);
    return {
      exports: {
        ...exports,
        chess_size: () => reply().length,
        chess_take(handle, at, size) { new Uint8Array(exports.memory.buffer, at, size).set(reply()); },
      },
    };
  };
  const own = await loadChess(bytes);
  total = "9007199254740991";
  assert.equal(own.perft(START, 1), Number.MAX_SAFE_INTEGER);
  total = "62854969236701747";
  assert.throws(() => own.perft(START, 1), { name: "ChessError", message: /too large/ });
});

test("repeated calls stop growing the WebAssembly memory", async t => {
  const bytes = await readFile(new URL("../chess.wasm", import.meta.url));
  const Real = WebAssembly.Instance;
  let memory;
  t.after(() => { WebAssembly.Instance = Real; });
  WebAssembly.Instance = function (...args) {
    const instance = new Real(...args);
    memory = instance.exports.memory;
    return instance;
  };
  const own = await loadChess(bytes);
  const work = () => {
    let game = own.open();
    for (let i = 0; i < 1500; i++) {
      game = game.over || game.moves.length > 60 ? own.open() : own.play(game, game.legal[i % game.legal.length].uci);
      assert.throws(() => own.play(game, "zz"), ChessError);
    }
    own.readPgn(own.writePgn(game));
  };
  work();
  const settled = memory.buffer.byteLength;
  work();
  work();
  assert.equal(memory.buffer.byteLength, settled);
});

test("random games agree with chess.js on FEN, SAN, captures and mate", () => {
  let seed = 7;
  const random = n => (seed = (seed * 48271) % 2147483647) % n;
  for (let round = 0; round < 40; round++) {
    const reference = new Chess();
    let game = chess.open();
    for (let ply = 0; ply < 100 && !game.over; ply++) {
      const expected = reference.moves({ verbose: true });
      assert.deepEqual(game.legal.map(m => `${m.uci} ${m.san} ${m.capture}`).sort(),
        expected.map(m => `${m.lan} ${m.san} ${m.isCapture() || m.isEnPassant()}`).sort());
      assert.equal(game.check, reference.inCheck());
      const move = expected[random(expected.length)];
      reference.move(move.san);
      game = chess.play(game, random(2) ? move.san : move.lan);
      assert.equal(game.fen.split(" ", 3).join(" "), reference.fen().split(" ", 3).join(" "));
      assert.equal(game.outcome === "Checkmate", reference.isCheckmate());
      assert.equal(game.outcome === "Stalemate", reference.isStalemate());
    }
  }
});
