# Getting started

This takes you from an empty folder to a program that plays moves, checks for draws and writes PGN. Using JavaScript? Go to [the JavaScript guide](../js/README.md).

## 1. Install

You need [Blood](https://github.com/anomalyco/blood) 0.0.28 or newer.

```sh
curl -fsSL https://blood-lang.org/install.sh | sh
export PATH="$HOME/.blood/bin:$PATH"

blood new chess_demo
cd chess_demo
blood pkg add github:stephanvd/blood-chess@v0.2.0 --path pkg/chess
```

Commit `package.blood` and `package.lock`. The package is called `chess` in your code. There is nothing to import.

## 2. Play some moves

Replace `main.blood` with this and run `blood run`.

```blood
namespace chess_demo

pub fn main() fails { std.sys.IoError, chess.Error } {
    provide { std.sys.Host } {
        let p = chess.parse("startpos")?
        for token in ["e4","e5","Nf3"] {
            let m = p.read_san(token)?
            std.sys.Stdio.write_out("${p.san(m)}  ${m.uci()}\n")?
            p = p.after(m)
        }
        std.sys.Stdio.write_out("${p.fen()}\n${p.legal_count()} replies\n")?
    }
}
```

```text
e4  e2e4
e5  e7e5
Nf3  g1f3
rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 1 2
29 replies
```

A `Position` is a value. `p.after(m)` returns the next one and leaves `p` alone.

The snippets below are tests. Add them to `main.blood` and run `blood test`.

## 3. Validate what a player sends you

`find` takes UCI, which is what most boards send. `read_san` takes what people type. Both fail on an illegal move, so their result is always safe to pass to `after`.

```blood
test "refuse an illegal move" {
    let p = chess.parse("startpos")?
    assert p.find("e2e4")?.uci() == "e2e4"
    assert (try p.find("e2e5")).is_err()

    let reason = match try p.read_san("Ke2") {
        .Ok(_) => "",
        .Err(chess.Error.Invalid(text)) => text,
    }
    assert reason.contains("Ke2")
}
```

Never build a `Move` from outside input yourself. `after` trusts its argument.

## 4. Show legal destinations

```blood
test "where can the knight go" {
    let p = chess.parse("startpos")?
    let squares: Vec<str> = []
    for m in p.legal() {
        if chess.name(m.src) == "g1" { squares.push(chess.name(m.dst)) }
    }
    assert std.text.join(squares," ") == "f3 h3"
}
```

A promotion appears four times, once per piece. Check `m.promotion` before you move a pawn to the last rank.

## 5. Keep a game

A position does not know how you got there. Use a `Game` when you need repetition, undo, variations or PGN.

```blood
test "a game knows its history" {
    let g = chess.Game.new(chess.parse("startpos")?)
    for uci in ["g1f3","g8f6","f3g1","f6g8","g1f3","g8f6","f3g1","f6g8"] {
        g.play(g.pos().find(uci)?)?
    }
    let verdict = g.adjudicate()
    assert verdict.outcome == .ThreefoldClaim
    assert !verdict.outcome.is_over()
}
```

A threefold repetition is a claim, so the game continues until a player makes it. After five repetitions the game is over. `is_over()` knows the difference.

To undo, move the cursor to the parent. Playing a different move from there starts a variation.

```blood
test "undo and try something else" {
    let g = chess.Game.new(chess.parse("startpos")?)
    g.play(g.pos().read_san("e4")?)?
    g.play(g.pos().read_san("e5")?)?
    g.cursor = g.nodes[g.cursor].parent
    g.play(g.pos().read_san("c5")?)?
    assert g.pgn().contains("1. e4 e5 (1... c5")
}
```

## 6. Read and write PGN

```blood
test "import, tag and export" {
    let g = chess.import_pgn("[White \"Ada\"] 1. e4 {Best by test} c5 1-0")?
    assert g.tag("White") is .Some(white) && white == "Ada"
    assert g.nodes[1].note == "Best by test"
    g.set_tag("Black","Grace")?
    assert g.pgn().contains("[Black \"Grace\"]")
}
```

`import_pgn` reads one game of up to 256 KiB. Split a database before you import it.

## 7. Check a whole line on the server

For a stateless endpoint, send the starting FEN and the moves. `Line` and `Verdict` derive `std.Json`, so they go straight in and out of a request.

```blood
test "validate a request body" {
    let line = std.json.decode<chess.Line>("{\"initialFen\":\"startpos\",\"moves\":[\"f2f3\",\"e7e5\",\"g2g4\",\"d8h4\"]}")?
    let verdict = line.replay()?
    assert verdict.outcome == "Checkmate"
    assert verdict.legal.is_empty()
}
```

## Next

- [API reference](API.md) for everything else, including perft and the limits
- [JavaScript guide](../js/README.md) to run the same rules in a browser
- [How we made it fast](article.md)
