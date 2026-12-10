import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
const config = readFileSync(new URL('../wrangler.jsonc', import.meta.url), 'utf8');
const id = config.match(/"database_id"\s*:\s*"([^"]+)"/)?.[1];
if (!id || !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) { console.error('Set the existing jr_db database ID in wrangler.jsonc first.'); process.exit(1); }
const cli = new URL('../node_modules/wrangler/bin/wrangler.js', import.meta.url);
import { fileURLToPath } from 'node:url';
for (const args of [['d1','migrations','apply','jr_db','--remote'],['deploy']]) {
 const r = spawnSync(process.execPath,[fileURLToPath(cli),...args],{stdio:'inherit',env:process.env});
 if (r.status !== 0) { console.error('Stopped: '+args.join(' ')); process.exit(r.status || 1); }
}
