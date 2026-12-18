// Every tuning number lives here. Money is stored in thousands of dollars ($K).

export const CONFIG = {
  startSeason: 2026,
  saveVersion: 1,

  cap: {
    base2026: 301_200, // $301.2M
    growthRate: 0.06,
    // Minimum salary by accrued seasons (0, 1, 2, 3, 4-6, 7+), approximate 2026 CBA scale.
    minSalaryByYears: [885, 1_010, 1_085, 1_160, 1_250, 1_415],
    maxBonusProrationYears: 5,
    seedPayrollTarget: 0.95, // seeded teams start at <= 95% of the cap
    seedPayrollFloor: 0.86, // ...and at least 86%
  },

  roster: {
    maxActive: 53,
    minToPlay: 46,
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
    ratingImpact: 0.34,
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
    runPerBackDiff: 0.04,
    runSd: 2.8,
    breakawayChance: 0.055,
    breakawayMean: 13,
    fumbleRun: 0.009,
    fumbleCatch: 0.004,
    injuryPerPlay: 0.022,
    scrambleChance: 0.035,
    secondsPerRun: 36,
    secondsPerPassComplete: 31,
    secondsPerIncomplete: 6,
    secondsHurryUp: 16,
    kickoffTouchbackRate: 0.55,
  },

  progression: {
    speed: 1.0,
    // Age at which each position group stops improving and starts to decline.
    peakAge: {
      QB: 31, HB: 26, FB: 28, WR: 28, TE: 29, LT: 30, LG: 30, C: 30, RG: 30, RT: 30,
      LE: 29, RE: 29, DT: 29, LOLB: 28, MLB: 28, ROLB: 28, CB: 28, FS: 29, SS: 29, K: 34, P: 34, LS: 34,
    } as Record<string, number>,
    devBonus: { Normal: 0, Star: 1.5, Superstar: 3, 'X-Factor': 4 } as Record<string, number>,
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

  rookies: {
    ovrMean: 58,
    ovrSd: 7,
  },
};

export function capForSeason(season: number): number {
  const years = season - CONFIG.startSeason;
  return Math.round((CONFIG.cap.base2026 * Math.pow(1 + CONFIG.cap.growthRate, years)) / 100) * 100;
}
