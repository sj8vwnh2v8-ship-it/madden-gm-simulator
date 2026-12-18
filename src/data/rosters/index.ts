// One editable CSV file per team (BUF.csv, MIA.csv, ...). See docs/ROSTER_NOTES.md for
// the format and for what is missing from each team.
const files = import.meta.glob('./*.csv', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;

export const TEAM_ROSTER_CSV: Record<string, string> = Object.fromEntries(
  Object.entries(files).map(([path, text]) => [path.replace('./', '').replace('.csv', ''), text]),
);
