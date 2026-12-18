import { ATTRS, ATTR_INDEX, type Attr, type Pos } from './types';

type Weights = Partial<Record<Attr, number>>;

/** Overall = weighted average of these attributes for the position. */
export const OVR_WEIGHTS: Record<Pos, Weights> = {
  QB: { THP: 3, SAC: 2.5, MAC: 3, DAC: 2, AWR: 3, TUP: 2, PAC: 1, RUN: 1, SPD: 0.5 },
  HB: { SPD: 2, ACC: 2, AGI: 1.5, CAR: 1.5, BCV: 2, TRK: 1, ELU: 1.5, JKM: 1, SPM: 0.7, AWR: 1, CTH: 0.7, STR: 0.5 },
  FB: { RBK: 2, IBL: 1.5, STR: 1.5, CAR: 1, TRK: 1, AWR: 1, CTH: 0.8, SPD: 0.5 },
  WR: { SPD: 2.5, ACC: 1, AGI: 1, CTH: 2.5, CIT: 1.5, SPC: 1, SRR: 1.5, MRR: 1.5, DRR: 1.5, RLS: 1, AWR: 1, JMP: 0.5 },
  TE: { CTH: 2, CIT: 1, SRR: 1, MRR: 1, RBK: 1.5, PBK: 0.7, STR: 1, SPD: 1.2, AWR: 1, SPC: 0.5 },
  LT: { PBK: 3, RBK: 2, STR: 2, AWR: 1, IBL: 1, AGI: 0.5 },
  RT: { PBK: 3, RBK: 2, STR: 2, AWR: 1, IBL: 1, AGI: 0.5 },
  LG: { RBK: 3, PBK: 2, STR: 2, AWR: 1, IBL: 1 },
  RG: { RBK: 3, PBK: 2, STR: 2, AWR: 1, IBL: 1 },
  C: { RBK: 2.5, PBK: 2.5, STR: 1.5, AWR: 1.5, IBL: 1 },
  LE: { PMV: 2, FMV: 2.5, SPD: 1.5, ACC: 1, STR: 1, BSH: 1.5, TAK: 1, PUR: 1, PRC: 1, AWR: 0.5 },
  RE: { PMV: 2, FMV: 2.5, SPD: 1.5, ACC: 1, STR: 1, BSH: 1.5, TAK: 1, PUR: 1, PRC: 1, AWR: 0.5 },
  DT: { STR: 2.5, BSH: 2.5, PMV: 2.5, FMV: 1, TAK: 1, PRC: 1, PUR: 0.5, AWR: 0.7 },
  LOLB: { SPD: 1.5, TAK: 2, PUR: 2, PRC: 1.5, ZCV: 1.5, MCV: 0.7, BSH: 1, HTP: 1, AWR: 1, FMV: 0.5 },
  ROLB: { SPD: 1.5, TAK: 2, PUR: 2, PRC: 1.5, ZCV: 1.5, MCV: 0.7, BSH: 1, HTP: 1, AWR: 1, FMV: 0.5 },
  MLB: { TAK: 2.5, PUR: 2, PRC: 2, BSH: 1.5, ZCV: 1.2, HTP: 1, AWR: 1.5, SPD: 1 },
  CB: { SPD: 2.5, MCV: 2.5, ZCV: 2, PRS: 1.5, AGI: 1, ACC: 1, PRC: 1, AWR: 1, JMP: 0.7, CTH: 0.5, TAK: 0.5 },
  FS: { SPD: 2, ZCV: 2.5, MCV: 1.2, PRC: 2, PUR: 1, TAK: 1, AWR: 1.5, CTH: 0.5, HTP: 0.5 },
  SS: { SPD: 1.5, ZCV: 2, MCV: 1, PRC: 1.5, PUR: 1.2, TAK: 1.5, HTP: 1.5, AWR: 1.5, BSH: 0.5 },
  K: { KPW: 3, KAC: 3, AWR: 0.3 },
  P: { KPW: 3, KAC: 3, AWR: 0.3 },
  LS: { AWR: 2, STR: 1, PBK: 1 },
};

