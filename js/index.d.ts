export interface Line {
  readonly initialFen: string;
  readonly moves: readonly string[];
}

export type LineInput = string | { readonly initialFen?: string; readonly moves?: readonly string[] };

export type Outcome =
  | "Ongoing"
  | "Checkmate"
  | "Stalemate"
  | "DeadPosition"
  | "FivefoldRepetition"
  | "SeventyFiveMoves"
  | "ThreefoldClaim"
  | "FiftyMoveClaim";

export type Promotion = "q" | "r" | "b" | "n";

export interface LegalMove {
  readonly uci: string;
  readonly san: string;
  readonly from: string;
  readonly to: string;
  readonly promotion: Promotion | null;
  readonly capture: boolean;
}

export interface Game extends Line {
  readonly sans: readonly string[];
  readonly fen: string;
  readonly turn: "white" | "black";
  readonly check: boolean;
  readonly outcome: Outcome;
  readonly over: boolean;
  readonly status: string;
  readonly claim: string;
  readonly legal: readonly LegalMove[];
}

export interface PgnNode {
  readonly parent: number;
  readonly children: readonly number[];
  readonly uci: string;
  readonly san: string;
  readonly fen: string;
  readonly intro: string;
  readonly comment: string;
  readonly glyph: string;
  readonly nags: readonly string[];
  readonly marks: readonly string[];
}

export type Result = "*" | "1-0" | "0-1" | "1/2-1/2";

export interface PgnGame extends Line {
  readonly tags: Readonly<Record<string, string>>;
  readonly result: Result;
  readonly nodes: readonly PgnNode[];
  readonly pgn: string;
}

export interface PgnOptions {
  tags?: Record<string, string>;
  result?: Result;
}

export interface Chess {
  open(line?: LineInput): Game;
  play(line: LineInput, move: string): Game;
  undo(line: LineInput, plies?: number): Game;
  perft(fen: string, depth: number): number;
  readPgn(text: string): PgnGame;
  writePgn(line: LineInput, options?: PgnOptions): string;
}

export type WasmSource =
  | string
  | URL
  | Response
  | Promise<Response>
  | ArrayBuffer
  | ArrayBufferView
  | WebAssembly.Module;

export declare class ChessError extends Error {}
export declare function loadChess(source?: WasmSource): Promise<Chess>;
export declare function destinations(game: Pick<Game, "legal">): Map<string, string[]>;
