import type { ReactNode } from 'react';
import { Header } from '../components';
import { CONFIG, capForSeason } from '../../config';

function Section({ title, children, open }: { title: string; children: ReactNode; open?: boolean }) {
  return (
    <details className="card" open={open}>
      <summary style={{ fontWeight: 700, cursor: 'pointer', minHeight: 28 }}>{title}</summary>
      <div className="small" style={{ marginTop: 8, lineHeight: 1.5 }}>
        {children}
      </div>
    </details>
  );
}

export function HelpScreen() {
  const cap = (capForSeason(2026) / 1000).toFixed(1);
  const growth = Math.round(CONFIG.cap.growthRate * 100);
  return (
    <>
      <Header title="Help" subtitle="How the game works" />
      <div className="content">
        <Section title="Getting started" open>
          <p>You're the general manager. Build a winner over as many seasons as you like through trades, free agency, the draft, contracts and coaching. Games are simulated from ratings.</p>
          <p>
            <b>Home</b> has one big <b>Advance</b> button. It moves to the next week or stage and first lists anything that needs you under <i>Needs your attention</i>. Red items must be handled before you can advance. <b>Sim ahead</b> jumps several weeks or stages at once.
          </p>
          <p>
            The <b>Inbox</b> (More, or press I) gathers your to-dos with shortcuts to the right screen, plus every message about your team. <b>Settings › Auto-manage</b> can hand routine jobs (depth chart, injured reserve, re-signings, filling the roster, cuts to 53) to your staff.
          </p>
          <p>Your save is automatic, and a backup is taken before every Advance. Rewind from <b>Save / Load › Automatic backups</b>.</p>
        </Section>
        <Section title="The year">
          <p>Training camp › Preseason (3 games, then cut to {CONFIG.roster.maxActive}) › Weeks 1-18 (trade deadline after Week {CONFIG.trade.deadlineWeek - 1}) › Playoffs (7 teams per conference, the 1 seed gets a bye) › Awards › Coach firings and hires › Retirements › Re-sign and tags › Free agency › Draft prep and combine › Draft (7 rounds) › Undrafted rookies › progression and aging › next season.</p>
          <p>You need at least {CONFIG.roster.minToPlay} players to play a game. The practice squad holds {CONFIG.roster.practiceSquad}.</p>
        </Section>
        <Section title="Players and ratings">
          <p>Overall (OVR) is a position-weighted mix of ratings. Each player has an archetype, a dev trait (Normal, Star, Superstar, X-Factor) that sets how fast he grows, and a hidden ceiling shown as a letter grade with a confidence level that sharpens over his first few seasons.</p>
          <p>Young players grow with playing time; veterans decline with age (running backs first, quarterbacks last). Some players <b>break out</b> beyond anything their scouting suggested, and once in a while a draft class has a <b>generational talent</b>.</p>
          <p>Personality drives contract asks, holdouts, trade demands and how players react to trades and benchings. Morale rises with winning and playing time.</p>
        </Section>
        <Section title="Contracts and the cap">
          <p>The {2026} cap is ${cap}M and grows about {growth}% a year. Unused cap rolls over. You can't sign anyone while over the cap.</p>
          <p>Signing bonuses are spread evenly over up to 5 years. Cutting a player turns his remaining bonus into dead money now; trading him leaves the remaining bonus with you and sends the salary away. Restructuring turns salary into bonus to clear room this year.</p>
          <p>Expiring players: re-sign them, use a franchise or transition tag, or an RFA tender. First-round picks have a 5th-year option. The Cap Sheet shows this year and the next four.</p>
        </Section>
        <Section title="Trades">
          <p>Up to 6 assets a side (at most 3 players), with picks for this year and the next two. The value meter shows how close a deal is. CPU teams value players by rating, position, age, contract, dev trait and years of control; contenders and rebuilders want different things. The difficulty setting adds the surplus they demand.</p>
          <p>Put players on the trade block and use Get Offers, or let the trade tools find packages. CPU teams trade more near the deadline and during the draft.</p>
        </Section>
        <Section title="Free agency">
          <p>The Frenzy is a 12-hour window advanced hour by hour, then the open market runs by day. Players choose by offer value times what they care about (money, a Super Bowl chase, the coach, playing time, scheme fit, market, weather, taxes, being close to home). Watch the interest meter.</p>
        </Section>
        <Section title="Scouting and the draft">
          <p>Assign your five scouts to regions. Regional scouting starts in Week 3, national in Week 8, and you can focus on 3 prospects in Week 11. Ratings show as grades whose ranges narrow as scouting grows; the combine adds measurables and medical reports.</p>
          <p>Interview prospects to learn their personality. Flagged medicals lower a prospect's durability. In the Draft Room, the trade-up calculator finds a package that gets you a target, and CPU teams call with offers while you're on the clock.</p>
        </Section>
        <Section title="Coaches, the owner and rivalries">
          <p>Your head coach, OC and DC each have an archetype and abilities. The owner sets three goals each season; your approval moves with results, and if it falls too low you can be fired (Settings can turn this off).</p>
          <p>Every division game is a rivalry, and real feuds (Chiefs-Bills, Cowboys-49ers, Patriots-Colts and more) start with their history. New rivalries are born from big playoff games, and rivalry games are a bit less predictable.</p>
        </Section>
        <Section title="Keyboard shortcuts (laptop)">
          <p>
            <b>Esc</b> go back · <b>?</b> this help · <b>I</b> inbox. Tables sort by tapping a column header.
          </p>
        </Section>
        <p className="small muted" style={{ textAlign: 'center' }}>
          Rosters, ratings and contracts are approximate. Not affiliated with the NFL or EA.
        </p>
      </div>
    </>
  );
}
