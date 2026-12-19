// Compresse les modèles de public/models (meshopt, sans perte visible).
// À relancer après un nouvel export Blender : npm run optimize:models
// crowd.glb reste tel quel (ses maillages sont instanciés directement par le code).
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';

const dir = 'public/models';
for (const f of readdirSync(dir).filter((n) => n.endsWith('.glb') && n !== 'crowd.glb')) {
  const path = `${dir}/${f}`;
  const buf = readFileSync(path);
  const json = buf.subarray(20, 20 + buf.readUInt32LE(12)).toString('utf8');
  if (json.includes('EXT_meshopt_compression')) { console.log(`${f} : déjà compressé`); continue; }
  execFileSync('npx', ['gltf-transform', 'meshopt', path, path, '--level', 'medium'], { stdio: 'inherit' });
}
