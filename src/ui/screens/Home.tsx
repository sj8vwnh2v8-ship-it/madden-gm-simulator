import { useMemo } from "react";
import { useGame, useLeague } from "../store";
import { Card, Header, TeamChip } from "../components";
import {
  advance,
  advanceLabel,
  attentionItems,
  canAdvance,
  cutToMax,
  preseasonGamesLeft,
  simOptions,
  stageLabel,
  autoFillUser,
  withRng,
} from "../../engine/season";
import { OFFSEASON_STAGES, offseasonStage } from "../../engine/offseason";
import { getUnderCap } from "../../engine/roster";
import type { TrainingFocus } from "../../engine/types";
import { useState } from "react";
import {
  computeRecords,
  divisionStandings,
  fmtRecord,
} from "../../engine/standings";
import { teamCapSpace, teamPlayers } from "../../engine/contracts";
import { money, phaseLabel, teamName } from "../format";
import { CONFIG } from "../../config";

export function HomeScreen() {
  const league = useLeague();
  const version = useGame((s) => s.version);
  const runBusy = useGame((s) => s.runBusy);
  const mutate = useGame((s) => s.mutate);
  const navigate = useGame((s) => s.navigate);
  const watchNextGame = useGame((s) => s.watchNextGame);
  const team = league.teams[league.userTeamId];

  const { recs, items, nextGame, lastGame, divIds } = useMemo(() => {
    const recs = computeRecords(league);
    const pool =
      league.phase === "preseason" ? (league.preGames ?? []) : league.games;
    const mine = pool
      .filter((g) => g.home === team.id || g.away === team.id)
      .sort((a, b) => a.week - b.week);
    const nextGame = mine.find((g) => !g.played);
    const lastGame = [...mine].reverse().find((g) => g.played);
    const divIds = divisionStandings(league, recs)[`${team.conf} ${team.div}`];
    return { recs, items: attentionItems(league), nextGame, lastGame, divIds };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [league, version]);

  const rec = recs.get(team.id)!;
  const stage = offseasonStage(league);
  const rosterSize = teamPlayers(league, team.id).length;
  const blocked = !canAdvance(league);
  const label = advanceLabel(league);
  // Watch Game: offered when this Advance plays the user's game.
  const canWatch =
    !!nextGame &&
    nextGame.week === league.week &&
    (league.phase === "regular" ||
      league.phase === "playoffs" ||
      (league.phase === "preseason" && preseasonGamesLeft(league)));

  const opp = (g: { home: number; away: number }) =>
    league.teams[g.home === team.id ? g.away : g.home];

  return (
    <>
      <Header
        title={teamName(team)}
        subtitle={stage ? stageLabel(league) : `${phaseLabel(league)} · ${fmtRecord(rec)}`}
        back={false}
      />
      <div className="content">
        {items.length > 0 && (
          <Card title="Needs your attention">
            {items.map((i, k) => (
              <div key={k} className={`attn ${i.level}`}>
                {i.text}
              </div>
            ))}
            {league.fantasy && (
              <div className="row wrap" style={{ marginBottom: 8 }}>
                <button className="btn small primary" onClick={() => navigate({ name: "fantasy" })}>
                  Go to the fantasy draft
                </button>
              </div>
            )}
            {(league.fired || league.phase === "seasonEnd") && (
              <div className="row wrap" style={{ marginBottom: 8 }}>
                <button className="btn small primary" onClick={() => navigate({ name: "coaches" })}>
                  {league.fired ? "See job offers" : "Coaches"}
                </button>
              </div>
            )}
            {league.settings.salaryCap && teamCapSpace(league, team) < 0 && (
              <div className="row wrap" style={{ marginBottom: 8 }}>
                <button className="btn small" onClick={() => navigate({ name: "cap" })}>
                  Cap sheet
                </button>
                <button
                  className="btn small"
                  onClick={() => {
                    if (confirm("Get under the cap automatically? Your front office restructures big contracts first, then releases the players whose cuts hurt the team least."))
                      mutate((l) => getUnderCap(l, l.teams[l.userTeamId]));
                  }}
                >
                  Get under the cap for me
                </button>
              </div>
            )}
            {rosterSize < CONFIG.roster.minToPlay && league.phase !== "draft" && (
              <div className="row wrap" style={{ marginBottom: 8 }}>
                <button className="btn small" onClick={() => navigate({ name: "freeAgency" })}>
                  Free agents
                </button>
                <button
                  className="btn small"
                  onClick={() => {
                    if (confirm("Fill your roster from the best affordable free agents at your thinnest positions?"))
                      mutate((l) => withRng(l, (rng) => autoFillUser(l, rng)));
                  }}
                >
                  Auto-fill roster
                </button>
              </div>
            )}
            {league.phase === "preseason" &&
              rosterSize > CONFIG.roster.maxActive && (
                <div className="row wrap">
                  <button
                    className="btn small"
                    onClick={() => navigate({ name: "roster" })}
                  >
                    Choose cuts
                  </button>
                  <button
                    className="btn small"
                    onClick={() => {
                      if (
                        confirm(
                          `Release your ${rosterSize - CONFIG.roster.maxActive} lowest-value players to get to ${CONFIG.roster.maxActive}?`,
                        )
                      )
                        mutate((l) => cutToMax(l, l.teams[l.userTeamId]));
                    }}
                  >
                    Auto-cut to {CONFIG.roster.maxActive}
                  </button>
                </div>
              )}
          </Card>
        )}

        <button
          className="advance"
          disabled={blocked}
          onClick={() => runBusy("Simulating…", (l) => advance(l))}
        >
          {label}
        </button>
        {canWatch && (
          <button
            className="btn block watch-btn"
            disabled={blocked}
            onClick={watchNextGame}
          >
            ▶ Watch{" "}
            {nextGame &&
              `${nextGame.home === team.id ? "vs" : "@"} ${opp(nextGame).abbr}`}{" "}
            play by play
          </button>
        )}
        <SimMenu />
        {stage > 0 && <StageCard />}

        <div style={{ height: 8 }} />
        <div className="home-cards">
          {nextGame && (
            <Card
              title={
                nextGame.round
                  ? nextGame.round
                  : nextGame.preseason
                    ? `Next game · Preseason Week ${nextGame.week}`
                    : `Next game · Week ${nextGame.week}`
              }
            >
              <div className="spread">
                <div className="row">
                  <span className="muted">
                    {nextGame.home === team.id ? "vs" : "@"}
                  </span>
                  <TeamChip team={opp(nextGame)} />
                  <span>{teamName(opp(nextGame))}</span>
                </div>
                <span className="muted">
                  {fmtRecord(recs.get(opp(nextGame).id)!)}
                </span>
              </div>
            </Card>
          )}
          {lastGame && (
            <Card
              title={
                lastGame.round
                  ? `Last game · ${lastGame.round}`
                  : lastGame.preseason
                    ? `Last game · Preseason Week ${lastGame.week}`
                    : `Last game · Week ${lastGame.week}`
              }
            >
              <button
                className="game-row"
                onClick={() => navigate({ name: "box", gameId: lastGame.id })}
              >
                <span className="opp">
                  <span className="muted">
                    {lastGame.home === team.id ? "vs" : "@"}
                  </span>
                  <TeamChip team={opp(lastGame)} small />
                </span>
                <ResultText g={lastGame} teamId={team.id} />
                <span className="muted">Box score ›</span>
              </button>
            </Card>
          )}

          <Card
            title={`${team.conf} ${team.div}`}
            right={
              <button
                className="link"
                onClick={() => navigate({ name: "league", tab: "standings" })}
              >
                Standings ›
              </button>
            }
          >
            {divIds.map((id) => {
              const r = recs.get(id)!;
              return (
                <div
                  key={id}
                  className="spread"
                  style={{
                    minHeight: 34,
                    fontWeight: id === team.id ? 700 : 400,
                  }}
                >
                  <span className="row">
                    <TeamChip team={league.teams[id]} small />{" "}
                    {league.teams[id].name}
                  </span>
                  <span className="num">{fmtRecord(r)}</span>
                </div>
              );
            })}
          </Card>

          {(league.phase === "regular" || league.phase === "preseason") && (
            <Card title="Weekly training focus">
              <select
                aria-label="Training focus"
                value={league.training ?? "Balanced"}
                onChange={(e) => mutate((l) => (l.training = e.target.value as TrainingFocus))}
              >
                {TRAINING.map((t) => (
                  <option key={t.v} value={t.v}>
                    {t.v} · {t.d}
                  </option>
                ))}
              </select>
              <div className="small muted" style={{ marginTop: 6 }}>
                Players earn XP from games and practice. Progression happens in the offseason.
              </div>
            </Card>
          )}

          <Card title="Team">
            <div className="grid2">
              <div>
                <div className="small muted">Roster</div>
                <b>{rosterSize}</b> / {CONFIG.roster.maxActive}
              </div>
              <div>
                <div className="small muted">Cap space</div>
                <b className={teamCapSpace(league, team) < 0 ? "bad" : ""}>
                  {money(teamCapSpace(league, team))}
                </b>
              </div>
              <button className="list-btn" style={{ gridColumn: "1 / -1" }} onClick={() => navigate({ name: "coaches" })}>
                <span className="small muted">Owner approval</span>{" "}
                <b className={league.approval < CONFIG.coaches.approval.fireBelow + 10 ? "bad" : league.approval >= 60 ? "good" : ""}>{league.approval}</b>
                <span className="small muted"> · Coaches ›</span>
              </button>
            </div>
          </Card>

          <Card
            title="News"
            right={
              <button
                className="link"
                onClick={() => navigate({ name: "news" })}
              >
                All ›
              </button>
            }
          >
            {league.news.slice(0, 5).map((n, i) => (
              <div
                key={i}
                className="small"
                style={{
                  padding: "6px 0",
                  borderBottom: "1px solid var(--line)",
                }}
              >
                {n.text}
              </div>
            ))}
          </Card>
        </div>
      </div>
    </>
  );
}

export function ResultText({
  g,
  teamId,
}: {
  g: { home: number; hs?: number; as?: number; ot?: boolean };
  teamId: number;
}) {
  const mine = g.home === teamId ? g.hs! : g.as!;
  const theirs = g.home === teamId ? g.as! : g.hs!;
  const r = mine > theirs ? "W" : mine < theirs ? "L" : "T";
  return (
    <span className={`res ${r === "W" ? "good" : r === "L" ? "bad" : ""}`}>
      {r} {mine}-{theirs}
      {g.ot ? " OT" : ""}
    </span>
  );
}

const TRAINING: { v: TrainingFocus; d: string }[] = [
  { v: "Balanced", d: "everyone gets some XP" },
  { v: "Offense", d: "extra XP for the offense" },
  { v: "Defense", d: "extra XP for the defense" },
  { v: "Young Players", d: "extra XP for players 25 and under" },
  { v: "Rest", d: "no practice XP, injuries heal faster" },
];

/** "Sim ▾" menu: Week 6, Week 12, Playoffs, Offseason, or offseason stage jumps. */
function SimMenu() {
  const league = useLeague();
  const runBusy = useGame((s) => s.runBusy);
  const [open, setOpen] = useState(false);
  // Offseason sims make the user's decisions automatically (including cap moves), so they run even when Advance is blocked.
  const blocked = !canAdvance(league) && offseasonStage(league) === 0;
  const opts = simOptions(league);
  if (!opts.length) return null;
  return (
    <div className="sim-row">
      <button className="btn" aria-expanded={open} disabled={blocked} onClick={() => setOpen(!open)}>
        Sim ahead ▾
      </button>
      {open && (
        <div className="menu" role="menu">
          {opts.map((o) => (
            <button
              key={o.key}
              role="menuitem"
              onClick={() => {
                setOpen(false);
                runBusy(`${o.label}…`, o.run);
              }}
            >
              {o.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

const STAGE_ROUTES: Record<string, { label: string; name: "resign" | "freeAgency" | "scouting" | "draftRoom" }[]> = {
  resign: [{ label: "Re-Sign Players", name: "resign" }],
  freeAgency: [{ label: "Free Agents", name: "freeAgency" }],
  draftPrep: [
    { label: "Scouting and Combine", name: "scouting" },
    { label: "Draft Room", name: "draftRoom" },
  ],
  draft: [{ label: "Draft Room", name: "draftRoom" }],
  udfa: [{ label: "Undrafted Rookies", name: "freeAgency" }],
};

function StageCard() {
  const league = useLeague();
  const navigate = useGame((s) => s.navigate);
  const n = offseasonStage(league);
  const links = STAGE_ROUTES[league.phase] ?? [];
  return (
    <Card title={`Offseason · Stage ${n} of ${OFFSEASON_STAGES.length}`}>
      <div className="stages">
        {OFFSEASON_STAGES.map((s, i) => (
          <div key={s.name} className={i + 1 < n ? "done" : i + 1 === n ? "now" : ""} />
        ))}
      </div>
      <div className="stage-list">
        {OFFSEASON_STAGES.map((s, i) => (
          <div key={s.name} className={i + 1 < n ? "done" : i + 1 === n ? "now" : ""}>
            {i + 1}. {s.name}
          </div>
        ))}
        <div className="muted">Then: Training Camp and Preseason</div>
      </div>
      <div className="row wrap" style={{ marginTop: 8 }}>
        {links.map((l) => (
          <button key={l.label} className="btn small primary" onClick={() => navigate({ name: l.name })}>
            {l.label} ›
          </button>
        ))}
        <button className="btn small" onClick={() => navigate({ name: "trades" })}>
          Trade Center ›
        </button>
      </div>
    </Card>
  );
}
