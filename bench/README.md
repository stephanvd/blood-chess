# Reproduce the numbers

[All positions and results](RESULTS.md) · [Raw samples](runs/) · [Article](../README.md)

The current library is [ee168a8](https://github.com/stephanvd/blood-chess/commit/ee168a83a752456f2f7e306402361d7b585d9e9f). I tuned it on [37 original positions](original.json) and [100 January games](holdout.json). I froze the code and sampling rule before drawing [100 February games](fresh.json). I [committed the February inputs and Stockfish counts](https://github.com/stephanvd/blood-chess/commit/30c03448ca8f34ca5e9c6296d94d8b353f5632e4) before timing any of them.

## Quick check

Run from the root of a full clone. Use [Blood 0.0.28](https://github.com/anomalyco/blood), Node 24, Clang and wasm-ld. The first command builds the native driver and prints the rate for each original position. The second runs the standard seven positions in four modes and the third verifies deeper counts.

```sh
node tests/perft-match.cjs
node tests/perft-benchmark.cjs --deep --cached --parallel
node tests/reference-perft.cjs --deep --cached --parallel
```

## Match and field

I used Linux x86-64 on an Intel Xeon E3-1270 v6 at 3.80 GHz. Every process in a serial comparison inherited affinity to logical CPU 2. Affinity doesn't reserve that CPU or isolate its sibling. The measurements include FEN setup, exclude startup and compilation, and measure legal lines reaching exactly the requested depth. Move clocks and draw claims do not stop enumeration. No timed match uses a transposition cache or parallel traversal. Bulk counting is allowed. At five plies remaining Blood groups legal three-move prefixes with the same continuation, counts their multiplicities and evaluates the remaining pair once per group. It allocates temporary storage for those routes. No completed subtree results are stored. See [routes.blood](../pkg/chess/routes.blood).

Install Git, patch, curl, GNU coreutils, util-linux, Python 3.11+, Clang 19 with C++20 headers, libstdc++ and Rust 1.97.0. The comparison targets a BMI2 machine with PEXT. The build downloads pinned sources into ignored directories under `target/`. The C++ scripts extract the upstream perft dispatch, remove unused deeper template cases and replace the interactive entry point with a timer. Inspect the [adapters](drivers/) before running. These are local research builds.

For just the two 63-pass comparisons, these commands suffice. Set `BLOOD_CPU=native` to match the measured build. Replace 2 with an available CPU on your host. Write new runs under target to keep the archived samples intact.

```sh
export BLOOD_CPU=native
./bench/build.sh --match-only
taskset -c 2 python3 bench/run.py match target/match.json
taskset -c 2 python3 bench/run.py fresh target/fresh.json
```

For the full set, use the following instead. The reference binary comes from the [official Stockfish 19 release](https://github.com/official-stockfish/Stockfish/releases/tag/sf_19).

```sh
export BLOOD_CPU=native
./bench/build.sh
./bench/history/build.sh
curl -fLsS https://github.com/official-stockfish/Stockfish/releases/download/sf_19/stockfish-linux-x86-64-universal.tar.gz -o target/sf19.tar.gz
echo '9defc0d4e55d49c65a6d042f3e571a39fcea499ade6dbe741b53b8c65e03611f  target/sf19.tar.gz' | sha256sum -c
tar -xOf target/sf19.tar.gz stockfish/stockfish-linux-x86-64-universal > target/stockfish
chmod +x target/stockfish
npm install --prefix target/reference --ignore-scripts --no-save chess.js@1.4.0 chessops@0.15.2
export NODE_PATH="$PWD/target/reference/node_modules"
for mode in match fresh field history cache endings; do
  taskset -c 2 python3 bench/run.py "$mode" "target/$mode.json" || exit 1
done
taskset -c 2 node bench/short.cjs target/short.json
python3 bench/report.py target > target/RESULTS.md
```

`python3 bench/report.py` without an argument regenerates the ledger from the checked-in JSON. Every runner verifies all counts, including two discarded warmups, and rotates which executable goes first. A sample is a vector of integer nanoseconds in fixture order. The input order stays fixed. The first timed pass starts with program three when there are at least three. Keep Python assertions enabled.

- **Match** runs both chessbit variants and Blood on the 137 known positions for 63 measured passes. **Fresh** runs the identical protocol on the 100 February positions. A win requires a strictly faster median time than both opponents. A margin is 100 × (faster opponent's median time / Blood's median time − 1). The median of those margins gives each position equal weight. For suite throughput, sum leaves and divide by the median of whole-suite times. Rounded displays never decide a win.
- **Field** uses seven passes on all 237 inputs. Blood 0.0.28 (de7e0ab5) uses release mode. Clang 19.1.7 uses `-O3 -march=native -DNDEBUG`. The two [chessbit](https://github.com/thuijbregts/chessbit) builds are the default and boardstate_fastest revisions pinned in [build.sh](build.sh). [Gigantua](https://github.com/Gigantua/Gigantua) and [MPerft](https://github.com/abulmo/MPerft) are specialized counters. MPerft runs both bulk and null-move counting. [GigaChess](https://github.com/itshak/gigachess-rs), [cozy-chess](https://github.com/analog-hors/cozy-chess) and [Shakmaty](https://github.com/niklasf/shakmaty) use release Rust, native CPU, fat LTO and one codegen unit. The first two use PEXT. Stockfish uses a persistent single-thread UCI process. Only that row includes command and response transport, including its divide output.
- **Short** runs seven passes on 936,492 leaves for Node 24.24.0, including size-optimized Blood WebAssembly with full LTO. The JavaScript libraries have different leaf costs. For example chess.js makes and undoes candidates at the final ply. These rates belong in their own table.
- **Endings** is a depth control for the 33 January endings. Each runs again at depth four with new Stockfish counts, using the same two warmups and 63 passes. Short timings make setup and noise more important.
- **History** builds three earlier standalone snapshots via [reverse patches](history/) against the frozen source. It runs seven passes. The snapshots include multiple changes, so the numbers cannot isolate the effect of a single optimization.
- **Cache** takes five passes. `perft_cached` allocates a fresh table per call with 16,384 slots at depth five and 131,072 above it. Below five it uses plain perft. The table compares board and remaining depth exactly. Collisions evict entries. Includes allocation and counts every path to a repeated subtree. A position with little reuse can take longer.

The [development run](runs/development.json) contains the original 63-pass comparison of 37 positions before extraction, including the previous build. Its [repeat](runs/development-repeat.tsv) retained summaries only. These two runs establish the historical result. The [first standalone run](runs/baseline.json) used [5a3485e](https://github.com/stephanvd/blood-chess/commit/5a3485e5524a64fdd5086d648ea1090f2f9e21f9) with the default Blood release target. It won 36/37 and 61/100. See [that version’s ledger](https://github.com/stephanvd/blood-chess/blob/95afbee/bench/RESULTS.md). January became development data from then on.

The [pre-freeze run](runs/pre-freeze.json) preceded final comments and regression tests. The [repeat](runs/match.json) used the final source. Both won 137/137. The [February run](runs/fresh.json) is the independent test. Use the same CPU and build flags for comparisons. Different processors, clock speeds and compiler versions can change the order.

## Rebuild the holdout

The [original seven](original.json) follow the chess.js ordering at depths 5, 4, 6, 5, 4, 4 and 5. The next 30 are from all six Kasparov–Deep Blue games of 1997 at depth four. I took the position after floor(k × game length in plies / 6) for k from one through five. See [credits](../NOTICE.md).

I walked the [January and February 2013 Lichess archives](https://database.lichess.org/) separately in file order. Each month starts from game one. February excludes the piece layouts of all 137 known positions. I rotated through three buckets, taking one position from the next eligible normally terminated game. The selector takes the middle eligible ply, rounding toward the later one. It skips terminal positions, malformed games and repeated piece layouts. The buckets are proxies for game phase. This deterministic sample gives each phase roughly equal weight. It does not estimate the mix of positions in an average game.

- 34 openings at plies 12–19, depth four.
- 33 middlegames at plies 36–55 with at least 15 pieces, depth four.
- 33 endings from ply 56 with at most ten pieces, depth five.

To recover the exact positions, install zstd, set up Stockfish as above and run

```sh
python3 -m venv target/venv
target/venv/bin/pip install chess==1.11.2
curl -fLsS https://database.lichess.org/standard/lichess_db_standard_rated_2013-01.pgn.zst -o target/jan.zst
target/venv/bin/python bench/select.py target/jan.zst > target/sample.json
python3 bench/verify.py target/sample.json > target/verified.json
cmp bench/holdout.json target/verified.json
curl -fLsS https://database.lichess.org/standard/lichess_db_standard_rated_2013-02.pgn.zst -o target/feb.zst
target/venv/bin/python bench/select.py target/feb.zst --fresh > target/feb.json
python3 bench/verify.py target/feb.json --fresh > target/verified-feb.json
cmp bench/fresh.json target/verified-feb.json
```

The selector checks both archive digests. The second verification step recomputes all 237 counts. February can serve as a holdout once. Future tuning needs another sample.
