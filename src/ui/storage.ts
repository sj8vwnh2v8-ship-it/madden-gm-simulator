import { migrateLeague } from '../engine/migrate';
import { get, set, del } from 'idb-keyval';
import type { League } from '../engine/types';
import { CONFIG } from '../config';

export interface SaveMeta {
  slot: string;
  name: string;
  teamId: number;
  season: number;
  phase: string;
  week: number;
  savedAt: number;
}

const INDEX_KEY = 'saves:index';
const LAST_KEY = 'saves:last';
const slotKey = (slot: string) => `save:${slot}`;

export async function listSaves(): Promise<SaveMeta[]> {
  return ((await get<SaveMeta[]>(INDEX_KEY)) ?? []).sort((a, b) => b.savedAt - a.savedAt);
}

export async function writeSave(slot: string, league: League): Promise<void> {
  await set(slotKey(slot), JSON.stringify(league));
  const index = (await get<SaveMeta[]>(INDEX_KEY)) ?? [];
  const meta: SaveMeta = { slot, name: league.name, teamId: league.userTeamId, season: league.season, phase: league.phase, week: league.week, savedAt: Date.now() };
  await set(INDEX_KEY, [meta, ...index.filter((m) => m.slot !== slot)]);
  await set(LAST_KEY, slot);
}

export async function readSave(slot: string): Promise<League | null> {
  const raw = await get<string>(slotKey(slot));
  return raw ? parseLeague(raw) : null;
}

export async function deleteSave(slot: string): Promise<void> {
  await del(slotKey(slot));
  await del(backupKey(slot));
  const index = (await get<SaveMeta[]>(INDEX_KEY)) ?? [];
  await set(INDEX_KEY, index.filter((m) => m.slot !== slot));
}

export async function lastSlot(): Promise<string | undefined> {
  return get<string>(LAST_KEY);
}

export function newSlotId(): string {
  return `${Date.now().toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`;
}

/** Parses and sanity-checks a save file (used for imports too). */
export function parseLeague(raw: string): League {
  const data = JSON.parse(raw) as League;
  if (!data || typeof data !== 'object' || !Array.isArray(data.teams) || !data.players || !Array.isArray(data.games) || !Array.isArray(data.rng))
    throw new Error('This file is not a GM Simulator save.');
  if (data.version > CONFIG.saveVersion) throw new Error('This save comes from a newer version of the app.');
  return migrateLeague(data);
}

export function exportFileName(league: League): string {
  const team = league.teams[league.userTeamId];
  return `gm-sim-${team.abbr}-${league.season}-${league.phase}.json`;
}

export function downloadJson(filename: string, text: string) {
  downloadText(filename, text, 'application/json');
}

export function downloadText(filename: string, text: string, type = 'text/csv') {
  const blob = new Blob([text], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Automatic backups taken before each Advance: the last few per save slot. */
export interface Backup {
  savedAt: number;
  season: number;
  phase: string;
  week: number;
  raw: string;
}

const backupKey = (slot: string) => `backup:${slot}`;

/** Takes the snapshot now (before the league changes) and stores it in the background. */
export async function writeBackup(slot: string, league: League): Promise<void> {
  const b: Backup = { savedAt: Date.now(), season: league.season, phase: league.phase, week: league.week, raw: JSON.stringify(league) };
  const list = (await get<Backup[]>(backupKey(slot))) ?? [];
  await set(backupKey(slot), [b, ...list].slice(0, CONFIG.backups.keep));
}

export async function listBackups(slot: string): Promise<Backup[]> {
  return (await get<Backup[]>(backupKey(slot))) ?? [];
}
