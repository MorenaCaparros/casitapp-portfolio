export const TASK_CATEGORIES = [
  'kitchen',
  'cleaning',
  'laundry',
  'shopping',
  'outdoor',
  'kids',
  'other',
] as const;
export const REWARD_CATEGORIES = ['food', 'outings', 'rest', 'play', 'other'] as const;

export type TaskCategory = (typeof TASK_CATEGORIES)[number];
export type RewardCategory = (typeof REWARD_CATEGORIES)[number];

/** Sin acentos y en minúsculas: "limpiár" encuentra "Limpiar". */
export function normalize(text: string) {
  return text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
}

/** Filtra por texto en el nombre y por categoría. Lo que no tiene categoría cuenta como "other". */
export function filterItems<T extends { name: string; category: string | null }>(
  items: T[],
  query: string,
  category: string | null,
): T[] {
  const q = normalize(query);
  return items.filter(
    (item) =>
      (category === null || (item.category ?? 'other') === category) &&
      (q === '' || normalize(item.name).includes(q)),
  );
}

/** Solo se muestran las categorías que tienen algo (para no ofrecer filtros vacíos). */
export function usedCategories<T extends string>(
  items: { category: string | null }[],
  all: readonly T[],
): T[] {
  const used = new Set(items.map((i) => i.category ?? 'other'));
  return all.filter((c) => used.has(c));
}

/** Agrupa por categoría, en el orden de la lista; se omiten las vacías. */
export function groupByCategory<I, T extends string>(
  items: I[],
  all: readonly T[],
  categoryOf: (item: I) => string | null | undefined,
): { category: T; items: I[] }[] {
  const known = (value: string | null | undefined) =>
    all.find((c) => c === value) ?? ('other' as T);
  return all
    .map((category) => ({
      category,
      items: items.filter((item) => known(categoryOf(item)) === category),
    }))
    .filter((group) => group.items.length > 0);
}
