import { useMemo, useState } from "react";
import { MedicalTag } from '../DraftTools';
import { useGame, useLeague } from "../store";
import { Card, Chips, DataTable, Header, type Column } from "../components";
import { CONFIG } from "../../config";
import { bigBoard } from "../../engine/draft";
import {
  prospectRegion,
  SCOUT_REGIONS,
  scoutedBoard,
  scoutedOvr,
  scoutedPotential,
  setScoutRegion,
  toggleFocus,
} from "../../engine/scouting";
import { POSITIONS, type Player, type ScoutRegion } from "../../engine/types";
import { gradeClass } from "../format";
import { needMap } from "../../engine/draft";
import { needLevel, TeamNeeds } from "../TeamNeeds";
import { FitMark, fitSort } from "../Schemes";

export function ScoutingScreen() {
  const league = useLeague();
  const version = useGame((s) => s.version);
  const mutate = useGame((s) => s.mutate);
  const navigate = useGame((s) => s.navigate);
  const [pos, setPos] = useState("All");
  const sc = league.scouting;
  const { board, consensus } = useMemo(() => {
    const board = scoutedBoard(league);
    const consensus = new Map(bigBoard(league).map((p, i) => [p.id, i + 1]));
    return { board, consensus };
  }, [league, version]); // eslint-disable-line react-hooks/exhaustive-deps
  const rows = board
    .map((p, i) => ({ p, rank: i + 1 }))
    .filter((r) => pos === "All" || r.p.pos === pos);
  type Row = (typeof rows)[number];
  const focus = new Set(sc.focus);
  const myNeed = useMemo(
    () => needMap(league, league.userTeamId),
    [league, version],
  ); // eslint-disable-line react-hooks/exhaustive-deps

  const steps: { label: string; done: boolean; when: string }[] = [
    { label: "Regional scouting", done: sc.regional, when: "after Week 3" },
    { label: "National scouting", done: sc.national, when: "after Week 8" },
    { label: "Focus prospects (3)", done: sc.focusDone, when: "after Week 11" },
    { label: "Combine", done: sc.combine, when: "Draft Prep stage" },
  ];

  const cols: Column<Row>[] = [
    {
      key: "rank",
      label: "#",
      align: "right",
      render: (r) => r.rank,
      sort: (r) => r.rank,
    },
    {
      key: "name",
      label: "Prospect",
      sticky: true,
      render: (r) => (
        <span>
          {focus.has(r.p.id) && <span className="accent">★ </span>}
          {r.p.first[0]}. {r.p.last} {r.p.generational && <span className="tag dev-X">Generational</span>} <MedicalTag p={r.p} /> {league.scouting.interviews?.includes(r.p.id) && <span className="tag">Interviewed</span>}
        </span>
      ),
      sort: (r) => r.p.last,
    },
    {
      key: "pos",
      label: "Pos",
      render: (r) => r.p.pos,
      sort: (r) => POSITIONS.indexOf(r.p.pos),
    },
    {
      key: "ovr",
      label: "OVR est.",
      align: "center",
      render: (r) => rangeText(r.p),
      sort: (r) => scoutedOvr(r.p).est,
    },
    {
      key: "pot",
      label: "Pot",
      align: "center",
      render: (r) => {
        const g = scoutedPotential(r.p).grade;
        return <span className={gradeClass(g)}>{g}</span>;
      },
      sort: (r) => scoutedPotential(r.p).est,
    },
    { key: "fit", label: "Fit", align: "center", render: (r) => <FitMark p={r.p} />, sort: (r) => fitSort(league, r.p) },
    {
      key: "need",
      label: "Your need",
      render: (r) => {
        const lv = needLevel(myNeed[r.p.pos]);
        return lv ? (
          <span
            className={`pill ${lv === "High" ? "bad" : lv === "Medium" ? "warn" : ""}`}
          >
            {lv}
          </span>
        ) : (
          <span className="muted">-</span>
        );
      },
      sort: (r) => myNeed[r.p.pos],
    },
    {
      key: "sc",
      label: "Scouted",
      align: "right",
      render: (r) => `${r.p.scout ?? 0}%`,
      sort: (r) => r.p.scout ?? 0,
    },
    {
      key: "cons",
      label: "Consensus",
      align: "right",
      render: (r) => `#${consensus.get(r.p.id)}`,
      sort: (r) => consensus.get(r.p.id) ?? 999,
    },
    {
      key: "reg",
      label: "Region",
      render: (r) => <span className="muted">{prospectRegion(r.p)}</span>,
      sort: (r) => prospectRegion(r.p),
    },
    {
      key: "col",
      label: "College",
      render: (r) => <span className="muted">{r.p.college ?? "-"}</span>,
      sort: (r) => r.p.college ?? "",
    },
    {
      key: "focus",
      label: "Focus",
      align: "center",
      render: (r) => (
        <button
          className="btn small"
          disabled={
            sc.focusDone || (!focus.has(r.p.id) && sc.focus.length >= 3)
          }
          onClick={(e) => {
            e.stopPropagation();
            mutate((l) => toggleFocus(l, r.p.id));
          }}
        >
          {focus.has(r.p.id) ? "★" : "☆"}
        </button>
      ),
    },
  ];

  return (
    <>
      <Header
        title="Scouting"
        subtitle={`${league.draftYear} class · ${league.draftClass.length} prospects`}
      />
      <div className="content">
        <div className="two-col">
          <Card title="Calendar">
            {steps.map((s) => (
              <div
                key={s.label}
                className="spread small"
                style={{ minHeight: 30 }}
              >
                <span className={s.done ? "muted" : ""}>
                  {s.done ? "✓" : "○"} {s.label}
                </span>
                <span className="muted">{s.when}</span>
              </div>
            ))}
            <div className="small muted" style={{ marginTop: 6 }}>
              Ratings show as ranges that narrow as your scouts' progress grows.
              The combine makes speed, strength and other measurables exact.
            </div>
          </Card>
          <Card title="Scouts">
            {sc.scouts.map((s, i) => (
              <div key={s.name} className="spread" style={{ minHeight: 48 }}>
                <span>
                  {s.name}{" "}
                  <span className="small muted">
                    Tier {s.tier} (+
                    {Math.round(CONFIG.scouting.tierBonus[s.tier] * 100)}%)
                  </span>
                </span>
                <select
                  aria-label={`${s.name} region`}
                  style={{ width: 130 }}
                  value={s.region}
                  onChange={(e) =>
                    mutate((l) =>
                      setScoutRegion(l, i, e.target.value as ScoutRegion),
                    )
                  }
                >
                  {SCOUT_REGIONS.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>
            ))}
            <div className="small muted">
              Regional scouts cover colleges in their region; the National scout
              skims everyone, adds to the top 100 and runs the focus workups.
              Swapping a region swaps the two scouts.
            </div>
          </Card>
        </div>
        <div className="two-col">
          <Card title={`Focus prospects (${sc.focus.length}/3)`}>
            {sc.focus.length === 0 && (
              <div className="small muted">
                {sc.focusDone
                  ? "Focus workups are done."
                  : "Tap ☆ on up to three prospects before Week 11. If you pick none, your staff chooses."}
              </div>
            )}
            {sc.focus.map((id) => {
              const p =
                league.draftClass.find((x) => x.id === id) ??
                league.players[id];
              return p ? (
                <div key={id} className="small">
                  ★ {p.pos} {p.first} {p.last} ({p.college}) · {p.scout ?? 0}%
                  scouted
                </div>
              ) : null;
            })}
          </Card>
          <TeamNeeds
            defaultTeam={league.userTeamId}
            note="Use them to choose your focus prospects."
          />
        </div>
        <Chips value={pos} options={["All", ...POSITIONS]} onChange={setPos} />
        <DataTable
          rows={rows}
          columns={cols}
          rowKey={(r) => r.p.id}
          initialSort="rank"
          initialDir="asc"
          maxHeight="65vh"
          onRowClick={(r) => navigate({ name: "player", id: r.p.id })}
        />
        <div className="small muted" style={{ marginTop: 6 }}>
          Your board ranks prospects by your scouts' view. Consensus is where
          the league has them. Auto picks in the draft follow your board.
        </div>
      </div>
    </>
  );
}

export function rangeText(p: Player): string {
  const o = scoutedOvr(p);
  return o.hi - o.lo <= 1 ? `${o.est}` : `${o.lo}-${o.hi}`;
}
