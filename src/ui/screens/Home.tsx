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
  simPreseason,
  simToEndOfRegularSeason,
} from "../../engine/season";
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
        subtitle={`${phaseLabel(league)} · ${fmtRecord(rec)}`}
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
        {preseasonGamesLeft(league) && (
          <button
            className="link"
            onClick={() =>
              runBusy("Simulating the preseason…", (l) => simPreseason(l))
            }
          >
            Sim whole preseason ›
          </button>
        )}
        {(league.phase === "regular" ||
          (league.phase === "preseason" && !preseasonGamesLeft(league))) && (
          <button
            className="link"
            disabled={blocked}
            onClick={() =>
              runBusy("Simulating the season…", (l) =>
                simToEndOfRegularSeason(l),
              )
            }
          >
            Sim to end of regular season ›
          </button>
        )}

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
