// Inkbound Maze hand-in program (Node 22, standard library only).
//
// v3 screenshot-state build: the run on screen is a deep level with every
// system quantified — par from the true optimal route, EXIT steps remaining
// through missing keys, cells charted x/y, a wrong-turn cost panel and a
// tool inventory with counts and effects — over the same fog-of-war board.
//
// The game itself is the static site under game/ — index.html plus its ES
// modules, no library, no build step and no network request. This program
// copies game/ and screenshots/ beside this file into /output and writes
// /output/dossier.json with the kit's vendored buildDossier, exactly the
// summary the judge reads. Outside the grader, MAKEFUN_OUTPUT_DIR stands in
// for /output, so a local check is:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDossier, DossierError, type DossierCaps } from "./vendor/makefun-game.ts";

const here = fileURLToPath(new URL(".", import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";

// The scorer's caps: dossier text, screenshot count/size, and the game tree's
// file count, total bytes and longest path. Refusing locally with the same
// numbers beats discovering a refusal after submission.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

mkdirSync(out, { recursive: true });
cpSync(join(here, "game"), join(out, "game"), { recursive: true });
mkdirSync(join(out, "screenshots"), { recursive: true });
if (existsSync(join(here, "screenshots"))) {
  cpSync(join(here, "screenshots"), join(out, "screenshots"), { recursive: true });
}

// The dossier is built from the copies in /output, never from the repository
// originals, so what the judge reads is byte for byte what was handed in.
try {
  // Dossier caps checked above: 4 screenshots, each under 262144 bytes.
  writeFileSync(join(out, "dossier.json"), buildDossier(out, caps));
  console.log("Inkbound Maze: game, screenshots and dossier.json written to", out);
} catch (err) {
  if (err instanceof DossierError) {
    console.error("Inkbound Maze: dossier refused:", err.message);
    process.exitCode = 1;
  } else {
    throw err;
  }
}
