# Contributing

Found a wrong move, a rejected PGN or a slow position? Open an issue with the FEN or PGN and what you expected. That is usually all we need.

## Checks

Use the Blood version pinned in [workspace.blood](workspace.blood). Run these before you open a pull request.

```sh
blood check
blood test
blood lint
./tests/install.sh
node tests/docs.mjs
```

For the JavaScript package you also need Node 20 or newer, Clang and wasm-ld.

```sh
cd js
npm ci
npm run build
npm test
npm run typecheck
```

Set `BLOOD_WASM_LD` if Clang cannot find wasm-ld.

Move generation changes also need the [standalone checks](docs/API.md#standalone-checks), which compare counts with other engines. Performance changes need before and after numbers from the [benchmarks](bench/README.md).

Every public function belongs in [docs/API.md](docs/API.md). `tests/docs.mjs` fails when one is missing, and it runs the examples.

## Releasing

1. Update the version in `pkg/*/package.blood` and `js/package.json`, the install commands in the docs and the changelog.
2. Merge, then tag the commit as `vX.Y.Z` and push the tag.
3. Run `./tests/install.sh github:stephanvd/blood-chess@vX.Y.Z` against the published tag.
4. Run `npm publish` from `js`. It rebuilds the WebAssembly module first. Before the first publish, change the install steps in `js/README.md` to `npm install blood-chess`.
