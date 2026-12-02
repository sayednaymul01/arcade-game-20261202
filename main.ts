// SWARMFALL — hand-in program for the make.fun "Make the best arcade game"
// bounty. Copies the playable game (game/) and its screenshots (screenshots/)
// into the output directory and writes dossier.json there with the kit's own
// buildDossier, so the dossier matches byte for byte what the grader builds.
//
// Run:  MAKEFUN_OUTPUT_DIR=out node main.ts      (grader: /output, no env)

import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const here = dirname(fileURLToPath(import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';

/* Empty the output directory's CONTENTS only. The directory itself is a
   mount in the grader sandbox and must never be removed. */
function clearContents(dir) {
  if (!existsSync(dir)) {
    mkdirSync(dir, { recursive: true });
    return;
  }
  for (const name of readdirSync(dir)) {
    rmSync(join(dir, name), { recursive: true, force: true });
  }
}

clearContents(outputDir);
cpSync(join(here, 'game'), join(outputDir, 'game'), { recursive: true });
cpSync(join(here, 'screenshots'), join(outputDir, 'screenshots'), { recursive: true });

/* The caps are the bounty's own (RULES.txt, gate): the same values the
   scorer passes, so this program refuses exactly where the scorer would. */
const dossier = buildDossier(outputDir, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
});
writeFileSync(join(outputDir, 'dossier.json'), dossier);
console.log(`swarmfall: wrote game/, screenshots/ and dossier.json (${dossier.length} bytes) to ${outputDir}`);
