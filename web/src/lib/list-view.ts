import { z } from 'zod';

const base = {
  search: z.record(z.string(), z.unknown()),
  selected: z.string(),
  scroll: z.number(),
  neighbors: z.array(z.string()).optional(),
};

export function listViewReader<Search extends object, Extra extends z.ZodRawShape>(
  key: string, parseSearch: (input: Record<string, unknown>) => Search, extra: Extra,
) {
  const schema = z.intersection(z.object(base), z.object(extra));
  return () => {
    try {
      const stored = sessionStorage.getItem(key);
      if (!stored) return undefined;
      const view = schema.safeParse(JSON.parse(stored));
      if (!view.success) return undefined;
      const search = parseSearch(view.data.search);
      if (!Object.entries(view.data.search).every(([name, value]) => Object.hasOwn(search, name)
        && search[name as keyof Search] === value)) return undefined;
      return { ...view.data, search };
    } catch {
      return undefined;
    }
  };
}

export function sameListSearch<Search extends object>(first: Search, second: Search) {
  return Object.entries(first).every(([name, value]) => second[name as keyof Search] === value)
    && Object.entries(second).every(([name, value]) => first[name as keyof Search] === value);
}
