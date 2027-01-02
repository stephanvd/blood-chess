import { ChessError, destinations, loadChess, type Game, type Line } from "blood-chess";

const chess = await loadChess();
const game: Game = chess.play(chess.open(), "e4");
const line: Line = game;
const targets: string[] | undefined = destinations(chess.open(line)).get("e7");
const pgn: string = chess.writePgn(game, { tags: { White: "Ada" }, result: "1-0" });
const mainline: Line = chess.readPgn(pgn);
const error: Error = new ChessError("x");
console.log(targets, mainline.moves.length, error.message);
