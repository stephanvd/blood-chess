# Launch copy

Use after the repository is public. Attach [the 1600 × 900 card](benchmark.png) to the standalone post or the first post of the thread.

**Alt text** — Each block is one unseen position. Blood beat the faster chessbit build in 34 of 34 openings, 32 of 33 middlegames and 31 of 33 endings. Each result compares median single-thread perft time across 63 passes on a Xeon E3-1270 v6.

## Standalone post

I built a chess library in Blood. It counts 2.43 billion legal move sequences/sec on one thread.

It beat chessbit on all 137 positions I’d optimized for.

So I froze the code and tried 100 new ones.

97 wins. One loss took 4.474 µs.

https://github.com/stephanvd/blood-chess

## Thread

**1/7** I wanted to build a chess analysis board. I ended up trying to beat a C++ chess move generator on every position in my benchmark.

I got to 37/37.

Then I tried 100 games from Lichess and lost 39 of them.

---

**2/7** Stockfish tells me which move is good. My library tells me which moves are legal.

Seven plies from the starting position there are exactly 3,195,901,860 legal sequences. That gives me a fantastic test. One missing line and I know I broke something.

---

**3/7** My prompts to Codex got shorter.

“Go for 100 million”

“Go for 500 million”

“Go for 1 billion”

“Beat chessbit”

My favorite shortcut involves two knights and a pawn.

---

**4/7** Play both lines.

1.Nf3 d5 2.Nc3

1.Nc3 d5 2.Nf3

Same board. Same player to move. Both paths count.

There are 669 ways to play the next two plies. I count them once, multiply by two and move on. No transposition table.

---

**5/7** I’d won just 8 of 33 endings in that first batch. If you only have a king and a knight, which of my pieces can you pin?

That’s a pretty short list.

I gave sparse positions their own counting paths.

---

**6/7** I eventually hit 137/137 twice. All development data by then.

So I froze the source, sampled a new month of Lichess games and committed the Stockfish counts before timing anything.

34/34 openings

32/33 middlegames

31/33 endings

---

**7/7** One loss was a king against a king and two pawns. My code took 4.474 µs. chessbit took 3.977 µs.

I put the Blood source, benchmark drivers and raw timings online. I’d love to see how this behaves on another CPU.

https://github.com/stephanvd/blood-chess

## Rebuild the visuals

From the repository root with Python 3, Lato, DejaVu Sans and librsvg’s `rsvg-convert` installed, run `python3 launch/card.py`. For the two article diagrams, use `target/venv/bin/python docs/art/boards.py` with the chess dependency from [the sampling instructions](../bench/README.md#rebuild-the-holdout).
