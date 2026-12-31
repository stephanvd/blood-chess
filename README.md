# Building a billion-node-per-second chess library in Blood

*Stephan van Diepen · [Use the library](docs/API.md) · [Run the benchmarks](bench/README.md) · [Every result](bench/RESULTS.md)*

I built a chess library in [Blood](https://github.com/anomalyco/blood) and spent an unreasonable amount of time trying to beat [chessbit](https://github.com/thuijbregts/chessbit) on every position in my benchmark.

I got to 37/37. Then I tried 100 games from Lichess and lost 39 of them.

So I fixed the slow cases until I had **137/137**. Twice.

At that point I knew exactly how fast my code was on the 137 positions I’d spent all that time staring at.

I froze the source, picked a different month of chess games and tried another 100.

![Blood won 34 of 34 openings, 32 of 33 middlegames and 31 of 33 endings against the faster chessbit build on each position.](launch/benchmark.png)

**97/100.** On one thread, the library counted 2.43 billion legal move sequences per second across the new sample. One of the three losses took 4.474 microseconds. I’ll come back to that one.

## I just wanted an analysis board

I’m building Chesslevel for adults trying to get better at chess. I wanted to drag a piece in the browser, see legal destinations immediately, and have the server independently validate every move. I was already all in on Blood and [blood-web](https://github.com/anomalyco/blood-web). One rules package could compile to WebAssembly for the board and native code for the server.

Stockfish handles the question “Is this move any good?” My code handles “Can I play it?”

The second question comes with a spectacularly addictive test.

From the starting position, White has 20 moves. Black has 20 replies to each. Go one ply deeper and there are 8,902 legal sequences. At depth seven there are **3,195,901,860**.

Counting those sequences is called *perft*. If two move orders reach the same position, both count. If a player has no legal moves before the target depth, that branch contributes zero. Perft ignores draw claims. The answer has to be exact.

I started using it to catch bugs. Then I started watching the timer.

I built this with Codex. Here’s the actual progression of my prompts.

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

## How I got from 38 million to 2.23 billion

I rebuilt three earlier versions with the same Blood compiler and timed them against the current one. Seven standard positions. One CPU thread. No transposition table. Each pass counts 61,910,367 legal lines.

| Version | Median time | Million leaves/s |
|---|---:|---:|
| Mailbox board, bulk final ply | 1,637.3 ms | 38 |
| Bitboards and grouped replies | 42.5 ms | 1,456 |
| Specialized rook endings | 41.4 ms | 1,495 |
| Current library | 27.8 ms | 2,231 |

That’s about **59×**. Each row is a working revision with multiple changes. I’ve included the [rebuild scripts and patches](bench/history/) so you can pull them apart.

The first version had a perfectly reasonable API for a chess app. Ask for the moves. Play one. Get a new position. Repeat.

A lot of work went into creating things I was immediately going to throw away.

### Stop building the board I’m never going to show

My public position has a 120-cell mailbox with padding around the edges. It’s convenient for walking a line, reading a square, and writing chess notation.

The [inner loop](pkg/chess/board.blood) uses 64-bit integers. One bit per square. A mask for my pieces. Another for yours. Pawns, knights and two sets of sliding pieces. A queen belongs to both slider sets.

Now a whole set of legal knight destinations fits in a register.

```blood
let targets = KNIGHTS[i] & allowed
```

If all I need is a count, that’s one `popcount()`. No list of move objects. No square names. No child boards on the last ply.

Rooks and bishops have a harder problem. Their range depends on where the blockers are. For each origin I used a technique called *magic bitboards*. Mask out irrelevant squares, multiply by a carefully chosen number and keep the high bits. That gives me a slot in an attack table.

Here’s [the actual Blood](pkg/chess/sliders.blood).

```blood
@inline(always)
@overflow(wrap)
priv fn SliderIndex.slot(index: SliderIndex, occupied: u64) -> u64 {
    index.offset + (((occupied & index.mask) * index.factor) >> index.shift)
}
```

The wrap matters. I want that multiplication modulo 2⁶⁴. I still want overflow checks on recursive totals.

One thing I loved about Blood was writing the table builder in the same language as the move generator and running it at compile time. One thing I had to think about twice was where those tables would end up.

On native I’m happy to spend 1,088 KiB on 107,648 attack entries plus padding to power-of-two table sizes. On a phone that’s a lot of bytes to ship just to highlight the squares a bishop can reach. The WebAssembly build keeps the compact 4.5 KiB lookup tables. I can check every native entry against the compact implementation.

### A shortcut hiding one ply earlier

Look at these two positions.

![The starting position after Nf3 and after Nh3. Black has the same 20 legal replies in both.](docs/art/knights.png)

White’s knight is on a different square. Black has exactly the same moves.

Why generate them twice?

With two plies left, I work out a baseline for the side about to reply. Which squares can its king escape to? Which pieces are pinned? Where can the sliders reach? Which squares matter for pawn pushes and captures?

Then I split the moving piece’s destinations into groups. Once I’ve ruled out changes to king safety and verified the origin is stable, the easy group comes down to [three lines](pkg/chess/replies.blood).

```blood
let stable = todo & plan.stable
n = stable.popcount() * plan.total
todo = todo ^ stable
```

One multiplication can count a whole pile of legal lines. [MPerft](https://github.com/abulmo/MPerft/blob/4321902f99527ed7983890478622e1538d17d270/mperft.c#L2311-L2322) also exploits unchanged reply counts. What interested me was how much work I could still reuse when the count **did** change.

That’s also why “a billion nodes” needs a definition. These are legal sequences accounted for per second. I don’t allocate a billion positions or run a billion Stockfish evaluations.

### One square over, six bishop moves appear

This is from game five of Kasparov–Deep Blue, 1997. White’s queen starts on e2. I tried two hypothetical moves.

![After Qe3 the bishop on e7 is pinned and Black has 40 replies. After Qd3 the bishop is free and Black has 44.](docs/art/pin.png)

After **Qe3**, the bishop on e7 is stuck. Move it and the queen checks the king on e8.

After **Qd3**, the bishop suddenly has six moves. Black’s total goes from 40 to 44.

Wait. Six?

Look at the black pawn on d4. After Qe3 it can advance to d3 or capture the queen on e3. After Qd3 the queen blocks the push and there’s nothing on e3 to capture.

Six gained. Two lost. Four extra replies.

I can lift the queen once, compute the king’s escape squares and reuse that work across its destinations. If leaving the file releases a single pin, I invalidate the affected piece’s mobility. Landing back on the pin line gets a full recount.

I learned that last bit by getting the standard test position known as Kiwipete wrong. An early version of the optimization returned **4,085,643** at depth four. The answer is **4,085,603**. A queen can retreat behind its original square and still pin the same piece.

The fastest wrong answer is surprisingly easy to write.

## The 151 nanoseconds that cost me the sweep

For the head-to-head I pinned each program to the same logical CPU on a Xeon E3-1270 v6. Blood 0.0.28 in release mode, targeting the host CPU for the final runs. Clang 19.1.7 with `-O3 -march=native` for chessbit. I included FEN parsing, rotated the running order, discarded two warmups and took the median of 63 passes per position.

I made myself beat the faster of two chessbit builds **on each position**.

My original 37 were seven standard tests plus 30 positions from Kasparov–Deep Blue. I’d spent a lot of time staring at the losses on that list. When I finally got [37/37](bench/runs/development.json), the closest win was 0.80%. On the [repeat](bench/runs/development-repeat.tsv) it was 0.63%.

On the [first run in this standalone repo](bench/runs/baseline.json), the exact same position flipped. Game three, ply 79. Depth four. 565,481 leaves.

| Build | Median |
|---|---:|
| chessbit default | 284.839 µs |
| blood-chess | 284.990 µs |
| chessbit fast | 287.745 µs |

By my own rule, I lost. **36/37.** I’d call that position a practical tie. The gap was 151 nanoseconds over the entire count.

The original 37 were now a regression suite. I needed a test I hadn’t spent all that time optimizing against.

## I lost 25 of 33 endgames

I [froze the first standalone version](https://github.com/stephanvd/blood-chess/commit/5a3485e5524a64fdd5086d648ea1090f2f9e21f9) and took one position from each of 100 rated games in the [January 2013 Lichess database](https://database.lichess.org/). I committed the positions and Stockfish reference counts before timing them.

I won 31 of 34 openings, 22 of 33 middlegames and **8 of 33 endings**.

My worst loss had six pieces. White had a bare king. With two plies left it was White’s turn, and I was still setting up the machinery for pins.

Good luck pinning anything with a king.

I’d given the endings an extra ply because their trees tend to be smaller. I tried all 33 at depth four as well. [Twelve wins](https://github.com/stephanvd/blood-chess/blob/95afbee/bench/RESULTS.md). Still bad.

I added [simpler paths](pkg/chess/short.blood) for positions where the moving side has no sliding pieces. A knight can give check, but it can’t pin anything. With [one slider each and no knights](pkg/chess/duel.blood), I can work out every possible pin by looking at a single attacker. I also made a 32 KiB table for the squares strictly between two aligned pieces. It’s funny how many times I’d been working out what’s between e1 and e8.

### Two knights, one pawn, 1,338 lines

Try these two openings.

```text
1. Nf3 d5 2. Nc3
1. Nc3 d5 2. Nf3
```

Same position. Black to move. Both paths count.

There are 669 legal ways to play the next two plies from here. I can count them twice, or I can count them once and multiply by two.

With five plies left, I [group legal three-move prefixes](pkg/chess/routes.blood) by the middle move. In this example that’s Black’s d5. Inside that group I look for pairs of independent moves that actually occurred in both orders. I can also combine routes where the same piece takes different paths to the same square.

The tricky bit is deciding what can safely disappear. A capture on the intermediate square leaves a piece missing. A double pawn push might allow en passant. I send those cases down the regular path. The temporary storage holds routes and their multiplicities. I never look up a previously computed subtree score.

By now January had become part of my development set. I beat both chessbit builds on all 137 positions in [one full run](bench/runs/pre-freeze.json) and [again from the final source](bench/runs/match.json). The narrowest lead in the second run was 1.87%.

Here’s how much the depth matters. On the same 33 January endings I now won 33/33 at depth five and [21/33 at depth four](bench/runs/endings.json). At four plies the route grouping never runs.

## February gets one shot

I [froze the code again](https://github.com/stephanvd/blood-chess/commit/ee168a83a752456f2f7e306402361d7b585d9e9f). Same selection rule, next month of Lichess games. I skipped every known board layout and [committed the 100 new positions and Stockfish counts](https://github.com/stephanvd/blood-chess/commit/30c03448ca8f34ca5e9c6296d94d8b353f5632e4) before timing any of them.

| February positions | Wins | Median speed margin |
|---|---:|---:|
| Openings, depth 4 | 34/34 | +61.72% |
| Middlegames, depth 4 | 32/33 | +30.38% |
| Endings, depth 5 | 31/33 | +60.01% |
| **All new positions** | **97/100** | **+48.16%** |

That last percentage gives each position the same weight. For throughput I divided all the leaves by the median time for a complete pass. I got **2.43 billion leaves/s**. One Xeon. One thread. No transposition table. I [sampled](bench/README.md#rebuild-the-holdout) roughly equal numbers of openings, middlegames and endings. A different mix or a different CPU could change the result.

## How does it compare?

I ran a separate seven-pass comparison against the full field. I got the same 137 wins on known positions and the same three losses in February. Here are the aggregate rates in millions of leaves per second. Each column uses the total leaves divided by the median time for that whole set.

| Build | Seven standard | 30 match positions | January | February |
|---|---:|---:|---:|---:|
| **blood-chess** | **2,240** | **2,820** | **2,491** | **2,454** |
| chessbit fast | 1,370 | 1,901 | 1,555 | 1,631 |
| chessbit default | 1,337 | 1,873 | 1,538 | 1,596 |
| Gigantua | 1,024 | 1,330 | 1,157 | 1,189 |
| MPerft null | 690 | 950 | 619 | 742 |
| GigaChess | 658 | 872 | 718 | 742 |
| MPerft bulk | 608 | 783 | 555 | 628 |

I also timed general-purpose libraries and a playing engine on the same inputs.

| Build | Seven standard | 30 match positions | January | February |
|---|---:|---:|---:|---:|
| cozy-chess | 411 | 540 | 423 | 453 |
| Shakmaty | 184 | 239 | 205 | 209 |
| Stockfish 19 via UCI | 132 | 156 | 130 | 138 |

Stockfish’s row includes command and response overhead. Stockfish also checked the counts for every position. It’s still the engine I ask to find the best move.

I put [chess.js, chessops and WebAssembly on a shorter suite](bench/RESULTS.md#short-suite-seven-passes). One regression worth calling out is WebAssembly. On that short suite I measured 386 million leaves/s, down from [623 million](https://github.com/stephanvd/blood-chess/blob/95afbee/bench/RESULTS.md#short-suite-seven-passes). I’d profile the browser build separately before shipping it to the board.

I tried the optional transposition table too. At depth seven from the starting position the regular counter managed 3.73 billion leaves/s. The cached version managed 3.30 billion. It uses a different traversal, so that comparison includes the cost of giving up the new route grouping. I left both the cache and the parallel counter out of the head-to-head.

## The three I lost

| February position | Leaves | Blood | Faster chessbit build |
|---|---:|---:|---:|
| 11 · Middlegame | 304,340 | 214.851 µs | 197.122 µs |
| 21 · Pawn ending | 4,789 | 19.380 µs | 15.340 µs |
| 60 · King against two pawns | 189 | 4.474 µs | 3.977 µs |

Position 60 is my favorite. Four pieces on the board. Black has one legal move. I lost by 497 nanoseconds. At that scale I’d measure FEN parsing separately before touching the move generator again.

And once I do, I’ll need another month of chess games.

If you have a machine with a very different CPU, I’d love to see a run. Especially the endings.

[Install the library](docs/API.md) · [Reproduce the benchmark](bench/README.md) · [Inspect all 237 results](bench/RESULTS.md) · [Raw timings](bench/runs/)

---

Original code under [MIT](LICENSE). Article and diagrams © Stephan van Diepen, [CC BY 4.0](LICENSE-ARTICLE). [Sources and acknowledgements](NOTICE.md).
