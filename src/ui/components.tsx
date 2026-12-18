import { useMemo, useState, type ReactNode } from 'react';
import { useGame } from './store';
import type { Team } from '../engine/types';
import { accentColor } from './format';

export function Header({ title, subtitle, right, back = true }: { title: ReactNode; subtitle?: ReactNode; right?: ReactNode; back?: boolean }) {
  const goBack = useGame((s) => s.back);
  const canBack = useGame((s) => s.stack.length > 0);
  return (
    <header className="topbar">
      {back && canBack ? (
        <button className="icon-btn" onClick={goBack} aria-label="Back">
          ‹
        </button>
      ) : (
        <span className="icon-spacer" />
      )}
      <div className="topbar-title">
        <div className="title">{title}</div>
        {subtitle && <div className="subtitle">{subtitle}</div>}
      </div>
      <div className="topbar-right">{right}</div>
    </header>
  );
}

export function TeamChip({ team, small }: { team: Team; small?: boolean }) {
  return (
    <span className={small ? 'team-chip small' : 'team-chip'} style={{ background: team.colors[0], color: '#fff', borderColor: team.colors[1] }}>
      {team.abbr}
    </span>
  );
}

export function TeamDot({ team }: { team: Team }) {
  return <span className="team-dot" style={{ background: accentColor(team) }} />;
}

export function Segmented<T extends string>({ value, options, onChange }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <div className="segmented" role="tablist">
      {options.map((o) => (
        <button key={o.value} role="tab" aria-selected={o.value === value} className={o.value === value ? 'active' : ''} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export interface Column<T> {
  key: string;
  label: string;
  render: (row: T) => ReactNode;
  sort?: (row: T) => number | string;
  align?: 'left' | 'right' | 'center';
  sticky?: boolean;
  title?: string;
}

/**
 * Sortable table with a sticky header and sticky first column.
 * It scrolls sideways (and vertically) inside its own box, never the page.
 */
export function DataTable<T>({
  rows,
  columns,
  rowKey,
  onRowClick,
  initialSort,
  initialDir = 'desc',
  maxHeight,
  rowClass,
}: {
  rows: T[];
  columns: Column<T>[];
  rowKey: (row: T) => string | number;
  onRowClick?: (row: T) => void;
  initialSort?: string;
  initialDir?: 'asc' | 'desc';
  maxHeight?: string;
  rowClass?: (row: T) => string;
}) {
  const [sortKey, setSortKey] = useState(initialSort);
  const [dir, setDir] = useState<'asc' | 'desc'>(initialDir);
  const sorted = useMemo(() => {
    const col = columns.find((c) => c.key === sortKey);
    if (!col?.sort) return rows;
    const f = col.sort;
    return [...rows].sort((a, b) => {
      const x = f(a);
      const y = f(b);
      const c = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y));
      return dir === 'asc' ? c : -c;
    });
  }, [rows, columns, sortKey, dir]);

  const clickHeader = (c: Column<T>) => {
    if (!c.sort) return;
    if (c.key === sortKey) setDir(dir === 'asc' ? 'desc' : 'asc');
    else {
      setSortKey(c.key);
      setDir(typeof c.sort(rows[0] ?? ({} as T)) === 'string' ? 'asc' : 'desc');
    }
  };

  return (
    <div className="table-wrap" style={maxHeight ? { maxHeight } : undefined}>
      <table className="data-table">
        <thead>
          <tr>
            {columns.map((c) => (
              <th
                key={c.key}
                className={`${c.sticky ? 'sticky-col' : ''} ${c.sort ? 'sortable' : ''} align-${c.align ?? 'left'}`}
                onClick={() => clickHeader(c)}
                title={c.title}
                aria-sort={c.key === sortKey ? (dir === 'asc' ? 'ascending' : 'descending') : undefined}
              >
                {c.label}
                {c.key === sortKey ? (dir === 'asc' ? ' ▲' : ' ▼') : ''}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {sorted.map((r) => (
            <tr key={rowKey(r)} onClick={onRowClick ? () => onRowClick(r) : undefined} className={`${onRowClick ? 'clickable' : ''} ${rowClass?.(r) ?? ''}`}>
              {columns.map((c) => (
                <td key={c.key} className={`${c.sticky ? 'sticky-col' : ''} align-${c.align ?? 'left'}`}>
                  {c.render(r)}
                </td>
              ))}
            </tr>
          ))}
          {sorted.length === 0 && (
            <tr>
              <td colSpan={columns.length} className="empty">
                Nothing to show.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

export function Chips<T extends string>({ value, options, onChange }: { value: T; options: T[]; onChange: (v: T) => void }) {
  return (
    <div className="chips">
      {options.map((o) => (
        <button key={o} className={o === value ? 'chip active' : 'chip'} onClick={() => onChange(o)}>
          {o}
        </button>
      ))}
    </div>
  );
}

export function Card({ title, children, right }: { title?: ReactNode; children: ReactNode; right?: ReactNode }) {
  return (
    <section className="card">
      {(title || right) && (
        <div className="card-head">
          <h3>{title}</h3>
          {right}
        </div>
      )}
      {children}
    </section>
  );
}
