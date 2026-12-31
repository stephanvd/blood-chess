# Launch copy

Use after the repository is public. Attach [the 1600 × 900 card](benchmark.png) to the standalone post or the first post of the thread.

**Alt text** — On 100 previously unseen positions, blood-chess beat the faster chessbit build in 31 of 34 openings, 22 of 33 middlegames and 8 of 33 endings. Each square shows one result. Each comparison uses median single-thread perft time across 63 passes.

## Standalone post

I built a chess library in Blood. 1.73 billion legal move sequences/sec on one thread.

I beat chessbit on 37/37 positions. Twice.

On the rerun I lost one by 151 nanoseconds.

Then I tried 100 unseen positions. I won 61.

The endings hurt.

https://github.com/stephanvd/blood-chess

## Thread

**1/7** I wanted to build a chess analysis board. I ended up trying to beat a C++ chess move generator on every position in my benchmark.

I got to 37/37.

Then I found out what I’d actually optimized for.

---

**2/7** Stockfish tells me which move is good. My library tells me which moves are legal.

Seven plies from the starting position there are exactly 3,195,901,860 legal sequences. That gives me a fantastic test. One missing line and I know I broke something.

---

**3/7** My prompts to Codex got shorter.

“Go for 100 million”

“Go for 500 million”

“Go for 1 billion”

“Beat chessbit”

My favorite shortcut is easiest to see on move one. Compare 1.Nf3 with 1.Nh3.

---

**4/7** After either move, Black has the same 20 replies.

So I counted them once. For some groups of moves a single multiplication gives me the exact total.

On the standard suite I went from 38M to 1.73B leaves/sec across four versions. One thread. No transposition table.

---

**5/7** I beat both chessbit builds on all 37 positions twice. Then I reran the comparison from the standalone repo.

Game 3, Kasparov–Deep Blue, ply 79.

chessbit took 284.839 µs. My code took 284.990 µs.

There went the sweep. By 151 nanoseconds.

---

**6/7** I froze the library and sampled 100 different Lichess games. Stockfish checked every count.

Openings 31/34
Middlegames 22/33
Endings 8/33

I’d given the endings an extra ply. So I tried them again at the same depth as the others. Still only 12/33.

---

**7/7** I put the Blood source, earlier versions, benchmark drivers and every timing online.

I’d love to see how this behaves on another CPU. Especially the endings.

https://github.com/stephanvd/blood-chess

## Rebuild the visuals

From the repository root with Python 3, Lato, DejaVu Sans and librsvg’s `rsvg-convert` installed, run `python3 launch/card.py`. For the two article diagrams, use `target/venv/bin/python docs/art/boards.py` with the chess dependency from [the sampling instructions](../bench/README.md#rebuild-the-holdout).
