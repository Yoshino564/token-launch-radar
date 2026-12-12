// Token Radar v7 rebuild (Iris) — entrypoint.
// Reads the sealed snapshot, fits the value + odds models from it, writes the
// ranked board, the dashboard's data, copies dashboard/ + screenshots/, and
// writes dossier.json with the kit's buildDossier. Standard library only.
//   MAKEFUN_OUTPUT_DIR=out node main.ts --input <snapshot.json>
// Deterministic: the same snapshot always writes the same bytes.
import { readFileSync, writeFileSync, mkdirSync, cpSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildRadar } from './lib/model.ts';
import type { Snapshot } from './lib/model.ts';
import { buildDossier } from './vendor/makefun-board.ts';

const root = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const flag = (name: string): string | null => {
  const i = args.indexOf(name);
  return i >= 0 && i + 1 < args.length ? args[i + 1] : null;
};
const inputPath = flag('--input') ?? '/input/snapshot.json';
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? flag('--output') ?? '/output';

const snapshot = JSON.parse(readFileSync(inputPath, 'utf8')) as Snapshot;
const radar = buildRadar(snapshot);

// Board: the gate's rows, in rank order. implied_value_usd never rises.
const board = {
  competition: 'token-radar-01',
  as_of: radar.as_of,
  rows: radar.rows.map((r) => ({
    slug: r.slug,
    name: r.name,
    rank: r.rank,
    implied_value_usd: r.implied_value_usd,
    farm_steps: r.farm_steps,
  })),
};
mkdirSync(outDir, { recursive: true });
mkdirSync(join(outDir, 'dashboard'), { recursive: true });
mkdirSync(join(outDir, 'screenshots'), { recursive: true });
writeFileSync(join(outDir, 'board.json'), JSON.stringify(board, null, 2) + '\n', 'utf8');

// Dashboard data: everything the page renders, beside the page.
const dataJs = `// Token Radar data, written by main.ts from the sealed snapshot.\nwindow.RADAR_DATA = ${JSON.stringify(radar)};\n`;
writeFileSync(join(outDir, 'data.js'), dataJs, 'utf8');

// Dashboard + screenshots, as shipped.
cpSync(join(root, 'dashboard'), join(outDir, 'dashboard'), { recursive: true });
const shotsDir = join(root, 'screenshots');
if (existsSync(shotsDir)) cpSync(shotsDir, join(outDir, 'screenshots'), { recursive: true });

// Dossier, exactly as the kit library writes it.
const dossier = buildDossier(outDir, { text_max_bytes: 65536 });
writeFileSync(join(outDir, 'dossier.json'), dossier);

const v = radar.value;
const o = radar.odds;
console.log(`token-radar v7 rebuild: ${radar.rows.length} board rows, watchlist ${radar.counts.watchlist} covered`);
console.log(
  `value log10(cap) = ${v.intercept.toFixed(4)} + ${v.slope.toFixed(4)} log10(TVL), n=${v.n}; ` +
    `LOO x${v.looMeanMiss.toFixed(2)}/x${v.looMedianMiss.toFixed(2)}, ` +
    `WF ab x${v.wfAbMeanMiss.toFixed(2)}/x${v.wfAbMedianMiss.toFixed(2)}, ` +
    `WF ba x${v.wfBaMeanMiss.toFixed(2)}/x${v.wfBaMedianMiss.toFixed(2)}`,
);
console.log(
  `odds logit = ${o.intercept.toFixed(4)} + ${o.slope.toFixed(4)} ln(1+age), n=${o.n}; ` +
    `CV Brier ${o.cvBrier.toFixed(4)} (base ${o.baseBrier.toFixed(4)}), AUC ${o.auc.toFixed(4)}`,
);
console.log(
  `farm verdicts FARM ${radar.farmVerdicts.FARM} / MARGINAL ${radar.farmVerdicts.MARGINAL} / SKIP ${radar.farmVerdicts.SKIP}; ` +
    `dossier ${dossier.length} bytes`,
);
