# Launch copy

Attach [the 1600 × 900 card](benchmark.png) to the standalone post or the first post of the thread.

**Alt text** — Each mark represents one unseen position. Red drops are Blood wins and ivory crosses are chessbit wins. Blood beat the faster chessbit build in 34 of 34 openings, 31 of 33 middlegames and 33 of 33 endings. Each result compares median single-thread perft time across 63 passes on a Xeon E3-1270 v6.

## Standalone post

We built a chess library in Blood. 2.46 billion legal move sequences/sec on one thread.

It beat chessbit on all 337 positions we’d optimized for.

So we froze the code and tried 100 new ones.

98 wins. Both losses were middlegames.

https://github.com/stephanvd/blood-chess

## Thread

**1/7** We wanted to build a chess analysis board. We ended up trying to beat a C++ chess move generator on every position in our benchmark.

We got to 37/37.

Then we tried 100 games from Lichess and lost 39 of them.

---

**2/7** Stockfish tells us which move is good. Our library tells us which moves are legal.

Seven plies from the starting position there are exactly 3,195,901,860 legal sequences. That gives us a fantastic test. One missing line and we know we broke something.

---

**3/7** Our prompts to Codex got shorter.

“Go for 100 million”

“Go for 500 million”

“Go for 1 billion”

“Beat chessbit”

Our favorite shortcut involves two knights and a pawn.

---

**4/7** Play both lines.

1.Nf3 d5 2.Nc3

1.Nc3 d5 2.Nf3

Same board. Same player to move. Both paths count.

There are 669 ways to play the next two plies. We count them once, multiply by two and move on. No transposition table.

---

**5/7** We lost 25 of 33 endgames in January. By March we were down to two losses.

One had just two legal moves. We’d been skipping the shortcut on positions like that.

45... Kh6 46. b3 Kh7
45... Kg6 46. b3 Kh7

Same board. 101 continuations. Oops.

---

**6/7** We fixed both losses. 337/337.

Then we froze the code, sampled 100 April games and committed the Stockfish counts before timing anything.

34/34 openings

31/33 middlegames

33/33 endings

---

**7/7** One loss was by 721 nanoseconds. In the other game, White already had two queens on move 19.

We put the Blood source, benchmark drivers and raw timings online. We’d love to see a run on your machine.

https://github.com/stephanvd/blood-chess

## Rebuild the visuals

Run `uv run docs/art/render.py` from the repository root on Linux with DejaVu Sans, Fontconfig and librsvg’s `rsvg-convert` installed. The script draws all three PNGs from the archived benchmarks. It downloads the pinned Anton and OpenMono fonts from the Blood repository on first use and verifies their checksums.

The [12-second launch film](../README.md) is a GitHub video attachment. It plays directly in the README.
