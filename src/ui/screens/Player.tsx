import { useState } from "react";
import { personalityKnown } from "../../engine/draftDepth";
import { ProspectIntel } from "../DraftTools";
import { moraleLabel } from '../../engine/morale';
import { injuryText, wearLabel } from '../../engine/injury';
import { useGame, useLeague } from "../store";
import { Card, Header, TeamChip } from "../components";
import {
  capHit,
  capSavingsIfCut,
  deadMoneyIfCut,
  releasePlayer,
  marketApy,
  teamPlayers,
} from "../../engine/contracts";
import {
  canMoveToPracticeSquad,
  promoteFromPracticeSquad,
  moveToPracticeSquad,
} from "../../engine/season";
import { syncDepth } from "../../engine/depth";
import { ATTR_INDEX, type StatLine } from "../../engine/types";
import { OVR_WEIGHTS } from "../../engine/ratings";
import { ATTR_GROUPS, DEV_SHORT, gradeClass, money, ovrClass } from "../format";
import {
  estimatedPotential,
  potentialConfidence,
  potentialGrade,
  potentialRange,
  projectedOvr,
} from "../../engine/progression";
import { CONFIG } from "../../config";
import { PlayerActions, ScoutingReport } from "./PlayerActions";

const STAT_COLS: {
  label: string;
  keys: (keyof StatLine)[];
  show: (s: StatLine) => boolean;
}[] = [
  {
    label: "Passing",
    keys: ["pc", "pa", "py", "ptd", "pint", "sk"],
    show: (s) => !!s.pa,
  },
  {
    label: "Rushing",
    keys: ["ra", "ry", "rtd", "rlng", "fum"],
    show: (s) => !!s.ra,
  },
  {
    label: "Receiving",
    keys: ["tg", "rec", "recy", "rectd", "reclng"],
    show: (s) => !!s.tg,
  },
  {
    label: "Defense",
    keys: ["tk", "sacks", "dint", "pd", "ff", "dtd"],
    show: (s) => !!(s.tk || s.sacks || s.dint || s.pd),
  },
  {
    label: "Kicking",
    keys: ["fgm", "fga", "fglng", "xpm", "xpa"],
    show: (s) => !!(s.fga || s.xpa),
  },
  { label: "Punting", keys: ["pun", "puny"], show: (s) => !!s.pun },
];
const STAT_LABEL: Record<string, string> = {
  pc: "CMP",
  pa: "ATT",
  py: "YDS",
  ptd: "TD",
  pint: "INT",
  sk: "SCK",
  ra: "CAR",
  ry: "YDS",
  rtd: "TD",
  rlng: "LNG",
  fum: "FUM",
  tg: "TGT",
  rec: "REC",
  recy: "YDS",
  rectd: "TD",
  reclng: "LNG",
  tk: "TKL",
  sacks: "SCK",
  dint: "INT",
  pd: "PD",
  ff: "FF",
  dtd: "TD",
  fgm: "FGM",
  fga: "FGA",
  fglng: "LNG",
  xpm: "XPM",
  xpa: "XPA",
  pun: "PUNTS",
  puny: "YDS",
};

