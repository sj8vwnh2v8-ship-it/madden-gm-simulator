// Every tuning number lives here. Money is stored in thousands of dollars ($K).

export const CONFIG = {
  startSeason: 2026,
  saveVersion: 3,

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

  sim: {
    randomness: 1.0, // multiplier on noise; settings can change it
    // Scales every rating-difference effect. Tuned so a ~6-point starter OVR edge wins ~70%.
    ratingImpact: 0.5,
    passRateBase: 0.56,
    sackBase: 0.054,
    sackPerRushDiff: 0.0035,
    compBase: { short: 0.75, mid: 0.555, deep: 0.355 },
    compPerQbAcc: 0.006,
    compPerRecv: 0.004,
    compPerCoverage: 0.006,
    intBase: 0.023,
    runMeanBase: 4.75,
    runPerBlockDiff: 0.07,
    runPerBackDiff: 0.09,
    rb1CarryShare: 0.56,
    assistChance: 0.22,
    redZoneRunPenalty: 0.5,
    redZoneCompPenalty: 0.05,
    runSd: 2.8,
    breakawayChance: 0.055,
    breakawayMean: 13,
    fumbleRun: 0.009,
    fumbleCatch: 0.004,
    injuryPerPlay: 0.022,
    // QB rushing. mobility = (SPD+ACC+AGI)/3 mapped to 0..1 between these bounds.
    qbMobilityFloor: 72,
    qbMobilityRange: 24,
    // Share of team run calls that are designed QB runs, at full mobility, by archetype.
    qbDesignedRun: { Scrambler: 0.14, Improviser: 0.23, 'Field General': 0.02, 'Strong Arm': 0.03 } as Record<string, number>,
    // Scramble chance per dropback: base + archetype rate x mobility.
    scrambleBase: 0.018,
    qbScramble: { Scrambler: 0.085, Improviser: 0.15, 'Field General': 0.025, 'Strong Arm': 0.03 } as Record<string, number>,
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
    speed: 1.0,
    // Age at which each position stops improving; decline starts two seasons later.
    peakAge: {
      QB: 30, HB: 25, FB: 27, WR: 27, TE: 28, LT: 29, LG: 29, C: 29, RG: 29, RT: 29,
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
    declineBase: 1.0,
    declinePerYear: 1.3,
    devDeclineRelief: { Normal: 0, Star: 0.3, Superstar: 0.6, 'X-Factor': 0.8 } as Record<string, number>,
    youngNoise: 1.8,
    oldNoise: 1.6,
    potRevisionSd: 1.5,
    // New players: [max age, mean headroom, sd] above current OVR, plus a dev-trait bonus.
    headroomByAge: [[22, 13, 6], [23, 11, 5], [24, 7, 4.5], [25, 5, 4], [26, 3.5, 3], [27, 2, 2], [28, 1, 1.5]] as [number, number, number][],
    devHeadroom: { Normal: 0, Star: 3, Superstar: 6, 'X-Factor': 8 } as Record<string, number>,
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
};

export function capForSeason(season: number): number {
  const years = season - CONFIG.startSeason;
  return Math.round((CONFIG.cap.base2026 * Math.pow(1 + CONFIG.cap.growthRate, years)) / 100) * 100;
}
