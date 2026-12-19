import { useMemo } from "react";
import { unreadCount } from "./Inbox";
import { seriesText } from "../../engine/teamStats";
import { OwnerGoalsCard } from "../OwnerGoals";
import { GameDayPanel } from "../GameDay";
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
  superBowlNumeral,
  userSeasonResult,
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
        <SeasonResultBanner />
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
          onClick={() => runBusy("Simulating…", (l) => advance(l), { backup: true })}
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
          {league.playoffSeeds && (league.phase === "playoffs" || league.phase === "seasonEnd") && <PlayoffCard />}
          {["regular", "playoffs", "seasonEnd"].includes(league.phase) && <OwnerGoalsCard compact />}
          {league.history.length > 0 && !["preseason", "regular", "playoffs"].includes(league.phase) && (
            <Card title={`${league.history.at(-1)!.season} season recap`}>
              <div className="small muted" style={{ marginBottom: 8 }}>The champion, your season, awards, league leaders and Players of the Week.</div>
              <button className="btn" onClick={() => navigate({ name: "recap" })}>
                View recap
              </button>
            </Card>
          )}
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
              {seriesText(league, team.id, opp(nextGame).id) && (
                <div className="small muted" style={{ marginTop: 6 }}>
                  {seriesText(league, team.id, opp(nextGame).id)} (since 2026)
                </div>
              )}
              <GameDayPanel game={nextGame} />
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

          {unreadCount(league) > 0 && (
            <button className="list-btn card" onClick={() => navigate({ name: "inbox" })}>
              <span>
                <b>Inbox</b> <span className="tag">{unreadCount(league)} new</span>
                <div className="small muted">Messages about your team and your to-do list</div>
              </span>
              <span className="chev">›</span>
            </button>
          )}
          {(() => {
            const latest = league.news.find((n) => n.kind === "story" && n.season === league.season);
            const heads = latest ? league.news.filter((n) => n.kind === "story" && n.season === latest.season && n.week === latest.week).slice(0, 4) : [];
            if (!heads.length) return null;
            return (
              <Card title={`Headlines · Week ${latest!.week}`} right={<button className="link" onClick={() => navigate({ name: "news" })}>Stories ›</button>}>
                {heads.map((n, i) => (
                  <div key={i} className="small" style={{ padding: "6px 0", borderBottom: "1px solid var(--line)", fontWeight: n.team === league.userTeamId ? 600 : undefined }}>
                    {n.text}
                  </div>
                ))}
              </Card>
            );
          })()}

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

const PLAYOFF_ROUNDS = ["Wild Card", "Divisional", "Conference", "Super Bowl"] as const;

/** This round's matchups (before you advance) and every finished playoff game, for all 32 teams. */
function PlayoffCard() {
  const league = useLeague();
  const navigate = useGame((s) => s.navigate);
  const seeds = league.playoffSeeds!;
  const seedOf = (id: number) => seeds[league.teams[id].conf].indexOf(id) + 1;
  const games = league.games.filter((g) => g.round && g.season === league.season);
  const upcoming = games.filter((g) => !g.played);
  const user = league.userTeamId;
  const alive = upcoming.some((g) => g.home === user || g.away === user);
  const byes = league.week === 19 ? (["AFC", "NFC"] as const).map((c) => seeds[c][0]) : [];
  const side = (id: number, score?: number, won?: boolean) => (
    <span className="row" style={{ gap: 6, flex: 1, fontWeight: won ? 700 : 400, opacity: won === false ? 0.6 : 1 }}>
      <span className="small muted" style={{ width: 16, textAlign: "right" }}>{seedOf(id)}</span>
      <TeamChip team={league.teams[id]} small />
      <span style={{ textDecoration: id === user ? "underline" : undefined }}>{league.teams[id].name}</span>
      {score !== undefined && <span style={{ marginLeft: "auto", fontVariantNumeric: "tabular-nums" }}>{score}</span>}
    </span>
  );
  const row = (g: (typeof games)[number]) => {
    const homeWon = g.played ? g.hs! > g.as! : undefined;
    return (
      <button key={g.id} className="game-row" style={{ flexDirection: "column", alignItems: "stretch", gap: 2 }} onClick={() => g.played && navigate({ name: "box", gameId: g.id })} disabled={!g.played}>
        <span className="row" style={{ width: "100%" }}>
          {side(g.away, g.played ? g.as : undefined, homeWon === undefined ? undefined : !homeWon)}
          {g.played && <span className="small muted">{g.ot ? "OT · " : ""}Box ›</span>}
        </span>
        <span className="row" style={{ width: "100%" }}>{side(g.home, g.played ? g.hs : undefined, homeWon)}</span>
      </button>
    );
  };
  const current = upcoming[0]?.round;
  return (
    <Card title={league.phase === "seasonEnd" ? `${league.season} Playoffs` : `Playoffs · ${current ?? ""}`}>
      {upcoming.length > 0 && (
        <>
          <div className="small muted" style={{ marginBottom: 4 }}>
            {alive ? "This round (your game included):" : "This round, played when you advance:"}
          </div>
          {upcoming.map(row)}
          {byes.length > 0 && <div className="small muted" style={{ marginTop: 6 }}>Byes: {byes.map((id) => `${league.teams[id].abbr} (1)`).join(", ")}</div>}
        </>
      )}
      {[...PLAYOFF_ROUNDS].reverse().map((r) => {
        const done = games.filter((g) => g.round === r && g.played);
        if (!done.length) return null;
        return (
          <div key={r} style={{ marginTop: 10 }}>
            <div className="small muted" style={{ marginBottom: 2 }}>{r} results</div>
            {done.map(row)}
          </div>
        );
      })}
    </Card>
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
                runBusy(`${o.label}…`, o.run, { backup: true });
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

const ROUND_TEXT: Record<string, string> = {
  "Wild Card": "the Wild Card round",
  Divisional: "the Divisional round",
  Conference: "the Conference Championship",
  "Super Bowl": "the Super Bowl",
};

/** Shown once the user's season is over: missed the playoffs, knocked out, or champions. */
function SeasonResultBanner() {
  const league = useLeague();
  const r = userSeasonResult(league);
  if (!r) return null;
  const team = league.teams[league.userTeamId];
  if (r.kind === "champ")
    return (
      <div className="season-result champ">
        <div className="big">🏆 Congratulations, you won the Super Bowl!</div>
        <div className="small">
          The {team.city} {team.name} are champions of Super Bowl {superBowlNumeral(league.history.at(-1)?.season ?? league.season)}
          {r.score ? `, ${r.score}` : ""}.
        </div>
      </div>
    );
  if (r.kind === "out")
    return (
      <div className="season-result out">
        <div className="big">{r.round === "Super Bowl" ? "You lost the Super Bowl." : `You got knocked out in ${ROUND_TEXT[r.round] ?? r.round}.`}</div>
        {r.score && <div className="small">Lost {r.score}.{league.phase === "playoffs" ? " The rest of the playoffs are below." : ""}</div>}
      </div>
    );
  return (
    <div className="season-result missed">
      <div className="big">You didn't make the playoffs.</div>
      <div className="small">
        {league.phase === "playoffs" ? "Follow the playoff games below, then the offseason starts." : league.phase === "seasonEnd" ? "The offseason starts when you advance." : "Time to rebuild: re-sign your core, then hit free agency."}
      </div>
    </div>
  );
}
