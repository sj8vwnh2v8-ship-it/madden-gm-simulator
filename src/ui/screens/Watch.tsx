import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { useGame, useLeague } from "../store";
import { Header, Segmented } from "../components";
import type { WatchKind, WatchPlay } from "../../engine/sim";
import type { Team } from "../../engine/types";

/** Line colors by play type. */
export const PLAY_COLORS: Record<WatchKind, string> = {
  run: "#4ade80",
  pass: "#60a5fa",
  incomplete: "#60a5fa",
  loss: "#f87171",
  turnover: "#f87171",
  punt: "#facc15",
  kick: "#facc15",
  fg: "#f1f5f9",
  info: "#94a3b8",
};

const SPEEDS = { "1": 1, "2": 2, "4": 4 } as const;
type Speed = keyof typeof SPEEDS;

const fmtClock = (q: number, sec: number) =>
  `${q <= 4 ? `Q${q}` : "OT"} ${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, "0")}`;
const ORD = ["1st", "2nd", "3rd", "4th"];

function spot(yard: number, off: Team, def: Team): string {
  if (yard === 50) return "50";
  return yard < 50 ? `${off.abbr} ${yard}` : `${def.abbr} ${100 - yard}`;
}

/** Situation before a snap, e.g. "BUF 2nd & 4 at KC 37". */
function situation(p: WatchPlay, teams: [Team, Team]): string {
  const off = teams[p.off];
  const def = teams[1 - p.off];
  const toGo = p.yard + p.dist >= 100 ? "Goal" : p.dist;
  return `${off.abbr} ${ORD[Math.min(3, p.down - 1)]} & ${toGo} at ${spot(p.yard, off, def)}`;
}

/** Milliseconds to show a play before the next one, at 1x. */
function playDelay(p: WatchPlay): number {
  if (p.scored) return 2600;
  if (p.kind === "info")
    return p.text === "Halftime" || p.text.startsWith("End") ? 1600 : 900;
  if (p.kind === "kick") return 1300;
  return 1500;
}

