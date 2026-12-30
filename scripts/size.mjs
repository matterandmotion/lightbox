// Prints the minified and gzipped size of the library, as a bundler would ship
// it, and fails when the JavaScript grows past the budget. In GitHub Actions
// the table also goes to the job summary.
import { appendFile, readFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import { transform } from 'esbuild';

const BUDGET = 6 * 1024; // bytes of minified and gzipped JavaScript

const files = [
  ['src/lightbox.js', 'js'],
  ['src/lightbox.css', 'css'],
];

const rows = [];
for (const [file, loader] of files) {
  const source = await readFile(new URL(`../${file}`, import.meta.url), 'utf8');
  const { code } = await transform(source, { loader, minify: true, target: 'es2022', legalComments: 'none' });
  rows.push({ file, loader, raw: Buffer.byteLength(source), min: Buffer.byteLength(code), gzip: gzipSync(code, { level: 9 }).length });
}

console.log('file                    raw     min  min+gzip');
for (const { file, raw, min, gzip } of rows) {
  console.log(`${file.padEnd(18)} ${String(raw).padStart(8)} ${String(min).padStart(7)} ${String(gzip).padStart(9)}`);
}

if (process.env.GITHUB_STEP_SUMMARY) {
  const table = rows.map(({ file, raw, min, gzip }) => `| \`${file}\` | ${raw} | ${min} | ${gzip} |`).join('\n');
  await appendFile(
    process.env.GITHUB_STEP_SUMMARY,
    `### Size (bytes)\n\n| File | Raw | Minified | Min + gzip |\n| --- | ---: | ---: | ---: |\n${table}\n\nBudget for the JavaScript: ${BUDGET} bytes min + gzip.\n`,
  );
}

const js = rows.find((row) => row.loader === 'js');
if (js && js.gzip > BUDGET) {
  console.error(`${js.file} is ${js.gzip} bytes min+gzip, over the ${BUDGET} byte budget.`);
  process.exitCode = 1;
}
