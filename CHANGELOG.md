# Changelog

Until 1.0 a minor version can change the API.

## 0.2.0 (2027-01-02)

### Added

- `chess.Outcome` with `is_over()` and `name()`, returned by `p.outcome(repeats)` and in `Adjudication.outcome`. You no longer need to match on the status text.
- `g.tag(name)`, `g.set_tag(name, value)` and `g.tag_names()` for PGN tags, with escaping handled.
- `chess_wasm` and the `blood-chess` JavaScript package.
- A getting started guide, a full API reference and tests for the code in both.

### Changed

- `chess.Verdict` has an `outcome` field. JSON from 0.1.0 does not include it, so upgrade the client and server together.
- The article moved from the README to [docs/article.md](docs/article.md).

The status strings are unchanged.

## 0.1.0 (2026-12-31)

First release with `chess` and `chess_parallel`.