/** Watch Game: replays the user's game on a field, one play at a time, drive by drive. */
export function WatchScreen() {
  const league = useLeague();
  const watch = useGame((s) => s.watch);
  const navigate = useGame((s) => s.navigate);
  const switchTab = useGame((s) => s.switchTab);
  const plays = useMemo(() => watch?.plays ?? [], [watch]);
  const game = watch
    ? (league.games.find((g) => g.id === watch.gameId) ??
      league.preGames?.find((g) => g.id === watch.gameId))
    : undefined;
  const [shown, setShown] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [speed, setSpeed] = useState<Speed>("1");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const done = shown >= plays.length;
  useEffect(() => {
    if (!playing || done) return;
    const last = plays[shown - 1];
    const delay = shown === 0 ? 400 : playDelay(last) / SPEEDS[speed];
    timer.current = setTimeout(
      () => setShown((n) => Math.min(plays.length, n + 1)),
      delay,
    );
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, [playing, shown, speed, plays, done]);

  // Keyboard on a laptop: space pauses, right arrow steps.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLSelectElement
      )
        return;
      if (e.key === " ") {
        e.preventDefault();
        setPlaying((p) => !p);
      } else if (e.key === "ArrowRight")
        setShown((n) => Math.min(plays.length, n + 1));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [plays.length]);

  if (!watch || !game) {
    return (
      <>
        <Header title="Watch Game" />
        <div className="content muted">
          No game to watch. Use Watch Game on Home before a game is played.
        </div>
      </>
    );
  }

  const home = league.teams[game.home];
  const away = league.teams[game.away];
  const teams: [Team, Team] = [home, away];
  const current = plays[shown - 1];
  const next = plays
    .slice(shown)
    .find((p) => p.kind !== "info" && p.kind !== "kick");
  const drive = current?.drive;
  const drivePlays = current
    ? plays.slice(0, shown).filter((p) => p.drive === drive)
    : [];
  const score = current?.score ?? [0, 0];
  const offTeam =
    current && current.kind !== "info"
      ? teams[current.off]
      : next
        ? teams[next.off]
        : null;

  const skipDrive = () => {
    let n = shown;
    const d = plays[n]?.drive;
    while (n < plays.length && plays[n].drive === d) n++;
    setShown(Math.max(shown + 1, n));
  };

  return (
    <>
      <Header
        title={`${away.abbr} @ ${home.abbr}`}
        subtitle={
          game.round ??
          (game.preseason ? `Preseason Week ${game.week}` : `Week ${game.week}`)
        }
      />
      <div className="content watch">
        <div className="watch-layout">
          <div>
            <div className="scoreboard">
              <TeamScore team={away} score={score[1]} poss={offTeam === away} />
              <div className="scoreboard-mid">
                <div className="clock">
                  {done
                    ? "Final"
                    : current
                      ? fmtClock(current.q, current.clock)
                      : "Kickoff"}
                </div>
                <div className="small muted">
                  {!done && next ? situation(next, teams) : ""}
                </div>
              </div>
              <TeamScore
                team={home}
                score={score[0]}
                poss={offTeam === home}
                right
              />
            </div>

            <Field
              home={home}
              away={away}
              plays={drivePlays}
              next={done ? undefined : next}
            />

            <div className="legend small">
              <span>
                <i style={{ background: PLAY_COLORS.run }} />
                Rush
              </span>
              <span>
                <i style={{ background: PLAY_COLORS.pass }} />
                Pass
              </span>
              <span>
                <i style={{ background: PLAY_COLORS.loss }} />
                Loss / turnover
              </span>
              <span>
                <i style={{ background: PLAY_COLORS.punt }} />
                Punt / kick
              </span>
            </div>

            <div
              className={`play-now${current?.scored ? " scored" : ""}`}
              aria-live="polite"
            >
              {current ? (
                <>
                  {current.scored && (
                    <div className="score-banner">{current.scored}</div>
                  )}
                  <div
                    className="play-text"
                    style={{ borderColor: PLAY_COLORS[current.kind] }}
                  >
                    {current.text}
                  </div>
                  {current.kind !== "info" && current.kind !== "kick" && (
                    <div className="small muted">
                      {situation(current, teams)}
                    </div>
                  )}
                </>
              ) : (
                <div className="play-text muted">Players take the field…</div>
              )}
            </div>

            <div className="watch-controls">
              <button
                className="btn primary"
                disabled={done}
                onClick={() => setPlaying(!playing)}
                aria-label={playing ? "Pause" : "Play"}
              >
                {playing && !done ? "❚❚ Pause" : "▶ Play"}
              </button>
              <button
                className="btn"
                disabled={done}
                onClick={() => setShown(shown + 1)}
              >
                Next play
              </button>
              <button className="btn" disabled={done} onClick={skipDrive}>
                Next drive
              </button>
              <button
                className="btn"
                disabled={done}
                onClick={() => setShown(plays.length)}
              >
                Final
              </button>
            </div>
            <div className="spread" style={{ marginBottom: 12 }}>
              <span className="small muted">Speed</span>
              <div style={{ width: 180 }}>
                <Segmented
                  value={speed}
                  onChange={setSpeed}
                  options={(["1", "2", "4"] as Speed[]).map((v) => ({
                    value: v,
                    label: `${v}x`,
                  }))}
                />
              </div>
            </div>
            {done && (
              <div className="row" style={{ marginBottom: 12 }}>
                <button
                  className="btn block"
                  onClick={() => navigate({ name: "box", gameId: game.id })}
                >
                  Box score
                </button>
                <button
                  className="btn primary block"
                  onClick={() => switchTab("home")}
                >
                  Done
                </button>
              </div>
            )}
          </div>
          <div className="card">
            <div className="card-head">
              <h3>This drive</h3>
              <span className="small muted">
                {drivePlays.filter((p) => p.kind !== "info").length} plays
              </span>
            </div>
            <ul className="drive-log">
              {[...drivePlays].reverse().map((p, i) => (
                <li key={i}>
                  <i style={{ background: PLAY_COLORS[p.kind] }} />
                  <span>
                    {p.kind !== "info" && p.kind !== "kick" && (
                      <span className="muted small">
                        {situation(p, teams)} ·{" "}
                      </span>
                    )}
                    {p.text}
                    {p.scored && (
                      <b className="good">
                        {" "}
                        ({away.abbr} {p.score[1]}, {home.abbr} {p.score[0]})
                      </b>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </>
  );
}

function TeamScore({
  team,
  score,
  poss,
  right,
}: {
  team: Team;
  score: number;
  poss: boolean;
  right?: boolean;
}) {
  return (
    <div className={`team-score${right ? " right" : ""}`}>
      <span
        className="ts-abbr"
        style={{ background: team.colors[0], borderColor: team.colors[1] }}
      >
        {team.abbr}
      </span>
      <span className="ts-pts">{score}</span>
      <span className="ts-poss" aria-label={poss ? "has the ball" : undefined}>
        {poss ? "●" : ""}
      </span>
    </div>
  );
}

/**
 * The field: home end zone on the left, away on the right (x = absolute spot + 10).
 * Each play of the current drive is a horizontal line on its own row.
 */
function Field({
  home,
  away,
  plays,
  next,
}: {
  home: Team;
  away: Team;
  plays: WatchPlay[];
  next?: WatchPlay;
}) {
  const lines = plays.filter((p) => p.from !== undefined && p.to !== undefined);
  const rows = Math.max(8, lines.length);
  const gap = 42 / rows;
  const X = (abs: number) => abs + 10;
  const los = next ? (next.off === 0 ? next.yard : 100 - next.yard) : undefined;
  const firstDown =
    next && next.yard + next.dist < 100
      ? next.off === 0
        ? next.yard + next.dist
        : 100 - next.yard - next.dist
      : undefined;
  return (
    <svg
      className="field"
      viewBox="0 0 120 53.3"
      role="img"
      aria-label="Field with this drive's plays"
    >
      <rect x="0" y="0" width="120" height="53.3" fill="#12261a" />
      <rect
        x="0"
        y="0"
        width="10"
        height="53.3"
        fill={home.colors[0]}
        opacity="0.85"
      />
      <rect
        x="110"
        y="0"
        width="10"
        height="53.3"
        fill={away.colors[0]}
        opacity="0.85"
      />
      <text x="5" y="26.6" className="ez-text" transform="rotate(-90 5 26.6)">
        {home.abbr}
      </text>
      <text
        x="115"
        y="26.6"
        className="ez-text"
        transform="rotate(90 115 26.6)"
      >
        {away.abbr}
      </text>
      {Array.from({ length: 21 }, (_, i) => i * 5).map((y) => (
        <line
          key={y}
          x1={X(y)}
          x2={X(y)}
          y1="0"
          y2="53.3"
          stroke="#fff"
          strokeOpacity={y % 10 === 0 ? 0.28 : 0.12}
          strokeWidth={y === 0 || y === 100 ? 0.5 : 0.25}
        />
      ))}
      {[10, 20, 30, 40, 50, 60, 70, 80, 90].map((y) => (
        <text key={y} x={X(y)} y="51.5" className="yard-num">
          {y <= 50 ? y : 100 - y}
        </text>
      ))}
      {los !== undefined && (
        <line
          x1={X(los)}
          x2={X(los)}
          y1="0"
          y2="53.3"
          stroke="#60a5fa"
          strokeWidth="0.45"
          strokeOpacity="0.8"
        />
      )}
      {firstDown !== undefined && (
        <line
          x1={X(firstDown)}
          x2={X(firstDown)}
          y1="0"
          y2="53.3"
          stroke="#facc15"
          strokeWidth="0.45"
          strokeOpacity="0.8"
        />
      )}
      {lines.map((p, i) => {
        const y = 4 + i * gap + gap / 2;
        const x1 = X(p.from!);
        const x2 = X(p.to!);
        const color =
          p.kind === "fg" && !p.good ? "#94a3b8" : PLAY_COLORS[p.kind];
        const latest = i === lines.length - 1;
        const dir = x2 >= x1 ? 1 : -1;
        const len = Math.abs(x2 - x1);
        const yds =
          p.kind === "run" || p.kind === "pass" || p.kind === "loss"
            ? Math.round((p.to! - p.from!) * (p.off === 0 ? 1 : -1))
            : null;
        return (
          <g
            key={`${p.drive}-${i}`}
            className={latest ? "play-line latest" : "play-line"}
            opacity={latest ? 1 : 0.7}
          >
            <circle cx={x1} cy={y} r="0.7" fill={color} />
            {len > 0.1 ? (
              <line
                x1={x1}
                x2={x2}
                y1={y}
                y2={y}
                stroke={color}
                strokeWidth={latest ? 1.1 : 0.8}
                strokeLinecap="round"
                strokeDasharray={
                  p.kind === "incomplete" || p.kind === "fg"
                    ? "1.2 1"
                    : undefined
                }
                style={latest ? ({ "--len": len } as CSSProperties) : undefined}
              />
            ) : null}
            {len > 0.1 && p.kind !== "incomplete" && (
              <path
                d={`M ${x2} ${y} l ${-1.4 * dir} -0.9 l 0 1.8 z`}
                fill={color}
              />
            )}
            {p.kind === "incomplete" && (
              <text
                x={x2 + dir * 1}
                y={y + 0.9}
                className="line-label"
                fill={color}
                textAnchor={dir > 0 ? "start" : "end"}
              >
                ✕
              </text>
            )}
            {yds !== null && (
              <text
                x={x2 + dir * 1.8}
                y={y + 0.9}
                className="line-label"
                fill={color}
                textAnchor={dir > 0 ? "start" : "end"}
              >
                {yds > 0 ? `+${yds}` : yds}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}
