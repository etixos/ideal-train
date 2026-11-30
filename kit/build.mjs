// Bundles the Carbon packages the prototype uses into one plain script: prototype/carbon-kit.js.
// Run `npm install` then `npm run build` here after changing src.js or updating Carbon.
import { build } from 'esbuild';
await build({
  entryPoints: ['src.js'],
  bundle: true,
  minify: true,
  format: 'iife',
  target: 'safari16',
  outfile: '../prototype/carbon-kit.js',
  loader: { '.css': 'text', '.svg': 'text' },
  legalComments: 'none',
  logLevel: 'info',
});
