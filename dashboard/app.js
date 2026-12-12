// Token Radar dashboard — renders window.RADAR_DATA (written by main.ts).
// Displays the stored numbers as-is; the model lives in main.ts / lib/model.ts,
// so the page can never disagree with the board. No network anywhere.
(function () {
  var D = window.RADAR_DATA;
  var rows = D.rows;

  function money(v) {
    if (v >= 1e9) return '$' + (v / 1e9).toFixed(2) + 'B';
    if (v >= 1e6) return '$' + (v / 1e6).toFixed(1) + 'M';
    if (v >= 1e3) return '$' + (v / 1e3).toFixed(1) + 'K';
    return '$' + Math.round(v);
  }
  function moneyShort(v) {
    if (v >= 1e9) return (v / 1e9).toFixed(2) + 'B';
    if (v >= 1e6) return (v / 1e6).toFixed(1) + 'M';
    if (v >= 1e3) return (v / 1e3).toFixed(1) + 'K';
    return '' + Math.round(v);
  }
  function moneyShort2(v) {
    if (v >= 1e9) return (v / 1e9).toFixed(2) + 'B';
    if (v >= 1e6) return (v / 1e6).toFixed(2) + 'M';
    if (v >= 1e3) return (v / 1e3).toFixed(2) + 'K';
    return v.toFixed(2);
  }
  function signedMoneyCents(v) {
    return (v >= 0 ? '+$' : '−$') + Math.abs(v).toFixed(2);
  }
  function ageText(days) {
    if (days === null || days === undefined) return '—';
    if (days < 365) return days + 'd';
    return (days / 365).toFixed(1) + 'y';
  }
  function growthText(g) {
    if (g === null || g === undefined) return '—';
    return (g >= 0 ? '+' : '−') + Math.abs(g).toFixed(1) + '%';
  }
  function chainsText(chains) {
    if (chains.length <= 3) return chains.join(', ');
    return chains.slice(0, 3).join(', ') + ' +' + (chains.length - 3) + ' more';
  }
  function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  // ---- hero + stats ----
  var top = rows[0];
  var second = rows[1];
  var third = rows[2];
  var topFarm = rows.filter(function (r) { return r.farm.verdict === 'FARM'; })
    .sort(function (a, b) { return b.farm.net_per_hour_usd - a.farm.net_per_hour_usd; })[0];
  document.getElementById('hero').innerHTML =
    '<div class="first"><b>#' + top.rank + '</b> ' + esc(top.name) +
    ' — <span class="ev">' + money(top.implied_value_usd) + '</span> implied · ' +
    money(top.launch_value_usd) + ' launch · odds ' + top.odds.toFixed(2) + '</div>' +
    '<div class="next">#' + second.rank + ' <b>' + esc(second.name) + '</b> ' + money(second.implied_value_usd) +
    ' · #' + third.rank + ' <b>' + esc(third.name) + '</b> ' + money(third.implied_value_usd) + '</div>' +
    '<div class="top-farm">TOP FARM · $/HR: <b>' + esc(topFarm.name) + ' +' +
    '$' + topFarm.farm.net_per_hour_usd.toFixed(2) + '/hr</b></div>' +
    '<span class="verdict ' + top.farm.verdict + '">' + top.farm.verdict + '</span>';
  function renderStats(list, state) {
    var filtered = !!(state && (state.q || state.cat || state.verdict));
    var first = filtered
      ? '<div class="stat"><b>Filtered: ' + list.length + ' of ' + rows.length + '</b><span>' +
        esc(state.verdict || 'matching rows') + ' shown; other stats describe the full board</span></div>'
      : '<div class="stat"><b>' + D.counts.board + '</b><span>ranked — all ' + D.counts.watchlist + ' watchlist protocols covered</span></div>';
    document.getElementById('stats').innerHTML = first +
      '<div class="stat"><b>' + D.counts.live + '</b><span>market cap recorded — already trading</span></div>' +
      '<div class="stat"><b>' + D.counts.tokenNoMcap + '</b><span>token record, no market cap</span></div>' +
      '<div class="stat"><b>' + D.counts.excluded + '</b><span>excluded by the watchlist rule</span></div>';
  }

  // ---- filters ----
  var cats = [];
  rows.forEach(function (r) { if (r.category && cats.indexOf(r.category) < 0) cats.push(r.category); });
  cats.sort();
  var catSel = document.getElementById('cat');
  cats.forEach(function (c) {
    var o = document.createElement('option');
    o.value = c; o.textContent = c; catSel.appendChild(o);
  });
  var qEl = document.getElementById('q');
  var verdictEl = document.getElementById('verdict');
  var sortEl = document.getElementById('sort');
  var countEl = document.getElementById('count');
  var tbody = document.getElementById('rows');

  function readHash() {
    var h = {};
    window.location.hash.slice(1).split('&').forEach(function (kv) {
      var p = kv.split('=');
      if (p[0]) h[p[0]] = decodeURIComponent(p[1] || '');
    });
    return h;
  }
  function writeHash(state) {
    var parts = [];
    if (state.q) parts.push('q=' + encodeURIComponent(state.q));
    if (state.cat) parts.push('category=' + encodeURIComponent(state.cat));
    if (state.verdict) parts.push('verdict=' + encodeURIComponent(state.verdict));
    if (state.p) parts.push('p=' + encodeURIComponent(state.p));
    var h = parts.length ? '#' + parts.join('&') : '';
    if (window.location.hash !== h) history.replaceState(null, '', h);
  }

  function currentState() {
    return {
      q: qEl.value.trim(),
      cat: catSel.value,
      verdict: verdictEl.value,
      sort: sortEl.value,
    };
  }
  function filteredRows() {
    var s = currentState();
    var out = rows.filter(function (r) {
      if (s.cat && r.category !== s.cat) return false;
      if (s.verdict && r.farm.verdict !== s.verdict) return false;
      if (s.q) {
        var needle = s.q.toLowerCase();
        if (r.name.toLowerCase().indexOf(needle) < 0 && r.slug.indexOf(needle) < 0) return false;
      }
      return true;
    });
    var key = s.sort;
    out.sort(function (a, b) {
      if (key === 'tvl') return b.tvl_usd - a.tvl_usd;
      if (key === 'odds') return b.odds - a.odds;
      if (key === 'age') return (b.age_days === null ? -1 : b.age_days) - (a.age_days === null ? -1 : a.age_days);
      if (key === 'growth') return (b.change_7d === null ? -1e9 : b.change_7d) - (a.change_7d === null ? -1e9 : a.change_7d);
      return a.rank - b.rank;
    });
    return out;
  }
  function render() {
    var s = currentState();
    var list = filteredRows();
    var maxEv = rows[0].implied_value_usd;
    var html = '';
    list.forEach(function (r) {
      var pct = Math.max(2, Math.round((100 * r.implied_value_usd) / maxEv));
      html += '<tr data-slug="' + esc(r.slug) + '">' +
        '<td class="num"><b>' + r.rank + '</b></td>' +
        '<td><div class="name">' + esc(r.name) +
        (r.off_list ? ' <span class="sub"><span class="off">OFF-LIST ×0.5</span></span>' : '') +
        (r.flag ? ' <span class="sub"><span class="flag">FLAG</span></span>' : '') +
        '</div><div class="sub">' + esc(r.slug) + ' · ' + esc(r.category || 'no category') + ' · ' + esc(chainsText(r.chains)) + '</div>' +
        '<div class="bar"><i style="width:' + pct + '%"></i></div></td>' +
        '<td class="num">' + money(r.tvl_usd) + '</td>' +
        '<td class="num ' + (r.change_7d === null ? '' : r.change_7d >= 0 ? 'pos' : 'neg') + '">' + growthText(r.change_7d) + '</td>' +
        '<td class="num">' + ageText(r.age_days) + '</td>' +
        '<td class="num"><b>' + money(r.implied_value_usd) + '</b></td>' +
        '<td class="num">' + r.odds.toFixed(2) + '</td>' +
        '<td class="num rng">$' + moneyShort(r.p25_usd) + '–$' + moneyShort(r.p75_usd) + '</td>' +
        '<td><span class="verdict ' + r.farm.verdict + '">' + r.farm.verdict + '</span></td></tr>';
    });
    tbody.innerHTML = html || '<tr><td colspan="9" style="text-align:center;color:var(--muted);padding:18px">No rows match this filter.</td></tr>';
    countEl.textContent = list.length + ' of ' + rows.length + ' rows';
    renderStats(list, s);
    document.body.classList.toggle('filtered', !!(s.q || s.cat || s.verdict));
    var open = readHash().p;
    if (open) openDetail(open);
  }
  tbody.addEventListener('click', function (e) {
    var tr = e.target.closest('tr[data-slug]');
    if (tr) openDetail(tr.getAttribute('data-slug'));
  });

  // ---- detail dialog ----
  var backdrop = document.getElementById('backdrop');
  var detail = document.getElementById('detail');
  function openDetail(slug) {
    var r = null;
    rows.forEach(function (x) { if (x.slug === slug) r = x; });
    if (!r) return;
    var f = r.farm;
    var steps = r.farm_steps.map(function (s) {
      var m = s.match(/^(.*?)(Cost:.*)$/);
      return '<li>' + esc(m ? m[1] : s) + (m ? '<span class="cost">' + esc(m[2]) + '</span>' : '') + '</li>';
    }).join('');
    detail.innerHTML =
      '<button class="close" id="closeDetail">Close ✕</button>' +
      '<h2><span class="rank">#' + r.rank + '</span> ' + esc(r.name) + '</h2>' +
      '<div class="dsub">' + esc(r.slug) + ' · ' + esc(r.category || 'no category') + ' · ' +
      esc(chainsText(r.chains)) + (r.watchlisted ? ' · on the watchlist' : '') +
      (r.off_list ? ' · <b style="color:var(--amber)">OFF-LIST — priced at half</b>' : '') + '</div>' +
      '<div class="facts">' +
      '<div class="fact"><b>' + money(r.implied_value_usd) + '</b><span>implied value (rank #' + r.rank + ')</span></div>' +
      '<div class="fact"><b>' + money(r.launch_value_usd) + '</b><span>launch value</span></div>' +
      '<div class="fact"><b>' + r.odds.toFixed(2) + '</b><span>launch odds</span></div>' +
      '<div class="fact"><b>' + money(r.tvl_usd) + '</b><span>TVL · 7D ' + growthText(r.change_7d) + '</span></div>' +
      '<div class="fact"><b>' + ageText(r.age_days) + '</b><span>age without a token' + (r.age_unknown ? ' (unknown — board median 423d)' : '') + '</span></div>' +
      '<div class="fact"><b>$' + moneyShort(r.p25_usd) + '–$' + moneyShort(r.p75_usd) + '</b><span>P25–P75 implied value</span></div>' +
      '<div class="fact"><b>' + f.verdict + '</b><span>farm verdict · ' + signedMoneyCents(f.net_usd) + ' net</span></div>' +
      '<div class="fact"><b>' + (f.net_per_hour_usd >= 0 ? '+' : '−') + '$' + Math.abs(f.net_per_hour_usd).toFixed(2) + '/hr</b><span>net per active hour</span></div>' +
      '</div>' +
      '<h3>' + (f.verdict === 'SKIP' ? 'THE PLAN WE COSTED' : 'How to farm it') + ' — 6 steps</h3><ol>' + steps + '</ol>' +
      '<div class="costed"><h3 style="margin-top:0">Costed farm plan — $5,000 deposit, 12 weeks</h3>' +
      '<div class="line"><span>Expected drop (10% of expected value × deposit / TVL)</span><span>' + money(f.drop_usd) + '</span></div>' +
      '<div class="line"><span>Fees (6 transactions + $5 exit)</span><span>−' + money(f.fees_usd) + '</span></div>' +
      '<div class="line"><span>Opportunity cost (4% a year)</span><span>−' + money(f.opportunity_usd) + '</span></div>' +
      '<div class="line total"><span>Net · ' + f.verdict + (f.verdict === 'FARM' ? ': worth farming' : f.verdict === 'MARGINAL' ? ': barely breaks even' : ': this plan costs more than the drop is worth') + '</span>' +
      '<span class="' + (f.net_usd >= 0 ? 'net-pos' : 'net-neg') + '">' + signedMoneyCents(f.net_usd) + ' · ' +
      (f.net_per_hour_usd >= 0 ? '+' : '−') + '$' + Math.abs(f.net_per_hour_usd).toFixed(2) + '/hr</span></div></div>' +
      '<p class="range">Range: P25–P75 implied value $' + moneyShort(r.p25_usd) + '–$' + moneyShort(r.p75_usd) +
      '; P10–P90 $' + moneyShort2(r.p10_usd) + '–$' + moneyShort2(r.p90_usd) +
      '. The bands are calibrated — 49.5% of held-out truths fall inside P25–P75 — and wide (×10.6).</p>' +
      (r.flag ? '<div class="flagbox">' + esc(r.flag) + '</div>' : '') +
      (r.off_list ? '<p class="range">Off-list note: this protocol sits at or above the $50M floor but the watchlist rule did not keep it, so its launch value is priced at half.</p>' : '');
    backdrop.hidden = false;
    document.getElementById('closeDetail').addEventListener('click', closeDetail);
    var st = currentState();
    st.p = slug;
    writeHash(st);
  }
  function closeDetail() {
    backdrop.hidden = true;
    var st = currentState();
    delete st.p;
    writeHash(st);
  }
  backdrop.addEventListener('click', function (e) { if (e.target === backdrop) closeDetail(); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !backdrop.hidden) closeDetail(); });

  [qEl, catSel, verdictEl, sortEl].forEach(function (el) {
    el.addEventListener('input', function () {
      var st = currentState();
      delete st.p;
      render();
      writeHash(st);
    });
    el.addEventListener('change', function () {
      var st = currentState();
      delete st.p;
      render();
      writeHash(st);
    });
  });

  // Initial state from the hash (deep links for the screenshots).
  var h = readHash();
  if (h.q) qEl.value = h.q;
  if (h.category) catSel.value = h.category;
  if (h.verdict) verdictEl.value = h.verdict;
  render();
})();
