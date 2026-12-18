// 2026 head coaches (after the 2026 hiring cycle). APPROXIMATE: archetypes, levels, abilities
// and ages are estimates for the game, not official. Coordinators are generated.
// [team, first, last, archetype, level, age, abilities, career W, L, playoff wins, titles, first season with the team]
export type CoachSeed = [string, string, string, 'O' | 'D' | 'W', number, number, string[], number, number, number, number, number];

export const HEAD_COACHES: CoachSeed[] = [
  ['ARI', 'Mike', 'LaFleur', 'O', 4, 39, ['Ground Game'], 0, 0, 0, 0, 2026],
  ['ATL', 'Kevin', 'Stefanski', 'O', 6, 44, ['Ground Game', 'Trench Master'], 45, 56, 1, 0, 2026],
  ['BAL', 'Jesse', 'Minter', 'D', 5, 43, ['Ball Hawk'], 0, 0, 0, 0, 2026],
  ['BUF', 'Joe', 'Brady', 'O', 5, 37, ['QB Whisperer'], 0, 0, 0, 0, 2026],
  ['CAR', 'Dave', 'Canales', 'O', 4, 45, ['QB Whisperer'], 13, 21, 0, 0, 2024],
  ['CHI', 'Ben', 'Johnson', 'O', 7, 40, ['Air Raid', 'QB Whisperer'], 11, 6, 1, 0, 2025],
  ['CIN', 'Zac', 'Taylor', 'O', 5, 43, ['Air Raid'], 52, 64, 5, 0, 2019],
  ['CLE', 'Todd', 'Monken', 'O', 5, 60, ['Air Raid'], 0, 0, 0, 0, 2026],
  ['DAL', 'Brian', 'Schottenheimer', 'O', 4, 52, ['Air Raid'], 7, 9, 0, 0, 2025],
  ['DEN', 'Sean', 'Payton', 'O', 8, 62, ['QB Whisperer', 'Air Raid'], 189, 112, 11, 1, 2023],
  ['DET', 'Dan', 'Campbell', 'W', 8, 50, ["Players' Coach", 'Trench Master'], 54, 47, 3, 0, 2021],
  ['GB', 'Matt', 'LaFleur', 'O', 7, 46, ['QB Whisperer', 'Youth Movement'], 76, 40, 4, 0, 2019],
  ['HOU', 'DeMeco', 'Ryans', 'D', 6, 42, ['Pass Rush Guru'], 32, 19, 2, 0, 2023],
  ['IND', 'Shane', 'Steichen', 'O', 5, 41, ['QB Whisperer'], 25, 26, 0, 0, 2023],
  ['JAX', 'Liam', 'Coen', 'O', 5, 40, ['Air Raid'], 13, 4, 0, 0, 2025],
  ['KC', 'Andy', 'Reid', 'O', 10, 68, ['QB Whisperer', 'Air Raid', "Players' Coach"], 296, 165, 28, 3, 2013],
  ['LV', 'Klint', 'Kubiak', 'O', 5, 39, ['Ground Game'], 0, 0, 0, 0, 2026],
  ['LAC', 'Jim', 'Harbaugh', 'W', 8, 62, ['Trench Master', 'Run Stuffer'], 70, 33, 5, 0, 2024],
  ['LAR', 'Sean', 'McVay', 'O', 9, 40, ['Air Raid', 'Talent Evaluator'], 92, 58, 9, 1, 2017],
  ['MIA', 'Jeff', 'Hafley', 'D', 4, 47, ['Ball Hawk'], 0, 0, 0, 0, 2026],
  ['MIN', 'Kevin', "O'Connell", 'O', 7, 41, ['QB Whisperer', 'Air Raid'], 52, 32, 0, 0, 2022],
  ['NE', 'Mike', 'Vrabel', 'W', 8, 51, ["Players' Coach", 'Pass Rush Guru'], 70, 47, 5, 0, 2025],
  ['NO', 'Kellen', 'Moore', 'O', 4, 38, ['Air Raid'], 6, 11, 0, 0, 2025],
  ['NYG', 'John', 'Harbaugh', 'W', 9, 64, ['Iron Man', 'Talent Evaluator'], 180, 113, 13, 1, 2026],
  ['NYJ', 'Aaron', 'Glenn', 'D', 4, 54, ['Ball Hawk'], 4, 13, 0, 0, 2025],
  ['PHI', 'Nick', 'Sirianni', 'W', 7, 45, ["Players' Coach", 'Trench Master'], 59, 26, 7, 1, 2021],
  ['PIT', 'Mike', 'McCarthy', 'O', 7, 63, ['QB Whisperer'], 174, 112, 11, 1, 2026],
  ['SF', 'Kyle', 'Shanahan', 'O', 9, 46, ['Ground Game', 'Air Raid'], 92, 75, 9, 0, 2017],
  ['SEA', 'Mike', 'Macdonald', 'D', 8, 39, ['Pass Rush Guru', 'Ball Hawk'], 24, 10, 3, 1, 2024],
  ['TB', 'Todd', 'Bowles', 'D', 6, 62, ['Pass Rush Guru'], 76, 80, 2, 0, 2022],
  ['TEN', 'Robert', 'Saleh', 'D', 6, 47, ['Run Stuffer', 'Pass Rush Guru'], 18, 27, 0, 0, 2026],
  ['WAS', 'Dan', 'Quinn', 'D', 7, 55, ["Players' Coach", 'Pass Rush Guru'], 93, 80, 6, 0, 2024],
];
