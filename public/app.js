const app = document.getElementById('app');
const banner = document.getElementById('banner');
const demo = new URLSearchParams(location.search).get('demo') === '1';
const q = demo ? '?demo=1' : '';
const REFRESH_MS = 30000;
let timer = null;

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (n) => (n == null ? '–' : Number(n).toFixed(2).replace(/\.?0+$/, (m) => (m.startsWith('.') ? '' : m)));
const pts = (n) => (n == null ? '–' : (Math.round(n * 100) / 100).toFixed(2));
const short = (name) => {
  if (/D\/ST$/.test(name)) return name;
  const parts = name.split(' ');
  return parts.length > 1 ? `${parts[0][0]}. ${parts.slice(1).join(' ')}` : name;
};

async function api(path) {
  const r = await fetch(path + q, { cache: 'no-store' });
  const body = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error(body.error || `HTTP ${r.status}`); e.auth = body.authProblem; throw e; }
  return body;
}

function setHeader(data) {
  document.getElementById('league-name').textContent = data.league?.name || 'Fantasy Playoffs';
  document.getElementById('league-sub').textContent = `${data.league?.season || ''} Playoffs · Week ${data.currentWeek}`;
  document.title = `${data.league?.name || 'Fantasy'} Playoffs`;
  if (data.demo) {
    banner.hidden = false;
    banner.className = 'banner demo';
    banner.innerHTML = 'Demo mode: showing sample data, not your league. <a href="/">View live league</a>';
  } else banner.hidden = true;
}

function showError(err) {
  banner.hidden = false;
  banner.className = 'banner error';
  banner.innerHTML = err.auth
    ? `Can't read the ESPN league yet (${esc(err.message)}). The site needs the league's <code>espn_s2</code> and <code>SWID</code> cookies set as secrets. <a href="/?demo=1">Preview with sample data</a>`
    : `Couldn't load scores: ${esc(err.message)}. <a href="/?demo=1">Preview with sample data</a>`;
  if (!app.querySelector('.bracket, .matchup')) app.innerHTML = '';
}

function logo(team, size = 'md') {
  if (!team) return `<span class="logo ${size} tbd">?</span>`;
  if (team.logo) return `<img class="logo ${size}" src="${esc(team.logo)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.replaceWith(Object.assign(document.createElement('span'),{className:'logo ${size}',textContent:'${esc((team.abbrev || team.name).slice(0, 3))}'}))">`;
  return `<span class="logo ${size}">${esc((team.abbrev || team.name).slice(0, 3))}</span>`;
}

function statusPill(m) {
  const map = { live: ['live', 'LIVE'], complete: ['done', 'GAMES DONE'], final: ['final', 'FINAL'], upcoming: ['up', `WEEK ${m.week}`] };
  const [cls, txt] = map[m.status] || ['up', m.status];
  return `<span class="pill ${cls}">${txt}</span>`;
}

function sideRow(m, s, teams) {
  const t = s.teamId != null ? teams[s.teamId] : null;
  const won = m.winner && m.winner.teamId === s.teamId;
  const lost = m.winner && !won;
  const showScore = s.score != null && m.status !== 'upcoming';
  return `<div class="side ${won ? 'won' : ''} ${lost ? 'lost' : ''}">
    <span class="seed">${s.seed ?? ''}</span>
    ${logo(t, 'sm')}
    <span class="tname">${t ? `<b>${esc(t.name)}</b><small>${esc(t.owner || '')}${t.owner ? ' · ' : ''}${t.wins}-${t.losses}${t.ties ? '-' + t.ties : ''}</small>` : `<b class="muted">${esc(s.label)}</b>`}</span>
    <span class="score">${showScore ? pts(s.score) : ''}${showScore && m.status !== 'final' && s.proj != null ? `<small>proj ${pts(s.proj)}</small>` : ''}</span>
  </div>`;
}

function card(m, teams) {
  return `<a class="mcard status-${m.status}" href="#/matchup/${m.id}">
    <div class="mhead"><span>${esc(m.roundName)} · Wk ${m.week}</span>${statusPill(m)}</div>
    ${sideRow(m, m.a, teams)}
    ${sideRow(m, m.b, teams)}
  </a>`;
}

