#!/bin/sh
# Install as a Git consumer, outside the workspace and with an empty cache.
# Pass github:stephanvd/blood-chess@<tag-or-commit> to test a published ref.
set -eu
cd "$(dirname "$0")/.."
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
export BLOOD_PKG_CACHE="$tmp/cache"

if [ "$#" -eq 0 ]; then
    # Exercise sibling resolution using the actual workspace manifest.
    git init -q "$tmp/source"
    cp -R pkg tests workspace.blood "$tmp/source/"
    git -C "$tmp/source" add .
    git -C "$tmp/source" -c user.name=CI -c user.email=ci@localhost commit -qm snapshot
    git -C "$tmp/source" tag v0.1.0
    export BLOOD_PKG_ALLOW_LOCAL=1
    set -- "file://$tmp/source" --tag v0.1.0
fi

cd "$tmp"
mkdir consumer
cd consumer
echo 'Package { name: "consumer", caps: [] }' > package.blood
blood pkg add "$@" --path pkg/chess
cat > smoke_tests.blood <<'EOF'
namespace consumer

test "play e4 without host capabilities" {
    let p = chess.parse("startpos")?
    let m = p.find("e2e4")?
    assert p.san(m) == "e4"
    assert p.after(m).legal_count() == 20
    assert p.perft(3) == 8902
}
EOF
blood check --frozen
blood test --frozen --engine native

sed 's/caps: \[\]/caps: [.Scheduler]/' package.blood > updated
mv updated package.blood
blood pkg add "$@" --path pkg/chess_parallel --caps Scheduler
cat >> smoke_tests.blood <<'EOF'

test "parallel perft uses the same position as the core" {
    provide { std.tasks.PoolTasks } {
        let p = chess.parse("startpos")?
        assert chess_parallel.perft(p,5) == 4865609
    }
}
EOF
blood check --frozen
blood test --frozen --engine native
