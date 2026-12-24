// Aurora Vale entry point (Node 22, standard library only).
// The game itself lives in game/ as plain static files a desktop browser
// loads offline: game/index.html plus its ES modules, no library and no
// network request. This program hands the entry in: it copies game/ and
// screenshots/ from beside this file to /output and writes
// /output/dossier.json, the summary the judge reads, using the vendored
// make.fun library. Aurora Vale is an original open-world adventure: one
// island, ten landmarks, a lantern road, a wind-cart, five aurora shards,
// three beacons, thorn slimes and a crystal spire under an aurora night.
//
// Serve it locally with `node serve.ts`, then open http://localhost:8080.
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { closeSync, lstatSync, openSync, readdirSync, readSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';
import { DOSSIER_MAX_BYTES, DOSSIER_MAX_IMAGES, DossierError, GAME_PATH_MAX_BYTES, INDEX_HTML_MAX_BYTES, type DossierCaps } from './vendor/makefun-game.ts';

const ENTRY_NAME = 'Aurora Vale';
const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
console.log(`${ENTRY_NAME}: handing in game/ and screenshots/ to ${out}`);

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });

// The scorer's own caps: only text_max_bytes shapes the dossier bytes; the
// others refuse an entry the scorer would refuse (more than 4 screenshots
// or one over 256 KiB; more than 993 files in game/ or 48 MiB of game
// files in all, or a path under game/ over 1000 bytes).
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};
try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(refusalReport(out, 'game', caps, err));
  process.exitCode = 1;
}

// ---- dossier refusals: reports every cap or rule the entry breaks ----

function dossierRefusals(dir: string, root: 'game' | 'app', caps: DossierCaps): string[] {
  const found: string[] = [];
  const n = (v: number): string => v.toLocaleString('en-US');
  const cap = (k: 'max_files' | 'max_bytes' | 'path_max_bytes'): number | undefined =>
    (caps as unknown as Record<string, number | undefined>)[`${root}_${k}`];
  const isDirectory = (path: string): boolean => {
    try { return lstatSync(path).isDirectory(); } catch { return false; }
  };
  const listing = (path: string, shown: string) => {
    try { return readdirSync(path, { withFileTypes: true }); }
    catch { found.push(`dossier: ${shown} cannot be read`); return []; }
  };

  const maxFiles = cap('max_files');
  const maxBytes = cap('max_bytes');
  const pathMax = cap('path_max_bytes');
  let entries = 0;
  let bytes = 0;
  const walk = (path: string, shown: string): void => {
    for (const entry of listing(path, shown)) {
      const childShown = `${shown}/${entry.name}`;
      entries += 1;
      if (pathMax !== undefined && Buffer.byteLength(childShown) > pathMax) {
        found.push(`dossier cap: ${childShown} path is ${n(Buffer.byteLength(childShown))} bytes, over ${n(pathMax)}`);
      }
      const childPath = join(path, entry.name);
      if (entry.isDirectory()) walk(childPath, childShown);
      else {
        try { bytes += lstatSync(childPath).size; } catch { /* unreadable: reported by listing */ }
      }
    }
  };
  const rootPath = join(dir, root);
  if (isDirectory(rootPath)) walk(rootPath, root);
  if (maxFiles !== undefined && entries > maxFiles) {
    found.push(`dossier cap: ${root}/ holds ${n(entries)} entries, over ${n(maxFiles)}`);
  }
  if (maxBytes !== undefined && bytes > maxBytes) {
    found.push(`dossier cap: ${root}/ holds ${n(bytes)} bytes, over ${n(maxBytes)}`);
  }

  const indexPath = join(rootPath, 'index.html');
  try {
    const size = lstatSync(indexPath).size;
    if (size > INDEX_HTML_MAX_BYTES) {
      found.push(`dossier cap: ${root}/index.html is ${n(size)} bytes, over ${n(INDEX_HTML_MAX_BYTES)}`);
    }
  } catch {
    found.push(`dossier: ${root}/index.html is missing`);
  }

  const shotsDir = join(dir, 'screenshots');
  if (isDirectory(shotsDir)) {
    const shots = listing(shotsDir, 'screenshots').filter((e) => e.isFile() && !e.name.startsWith('.'));
    if (shots.length > caps.screenshots.max) {
      found.push(`dossier cap: screenshots/ holds ${n(shots.length)} images, over ${n(caps.screenshots.max)}`);
    }
    for (const shot of shots) {
      const path = join(shotsDir, shot.name);
      try {
        const size = lstatSync(path).size;
        if (size > caps.screenshots.max_bytes) {
          found.push(`dossier cap: screenshots/${shot.name} is ${n(size)} bytes, over ${n(caps.screenshots.max_bytes)}`);
        }
        const fd = openSync(path, 'r');
        const head = Buffer.alloc(8);
        readSync(fd, head, 0, 8, 0);
        closeSync(fd);
        const isPng = head[0] === 0x89 && head[1] === 0x50;
        const isJpeg = head[0] === 0xff && head[1] === 0xd8;
        if (!isPng && !isJpeg) found.push(`dossier: screenshots/${shot.name} is not a PNG or JPEG`);
      } catch {
        found.push(`dossier: screenshots/${shot.name} cannot be read`);
      }
    }
  }
  void DOSSIER_MAX_BYTES;
  void DOSSIER_MAX_IMAGES;
  void GAME_PATH_MAX_BYTES;
  return found;
}

function refusalReport(dir: string, root: 'game' | 'app', caps: DossierCaps, err: unknown): string {
  const lines = dossierRefusals(dir, root, caps);
  const head = err instanceof Error ? err.message : String(err);
  return [`${ENTRY_NAME}: the dossier was refused — ${head}`, ...lines].join('\n');
}
