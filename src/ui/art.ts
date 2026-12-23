// Pictures for menus: cut out of docs/concept by art/make.sh, and boss parts photographed from their own models.
const files = import.meta.glob<string>('./art/*.webp', { eager: true, query: '?url', import: 'default' });

/** Address of a picture by the id of what it shows: a crew member, titan, weapon or boss part. Null if there is none. */
export const art = (id: string): string | null => files[`./art/${id}.webp`] ?? null;
