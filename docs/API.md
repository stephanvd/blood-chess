# API reference

Everything public in `chess` and `chess_parallel`. New here? Start with [getting started](getting-started.md).

Functions marked *fails* return `chess.Error.Invalid(reason)`. The reason is readable text that you can show to a user.

## Positions

`Position` is a value with no history. Create one with `parse` and move on with `after`.

| | |
|---|---|
| `chess.parse(fen) -> Position` *fails* | Six-field FEN, or `"startpos"`. Checks structure and immediate legality. It does not prove that the position can be reached from move one. |
| `chess.START` | FEN of the starting position |
| `p.fen() -> str` | Includes the target square after every double pawn push |
| `p.white`, `p.half`, `p.full` | Side to move, halfmove clock, move number |
| `p.piece(square) -> u8` | `'P'` for a white pawn, `'p'` for a black one, `0` when empty |
| `p.check() -> bool` | Is the side to move in check |
| `p.attacked(square, by_white) -> bool` | Does that side attack the square |
| `p.after(m) -> Position` | Plays a move. Assumes the move is legal. |
| `p.same(q) -> bool` | Equal for repetition. Ignores the clocks and an en passant square nobody can use. |
| `p.effective_ep() -> u64` | En passant square if a legal capture exists, otherwise `0` |
| `p.place(square, piece)` | Puts a piece on an empty square. Skips every check that `parse` does. |

`p.rights`, `p.ep`, `p.wk` and `p.bk` are public too. They hold castling bits and square numbers in the internal format. Prefer the methods.

## Squares

Squares are numbers on a padded board, so a1 is 21 and h8 is 98. Convert them instead of doing arithmetic.

| | |
|---|---|
| `chess.name(square) -> str` | `"e4"` |
| `chess.square(index) -> u64` | From 0 to 63, with a1 as 0, b1 as 1 and h8 as 63 |
| `chess.index(square) -> u64` | Back to 0 to 63 |
| `chess.inside(square) -> bool` | Is this number on the board |
| `chess.letter(byte) -> str` | Turns a piece byte into text |

## Moves

| | |
|---|---|
| `p.legal() -> Vec<Move>` | All legal moves. Each promotion choice is a separate move. |
| `p.legal_count() -> u64` | The same number without building the list |
| `p.find(uci) -> Move` *fails* | Exact UCI such as `e2e4` or `b7b8q` |
| `p.read_san(text) -> Move` *fails* | SAN, long algebraic, UCI, figurines and common castling spellings |
| `p.san(m) -> str` | SAN with disambiguation, `+` and `#` |
| `m.uci() -> str` | UCI |
| `m.src`, `m.dst`, `m.promotion` | Square numbers, and `'q'`, `'r'`, `'b'`, `'n'` or `0` |

Get moves from `legal`, `find` or `read_san`. Passing anything else to `after` or `san` is a bug.

## Outcomes and draws

| | |
|---|---|
| `g.adjudicate() -> Adjudication` | Uses the history of the selected line. This is the one you usually want. |
| `p.adjudicate(history) -> Adjudication` | The same with your own list of earlier positions |
| `p.outcome(repeats) -> Outcome` | `repeats` counts how often this position occurred, including now |
| `o.is_over() -> bool` | False for `Ongoing` and both claims |
| `o.name() -> str` | The variant name, for JSON and logs |
| `g.status()`, `p.status(repeats)` | English text such as `Checkmate` or `White to move` |

`Adjudication` has `outcome`, `status` and `claim`. The claim is a sentence when a player can announce a move that leads to a draw claim, otherwise it is empty.

| Outcome | Over? |
|---|---|
| `Ongoing` | No |
| `Checkmate`, `Stalemate` | Yes |
| `DeadPosition` | Yes. Neither side can ever mate, even with cooperation. |
| `FivefoldRepetition`, `SeventyFiveMoves` | Yes |
| `ThreefoldClaim`, `FiftyMoveClaim` | No, a player has to claim it |

