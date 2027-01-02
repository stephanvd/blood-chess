import { compile, createChess } from "./core.js";

export { ChessError, destinations } from "./core.js";

let shared;

export async function loadChess(source) {
  if (source !== undefined) return createChess(await compile(source));
  shared ??= compile(new URL("./chess.wasm", import.meta.url)).then(createChess);
  try {
    return await shared;
  } catch (error) {
    shared = undefined;
    throw error;
  }
}
