import { build } from 'esbuild';
import fs from 'node:fs';

fs.mkdirSync('worker/build', { recursive: true });

await build({
  entryPoints: ['worker/index.js'],
  bundle: true,
  format: 'esm',
  platform: 'browser',
  target: 'es2022',
  outfile: 'worker/build/worker.js',
  define: { 'process.env.NODE_ENV': '"production"' },
  minify: true,
  logLevel: 'info',
  legalComments: 'none',
});

const size = fs.statSync('worker/build/worker.js').size;
console.log(`worker bundle: ${(size / 1024).toFixed(1)} KiB`);
