// ESPN Fantasy Football data access + custom bracket logic.
import { demoLeague, demoRosters, demoNflScoreboard } from './demo.js';

const LEAGUE_ID = process.env.LEAGUE_ID || '1118906136';
const SEASON = process.env.SEASON || '2026';
const ESPN_S2 = process.env.ESPN_S2 || '';
const SWID = process.env.SWID || '';
const CACHE_MS = Number(process.env.CACHE_MS || 20000);

const BASE = `https://lm-api-reads.fantasy.espn.com/apis/v3/games/ffl/seasons/${SEASON}/segments/0/leagues/${LEAGUE_ID}`;

export const SLOT_NAMES = {
  0: 'QB', 1: 'TQB', 2: 'RB', 3: 'RB/WR', 4: 'WR', 5: 'WR/TE', 6: 'TE', 7: 'OP',
  8: 'DT', 9: 'DE', 10: 'LB', 11: 'DL', 12: 'CB', 13: 'S', 14: 'DB', 15: 'DP',
  16: 'D/ST', 17: 'K', 18: 'P', 19: 'HC', 20: 'Bench', 21: 'IR', 23: 'FLEX', 24: 'ER',
};
const SLOT_ORDER = [0, 1, 2, 4, 6, 3, 5, 23, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19];
const POS_NAMES = { 1: 'QB', 2: 'RB', 3: 'WR', 4: 'TE', 5: 'K', 7: 'P', 9: 'DT', 10: 'DE', 11: 'LB', 12: 'CB', 13: 'S', 14: 'HC', 16: 'D/ST' };
export const PRO_TEAMS = {
  0: 'FA', 1: 'ATL', 2: 'BUF', 3: 'CHI', 4: 'CIN', 5: 'CLE', 6: 'DAL', 7: 'DEN', 8: 'DET', 9: 'GB',
  10: 'TEN', 11: 'IND', 12: 'KC', 13: 'LV', 14: 'LAR', 15: 'MIA', 16: 'MIN', 17: 'NE', 18: 'NO',
  19: 'NYG', 20: 'NYJ', 21: 'PHI', 22: 'ARI', 23: 'PIT', 24: 'LAC', 25: 'SF', 26: 'SEA', 27: 'TB',
  28: 'WSH', 29: 'CAR', 30: 'JAX', 33: 'BAL', 34: 'HOU',
};

// Bracket definition (from the league's "Proposal" sketch).
// Seeds 1 & 2 get a double bye, seeds 3 & 4 a single bye.
export const BRACKET = [
  { id: 'R1A', round: 0, a: { seed: 6 }, b: { seed: 7 } },
  { id: 'R1B', round: 0, a: { seed: 5 }, b: { seed: 8 } },
  { id: 'R2A', round: 1, a: { seed: 4 }, b: { from: 'R1A' } },
  { id: 'R2B', round: 1, a: { seed: 3 }, b: { from: 'R1B' } },
  { id: 'SF1', round: 2, a: { seed: 1 }, b: { from: 'R2A' } },
  { id: 'SF2', round: 2, a: { seed: 2 }, b: { from: 'R2B' } },
  { id: 'F', round: 3, a: { from: 'SF1' }, b: { from: 'SF2' } },
];
export const ROUND_NAMES = ['Wild Card', 'Quarterfinal', 'Semifinal', 'Championship'];

const cache = new Map();
async function cached(key, fn, ttl = CACHE_MS) {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.t < ttl) return hit.p;
  const p = fn();
  cache.set(key, { t: Date.now(), p });
  p.catch(() => cache.delete(key));
  return p;
}

export class EspnError extends Error {
  constructor(message, status) { super(message); this.status = status; }
}

async function espnFetch(params, filter) {
  const url = `${BASE}?${params}`;
  const headers = { Accept: 'application/json', 'User-Agent': 'fantasy-playoffs-site' };
  if (ESPN_S2 && SWID) headers.Cookie = `espn_s2=${ESPN_S2}; SWID=${SWID}`;
  if (filter) headers['X-Fantasy-Filter'] = JSON.stringify(filter);
  const res = await fetch(url, { headers, redirect: 'follow' });
  const text = await res.text();
  if (!res.ok) {
    let msg = `ESPN returned HTTP ${res.status}`;
    try { msg = JSON.parse(text).messages?.[0] || msg; } catch {}
    throw new EspnError(msg, res.status);
  }
  try { return JSON.parse(text); } catch { throw new EspnError('ESPN returned a non-JSON response (league may be private).', 502); }
}

