// Fake ESPN-shaped data so the site can be previewed without league access (?demo=1).
const DEMO_START = 15;
const DEMO_CURRENT = 16;

const TEAM_NAMES = [
  ['Gridiron Ghosts', 'GG'], ['Hail Mary Heroes', 'HMH'], ['Fumble Kings', 'FK'], ['Blitz Brigade', 'BB'],
  ['Red Zone Rebels', 'RZR'], ['End Zone Envy', 'EZE'], ['Pigskin Pirates', 'PP'], ['Touchdown Tacos', 'TT'],
  ['Sack Masters', 'SM'], ['Waiver Wire Wizards', 'WWW'],
];
const OWNERS = ['Sarah', 'Alex', 'Jordan', 'Taylor', 'Morgan', 'Casey', 'Riley', 'Jamie', 'Drew', 'Quinn'];

// [name, positionId, proTeamId]
const POOL = [
  ['Josh Allen', 1, 2], ['Lamar Jackson', 1, 33], ['Jalen Hurts', 1, 21], ['Patrick Mahomes', 1, 12], ['Joe Burrow', 1, 4],
  ['Jayden Daniels', 1, 28], ['C.J. Stroud', 1, 34], ['Brock Purdy', 1, 25], ['Jared Goff', 1, 8], ['Kyler Murray', 1, 22],
  ['Bijan Robinson', 2, 1], ['Saquon Barkley', 2, 21], ['Jahmyr Gibbs', 2, 8], ['Derrick Henry', 2, 33], ['Breece Hall', 2, 20],
  ['Christian McCaffrey', 2, 25], ['Jonathan Taylor', 2, 11], ['De\'Von Achane', 2, 15], ['Kyren Williams', 2, 14], ['Josh Jacobs', 2, 9],
  ['James Cook', 2, 2], ['Kenneth Walker III', 2, 26], ['Chase Brown', 2, 4], ['Bucky Irving', 2, 27], ['Alvin Kamara', 2, 18],
  ['Joe Mixon', 2, 34], ['Aaron Jones', 2, 16], ['Tony Pollard', 2, 10], ['David Montgomery', 2, 8], ['Rhamondre Stevenson', 2, 17],
  ['Ja\'Marr Chase', 3, 4], ['Justin Jefferson', 3, 16], ['CeeDee Lamb', 3, 6], ['Amon-Ra St. Brown', 3, 8], ['Puka Nacua', 3, 14],
  ['Malik Nabers', 3, 19], ['A.J. Brown', 3, 21], ['Nico Collins', 3, 34], ['Brian Thomas Jr.', 3, 30], ['Drake London', 3, 1],
  ['Tyreek Hill', 3, 15], ['Garrett Wilson', 3, 20], ['Davante Adams', 3, 14], ['Terry McLaurin', 3, 28], ['Mike Evans', 3, 27],
  ['DK Metcalf', 3, 23], ['Ladd McConkey', 3, 24], ['Tee Higgins', 3, 4], ['Jaxon Smith-Njigba', 3, 26], ['Zay Flowers', 3, 33],
  ['DeVonta Smith', 3, 21], ['Jaylen Waddle', 3, 15], ['Marvin Harrison Jr.', 3, 22], ['George Pickens', 3, 6], ['Jameson Williams', 3, 8],
  ['Courtland Sutton', 3, 7], ['Rashee Rice', 3, 12], ['Xavier Worthy', 3, 12], ['Chris Olave', 3, 18], ['Jordan Addison', 3, 16],
  ['Brock Bowers', 4, 13], ['Trey McBride', 4, 22], ['George Kittle', 4, 25], ['Sam LaPorta', 4, 8], ['Travis Kelce', 4, 12],
  ['Mark Andrews', 4, 33], ['T.J. Hockenson', 4, 16], ['Dalton Kincaid', 4, 2], ['David Njoku', 4, 5], ['Evan Engram', 4, 7],
  ['Brandon Aubrey', 5, 6], ['Cameron Dicker', 5, 24], ['Jake Bates', 5, 8], ['Ka\'imi Fairbairn', 5, 34], ['Chris Boswell', 5, 23],
  ['Tyler Bass', 5, 2], ['Harrison Butker', 5, 12], ['Justin Tucker', 5, 33], ['Jake Elliott', 5, 21], ['Wil Lutz', 5, 7],
  ['Steelers D/ST', 16, 23], ['Ravens D/ST', 16, 33], ['Broncos D/ST', 16, 7], ['Vikings D/ST', 16, 16], ['Eagles D/ST', 16, 21],
  ['Texans D/ST', 16, 34], ['Chiefs D/ST', 16, 12], ['Bills D/ST', 16, 2], ['Lions D/ST', 16, 8], ['49ers D/ST', 16, 25],
];
const AVG = { 1: 19, 2: 13, 3: 12, 4: 9, 5: 8, 16: 7 };

function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

// proTeam -> game state for the current demo week (others finished / not started).
function gameState(proTeamId, week) {
  if (week < DEMO_CURRENT) return 'post';
  if (week > DEMO_CURRENT) return 'pre';
  const ids = [1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,33,34];
  const r = Math.floor(ids.indexOf(proTeamId) / 2) % 3;
  return r === 0 ? 'post' : r === 1 ? 'in' : 'pre';
}

