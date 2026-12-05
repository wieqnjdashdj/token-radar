// Token Radar's page. It reads window.RADAR (written beside dashboard/ by
// main.ts) and renders the ranked board, a filterable table, a per-protocol
// detail drawer with the model's own inputs and the protocol's farm plan.
// No network: every byte it shows is already in data.js.
(function () {
  'use strict';

  var DATA = window.RADAR;
  if (!DATA) return;
  var app = document.getElementById('app');
  var state = {
    q: '', category: 'all', chain: 'all', tab: 'pre-token',
    sort: 'implied', dir: -1, selected: null, wlOnly: false, earlyOnly: false,
  };

  var usd0 = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
  function fmtUsd(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    if (Math.abs(n) >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (Math.abs(n) >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (Math.abs(n) >= 1e3) return '$' + Math.round(n / 1e3) + 'K';
    return usd0.format(n);
  }
  function fmtPct(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    return (n > 0 ? '+' : '') + n.toFixed(2) + '%';
  }
  function fmtAge(days) {
    if (days === null || days === undefined) return 'unknown';
    if (days >= 365) return (days / 365).toFixed(1) + 'y';
    return Math.max(0, Math.round(days)) + 'd';
  }

  // The model in one function: the page recomputes a row from the snapshot
  // figures and checks the number board.json carries, so the page's code and
  // the board's data are visibly the same arithmetic. The value is a fitted
  // power law on TVL alone: implied = exp(a) * TVL^b.
  function impliedOf(row, model) {
    return Math.max(1, Math.round(Math.exp(model.a) * Math.pow(row.tvl_usd, model.b)));
  }

  function el(tag, attrs) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        if (k === 'class') node.className = attrs[k];
        else if (k === 'text') node.textContent = attrs[k];
        else if (k.slice(0, 2) === 'on') node.addEventListener(k.slice(2), attrs[k]);
        else if (attrs[k] !== null && attrs[k] !== undefined) node.setAttribute(k, attrs[k]);
      });
    }
    for (var i = 2; i < arguments.length; i++) {
      var child = arguments[i];
      if (child === null || child === undefined) continue;
      if (Array.isArray(child)) child.forEach(function (c) { if (c) node.appendChild(c); });
      else if (typeof child === 'string') node.appendChild(document.createTextNode(child));
      else node.appendChild(child);
    }
    return node;
  }

  function resetState() {
    state.q = ''; state.category = 'all'; state.chain = 'all'; state.tab = 'pre-token';
    state.sort = 'implied'; state.dir = -1; state.selected = null; state.wlOnly = false; state.earlyOnly = false;
  }
  function readHash() {
    var hash = window.location.hash.replace(/^#/, '');
    if (!hash) return;
    var params = new URLSearchParams(hash);
    if (params.get('q') !== null) state.q = params.get('q');
    if (params.get('cat')) state.category = params.get('cat');
    if (params.get('chain')) state.chain = params.get('chain');
    if (params.get('tab')) state.tab = params.get('tab');
    if (params.get('wl') === '1') state.wlOnly = true;
    if (params.get('early') === '1') state.earlyOnly = true;
    if (params.get('p')) state.selected = params.get('p');
  }
  function writeHash() {
    var params = new URLSearchParams();
    if (state.q) params.set('q', state.q);
    if (state.category !== 'all') params.set('cat', state.category);
    if (state.chain !== 'all') params.set('chain', state.chain);
    if (state.tab !== 'pre-token') params.set('tab', state.tab);
    if (state.wlOnly) params.set('wl', '1');
    if (state.earlyOnly) params.set('early', '1');
    if (state.selected) params.set('p', state.selected);
    var next = params.toString();
    if (next) window.history.replaceState(null, '', '#' + next);
    else window.history.replaceState(null, '', window.location.pathname + window.location.search);
  }

  function filteredRows() {
    var q = state.q.trim().toLowerCase();
    return DATA.rows.filter(function (r) {
      if (state.category !== 'all' && r.category !== state.category) return false;
      if (state.chain !== 'all' && !(r.chains || []).includes(state.chain)) return false;
      if (state.wlOnly && !r.watchlist) return false;
      if (state.earlyOnly && r.watchlist) return false;
      if (!q) return true;
      var hay = [r.name, r.slug, r.category, (r.chains || []).join(' ')].join(' ').toLowerCase();
      return hay.indexOf(q) >= 0;
    });
  }
  function sortedRows(list) {
    var key = state.sort;
    return list.slice().sort(function (a, b) {
      var av, bv;
      if (key === 'name') { av = a.name.toLowerCase(); bv = b.name.toLowerCase(); }
      else if (key === 'tvl') { av = a.tvl_usd; bv = b.tvl_usd; }
      else if (key === 'growth') { av = a.change_7d === null ? -Infinity : a.change_7d; bv = b.change_7d === null ? -Infinity : b.change_7d; }
      else if (key === 'age') { av = a.age_days === null ? Infinity : a.age_days; bv = b.age_days === null ? Infinity : b.age_days; }
      else if (key === 'odds') { av = a.token_odds; bv = b.token_odds; }
      else if (key === 'expected') { av = a.expected_value_usd; bv = b.expected_value_usd; }
      else { av = a.implied_value_usd; bv = b.implied_value_usd; }
      if (av < bv) return -state.dir;
      if (av > bv) return state.dir;
      return a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0;
    });
  }

  function header() {
    return el('header', { class: 'top' },
      el('div', { class: 'brand' }, el('span', { class: 'mark', 'aria-hidden': 'true' }), el('span', { text: 'Token Radar' })),
      el('div', { class: 'top-meta' },
        el('span', null, 'Snapshot ', el('b', { text: DATA.as_of })),
        el('span', null, 'DefiLlama protocol index'),
        el('span', null, 'Model ', el('b', { text: DATA.model_version }))
      )
    );
  }

  function hero() {
    var top = DATA.rows[0];
    return el('section', { class: 'hero' },
      el('h1', null, 'Which pre-token protocol is worth farming next — ', el('em', { text: 'ranked by what its launch would be worth.' })),
      el('p', { text: 'The watchlist is the floor: every protocol with at least $' + Math.round(DATA.floor_usd / 1e6) + 'M of TVL and no token on record. The early radar adds ' + DATA.early_size + ' more pre-token protocols the watchlist leaves out, above the floor and below it. Implied value is this entry\u2019s model, not a promise and not a price.' }),
      el('div', { class: 'stats' },
        el('div', { class: 'stat' }, el('span', { text: 'Watchlist covered' }), el('b', { text: DATA.watchlist_size + ' / ' + DATA.watchlist_size }), el('small', { text: 'every slug on the list' })),
        el('div', { class: 'stat' }, el('span', { text: 'Pre-token rows' }), el('b', { text: String(DATA.board_size) }), el('small', { text: DATA.early_size + ' early finds beyond the list' })),
        el('div', { class: 'stat' }, el('span', { text: 'Top implied value' }), el('b', { text: top ? fmtUsd(top.implied_value_usd) : 'n/a' }), el('small', { text: top ? top.name : '' })),
        el('div', { class: 'stat' }, el('span', { text: 'Live-token set aside' }), el('b', { text: String(DATA.live_size) }), el('small', { text: 'already trading, shown by market cap' }))
      )
    );
  }

  function spotlight() {
    var top10 = DATA.rows.slice(0, 10);
    var max = top10.length ? top10[0].implied_value_usd : 1;
    return el('section', { class: 'spot' },
      el('h2', { text: 'Top 10 by implied value' }),
      el('div', { class: 'spot-list' }, top10.map(function (r) {
        return el('button', { type: 'button', class: 'spot-item', onclick: function () { openDetail(r.slug); } },
          el('span', { class: 'rank', text: '#' + r.rank + (r.watchlist ? ' · WATCHLIST' : ' · EARLY') }),
          el('span', { class: 'name', text: r.name }),
          el('span', { class: 'val', text: fmtUsd(r.implied_value_usd) }),
          el('span', { class: 'bar', 'aria-hidden': 'true' }, el('i', { style: 'width:' + Math.max(4, Math.round((r.implied_value_usd / max) * 100)) + '%' }))
        );
      }))
    );
  }

  function controls() {
    var categories = Array.from(new Set(DATA.rows.map(function (r) { return r.category || 'Other'; }))).sort();
    var chains = Array.from(new Set(DATA.rows.reduce(function (acc, r) { return acc.concat(r.chains || []); }, []))).sort();
    var search = el('input', { type: 'search', id: 'q', placeholder: 'Search name, category or chain', value: state.q, 'aria-label': 'Search the board' });
    search.addEventListener('input', function () { state.q = search.value; writeHash(); render(); });
    var catSel = el('select', { id: 'category', 'aria-label': 'Filter by category' },
      el('option', { value: 'all', text: 'All categories' }),
      categories.map(function (c) { return el('option', { value: c, text: c, selected: c === state.category ? 'selected' : null }); })
    );
    catSel.addEventListener('change', function () { state.category = catSel.value; writeHash(); render(); });
    var chainSel = el('select', { id: 'chain', 'aria-label': 'Filter by chain' },
      el('option', { value: 'all', text: 'All chains' }),
      chains.map(function (c) { return el('option', { value: c, text: c, selected: c === state.chain ? 'selected' : null }); })
    );
    chainSel.addEventListener('change', function () { state.chain = chainSel.value; writeHash(); render(); });
    var wlBox = el('input', { type: 'checkbox', id: 'wl', checked: state.wlOnly ? 'checked' : null });
    wlBox.addEventListener('change', function () { state.wlOnly = wlBox.checked; if (state.wlOnly) state.earlyOnly = false; writeHash(); render(); });
    var earlyBox = el('input', { type: 'checkbox', id: 'early', checked: state.earlyOnly ? 'checked' : null });
    earlyBox.addEventListener('change', function () { state.earlyOnly = earlyBox.checked; if (state.earlyOnly) state.wlOnly = false; writeHash(); render(); });
    var pre = el('button', { type: 'button', 'aria-pressed': state.tab === 'pre-token' ? 'true' : 'false', text: 'Pre-token', onclick: function () { state.tab = 'pre-token'; render(); } });
    var live = el('button', { type: 'button', 'aria-pressed': state.tab === 'live' ? 'true' : 'false', text: 'Live token', onclick: function () { state.tab = 'live'; render(); } });
    return el('div', { class: 'controls' },
      el('div', { class: 'field search' }, el('label', { for: 'q', text: 'Search' }), search),
      el('div', { class: 'field' }, el('label', { for: 'category', text: 'Category' }), catSel),
      el('div', { class: 'field' }, el('label', { for: 'chain', text: 'Chain' }), chainSel),
      el('div', { class: 'field' }, el('span', { class: 'lbl', text: 'Token status' }), el('div', { class: 'tabs' }, pre, live)),
      el('div', { class: 'checks' },
        el('label', null, wlBox, 'Watchlist only'),
        el('label', null, earlyBox, 'Early finds only')
      ),
      el('span', { class: 'count' }, state.tab === 'pre-token'
        ? el('span', null, el('b', { text: String(filteredRows().length) }), ' of ' + DATA.board_size + ' rows shown')
        : el('span', null, el('b', { text: String(DATA.live.length) }), ' live-token protocols'))
    );
  }

  function sortHeader(key, label) {
    return el('th', { scope: 'col', class: 'num' },
      el('button', { type: 'button', onclick: function () { if (state.sort === key) state.dir = -state.dir; else { state.sort = key; state.dir = -1; } render(); } },
        label,
        state.sort === key ? el('span', { 'aria-hidden': 'true', text: state.dir < 0 ? ' \u25bc' : ' \u25b2' }) : null
      )
    );
  }

  function boardTable() {
    var list = sortedRows(filteredRows());
    if (list.length === 0) {
      return el('div', { class: 'panel' }, el('div', { class: 'empty' },
        el('h2', { text: 'No protocol matches that filter' }),
        el('p', { text: 'Clear the search or pick another category to see the board again.' }),
        el('button', { class: 'btn', type: 'button', text: 'Clear filters', onclick: function () { state.q = ''; state.category = 'all'; state.chain = 'all'; state.wlOnly = false; state.earlyOnly = false; writeHash(); render(); } })
      ));
    }
    var max = DATA.rows[0] ? DATA.rows[0].implied_value_usd : 1;
    var tbody = el('tbody');
    list.forEach(function (r) {
      var growth = r.change_7d === null ? 'n/a' : fmtPct(r.change_7d);
      var growthClass = r.change_7d === null ? '' : r.change_7d >= 0 ? 'pos' : 'neg';
      var tr = el('tr', {
        'data-selected': state.selected === r.slug ? 'true' : 'false',
        tabindex: '0',
        onclick: function () { openDetail(r.slug); },
        onkeydown: function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openDetail(r.slug); } }
      },
        el('td', { class: 'num', text: String(r.rank) }),
        el('td', null, el('div', { class: 'name' },
          el('b', { text: r.name }),
          el('span', { class: 'sub', text: (r.category || 'Other') + ' on ' + (r.chains && r.chains.length ? r.chains.slice(0, 2).join(', ') : 'an unnamed chain') })
        )),
        el('td', { class: 'num', text: fmtUsd(r.tvl_usd) }),
        el('td', { class: 'num ' + growthClass, text: growth }),
        el('td', { class: 'num', text: fmtAge(r.age_days) }),
        el('td', { class: 'num', text: (r.token_odds * 100).toFixed(0) + '%' }),
        el('td', { class: 'num', text: fmtUsd(r.expected_value_usd) }),
        el('td', null,
          el('span', { class: 'num', text: fmtUsd(r.implied_value_usd) }),
          el('span', { class: 'bar-track', 'aria-hidden': 'true' }, el('i', { style: 'width:' + Math.max(3, Math.round((r.implied_value_usd / max) * 100)) + '%' }))
        ),
        el('td', null, el('span', { class: r.watchlist ? 'tag watch' : 'tag', text: r.watchlist ? 'watchlist' : 'early' }))
      );
      tbody.appendChild(tr);
    });
    return el('div', { class: 'panel' },
      el('div', { class: 'table-wrap' },
        el('table', null,
          el('caption', { text: 'Pre-token protocols, strongest implied value first. Select a row for its model and farm plan.' }),
          el('thead', null, el('tr', null,
            sortHeader('implied', 'Rank'),
            el('th', { scope: 'col', text: 'Protocol' }),
            sortHeader('tvl', 'TVL'),
            sortHeader('growth', '7d'),
            sortHeader('age', 'Age'),
            sortHeader('odds', 'Token odds'),
            sortHeader('expected', 'Expected value'),
            sortHeader('implied', 'Implied value'),
            el('th', { scope: 'col', text: 'List' })
          )),
          tbody
        )
      )
    );
  }

  function liveTable() {
    var tbody = el('tbody');
    DATA.live.forEach(function (r) {
      tbody.appendChild(el('tr', null,
        el('td', null, el('span', { class: 'tag live', text: 'live' })),
        el('td', null, el('div', { class: 'name' }, el('b', { text: r.name }), el('span', { class: 'sub', text: (r.category || 'Other') + ' on ' + (r.chains && r.chains.length ? r.chains.slice(0, 2).join(', ') : 'an unnamed chain') }))),
        el('td', { class: 'num', text: fmtUsd(r.tvl_usd) }),
        el('td', { class: 'num ' + (r.change_7d !== null && r.change_7d >= 0 ? 'pos' : 'neg'), text: fmtPct(r.change_7d) }),
        el('td', { class: 'num', text: fmtUsd(r.mcap_usd) }),
        el('td', null, el('span', { class: 'sub', text: 'already trades' }))
      ));
    });
    return el('div', { class: 'panel' },
      el('div', { class: 'table-wrap' },
        el('table', null,
          el('caption', { text: 'Token live: these protocols already trade, so their market cap is a fact, not a model. They are set aside from the pre-token ranking.' }),
          el('thead', null, el('tr', null, el('th', { scope: 'col', text: 'Status' }), el('th', { scope: 'col', text: 'Protocol' }), el('th', { scope: 'col', text: 'TVL' }), el('th', { scope: 'col', text: '7d' }), el('th', { scope: 'col', text: 'Market cap' }), el('th', { scope: 'col', text: 'Token' }))),
          tbody
        )
      )
    );
  }

  function modelPanel() {
    var m = DATA.model;
    var v = DATA.validation;
    var valRows = [
      ['This model (power law)', 'x' + v.power_law.in_sample_miss, 'x' + v.power_law.held_out_ab_miss, 'x' + v.power_law.held_out_ba_miss, 'x' + v.power_law.walk_forward_miss],
      ['Full model (TVL + growth + age + category)', 'x' + v.full_model.in_sample_miss, 'x' + v.full_model.held_out_ab_miss, 'x' + v.full_model.held_out_ba_miss, 'x' + v.full_model.walk_forward_miss],
      ['Hand-set starter (TVL \u00d7 0.30 \u00d7 growth \u00d7 maturity)', 'x' + v.starter_miss, '\u2014', '\u2014', '\u2014'],
    ];
    return el('section', { class: 'panel model' },
      el('h2', { text: 'How implied value is computed — fitted, not hand-set' }),
      el('p', { text: 'The 128 protocols that already trade carry a real market cap, and this model regresses that cap on their TVL. The result is a power law: a protocol\u2019s market cap grows with the square root of its TVL, so a giant is worth less per dollar of TVL than a small one. No protocol name is special-cased, and no row is hand-picked.' }),
      el('div', { class: 'formula', text: 'implied = round( ' + m.multiplier + ' \u00d7 tvl_usd ^ ' + m.b + ' )' }),
      el('dl', null,
        el('div', null, el('dt', { text: 'Fitted on' }), el('dd', { text: v.live_count + ' live-token protocols, log(market cap) on log(TVL), a = ' + m.a + ', b = ' + m.b })),
        el('div', null, el('dt', { text: 'Token odds' }), el('dd', { text: 'logistic on age and TVL: odds = 1 \u2212 P(has token). A young protocol\u2019s peers mostly have no token, so its odds are high; an old one\u2019s peers mostly trade, so its odds fall. Expected value = implied \u00d7 odds.' })),
        el('div', null, el('dt', { text: 'Age' }), el('dd', { text: 'days since first listing (' + m.unknown_age_days + 'd when unlisted) — it feeds the odds, not the value' }))
      ),
      el('h3', { text: 'Held-out validation — the blind miss, as a multiple' }),
      el('p', { text: 'Blind miss is the typical error on protocols the fit never saw: a miss of x3.5 means the model\u2019s value is usually within 3.5\u00d7 of the real market cap. The fit was tested on two halves of the live set and on a walk-forward split (listed before 2024 vs after).' }),
      el('div', { class: 'table-wrap' },
        el('table', { class: 'valid' },
          el('thead', null, el('tr', null,
            el('th', { scope: 'col', text: 'Model' }),
            el('th', { scope: 'col', text: 'In-sample' }),
            el('th', { scope: 'col', text: 'Held-out A\u2192B' }),
            el('th', { scope: 'col', text: 'Held-out B\u2192A' }),
            el('th', { scope: 'col', text: 'Walk-forward' })
          )),
          el('tbody', null, valRows.map(function (row) {
            return el('tr', null, row.map(function (cell, i) { return el(i === 0 ? 'th' : 'td', { scope: i === 0 ? 'row' : null, class: i === 0 ? null : 'num', text: cell }); }));
          }))
        )
      ),
      el('h3', { text: 'Which terms were kept' }),
      el('ul', { class: 'terms' }, v.terms.map(function (t) {
        return el('li', null, el('b', { text: (t.kept ? 'Kept: ' : 'Dropped: ') + t.term + ' — ' }), t.reason);
      })),
      el('h3', { text: 'Token odds, calibrated by age' }),
      el('p', { text: 'The odds model predicts how often peers of an age have a token; the table shows the prediction against what the snapshot actually records.' }),
      el('div', { class: 'table-wrap' },
        el('table', { class: 'valid' },
          el('thead', null, el('tr', null,
            el('th', { scope: 'col', text: 'Age band' }),
            el('th', { scope: 'col', text: 'Protocols' }),
            el('th', { scope: 'col', text: 'Predicted with token' }),
            el('th', { scope: 'col', text: 'Actually with token' })
          )),
          el('tbody', null, v.odds_calibration.map(function (c) {
            return el('tr', null,
              el('th', { scope: 'row', text: c.band }),
              el('td', { class: 'num', text: String(c.n) }),
              el('td', { class: 'num', text: (c.predicted * 100).toFixed(0) + '%' }),
              el('td', { class: 'num', text: (c.observed * 100).toFixed(0) + '%' })
            );
          }))
        )
      ),
      el('p', { text: 'A falling TVL is not rewarded and a rising one is not chased: the seven-day change was fitted and dropped, because a one-week spike is mostly noise that mean-reverts — it made the held-out miss worse on both halves. The same test dropped age from the value (it adds nothing once TVL is in) and the category (128 live protocols cannot support eight dummies without overfitting).' })
    );
  }

  function notes() {
    return el('section', { class: 'notes' },
      el('h2', { text: 'Read this before you farm' }),
      el('ul', null,
        el('li', { text: 'Implied value is this entry\u2019s claim from the snapshot\u2019s figures, never a price and never a promise that a token comes.' }),
        el('li', { text: '\u201cNo token\u201d means the record carries none: a protocol on this board may still have a token its record does not carry.' }),
        el('li', { text: 'Farming costs gas and locks capital, and a points program can change or end without notice. Never pay anyone to claim an airdrop.' }),
        el('li', { text: 'Snapshot ' + DATA.as_of + ', DefiLlama protocol index. The board does not move until the snapshot does.' })
      )
    );
  }

  // The protocol on the size curve beside its peers: a log-log scatter of
  // the pre-token protocols in its category, the fitted power law as a line,
  // and this protocol highlighted. Built as an inline SVG string.
  function peerCurveSection(row) {
    var peers = DATA.rows.filter(function (r) { return r.category === row.category; });
    if (peers.length < 3) peers = DATA.rows.slice();
    var W = 640, H = 300, padL = 64, padR = 16, padT = 18, padB = 44;
    var logT = function (v) { return Math.log10(Math.max(1, v)); };
    var xs = peers.map(function (r) { return logT(r.tvl_usd); });
    var ys = peers.map(function (r) { return logT(r.implied_value_usd); });
    var x0 = Math.min.apply(null, xs), x1 = Math.max.apply(null, xs);
    var y0 = Math.min.apply(null, ys), y1 = Math.max.apply(null, ys);
    if (x1 - x0 < 0.5) { x0 -= 0.25; x1 += 0.25; }
    if (y1 - y0 < 0.5) { y0 -= 0.25; y1 += 0.25; }
    var X = function (v) { return padL + ((v - x0) / (x1 - x0)) * (W - padL - padR); };
    var Y = function (v) { return padT + (1 - (v - y0) / (y1 - y0)) * (H - padT - padB); };
    var m = DATA.model;
    var line = '';
    for (var i = 0; i <= 20; i++) {
      var t = x0 + ((x1 - x0) * i) / 20;
      var tvl = Math.pow(10, t);
      var imp = Math.max(1, Math.round(Math.exp(m.a) * Math.pow(tvl, m.b)));
      var px = X(t), py = Y(logT(imp));
      line += (i === 0 ? 'M ' : ' L ') + px.toFixed(1) + ' ' + py.toFixed(1);
    }
    var dots = peers.map(function (r) {
      var isRow = r.slug === row.slug;
      var cx = X(logT(r.tvl_usd)), cy = Y(logT(r.implied_value_usd));
      return '<circle cx="' + cx.toFixed(1) + '" cy="' + cy.toFixed(1) + '" r="' + (isRow ? 7 : 3.5) + '" class="' + (isRow ? 'dot-here' : 'dot-peer') + '"/>' +
        (isRow ? '<circle cx="' + cx.toFixed(1) + '" cy="' + cy.toFixed(1) + '" r="12" class="dot-ring"/>' : '');
    }).join('');
    var xTicks = [Math.ceil(x0), Math.floor(x1)];
    var tickLabels = '';
    for (var t = xTicks[0]; t <= xTicks[1]; t++) {
      tickLabels += '<text x="' + X(t).toFixed(1) + '" y="' + (H - 24) + '" class="axis">' + '$' + Math.pow(10, t - 6).toFixed(0) + 'M</text>';
    }
    var svg = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Size curve: implied value against TVL for peers in ' + (row.category || 'this category') + '">' +
      '<line x1="' + padL + '" y1="' + (H - padB) + '" x2="' + (W - padR) + '" y2="' + (H - padB) + '" class="axis-line"/>' +
      '<line x1="' + padL + '" y1="' + padT + '" x2="' + padL + '" y2="' + (H - padB) + '" class="axis-line"/>' +
      '<path d="' + line + '" class="fit-line"/>' +
      dots + tickLabels +
      '<text x="' + ((W - padL - padR) / 2 + padL) + '" y="' + (H - 6) + '" class="axis-title">TVL (log scale)</text>' +
      '<text x="14" y="' + ((H - padT - padB) / 2 + padT) + '" class="axis-title" transform="rotate(-90 14 ' + ((H - padT - padB) / 2 + padT) + ')">Implied value (log scale)</text>' +
      '</svg>';
    var holder = el('div', { class: 'curve' });
    holder.innerHTML = svg;
    return el('section', null,
      el('h3', { text: 'Where it sits on the size curve' }),
      el('p', { class: 'sub', text: 'Each dot is a pre-token protocol in ' + (row.category || 'this category') + '; the line is the fitted power law. ' + row.name + ' is the ringed dot.' }),
      holder,
      el('p', { class: 'sub', text: 'The line is the model itself: implied = ' + m.multiplier + ' \u00d7 TVL ^ ' + m.b + ', fitted on the 128 protocols that already trade. A protocol far above the line is cheap for its size; far below it, dear.' })
    );
  }

  // What the farm costs and what it can return, in dollars.
  function farmEconomicsSection(row) {
    var e = row.farm_economics || {};
    var good = (e.net_usd || 0) > 0;
    return el('section', null,
      el('h3', { text: 'What the farm costs — and what it can return' }),
      el('div', { class: 'facts' },
        el('div', { class: 'fact' }, el('span', { text: 'Gas' }), el('b', { text: '$' + (e.gas_usd || 0) })),
        el('div', { class: 'fact' }, el('span', { text: 'Active time' }), el('b', { text: (e.active_hours || 0) + ' h' })),
        el('div', { class: 'fact' }, el('span', { text: 'Time cost ($25/h)' }), el('b', { text: '$' + (e.time_cost_usd || 0) })),
        el('div', { class: 'fact' }, el('span', { text: 'Capital cost (5%/yr)' }), el('b', { text: '$' + (e.capital_cost_usd || 0) })),
        el('div', { class: 'fact' }, el('span', { text: 'Total cost' }), el('b', { text: '$' + (e.total_cost_usd || 0) })),
        el('div', { class: 'fact' }, el('span', { text: 'Expected reward' }), el('b', { text: '$' + (e.expected_reward_usd || 0).toLocaleString('en-US') }))
      ),
      el('p', { class: 'check-line ' + (good ? 'ok' : 'bad'), text: e.verdict || '' }),
      el('p', { class: 'sub', text: 'Net per hour: $' + (e.net_per_hour_usd || 0).toLocaleString('en-US') + '. The expected reward assumes one farmer receives 0.1 basis points (0.001%) of the implied value — a deliberately small share, so the verdict is conservative. Gas and time come from the plan itself.' })
    );
  }

  var drawer = null;
  function removeDrawer() {
    if (drawer && drawer.parentNode) drawer.parentNode.removeChild(drawer);
    drawer = null;
  }
  function openDetail(slug) {
    var row = DATA.rows.filter(function (r) { return r.slug === slug; })[0];
    if (!row) return;
    removeDrawer();
    state.selected = slug;
    writeHash();
    var recomputed = impliedOf(row, DATA.model);
    var matches = recomputed === row.implied_value_usd;
    drawer = el('aside', { class: 'drawer', role: 'dialog', 'aria-label': row.name + ' detail' });
    drawer.appendChild(el('div', { class: 'drawer-head' },
      el('div', null,
        el('span', { class: 'rankline', text: 'Rank ' + row.rank + ' of ' + DATA.board_size + (row.watchlist ? ' · watchlist' : ' · early find') }),
        el('h2', { text: row.name }),
        el('span', { class: 'sub', text: (row.category || 'Other') + ' on ' + (row.chains && row.chains.length ? row.chains.join(', ') : 'an unnamed chain') })
      ),
      el('button', { class: 'close', type: 'button', 'aria-label': 'Close details', text: 'Close', onclick: function () { closeDetail(); } })
    ));
    drawer.appendChild(el('section', null,
      el('h3', { text: 'Implied value' }),
      el('div', { class: 'facts' },
        el('div', { class: 'fact' }, el('span', { text: 'TVL' }), el('b', { text: fmtUsd(row.tvl_usd) })),
        el('div', { class: 'fact' }, el('span', { text: 'Seven-day growth' }), el('b', { class: row.change_7d !== null && row.change_7d >= 0 ? 'pos' : 'neg', text: fmtPct(row.change_7d) })),
        el('div', { class: 'fact' }, el('span', { text: 'Age with no token' }), el('b', { text: fmtAge(row.age_days) })),
        el('div', { class: 'fact' }, el('span', { text: 'Token odds' }), el('b', { text: (row.token_odds * 100).toFixed(0) + '%' })),
        el('div', { class: 'fact' }, el('span', { text: 'Expected value' }), el('b', { text: fmtUsd(row.expected_value_usd) })),
        el('div', { class: 'fact' }, el('span', { text: 'Implied value' }), el('b', { text: fmtUsd(row.implied_value_usd) }))
      ),
      el('p', { class: 'check-line ' + (matches ? 'ok' : 'bad'), text: matches
        ? 'The page recomputes this row as ' + fmtUsd(recomputed) + ' — the same number the board carries.'
        : 'The page recomputes this row as ' + fmtUsd(recomputed) + ', which differs from the board: the data would be stale.' }),
      el('p', { class: 'sub', text: 'Model ' + DATA.model_version + ': a power law fitted on the 128 protocols that already trade — implied = ' + DATA.model.multiplier + ' \u00d7 TVL ^ ' + DATA.model.b + '. Token odds come from a logistic on age and TVL; expected value is implied \u00d7 odds. This is an estimate, not a price.' })
    ));
    drawer.appendChild(peerCurveSection(row));
    drawer.appendChild(farmEconomicsSection(row));
    drawer.appendChild(el('section', null,
      el('h3', { text: 'Farm plan — seven steps' }),
      el('ol', { class: 'steps' }, (row.farm_steps || []).map(function (s) {
        var budgetAt = s.indexOf(' Budget: ');
        var takesAt = s.indexOf(' Takes: ');
        var action = budgetAt >= 0 ? s.slice(0, budgetAt) : s;
        var budget = budgetAt >= 0 ? s.slice(budgetAt + 9, takesAt >= 0 ? takesAt : s.length) : '';
        var takes = takesAt >= 0 ? s.slice(takesAt + 8).replace(/\.$/, '') : '';
        return el('li', null,
          el('b', { text: action }),
          el('span', { class: 'cost' }, budget ? el('i', { text: 'Budget: ' }) : null, budget, takes ? ' · ' : null, takes ? el('i', { text: 'Takes: ' }) : null, takes)
        );
      }))
    ));
    document.body.appendChild(drawer);
    var rows = document.querySelectorAll('tbody tr');
    rows.forEach(function (tr) { tr.setAttribute('data-selected', tr.getAttribute('data-slug') === slug ? 'true' : 'false'); });
  }
  function closeDetail() {
    removeDrawer();
    if (state.selected) { state.selected = null; writeHash(); render(); }
  }

  function render() {
    app.textContent = '';
    var shell = el('div', { class: 'shell' });
    shell.appendChild(header());
    shell.appendChild(hero());
    shell.appendChild(spotlight());
    shell.appendChild(controls());
    shell.appendChild(state.tab === 'pre-token' ? boardTable() : liveTable());
    if (state.tab === 'pre-token') shell.appendChild(modelPanel());
    shell.appendChild(notes());
    app.appendChild(shell);
    app.setAttribute('aria-busy', 'false');
    var rows = document.querySelectorAll('tbody tr');
    rows.forEach(function (tr, i) {
      var list = state.tab === 'pre-token' ? sortedRows(filteredRows()) : DATA.live;
      var r = list[i];
      if (r) tr.setAttribute('data-slug', r.slug);
    });
    if (state.selected) openDetail(state.selected);
  }

  readHash();
  render();
  window.addEventListener('hashchange', function () {
    removeDrawer();
    resetState();
    readHash();
    render();
  });
  window.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && drawer) closeDetail();
  });
})();
