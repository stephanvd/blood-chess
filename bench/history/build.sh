#!/bin/sh
# Apply only to disposable copies, using the original frozen files as base.
set -eu
for name in lists groups rook; do
    dest=target/$name
    mkdir -p "$dest"
    git archive 5a3485e pkg/chess tests/perft | tar -xf - -C "$dest"
    echo 'Workspace { toolchain: "0.0.28", members: ["pkg/chess","tests/perft"] }' > "$dest/workspace.blood"
    (cd "$dest" && patch -s -p1 <"../../bench/history/$name.patch" && blood build browser_perft.main --release -o run)
done
