import { ATTRS, ATTR_INDEX, DEV_TRAITS, PERSONALITIES, type Attr, type DevTrait, type Personality, type Player, type Pos } from './types';
import { ARCHETYPES, computeOvr, OVR_WEIGHTS, clampRating } from './ratings';
import { JERSEY_RANGES } from './positions';
import { initialPotential } from './progression';
import { FIRST_NAMES, LAST_NAMES } from '../data/names';
import type { Rng } from './rng';
import { CONFIG } from '../config';

// Typical physical profile (SPD ACC AGI COD STR JMP) for a 70-overall player at each position.
const PHYSICAL: Record<Pos, [number, number, number, number, number, number]> = {
  QB: [74, 78, 74, 72, 62, 70], HB: [88, 88, 86, 84, 66, 82], FB: [74, 78, 70, 66, 78, 68],
  WR: [89, 88, 86, 84, 58, 85], TE: [80, 81, 74, 70, 74, 76],
  LT: [60, 70, 62, 56, 88, 58], LG: [56, 68, 58, 52, 90, 54], C: [56, 68, 60, 54, 88, 54], RG: [56, 68, 58, 52, 90, 54], RT: [58, 70, 60, 54, 89, 56],
  LE: [82, 84, 76, 72, 80, 76], RE: [82, 84, 76, 72, 80, 76], DT: [64, 76, 62, 58, 92, 62],
  LOLB: [84, 85, 78, 76, 72, 78], MLB: [80, 82, 74, 72, 74, 74], ROLB: [84, 85, 78, 76, 72, 78],
  CB: [91, 90, 88, 88, 56, 87], FS: [88, 88, 82, 80, 64, 84], SS: [87, 87, 80, 78, 68, 84],
  K: [55, 60, 52, 50, 52, 50], P: [55, 60, 52, 50, 52, 50], LS: [50, 60, 50, 46, 80, 48],
};

// Skills a position uses but that do not count toward its overall.
const SECONDARY: Partial<Record<Pos, Attr[]>> = {
  QB: ['CAR', 'BCV', 'ELU', 'JKM'],
  HB: ['CIT', 'SRR', 'MRR', 'SPC', 'PBK', 'RLS'],
  FB: ['BCV', 'PBK', 'SRR'],
  WR: ['CAR', 'BCV', 'ELU', 'JKM', 'SPM', 'RET'],
  TE: ['CAR', 'BCV', 'TRK', 'IBL', 'DRR', 'RLS'],
  CB: ['RET', 'HTP', 'PUR', 'BSH'],
  FS: ['RET', 'PRS', 'BSH'],
  SS: ['PRS', 'PMV', 'FMV'],
  LOLB: ['PMV', 'PRS'],
  ROLB: ['PMV', 'PRS'],
  MLB: ['PMV', 'FMV', 'MCV'],
  LE: ['HTP'],
  RE: ['HTP'],
  DT: ['HTP'],
};

const PHYS_ATTRS: Attr[] = ['SPD', 'ACC', 'AGI', 'COD', 'STR', 'JMP'];

export interface GenOptions {
  pos: Pos;
  ovr: number;
  age: number;
  archetype?: string;
  dev?: DevTrait;
  first?: string;
  last?: string;
  yearsPro?: number;
  /** Fixed attribute values (e.g. a seeded QB's real speed). The rest is tuned to hit the overall. */
  physical?: Partial<Record<Attr, number>>;
}

/** Physical shifts by archetype (mainly QB run style). */
const ARCHETYPE_PHYSICAL: Partial<Record<Pos, Record<string, Partial<Record<Attr, number>>>>> = {
  QB: {
    Scrambler: { SPD: 13, ACC: 11, AGI: 9, BCV: 12, ELU: 10 },
    Improviser: { SPD: 6, ACC: 5, AGI: 5, BCV: 6, TRK: 6 },
    'Field General': { SPD: -5, ACC: -3, AGI: -2 },
    'Strong Arm': { SPD: -3, ACC: -2, AGI: -3 },
  },
};

export function randomName(rng: Rng): [string, string] {
  return [rng.pick(FIRST_NAMES), rng.pick(LAST_NAMES)];
}

