// How content files are written. Each file default-exports the result of one of
// these. Ids come from the file name, so there is none to type.
import type { Action, Element } from './vocab';
import type {
  ArenaDef, BossDef, ChangeDef, EnemyDef, GunDef, HitVolume, PartDef, Scale, SprintDef, TitanDef, UpgradeDef, Values,
} from './types';

type Card<V extends Values, S> = Omit<UpgradeDef<V, S>, 'id' | 'kind' | 'action' | 'elements'>;
type NoId<T> = Omit<T, 'id'>;

/** A value at level 1, what each repeat adds, and where that stops. */
export const per = (base: number, gain = 0, cap = gain >= 0 ? Infinity : 0): Scale => ({ base, per: gain, cap });

export const boon = <V extends Values, S>(action: Action, element: Element, d: Card<V, S>): UpgradeDef<V, S> =>
  ({ ...d, id: `${action}.${element}`, kind: 'boon', action, elements: [element] });
export const duo = <V extends Values, S>(a: Element, b: Element, d: Card<V, S>): UpgradeDef<V, S> =>
  ({ ...d, id: [a, b].sort().join('.'), kind: 'duo', action: null, elements: [a, b] });
export const glue = <V extends Values, S>(d: Card<V, S>): UpgradeDef<V, S> =>
  ({ ...d, id: '', kind: 'glue', action: null, elements: [] });
export const gamble = <V extends Values, S>(d: Card<V, S>): UpgradeDef<V, S> =>
  ({ ...d, id: '', kind: 'gamble', action: null, elements: [] });
export const elite = <V extends Values, S>(d: Card<V, S>): UpgradeDef<V, S> =>
  ({ ...d, id: '', kind: 'elite', action: null, elements: [] });
export const part = <V extends Values, S>(d: Omit<PartDef<V, S>, 'id' | 'kind' | 'action' | 'elements'>): PartDef<V, S> =>
  ({ ...d, id: '', kind: 'part', action: d.slot === 'legs' ? 'move' : null, elements: [] });

const named = <T extends { id: string }>(d: NoId<T>): T => ({ ...d, id: '' }) as unknown as T;
export const titan = (d: NoId<TitanDef>): TitanDef => named<TitanDef>(d);
export const gun = (d: NoId<GunDef>): GunDef => named<GunDef>(d);
export const enemy = (d: NoId<EnemyDef>): EnemyDef => named<EnemyDef>(d);
export const boss = (d: NoId<BossDef>): BossDef => named<BossDef>(d);
export const arena = (d: NoId<ArenaDef>): ArenaDef => named<ArenaDef>(d);
export const change = (d: NoId<ChangeDef>): ChangeDef => named<ChangeDef>(d);
export const sprint = (d: NoId<SprintDef>): SprintDef => named<SprintDef>(d);

/** An upright capsule target from `low` to `high` metres, optionally off centre. */
export const volume = (
  part: HitVolume['part'], low: number, high: number, r: number, o: { x?: number; z?: number; weak?: boolean } = {},
): HitVolume => ({
  part, r, weak: o.weak,
  a: { x: o.x ?? 0, y: low + r, z: o.z ?? 0 },
  b: { x: o.x ?? 0, y: Math.max(low + r, high - r), z: o.z ?? 0 },
});
