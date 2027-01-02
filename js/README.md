# blood-chess for JavaScript

Chess rules, notation, draws and PGN, written in [Blood](https://github.com/anomalyco/blood) and compiled to WebAssembly. It has no dependencies, ships TypeScript types and works in browsers, Node, React, Vue, Svelte or anything else that runs JavaScript.

The JavaScript package is experimental. Its API can still change before 1.0.

It is not on npm yet. Build a package file from a checkout of this repository. You need Blood, Node 20 or newer, Clang and wasm-ld.

```sh
cd js
npm pack
```

Then install that file in your own project.

```sh
npm install /path/to/blood-chess-0.2.0.tgz
```

```js
import { loadChess } from "blood-chess";

const chess = await loadChess();

let game = chess.open();
game = chess.play(game, "e4");
game = chess.play(game, "c7c5");

console.log(game.fen);
console.log(game.sans);
console.log(game.turn, game.outcome, game.legal.length);
```

A game is a plain object. `play` returns a new one and never changes the old one. You can put it in state, send it as JSON and open it again on the other side. There is nothing to free.

## Should you use this?

| | blood-chess | [chess.js](https://github.com/jhlywa/chess.js) 1.4.0 | [chessops](https://github.com/niklasf/chessops) 0.15.2 |
|---|---:|---:|---:|
| Download, Brotli | 80 KB | 11 KB | 10 KB |
| Legal moves with SAN, per position | 0.14 ms | 0.11 ms | 0.04 ms |
| Legal moves with full details | 0.14 ms | 1.39 ms | n/a |
| Perft depth 4 from the start | 0.11 ms | 264 ms | 32 ms |
| Dead positions beyond insufficient material | Yes | No | No |
| Licence | MIT | BSD-2-Clause | GPL-3.0-or-later |

Measured with Node 22 on an Apple M2 Max over the 100 April positions in this repository. Our first two rows are the same call, which also works out the outcome.

For a simple board, chess.js is smaller and fast enough. Pick blood-chess when you want the same rules on a Blood server and in the browser, strict draw handling, or a lot of move counting.

## Load it

`loadChess()` finds `chess.wasm` next to the package. That works in Node, webpack and production builds with Vite. The Vite dev server needs the URL, and passing it is fine in production too. Put this in `src/chess.js`.

```js
import { loadChess } from "blood-chess";
import wasmUrl from "blood-chess/chess.wasm?url";

export const chess = await loadChess(wasmUrl);
```

For other bundlers or a CDN, copy `chess.wasm` to your public folder and pass its URL. You can also pass a `Response`, bytes or a compiled `WebAssembly.Module`. A strict content security policy needs `'wasm-unsafe-eval'` in `script-src`.

Each call with a source creates a new instance, so call it once and share the result.

## Frameworks

These use the `src/chess.js` file above.

**React**

```jsx
import { useState } from "react";
import { chess } from "./chess.js";

export function MoveList() {
  const [game, setGame] = useState(() => chess.open());
  return (
    <>
      <p>{game.status}</p>
      {game.legal.map(move => (
        <button key={move.uci} onClick={() => setGame(chess.play(game, move.uci))}>{move.san}</button>
      ))}
      <button disabled={!game.moves.length} onClick={() => setGame(chess.undo(game))}>Undo</button>
    </>
  );
}
```

**Vue**

```vue
<script setup>
import { shallowRef } from "vue";
import { chess } from "./chess.js";

const game = shallowRef(chess.open());
const play = move => { game.value = chess.play(game.value, move.uci); };
</script>

<template>
  <p>{{ game.status }}</p>
  <button v-for="move in game.legal" :key="move.uci" @click="play(move)">{{ move.san }}</button>
</template>
```

**Svelte 5**

```svelte
<script>
  import { chess } from "./chess.js";
  let game = $state.raw(chess.open());
</script>

<p>{game.status}</p>
{#each game.legal as move (move.uci)}
  <button onclick={() => (game = chess.play(game, move.uci))}>{move.san}</button>
{/each}
```

**A board such as chessground**

`destinations(game)` returns a `Map` from each square to its legal targets, which is the format chessground expects.

```js
import { destinations } from "blood-chess";

ground.set({
  fen: game.fen,
  turnColor: game.turn,
  movable: { color: game.turn, dests: destinations(game) },
});
```

When a pawn reaches the last rank, `game.legal` has four moves with the same `from` and `to`. Ask the player for a piece and play that `uci`.

**On your server**

Do not trust a FEN from a browser. Send the line and replay it.

```js
import { ChessError, loadChess } from "blood-chess";

const chess = await loadChess();

export function validate(body) {
  try {
    return chess.open({ initialFen: body.initialFen, moves: body.moves });
  } catch (error) {
    if (error instanceof ChessError) return null;
    throw error;
  }
}
```

## API

A *line* is a FEN string, `"startpos"`, or an object with `initialFen` and UCI `moves`. A game is also a line.

| | |
|---|---|
| `chess.open(line?)` | Replays a line and returns the game. Defaults to the starting position. |
| `chess.play(line, move)` | Plays UCI or SAN and returns the new game |
| `chess.undo(line, plies = 1)` | Takes back moves |
| `chess.readPgn(text)` | One game of up to 256 KiB, with `tags`, `result`, `nodes` and the main line in `moves` |
| `chess.writePgn(line, { tags, result })` | PGN text for a line |
| `chess.perft(fen, depth)` | Counts legal lines. Deep counts block the thread, so run them in a worker. Throws if the total is above `Number.MAX_SAFE_INTEGER`. |
| `destinations(game)` | Legal target squares per origin |

A game has these fields.

| | |
|---|---|
| `initialFen`, `moves`, `sans` | The line, in UCI and SAN |
| `fen`, `turn`, `check` | The current position |
| `legal` | `{ uci, san, from, to, promotion, capture }` for each legal move |
| `outcome` | `Ongoing`, `Checkmate`, `Stalemate`, `DeadPosition`, `FivefoldRepetition`, `SeventyFiveMoves`, `ThreefoldClaim` or `FiftyMoveClaim` |
| `over` | False while the game can continue, including when a player can claim a draw |
| `status`, `claim` | English text |

Illegal moves and invalid input throw `ChessError` with a readable message.

`readPgn` returns variations as a flat list. `nodes[0]` is the starting position, and each node points to its `parent` and `children`. The first child is the main line.

Every call replays the line, which takes about 0.1 ms after 80 plies.

## Build from source

See [CONTRIBUTING.md](https://github.com/stephanvd/blood-chess/blob/main/CONTRIBUTING.md). MIT licensed.
