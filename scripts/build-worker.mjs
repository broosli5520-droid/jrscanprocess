// Bundles worker/index.ts into dist/_worker.js so Cloudflare Pages runs it in front of the static site.
import { build } from 'esbuild';
await build({ entryPoints: ['worker/index.ts'], outfile: 'dist/_worker.js', bundle: true, format: 'esm', platform: 'neutral',
  target: 'es2022', minify: true, conditions: ['workerd', 'worker', 'browser'], mainFields: ['module', 'main'], legalComments: 'none' });
console.log('built dist/_worker.js');
