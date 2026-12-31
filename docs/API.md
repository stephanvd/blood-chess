# Using blood-chess

The package is named `chess`. It has no package dependencies and requests no capabilities. With [Blood 0.0.28](https://github.com/anomalyco/blood) installed, run this inside your own Blood package to install the core library.

```sh
blood pkg add github:stephanvd/blood-chess@v0.1.0 --path pkg/chess
```

Commit the updated `package.blood` and `package.lock` with your project. Add this test under your package namespace and run `blood test`.

```blood
test "play e4" {
    let p = chess.parse("startpos")?
    let m = p.find("e2e4")?
    assert p.san(m) == "e4"
    assert p.after(m).legal_count() == 20
    assert p.perft(3) == 8902
}
```

## From a position to a game

- [FEN](../pkg/chess/fen.blood) · Use `chess.parse(fen)?` for standard chess or `"startpos"`. Parsing checks structure and immediate legality. It does not prove that the position can be reached from move one. `p.fen()` includes the target square after a double pawn push.
- [Moves](../pkg/chess/notation.blood) · Use `p.legal()`, `p.find(uci)?` or `p.read_san(san)?` before `p.after(m)`. The transition assumes a legal move. Use `m.uci()` and `p.san(m)` for notation. Promotion choices are distinct. Invalid input can fail with `chess.Error.Invalid(reason)`.
- [Games](../pkg/chess/tree.blood) · `chess.Game.new(p)` starts at a position. `g.play(m)?` follows the first matching child or appends a move. `g.pos()` returns the current position. `g.path(g.cursor)` returns its UCI history. The cursor indexes a particular node, even when two branches reach the same position.
- [PGN](../pkg/chess/pgn.blood) · `chess.import_pgn(text)?` accepts one standard game. `g.pgn()` exports normalized text, including nested variations, notes and glyphs. Input and output have a 256 KiB budget and the tree allows 8,191 active moves. Unsupported variants and null moves fail.
- [Validation](../pkg/chess/replay.blood) · `chess.Line { initialFen: "startpos", moves: ["e2e4","c7c5"] }.replay()?` validates each move and returns FEN, legal moves, status and any claim. Keep the line for repetitions.
- [Draws](../pkg/chess/endgame.blood) · `g.adjudicate()` uses the selected history. A dead position means neither side can ever mate even with cooperation. Larger positions may exceed the built-in proof budget. `p.mate_reachability(.Some(50000))` distinguishes a proof, possible mate and unknown. An unbounded search can exhaust memory.

## Counting moves

`p.legal_count()` counts the next moves. `p.perft(depth)` counts legal lines exactly that many plies long, ignoring draw claims. It uses checked 64-bit totals. Keep depths within the counter's range. A terminal position contributes zero at positive depth, and every position contributes one at depth zero.

At five plies remaining, the serial traversal can group legal three-move prefixes by their middle move and count equivalent routes together. This uses temporary, call-local storage. It never keeps completed subtree counts. In pure pawn endings it skips the route table and tracks only the two kings, pawns, side to move and en passant target until promotion.

`p.perft_cached(depth)` is a separate serial entry point. Its bounded table is local to one call.

## Parallel perft

For native applications, add `chess_parallel` alongside `chess` at the same tag. If your application declares a `caps` list, include `.Scheduler` there. The command grants scheduler access to the add-on only.

```sh
blood pkg add github:stephanvd/blood-chess@v0.1.0 --path pkg/chess_parallel --caps Scheduler
```

```blood
test "parallel perft" {
    provide { std.tasks.PoolTasks } {
        let p = chess.parse("startpos")?
        assert chess_parallel.perft(p,5) == 4865609
    }
}
```

If you used the development version, replace `p.perft_parallel(depth)` with `chess_parallel.perft(p,depth)`. The caller provides the task pool. Workers count independent subtrees using the uncached core. Depths below four and pools with one worker use serial perft.

## Run the standalone checks

From the repository root, using Node 24, curl, Clang and wasm-ld for the extra tools, run

```sh
blood check
blood test
blood test --engine native
blood lint
./tests/install.sh
node tests/reference-perft.cjs --deep --parallel --cached
mkdir -p target
blood build endgames.main --release -o target/endgames
./target/endgames
npm install --prefix target/reference --ignore-scripts --no-save chess.js@1.4.0 chessops@0.15.2 playwright-core@1.66.1
export NODE_PATH="$PWD/target/reference/node_modules"
node tests/notation-benchmark.cjs
CHROMIUM=/usr/bin/chromium node --test tests/perft.cjs
```

The installation test creates a temporary Git repository and checks a fresh consumer before and after adding parallel support. To test a published version instead, run `./tests/install.sh github:stephanvd/blood-chess@v0.1.0`.

The browser check uses a local Chromium executable. The reference scripts fetch pinned test files on first use and verify SHA-256 digests. The endgame verifier builds a reverse reachability graph for kings plus at most one other piece. Its graph algorithm and the board share a legal generator, so also run the independent move-count checks.
