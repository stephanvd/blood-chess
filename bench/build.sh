#!/bin/sh
set -eu
mkdir -p target
blood build browser_perft.main --release -o target/perft-native
cd target
fetch() {
    if [ ! -e "$1" ]; then
        git init -q "$1"
        git -C "$1" fetch --quiet --depth=1 "https://github.com/$2.git" "$3"
        git -C "$1" checkout --quiet --detach FETCH_HEAD
    fi
    test "$(git -C "$1" rev-parse HEAD)" = "$3"
    git -C "$1" diff --quiet HEAD
}
fetch chessbit thuijbregts/chessbit 9d73626429cd73206b64e5c5c76d65b330deda7a
fetch chessbit_fast thuijbregts/chessbit e04ff46e614ec30bd1c0413207627a26c7083356
sh ../bench/drivers/build-chessbit
sh ../bench/drivers/build-fast
if [ "${1:-}" = "--match-only" ]; then exit; fi
fetch Gigantua Gigantua/Gigantua 2e82933789af6d83e7bfa2500b3de92e1698ddff
fetch MPerft abulmo/MPerft 4321902f99527ed7983890478622e1538d17d270
fetch gigachess-rs itshak/gigachess-rs e46f7d4a68692704a68f8f298397969273a70d56
fetch cozy-chess analog-hors/cozy-chess 1d8a04d1510071931132ce11e988ced0d41807c8
sh ../bench/drivers/build-giga
clang -O3 -march=native -DNDEBUG -I. ../bench/drivers/timed-m.c -pthread -lm -o mperft
mkdir -p driver
cp -R ../bench/drivers/driver/. driver/
RUSTFLAGS="-C target-cpu=native" cargo build --manifest-path driver/Cargo.toml --release --locked
cp driver/target/release/timed-perft .