function getLeague(demo) {
  if (demo) return Promise.resolve(demoLeague());
  return cached('league', () => espnFetch('view=mTeam&view=mSettings&view=mStandings&view=mStatus'), 60000);
}
function getRosters(week, demo) {
  if (demo) return Promise.resolve(demoRosters(week));
  return cached(`roster:${week}`, () => espnFetch(`view=mRoster&scoringPeriodId=${week}`));
}
function getNfl(week, demo) {
  if (demo) return Promise.resolve(demoNflScoreboard(week));
  return cached(`nfl:${week}`, async () => {
    const r = await fetch(`https://site.api.espn.com/apis/site/v2/sports/football/nfl/scoreboard?seasontype=2&week=${week}&dates=${SEASON}`, {
      headers: { Accept: 'application/json', 'User-Agent': 'Mozilla/5.0 (fantasy-playoffs-site)' },
    });
    if (!r.ok) throw new Error(`NFL scoreboard HTTP ${r.status}`);
    const j = await r.json();
    if (!j.events?.length) throw new Error('NFL scoreboard returned no games');
    return j;
  }).catch((e) => { console.error(`NFL scoreboard week ${week}:`, e.message, e.cause?.code || ''); return { events: [] }; });
}

// Fallback when ESPN's public scoreboard is blocked (it 403s from some cloud hosts):
// the fantasy API's pro schedule gives kickoff times and whether stats are official.
function getProSchedule() {
  return cached('proSched', () => fetch(`https://lm-api-reads.fantasy.espn.com/apis/v3/games/ffl/seasons/${SEASON}?view=proTeamSchedules_wl`, {
    headers: { Accept: 'application/json', 'User-Agent': 'fantasy-playoffs-site' },
  }).then((r) => { if (!r.ok) throw new Error(`pro schedule HTTP ${r.status}`); return r.json(); }), 10 * 60000);
}
const TZ = process.env.TZ_DISPLAY || 'America/Chicago';
function kickoffLabel(ms) {
  return new Intl.DateTimeFormat('en-US', { weekday: 'short', hour: 'numeric', minute: '2-digit', timeZone: TZ }).format(new Date(ms));
}
async function scheduleGames(week) {
  try {
    const o = await getProSchedule();
    const now = Date.now();
    const out = {};
    for (const t of o.settings?.proTeams || []) {
      const g = t.proGamesByScoringPeriod?.[String(week)]?.[0];
      const ab = PRO_TEAMS[t.id];
      if (!ab || !g) continue;
      const home = g.homeProTeamId === t.id;
      const opp = PRO_TEAMS[home ? g.awayProTeamId : g.homeProTeamId] || '';
      let state = 'pre', detail = kickoffLabel(g.date);
      if (now >= g.date) {
        const over = g.statsOfficial || now - g.date > 4 * 3600000;
        state = over ? 'post' : 'in';
        detail = over ? 'Final' : 'In progress';
      }
      out[ab] = { state, detail, opp, home, score: null, oppScore: null, date: g.date };
    }
    return out;
  } catch (e) {
    console.error(`pro schedule week ${week}:`, e.message);
    return {};
  }
}

export async function getGames(week, demo) {
  const board = await getNfl(week, demo);
  const games = nflGames(board);
  if (Object.keys(games).length || demo) return games;
  return scheduleGames(week);
}

function nflGames(board) {
  // abbrev -> { state, detail, opp, home, score, oppScore }
  const out = {};
  for (const ev of board.events || []) {
    const comp = ev.competitions?.[0];
    if (!comp) continue;
    const st = comp.status || ev.status || {};
    const cs = comp.competitors || [];
    for (const c of cs) {
      const other = cs.find((x) => x !== c);
      const ab = c.team?.abbreviation;
      if (!ab) continue;
      out[ab] = {
        state: st.type?.state || 'pre',
        detail: st.type?.shortDetail || '',
        opp: other?.team?.abbreviation || '',
        home: c.homeAway === 'home',
        score: Number(c.score || 0),
        oppScore: Number(other?.score || 0),
        date: ev.date,
      };
    }
  }
  return out;
}

function teamName(t) {
  return (t.name || `${t.location || ''} ${t.nickname || ''}`).trim() || `Team ${t.id}`;
}