function draftRosters() {
  const byPos = {};
  POOL.forEach((p, i) => { (byPos[p[1]] ||= []).push(i); });
  const rosters = TEAM_NAMES.map(() => []);
  const need = [[1, 2], [2, 4], [3, 5], [4, 1], [5, 1], [16, 1]];
  const ptr = {};
  for (const [pos, n] of need) {
    for (let k = 0; k < n; k++) for (let t = 0; t < 10; t++) {
      const list = byPos[pos];
      const i = (ptr[pos] = (ptr[pos] ?? -1) + 1);
      if (i < list.length) rosters[k % 2 === 0 ? t : 9 - t].push(list[i]);
    }
  }
  return rosters;
}
const ROSTERS = draftRosters();

function statsFor(pi, week) {
  const [, pos, pro] = POOL[pi];
  const r = rng(pi * 97 + week * 13);
  const proj = Math.round((AVG[pos] * (0.75 + r() * 0.5)) * 10) / 10;
  const full = Math.max(0, Math.round((proj * (0.3 + r() * 1.5)) * 10) / 10);
  const st = gameState(pro, week);
  const stats = [{ scoringPeriodId: week, statSourceId: 1, statSplitTypeId: 1, appliedTotal: proj }];
  if (st === 'post') stats.push({ scoringPeriodId: week, statSourceId: 0, statSplitTypeId: 1, appliedTotal: full });
  if (st === 'in') stats.push({ scoringPeriodId: week, statSourceId: 0, statSplitTypeId: 1, appliedTotal: Math.round(full * 0.55 * 10) / 10 });
  return stats;
}

export function demoLeague() {
  const teams = TEAM_NAMES.map(([name, abbrev], i) => {
    const r = rng(i + 5);
    const wins = 11 - i + (i > 6 ? 1 : 0);
    return {
      id: i + 1, name, abbrev, logo: '', owners: [`{M${i}}`],
      playoffSeed: i + 1,
      record: { overall: { wins: Math.max(wins, 3), losses: 14 - Math.max(wins, 3), ties: 0, percentage: Math.max(wins, 3) / 14, pointsFor: Math.round((1750 - i * 40 + r() * 30) * 100) / 100 } },
    };
  });
  return {
    id: 0,
    scoringPeriodId: DEMO_CURRENT,
    status: { currentMatchupPeriod: DEMO_CURRENT },
    settings: { name: 'Demo League (sample data)', rosterSettings: { lineupSlotCounts: { 0: 1, 2: 2, 4: 2, 6: 1, 23: 1, 16: 1, 17: 1, 20: 5 } }, scheduleSettings: { matchupPeriodCount: DEMO_START - 1, playoffTeamCount: 8 } },
    members: OWNERS.map((n, i) => ({ id: `{M${i}}`, displayName: n, firstName: n, lastName: '' })),
    teams,
  };
}

export function demoRosters(week) {
  return {
    teams: ROSTERS.map((ids, t) => {
      const slots = { 1: [0, 20], 2: [2, 2, 23, 20], 3: [4, 4, 23, 20, 20], 4: [6], 5: [17], 16: [16] };
      const used = {};
      const entries = ids.map((pi) => {
        const pos = POOL[pi][1];
        const k = (used[pos] = (used[pos] ?? -1) + 1);
        const slot = (slots[pos] || [20])[k] ?? 20;
        return {
          lineupSlotId: slot,
          playerPoolEntry: { player: { id: 1000 + pi, fullName: POOL[pi][0], defaultPositionId: pos, proTeamId: POOL[pi][2], injuryStatus: pi % 17 === 3 ? 'QUESTIONABLE' : 'ACTIVE', stats: statsFor(pi, week) } },
        };
      });
      // only one FLEX allowed: demote the second flex to bench
      let flexSeen = false;
      for (const e of entries) if (e.lineupSlotId === 23) { if (flexSeen) e.lineupSlotId = 20; flexSeen = true; }
      return { id: t + 1, roster: { entries } };
    }),
  };
}

const ABBR = { 1: 'ATL', 2: 'BUF', 3: 'CHI', 4: 'CIN', 5: 'CLE', 6: 'DAL', 7: 'DEN', 8: 'DET', 9: 'GB', 10: 'TEN', 11: 'IND', 12: 'KC', 13: 'LV', 14: 'LAR', 15: 'MIA', 16: 'MIN', 17: 'NE', 18: 'NO', 19: 'NYG', 20: 'NYJ', 21: 'PHI', 22: 'ARI', 23: 'PIT', 24: 'LAC', 25: 'SF', 26: 'SEA', 27: 'TB', 28: 'WSH', 29: 'CAR', 30: 'JAX', 33: 'BAL', 34: 'HOU' };

export function demoNflScoreboard(week) {
  const ids = Object.keys(ABBR).map(Number);
  const events = [];
  for (let i = 0; i < ids.length; i += 2) {
    const h = ids[i], a = ids[i + 1];
    const pairState = gameState(h, week); // both teams in a game share one state
    const detail = pairState === 'post' ? 'Final' : pairState === 'in' ? 'Q3 7:42' : 'Sun 4:25 PM';
    const r = rng(h * 31 + week);
    events.push({
      competitions: [{
        status: { type: { state: pairState, shortDetail: detail } },
        competitors: [
          { homeAway: 'home', team: { abbreviation: ABBR[h] }, score: pairState === 'pre' ? '0' : String(Math.floor(r() * 31)) },
          { homeAway: 'away', team: { abbreviation: ABBR[a] }, score: pairState === 'pre' ? '0' : String(Math.floor(r() * 31)) },
        ],
      }],
    });
  }
  return { events };
}
