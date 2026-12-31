# Building a billion-node-per-second chess library in Blood

To install `chess` with [Blood 0.0.28](https://github.com/anomalyco/blood/releases/tag/v0.0.28), run this in your project.

```sh
blood pkg add github:stephanvd/blood-chess@v0.1.0 --path pkg/chess
```

The core package has no dependencies and needs no host capabilities. [Parallel perft](docs/API.md#parallel-perft) is an optional add-on.

https://github.com/user-attachments/assets/3efdaf77-2005-443b-8810-facf473681c8

*Stephan van Diepen · [Use the library](docs/API.md) · [Run the benchmarks](bench/README.md) · [Every result](bench/RESULTS.md)*

We built a chess library in [Blood](https://github.com/anomalyco/blood) and spent an unreasonable amount of time trying to beat [chessbit](https://github.com/thuijbregts/chessbit) on every position in our benchmark.

We got to 37/37. Then we tried 100 games from Lichess and lost 39 of them.

A few rounds later, we had **337/337**. That told us exactly how fast our code was on the 337 positions we’d spent all that time staring at.

We froze the source, picked a different month of chess games and tried another 100. We timed each position 63 times and compared our median with the faster of two chessbit builds on that position.

![Blood won 98 of 100 unseen positions, including 34 of 34 openings, 31 of 33 middlegames and 33 of 33 endings against the faster chessbit build on each position.](launch/benchmark.png)

**98/100.** On one thread we counted 2.46 billion legal move sequences per second across the new sample.

The first time we tried this, we lost 25 of 33 endgames. This time we won all 33.

One of the two losses came on move 19. White already had two queens.

## We just wanted an analysis board

We’re building Chesslevel for adults trying to get better at chess. We wanted players to see legal destinations as soon as they dragged a piece in the browser. The server would independently validate every move. We were already all in on Blood and [blood-web](https://github.com/anomalyco/blood-web). One rules package could compile to WebAssembly for the board and native code for the server.

Stockfish handles the question “Is this move any good?” Our code handles “Can I play it?”

The second question comes with a spectacularly addictive test.

From the starting position, White has 20 moves. Black has 20 replies to each. Go one ply deeper and there are 8,902 legal sequences. At depth seven there are **3,195,901,860**.

Counting those sequences is called *perft*. If two move orders reach the same position, both count. If a player has no legal moves before the target depth, that branch contributes zero. Perft ignores draw claims. The answer has to be exact.

We started using it to catch bugs. Then we started watching the timer.

We built this with Codex. Here’s how our prompts evolved.

> Go for 100 million
>
> Go for 500 million
>
> Go for 1 billion
>
> Beat chessbit
>
> Beat chessbit on all 37 positions

An extremely normal way to build a web app.

## How we got from 38 million to 2.23 billion

We rebuilt three earlier versions with the same Blood compiler and timed them against the current one. Seven standard positions. One CPU thread. No transposition table. Each pass counts 61,910,367 legal lines.

| Version | Median time | Million leaves/s |
|---|---:|---:|
| Mailbox board, bulk final ply | 1,623.9 ms | 38 |
| Bitboards and grouped replies | 42.6 ms | 1,452 |
| Specialized rook endings | 42.0 ms | 1,473 |
| Current library | 27.7 ms | 2,233 |

That’s about **59×**. Each row is a working revision with multiple changes. We’ve included the [rebuild scripts and patches](bench/history/) so you can pull them apart.

The first version had a perfectly reasonable API for a chess app. Ask for the moves. Play one. Get a new position. Repeat.

We spent a lot of time creating things we’d immediately throw away.

### Stop building boards we’ll never show

Our public position type uses a 120-cell mailbox with padding around the edges. It’s convenient for walking a line, reading a square, and writing chess notation.

The [inner loop](pkg/chess/board.blood) uses 64-bit integers. One bit per square. One mask for each side’s pieces. Pawns, knights and two sets of sliding pieces. A queen belongs to both slider sets.

Now a whole set of legal knight destinations fits in a register.

```blood
let targets = KNIGHTS[i] & allowed
```

If all we need is a count, that’s one `popcount()`. No list of move objects. No square names. No child boards on the last ply.

Rooks and bishops have a harder problem. Their range depends on where the blockers are. For each origin we used a technique called *magic bitboards*. Mask out irrelevant squares, multiply by a carefully chosen number and keep the high bits. That gives us a slot in an attack table.

Here’s [the actual Blood](pkg/chess/sliders.blood).

```blood
@inline(always)
@overflow(wrap)
priv fn SliderIndex.slot(index: SliderIndex, occupied: u64) -> u64 {
    index.offset + (((occupied & index.mask) * index.factor) >> index.shift)
}
```

The wrap matters. We want that multiplication modulo 2⁶⁴. We still want overflow checks on recursive totals.

One thing we loved about Blood was writing the table builder in the same language as the move generator and running it at compile time. One thing we had to think about twice was where those tables would end up.

On native we’re happy to spend 1,088 KiB on 107,648 attack entries plus padding to power-of-two table sizes. On a phone that’s a lot of bytes to ship just to highlight the squares a bishop can reach. The WebAssembly build keeps the compact 4.5 KiB lookup tables. We can check every native entry against the compact implementation.

### A shortcut hiding one ply earlier

Look at these two positions.

![The starting position after Nf3 and after Nh3. Black has the same 20 legal replies in both.](docs/art/knights.png)

White’s knight is on a different square. Black has exactly the same moves.

Why generate them twice?

With two plies left, we work out a baseline for the side about to reply. Which squares can its king escape to? Which pieces are pinned? Where can the sliders reach? Which squares matter for pawn pushes and captures?

Then we split the moving piece’s destinations into groups. Once we’ve ruled out changes to king safety and verified the origin is stable, the easy group comes down to [three lines](pkg/chess/replies.blood).

```blood
let stable = todo & plan.stable
n = stable.popcount() * plan.total
todo = todo ^ stable
```

One multiplication can count a whole pile of legal lines. [MPerft](https://github.com/abulmo/MPerft/blob/4321902f99527ed7983890478622e1538d17d270/mperft.c#L2311-L2322) also exploits unchanged reply counts. What interested us was how much work we could still reuse when the count **did** change.

That’s also why “a billion nodes” needs a definition. These are legal sequences accounted for per second. We don’t allocate a billion positions or run a billion Stockfish evaluations.

### One square over, six bishop moves appear

This is from game five of Kasparov–Deep Blue, 1997. White’s queen starts on e2. We tried two hypothetical moves.

![After Qe3 the bishop on e7 is pinned and Black has 40 replies. After Qd3 the bishop can move to six highlighted squares and Black has 44 replies.](docs/art/pin.png)

After **Qe3**, the bishop on e7 is stuck. Move it and the queen checks the king on e8.

After **Qd3**, the bishop suddenly has six moves. Black’s total goes from 40 to 44.

Wait. Six?

Look at the black pawn on d4. After Qe3 it can advance to d3 or capture the queen on e3. After Qd3 the queen blocks the push and there’s nothing on e3 to capture.

Six gained. Two lost. Four extra replies.

We can lift the queen once, compute the king’s escape squares and reuse that work across its destinations. If leaving the file releases a single pin, we invalidate the affected piece’s mobility. Landing back on the pin line gets a full recount.

We learned that last bit by getting the standard test position known as Kiwipete wrong. An early version of the optimization returned **4,085,643** at depth four. The answer is **4,085,603**. A queen can retreat behind its original square and still pin the same piece.

The fastest wrong answer is surprisingly easy to write.

## The 151 nanoseconds that cost us the sweep

For the head-to-head we pinned each program to the same logical CPU on a Xeon E3-1270 v6. Blood 0.0.28 in release mode, targeting the host CPU for the final runs. Clang 19.1.7 with `-O3 -march=native` for chessbit. We included FEN parsing, rotated the running order, discarded two warmups and took the median of 63 passes per position.

To count a win, we had to beat the faster of two chessbit builds **on each position**.

Our original 37 were seven standard tests plus 30 positions from Kasparov–Deep Blue. We’d spent a lot of time staring at the losses on that list. When we finally got [37/37](bench/runs/development.json), the closest win was 0.80%. On the [repeat](bench/runs/development-repeat.tsv) it was 0.63%.

On the [first run in this standalone repo](bench/runs/baseline.json), the exact same position flipped. Game three, ply 79. Depth four. 565,481 leaves.

| Build | Median |
|---|---:|
| chessbit default | 284.839 µs |
| blood-chess | 284.990 µs |
| chessbit fast | 287.745 µs |

By our own rule, we lost. **36/37.** We’d call that position a practical tie. The gap was 151 nanoseconds over the entire count.

The original 37 were now a regression suite. We needed a test we hadn’t spent all that time optimizing against.

## We lost 25 of 33 endgames

We [froze the first standalone version](https://github.com/stephanvd/blood-chess/commit/5a3485e5524a64fdd5086d648ea1090f2f9e21f9) and took one position from each of 100 rated games in the [January 2013 Lichess database](https://database.lichess.org/). We committed the positions and Stockfish reference counts before timing them.

We won 31 of 34 openings, 22 of 33 middlegames and **8 of 33 endings**.

Our worst loss had six pieces. White had a bare king. With two plies left it was White’s turn, and we were still setting up the machinery for pins.

Good luck pinning anything with a king.

We’d given the endings an extra ply because their trees tend to be smaller. We tried all 33 at depth four as well. [Twelve wins](https://github.com/stephanvd/blood-chess/blob/95afbee/bench/RESULTS.md). Still bad.

We added [simpler paths](pkg/chess/short.blood) for positions where the moving side has no sliding pieces. A knight can give check, but it can’t pin anything. With [one slider each and no knights](pkg/chess/duel.blood), we can work out every possible pin by looking at a single attacker. We also made a 32 KiB table for the squares strictly between two aligned pieces. It’s funny how many times we’d been working out what’s between e1 and e8.

### Two knights, one pawn, 1,338 lines

Try these two openings.

```text
1. Nf3 d5 2. Nc3
1. Nc3 d5 2. Nf3
```

Same position. Black to move. Both paths count.

There are 669 legal ways to play the next two plies from here. We can count them twice, or we can count them once and multiply by two.

With five plies left, we [group legal three-move prefixes](pkg/chess/routes.blood) by the middle move. In this example that’s Black’s d5. Inside that group we look for pairs of independent moves that actually occurred in both orders. We can also combine routes where the same piece takes different paths to the same square.

The tricky bit is deciding what can safely disappear. A capture on the intermediate square leaves a piece missing. A double pawn push might allow en passant. We send those cases down the regular path. The temporary storage holds routes and their multiplicities. We never look up a previously computed subtree score.

By now January had become part of our development set. We beat both chessbit builds on all 137 positions in [one full run](bench/runs/pre-freeze.json) and [again after adding the tests](https://github.com/stephanvd/blood-chess/blob/3c687cc/bench/runs/match.json). The narrowest lead in the second run was 1.87%.

Here’s how much the depth matters. On the same 33 January endings that version won 33/33 at depth five and [21/33 at depth four](https://github.com/stephanvd/blood-chess/blob/3c687cc/bench/runs/endings.json). At four plies the route grouping never runs.

## We lost by 497 nanoseconds

For February we [froze the source](https://github.com/stephanvd/blood-chess/commit/ee168a83a752456f2f7e306402361d7b585d9e9f) and took 100 new positions. [We won 97](https://github.com/stephanvd/blood-chess/blob/3c687cc/bench/RESULTS.md#february-holdout).

Our favorite loss was game 207. White has a king on c6 and pawns on a6 and b6. Black has a king on a8 and exactly one legal move. Five plies deep, there are 189 lines.

We took 4.474 µs against chessbit’s 3.977.

For 189 lines, even the time we spend reading the board matters. Our [FEN parser](pkg/chess/fen.blood) was splitting the board into eight strings and making another little string for every piece just to check that it was a valid letter. Now we read the placement in one pass.

We also stopped building a table of move orders when the only pieces are kings and pawns. A pawn can’t move backward. A king can’t uncover a rook attack if there’s no rook. Our [pawn counter](pkg/chess/pawn_race.blood) carries two sets of pawns, both king squares, the side to move and the en passant square. The instant a pawn promotes, we hand the position back to the full generator.

The middlegame we lost had a knight and three rooks. We were recalculating the same attacks so often that our general reply plan was faster. We now use it for positions like this one.

| February losses | Leaves | Before | After | Faster chessbit build in rematch |
|---|---:|---:|---:|---:|
| 11 · Middlegame | 304,340 | 214.851 µs | 147.587 µs | 194.595 µs |
| 21 · Pawn ending | 4,789 | 19.380 µs | 8.810 µs | 15.378 µs |
| 60 · King against two pawns | 189 | 4.474 µs | 2.315 µs | 3.829 µs |

That got us to [237/237](https://github.com/stephanvd/blood-chess/blob/1cf27a9/bench/RESULTS.md#development-set). Our narrowest win was 0.68%. All development data by then.

## What can you possibly reuse with two legal moves?

We [froze the code again](https://github.com/stephanvd/blood-chess/commit/6f976fd3420ddb1e07f89c499883ef0f9956b53e) and [picked 100 March games](https://github.com/stephanvd/blood-chess/commit/4fda39f524a4394ce504cfab6688cbd32a154c90). We [won 98](https://github.com/stephanvd/blood-chess/blob/1cf27a9/bench/RESULTS.md#march-holdout). Both losses were endgames.

In game 9, Black’s king is on h5. It can go to h6 or g6. Those are Black’s only legal moves. We’d decided that setting up a table to group move orders was a waste of time with fewer than three choices.

Then we looked at these lines.

    45... Kh6 46. b3 Kh7
    45... Kg6 46. b3 Kh7

Either way, the king ends up on h7. Either way, White has 101 legal two-ply continuations. We’d been counting them twice. And b3 is just one of the moves White can play in both lines.

We [lowered the cutoff](pkg/chess/routes.blood) to two.

In game 325, White had a rook against a rook and a bishop. We’d written a shortcut for positions with one sliding piece on each side. But when White moves, only the white rook can pin a black piece to its king. Having a second black piece changes how many replies we need to count. It doesn’t add another way for White to pin something.

We [extended the shortcut](pkg/chess/duel.blood) to handle two defending pieces. For quiet moves, we only recalculate a defender’s reach when the white rook lands on one of its rays.

| March endgame | Before | After | Faster chessbit build in rematch |
|---|---:|---:|---:|
| Game 9 | 113.922 µs | 76.928 µs | 90.441 µs |
| Game 325 | 452.271 µs | 355.737 µs | 420.048 µs |

That got us to [337/337](bench/RESULTS.md#development-set). Our narrowest lead was 1.06%.

## April gets one shot

We [froze the engine](https://github.com/stephanvd/blood-chess/commit/b55fcc36161b04ec8b29013b8105dd74fd1235a5), skipped all 337 known layouts and [committed the 100 April positions and Stockfish counts](https://github.com/stephanvd/blood-chess/commit/470a148ef04615f9b138a9c1aada20eef575ddd4) before timing any of them.

| April positions | Wins | Median speed margin |
|---|---:|---:|
| Openings, depth 4 | 34/34 | +65.81% |
| Middlegames, depth 4 | 31/33 | +32.30% |
| Endings, depth 5 | 33/33 | +66.81% |
| **All new positions** | **98/100** | **+55.07%** |

That last percentage gives each position the same weight. For throughput we divided all the leaves by the median time for a complete pass. We got **2.46 billion leaves/s**. One Xeon. One thread. No transposition table. We [sampled](bench/README.md#rebuild-the-holdout) roughly equal numbers of openings, middlegames and endings. A different mix or a different CPU could change the result.

The two losses are [positions 2 and 5](bench/RESULTS.md#april-positions). In game 4, White has queens on f8 and g6, Black’s king is on e6 and it’s White’s turn. Four plies deep, there are 2,284,065 lines. We lost by 1.55%.

In game 18, the gap was 721 nanoseconds. We’ve learned how much to trust a lead like that.

## The browser had other ideas

When we put the new native numbers next to the [short WebAssembly benchmark](bench/RESULTS.md#short-suite-seven-passes), we had a problem. Under Node, the January build did [623 million leaves/s](https://github.com/stephanvd/blood-chess/blob/95afbee/bench/RESULTS.md#short-suite-seven-passes). The February build did [386 million](https://github.com/stephanvd/blood-chess/blob/3c687cc/bench/RESULTS.md#short-suite-seven-passes). We’d made the server faster and our WebAssembly benchmark slower.

We were asking Blood to make the smallest possible module. We switched the perft build from `--opt z` to `--opt 2` and kept full link-time optimization. The same short test reached [674 million leaves/s in March](https://github.com/stephanvd/blood-chess/blob/1cf27a9/bench/RESULTS.md#short-suite-seven-passes) and **670 million** in April.

We wanted to know what happened after the runtime had a chance to optimize the code. So we [rebuilt the old versions](bench/wasm.cjs) and ran the same seven positions in isolation in Node and Chromium. After 32 warmup passes, the two older builds were much closer. In Chromium our current source did 936 million leaves/s with the size setting and **1.34 billion** with the speed setting.

The bill came to 141,480 bytes for the new module, up from 60,133 bytes in February. That’s an uncompressed benchmark binary. We’d still measure download time and first interaction on a phone before picking flags for the whole app.

## Does it hold up against the rest of the field?

We ran all 437 positions again, this time with ten builds and seven timed passes. Here’s the throughput in millions of legal lines per second. “Games” is 30 positions from Kasparov–Deep Blue. Stockfish pays for the round trip through its UCI interface, including printing a count for each root move.

| Build | Standard | Games | January | February | March | April |
|---|---:|---:|---:|---:|---:|---:|
| Blood | 2,067.85 | 2,610.24 | 2,469.13 | 2,428.26 | 2,650.45 | 2,433.79 |
| chessbit fast | 1,363.42 | 1,902.47 | 1,540.00 | 1,616.54 | 1,664.98 | 1,550.19 |
| chessbit | 1,332.67 | 1,857.81 | 1,525.44 | 1,604.59 | 1,631.30 | 1,550.29 |
| Gigantua | 1,014.13 | 1,317.67 | 1,166.04 | 1,175.95 | 1,231.25 | 1,161.70 |
| MPerft null | 683.51 | 945.34 | 612.57 | 711.77 | 683.72 | 637.46 |
| MPerft bulk | 604.42 | 757.06 | 524.17 | 613.07 | 631.01 | 571.57 |
| GigaChess | 651.70 | 872.02 | 712.91 | 737.25 | 767.30 | 725.14 |
| cozy-chess | 408.86 | 537.33 | 418.45 | 440.88 | 459.54 | 421.37 |
| Shakmaty | 174.40 | 238.12 | 196.45 | 209.55 | 216.43 | 207.57 |
| Stockfish 19 | 125.36 | 154.99 | 127.84 | 137.79 | 138.53 | 125.96 |

We had the highest throughput in each column. On individual positions we came first in **335/337** on the development set and **98/100** in April.

We also tried [turning on a cache](bench/RESULTS.md#serial-cache-five-passes). From the starting position at depth seven, throughput dropped from 3.69 billion leaves/s to 3.23 billion. On that tree, reusing whole subtrees cost us more than it saved.

The same two April middlegames beat us again. The results that flipped were both from Kasparov–Deep Blue. Game four, ply 74. And of course, game three, ply 79. Our old friend from the 151-nanosecond loss.

If you’ve got a different CPU, we’d love to see [your numbers](bench/README.md#match-and-field). Especially for game three.

[Install the library](docs/API.md) · [Reproduce the benchmark](bench/README.md) · [Inspect all 437 results](bench/RESULTS.md) · [Raw timings](bench/runs/)

---

Original code under [MIT](LICENSE). Article and diagrams © Stephan van Diepen, [CC BY 4.0](LICENSE-ARTICLE). [Sources and acknowledgements](NOTICE.md).