function renderBracket(data) {
  const byId = Object.fromEntries(data.matchups.map((m) => [m.id, m]));
  const cols = [['R1A', 'R1B'], ['R2A', 'R2B'], ['SF1', 'SF2'], ['F']];
  const champ = data.champion != null ? data.teams[data.champion] : null;
  const live = data.matchups.filter((m) => m.status === 'live');
  app.innerHTML = `
    <section class="bracket-wrap">
      ${champ ? `<div class="champion">${logo(champ, 'lg')}<div><small>League Champion</small><b>${esc(champ.name)}</b><span>${esc(champ.owner || '')}</span></div></div>` : ''}
      ${live.length ? `<div class="live-strip">${live.map((m) => `<a href="#/matchup/${m.id}"><span class="pill live">LIVE</span> ${esc(data.teams[m.a.teamId]?.abbrev || '')} ${pts(m.a.score)} – ${pts(m.b.score)} ${esc(data.teams[m.b.teamId]?.abbrev || '')}</a>`).join('')}</div>` : ''}
      <p class="swipe-hint">Swipe to see the full bracket →</p>
      <div class="bracket">
        ${cols.map((ids, i) => `
          <div class="col col-${i}">
            <h3>${esc(data.rounds[i].name)}<small>Week ${data.rounds[i].week}</small></h3>
            <div class="col-body">${ids.map((id) => `<div class="slot">${card(byId[id], data.teams)}</div>`).join('')}</div>
          </div>`).join('')}
      </div>
      <p class="legend">Seeds 1 &amp; 2 earn a double bye; seeds 3 &amp; 4 a single bye. Ties go to the higher seed.</p>
      ${renderSeeds(data)}
    </section>`;
}

function renderSeeds(data) {
  const ts = Object.values(data.teams).sort((a, b) => (a.seed ?? 99) - (b.seed ?? 99));
  return `<details class="seeds" ${innerWidth > 900 ? '' : ''}>
    <summary>Seeding &amp; standings</summary>
    <table><thead><tr><th>Seed</th><th>Team</th><th>Record</th><th>PF</th></tr></thead><tbody>
    ${ts.map((t) => `<tr class="${t.seed > 8 ? 'out' : ''}"><td>${t.seed ?? '–'}</td><td><span class="tcell">${logo(t, 'xs')} ${esc(t.name)}</span></td><td>${t.wins}-${t.losses}${t.ties ? '-' + t.ties : ''}</td><td>${fmt(t.pointsFor)}</td></tr>`).join('')}
    </tbody></table></details>`;
}

function gameLine(p) {
  const g = p.game;
  if (!g) return '';
  if (g.state === 'bye') return '<span class="g bye">BYE</span>';
  const vs = `${g.home ? 'vs' : '@'} ${esc(g.opp)}`;
  const sc = g.score == null ? '' : ` ${g.score}-${g.oppScore}`;
  if (g.state === 'post') return `<span class="g post">${vs} · Final${sc}</span>`;
  if (g.state === 'in') return `<span class="g in">${vs} · ${esc(g.detail)}${sc ? ' ·' + sc : ''}</span>`;
  return `<span class="g pre">${vs} · ${esc(g.detail)}</span>`;
}

function playerCell(p, side) {
  if (!p) return [`<td class="pc ${side} empty"></td>`, `<td class="pp ${side}"></td>`];
  if (p.empty) return [`<td class="pc ${side} empty"><div class="pname muted">Empty</div></td>`, `<td class="pp ${side}"><b class="muted">0.00</b></td>`];
  const inj = p.injury ? `<span class="inj">${esc(p.injury[0])}</span>` : '';
  const playing = p.game?.state === 'in' ? 'playing' : '';
  const pc = `<td class="pc ${side} ${playing}">
      <div class="pname"><span class="full">${esc(p.name)}</span><span class="abbr">${esc(short(p.name))}</span>${inj}</div>
      <div class="pmeta"><span>${esc(p.pos)} · ${esc(p.proTeam)}</span>${gameLine(p)}</div>
    </td>`;
  const pp = `<td class="pp ${side} ${playing}"><b>${p.game?.state === 'pre' && !p.hasPoints ? '–' : pts(p.points)}</b><small>${pts(p.proj)}</small></td>`;
  return [pc, pp];
}

function lineupRows(a, b, key) {
  const la = a?.[key] || [], lb = b?.[key] || [];
  const n = Math.max(la.length, lb.length);
  let rows = '';
  for (let i = 0; i < n; i++) {
    const pa = la[i], pb = lb[i];
    const slot = key === 'bench' ? ((pa || pb).slot === 'IR' ? 'IR' : 'BE') : (pa || pb).slot;
    const [lc, lp] = playerCell(pa, 'l');
    const [rc, rp] = playerCell(pb, 'r');
    rows += `<tr>${lc}${lp}<td class="slot">${esc(slot)}</td>${rp}${rc}</tr>`;
  }
  return rows;
}

