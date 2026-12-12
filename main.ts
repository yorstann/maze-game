// main.ts — the hand-in program (Node 22, standard library only).
//
// It copies this repository's game/ and screenshots/ into the output
// directory and writes dossier.json there with the kit's vendored
// library (vendor/makefun-game.ts, copied unchanged from the kit).
// Two runs write byte-identical outputs: the game is deterministic
// static files and the dossier is rebuilt from them each time.
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//
// Outside the grader, MAKEFUN_OUTPUT_DIR stands in for /output.

import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, type DossierCaps } from './vendor/makefun-game.ts';

// The scorer's own caps, so a bad entry fails loudly here instead of
// silently at the gate: at most 4 screenshots, each at most 256 KiB;
// at most 993 files and 48 MiB under game/; no path over 1000 bytes.
const CAPS: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function checkShots(shotsDir: string): void {
  if (!existsSync(shotsDir)) {
    throw new Error('screenshots/ is missing: take 4 screenshots first (see README)');
  }
  const names = readdirSync(shotsDir).filter((name) => !name.startsWith('.')).sort();
  if (names.length < 3 || names.length > 4) {
    throw new Error('screenshots/ holds ' + names.length + ' images, 3 or 4 are allowed');
  }
  for (const name of names) {
    const head = readFileSync(join(shotsDir, name)).subarray(0, 8);
    const isPng = head[0] === 0x89 && head[1] === 0x50 && head[2] === 0x4e && head[3] === 0x47;
    const isJpeg = head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff;
    if (!isPng && !isJpeg) throw new Error('screenshots/' + name + ' is neither a PNG nor a JPEG');
  }
}

function handIn(): void {
  const repoRoot = fileURLToPath(new URL('.', import.meta.url));
  const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
  checkShots(join(repoRoot, 'screenshots'));
  mkdirSync(outDir, { recursive: true });
  cpSync(join(repoRoot, 'game'), join(outDir, 'game'), { recursive: true });
  mkdirSync(join(outDir, 'screenshots'), { recursive: true });
  cpSync(join(repoRoot, 'screenshots'), join(outDir, 'screenshots'), { recursive: true });
  const dossier = buildDossier(outDir, CAPS);
  writeFileSync(join(outDir, 'dossier.json'), dossier);
  console.log('Lentera Labirin handed in: game/ + screenshots copied, dossier.json '
    + dossier.length + ' bytes.');
}

try {
  handIn();
} catch (err) {
  console.error('main.ts: no dossier.json written: '
    + (err instanceof Error ? err.message : String(err)));
  process.exitCode = 1;
}