/** Archetypes: attributes pushed up (+) for that style; the rest of the weighted set is nudged down. */
export const ARCHETYPES: Record<Pos, Record<string, Attr[]>> = {
  QB: { 'Field General': ['AWR', 'SAC', 'MAC'], 'Strong Arm': ['THP', 'DAC'], Improviser: ['TUP', 'RUN', 'AGI'], Scrambler: ['SPD', 'ACC', 'RUN'] },
  HB: { 'Power Back': ['TRK', 'STR', 'BCV'], 'Elusive Back': ['ELU', 'JKM', 'SPM'], 'Receiving Back': ['CTH', 'SRR', 'AGI'] },
  FB: { Blocking: ['RBK', 'IBL', 'STR'], Utility: ['CTH', 'CAR', 'SPD'] },
  WR: { 'Deep Threat': ['SPD', 'DRR', 'SPC'], Slot: ['AGI', 'SRR', 'CIT'], Physical: ['STR', 'CIT', 'RLS', 'JMP'], Playmaker: ['ELU', 'MRR', 'ACC'] },
  TE: { 'Vertical Threat': ['SPD', 'CTH', 'MRR'], Blocking: ['RBK', 'PBK', 'STR'], Possession: ['CIT', 'SRR', 'AWR'] },
  LT: { 'Pass Protector': ['PBK', 'AGI'], Power: ['STR', 'RBK'], Agile: ['AGI', 'IBL'] },
  RT: { 'Pass Protector': ['PBK', 'AGI'], Power: ['STR', 'RBK'], Agile: ['AGI', 'IBL'] },
  LG: { 'Pass Protector': ['PBK', 'AWR'], Power: ['STR', 'RBK'], Agile: ['AGI', 'IBL'] },
  RG: { 'Pass Protector': ['PBK', 'AWR'], Power: ['STR', 'RBK'], Agile: ['AGI', 'IBL'] },
  C: { 'Pass Protector': ['PBK', 'AWR'], Power: ['STR', 'RBK'], Agile: ['AGI', 'IBL'] },
  LE: { 'Speed Rusher': ['SPD', 'FMV', 'ACC'], 'Power Rusher': ['STR', 'PMV'], 'Run Stopper': ['BSH', 'TAK'] },
  RE: { 'Speed Rusher': ['SPD', 'FMV', 'ACC'], 'Power Rusher': ['STR', 'PMV'], 'Run Stopper': ['BSH', 'TAK'] },
  DT: { 'Power Rusher': ['PMV', 'STR'], 'Speed Rusher': ['FMV', 'ACC'], 'Run Stopper': ['BSH', 'TAK'] },
  LOLB: { 'Run Stopper': ['BSH', 'TAK', 'HTP'], 'Pass Coverage': ['ZCV', 'MCV', 'SPD'], 'Pass Rusher': ['FMV', 'PMV', 'ACC'] },
  ROLB: { 'Run Stopper': ['BSH', 'TAK', 'HTP'], 'Pass Coverage': ['ZCV', 'MCV', 'SPD'], 'Pass Rusher': ['FMV', 'PMV', 'ACC'] },
  MLB: { Field: ['AWR', 'PRC', 'ZCV'], 'Run Stopper': ['BSH', 'TAK', 'HTP'], 'Pass Coverage': ['ZCV', 'SPD', 'MCV'] },
  CB: { 'Man to Man': ['MCV', 'PRS'], Zone: ['ZCV', 'PRC'], Slot: ['AGI', 'ZCV', 'ACC'] },
  FS: { Zone: ['ZCV', 'PRC'], Hybrid: ['TAK', 'MCV'], 'Run Support': ['HTP', 'PUR', 'BSH'] },
  SS: { Zone: ['ZCV', 'PRC'], Hybrid: ['TAK', 'MCV'], 'Run Support': ['HTP', 'PUR', 'BSH'] },
  K: { Accurate: ['KAC'], Power: ['KPW'] },
  P: { Accurate: ['KAC'], Power: ['KPW'] },
  LS: { Snapper: ['AWR'], Blocker: ['PBK', 'STR'] },
};

const WEIGHT_ENTRIES: Record<Pos, [number, number][]> = Object.fromEntries(
  Object.entries(OVR_WEIGHTS).map(([pos, w]) => [pos, Object.entries(w).map(([a, v]) => [ATTR_INDEX[a as Attr], v as number])]),
) as Record<Pos, [number, number][]>;

export function computeOvr(pos: Pos, attrs: number[]): number {
  let sum = 0;
  let wsum = 0;
  for (const [i, w] of WEIGHT_ENTRIES[pos]) {
    sum += attrs[i] * w;
    wsum += w;
  }
  // Stretch around 70 so elite players separate the way Madden overalls do.
  const raw = sum / wsum;
  return clampRating(Math.round(70 + (raw - 70) * 1.15));
}

export function clampRating(v: number): number {
  return Math.max(0, Math.min(99, Math.round(v)));
}

export function weightedAttrIndices(pos: Pos): number[] {
  return WEIGHT_ENTRIES[pos].map(([i]) => i);
}

export function attr(attrs: number[], a: Attr): number {
  return attrs[ATTR_INDEX[a]];
}

export { ATTRS };
