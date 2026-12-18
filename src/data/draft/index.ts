// Real draft classes by year (CSV). Years without a file are generated.
const files = import.meta.glob('./*.csv', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;

export const DRAFT_CLASS_CSV: Record<number, string> = Object.fromEntries(
  Object.entries(files).map(([path, text]) => [Number(path.replace('./', '').replace('.csv', '')), text]),
);
