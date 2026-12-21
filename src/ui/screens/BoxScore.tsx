import { useState } from "react";
import { useGame, useLeague } from "../store";
import { Card, DataTable, Header, TeamChip, type Column } from "../components";
import type { Player, StatLine, TeamGameStats } from "../../engine/types";

type Row = { p: Player; s: StatLine };

export function BoxScoreScreen({ gameId }: { gameId: number }) {
  const league = useLeague();
  const navigate = useGame((s) => s.navigate);
  const [showPbp, setShowPbp] = useState(false);
  const canReplay = useGame((s) => s.watch?.gameId === gameId);
  const g =
    league.games.find((x) => x.id === gameId) ??
    (league.preGames ?? []).find((x) => x.id === gameId);
  const box = league.boxScores[gameId];
  if (!g || !box) {
    return (
      <>
        <Header title="Box Score" />
        <div className="content muted">Box score not available.</div>
      </>
    );
  }
  const home = league.teams[g.home];
  const away = league.teams[g.away];
  const qCount = Math.max(box.quarters.home.length, box.quarters.away.length);

  const away_ = new Set(box.awayIds);
  const rowsFor = (
    teamId: number,
    show: (s: StatLine) => boolean,
    sort: (s: StatLine) => number,
  ): Row[] =>
    Object.entries(box.players)
      .map(([id, s]) => ({
        p: league.players[Number(id)],
        s,
        isAway: away_.has(Number(id)),
      }))
      .filter((r) => r.p && r.isAway === (teamId === g.away) && show(r.s))
      .sort((a, b) => sort(b.s) - sort(a.s));

  const nameCol: Column<Row> = {
    key: "n",
    label: "Player",
    sticky: true,
    render: (r) => `${r.p.first[0]}. ${r.p.last}`,
  };
  const c = (key: keyof StatLine, label: string): Column<Row> => ({
    key,
    label,
    align: "right",
    render: (r) => r.s[key] ?? 0,
  });
  const sections: {
    title: string;
    show: (s: StatLine) => boolean;
    sort: (s: StatLine) => number;
    cols: Column<Row>[];
  }[] = [
    {
      title: "Passing",
      show: (s) => !!s.pa,
      sort: (s) => s.pa ?? 0,
      cols: [
        nameCol,
        {
          key: "ca",
          label: "C/ATT",
          align: "right",
          render: (r) => `${r.s.pc ?? 0}/${r.s.pa ?? 0}`,
        },
        c("py", "YDS"),
        c("ptd", "TD"),
        c("pint", "INT"),
        c("sk", "SCK"),
      ],
    },
    {
      title: "Rushing",
      show: (s) => !!s.ra,
      sort: (s) => s.ry ?? 0,
      cols: [
        nameCol,
        c("ra", "CAR"),
        c("ry", "YDS"),
        {
          key: "avg",
          label: "AVG",
          align: "right",
          render: (r) => ((r.s.ry ?? 0) / (r.s.ra || 1)).toFixed(1),
        },
        c("rtd", "TD"),
        c("rlng", "LNG"),
      ],
    },
    {
      title: "Receiving",
      show: (s) => !!s.tg,
      sort: (s) => s.recy ?? 0,
      cols: [
        nameCol,
        c("rec", "REC"),
        c("tg", "TGT"),
        c("recy", "YDS"),
        c("rectd", "TD"),
        c("reclng", "LNG"),
      ],
    },
    {
      title: "Defense",
      show: (s) => !!(s.tk || s.sacks || s.dint || s.pd),
      sort: (s) => (s.tk ?? 0) + 3 * (s.sacks ?? 0) + 5 * (s.dint ?? 0),
      cols: [
        nameCol,
        c("tk", "TKL"),
        c("sacks", "SCK"),
        c("dint", "INT"),
        c("pd", "PD"),
        c("ff", "FF"),
      ],
    },
    {
      title: "Kicking",
      show: (s) => !!(s.fga || s.xpa || s.pun),
      sort: (s) => s.fga ?? 0,
      cols: [
        nameCol,
        {
          key: "fg",
          label: "FG",
          align: "right",
          render: (r) => `${r.s.fgm ?? 0}/${r.s.fga ?? 0}`,
        },
        {
          key: "xp",
          label: "XP",
          align: "right",
          render: (r) => `${r.s.xpm ?? 0}/${r.s.xpa ?? 0}`,
        },
        c("pun", "PUNTS"),
        {
          key: "pavg",
          label: "P AVG",
          align: "right",
          render: (r) =>
            r.s.pun ? ((r.s.puny ?? 0) / r.s.pun).toFixed(1) : "-",
        },
      ],
    },
  ];

  const teamRows: [string, (t: TeamGameStats) => string | number][] = [
    ["Total yards", (t) => t.yards],
    ["Passing", (t) => t.passYds],
    ["Rushing", (t) => `${t.rushYds} (${t.rushAtt} att)`],
    ["Comp/Att", (t) => `${t.passCmp}/${t.passAtt}`],
    ["First downs", (t) => t.firstDowns],
    ["3rd down", (t) => `${t.thirdConv}/${t.thirdAtt}`],
    ["4th down", (t) => `${t.fourthConv ?? 0}/${t.fourthAtt ?? 0}`],
    ["Sacked", (t) => t.sacked],
    ["Turnovers", (t) => t.turnovers],
    ["Plays", (t) => t.plays],
    [
      "Possession",
      (t) => `${Math.floor(t.top / 60)}:${String(t.top % 60).padStart(2, "0")}`,
    ],
  ];

  return (
    <>
      <Header
        right={
          canReplay ? (
            <button
              className="btn small"
              onClick={() => navigate({ name: "watch" })}
            >
              Replay
            </button>
          ) : undefined
        }
        title={`${away.abbr} @ ${home.abbr}`}
        subtitle={
          g.round ??
          (g.preseason
            ? `${g.season} Preseason Week ${g.week} · doesn't count`
            : `${g.season} Week ${g.week}`)
        }
      />
      <div className="content">
        <Card>
          {[
            { t: away, s: g.as!, q: box.quarters.away },
            { t: home, s: g.hs!, q: box.quarters.home },
          ].map(({ t, s, q }) => (
            <div
              key={t.id}
              className={`score-row ${s > (t.id === home.id ? g.as! : g.hs!) ? "winner" : ""}`}
            >
              <button
                className="row link"
                style={{ color: "var(--text)" }}
                onClick={() => navigate({ name: "roster", teamId: t.id })}
              >
                <TeamChip team={t} /> {t.name}
              </button>
              <span className="row">
                <span className="small muted num">
                  {Array.from({ length: qCount }, (_, i) => q[i] ?? 0).join(
                    "  ",
                  )}
                </span>
                <span className="score">{s}</span>
              </span>
            </div>
          ))}
          {g.ot && <div className="small muted">Final / OT</div>}
        </Card>

        <Card title="Team stats">
          <div className="spread small muted" style={{ fontWeight: 700 }}>
            <span style={{ width: 90 }}>{away.abbr}</span>
            <span />
            <span style={{ width: 90, textAlign: "right" }}>{home.abbr}</span>
          </div>
          {teamRows.map(([label, f]) => (
            <div
              key={label}
              className="spread"
              style={{ minHeight: 30, borderBottom: "1px solid var(--line)" }}
            >
              <span style={{ width: 90 }} className="num">
                {f(box.team.away)}
              </span>
              <span className="muted small">{label}</span>
              <span style={{ width: 90, textAlign: "right" }} className="num">
                {f(box.team.home)}
              </span>
            </div>
          ))}
          {(box.weather || box.plans) && (
            <div className="small muted" style={{ marginTop: 8 }}>
              {box.weather && <div>Weather: {box.weather}</div>}
              {box.plans && (
                <div>
                  Game plans: {away.abbr} {box.plans.away} · {home.abbr} {box.plans.home}
                </div>
              )}
            </div>
          )}
        </Card>

        <Card title="Scoring">
          {box.scoring.length === 0 && <div className="muted">No scoring.</div>}
          {box.scoring.map((s, i) => (
            <div
              key={i}
              className="small"
              style={{
                padding: "5px 0",
                borderBottom: "1px solid var(--line)",
              }}
            >
              {s}
            </div>
          ))}
        </Card>

        {[away, home].map((t) => (
          <Card key={t.id} title={`${t.city} ${t.name}`}>
            {sections.map((sec) => {
              const rows = rowsFor(t.id, sec.show, sec.sort);
              if (!rows.length) return null;
              return (
                <div key={sec.title} style={{ marginBottom: 10 }}>
                  <div
                    className="small muted"
                    style={{ fontWeight: 700, marginBottom: 4 }}
                  >
                    {sec.title}
                  </div>
                  <DataTable
                    rows={rows}
                    columns={sec.cols}
                    rowKey={(r) => r.p.id}
                    maxHeight="none"
                    onRowClick={(r) => navigate({ name: "player", id: r.p.id })}
                  />
                </div>
              );
            })}
          </Card>
        ))}

        {box.injuries.length > 0 && (
          <Card title="Injuries">
            {box.injuries.map((s, i) => (
              <div key={i} className="small bad" style={{ padding: "4px 0" }}>
                {s}
              </div>
            ))}
          </Card>
        )}

        {box.pbp && (
          <Card
            title="Play-by-play"
            right={
              <button
                className="btn small"
                onClick={() => setShowPbp(!showPbp)}
              >
                {showPbp ? "Hide" : "Show"}
              </button>
            }
          >
            {showPbp ? (
              <div className="pbp">
                {box.pbp.map((line, i) => (
                  <div
                    key={i}
                    className={line.startsWith("***") ? "score-line" : ""}
                  >
                    {line.replace(/^\*\*\* /, "")}
                  </div>
                ))}
              </div>
            ) : (
              <div className="small muted">
                {box.pbp.length} plays. Full play-by-play is kept for your
                team's games this season.
              </div>
            )}
          </Card>
        )}
      </div>
    </>
  );
}
