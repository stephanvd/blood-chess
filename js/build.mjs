import { execFileSync } from "node:child_process";
import { copyFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const linker = process.env.BLOOD_WASM_LD
  || execFileSync("clang", ["-print-prog-name=wasm-ld"], { encoding: "utf8" }).trim();

execFileSync("blood", [
  "build", "chess_wasm", "-o", "js/chess.wasm", "--emit", "cdylib",
  "--target", "wasm32-unknown-unknown", "--opt", "z", "--lto", "full",
], { cwd: root, stdio: "inherit", env: { ...process.env, BLOOD_WASM_LD: linker } });
copyFileSync(new URL("../LICENSE", import.meta.url), new URL("LICENSE", import.meta.url));