function buildTeams(league) {
  const members = Object.fromEntries((league.members || []).map((m) => [m.id, m]));
  const teams = (league.teams || []).map((t) => {
    const owner = members[t.owners?.[0]];
    const rec = t.record?.overall || {};
    return {
      id: t.id,
      name: teamName(t),
      abbrev: t.abbrev || '',
      logo: t.logo || '',
      owner: owner ? (owner.firstName ? `${owner.firstName} ${owner.lastName || ''}`.trim() : owner.displayName) : '',
      wins: rec.wins || 0, losses: rec.losses || 0, ties: rec.ties || 0,
      pct: rec.percentage || 0,
      pointsFor: Math.round((rec.pointsFor || 0) * 100) / 100,
      espnSeed: t.playoffSeed || 0,
    };
  });
  // Seeding: explicit override > ESPN playoffSeed > record/points-for.
  let order;
  if (process.env.SEEDS) {
    const ids = process.env.SEEDS.split(',').map((s) => Number(s.trim()));
    order = ids.map((id) => teams.find((t) => t.id === id)).filter(Boolean);
    // Remaining teams follow in ESPN standings order (they're outside the bracket).
    const rest = teams.filter((t) => !order.includes(t))
      .sort((a, b) => (a.espnSeed || 99) - (b.espnSeed || 99) || b.pct - a.pct || b.pointsFor - a.pointsFor);
    order = order.concat(rest);
  } else if (teams.length && teams.every((t) => t.espnSeed > 0)) {
    order = [...teams].sort((a, b) => a.espnSeed - b.espnSeed);
  } else {
    order = [...teams].sort((a, b) => b.pct - a.pct || b.pointsFor - a.pointsFor);
  }
  order.forEach((t, i) => { t.seed = i + 1; });
  return { teams, bySeed: Object.fromEntries(order.map((t) => [t.seed, t])) };
}

function playerWeek(player, week) {
  let pts = null, proj = null;
  for (const s of player.stats || []) {
    if (s.scoringPeriodId !== week) continue;
    if (s.statSourceId === 0) pts = s.appliedTotal ?? pts;
    if (s.statSourceId === 1) proj = s.appliedTotal ?? proj;
  }
  return { pts, proj };
}

function lineupFor(rosterTeam, week, games, template = []) {
  const entries = rosterTeam?.roster?.entries || [];
  const rows = entries.map((e) => {
    const p = e.playerPoolEntry?.player || {};
    const { pts, proj } = playerWeek(p, week);
    const pro = PRO_TEAMS[p.proTeamId] || '';
    const g = games[pro];
    return {
      id: p.id,
      name: p.fullName || 'Unknown',
      pos: POS_NAMES[p.defaultPositionId] || '',
      slotId: e.lineupSlotId,
      slot: SLOT_NAMES[e.lineupSlotId] || String(e.lineupSlotId),
      proTeam: pro,
      injury: p.injuryStatus && p.injuryStatus !== 'ACTIVE' ? p.injuryStatus : '',
      points: pts ?? 0,
      hasPoints: pts !== null,
      proj: proj ?? 0,
      game: g ? { state: g.state, detail: g.detail, opp: g.opp, home: g.home, score: g.score, oppScore: g.oppScore } : (pro !== 'FA' && Object.keys(games).length ? { state: 'bye', detail: 'BYE', opp: '' } : null),
    };
  });
  const filled = rows.filter((r) => r.slotId !== 20 && r.slotId !== 21)
    .sort((a, b) => SLOT_ORDER.indexOf(a.slotId) - SLOT_ORDER.indexOf(b.slotId));
  // Lay starters onto the league's lineup slots so an empty slot shows as empty.
  const starters = [];
  const pool = [...filled];
  for (const slotId of template) {
    const i = pool.findIndex((r) => r.slotId === slotId);
    if (i >= 0) starters.push(pool.splice(i, 1)[0]);
    else starters.push({ empty: true, slotId, slot: SLOT_NAMES[slotId] || String(slotId), name: 'Empty', points: 0, proj: 0, hasPoints: false, game: null });
  }
  starters.push(...pool);
  const bench = rows.filter((r) => r.slotId === 20 || r.slotId === 21)
    .sort((a, b) => a.slotId - b.slotId || b.points - a.points);
  const round2 = (n) => Math.round(n * 100) / 100;
  const total = round2(starters.reduce((s, r) => s + r.points, 0));
  // Live projection: actual for finished/in-progress players, projection for those yet to play.
  const projTotal = round2(starters.reduce((s, r) => {
    if (r.empty) return s;
    const st = r.game?.state;
    if (st === 'post' || st === 'bye') return s + r.points;
    if (st === 'in') return s + Math.max(r.points, r.proj);
    return s + (r.proj || 0);
  }, 0));
  const playing = starters.filter((r) => r.game?.state === 'in').length;
  const yetToPlay = starters.filter((r) => r.game?.state === 'pre').length;
  return { starters, bench, total, projTotal, playing, yetToPlay };
}

function isDemo(q) { return q === true || process.env.DEMO === '1'; }

