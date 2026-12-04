// Génère robots/index.json à partir des fichiers du dossier robots/ (nom, taille, date). Conserve les noms/options déjà édités.
// Usage : node tools/robots-index.mjs     (relancer après avoir ajouté ou remplacé un fichier ; aussi fait par GitHub Actions)
import fs from 'node:fs';
import path from 'node:path';
const dir = new URL('../robots/', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'), out = path.join(dir, 'index.json');
const EXT = /\.(step|stp|iges|igs|stl|obj|glb|gltf|ply)$/i;
const old = fs.existsSync(out) ? JSON.parse(fs.readFileSync(out, 'utf8')) : [];
const keep = new Map(old.map((e) => [e.file, e]));
const list = fs.readdirSync(dir).filter((f) => EXT.test(f)).sort().map((file) => {
  const st = fs.statSync(path.join(dir, file)), prev = keep.get(file) || {};
  return { ...prev, file, name: prev.name || file.replace(/\.[^.]+$/, '').replace(/_+/g, ' ').trim(), size: st.size, mtime: Math.round(st.mtimeMs) };
});
fs.writeFileSync(out, JSON.stringify(list, null, 2) + '\n');
console.log(`${list.length} robot(s) dans robots/index.json`);
list.forEach((e) => console.log(`  ${e.name}  (${e.file})`));