Dead positions are proven within a fixed work budget. Larger locked positions may come back as `Ongoing`. Call `p.mate_reachability(.Some(50000))` to spend more. It returns a `MateReachability` of `Dead`, `Possible` or `Unknown`. With `.None` the search is unbounded and can exhaust memory.

## Games

A `Game` is a tree of nodes. Node 0 is the starting position and `g.cursor` is the selected node. Node IDs stay the same when you add or remove moves.

| | |
|---|---|
| `chess.Game.new(p) -> Game` | |
| `g.pos() -> Position` | The position at the cursor |
| `g.play(m)` *fails* | Follows an existing continuation or adds one. Fails when the game is full. |
| `g.append_move(m)` *fails* | Always adds a new node, even when the move already exists |
| `g.path(id) -> Vec<str>` | UCI moves from the start to that node |
| `g.promote()` | Makes the selected line the main line |
| `g.detach(id)` | Removes a move and everything after it |
| `g.below(node, ancestor) -> bool` | Is the node on a continuation of the ancestor |
| `g.items() -> Vec<Item>` | Moves and brackets in PGN order, for drawing a move list |
| `n.annotated() -> str` | `"Nf3!"` |
| `n.label(before) -> str` | `"2. Nf3!"` |

`Item` is `Move(id)`, `Open` or `Close`. You can ignore `Next`. Each `Node` has `pos`, `parent`, `children`, `san`, `uci`, `intro`, `note`, `glyph`, `nags` and `marks`.

## PGN

| | |
|---|---|
| `chess.import_pgn(text) -> Game` *fails* | One standard game |
| `g.pgn() -> str` | Normalised text with variations, comments and glyphs |
| `g.tag(name) -> Option<str>` | An unescaped tag value |
| `g.tag_names() -> Vec<str>` | In file order |
| `g.set_tag(name, value)` *fails* | Adds or replaces a tag. `FEN`, `SetUp` and `Result` come from the game itself. |
| `g.result` | `"*"`, `"1-0"`, `"0-1"` or `"1/2-1/2"` |
| `chess.valid_mark(text) -> bool` | Checks an arrow such as `Ge2e4` or a square such as `Rd5` |

`chess.MAX_PGN_BYTES` is 256 KiB, for input and output. `chess.MAX_MOVES` is 8,191 moves across all variations. Null moves and variants fail. Arrows and squares from `%cal` and `%csl` end up in `marks`.

## Lines over the wire

`chess.Line { initialFen, moves }` holds a FEN and UCI moves. `line.replay()` *fails* on the first illegal move and otherwise returns a `chess.Verdict` with `fen`, `legal`, `outcome`, `status` and `claim`. Both derive `std.Json`. Keep the line, because the final FEN alone cannot detect repetition.

## Counting moves

`p.perft(depth)` counts legal lines of exactly that many plies, ignoring draw claims. Depth 0 is 1. A finished game counts as 0 at any greater depth. Totals are checked 64-bit integers, so keep the depth within that range.

`p.perft_cached(depth)` adds a bounded cache that lives for one call. It is often slower. [The article](article.md) explains why, and what happens with five plies remaining.

## Parallel perft

For native applications. Install it next to `chess` at the same tag. If your package declares `caps`, include `.Scheduler`.

```sh
blood pkg add github:stephanvd/blood-chess@v0.2.0 --path pkg/chess_parallel --caps Scheduler
```

```blood
test "parallel perft" {
    provide { std.tasks.PoolTasks } {
        let p = chess.parse("startpos")?
        assert chess_parallel.perft(p,5) == 4865609
    }
}
```

`chess_parallel.perft(p, depth)` uses the task pool you provide. Depths below four and pools with one worker run serially.

## Standalone checks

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

The installation test creates a temporary Git repository and checks a fresh consumer before and after adding parallel support. To test a published version instead, run `./tests/install.sh github:stephanvd/blood-chess@v0.2.0`.

The browser check uses a local Chromium executable. The reference scripts fetch pinned test files on first use and verify SHA-256 digests. The endgame verifier builds a reverse reachability graph for kings plus at most one other piece. Its graph algorithm and the board share a legal generator, so also run the independent move-count checks.
