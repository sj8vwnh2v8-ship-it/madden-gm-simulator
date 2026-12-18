import { useEffect, useState } from 'react';
import { buildContract, contractGuaranteed, type ContractTerms } from '../engine/contracts';
import { money } from './format';

export type Terms = Omit<ContractTerms, 'startSeason'>;

/** Years / per-year / bonus / guarantees, with a preview of the first-year cap hit. */
export function ContractForm({
  initial,
  startSeason,
  submitLabel,
  onSubmit,
  disabled,
  extra,
  onChange,
}: {
  initial: Terms;
  startSeason: number;
  submitLabel: string;
  onSubmit: (t: Terms) => void;
  disabled?: boolean;
  extra?: React.ReactNode;
  onChange?: (t: Terms) => void;
}) {
  const [years, setYears] = useState(initial.years);
  const [apyM, setApyM] = useState((initial.apy / 1000).toFixed(2));
  const [bonusPct, setBonusPct] = useState(Math.round(initial.bonusPct * 100));
  const [gtd, setGtd] = useState(Math.min(initial.gtdYears, initial.years));
  const apy = Math.max(0, Math.round((Number(apyM) || 0) * 1000));
  const terms: Terms = { years, apy, bonusPct: bonusPct / 100, gtdYears: Math.min(gtd, years) };
  const c = buildContract({ ...terms, startSeason });
  const sig = `${terms.years}|${terms.apy}|${terms.bonusPct}|${terms.gtdYears}`;
  useEffect(() => onChange?.(terms), [sig]); // eslint-disable-line react-hooks/exhaustive-deps
  const first = c.years[0];
  return (
    <div>
      <div className="form-grid">
        <label className="field">
          <span>Years</span>
          <select value={years} onChange={(e) => setYears(Number(e.target.value))}>
            {[1, 2, 3, 4, 5, 6, 7].map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Per year ($M)</span>
          <input type="number" inputMode="decimal" step="0.05" min="0" value={apyM} onChange={(e) => setApyM(e.target.value)} />
        </label>
        <label className="field">
          <span>Signing bonus</span>
          <select value={bonusPct} onChange={(e) => setBonusPct(Number(e.target.value))}>
            {[0, 10, 20, 30, 40, 50, 60].map((b) => (
              <option key={b} value={b}>
                {b}% of total
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Guaranteed years</span>
          <select value={Math.min(gtd, years)} onChange={(e) => setGtd(Number(e.target.value))}>
            {Array.from({ length: years + 1 }, (_, i) => (
              <option key={i} value={i}>
                {i === 0 ? 'None' : `${i} yr${i > 1 ? 's' : ''}`}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="small muted">
        Total {money(apy * years)} · Guaranteed {money(contractGuaranteed(c))} · {startSeason} cap hit {money(first.base + first.proration)}
      </div>
      {extra}
      <button className="btn primary block" style={{ marginTop: 8 }} disabled={disabled || apy <= 0} onClick={() => onSubmit(terms)}>
        {submitLabel}
      </button>
    </div>
  );
}
