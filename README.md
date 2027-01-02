# blood-chess

Chess rules for [Blood](https://github.com/anomalyco/blood). Legal moves, FEN, SAN, UCI, PGN with variations, draws and very fast move counting. The core package has no dependencies and needs no host capabilities, so the same code runs on your server and in the browser.

```sh
blood pkg add github:stephanvd/blood-chess@v0.2.0 --path pkg/chess
```

```blood
test "play the Italian" {
    let g = chess.Game.new(chess.parse("startpos")?)
    for token in ["e4","e5","Nf3","Nc6","Bc4"] {
        g.play(g.pos().read_san(token)?)?
    }
    assert g.pos().legal_count() == 31
    assert g.adjudicate().outcome == .Ongoing
    assert g.pgn().contains("1. e4 e5 2. Nf3 Nc6 3. Bc4")
}
```

**[Getting started](docs/getting-started.md)** · [API reference](docs/API.md) · [JavaScript and WebAssembly](js/README.md) · [Changelog](CHANGELOG.md)

## What you get

| Package | Use it for | Capabilities |
|---|---|---|
| [`chess`](pkg/chess) | Positions, legal moves, notation, games, PGN, draws and perft | None |
| [`chess_parallel`](pkg/chess_parallel) | Perft across a task pool in native applications | `.Scheduler` |
| [`blood-chess` for JavaScript](js/README.md) | The same rules in React, Vue, Svelte, Node or plain JavaScript | None |

- **Strict input.** FEN, moves and PGN are validated. An illegal move is an error, never a broken position.
- **Draws done properly.** Repetition, 50 and 75 moves, claims on an intended move, and dead positions such as locked pawn walls.
- **PGN trees.** Nested variations, comments, glyphs, arrows and highlighted squares survive a round trip.
- **Checked against others.** Move generation is compared with Stockfish, chess.js, chessops and Shakmaty test positions.

This library answers “Can I play it?” For “Is this move any good?” you still want an engine such as Stockfish. It supports standard chess from any legal position. Chess960 and other variants are not supported.

## Fast enough to be silly

On one Xeon thread we count 2.46 billion legal move sequences per second. We beat [chessbit](https://github.com/thuijbregts/chessbit) on 98 of 100 positions we had never tuned for.

https://github.com/user-attachments/assets/3efdaf77-2005-443b-8810-facf473681c8

[Read how we got there](docs/article.md) · [Every result](bench/RESULTS.md) · [Run the benchmarks](bench/README.md)

## Compatibility

CI runs Blood 0.0.28 and 0.0.30. Blood is pre-alpha and so is this package. Until 1.0 a minor version can change the API. Breaking changes are listed in the [changelog](CHANGELOG.md), so pin a tag.

## Contributing

Bug reports with a FEN or PGN are very welcome. See [CONTRIBUTING.md](CONTRIBUTING.md) for the checks to run.

Original code under [MIT](LICENSE). Article and diagrams © Stephan van Diepen, [CC BY 4.0](LICENSE-ARTICLE). [Sources and acknowledgements](NOTICE.md).
