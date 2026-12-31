# Authorship and sources

Stephan van Diepen wrote this article and developed blood-chess with OpenAI Codex. The original software and scripts are under the [MIT license](LICENSE). The article, diagrams and launch copy are under [CC BY 4.0](LICENSE-ARTICLE). Credit Stephan van Diepen, link to [blood-chess](https://github.com/stephanvd/blood-chess) and [the license](https://creativecommons.org/licenses/by/4.0/), and identify changes. Third-party materials retain their own terms.

## Test data and methods

- The seven reference positions follow the [chess.js perft tests](https://github.com/jhlywa/chess.js/blob/d43e6683efeefbd07f8c53e8e7a47c62cf612439/__tests__/perft.test.ts). See the [chess.js notice](docs/chess-js-LICENSE).
- [Stockfish's perft suite](https://github.com/official-stockfish/Stockfish/blob/190058479610b9f79754c2438fedf8fcdcb3e2eb/tests/perft.sh) supplies deeper test cases. The benchmark generator uses [Stockfish 19](https://github.com/official-stockfish/Stockfish/releases/tag/sf_19) to independently check counts.
- [Shakmaty](https://github.com/niklasf/shakmaty/tree/08451dd1e0f03e5ac7c32e68769c02309a60fa72/shakmaty/tests) supplies random and tricky positions, including the prison and maximum-mobility examples. Several blocked endings are from [Miguel Ambrona’s CHA-Solver suite](https://github.com/miguel-ambrona/chasolver/blob/59fa990fa122a5a06ab1b4b0fa66c17ece082b95/tests/positions.txt).
- The six 1997 Kasparov–Deep Blue games come from the [python-chess PGN fixtures](https://github.com/niklasf/python-chess/blob/19255be404dfd66c6d34e0b9a597104caba2991c/data/pgn/kasparov-deep-blue-1997.pgn). This repository includes sampled positions. The notation test downloads the games separately.
- The four samples come from the January, February, March and April 2013 standard rated [Lichess open database](https://database.lichess.org/), released under CC0. The samples and diagrams use python-chess. Diagram glyphs use DejaVu Sans.
- [MPerft](https://github.com/abulmo/MPerft/blob/4321902f99527ed7983890478622e1538d17d270/mperft.c#L2311-L2322) demonstrates reusing reply counts. The Blood implementation also handles partial updates. Magic bitboards and bulk counting are established chess programming techniques.

[The comparison scripts](bench/README.md) fetch and build other projects locally. No competitor binaries or upstream source trees are bundled. The Rust benchmark driver uses the cozy-chess bulk-counting approach from [its examples](https://github.com/analog-hors/cozy-chess/tree/1d8a04d1510071931132ce11e988ced0d41807c8/cozy-chess). The bundled perft_bulk function is covered by the [cozy-chess MIT notice](docs/cozy-chess-LICENSE).
