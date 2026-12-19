import { useMemo, useState } from "react";
import { useGame, useLeague } from "./store";
import { Card, TeamChip } from "./components";
import { needMap } from "../engine/draft";
import { POSITIONS, type Pos } from "../engine/types";
import { contractEndSeason, teamPlayers } from "../engine/contracts";
import { STARTERS, ROSTER_TEMPLATE } from "../engine/positions";

/** Need level labels (same scale the CPU drafts by: 0..2). */
export function needLevel(n: number): "High" | "Medium" | "Low" | null {
  return n >= 1.2 ? "High" : n >= 0.6 ? "Medium" : n >= 0.25 ? "Low" : null;
}

/** A team's biggest needs: the positions CPU teams weigh when they pick. */
export function TeamNeeds({
  defaultTeam,
  note,
  onPick,
}: {
  defaultTeam: number;
  note?: string;
  /** Makes each need tappable (e.g. to filter a player list by that position). */
  onPick?: (pos: Pos) => void;
}) {
  const league = useLeague();
  const version = useGame((s) => s.version);
  const [picked, setPicked] = useState<number | null>(null);
  const teamId = picked ?? defaultTeam;
  const team = league.teams[teamId];
  const needs = useMemo(() => {
    const need = needMap(league, teamId);
    const roster = teamPlayers(league, teamId);
    return (POSITIONS as readonly Pos[])
      .map((pos) => {
        const at = roster
          .filter((p) => p.pos === pos)
          .sort((a, b) => b.ovr - a.ovr);
        return {
          pos,
          n: need[pos],
          level: needLevel(need[pos]),
          starter: at[STARTERS[pos] - 1]?.ovr,
          count: at.length,
          want: ROSTER_TEMPLATE[pos],
        };
      })
      .filter((x) => x.level)
      .sort((a, b) => b.n - a.n);
  }, [league, version, teamId]);
  const inSeason = ["preseason", "regular", "playoffs", "seasonEnd"].includes(
    league.phase,
  );
  const expiring = useMemo(() => {
    if (!inSeason) return [];
    const roster = teamPlayers(league, teamId).filter((p) => !p.ps);
    return (POSITIONS as readonly Pos[]).flatMap((pos) =>
      roster
        .filter((p) => p.pos === pos)
        .sort((a, b) => b.ovr - a.ovr)
        .slice(0, STARTERS[pos])
        .filter(
          (p) => p.contract && contractEndSeason(p.contract) <= league.season,
        ),
    );
  }, [league, version, teamId, inSeason]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Card
      title="Team needs"
      right={
        <select
          aria-label="Team"
          value={teamId}
          onChange={(e) => setPicked(Number(e.target.value))}
          style={{ minHeight: 36 }}
        >
          {league.teams.map((t) => (
            <option key={t.id} value={t.id}>
              {t.abbr}
              {t.id === league.userTeamId ? " (you)" : ""}
            </option>
          ))}
        </select>
      }
    >
      <div className="small muted" style={{ marginBottom: 6 }}>
        <TeamChip team={team} small /> {team.city} {team.name}: weak starters
        and thin spots. {note ?? "CPU teams weigh these with best available."}
      </div>
      {needs.length === 0 && (
        <div className="small">
          No real needs: they can take the best player available.
        </div>
      )}
      {needs.map((x) => (
        <div
          key={x.pos}
          className="spread"
          style={{ minHeight: onPick ? 44 : 32, cursor: onPick ? "pointer" : undefined }}
          role={onPick ? "button" : undefined}
          tabIndex={onPick ? 0 : undefined}
          onClick={onPick ? () => onPick(x.pos) : undefined}
          onKeyDown={onPick ? (e) => e.key === "Enter" && onPick(x.pos) : undefined}
        >
          <span>
            <b>{x.pos}</b>{" "}
            <span className="small muted">
              starter {x.starter ?? "none"} · {x.count} of {x.want}
            </span>
          </span>
          <span
            className={`pill ${x.level === "High" ? "bad" : x.level === "Medium" ? "warn" : ""}`}
          >
            {x.level}
          </span>
        </div>
      ))}
      {expiring.length > 0 && (
        <div className="small muted" style={{ marginTop: 6 }}>
          Starters whose contracts end this season:{" "}
          {expiring
            .map(
              (p) =>
                `${p.pos} ${p.first[0]}. ${p.last} (${p.ovr}, age ${p.age})`,
            )
            .join(", ")}
          .
        </div>
      )}
    </Card>
  );
}
