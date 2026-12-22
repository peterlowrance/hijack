// node scripts/assets/infantry.mjs
// Bakes every infantry animation into public/assets/infantry/.
import { mkdirSync, writeFileSync } from 'node:fs';
import { WEAPONS, bakeTroopers } from './infantry-humanoid.mjs';
import { bakeMachines } from './infantry-machines.mjs';

const OUT = 'public/assets/infantry';
const sheets = { ...bakeTroopers(), ...bakeMachines() };
const parts = [], sets = {};
let offset = 0;
for (const [name, sheet] of Object.entries(sheets)) {
  const data = sheet.halves();
  for (const x of data) if ((x & 0x7c00) === 0x7c00) throw new Error(`${name}: a pose is not a number`);
  sets[name] = sheet.meta(offset);
  if (WEAPONS[name === 'shield' ? 'baton' : name]) sets[name].muzzle = WEAPONS[name === 'shield' ? 'baton' : name].muzzle;
  parts.push(Buffer.from(data.buffer));
  offset += data.length;
}
mkdirSync(OUT, { recursive: true });
writeFileSync(`${OUT}/poses.bin`, Buffer.concat(parts));
writeFileSync(`${OUT}/poses.json`, JSON.stringify(sets));
for (const [name, s] of Object.entries(sets)) console.log(name, `${s.width}x${s.height}`, Object.entries(s.clips).map(([c, k]) => `${c}:${k.frames}${k.stride ? `/${k.stride}m` : ''}`).join(' '));
console.log(`${(offset * 2 / 1024).toFixed(0)} KB`);