export function generateAttrs(rng: Rng, pos: Pos, target: number, archetype: string, fixed: Partial<Record<Attr, number>> = {}): number[] {
  const a = new Array(ATTRS.length).fill(0).map(() => rng.int(18, 45));
  const shift = (target - 70) * 0.35;
  PHYSICAL[pos].forEach((v, i) => {
    a[ATTR_INDEX[PHYS_ATTRS[i]]] = clampRating(v + shift + rng.normal(0, 3.5));
  });
  for (const g of ['AWR', 'STA', 'INJ', 'TGH'] as Attr[]) a[ATTR_INDEX[g]] = clampRating(rng.normal(80, 7));
  a[ATTR_INDEX.AWR] = clampRating(target + rng.normal(-2, 5));
  for (const s of SECONDARY[pos] ?? []) a[ATTR_INDEX[s]] = clampRating(target - 18 + rng.normal(0, 8));

  for (const [k, v] of Object.entries(ARCHETYPE_PHYSICAL[pos]?.[archetype] ?? {})) a[ATTR_INDEX[k as Attr]] = clampRating(a[ATTR_INDEX[k as Attr]] + (v as number));
  const boosted = new Set(ARCHETYPES[pos][archetype] ?? []);
  const weighted = Object.keys(OVR_WEIGHTS[pos]) as Attr[];
  for (const w of weighted) {
    const base = PHYS_ATTRS.includes(w) ? a[ATTR_INDEX[w]] : target + rng.normal(0, 4);
    a[ATTR_INDEX[w]] = clampRating(base + (boosted.has(w) ? 5 : -2));
  }

  for (const [k, v] of Object.entries(fixed)) a[ATTR_INDEX[k as Attr]] = clampRating(v as number);
  // Nudge the weighted attributes (except fixed ones) until the formula lands on the target overall.
  const adjustable = weighted.filter((w) => !(w in fixed));
  for (let iter = 0; iter < 8; iter++) {
    const diff = target - computeOvr(pos, a);
    if (diff === 0) break;
    for (const w of adjustable) a[ATTR_INDEX[w]] = clampRating(a[ATTR_INDEX[w]] + diff / 1.15);
  }
  for (let i = 0; i < a.length; i++) a[i] = Math.max(12, a[i]);
  return a;
}

export function randomDev(rng: Rng, ovr: number, age: number): DevTrait {
  const youth = age <= 25 ? 1.5 : age <= 28 ? 1 : 0.6;
  const quality = Math.max(0, ovr - 65) / 30;
  const r = rng.next();
  const x = 0.015 * youth * quality * 3;
  const ss = 0.06 * youth * quality * 2;
  const st = 0.18 * youth * (0.4 + quality);
  if (r < x) return 'X-Factor';
  if (r < x + ss) return 'Superstar';
  if (r < x + ss + st) return 'Star';
  return 'Normal';
}

export function createPlayer(rng: Rng, id: number, opts: GenOptions): Player {
  const archetypes = Object.keys(ARCHETYPES[opts.pos]);
  const archetype = opts.archetype && archetypes.includes(opts.archetype) ? opts.archetype : rng.pick(archetypes);
  const attrs = generateAttrs(rng, opts.pos, opts.ovr, archetype, opts.physical);
  const [first, last] = opts.first && opts.last ? [opts.first, opts.last] : randomName(rng);
  const ovr = computeOvr(opts.pos, attrs);
  const dev = opts.dev ?? randomDev(rng, opts.ovr, opts.age);
  const [jlo, jhi] = JERSEY_RANGES[opts.pos];
  return {
    id,
    first,
    last,
    pos: opts.pos,
    archetype,
    age: opts.age,
    yearsPro: opts.yearsPro ?? Math.max(0, opts.age - rng.int(21, 23)),
    jersey: rng.int(jlo, jhi),
    attrs,
    ovr,
    pot: initialPotential(rng, ovr, opts.age, dev),
    potNoise: Math.max(-2, Math.min(2, rng.normal(0, 1))),
    dev,
    personality: pickPersonality(rng, opts.age),
    morale: 70 + rng.int(0, 20),
    teamId: null,
    contract: null,
    injury: null,
    stats: {},
    real: false,
  };
}

/** Rough overall for a generated depth player given his slot on the depth chart (0 = starter). */
/** Overall for a generated depth player given his depth slot (0 = starter) and his team's quality shift. */
export function depthSlotOvr(rng: Rng, slot: number, starters: number, teamShift = 0): number {
  const c = CONFIG.seed;
  const starter = slot < starters;
  const mean = starter ? c.fillerStarterMean + teamShift : slot === starters ? c.fillerBackupMean + teamShift * 0.6 : c.fillerDeepMean + teamShift * 0.4;
  return Math.round(Math.max(45, Math.min(86, rng.normal(mean, starter ? 4 : 4))));
}

export function rookieAge(rng: Rng): number {
  return rng.weighted([21, 22, 23, 24], [0.25, 0.45, 0.25, 0.05]);
}

export { DEV_TRAITS };

/** Weighted personality: mostly Team Players and Steady pros; veterans lean Leader. */
export function pickPersonality(rng: Rng, age: number): Personality {
  const w = { ...CONFIG.morale.personalityWeights };
  if (age >= 29) w.Leader *= 2;
  const total = PERSONALITIES.reduce((s, p) => s + (w[p] ?? 0), 0);
  let r = rng.next() * total;
  for (const p of PERSONALITIES) {
    r -= w[p] ?? 0;
    if (r < 0) return p;
  }
  return 'Steady';
}
