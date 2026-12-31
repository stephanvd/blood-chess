# Building a billion-node-per-second chess library in Blood

*Stephan van Diepen · [Use the library](docs/API.md) · [Run the benchmarks](bench/README.md) · [Every result](bench/RESULTS.md)*

I had the perfect headline. My chess library beat [chessbit](https://github.com/thuijbregts/chessbit) on 37 out of 37 positions.

I ran it again. Still 37/37.

Then I froze the code and tried 100 positions I’d never optimized for.

**61/100.**

![Blood won 31 of 34 openings, 22 of 33 middlegames and 8 of 33 endings against the faster chessbit build on each position.](launch/benchmark.png)

That bottom row is why I’m publishing the whole thing.

## I just wanted an analysis board

I’m building Chesslevel for adults trying to get better at chess. I wanted to drag a piece in the browser, see legal destinations immediately, and have the server independently validate every move. I was already all in on [Blood](https://github.com/anomalyco/blood) and [blood-web](https://github.com/anomalyco/blood-web). One rules package could compile to WebAssembly for the board and native code for the server.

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

## How I got from 38 million to 1.73 billion

I rebuilt three earlier versions with the same Blood compiler and timed them against the current one. Seven standard positions. One CPU thread. No transposition table. Each pass counts 61,910,367 legal lines.

| Version | Median time | Million leaves/s |
|---|---:|---:|
| Mailbox board, bulk final ply | 1,620.8 ms | 38 |
| Bitboards and grouped replies | 43.4 ms | 1,426 |
| Specialized rook endings | 41.6 ms | 1,488 |
| Frozen release candidate | 35.8 ms | 1,729 |

That’s about **45×**. Each row is a working revision with multiple changes. I’ve included the [rebuild scripts and patches](bench/history/) so you can pull them apart.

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

On native I’m happy to spend 841 KiB on 107,648 attack entries. On a phone that’s a lot of bytes to ship just to highlight the squares a bishop can reach. The WebAssembly build keeps the compact 4.5 KiB lookup tables. I can check every native entry against the compact implementation.

### The biggest shortcut was hiding one ply earlier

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

For the head-to-head I pinned each program to the same logical CPU on a Xeon E3-1270 v6. Blood 0.0.28 in release mode. Clang 19.1.7 with `-O3 -march=native` for chessbit. I included FEN parsing, rotated the running order, discarded two warmups and took the median of 63 passes per position.

I made myself beat the faster of two chessbit builds **on each position**.

My original 37 were seven standard tests plus 30 positions from Kasparov–Deep Blue. I’d spent a lot of time staring at the losses on that list. When I finally got [37/37](bench/runs/development.json), the closest win was 0.80%. On the [repeat](bench/runs/development-repeat.tsv) it was 0.63%.

On the [fresh run](bench/runs/match.json), the exact same position flipped. Game three, ply 79. Depth four. 565,481 leaves.

| Build | Median |
|---|---:|
| chessbit default | 284.839 µs |
| blood-chess | 284.990 µs |
| chessbit fast | 287.745 µs |

By my own rule, I lost. **36/37.** I’d call that position a practical tie. The gap was 151 nanoseconds over the entire count.

The original 37 were now a regression suite. I needed a test I hadn’t spent all that time optimizing against.

## So I opened the Lichess archive

I [froze the library](https://github.com/stephanvd/blood-chess/commit/5a3485e5524a64fdd5086d648ea1090f2f9e21f9) and took one position from each of 100 different rated games in the [January 2013 Lichess database](https://database.lichess.org/). I fixed the positions and Stockfish reference counts before timing. I kept all 100 results.

| Positions | Wins | Median speed margin |
|---|---:|---:|
| Openings | 31/34 | +50.39% |
| Middlegames | 22/33 | +7.50% |
| Endings | 8/33 | −13.69% |
| **All new positions** | **61/100** | **+9.39%** |

The openings and middlegames ran at depth four. I’d given the endings an extra ply because their trees tend to be smaller. That left a pretty obvious question. Was I measuring an endgame problem or a depth problem?

I ran the [same 33 endings at depth four](bench/runs/endings.json). I won 12. Still losing most of them.

My working theory is that preparing a reply plan pays off when lots of moves share the work. On a sparse board with an exposed king, more moves can change an escape square and fewer moves can split the setup cost. I’d want counters for those paths before betting on the next optimization.

## How does it compare?

I ran a separate seven-pass comparison. Here are the aggregate rates in millions of leaves per second. Each column uses the total leaves divided by the median time for that whole set.

| Build | Seven standard | 30 match positions | 100 unseen |
|---|---:|---:|---:|
| **blood-chess** | **1,742** | **2,564** | **1,626** |
| chessbit fast | 1,374 | 1,894 | 1,561 |
| chessbit default | 1,341 | 1,865 | 1,550 |
| Gigantua | 1,027 | 1,328 | 1,169 |
| GigaChess | 660 | 878 | 713 |
| MPerft null | 690 | 950 | 620 |
| MPerft bulk | 607 | 788 | 556 |

I also timed general-purpose libraries and a playing engine on the same inputs.

| Build | Seven standard | 30 match positions | 100 unseen |
|---|---:|---:|---:|
| cozy-chess | 409 | 545 | 423 |
| Shakmaty | 185 | 241 | 205 |
| Stockfish 19 via UCI | 133 | 156 | 131 |

Stockfish’s row includes command and response overhead. Stockfish also checked the counts for every position. It’s still the engine I ask to find the best move.

I put [chess.js, chessops and WebAssembly on a shorter suite](bench/RESULTS.md#short-suite-seven-passes). Different implementations do different amounts of work on the last ply. A language ranking would be a stretch.

I also tried an optional transposition table. On the starting position at depth seven, it took serial throughput from 2.39 to 3.23 billion leaves per second. The table costs memory and setup time. I kept it out of the comparisons above, along with the parallel counter.

## What I’d try next

I’d start with [position 67](bench/RESULTS.md). White has a queen and a knight. Black has a king on a3 and three pawns. My code was 35.6% behind the faster chessbit build. I’d measure how often I build a reply plan and end up throwing most of it away.

Then I’d need another hundred games.

If you have a machine with a very different CPU, I’d love to see a run. Especially the endings.

[Install the library](docs/API.md) · [Reproduce the benchmark](bench/README.md) · [Inspect all 137 results](bench/RESULTS.md) · [Raw timings](bench/runs/)

---

Original code under [MIT](LICENSE). Article and diagrams © Stephan van Diepen, [CC BY 4.0](LICENSE-ARTICLE). [Sources and acknowledgements](NOTICE.md).
