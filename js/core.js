export class ChessError extends Error {
  constructor(message) {
    super(message);
    this.name = "ChessError";
  }
}

const START = "startpos";
const encoder = new TextEncoder();
const decoder = new TextDecoder();

function toLine(value = START) {
  if (typeof value === "string") return { initialFen: value, moves: [] };
  return { initialFen: value.initialFen ?? START, moves: value.moves ?? [] };
}

export function createChess(module) {
  let wasm;

  function boot() {
    wasm = new WebAssembly.Instance(module, {}).exports;
    wasm.__wasm_call_ctors?.();
  }

  function allocate(size) {
    if (size === 0) return 0;
    const at = wasm.blood_alloc(size, 16) >>> 0;
    if (at === 0) throw new ChessError("Out of memory");
    return at;
  }

  function invoke(name, texts, ...numbers) {
    const buffers = [];
    try {
      for (const text of texts) {
        const bytes = encoder.encode(text);
        const at = allocate(bytes.length);
        buffers.push([at, bytes.length]);
        new Uint8Array(wasm.memory.buffer, at, bytes.length).set(bytes);
      }
      const handle = wasm[name](...buffers.flat(), ...numbers);
      const size = wasm.chess_size(handle) >>> 0;
      if (size === 0) throw new ChessError("Out of memory");
      const at = allocate(size);
      buffers.push([at, size]);
      wasm.chess_take(handle, at, size);
      const reply = JSON.parse(decoder.decode(new Uint8Array(wasm.memory.buffer, at, size)));
      for (const [start, length] of buffers) if (length) wasm.blood_free(start, length);
      if ("error" in reply) throw new ChessError(reply.error);
      return reply.ok;
    } catch (error) {
      if (error instanceof ChessError && error.message !== "Out of memory") throw error;
      boot();
      if (error instanceof WebAssembly.RuntimeError) {
        throw new ChessError("The chess engine stopped on this input and has been restarted");
      }
      throw error;
    }
  }

  boot();

  return {
    open(line) {
      return invoke("chess_open", [JSON.stringify(toLine(line))]);
    },
    play(line, move) {
      return invoke("chess_play", [JSON.stringify(toLine(line)), String(move)]);
    },
    undo(line, plies = 1) {
      const { initialFen, moves } = toLine(line);
      return this.open({ initialFen, moves: moves.slice(0, Math.max(0, moves.length - plies)) });
    },
    perft(fen, depth) {
      if (!Number.isInteger(depth) || depth < 0 || depth > 255) throw new ChessError("Invalid perft depth");
      const total = invoke("chess_perft", [fen], depth);
      if (!Number.isSafeInteger(total)) throw new ChessError("The perft total is too large for a JavaScript number");
      return total;
    },
    readPgn(text) {
      const game = invoke("chess_read_pgn", [text]);
      game.tags = Object.fromEntries(game.tags.map(({ name, value }) => [name, value]));
      return game;
    },
    writePgn(line, { tags = {}, result = "*" } = {}) {
      const list = Object.entries(tags).map(([name, value]) => ({ name, value: String(value) }));
      return invoke("chess_write_pgn", [JSON.stringify({ ...toLine(line), tags: list, result })]);
    },
  };
}

export function destinations(game) {
  const map = new Map();
  for (const { from, to } of game.legal) {
    const targets = map.get(from);
    if (!targets) map.set(from, [to]);
    else if (!targets.includes(to)) targets.push(to);
  }
  return map;
}

export async function compile(source) {
  if (source instanceof WebAssembly.Module) return source;
  if (ArrayBuffer.isView(source) || source instanceof ArrayBuffer) return WebAssembly.compile(source);
  const response = await (source instanceof Response || source instanceof Promise ? source : fetch(source));
  if (!response.ok) throw new ChessError(`Could not load chess.wasm (HTTP ${response.status})`);
  const bytes = await response.arrayBuffer();
  if (!WebAssembly.validate(bytes)) {
    throw new ChessError("The chess.wasm URL did not return WebAssembly. Pass the right URL to loadChess(url)");
  }
  return WebAssembly.compile(bytes);
}
