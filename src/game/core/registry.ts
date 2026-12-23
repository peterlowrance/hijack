// Finds every content file by itself. Adding a file adds the content; there is
// no list to edit. The file name is the id.
import type { Career } from '../run/state';
import type { ArenaDef, BossDef, ChangeDef, EnemyDef, GunDef, PartDef, SprintDef, TitanDef, Unlock, UpgradeDef } from './types';
import { BIOMES, BOSSES, ENEMIES, GUNS, TITANS } from './vocab';

type Def = { id: string };
/** Folder name to the first part of the file name it must use, if that is a closed list. */
const FOLDERS: Record<string, readonly string[] | null> = {
  boons: null, duos: null, glue: null, gambles: null,
  elites: TITANS, parts: BOSSES, titans: TITANS, weapons: GUNS, enemies: ENEMIES, bosses: BOSSES, arenas: BIOMES, sprints: BIOMES, changes: BIOMES,
};

/** Exported so tests can feed it bad files. Throws an error naming the file. */
export function register(files: Record<string, { default?: Def }>): Record<string, Map<string, Def>> {
  const found = Object.fromEntries(Object.keys(FOLDERS).map((f) => [f, new Map<string, Def>()]));
  // Sorted, so the same seed offers the same things on every machine.
  for (const path of Object.keys(files).sort()) {
    const [, folder, id] = path.match(/content\/([^/]+)\/([^/]+)\.ts$/) ?? [];
    if (!(folder in FOLDERS)) throw new Error(`${path}: there is no content folder called "${folder}"`);
    const def = files[path].default, owner = FOLDERS[folder];
    if (!def) throw new Error(`${path}: needs a default export made with a helper from core/define.ts`);
    if (def.id && def.id !== id) throw new Error(`${path}: this is "${def.id}", so the file must be called ${def.id}.ts`);
    if (owner && !owner.includes(id.split('.')[0])) throw new Error(`${path}: the name must start with one of ${owner.join(', ')}`);
    def.id = id;
    found[folder].set(id, def);
  }
  const upgrades = ['boons', 'duos', 'glue', 'parts', 'elites', 'gambles'].flatMap((f) => [...found[f].keys()]);
  const twice = upgrades.find((id, i) => upgrades.indexOf(id) !== i);
  if (twice) throw new Error(`two upgrades are called "${twice}": rename one of the files`);
  for (const id of found.changes.keys()) if (!found.arenas.has(id)) throw new Error(`content/changes/${id}.ts: there is no arena called "${id}"`);
  return found;
}

const found = register(import.meta.glob<{ default?: Def }>('../content/*/*.ts', { eager: true }));

class Shelf<T extends Def> {
  readonly all: readonly T[];
  constructor(private readonly what: string, ...folders: string[]) {
    this.all = folders.flatMap((f) => [...found[f].values()]) as T[];
  }
  get(id: string): T {
    const def = this.all.find((d) => d.id === id);
    if (!def) throw new Error(`no ${this.what} called "${id}"`);
    return def;
  }
  has(id: string): boolean {
    return this.all.some((d) => d.id === id);
  }
}

export const Content = {
  /** Boons, duos, glue, parts, elites and gambles together. */
  upgrades: new Shelf<UpgradeDef>('upgrade', 'boons', 'duos', 'glue', 'parts', 'elites', 'gambles'),
  parts: new Shelf<PartDef>('boss part', 'parts'),
  titans: new Shelf<TitanDef>('titan', 'titans'),
  weapons: new Shelf<GunDef>('weapon', 'weapons'),
  enemies: new Shelf<EnemyDef>('enemy', 'enemies'),
  bosses: new Shelf<BossDef>('boss', 'bosses'),
  arenas: new Shelf<ArenaDef>('arena', 'arenas'),
  sprints: new Shelf<SprintDef>('sprint', 'sprints'),
  /** Called after the arena they change. */
  changes: new Shelf<ChangeDef>('change', 'changes'),
};

export const unlocked = <T extends { unlock?: Unlock }>(defs: readonly T[], career: Career): T[] =>
  defs.filter((d) => !d.unlock || d.unlock.when(career));

const SINGLE: Record<string, string> = { enemie: 'enemy', dashe: 'dash' };
/** What the card says at a given level. Throws if the text names a value that does not exist. */
export function cardText(def: UpgradeDef, v: Record<string, number>): string {
  return def.text.replace(/\{(\w+)(%?)\}/g, (_, name: string, percent: string) => {
    if (!(name in v)) throw new Error(`${def.id}: the text uses {${name}} but values has no "${name}"`);
    return percent ? `${Math.round(v[name] * 100)}%` : `${+v[name].toFixed(1)}`;
  }).replace(/(^|[^\d.])1 ((?:more |extra )?)(second|metre|time|enemie|shot|soldier|jump|dashe|titan)s\b/g, (_, before: string, how: string, one: string) => `${before}1 ${how}${SINGLE[one] ?? one}`);
}
