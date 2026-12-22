// Pictures for menus. Cut out of docs/concept by art/make.sh.
const files = import.meta.glob<string>('./art/*.webp', { eager: true, query: '?url', import: 'default' });

/** Address of a picture by the id of what it shows: a crew member, titan or weapon, or 'title'. Null if there is none. */
export const art = (id: string): string | null => files[`./art/${id}.webp`] ?? null;