export function PlayerScreen({ id }: { id: number }) {
  const league = useLeague();
  const mutate = useGame((s) => s.mutate);
  const back = useGame((s) => s.back);
  const navigate = useGame((s) => s.navigate);
  const [statKind, setStatKind] = useState<"regular" | "preseason">("regular");
  const prospect = !league.players[id];
  const p = league.players[id] ?? league.draftClass.find((x) => x.id === id);
  if (!p) {
    return (
      <>
        <Header title="Player" />
        <div className="content muted">
          This player is no longer in the league.
        </div>
      </>
    );
  }
  const team = p.teamId !== null ? league.teams[p.teamId] : null;
  const mine = p.teamId === league.userTeamId;
  const weighted = new Set(Object.keys(OVR_WEIGHTS[p.pos]));
  const statBook = statKind === "preseason" ? (p.preStats ?? {}) : p.stats;
  const seasons = Object.keys(statBook)
    .map(Number)
    .sort((a, b) => b - a);
  // Teams by season: recorded from box scores; older saves fall back to the current team for this season.
  const seasonTeams = (s: number): number[] =>
    p.statTeams?.[s] ?? (s === league.season && p.teamId !== null ? [p.teamId] : []);
  const careerTotal = (rows: number[], k: string) => {
    if (/lng$/.test(k)) return Math.max(0, ...rows.map((s) => (statBook[s] as Record<string, number>)[k] ?? 0));
    return rows.reduce((t, s) => t + ((statBook[s] as Record<string, number>)[k] ?? 0), 0);
  };
  // Compare: against my best player at the position, or (for my own players) the league's best other one.
  const compareWith =
    Object.values(league.players)
      .filter((x) => x.pos === p.pos && x.id !== p.id && x.teamId !== null && !x.retired && (p.teamId === league.userTeamId ? true : x.teamId === league.userTeamId))
      .sort((x, y) => y.ovr - x.ovr)[0] ?? null;
  const estPot = estimatedPotential(p);
  const grade = potentialGrade(estPot);
  const conf = potentialConfidence(p);
  const [potLo, potHi] = potentialRange(p);
  const proj = projectedOvr(p, league.season, league.settings.progressionSpeed);
  const peak = CONFIG.progression.peakAge[p.pos];
  const dead = deadMoneyIfCut(p, league.season);
  const savings = capSavingsIfCut(p, league.season);

  const release = () => {
    const msg = `Release ${p.first} ${p.last}?\n\nDead money this season: ${money(dead)}\nCap savings this season: ${money(savings)}`;
    if (!confirm(msg)) return;
    mutate((l) => {
      releasePlayer(l, l.players[id]);
      syncDepth(l, l.teams[l.userTeamId]);
    });
    back();
  };

  return (
    <>
      <Header
        title={`${p.first} ${p.last}`}
        subtitle={`${p.pos} · ${prospect ? `${league.draftYear} prospect` : `#${p.jersey} · ${team ? team.abbr : "Free Agent"}${p.ps ? " practice squad" : ""}`}`}
        right={
          prospect ? undefined : (
            <button
              className="btn small"
              onClick={() => navigate({ name: "editPlayer", id: p.id })}
            >
              Edit
            </button>
          )
        }
      />
      <div className="content">
        <Card>
          <div className="spread">
            <div>
              <div className="row">
                {team && <TeamChip team={team} />}
                {prospect ? (
                  <span className="muted small">OVR hidden until drafted</span>
                ) : (
                  <span
                    className={ovrClass(p.ovr)}
                    style={{ fontSize: 22, padding: "4px 10px" }}
                  >
                    {p.ovr}
                  </span>
                )}
              </div>
              <div className="small muted" style={{ marginTop: 6 }}>
                {p.archetype} {p.pos}
              </div>
            </div>
            <div className="right small">
              <div>
                Age {p.age} ·{" "}
                {p.yearsPro === 0 ? "Rookie" : `${p.yearsPro} yrs pro`}
              </div>
              <div>
                Dev:{" "}
                <span className={`tag dev-${DEV_SHORT[p.dev]}`}>{p.dev}</span>
              </div>
              <div className="muted">
                {personalityKnown(league, p) ? p.personality : "Personality: interview to learn"}
                {!prospect && ` · ${moraleLabel(p.morale)} (${p.morale})`}
              </div>
              {!prospect && p.medical && <div className="small muted">Medical history: {p.medical.desc}</div>}
              {(p.holdout || p.demand) && (
                <div>
                  {p.holdout && <span className="tag inj">Holding out</span>} {p.demand && <span className="tag inj">Wants a trade</span>}
                </div>
              )}
              {(() => {
                const hof = league.hallOfFame?.find((h) => h.id === p.id);
                if (hof) return <div><span className="pill good">Hall of Fame · Class of {hof.inducted}</span></div>;
                if (p.retired) return <div className="muted">Retired{p.retiredSeason ? ` after the ${p.retiredSeason} season` : ""}</div>;
                return null;
              })()}
              {(p.generational || p.breakout !== undefined) && (
                <div>
                  {p.generational && <span className="pill good">Generational talent</span>}{" "}
                  {p.breakout !== undefined && <span className="pill good">Breakout {p.breakout}</span>}
                </div>
              )}
              {p.awards && p.awards.length > 0 && <div className="small">{p.awards.slice(-4).join(" · ")}</div>}
              {p.potw && Object.keys(p.potw).length > 0 && (
                <div className="small muted">
                  Player of the Week: {Object.entries(p.potw).map(([s, n]) => `${s} ×${n}`).join(" · ")}
                </div>
              )}
              {p.college && <div className="muted">{p.college}</div>}
              {!prospect && p.draft !== undefined && (
                <div className="muted">
                  {p.draft
                    ? `Drafted ${p.draft.year} R${p.draft.round} #${p.draft.pick}`
                    : "Undrafted"}
                </div>
              )}
              {p.real && (
                <div className="muted">
                  Real {prospect ? "prospect" : "player"} · approx. ratings
                </div>
              )}
            </div>
          </div>
          {p.injury && (
            <div
              className="attn block"
              style={{ marginTop: 10, marginBottom: 0 }}
            >
              {p.ir ? "On IR · " : ""}
              {p.injury.desc}: {injuryText(p.injury)}
            </div>
          )}
          {!p.injury && (p.wear ?? 0) >= 15 && (
            <div className="small muted" style={{ marginTop: 8 }}>
              Wear and tear: {wearLabel(p.wear)} (slower and more injury-prone until he rests)
            </div>
          )}
        </Card>

        {prospect ? (
          <>
            <ScoutingReport id={p.id} />
            <ProspectIntel p={p} />
          </>
        ) : (
          <PlayerActions id={p.id} />
        )}
        {!prospect && compareWith && (
          <button className="btn small" style={{ marginBottom: 10 }} onClick={() => navigate({ name: "compare", a: p.id, b: compareWith.id })}>
            Compare with {compareWith.teamId === league.userTeamId ? "your" : "a"} {p.pos}: {compareWith.first[0]}. {compareWith.last} ›
          </button>
        )}

        {!prospect && (
        <Card title="Potential">
          <div className="spread">
            <div className="row">
              <span
                className={gradeClass(grade)}
                style={{ fontSize: 20, padding: "4px 10px" }}
              >
                {grade}
              </span>
              <div className="small">
                <div>
                  Ceiling{" "}
                  {conf.level === "Exact" ? (
                    <b>{estPot}</b>
                  ) : (
                    <b>
                      {potLo}-{potHi}
                    </b>
                  )}{" "}
                  OVR
                </div>
                <div className="muted">
                  {conf.level === "Exact"
                    ? "Known exactly"
                    : `${conf.level} confidence`}
                </div>
              </div>
            </div>
            <div className="right small">
              <div>
                Next season: <b>{proj}</b>{" "}
                <span
                  className={
                    proj > p.ovr ? "good" : proj < p.ovr ? "bad" : "muted"
                  }
                >
                  ({proj - p.ovr > 0 ? "+" : ""}
                  {proj - p.ovr})
                </span>
              </div>
              <div className="muted">
                {p.age < peak
                  ? `Growing until about ${peak}`
                  : p.age <= peak + 1
                    ? "Prime years"
                    : "Declining with age"}
              </div>
            </div>
          </div>
          <div className="small muted" style={{ marginTop: 8 }}>
            Young players grow toward their ceiling. Growth is faster with a
            better dev trait and more starts. Scouting confidence rises each
            season and is exact by year {CONFIG.progression.potExactAfterYears}.
          </div>
        </Card>
        )}

        {!prospect && (
          <Card title="Contract">
            {p.contract ? (
              <>
                <div className="table-wrap" style={{ maxHeight: "none" }}>
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Season</th>
                        <th className="align-right">Base</th>
                        <th className="align-right">Bonus</th>
                        <th className="align-right">Cap Hit</th>
                        <th className="align-right">Gtd</th>
                      </tr>
                    </thead>
                    <tbody>
                      {p.contract.years
                        .filter((y) => y.season >= league.season)
                        .map((y) => (
                          <tr key={y.season}>
                            <td>{y.season}</td>
                            <td className="align-right">{money(y.base)}</td>
                            <td className="align-right">
                              {money(y.proration)}
                            </td>
                            <td className="align-right">
                              <b>{money(y.base + y.proration)}</b>
                            </td>
                            <td className="align-right">
                              {y.gtd ? money(y.gtd) : "-"}
                            </td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
                <div className="small muted" style={{ marginTop: 8 }}>
                  Signing bonus {money(p.contract.signingBonus)} (signed{" "}
                  {p.contract.signedSeason}). Market value ≈{" "}
                  {money(marketApy(p.pos, p.ovr, p.age, p.yearsPro))}/yr.
                </div>
                {mine && (
                  <div style={{ marginTop: 10 }}>
                    <div className="small">
                      Release now: dead money <b>{money(dead)}</b>, cap savings{" "}
                      <b className={savings >= 0 ? "good" : "bad"}>
                        {money(savings)}
                      </b>{" "}
                      (cap hit {money(capHit(p, league.season))}).
                    </div>
                    {p.ps ? (
                      <button
                        className="btn block"
                        style={{ marginTop: 8 }}
                        disabled={
                          teamPlayers(league, league.userTeamId).length >=
                          CONFIG.roster.maxActive
                        }
                        onClick={() =>
                          mutate((l) =>
                            promoteFromPracticeSquad(l, l.players[id]),
                          )
                        }
                      >
                        Promote to 53-man roster (1-year minimum deal)
                      </button>
                    ) : (
                      canMoveToPracticeSquad(league, p) && (
                        <button
                          className="btn block"
                          style={{ marginTop: 8 }}
                          onClick={() => {
                            if (
                              dead > 0 &&
                              !confirm(
                                `Moving him to the practice squad replaces his contract. Dead money: ${money(dead)}. Continue?`,
                              )
                            )
                              return;
                            mutate((l) => {
                              moveToPracticeSquad(l, l.players[id]);
                              syncDepth(l, l.teams[l.userTeamId]);
                            });
                          }}
                        >
                          Move to practice squad
                        </button>
                      )
                    )}
                    <button
                      className="btn danger block"
                      style={{ marginTop: 8 }}
                      onClick={release}
                    >
                      Release Player
                    </button>
                  </div>
                )}
              </>
            ) : (
              <div className="muted">No contract.</div>
            )}
          </Card>
        )}

        {!prospect && (
          <Card
            title="Stats"
            right={
              <select
                value={statKind}
                onChange={(e) =>
                  setStatKind(e.target.value as "regular" | "preseason")
                }
                aria-label="Stat type"
              >
                <option value="regular">Regular season</option>
                <option value="preseason">Preseason</option>
              </select>
            }
          >
            {seasons.length === 0 && (
              <div className="muted small">
                No {statKind === "preseason" ? "preseason" : "regular-season"}{" "}
                stats yet.
              </div>
            )}
            {STAT_COLS.map((grp) => {
              const rows = seasons.filter((s) => grp.show(statBook[s]));
              if (!rows.length) return null;
              return (
                <div key={grp.label} style={{ marginBottom: 10 }}>
                  <div
                    className="small muted"
                    style={{ fontWeight: 700, marginBottom: 4 }}
                  >
                    {grp.label}
                  </div>
                  <div className="table-wrap" style={{ maxHeight: "none" }}>
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th className="sticky-col">Year</th>
                          <th>Team</th>
                          <th className="align-right">GP</th>
                          {grp.keys.map((k) => (
                            <th key={k} className="align-right">
                              {STAT_LABEL[k]}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {rows.map((s) => (
                          <tr key={s}>
                            <td className="sticky-col">{s}</td>
                            <td>
                              <SeasonTeams ids={seasonTeams(s)} />
                            </td>
                            <td className="align-right">
                              {statBook[s].gp ?? 0}
                            </td>
                            {grp.keys.map((k) => (
                              <td key={k} className="align-right">
                                {statBook[s][k] ?? 0}
                              </td>
                            ))}
                          </tr>
                        ))}
                        {rows.length > 1 && (
                          <tr>
                            <td className="sticky-col">
                              <b>Total</b>
                            </td>
                            <td />
                            <td className="align-right">
                              <b>{rows.reduce((t, s) => t + (statBook[s].gp ?? 0), 0)}</b>
                            </td>
                            {grp.keys.map((k) => (
                              <td key={k} className="align-right">
                                <b>{careerTotal(rows, k)}</b>
                              </td>
                            ))}
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              );
            })}
          </Card>
        )}

        {!prospect && (
          <Card title="Ratings">
            {ATTR_GROUPS.map((g) => (
              <div key={g.label} style={{ marginBottom: 10 }}>
                <div
                  className="small muted"
                  style={{ fontWeight: 700, marginBottom: 4 }}
                >
                  {g.label}
                </div>
                <div className="ratings">
                  {g.attrs.map((a) => {
                    const v = p.attrs[ATTR_INDEX[a]];
                    return (
                      <div
                        key={a}
                        className="rating"
                        style={
                          weighted.has(a)
                            ? { outline: "1px solid var(--accent)" }
                            : undefined
                        }
                      >
                        <span className="muted">{a}</span>
                        <b className={v >= 90 ? "good" : v < 50 ? "muted" : ""}>
                          {v}
                        </b>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
            <div className="small muted">
              Outlined ratings feed this position's overall.
            </div>
          </Card>
        )}
      </div>
    </>
  );
}

function SeasonTeams({ ids }: { ids: number[] }) {
  const league = useLeague();
  if (!ids.length) return <span className="muted">—</span>;
  return (
    <span className="row" style={{ gap: 4, flexWrap: "nowrap" }}>
      {ids.map((id) => (
        <TeamChip key={id} team={league.teams[id]} small />
      ))}
    </span>
  );
}
