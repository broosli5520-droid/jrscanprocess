import {readFileSync,writeFileSync} from 'node:fs';
import {createInterface} from 'node:readline/promises';
const path = new URL('../wrangler.jsonc',import.meta.url);
const config=readFileSync(path,'utf8');
const re=/"database_id"\s*:\s*"([^"]+)"/;
const valid=s=>/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(s);
if (!valid(config.match(re)?.[1]||'')) {
 const rl=createInterface({input:process.stdin,output:process.stdout});
 const id=(await rl.question('Paste existing jr_db Database ID from Cloudflare: ')).trim(); rl.close();
 if(!valid(id)) {console.error('Invalid database ID');process.exit(1);}
 writeFileSync(path,config.replace(re,`"database_id": "${id}"`));
}
