// Every tuning number lives here. Money is stored in thousands of dollars ($K).

export const CONFIG = {
  startSeason: 2026,
  saveVersion: 11,

  cap: {
    base2026: 301_200, // $301.2M
    growthRate: 0.06,
    // Minimum salary by accrued seasons (0, 1, 2, 3, 4-6, 7+), approximate 2026 CBA scale.
    minSalaryByYears: [885, 1_010, 1_085, 1_160, 1_250, 1_415],
    maxBonusProrationYears: 5,
  },

  roster: {
    maxActive: 53,
    minToPlay: 46,
    practiceSquad: 16,
    psMaxYearsPro: 3, // players with more accrued seasons can't be moved to the practice squad (veteran exceptions simplified)
    psSalary: 280, // $K per season (about $16K a week)
    // Cutdown protection for this year's draft picks, in OVR points: base minus per round (a 1st gets 12, a 7th 6).
    draftCapitalBase: 13,
    draftCapitalPerRound: 1,
  },

  // Rookie contracts by overall draft pick ($K APY, 4 years). First round slides from
  // the #1 pick down to pick 32; later rounds slide from pick 33 toward the minimum.
  rookieScale: {
    firstPickApy: 12_200,
    pick32Apy: 3_600,
    pick33Apy: 2_600,
    laterDecay: 0.0136, // per pick after 33
    firstRoundBonusPct: 0.65,
    laterBonusPct: 0.25,
    years: 4,
  },

  draft: {
    rounds: 7,
    // Positional need (0..2, used by the draft, free agency and the Team needs card): a weak or missing
    // starter counts (75 - starter OVR) / 10; each missing backup only this much.
    backupNeedWeight: 0.25,
    // Pick grades: chart value of the prospect's board rank / chart value of the slot, plus need fit.
    gradeScale: [[1.7, 'A+'], [1.35, 'A'], [1.15, 'A-'], [1.0, 'B+'], [0.88, 'B'], [0.76, 'B-'], [0.64, 'C+'], [0.52, 'C'], [0.4, 'D'], [0, 'F']] as [number, string][],
    gradeNeedBonus: 0.12, // filling a Medium+ need adds this to the ratio
    gradePoints: { 'A+': 4.3, A: 4, 'A-': 3.7, 'B+': 3.3, B: 3, 'B-': 2.7, 'C+': 2.3, C: 2, D: 1, F: 0 } as Record<string, number>,
    needScale: { FB: 0.3 } as Record<string, number>, // many NFL teams play without a fullback
    classSize: 256,
    // Generated prospects: OVR ~ normal(mean, sd), clamped.
    ovrMean: 60,
    ovrSd: 8.5,
    ovrMin: 42,
    ovrMax: 80,
    // CPU teams: weight of positional need vs. best available (in OVR points).
    needBonus: 4,
    noise: 2.5,
  },

  contracts: {
    maxImportedYears: 12, // real deals can run past the 7-year limit for new contracts (e.g. a 10-year QB deal)
    // Top APY for a 99-overall player in his prime, by position ($K).
    topApy: {
      QB: 60_000, HB: 15_000, FB: 4_000, WR: 40_000, TE: 18_000,
      LT: 30_000, LG: 22_000, C: 18_000, RG: 22_000, RT: 26_000,
      LE: 42_000, RE: 42_000, DT: 35_000, LOLB: 18_000, MLB: 20_000, ROLB: 18_000,
      CB: 30_000, FS: 20_000, SS: 20_000, K: 6_000, P: 4_000, LS: 1_600,
    } as Record<string, number>,
    valueFloorOvr: 62, // at or below this overall a player is worth the minimum
    valueCurvePower: 2.6,
    ageDiscountStart: 30, // APY drops 7% per year past this age
    ageDiscountPerYear: 0.07,
  },

  milestones: {
    // Career totals since the league started (stats before 2026 aren't in the game).
    career: { py: [10000, 20000, 30000, 40000, 50000, 60000], ptd: [100, 200, 300, 400], ry: [5000, 10000, 15000], rtd: [50, 100], recy: [5000, 10000, 15000], rec: [500, 750, 1000], rectd: [50, 100], sacks: [50, 75, 100], dint: [25, 50] } as Record<string, number[]>,
    // Season totals reported for any team...
    season: { py: [5000], ptd: [40, 50], ry: [1500, 2000], recy: [1500, 2000], rec: [120], sacks: [15, 20], dint: [8] } as Record<string, number[]>,
    // ...and these lower ones for my team only.
    seasonUser: { py: [4000], ptd: [30], ry: [1000], recy: [1000], sacks: [10], dint: [5] } as Record<string, number[]>,
  },
  ownerGoals: {
    big: 8, // approval for the season's main goal
    mid: 5,
    small: 3,
    franchiseQbOvr: 80,
    capSpaceK: 10_000,
  },
  schemes: {
    maxBonus: 2.0, // unit bonus (rating points) at a perfect fit
    maxPenalty: 1.2, // most a scheme the players don't fit can cost
    balancedFit: 0.12, // Balanced's fixed relative fit (a small, safe edge)
    warnGap: 0.3, // preseason reminder when another scheme fits this much better
    recommendWithin: 0.12, // also recommend the runner-up when its fit is this close
    units: {
      'West Coast': ['qbAcc', 'back'],
      'Air Raid': ['qbAcc', 'passBlock'],
      'Power Run': ['runBlock', 'back'],
      'Spread Option': ['back', 'qbAwr'],
      '4-3 Attack': ['passRush', 'runDef'],
      '3-4 Two-Gap': ['runDef', 'passRush'],
      'Cover 2 Zone': ['coverage', 'runDef'],
      'Man Blitz': ['coverage', 'passRush'],
      BalancedOff: ['qbAcc', 'runBlock'],
      BalancedDef: ['passRush', 'coverage'],
    } as Record<string, string[]>,
    passTilt: { 'West Coast': 0.01, 'Air Raid': 0.04, 'Power Run': -0.05, 'Spread Option': -0.02 } as Record<string, number>,
    qbRunMult: { 'Spread Option': 1.15, 'Power Run': 0.85 } as Record<string, number>,
  },
  balance: {
    maxRatingDrift: 4.5, // long-run test: average team rating stays within this of the opening league (20-season run: +3.7 peak, -1.7 low)
  },
  powerRankings: {
    ratingGames: 4, // results get half the weight after this many games, more after that
    pointsPerOvr: 2.5, // point differential per game worth one team-rating point
    winPctOvr: 10, // going from .500 to 1.000 is worth this many rating points
    recentGames: 4, // "recent form" window
    recentWeight: 0.3, // share of the results score that comes from recent form
  },
  sim: {
    randomness: 1.0, // multiplier on noise; settings can change it
    // Scales every rating-difference effect. Tuned so a ~6-point starter OVR edge wins ~70%.
    ratingImpact: 0.57,
    formSd: 2.2, // game-to-game swing in every unit ("any given Sunday")
    passRateBase: 0.56,
    sackBase: 0.05,
    sackPerRushDiff: 0.0035,
    compBase: { short: 0.745, mid: 0.55, deep: 0.355 },
    compPerQbAcc: 0.006,
    compPerRecv: 0.003,
    compPerCoverage: 0.006,
    intBase: 0.023,
    // Receivers' SPD/ELU/BCV average above this adds yards after the catch.
    yacBaseline: 80,
    // Air yards on completions: short mean, mid range, deep mean.
    airYards: { short: 4.2, mid: [9, 16] as [number, number], deep: 26 },
    runMeanBase: 4.75,
    runPerBlockDiff: 0.07,
    runPerBackDiff: 0.09,
    rb1CarryShare: 0.56,
    assistChance: 0.22,
    redZoneRunPenalty: 0.9,
    redZoneCompPenalty: 0.085,
    runSd: 2.8,
    breakawayChance: 0.055,
    breakawayMean: 13,
    fumbleRun: 0.009,
    fumbleCatch: 0.004,
    injuryPerPlay: 0.016,
    fgRangeBase: 49, // longest try for a 70-KPW kicker (a 90-KPW leg tries from 56); was 47 before modern long-range kicking
    // QB rushing. mobility = (SPD+ACC+AGI)/3 mapped to 0..1 between these bounds.
    qbMobilityFloor: 72,
    qbMobilityRange: 24,
    // Share of team run calls that are designed QB runs, at full mobility, by archetype.
    qbDesignedRun: { Scrambler: 0.14, Improviser: 0.15, 'Field General': 0.02, 'Strong Arm': 0.03 } as Record<string, number>,
    // Scramble chance per dropback: base + archetype rate x mobility.
    scrambleBase: 0.018,
    qbScramble: { Scrambler: 0.085, Improviser: 0.12, 'Field General': 0.025, 'Strong Arm': 0.03 } as Record<string, number>,
    // Inside the 3: chance a run call is a QB keeper = base + archetype rate x power (TRK/BCV).
    qbGoalLineBase: 0.04,
    qbGoalLine: { Scrambler: 0.2, Improviser: 0.6, 'Field General': 0.06, 'Strong Arm': 0.08 } as Record<string, number>,
    qbSneakBase: 0.15, // 3rd/4th-and-1 QB sneak, plus power bonus
    qbDesignedRunBonus: 1.0, // extra mean yards on designed QB runs (option reads)
    secondsPerRun: 36,
    secondsPerPassComplete: 31,
    secondsPerIncomplete: 6,
    secondsHurryUp: 16,
    kickoffTouchbackRate: 0.55,
  },

  progression: {
    archetypeGrowth: 1.6, // a growing player's archetype attributes improve this much faster than the rest
    archetypeOtherGrowth: 0.75,
    archetypeHold: 0.6, // ...and decline this much slower
    // Speed-based archetypes a player loses once the attribute drops below the line (he becomes his best other style).
    archetypeFallback: {
      QB: { Scrambler: ['SPD', 76] },
      HB: { 'Elusive Back': ['SPD', 84] },
      WR: { 'Deep Threat': ['SPD', 86] },
      TE: { 'Vertical Threat': ['SPD', 80] },
      LE: { 'Speed Rusher': ['SPD', 74] },
      RE: { 'Speed Rusher': ['SPD', 74] },
      DT: { 'Speed Rusher': ['ACC', 68] },
      LOLB: { 'Pass Coverage': ['SPD', 78] },
      ROLB: { 'Pass Coverage': ['SPD', 78] },
      MLB: { 'Pass Coverage': ['SPD', 76] },
      CB: { Slot: ['AGI', 80] },
    } as Record<string, Record<string, [string, number]>>,
    speed: 1.0,
    // Age at which each position stops improving; decline starts two seasons later.
    peakAge: {
      QB: 30, HB: 26, FB: 27, WR: 27, TE: 28, LT: 29, LG: 29, C: 29, RG: 29, RT: 29,
      LE: 28, RE: 28, DT: 28, LOLB: 27, MLB: 27, ROLB: 27, CB: 27, FS: 28, SS: 28, K: 33, P: 33, LS: 33,
    } as Record<string, number>,
    // Growth phase: share of the gap to potential closed each offseason, by age (age <= key).
    growthRateByAge: [[22, 0.36], [23, 0.32], [24, 0.28], [25, 0.25], [26, 0.22]] as [number, number][],
    growthRateLate: 0.18,
    primeGrowthRate: 0.12,
    primeDrift: 0,
    devGrowth: { Normal: 0.8, Star: 1.0, Superstar: 1.15, 'X-Factor': 1.3 } as Record<string, number>,
    // Playing time multiplier: full-time starters develop faster than bench players.
    playingTimeMin: 0.75,
    playingTimeMax: 1.2,
    fullTimeStarts: 12,
    declineBase: 0.8,
    declinePerYear: 1.1,
    devDeclineRelief: { Normal: 0, Star: 0.3, Superstar: 0.6, 'X-Factor': 0.8 } as Record<string, number>,
    youngNoise: 1.8,
    oldNoise: 1.6,
    potRevisionSd: 1.5,
    // New players: [max age, mean headroom, sd] above current OVR, plus a dev-trait bonus.
    headroomByAge: [[22, 10, 5], [23, 8, 4.5], [24, 5, 4], [25, 3.5, 3], [26, 2.5, 2.5], [27, 1.5, 2], [28, 0.5, 1.5]] as [number, number, number][],
    devHeadroom: { Normal: 0, Star: 2, Superstar: 4, 'X-Factor': 5 } as Record<string, number>,
    // Scouting confidence: +/- error band on displayed potential by accrued seasons.
    potBandByYears: [8, 6, 4, 2] as number[],
    potExactAfterYears: 4,
  },

  retirement: {
    // Base chance by age; overall below 70 adds risk, injuries add risk.
    byAge: [[30, 0.01], [31, 0.04], [32, 0.08], [33, 0.15], [34, 0.25], [35, 0.4], [36, 0.55], [37, 0.7], [38, 0.85]] as [number, number][],
    kickerAgeOffset: 5,
  },

  resign: {
    // Phase 1 placeholder for the re-sign stage: CPU (and auto for user) re-sign rules.
    minOvr: 66,
    maxAge: 32,
  },

  // Weights for the team overall rating (starting lineup OVR). Tuned so the rating predicts wins.
  teamRating: { QB: 3, HB: 0.8, WR: 1, TE: 0.8, OL: 0.9, DE: 1.1, DT: 0.9, LB: 0.8, CB: 1, S: 0.9, K: 0.3, P: 0.2 },

  seed: {
    openingReserveShare: 0.5, // players on a data reserve list who are still out at the first training camp
    // Generated filler players at a new league. Starters are replacement-level so the
    // real cores decide team strength; teams with stronger cores also get better filler.
    fillerStarterMean: 70,
    fillerBackupMean: 63,
    fillerDeepMean: 57,
    fillerCoreFactor: 2.6, // filler OVR shift per point the team's real core is above league average
    fillerMaxShift: 12,
  },

  // CPU cap management: restructures before cuts.
  cpuCap: {
    maxRestructures: 3,
    restructureMinOvr: 78,
    restructureMaxAge: 31,
  },
  rookies: {
    ovrMean: 60,
    ovrSd: 8,
  },

  // ---------------------------------------------------------------------------
  // Phase 2: trades, re-signing, tags, free agency, scouting, draft, progression
  // ---------------------------------------------------------------------------

  offseason: {
    maxRoster: 90, // offseason roster limit (cut to 53 after the preseason)
    cpuTargetRoster: 62, // CPU teams stop adding bodies here before the draft
    rookieReservePerPick: 1_400, // $K a CPU team keeps free per draft pick it holds
    cpuCapBuffer: 3_000, // $K CPU teams keep free when signing veterans
    maxVoidYears: 3,
  },

  trade: {
    keepNeedAbove: 0.6, // trade-for-need packages never take a starter whose loss would open a need this big
    contractValueFloor: 0.35, // an overpaid player is still worth at least this share of his talent value (never negative)
    maxAssets: 6,
    maxPlayers: 3,
    deadlineWeek: 9, // trades allowed until the Week 9 games kick off (deadline after Week 8)
    futureYears: 2, // picks this year plus the next 2
    // Required surplus for the CPU side, by difficulty: flat points plus a share of what they give.
    difficulty: {
      Easy: { flat: 0, share: -0.05 },
      Normal: { flat: 15, share: 0.06 },
      Hard: { flat: 40, share: 0.15 },
    } as Record<string, { flat: number; share: number }>,
    // Player value: points for a prime player at the position's typical value, on the draft chart's scale.
    ovrBase: 60, // value starts above this overall
    ovrScale: 1000, // value of a 90 overall
    ovrPower: 2.6,
    positionPremium: {
      QB: 1.9, HB: 0.65, FB: 0.25, WR: 1.0, TE: 0.75, LT: 1.1, LG: 0.75, C: 0.75, RG: 0.75, RT: 0.9,
      LE: 1.1, RE: 1.1, DT: 0.95, LOLB: 0.8, MLB: 0.8, ROLB: 0.8, CB: 1.0, FS: 0.75, SS: 0.7, K: 0.15, P: 0.1, LS: 0.03,
    } as Record<string, number>,
    surplusPerMillion: 9, // points per $1M a year of contract surplus (fair APY minus cap hit)
    surplusYears: 3,
    rentalFactor: 0.75, // a player in the last year of his deal
    devBonus: { Normal: 0, Star: 0.08, Superstar: 0.16, 'X-Factor': 0.25 } as Record<string, number>,
    youthUpside: 0.35, // share of (potential value - current value) credited to young players
    // Contending teams weight the present; rebuilding teams weight youth and picks.
    contender: { pickMult: 0.8, oldMult: 1.1, youngMult: 0.95 },
    rebuilder: { pickMult: 1.2, oldMult: 0.6, youngMult: 1.1 },
    needMult: 1.15,
    surplusMult: 0.85,
    futurePickDiscount: 0.85, // per year out
    // CPU activity
    cpuTradesPerWeek: 0.35, // expected CPU-to-CPU trades in a normal week
    deadlineBoost: 3, // multiplier in the last two weeks before the deadline
    offseasonTrades: 3, // expected CPU-to-CPU trades during the offseason stages
    draftTradeChance: 0.045, // per CPU pick: a team trades up into the slot
    userOfferChance: 0.25, // weekly chance of an unsolicited offer for a player on your block
  },

  // Draft value chart (points by overall pick): exponential decay with a floor.
  pickValue: { first: 1000, decay: 0.036, floor: 4 },

  tags: {
    franchiseTop: 5, // average of the top N salaries at the position
    transitionTop: 10,
    nonExclusiveFactor: 0.95,
    priorRaise: 1.2, // a tag pays at least 120% of last year's salary
    // RFA tender amounts ($K, 2026 values; they grow with the cap).
    tender: { '1st': 7_460, '2nd': 5_350, original: 3_410, rofr: 3_330 } as Record<string, number>,
    optionTopPick: 0.9, // 5th-year option for top-10 picks: share of the transition tag
    optionOther: 0.7, // other first-rounders
    cpuOptionMustOvr: 84, // CPU teams always pick up the option at this OVR, clearing cap room if needed
    cpuStarTagOvr: 88, // CPU teams tag stars this good (28 or younger) at any position, not just premium ones
    cpuStarTagMaxAge: 28,
    cpuEliteOvr: 90, // ...and keep elite players (re-sign, clear room, or tag) up to this age:
    cpuEliteMaxAge: 31,
  },

  freeAgency: {
    frenzyHours: 12,
    days: 3, // Day 1 is the Frenzy; Days 2 and 3 are the open market
    // Chance a player holding an acceptable offer signs on Day 1 (the Frenzy), by overall:
    // base + perOvr * (OVR - 70), clamped. Stars go fast; role players wait for Days 2-3.
    dayOne: { base: 0.25, perOvr: 0.045, min: 0.12, max: 0.95 },
    dayDecide: [0.7, 0.6] as number[], // Day 2, Day 3
    askFloorShare: 0.88, // a player accepts an offer worth at least this share of his ask
    askDecayPerDay: 0.1, // asks fall each day after the Frenzy as the market dries up
    motivationWeight: 0.18, // top fit at all three motivations can make an offer feel this much bigger
    personalityAsk: { 'Team Player': 0.97, Leader: 1.0, Competitor: 1.0, Steady: 0.98, Mercenary: 1.08, Diva: 1.06 } as Record<string, number>,
    homeDiscount: 0.05, // own team's re-sign discount for loyal personalities
    testMarketChance: { 'Team Player': 0.03, Leader: 0.05, Competitor: 0.08, Steady: 0.05, Mercenary: 0.22, Diva: 0.15 } as Record<string, number>,
    contenderPull: 0.06, // veterans 78+ value a contender this much more (and a bad team this much less)
    ringChase: 0.22, // extra chance a good veteran on a losing team tests the market (scaled by how bad the team was)
    cpuOffersPerHour: 2,
    // Instant answers to the user's offers: below this share of his ask he says no on the spot...
    instantNoShare: 0.9,
    // ...at or above his ask and this much better than any rival offer, he signs on the spot...
    instantYesOverRivals: 1.05,
    // ...except stars this good during the Frenzy, who wait for the market unless the offer is this far above the ask.
    starWaitOvr: 85,
    starInstantShare: 1.08,
    // CPU teams don't chase an 80+ free agent at a position whose weakest starter is already this good.
    cpuFilledStarterOvr: 78,
    signingNewsOvr: 78, // free-agent signings this good make the News feed (all of them are in the FA log)
    udfaPerTeam: 8,
  },

  scouting: {
    tierBonus: { 1: 0.05, 2: 0.15, 3: 0.25 } as Record<number, number>,
    regional: 28, // progress from a regional pass on prospects in that region
    nationalOnAll: 10, // the national scout's pass on everyone
    nationalPass: 18, // Week 8 pass (all scouts) on their regions
    focus: 45,
    combine: 10,
    // Displayed rating range half-width at 0 progress, shrinking to `minBand` at 100.
    maxBand: 14,
    minBand: 1,
  },

  xp: {
    // In-season growth: XP per game played (more for starters) and per training week.
    perGame: 8,
    perStart: 10,
    training: { Balanced: 6, Offense: 6, Defense: 6, 'Young Players': 6, Rest: 0 } as Record<string, number>,
    focusBonus: 5, // extra XP for players the focus covers
    restHealMaxWeeks: 8, // Rest focus: injuries this short heal faster
    threshold: 220, // XP for a +1 step on the position's key ratings (a young starter gains ~1 OVR a season)
    devMult: { Normal: 0.8, Star: 1.0, Superstar: 1.25, 'X-Factor': 1.5 } as Record<string, number>,
  },

  devChange: {
    upAge: 28, // only players this young can move up a tier
    upChance: 0.3,
    downChance: 0.35,
  },

  // ---------------------------------------------------------------- Phase 3
  coaches: {
    poolSize: 36, // unemployed coaches available to hire
    specialtyPerLevel: 0.13, // sim unit bonus per level on the coordinator's side (Guru/Genius)
    hcShare: 0.5, // a head coach's archetype counts this much
    generalPerLevel: 0.04, // every coach adds a little on his side regardless of archetype
    abilityBonus: 0.9, // unit bonus from a matching ability
    devPerLevel: 0.03, // Development Wizard: progression and XP multiplier per level
    ironManInjury: 0.85, // injury multiplier with the Iron Man ability
    playersCoachMorale: 6, // morale target bonus with Players' Coach
    talentScout: 0.1, // scouting bonus with Talent Evaluator
    hcFireWinPct: 0.38, // CPU head coaches below this (last season) may be fired
    hcFireChance: 0.7,
    hcMinTenure: 2,
    coordFireChance: 0.35, // coordinators of bad units
    retireAge: 70,
    levelUpWinPct: 0.6,
    approval: {
      start: 55,
      fireBelow: 22, // at season's end, after the grace period
      graceSeasons: 2,
      perWinVsExpected: 3.5, // per win above or below what the roster should win
      playoffBonus: 6,
      roundBonus: 3, // per playoff win
      titleBonus: 15,
      capPenalty: 4, // over the cap at season end
      regress: 0.15, // drifts toward 50 each season
    },
  },

  morale: {
    drift: 0.18, // share of the gap to the target closed each week
    base: 60,
    winWeight: 30, // morale points from team win share (centered at .500)
    benchPenalty: 18, // a starter-quality player buried on the depth chart
    starterBonus: 6,
    underpaidPenalty: 14, // well below market value
    demandBelow: 32, // trade demand under this morale
    demandChance: { 'Team Player': 0.02, Leader: 0.03, Competitor: 0.12, Steady: 0.03, Mercenary: 0.18, Diva: 0.25 } as Record<string, number>,
    demandMinOvr: 72,
    holdoutMinOvr: 85, // only stars hold out
    holdoutMaxYearsLeft: 2, // ...in the last two years of a deal (incl. this season), never right after signing
    holdoutPayShare: 0.65, // cap hit below this share of market value
    holdoutChance: { 'Team Player': 0, Leader: 0.01, Competitor: 0.06, Steady: 0.02, Mercenary: 0.22, Diva: 0.25 } as Record<string, number>,
    // Most NFL players are easygoing teammates; true mercenaries and divas are rare.
    personalityWeights: { 'Team Player': 30, Steady: 25, Leader: 12, Competitor: 20, Mercenary: 9, Diva: 4 } as Record<string, number>,
    reportChance: 0.4, // a holdout reports each week with this chance (more once the season starts)
  },

  negotiation: {
    patience: { 'Team Player': 100, Leader: 90, Steady: 85, Competitor: 75, Mercenary: 60, Diva: 50 } as Record<string, number>,
    costBase: 14, // patience lost on a rejected offer
    costPerGap: 90, // plus this times the shortfall share (0.1 short = 9 more)
    lowball: 0.75, // offers under this share of his ask are insulting (double cost)
    moraleSwing: 0.3, // patience +/- per morale point away from 50
  },

  /** Contract realism (Phase 5): agents, counters, discounts, in-season talks. */
  contractMarket: {
    agentWeights: { Hardball: 25, Standard: 55, Friendly: 20 } as Record<string, number>,
    agentAsk: { Hardball: 1.05, Standard: 1, Friendly: 0.97 } as Record<string, number>,
    agentPatience: { Hardball: -15, Standard: 0, Friendly: 10 } as Record<string, number>,
    agentCounter: { Hardball: 1.03, Standard: 1.0, Friendly: 0.97 } as Record<string, number>, // counter offer vs. his real number
    hardballPersonalities: ['Mercenary', 'Diva'] as string[], // these hire hardball agents twice as often
    homeRegionDiscount: 0.03, // re-signing with a team near his college (not Mercenaries)
    loyaltyDiscount: 0.03, // 4+ straight seasons with the team (Team Player, Leader, Steady)
    loyaltySeasons: 4,
    // Chance he refuses to talk extensions once the regular season starts (unless holding out or demanding a deal).
    inSeasonFreeze: { 'Team Player': 0.05, Leader: 0.1, Steady: 0.2, Competitor: 0.4, Mercenary: 0.6, Diva: 0.7 } as Record<string, number>,
    comparables: 4,
  },

  /** Game day (Phase 5): weather, home field and game plans. */
  gameDay: {
    homeEdge: 0.8, // unit boost for the home team (none at neutral sites)
    loudEdge: 0.4, // extra for the loudest stadiums
    loud: ['SEA', 'KC', 'NO', 'MIN', 'BUF', 'PHI', 'GB', 'BAL', 'DEN'] as string[],
    // Domes and retractable roofs (closed in bad weather).
    domes: ['ATL', 'DET', 'MIN', 'NO', 'LV', 'LAR', 'LAC', 'IND', 'HOU', 'DAL', 'ARI'] as string[],
    // Typical game-time temperature (F) in September by region; drops ~4 degrees a week from Week 6.
    septemberTemp: { West: 72, Central: 74, Northeast: 70, Southeast: 84 } as Record<string, number>,
    warmFloor: 52, // warm-weather cities don't get colder than this
    rainChance: 0.12,
    windChance: 0.1,
    snowChance: 0.35, // of games at or below 34 degrees
    coldTemp: 25,
    // Effects on both teams: unit changes, pass rate, fumble multiplier, field goal range (yards) and accuracy multiplier.
    weather: {
      Rain: { qbAcc: -2, back: 0, passTilt: -0.03, fumble: 1.35, fgRange: -3, fgMult: 0.97 },
      Wind: { qbAcc: -2.5, back: 0, passTilt: -0.03, fumble: 1.0, fgRange: -7, fgMult: 0.92 },
      Snow: { qbAcc: -3, back: -1.5, passTilt: -0.05, fumble: 1.4, fgRange: -6, fgMult: 0.93 },
      Cold: { qbAcc: -1, back: 0, passTilt: -0.01, fumble: 1.1, fgRange: -3, fgMult: 0.98 },
    } as Record<string, { qbAcc: number; back: number; passTilt: number; fumble: number; fgRange: number; fgMult: number }>,
    // Game plans: unit changes, pass-rate tilt and turnover multipliers. Each trades one strength for another.
    offPlans: {
      Balanced: {},
      'Run Heavy': { passTilt: -0.07, runBlock: 1, back: 0.5, passBlock: -1 },
      'Pass Heavy': { passTilt: 0.05, qbAcc: 0.5, runBlock: -1, intMult: 1.08 },
      'Ball Control': { passTilt: -0.04, qbAcc: -1.5, turnoverMult: 0.8 },
    } as Record<string, { passTilt?: number; runBlock?: number; back?: number; passBlock?: number; qbAcc?: number; intMult?: number; turnoverMult?: number }>,
    defPlans: {
      Balanced: {},
      Blitz: { passRush: 2.5, coverage: -2 },
      'Stop the Run': { runDef: 2.5, coverage: -1.5 },
      Coverage: { coverage: 2.5, passRush: -2 },
    } as Record<string, { passRush?: number; coverage?: number; runDef?: number }>,
    blitzEdge: 8, // pass rush over pass protection before Blitz is suggested
    suggestEdge: 3, // matchup gap (rating points) before a plan other than Balanced is suggested
  },

  /** Hall of Fame (Phase 5). */
  legacy: {
    waitYears: 5, // full seasons after his last one before he's on the ballot (NFL rule)
    threshold: 85, // score needed to be voted in
    classMax: 5, // most inductees a year
    awardPoints: { MVP: 14, OPOY: 9, DPOY: 9, OROY: 2, DROY: 2, 'All-Pro': 5 } as Record<string, number>,
    ringPoints: 3,
    // Each season he plays, legacy points by his rank at his position (per starting slot, so the top 3 WRs rank like the top QB):
    // [rank per slot up to, points]. Ranks, not raw OVR, so the score holds up if ratings drift over many seasons.
    legacyRanks: [[1, 10], [2, 6], [4, 3], [7, 1]] as [number, number][],
    legacyMinGames: 6, // games he must play for the season to count
    // Real players' careers before 2026: (years pro - 1) x (2026 OVR - preOvr) x preWeight, at most preCap.
    preOvr: 80,
    preWeight: 0.7,
    preCap: 90,
    specialistMult: { K: 0.5, P: 0.5, LS: 0 } as Record<string, number>,
  },

  /** Breakout players (Phase 6): hidden gems, players outplaying their rating, generational prospects. */
  breakout: {
    gemChance: 0.03, // prospects with hidden extra ceiling nobody can see
    lateRoundGemMult: 1.5, // ...more often among prospects ranked outside the top 100
    existingGemShare: 0.6, // young players already in the league at the start: this share of gemChance
    gem: [8, 14] as [number, number], // hidden extra ceiling
    goatShare: 0.1, // of gems: the once-in-a-lifetime kind
    goatGem: [18, 24] as [number, number],
    generationalChance: 0.12, // per draft class: one visible generational prospect near the top
    generationalPot: [97, 99] as [number, number],
    generationalOvr: [76, 80] as [number, number],
    baseChance: 0.004, // any young player, per year
    gemChance1: 0.3, // a hidden gem, per year once he's in the league
    outplayChance: 0.12, // a starter in the top 10% of production at his position while rated outside the top third
    topProductionShare: 0.1,
    ratedOutsideShare: 0.33,
    minStarts: 6,
    minOvr: 60, // fringe players need a hidden gem to break out
    maxAge: 27,
    maxYearsPro: 6,
    jump: [5, 9] as [number, number], // OVR jump without a gem
    gemJumpShare: 0.7, // a gem jumps this share of its hidden ceiling right away
    extraCeiling: [2, 6] as [number, number],
    inSeasonShare: 0.35, // share of the year's chance spread over Weeks 6-15
    inSeasonWeeks: [6, 15] as [number, number],
  },

  /** Draft depth (Phase 6): medicals, interviews, trade-up calculator. */
  draftDepth: {
    medicalChance: 0.07, // prospects with a medical history (found at the combine)
    medicalInj: { 1: 8, 2: 18 } as Record<number, number>, // injury rating lost
    medicalPenalty: { 1: 1.5, 2: 4 } as Record<number, number>, // draft-value points teams take off once known
    interviews: 6, // formal interviews per draft class
    interviewProgress: 10, // scouting progress an interview adds
    tradeUpTarget: 1.05, // the calculator aims a little over chart value before asking the other team
  },

  /** Game management (Coaches screen) and coach tendencies. See src/data/coachTendencies.ts. */
  strategy: {
    // Average coach's go-for-it rate (2025-26 play-by-play, win probability 10-90%).
    // Rows: 4th and 1, 2, 3-4, 5-10. Columns: opponent's 40 and in, midfield (41-60), own side.
    goTable: [
      [0.88, 0.84, 0.36],
      [0.55, 0.47, 0.03],
      [0.3, 0.29, 0.03],
      [0.06, 0.07, 0.015],
    ] as number[][],
    oddsPower: 2.2, // aggressiveness acts on the odds: 1.24 (Dan Campbell) means ~24% more tries
    fourth: { 'Very conservative': 0.72, Conservative: 0.86, Balanced: 1, Aggressive: 1.15, 'Very aggressive': 1.3 } as Record<string, number>,
    twoPt: { Rarely: 0.03, 'By the chart': 0.088, Often: 0.17 } as Record<string, number>,
    rb: { 'Bell cow': 0.85, 'Lead back': 0.72, Committee: 0.58 } as Record<string, number>,
    rbShareScale: 0.7, // how far the coach's lead-back share moves the sim's HB1 carry share from the league average
    twoPtSuccess: 0.47,
    fourthDefBonus: 20,
    fourthGoalLineBonus: 12, // extra inside the 10: a compressed field (4th-and-goal converts less often)
    leadKickBy: 7, // leading by this much or more...
    leadKickMult: 0.5, // ...scales 4th-down aggressiveness // defense unit bonus on 4th-down tries (sells out): NFL conversion ~55%
    twoPtEarly: 0.6, // non-chart two-point tries: tendency x this (the chart adds the rest of the league's 8.8%)
    // Defensive line rotation: [unit bonus to pass rush and run defense, wear multiplier for DL].
    dl: { Light: [0.6, 1.3], Normal: [0, 1], Heavy: [-0.8, 0.7] } as Record<string, [number, number]>,
    tempo: { Slow: 1.12, Normal: 1, 'Hurry-up': 0.86 } as Record<string, number>, // seconds between snaps
    generated: { offLean: 0.06, fourthSd: 0.12, twoPtSd: 0.025, rbSd: 0.08 },
  },

  /** Automatic save backups taken before each Advance (Saves screen). */
  backups: { keep: 3 },

  /** Weekly storylines (Phase 6). */
  stories: {
    perWeek: 4, // headlines a week at most
    userBoost: 6, // stories about my team come first
    perfectFrom: 6, // "still perfect" from 6-0, every two wins
    winStreaks: [5, 7, 10, 13] as number[],
    lossStreaks: [5, 8, 11] as number[],
    hotSeatWeeks: [9, 16] as [number, number],
    hotSeatBehind: 2.5, // wins behind the owner's expected pace
    ownerImpatientBelow: 40,
    contractYearWeek: 9,
    reactionOvr: 80, // traded players this good react in the news
    benchOvr: 78, // my healthy starters this good complain when benched
    benchMorale: { 'Team Player': 0, Leader: 2, Steady: 4, Competitor: 6, Mercenary: 6, Diva: 12 } as Record<string, number>,
  },

  /** Rivalries (Phase 6): heat from real history, division games and big games in this league. */
  rivalry: {
    divisionHeat: 2, // every division pair, forever
    seedHeat: { 1: 3, 2: 5, 3: 8 } as Record<number, number>, // real rivalries by intensity
    classicShare: 0.45, // classic (past) rivalries start at this share of their heat
    classicFloor: 1.5, // ...and are never forgotten
    currentFloor: 1.5, // current rivalries cool toward this (still remembered) unless the teams keep meeting
    levels: [1.5, 4, 7] as number[], // heat for rivalry, heated, fierce
    playoffHeat: { 'Wild Card': 1.5, Divisional: 2, Conference: 3, 'Super Bowl': 4 } as Record<string, number>,
    closeGameHeat: 0.3, // regular-season game decided by 3 or fewer, or in overtime
    coolPerYear: 0.2, // share of heat above the floor lost each year
    maxHeat: 12,
    maxMoments: 6,
    noisePerLevel: 0.12, // "throw out the records": game-to-game form swings more in rivalry games
    approvalPerWin: 1, // owner and fans: wins over heated or fierce rivals
    approvalPerLoss: 0.5,
    approvalCap: 3,
  },

  injury: {
    // desc, min weeks, max weeks, relative frequency. Most NFL time-loss injuries cost 1-2 games;
    // game ACL/Achilles tears run about 1-1.5 per team a season.
    types: [
      ['Ankle sprain', 1, 2, 22], ['Hamstring strain', 1, 3, 17], ['Concussion', 1, 2, 10], ['Knee sprain', 1, 3, 10],
      ['Shoulder sprain', 1, 2, 9], ['Rib injury', 1, 2, 7], ['High ankle sprain', 2, 5, 7], ['Broken hand', 2, 4, 4],
      ['MCL tear', 3, 7, 4], ['Broken leg', 8, 14, 1.5], ['ACL tear', 18, 18, 2.5], ['Achilles tear', 18, 18, 1.2],
    ] as [string, number, number, number][],
    irMinWeeks: 4, // injury must keep him out at least this long to go on IR
    irMinGames: 4, // weeks he must stay on IR before returning
    rangeSpread: 0.35, // shown recovery range around the true length
    wearPerGame: { QB: 4, HB: 9, FB: 6, WR: 5, TE: 6, OL: 6, DL: 7, LB: 7, DB: 5, ST: 1 } as Record<string, number>,
    wearRecovery: 3, // per week
    byeRecovery: 10,
    restRecovery: 4, // extra per week with the Rest training focus
    wearInjury: 0.9, // injury chance multiplier at 100 wear: 1 + this
    wearSpeed: 6, // SPD/ACC/AGI lost at 100 wear
  },
};

export function capForSeason(season: number): number {
  const years = season - CONFIG.startSeason;
  return Math.round((CONFIG.cap.base2026 * Math.pow(1 + CONFIG.cap.growthRate, years)) / 100) * 100;
}