function teamHeader(s, teams, m, side) {
  const t = s.teamId != null ? teams[s.teamId] : null;
  const won = m.winner && m.winner.teamId === s.teamId;
  const lu = s.lineup;
  const sub = m.status === 'upcoming' || !lu ? '' :
    `<small>${m.status === 'final' ? 'Final' : `Proj ${pts(s.proj)}`} · ${lu.playing} playing · ${lu.yetToPlay} to play</small>`;
  return `<div class="th ${side} ${won ? 'won' : ''}">
    ${logo(t, 'lg')}
    <div class="th-text">
      <b>${t ? esc(t.name) : esc(s.label)}</b>
      <span>${s.seed ? `#${s.seed} seed` : ''}${t ? ` · ${t.wins}-${t.losses}${t.ties ? '-' + t.ties : ''}` : ''}${t?.owner ? ` · ${esc(t.owner)}` : ''}</span>
    </div>
    <div class="th-score">${s.score != null && m.status !== 'upcoming' ? pts(s.score) : '–'}${sub}</div>
  </div>`;
}

function renderMatchup(data) {
  const m = data.matchup;
  const teams = data.teams;
  const a = m.a.lineup, b = m.b.lineup;
  const haveLineups = a || b;
  const winProb = (() => {
    if (!a || !b || m.status === 'final' || m.status === 'upcoming') return null;
    const pa = m.a.proj, pb = m.b.proj;
    if (pa + pb <= 0) return null;
    return Math.round((pa / (pa + pb)) * 100);
  })();
  app.innerHTML = `
    <section class="matchup">
      <div class="mnav"><a href="#/" class="back">‹ Bracket</a><span>${esc(m.roundName)} · Week ${m.week}</span>${statusPill(m)}</div>
      <div class="scoreboard">
        ${teamHeader(m.a, teams, m, 'l')}
        <div class="vs">vs</div>
        ${teamHeader(m.b, teams, m, 'r')}
      </div>
      ${winProb != null ? `<div class="projbar" title="Share of projected points"><span style="width:${winProb}%"></span></div>` : ''}
      ${haveLineups ? `
      <table class="lineup">
        <thead><tr><th class="l">Player</th><th class="l">Pts<small>Proj</small></th><th>Slot</th><th class="r">Pts<small>Proj</small></th><th class="r">Player</th></tr></thead>
        <tbody>${lineupRows(a, b, 'starters')}</tbody>
        <tbody class="totals"><tr><td class="l"></td><td class="pp l"><b>${pts(m.a.score)}</b></td><td class="slot">TOTAL</td><td class="pp r"><b>${pts(m.b.score)}</b></td><td class="r"></td></tr></tbody>
      </table>
      <details class="bench" ${innerWidth > 900 ? 'open' : ''}><summary>Bench</summary>
        <table class="lineup"><tbody>${lineupRows(a, b, 'bench')}</tbody></table>
      </details>` : `<div class="empty-state">${m.a.teamId == null || m.b.teamId == null ? 'Matchup is set once the previous round finishes.' : `Lineups and scoring appear when Week ${m.week} begins.`}</div>`}
    </section>`;
}

async function route() {
  clearTimeout(timer);
  const hash = location.hash.replace(/^#/, '') || '/';
  const mm = hash.match(/^\/matchup\/([A-Z0-9]+)/);
  try {
    if (mm) {
      const data = await api(`/api/matchup/${mm[1]}`);
      setHeader(data); renderMatchup(data);
    } else {
      const data = await api('/api/bracket');
      setHeader(data); renderBracket(data);
    }
    document.getElementById('refresh-state').className = 'live-dot ok';
  } catch (err) {
    document.getElementById('refresh-state').className = 'live-dot err';
    showError(err);
  }
  timer = setTimeout(() => { if (!document.hidden) route(); else schedule(); }, REFRESH_MS);
}
function schedule() { clearTimeout(timer); timer = setTimeout(route, REFRESH_MS); }

addEventListener('hashchange', () => { scrollTo(0, 0); app.innerHTML = '<div class="loading">Loading…</div>'; route(); });
document.addEventListener('visibilitychange', () => { if (!document.hidden) route(); });
if (demo) document.getElementById('brand').href = '?demo=1#/';
route();