async function leagueContext(demo) {
  const league = await getLeague(demo);
  const sched = league.settings?.scheduleSettings || {};
  const regCount = sched.matchupPeriodCount || 14;
  const lastReg = sched.matchupPeriods?.[regCount]?.slice(-1)[0] || regCount;
  const startWeek = Number(process.env.PLAYOFF_START_WEEK || lastReg + 1);
  const currentWeek = league.scoringPeriodId || league.status?.currentMatchupPeriod || 1;
  const { teams, bySeed } = buildTeams(league);
  const counts = league.settings?.rosterSettings?.lineupSlotCounts || {};
  const template = SLOT_ORDER.flatMap((id) => Array(Number(counts[id] || 0)).fill(id));
  return { league, startWeek, currentWeek, teams, bySeed, template };
}

// Resolve the full bracket, including scores for any week that has started.
export async function getBracket({ demo = false, withLineups = false } = {}) {
  demo = isDemo(demo);
  const ctx = await leagueContext(demo);
  const { league, startWeek, currentWeek, bySeed, template } = ctx;
  const weeks = [0, 1, 2, 3].map((r) => startWeek + r);
  const weekData = {};
  await Promise.all(weeks.filter((w) => w <= currentWeek).map(async (w) => {
    const [ros, games] = await Promise.all([getRosters(w, demo), getGames(w, demo)]);
    weekData[w] = { games, byTeam: Object.fromEntries((ros.teams || []).map((t) => [t.id, t])) };
  }));

  const results = {};
  const matchups = BRACKET.map((def) => {
    const week = weeks[def.round];
    const side = (s) => {
      if (s.seed) {
        const t = bySeed[s.seed];
        return { teamId: t?.id ?? null, seed: s.seed, label: `${s.seed} seed` };
      }
      const prev = results[s.from];
      const w = prev?.winner;
      return { teamId: w?.teamId ?? null, seed: w?.seed ?? null, label: `Winner of ${prev?.labelShort || s.from}` };
    };
    const a = side(def.a), b = side(def.b);
    let status = week < currentWeek ? 'final' : week === currentWeek ? 'live' : 'upcoming';
    const wd = weekData[week];
    for (const s of [a, b]) {
      if (wd && s.teamId != null) {
        const lu = lineupFor(wd.byTeam[s.teamId], week, wd.games, template);
        s.score = lu.total; s.proj = lu.projTotal; s.playing = lu.playing; s.yetToPlay = lu.yetToPlay;
        if (withLineups) s.lineup = lu;
      }
    }
    if (status === 'live' && wd) {
      const all = [a, b].flatMap((s) => (s.lineup || lineupFor(wd.byTeam[s.teamId], week, wd.games, template)).starters || []).filter((r) => !r.empty);
      const anyStarted = all.some((r) => (r.game && (r.game.state === 'in' || r.game.state === 'post')) || r.points > 0);
      const allDone = all.length && all.every((r) => r.game && (r.game.state === 'post' || r.game.state === 'bye'));
      if (!anyStarted) status = 'upcoming';
      else if (allDone) status = 'complete';
    }
    if (a.teamId == null || b.teamId == null) status = week < currentWeek ? 'final' : 'upcoming';
    let winner = null;
    if (status === 'final' && a.teamId != null && b.teamId != null) {
      // Tie goes to the higher seed.
      winner = a.score > b.score ? a : b.score > a.score ? b : (a.seed < b.seed ? a : b);
    }
    const seedsOf = (d) => (d.seed ? [d.seed] : (results[d.from]?.seeds || []));
    const seeds = [...seedsOf(def.a), ...seedsOf(def.b)].sort((x, y) => x - y);
    const res = { ...def, week, roundName: ROUND_NAMES[def.round], status, a, b, winner, seeds, labelShort: seeds.join('/') };
    results[def.id] = res;
    return res;
  });

  const champion = results.F.winner ? results.F.winner.teamId : null;
  return {
    league: { id: LEAGUE_ID, season: SEASON, name: league.settings?.name || 'Fantasy League' },
    demo,
    currentWeek,
    startWeek,
    weeks,
    rounds: ROUND_NAMES.map((n, i) => ({ name: n, week: weeks[i] })),
    teams: Object.fromEntries(ctx.teams.map((t) => [t.id, t])),
    matchups: matchups.map(({ from, ...m }) => ({ ...m, a: strip(m.a, withLineups), b: strip(m.b, withLineups) })),
    champion,
    updatedAt: new Date().toISOString(),
  };
}

function strip(s, keep) {
  if (keep) return s;
  const { lineup, ...rest } = s;
  return rest;
}

export async function getMatchup(id, { demo = false } = {}) {
  const data = await getBracket({ demo, withLineups: true });
  const m = data.matchups.find((x) => x.id === id);
  if (!m) throw new EspnError('Matchup not found', 404);
  return { league: data.league, demo: data.demo, currentWeek: data.currentWeek, teams: data.teams, matchup: m, updatedAt: data.updatedAt };
}
