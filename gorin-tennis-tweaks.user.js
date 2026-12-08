// ==UserScript==
// @name         Gorin Tennis Tweaks (CourtReserve)
// @namespace    https://app.courtreserve.com
// @version      0.26
// @description  Gorin Sports events list: open classes filtered by location, type, level, time and price; plus a Courts view of free court time at Bellevue and Redmond side by side, with prices.
// @author       haakon
// @homepageURL  https://github.com/haakons/GorinTennisTweaks
// @downloadURL  https://raw.githubusercontent.com/haakons/GorinTennisTweaks/main/gorin-tennis-tweaks.user.js
// @updateURL    https://raw.githubusercontent.com/haakons/GorinTennisTweaks/main/gorin-tennis-tweaks.user.js
// @match        https://app.courtreserve.com/*
// @match        https://mobileapp.courtreserve.com/*
// @run-at       document-start
// @grant        none
// ==/UserScript==

(function () {
  'use strict';

  // ---------- Config (edit here) ----------
  const ORG = '7306';
  // Locations are read from the site's category names ("BELLEVUE ADULT TENNIS CLINIC" -> Bellevue): the text before the type.
  // Which ones you care about is set once in the panel (gear next to "Location"); the first is the preferred/closest one.
  const DEFAULT_LOCATIONS = ['bellevue', 'redmond'];
  // Location colors, in the order you picked them. No greens or reds: green means cheap/good and red means pricy, and
  // no blue, which marks "on" in the other buttons.
  const PALETTE = ['#6a4fc2', '#d9822b', '#8b5e3c', '#a0469b', '#4a6278', '#b8860b'];
  const TYPES = [
    // label: full name (tooltip); btn: the Type button's section; short: shown on each row
    { id: 'pointplay', label: 'Adult Point Play', btn: 'Adult PP', short: 'Point Play', re: /adult\s+point\s*play/i },
    { id: 'clinic', label: 'Adult Clinic', btn: 'Adult Clinic', short: 'Clinic', re: /adult\s+(tennis\s+)?clinic/i },
    // Junior: the "<LOCATION> JUNIOR TENNIS PROGRAM" categories, but only events juniorOk() keeps (13+ / all ages, not intro).
    // __crtm.juniors() in the console lists every name and whether it passes.
    { id: 'juniorpp', label: 'Junior: 13+ and all ages, no intro/beginner', btn: 'Junior', short: 'Junior',
      re: /junior\s+(tennis\s+program|point\s*play)/i, keep: (name) => juniorOk(name) },
  ];
  // A junior event is shown if its name says 13+ or ALL AGES, and has no under-age marker (U12, 12U, U12/U14...) and
  // isn't intro/beginner. So "13+ VARSITY (601/602)" and "HIGH PERFORMANCE ALL AGES POINT PLAY" show; "HIGH PERFORMANCE
  // U12", "13+ INTRO STEP 1" and "FULL TIME STRATEGY & TACTICS" don't.
  const JUNIOR_AGE_RE = /\b13\s*\+|\ball\s+ages\b/i;
  const JUNIOR_SKIP_RE = /\bu\d{1,2}\b|\b\d{1,2}u\b|\bintro\b|\bbeginner\b/i;
  const juniorOk = (name) => JUNIOR_AGE_RE.test(name) && !JUNIOR_SKIP_RE.test(name);
  // Your NTRP level range is set in the panel (defaults below). Events whose stated range overlaps it are "fit"; entirely above
  // = "too high"; entirely below (or "intro") = "too low"; both hidden unless you tick the chips.
  const LEVEL_STEPS = [1.0, 1.5, 2.0, 2.5, 3.0, 3.5, 4.0, 4.5, 5.0, 5.5];
  const PRICEY_1HR_MIN = 50; // a 1 hr (or shorter) session at or above this drop-in price is expensive; 1.5 hr is not flagged
  const GOOD_DEAL_MAX = 40; // per-session price at or under this for 1.5 hr or longer is marked a deal
  const AFTERNOON_FROM = 12; // hour (24h): start times from here are afternoon; before it, morning
  const EVENING_FROM = 17; // hour (24h): start times from here are evening
  const TIMES = [
    { id: 'morning', label: 'Morning', title: `starts before ${AFTERNOON_FROM % 12 || 12}${AFTERNOON_FROM >= 12 ? 'pm' : 'am'}` },
    { id: 'afternoon', label: 'Afternoon', title: `starts ${AFTERNOON_FROM % 12 || 12}–${EVENING_FROM % 12 || 12}pm` },
    { id: 'evening', label: 'Evening', title: `starts ${EVENING_FROM % 12 || 12}pm or later` },
  ];
  const COSTS = [
    { id: 'cheap', label: '👍 Cheap', title: `1.5 hr or more at ${'$' + GOOD_DEAL_MAX} or less` },
    { id: 'regular', label: 'Regular', title: 'neither cheap nor expensive' },
    { id: 'expensive', label: '💸 Pricy', title: `1 hr at ${'$' + PRICEY_1HR_MIN} or more` },
  ];
  // The Level button's sections are labeled with your range from Settings, e.g. "< 3.0 | 3.0–4.0 | > 4.0".
  const levelOpts = (lo, hi) => [
    { id: 'low', label: `< ${lo.toFixed(1)}`, title: `Low: the event's whole range is below ${lo.toFixed(1)} (or intro)` },
    { id: 'fit', label: `${lo.toFixed(1)}–${hi.toFixed(1)}`, title: 'Just right: the event\'s range overlaps yours' },
    { id: 'high', label: `> ${hi.toFixed(1)}`, title: `High: the event's whole range is above ${hi.toFixed(1)}` },
  ];
  // ---------- Courts view ----------
  // The two court schedulers (Book a Court) shown side by side. sId is the site's scheduler id.
  const SCHEDULERS = [
    { id: 'bellevue', label: 'Bellevue', sId: 17100 },
    { id: 'redmond', label: 'Redmond', sId: 17101 },
  ];
  const COURT_SKIP_RE = /\bkid/i; // courts whose name matches are left out (the kids' courts)
  const COURT_DURS = [
    { id: '60', label: '1 hr' },
    { id: '90', label: '1.5 hr' },
    { id: '120', label: '2 hr' },
  ];
  // Price tiers, relative to the prices the site quoted for that location and length: the range lowest..highest is split
  // in thirds; the bottom third is off-peak, the top third prime, the middle regular.
  const COURT_COSTS = [
    { id: 'offpeak', label: '👍 Off-peak', title: 'bottom third of the prices seen for this location and length' },
    { id: 'regular', label: 'Regular', title: 'middle third of the prices seen' },
    { id: 'prime', label: '💸 Prime', title: 'top third of the prices seen for this location and length' },
  ];
  const COURT_DAYS = 8; // today + the 7 days ahead the site lets members book
  const BACKEND = 'https://backend.courtreserve.com'; // used if the page doesn't say (window.GLOBAL_CONST.BACKEND_URL)
  const COURT_CACHE_MS = 60 * 1000;
  const PRICE_TTL_MS = 14 * 864e5; // a quoted price is reused for this long (same location, weekday, start, length)
  const PRICE_KEY = 'crtm:prices:v1';
  const COSTTPL_KEY = 'crtm:costtpl:v1';
  const COST_EP = /Api_CalculateReservationCost/i;

  const DAYS_AHEAD = 14;
  const CACHE_MS = 90 * 1000;
  const DEFAULT_PREFS = {
    locations: DEFAULT_LOCATIONS, // which locations are switched on (the button lists every location the site has)
    types: ['pointplay', 'clinic'],
    dates: [], // 'YYYY-MM-DD'; empty = each event's next date
    levelLo: 2.5,
    levelHi: 4.0,
    full: false, // take over the whole page
    times: ['morning', 'afternoon', 'evening'], // empty = any time
    costs: ['cheap', 'regular'], // empty = any price
    twoCol: true, // Bellevue left, Redmond right; on until you change it (twoColChosen)
    twoColChosen: false,
    levels: ['fit'], // low / fit / high; empty = any level
    collapsed: false,
    mode: 'classes', // 'classes' | 'courts'
    courtLocs: SCHEDULERS.map((s) => s.id),
    courtDur: 60, // minutes
    courtCosts: ['offpeak', 'regular', 'prime'], // empty = any price
    courtDates: [], // 'YYYY-MM-DD'; empty = today
  };
  const PREFS_KEY = 'crtm:prefs:v2';
  const EP = '/Online/EventsApi/ApiLoadEvents/';

  // ---------- Always "open only" ----------
  // 1) Pre-seed the site's own saved filter so its "hide full/ineligible" toggle shows ON.
  try {
    const k = 'Online_EventList_React_' + ORG;
    const cur = JSON.parse(localStorage.getItem(k) || 'null');
    if (!cur || !cur.filters || cur.filters.hideFullAndIneligible !== true) {
      localStorage.setItem(
        k,
        JSON.stringify({ savedAt: Date.now(), filters: { ...((cur && cur.filters) || {}), hideFullAndIneligible: true } })
      );
    }
  } catch (e) { /* ignore */ }

  // ---------- State ----------
  // Note each running copy, so the panel can warn if more than one is installed (they would fight over the page).
  const VERSION = typeof GM_info !== 'undefined' && GM_info.script ? GM_info.script.version : '?';
  window.__crtmCopies = (window.__crtmCopies || []).concat(VERSION);

  const state = {
    prefs: loadPrefs(),
    template: null, // the page's own ApiLoadEvents request (url, headers, body) — reused for our queries
    categories: [], // [{Id, Name}] from the page's own response
    groups: [], // [{key, label, items}] shown in the panel
    status: 'Waiting for the page to load its event list…',
    busy: false,
    locs: [], // [{id,label,color,idx}] your configured locations
    avail: [], // [{id,label}] every location the site has categories for
    settingsOpen: false, // the Settings dialog (locations you care about, level range, layout)
    court: { groups: [], status: '', busy: false, loaded: false, priceErr: '' },
    costTpl: loadJson(COSTTPL_KEY, null), // the page's own price request (url, body), learned from its booking dialog
  };
  const cache = new Map(); // key -> {t, items, members}
  // The site's session token for its scheduler API. The page sends it as a RequestData header (and keeps the current one in
  // window.requestData); the scheduler also puts one in its bookings URL. Kept in memory only, never logged.
  const tok = { first: '', last: '', q: '' };
  // updateLocs() runs at startup, once the site's categories are known, and whenever your locations change
  let seq = 0;

  // 2) Force it on the page's own request too, and learn the request/response shape from it.
  const origFetch = window.fetch;
  window.fetch = function (input, init) {
    const url = typeof input === 'string' ? input : (input && input.url) || '';
    try { watch(url, init, input); } catch (e) { /* never break the page's request */ }
    if (!url.includes(EP)) return origFetch.apply(this, arguments);
    let body = null;
    try {
      if (init && typeof init.body === 'string') {
        body = JSON.parse(init.body);
        body.HideIneligibleAndFullEvents = true;
        init = Object.assign({}, init, { body: JSON.stringify(body) });
      }
    } catch (e) { /* leave body alone */ }
    if (body && init && init.headers) {
      state.template = { url, headers: toPlain(init.headers), body };
    }
    return origFetch.call(this, input, init).then((res) => {
      res.clone().json().then(learn).catch(() => {});
      return res;
    });
  };

  // Note the page's session token and, when its booking dialog asks for a price, how it asks.
  function watch(url, init, input) {
    const h = toPlain((init && init.headers) || (input && typeof input === 'object' && input.headers) || {});
    const k = Object.keys(h).find((x) => x.toLowerCase() === 'requestdata');
    if (k && h[k]) { if (!tok.first) tok.first = h[k]; tok.last = h[k]; }
    if (/member-expanded/i.test(url)) {
      const m = url.match(/[?&]RequestData=([^&]+)/);
      if (m) tok.q = decodeURIComponent(m[1]);
    }
    const body = init && init.body;
    if (COST_EP.test(url) && body && (typeof body === 'string' || body instanceof URLSearchParams)) learnCost(url, String(body));
  }
  // The booking form sends the price request as JSON ({"Start":"20:30:00","End":"9:30 PM","Date":"2026-12-11",
  // "CourtId":[18092],...}); older pages used a form body. Either is kept as the template (no session token in it).
  function learnCost(url, body) {
    let tpl = null;
    try {
      const o = JSON.parse(body);
      if (o && typeof o === 'object' && 'Start' in o && 'Date' in o) tpl = { url, json: true, body: o, end: String(o.End || ''), date: String(o.Date || '') };
    } catch (e) { /* not JSON */ }
    if (!tpl) {
      const p = new URLSearchParams(body);
      if (!p.has('Start') || !p.has('Date')) return;
      tpl = { url, body, end: p.get('End') || '', date: p.get('Date') || '' };
    }
    state.costTpl = tpl;
    try { localStorage.setItem(COSTTPL_KEY, JSON.stringify(state.costTpl)); } catch (e) { /* ignore */ }
    state.court.priceErr = '';
    if (state.prefs.mode === 'courts') { render(); queuePrices(); }
  }

  function toPlain(h) {
    const o = {};
    if (typeof h.forEach === 'function' && !Array.isArray(h)) h.forEach((v, k) => { o[k] = v; });
    else if (Array.isArray(h)) h.forEach(([k, v]) => { o[k] = v; });
    else Object.assign(o, h);
    return o;
  }

  function learn(json) {
    const d = (json && (json.data || json.Data)) || {};
    const cats = d.allCategories || d.AllCategories;
    if (Array.isArray(cats) && cats.length) {
      state.categories = cats.map((c) => ({ id: c.id != null ? c.id : c.Id, name: c.name != null ? c.name : c.Name }));
    }
    updateLocs();
    render();
    if (state.template && state.categories.length) refresh();
  }

  // ---------- Data ----------
  const lowerFirst = (s) => s.charAt(0).toLowerCase() + s.slice(1);
  const norm = (o) => {
    const r = {};
    for (const k of Object.keys(o || {})) r[lowerFirst(k)] = o[k];
    return r;
  };

  function parseDt(v) {
    if (typeof v !== 'string' || !v) return null;
    const d = new Date(v.replace(' ', 'T'));
    return isNaN(d) ? null : d;
  }

  function enrich(e, members) {
    e.dt = parseDt(e.next_EventStartDateTimeStringDisplay) || parseDt(e.next_EventStartDateTime);
    e.dtEnd = parseDt(e.next_EventEndDateTimeStringDisplay) || parseDt(e.next_EventEndDateTime);
    e.ts = e.dt ? e.dt.getTime() : 0;
    const cat = e.categoryName || '';
    e.locId = catLoc(cat);
    e.type = TYPES.find((t) => t.re.test(cat));
    // Level from the event name: "3.0 - 3.5", "LVL 3.5 - 4.0", "1.5", "INTRO STEP 1" ...
    const nm = String(e.eventName || '');
    const range = nm.match(/(?<![\d.])([1-5]\.[05])\s*(?:-|–|to)\s*([1-5]\.[05])(?!\d)/i);
    const single = nm.match(/(?<![\d.])([1-5]\.[05])(?!\d)/);
    // The level is shown once, as a tag; the matching text (and a "LVL"/"Level" before it) is dropped from the shown name.
    let found = null;
    if (/\bintro\b/i.test(nm)) e.level = { lo: 1, hi: 1.5, text: '' }; // "INTRO" stays in the name
    else if (range) { e.level = { lo: +range[1], hi: +range[2], text: `${range[1]}–${range[2]}` }; found = range[0]; }
    else if (single) { e.level = { lo: +single[1], hi: +single[1], text: single[1] }; found = single[0]; }
    else e.level = null; // e.g. "ALL LEVELS" stays in the name
    e.nameShown = found
      ? nm.replace(new RegExp('(?:\\b(?:lvl|level)\\.?\\s*)?' + found.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'), '')
          .replace(/\s+/g, ' ').replace(/[-–\s]+$/, '').trim()
      : nm.replace(/\s+/g, ' ').trim();
    // Length and price
    e.mins = e.dt && e.dtEnd ? Math.round((e.dtEnd - e.dt) / 60000) : 0;
    const n = Math.max(1, e.totalUpcomingDatesCount || 1);
    const drop = e.allowDropIns && e.occurrencePrice > 0 ? e.occurrencePrice : 0;
    const full = e.allowFullEventPrice && e.entireEventPrice > 0 ? e.entireEventPrice : 0;
    const per = drop; // only drop-in prices count for the $/hr and deal flags
    e.perHr = per && e.mins ? per / (e.mins / 60) : 0;
    e.pricey = per >= PRICEY_1HR_MIN && e.mins > 0 && e.mins <= 60;
    e.deal = per > 0 && per <= GOOD_DEAL_MAX && e.mins >= 90;
    e.drop = drop;
    e.full = full;
    e.n = n;
    const mine = new Set((members || []).map(Number));
    e.mine = (e.registeredReservationMemberIds || []).some((id) => mine.has(Number(id)));
    return e;
  }

  // Locations/types that pass: an empty group means "any of ours".
  function matches(e, p) {
    e.loc = locOf(e);
    if (e.isFull || !e.loc || !e.type) return false;
    if (p.locations.length && !p.locations.includes(e.loc.id)) return false;
    if (p.types.length && !p.types.includes(e.type.id)) return false;
    if (e.type.keep && !e.type.keep(String(e.eventName || ''))) return false;
    if (p.times.length && e.dt && !p.times.includes(timeOf(e))) return false;
    return true;
  }
  const timeOf = (e) => { const h = e.dt.getHours(); return h < AFTERNOON_FROM ? 'morning' : h < EVENING_FROM ? 'afternoon' : 'evening'; };
  const costOf = (e) => (e.deal ? 'cheap' : e.pricey ? 'expensive' : 'regular');

  // "BELLEVUE ADULT TENNIS CLINIC" -> 'bellevue' (the text before the type); '' if the category isn't one of our types.
  const slug = (t) => t.toLowerCase().replace(/[^a-z0-9]+/g, '');
  const titleCase = (t) => t.toLowerCase().replace(/\b[a-z]/g, (c) => c.toUpperCase());
  function catLoc(name) {
    for (const t of TYPES) {
      const m = String(name || '').match(t.re);
      if (m) return slug(name.slice(0, m.index));
    }
    return '';
  }
  const locOf = (e) => state.locs.find((l) => l.id === e.locId);
  // Rebuild state.locs: every location the site has, in a stable order (DEFAULT_LOCATIONS first, then the site's order);
  // each is a section of the Location button. If none of the saved "on" ones exist on this site, all are switched on.
  function updateLocs() {
    const seen = new Map();
    for (const c of state.categories) {
      for (const t of TYPES) {
        const m = String(c.name || '').match(t.re);
        if (m) {
          const raw = c.name.slice(0, m.index).trim();
          if (raw && !seen.has(slug(raw))) seen.set(slug(raw), titleCase(raw));
          break;
        }
      }
    }
    state.avail = [...seen].map(([id, label]) => ({ id, label }));
    const rank = (id) => { const i = DEFAULT_LOCATIONS.indexOf(id); return i < 0 ? DEFAULT_LOCATIONS.length : i; };
    const ids = seen.size ? state.avail.map((a) => a.id).sort((a, b) => rank(a) - rank(b)) : DEFAULT_LOCATIONS.slice();
    state.locs = ids.map((id, i) => ({ id, label: seen.get(id) || titleCase(id), color: PALETTE[i % PALETTE.length], idx: i }));
    const on = state.prefs.locations.filter((id) => ids.includes(id));
    state.prefs.locations = on.length || !state.prefs.locations.length ? on : ids.slice(); // saved ones are all gone: switch all on
  }

  function categoryIds(p) {
    return state.categories
      .filter((c) => {
        const l = state.locs.find((x) => x.id === catLoc(c.name));
        const t = TYPES.find((x) => x.re.test(c.name));
        if (!l || !t) return false;
        if (p.locations.length && !p.locations.includes(l.id)) return false;
        if (p.types.length && !p.types.includes(t.id)) return false;
        return true;
      })
      .map((c) => c.id);
  }

  const pad = (n) => String(n).padStart(2, '0');
  const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

  function upcomingDates() {
    const out = [];
    const t = new Date();
    for (let i = 0; i < DAYS_AHEAD; i++) {
      const d = new Date(t.getFullYear(), t.getMonth(), t.getDate() + i);
      out.push({ key: ymd(d), d, today: i === 0 });
    }
    return out;
  }

  async function query(ids, date) {
    const ck = `${ids.join(',')}|${date || ''}`;
    const hit = cache.get(ck);
    if (hit && Date.now() - hit.t < CACHE_MS) return hit;
    const tpl = state.template;
    const body = Object.assign({}, tpl.body, {
      HideIneligibleAndFullEvents: true,
      EventTypeIdsString: ids.join(','),
      EventTagIdsString: '',
      SessionIdsString: '',
      InstructorIdsString: '',
      FilterText: '',
      TimeOfDayString: '',
      DayOfWeeksString: '',
      MinPrice: null,
      MaxPrice: null,
      ApplyFilterDefaults: false,
      DatesString: date ? '5' : '',
      CustomDate_StartString: date ? `${date}T00:00:00` : null,
      CustomDate_EndString: date ? `${date}T23:59:59` : null,
    });
    const res = await origFetch(tpl.url, {
      method: 'POST',
      headers: tpl.headers,
      credentials: 'include',
      body: JSON.stringify(body),
    });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const json = await res.json();
    if (json.isValid === false || json.IsValid === false) throw new Error('the site rejected the request — reload the page');
    const d = json.data || json.Data || {};
    const list = d.list || d.List || [];
    const members = d.memberIds || d.MemberIds || [];
    const out = { t: Date.now(), items: list.map(norm).map((e) => enrich(e, members)) };
    cache.set(ck, out);
    return out;
  }

  let timer = null;
  function refresh() {
    clearTimeout(timer);
    timer = setTimeout(() => (state.prefs.mode === 'courts' ? doCourts() : doRefresh()), 120);
  }

  async function doRefresh() {
    if (!state.template || !state.categories.length) { render(); return; }
    const my = ++seq;
    const p = state.prefs;
    const ids = categoryIds(p);
    if (!ids.length) { state.groups = []; state.status = 'No matching categories.'; state.busy = false; render(); return; }
    const today = ymd(new Date());
    const dates = p.dates.filter((d) => d >= today).sort();
    state.busy = true;
    state.status = '';
    render();
    try {
      const reqs = dates.length ? dates : [null];
      const results = await Promise.all(reqs.map((d) => query(ids, d)));
      if (my !== seq) return; // a newer refresh superseded this one
      const groups = [];
      reqs.forEach((d, i) => {
        const items = results[i].items.filter((e) => matches(e, p) && (!d || (e.dt && ymd(e.dt) === d)));
        const all = items.sort((a, b) => a.ts - b.ts);
        if (d) groups.push({ key: d, label: dayLabel(parseDt(d + 'T12:00:00')), items: all, forced: true });
        else {
          const byDay = new Map();
          all.forEach((e) => {
            const k = e.dt ? ymd(e.dt) : '?';
            if (!byDay.has(k)) byDay.set(k, []);
            byDay.get(k).push(e);
          });
          byDay.forEach((items2, k) => groups.push({ key: k, label: items2[0].dt ? dayLabel(items2[0].dt) : 'Date unknown', items: items2 }));
        }
      });
      state.groups = groups;
      state.status = '';
    } catch (err) {
      if (my !== seq) return;
      state.groups = [];
      state.status = 'Could not load: ' + (err && err.message ? err.message : err);
    }
    state.busy = false;
    render();
  }

  // ---------- Courts: free court time per location, from the site's own scheduler API ----------
  const tokH = () => (typeof window.requestData === 'string' && window.requestData) || tok.last || '';
  const courtCfg = new Map(); // sId -> {courts, allIds, costTypeId, interval, open, close}
  const courtCache = new Map(); // 'sId|date' -> {t, items}
  const prices = loadJson(PRICE_KEY, {}); // priceKey -> {t, v}
  const priceErrs = new Set(); // keys that failed this session (not retried until reload)

  function loadJson(k, dflt) {
    try { const v = JSON.parse(localStorage.getItem(k) || 'null'); return v == null ? dflt : v; } catch (e) { return dflt; }
  }
  // Every session token the page has shown us, most likely first. Which one the scheduler API takes isn't certain from
  // the events page, so on a 401/403 the next is tried; the pair that works is remembered.
  function tokCands() {
    const tplH = state.template ? Object.entries(state.template.headers || {}).find(([k]) => k.toLowerCase() === 'requestdata') : null;
    const all = [typeof window.requestData === 'string' ? window.requestData : '', tok.last, tok.q, tok.first, tplH ? tplH[1] : ''];
    return [...new Set(all.filter(Boolean))];
  }
  let tokPair = null; // {h, q, auth} that last worked
  const authFails = []; // what was tried for the last failing request (shown by __crtm.courts(); no token values)
  // GET JSON from the scheduler API. url(q) builds the URL with a query token q (if it needs one).
  async function getJson(what, url) {
    const c = tokCands();
    const jwt = typeof window.jwtToken === 'string' && window.jwtToken ? window.jwtToken : '';
    const tries = [];
    if (tokPair) tries.push(tokPair);
    for (const auth of jwt ? [false, true] : [false]) for (const h of c) for (const q of c) tries.push({ h, q, auth });
    const seen = new Set();
    let last = 'no session token on this page yet — reload';
    authFails.length = 0;
    for (const t of tries) {
      const key = `${c.indexOf(t.h)}|${c.indexOf(t.q)}|${t.auth}`;
      if (seen.has(key) || seen.size >= 16) continue;
      seen.add(key);
      const headers = { Accept: 'application/json', 'Content-Type': 'application/json', ReactSubmit: 'true', RequestData: t.h,
        UiCulture: 'en-US', 'X-Requested-By': 'ReactApp', 'X-Requested-With': 'XMLHttpRequest' };
      if (t.auth) headers.Authorization = `Bearer ${jwt}`;
      const res = await origFetch(url(t.q), { headers, credentials: 'include', cache: 'no-store' });
      if (res.status === 401 || res.status === 403) {
        last = 'HTTP ' + res.status;
        authFails.push({ request: what, headerToken: c.indexOf(t.h), urlToken: c.indexOf(t.q), bearer: t.auth, status: res.status });
        continue;
      }
      if (!res.ok) throw new Error(`${what}: HTTP ${res.status}`);
      let j;
      try { j = await res.json(); } catch (e) { throw new Error(`${what}: the site sent a page instead of data — are you signed in? Reload.`); }
      if (j && (j.IsValid === false || j.isValid === false)) throw new Error(`${what}: ${j.Message || j.message || 'the site rejected the request — reload the page'}`);
      tokPair = t;
      return j;
    }
    throw new Error(`${what}: ${last} (tried ${seen.size} ways with ${c.length} token${c.length === 1 ? '' : 's'} from this page)`);
  }
  // "Redmond Court #7 (Singles Court)" -> "#7 Singles"; "Bellevue Singles Court" -> "Singles"
  const courtShort = (label) => String(label || '').replace(/^\s*(bellevue|redmond|tacoma)\s*/i, '').replace(/\bcourt\b/gi, '')
    .replace(/[()]/g, '').replace(/\s+/g, ' ').trim() || label;
  const minsOf = (v, d) => { const x = String(v || '').match(/T(\d\d):(\d\d)/); return x ? +x[1] * 60 + +x[2] : d; };

  async function schedCfg(s) {
    if (courtCfg.has(s.sId)) return courtCfg.get(s.sId);
    const j = await getJson(`${s.label} court list`, () => `/Online/Reservations/Bookings/${ORG}?sId=${s.sId}`);
    const d = norm(j.Data || j.data || {});
    const m = norm(d.model || {});
    const raw = (m.courts || []).map(norm);
    const courts = raw
      .filter((c) => c.canBeBookedOnMemberPortal !== false && !c.isDisabled && !c.isClosed && !COURT_SKIP_RE.test(c.label || ''))
      .map((c) => ({ id: c.id, label: c.label, typeId: c.courtTypeId, short: courtShort(c.label) }));
    if (!courts.length) throw new Error(`no bookable courts found for ${s.label}`);
    const cfg = {
      courts,
      allIds: raw.map((c) => c.id),
      costTypeId: m.costTypeId,
      interval: m.minInterval || 30,
      open: minsOf(m.startTime, 330),
      close: minsOf(m.endTime, 1439),
    };
    courtCfg.set(s.sId, cfg);
    return cfg;
  }

  async function bookings(s, cfg, date) {
    const ck = `${s.sId}|${date}`;
    const hit = courtCache.get(ck);
    if (hit && Date.now() - hit.t < COURT_CACHE_MS) return hit.items;
    const [y, mo, d] = date.split('-').map(Number);
    const D = {
      orgId: +ORG, selectedDate: date, kendoDate: { year: y, month: mo, day: d },
      timeZone: 'America/Los_Angeles', browserTimeZone: Intl.DateTimeFormat().resolvedOptions().timeZone, uiCulture: 'en-US',
      costTypeId: cfg.costTypeId, customSchedulerId: s.sId, selectedCourtIds: cfg.allIds.join(','), selectedInstructorIds: '',
      isAdmin: false, reservationMinInterval: cfg.interval, memberIds: '', memberFamilyId: null, embedCodeId: null,
      hideReservationDetailsOnMemberPortalScheduler: true, openMatchesOnly: false, requestData: '', shortDto: true,
    };
    const base = String((window.GLOBAL_CONST && window.GLOBAL_CONST.BACKEND_URL) || BACKEND).replace(/\/+$/, '');
    const j = await getJson(`${s.label} bookings`, (q) => `${base}/api/scheduler/member-expanded?id=${ORG}&jsonData=${encodeURIComponent(JSON.stringify(Object.assign({}, D, { requestData: q })))}&RequestData=${encodeURIComponent(q)}`);
    const list = Array.isArray(j) ? j : j.Data || j.data || [];
    const items = (Array.isArray(list) ? list : []).map(norm);
    courtCache.set(ck, { t: Date.now(), items });
    return items;
  }

  // Start times (every interval from opening) where at least one court is free for the whole length.
  function freeSlots(cfg, items, date, dur) {
    const busy = new Map(cfg.courts.map((c) => [c.label, []]));
    const wholeOrg = [];
    for (const it of items) {
      if (it.isBookingWindow || it.isDynamicSlot || it.isCanceled) continue; // not bookings
      const a = Date.parse(it.start), b = Date.parse(it.end);
      if (isNaN(a) || isNaN(b)) continue;
      if (it.isOrgClosed) { wholeOrg.push([a, b]); continue; }
      let lab = it.courtLabel || '';
      if (!busy.has(lab)) {
        // "RTC Pickleball 9" is lined on tennis court #9: the same booking, normally also listed under the tennis court.
        const m = lab.match(/pickleball\s+(\d+)/i);
        const c = m && cfg.courts.find((x) => new RegExp('#' + m[1] + '\\b').test(x.label));
        if (c) lab = c.label;
      }
      if (busy.has(lab)) busy.get(lab).push([a, b]);
    }
    const [y, mo, d] = date.split('-').map(Number);
    const close = Math.ceil(cfg.close / cfg.interval) * cfg.interval; // 23:59 means midnight
    const now = Date.now();
    const out = [];
    for (let m = cfg.open; m + dur <= close; m += cfg.interval) {
      const s = new Date(y, mo - 1, d, 0, m), e = new Date(y, mo - 1, d, 0, m + dur);
      if (s.getTime() < now) continue;
      const hits = ([a, b]) => a < e.getTime() && b > s.getTime();
      if (wholeOrg.some(hits)) continue;
      const free = cfg.courts.filter((c) => !busy.get(c.label).some(hits));
      if (free.length) out.push({ m, s, e, free });
    }
    return out;
  }

  function courtDates() {
    const today = ymd(new Date());
    const last = ymd(new Date(Date.now() + (COURT_DAYS - 1) * 864e5));
    const ds = state.prefs.courtDates.filter((d) => d >= today && d <= last).sort();
    return ds.length ? ds : [today];
  }
  const courtScheds = () => SCHEDULERS.filter((s) => !state.prefs.courtLocs.length || state.prefs.courtLocs.includes(s.id));

  async function doCourts() {
    const my = ++seq;
    const p = state.prefs;
    const C = state.court;
    if (!tokH()) { C.status = 'Waiting for the site to sign this page in…'; C.loaded = false; render(); return; }
    const sch = courtScheds();
    const dates = courtDates();
    C.busy = true;
    C.status = '';
    render();
    try {
      const cfgs = await Promise.all(sch.map(schedCfg));
      const res = await Promise.all(dates.flatMap((d) => sch.map((s, i) => bookings(s, cfgs[i], d))));
      if (my !== seq) return;
      C.groups = dates.map((d, di) => ({
        key: d,
        label: dayLabel(parseDt(d + 'T12:00:00')),
        cols: sch.map((s, si) => ({ s, slots: freeSlots(cfgs[si], res[di * sch.length + si], d, p.courtDur) })),
      }));
    } catch (err) {
      if (my !== seq) return;
      C.groups = [];
      C.status = 'Could not load courts: ' + (err && err.message ? err.message : err);
    }
    C.busy = false;
    C.loaded = true;
    render();
    queuePrices();
  }

  // ---------- Court prices: the site's own quote, asked the way its booking dialog asks ----------
  const priceKey = (s, date, m, dur) => `${s.sId}|${parseDt(date + 'T12:00:00').getDay()}|${m}|${dur}`;
  const hms = (m) => `${pad(Math.floor(m / 60) % 24)}:${pad(m % 60)}:00`;
  const mdy = (date) => { const [y, mo, d] = date.split('-'); return `${mo}/${d}/${y}`; };
  // The end time, written the way the page wrote it in the request it was learned from.
  function likeFmt(sample, m, date) {
    const H = Math.floor(m / 60) % 24, M = m % 60, s = String(sample || '');
    if (/[ap]\.?m\b/i.test(s)) {
      const t = `${H % 12 || 12}:${pad(M)}${/\d:\d\d:\d\d/.test(s) ? ':00' : ''} ${H >= 12 ? 'PM' : 'AM'}`;
      return /\d\/\d{1,2}\/\d{4}/.test(s) ? `${mdy(date)} ${t}` : t;
    }
    if (/^\d{4}-\d\d-\d\dT/.test(s)) return `${date}T${hms(m)}`;
    if (/^\d{1,2}:\d\d$/.test(s)) return `${pad(H)}:${pad(M)}`;
    return hms(m);
  }
  const shownSlots = (slots) => slots.filter((sl) => {
    const h = sl.s.getHours();
    const t = h < AFTERNOON_FROM ? 'morning' : h < EVENING_FROM ? 'afternoon' : 'evening';
    return !state.prefs.times.length || state.prefs.times.includes(t);
  });
  let pq = [], pActive = 0, pFails = 0;
  const pPending = new Set();
  function queuePrices() {
    if (!state.costTpl || state.court.priceErr) return;
    const dur = state.prefs.courtDur;
    for (const g of state.court.groups) for (const c of g.cols) for (const sl of shownSlots(c.slots)) {
      const k = priceKey(c.s, g.key, sl.m, dur);
      const have = prices[k];
      if ((have && Date.now() - have.t < PRICE_TTL_MS) || pPending.has(k) || priceErrs.has(k)) continue;
      pPending.add(k);
      pq.push({ k, date: g.key, m: sl.m, dur, court: sl.free[0] });
    }
    pump();
  }
  function pump() {
    while (pActive < 3 && pq.length && !state.court.priceErr) {
      const job = pq.shift();
      pActive++;
      fetchPrice(job)
        .then((v) => { prices[job.k] = { t: Date.now(), v }; pFails = 0; savePrices(); })
        .catch((err) => {
          priceErrs.add(job.k);
          if (++pFails >= 3) { // stop asking; the learned request probably no longer works
            state.court.priceErr = (err && err.message) || String(err);
            pq.forEach((x) => pPending.delete(x.k));
            pq = [];
          }
        })
        .finally(() => { pActive--; pPending.delete(job.k); renderSoon(); pump(); });
    }
  }
  async function fetchPrice(job) {
    const tpl = state.costTpl;
    const dateStr = /^\d{4}-\d\d-\d\d/.test(tpl.date || '') ? job.date : mdy(job.date); // same date format as the page used
    let body, headers;
    if (tpl.json) {
      const o = Object.assign({}, tpl.body, { Start: hms(job.m), End: likeFmt(tpl.end, job.m + job.dur, job.date), Date: dateStr });
      if (job.court && 'CourtId' in o) o.CourtId = Array.isArray(o.CourtId) ? [job.court.id] : job.court.id;
      if (job.court && job.court.typeId && 'CourtType' in o) o.CourtType = job.court.typeId;
      body = JSON.stringify(o);
      headers = { Accept: 'application/json', 'Content-Type': 'application/json', ReactSubmit: 'true', UiCulture: 'en-US',
        'X-Requested-By': 'ReactApp', 'X-Requested-With': 'XMLHttpRequest', RequestData: (tokPair && tokPair.h) || tokH() };
    } else {
      const p = new URLSearchParams(tpl.body);
      p.set('Start', hms(job.m));
      p.set('End', likeFmt(tpl.end, job.m + job.dur, job.date));
      p.set('Date', dateStr);
      if (job.court && p.has('CourtId')) p.set('CourtId', String(job.court.id));
      if (job.court && job.court.typeId && p.has('CourtType')) p.set('CourtType', String(job.court.typeId));
      body = p.toString();
      headers = { 'Content-Type': 'application/x-www-form-urlencoded' };
    }
    const res = await origFetch(tpl.url, { method: 'POST', headers, credentials: 'include', body });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const j = await res.json();
    const L = j && (j.totalCost != null || j.TotalCost != null) ? j : (j && (j.data || j.Data)) || {};
    const v = parseFloat(String(L.totalCost != null ? L.totalCost : L.TotalCost));
    if (!isFinite(v)) throw new Error(L.message || L.Message || (j && (j.message || j.Message)) || 'no price in the site\'s reply');
    return v;
  }
  function savePrices() {
    const now = Date.now();
    for (const k of Object.keys(prices)) if (now - prices[k].t > PRICE_TTL_MS) delete prices[k];
    try { localStorage.setItem(PRICE_KEY, JSON.stringify(prices)); } catch (e) { /* ignore */ }
  }
  let rsTimer = null;
  const renderSoon = () => { clearTimeout(rsTimer); rsTimer = setTimeout(render, 150); };
  // Lowest/highest known price per location and length -> tier of one price.
  function tierRanges() {
    const r = new Map();
    for (const [k, x] of Object.entries(prices)) {
      if (x.v == null) continue;
      const [sId, , , dur] = k.split('|');
      const key = sId + '|' + dur;
      const cur = r.get(key) || [Infinity, -Infinity];
      r.set(key, [Math.min(cur[0], x.v), Math.max(cur[1], x.v)]);
    }
    return r;
  }
  function tierOf(ranges, s, dur, v) {
    const r = ranges.get(s.sId + '|' + dur);
    if (v == null || !r || !(r[1] > r[0])) return '';
    const third = (r[1] - r[0]) / 3;
    return v <= r[0] + third ? 'offpeak' : v >= r[1] - third ? 'prime' : 'regular';
  }

  // ---------- Prefs ----------
  function loadPrefs() {
    try {
      const saved = JSON.parse(localStorage.getItem(PREFS_KEY) || '{}');
      const pr = Object.assign({}, DEFAULT_PREFS, saved);
      for (const k of Object.keys(pr)) if (Array.isArray(pr[k])) pr[k] = pr[k].slice(); // don't share the defaults' arrays
      if (!saved.twoColChosen) pr.twoCol = true; // only a deliberate toggle overrides the default
      // Older versions had single Evening / Deals only / Show expensive flags: carry them over once.
      if (!saved.times && saved.evening) pr.times = ['evening'];
      if (!saved.costs && (saved.dealsOnly || saved.showExpensive)) {
        pr.costs = saved.dealsOnly ? ['cheap'] : ['cheap', 'regular'];
        if (saved.showExpensive) pr.costs.push('expensive');
      }
      if (!saved.levels && (saved.showLow || saved.showHigh)) {
        pr.levels = ['fit'];
        if (saved.showLow) pr.levels.push('low');
        if (saved.showHigh) pr.levels.push('high');
      }
      delete pr.evening; delete pr.dealsOnly; delete pr.showExpensive; delete pr.showLow; delete pr.showHigh; delete pr.myLocations;
      return pr;
    } catch (e) {
      return Object.assign({}, DEFAULT_PREFS);
    }
  }
  function savePrefs() {
    try { localStorage.setItem(PREFS_KEY, JSON.stringify(state.prefs)); } catch (e) { /* ignore */ }
  }
  function toggle(key, val) {
    const a = state.prefs[key];
    const i = a.indexOf(val);
    if (i >= 0) a.splice(i, 1); else a.push(val);
    savePrefs();
    render();
    refresh();
  }

  // ---------- UI ----------
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  let panel = null;

  const CSS = `
  #crtm{position:fixed;top:72px;right:12px;width:min(380px,calc(100vw - 24px));max-height:calc(100vh - 90px);overflow:auto;z-index:99999;
    background:#fff;color:#1f1f1f;border:1px solid #cfd6df;border-radius:10px;box-shadow:0 6px 24px rgba(0,0,0,.18);
    font:13px/1.35 system-ui,-apple-system,Segoe UI,Roboto,sans-serif}
  #crtm *{box-sizing:border-box}
  #crtm select{font:inherit;padding:2px 4px;border:1px solid #b9c4d2;border-radius:6px;background:#fff}
  #crtm.two{width:min(860px,calc(100vw - 24px))}
  #crtm .cols{display:grid;grid-template-columns:1fr 1fr}
  #crtm .col{min-width:0}
  #crtm .col+.col{border-left:1px solid #e1e6ee}
  #crtm .colh{margin:0;padding:3px 12px;font-weight:700;border-bottom:2px solid;font-size:12px;text-transform:uppercase;letter-spacing:.05em}
  @media (max-width:760px){#crtm .cols{grid-template-columns:1fr}#crtm .col+.col{border-left:0}}
  #crtm .dg{display:grid;grid-template-columns:repeat(7,minmax(0,38px));gap:3px;margin-bottom:6px}
  #crtm .dc{display:flex;flex-direction:column;align-items:center;padding:2px 0;border:1px solid #b9c4d2;border-radius:7px;background:#f5f7fa;cursor:pointer;user-select:none;line-height:1.15;min-width:0}
  #crtm .dc i{font-style:normal;font-size:10px;color:#667}
  #crtm .dc b{font-size:13px;white-space:nowrap}
  #crtm .dc.we:not(.on){background:#fff6e5}
  #crtm .dc.on{background:#3c76bd;border-color:#3c76bd;color:#fff}
  #crtm .dc.on i{color:#dce8f7}
  #crtm .dc.today{border:2px solid #e8a100;background:#fff3cd;box-shadow:0 0 0 1px #e8a100}
  #crtm .dc.today i{color:#8a5a00;font-weight:700}
  #crtm .dc.today b{color:#6b4300}
  #crtm .dc.today.on{background:#3c76bd;border-color:#e8a100;box-shadow:0 0 0 1px #e8a100}
  #crtm .dc.today.on i,#crtm .dc.today.on b{color:#fff}
  #crtm .fb{margin-left:10px;padding:1px 8px;border:1px solid rgba(255,255,255,.7);border-radius:999px;font-size:12px}
  #crtm.full{inset:0;top:0;right:0;width:auto;max-height:none;border:0;border-radius:0;z-index:2147483000;display:flex;flex-direction:column;overflow:hidden}
  #crtm.full .h{border-radius:0;cursor:default}
  #crtm.full .bd{display:flex;flex:1;min-height:0}
  #crtm.full .ctl{width:310px;flex:none;overflow:auto;border-right:1px solid #e1e6ee;padding-bottom:12px}
  #crtm.full .res{flex:1;overflow:auto}
  #crtm.full .d{top:0}
  #crtm.full .r{max-width:980px}
  @media (max-width:760px){#crtm.full .bd{flex-direction:column}#crtm.full .ctl{width:auto;max-height:42vh;border-right:0;border-bottom:1px solid #e1e6ee}}
  #crtm .h{display:flex;align-items:center;justify-content:space-between;padding:8px 12px;background:#3c76bd;color:#fff;
    border-radius:10px 10px 0 0;position:sticky;top:0;cursor:pointer;z-index:2}
  #crtm .h b{font-size:14px}
  #crtm .g{padding:6px 12px 0}
  #crtm .g small{display:block;color:#667;margin:4px 0 2px;text-transform:uppercase;letter-spacing:.04em;font-size:10px}
  #crtm .c{display:inline-block;margin:0 4px 4px 0;padding:3px 9px;border:1px solid #b9c4d2;border-radius:999px;background:#f5f7fa;cursor:pointer;user-select:none}
  #crtm .c.on{background:#3c76bd;border-color:#3c76bd;color:#fff}
  #crtm .seg{display:inline-flex;margin:0 4px 4px 0}
  #crtm .seg .c{margin:0;border-radius:0;position:relative}
  #crtm .seg .c+.c{margin-left:-1px}
  #crtm .seg .c.on{z-index:1}
  #crtm .seg .c.on+.c.on{box-shadow:inset 1px 0 0 rgba(255,255,255,.6)}
  #crtm .seg{display:inline-grid;grid-auto-flow:column;width:100%;max-width:290px}
  #crtm .seg .c{text-align:center;white-space:nowrap}
  #crtm .seg{grid-auto-columns:1fr}
  #crtm .seg .c:first-child{border-radius:999px 0 0 999px}
  #crtm .seg .c:last-child{border-radius:0 999px 999px 0}
  #crtm .gear{cursor:pointer;margin-left:6px;font-size:12px;color:#3c76bd;text-transform:none;letter-spacing:0}
  #crtm .ov{position:fixed;inset:0;z-index:10;background:rgba(20,30,45,.35);display:flex;align-items:center;justify-content:center}
  #crtm .dlg{width:min(380px,calc(100vw - 32px));max-height:calc(100vh - 32px);overflow:auto;background:#fff;border-radius:12px;box-shadow:0 12px 40px rgba(0,0,0,.3);padding:0 16px 14px}
  #crtm .dlg small{display:block;color:#667;margin:12px 0 4px;text-transform:uppercase;letter-spacing:.04em;font-size:10px}
  #crtm .dh{display:flex;align-items:center;justify-content:space-between;margin:0 -16px;padding:10px 16px;border-bottom:1px solid #e1e6ee}
  #crtm .dh b{font-size:14px}
  #crtm .dh .x{cursor:pointer;color:#667;font-size:14px;padding:0 4px}
  #crtm .df{margin-top:14px;text-align:right}
  #crtm .df .c{margin:0;padding:4px 16px}
  #crtm .r{border-left:5px solid transparent}
  #crtm .r.loc{border-left-color:var(--lc);background:color-mix(in srgb,var(--lc) 7%,#fff)}
  #crtm .r.dim{opacity:.62}
  #crtm .sub{margin:6px 12px 0;color:#778;font-size:11px;text-transform:uppercase;letter-spacing:.04em}
  #crtm .pill{display:inline-block;padding:0 6px;border-radius:4px;color:#fff;font-size:11px;font-weight:600}
  #crtm .tag{display:inline-block;padding:0 5px;border-radius:4px;font-size:11px;font-weight:600;margin-left:2px}
  #crtm .tag.d90{background:#dff3e4;color:#14692b}
  #crtm .tag.d60{background:#eceff3;color:#556}
  #crtm .tag.hi{background:#fde8e8;color:#a32020}
  #crtm .tag.lo{background:#eceff3;color:#667}
  #crtm .badge{display:inline-block;padding:1px 8px;border-radius:5px;font-size:12px;font-weight:700;color:#fff;margin-right:6px}
  #crtm .badge.deal{background:#1a9a3c}
  #crtm .badge.cost{background:#d62f2f}
  #crtm .r.deal{background:#e3f7e8;box-shadow:inset 0 0 0 2px #1a9a3c}
  #crtm .r.pricey{background:#fdeaea;box-shadow:inset 0 0 0 2px #d62f2f}
  #crtm .c.dt{padding:3px 7px;text-align:center;min-width:46px}
  #crtm .c.we:not(.on){background:#fff6e5}
  #crtm .d{margin:8px 0 0;padding:4px 12px;background:#eef2f7;font-weight:600;position:sticky;top:34px;z-index:1}
  #crtm .colbar{display:grid;position:sticky;top:34px;z-index:2;background:#fff}
  #crtm .colbar .colh{text-align:center;line-height:18px}
  #crtm .colbar .colh+.colh{box-shadow:inset 1px 0 0 #e1e6ee}
  #crtm .colbar~.d{top:60px}
  #crtm.full .colbar{top:0}
  #crtm.full .colbar~.d{top:26px}
  #crtm.full .colbar.one{max-width:980px}
  #crtm .r{display:block;padding:6px 12px;border-bottom:1px solid #eef0f3;color:inherit;text-decoration:none}
  #crtm a.r:hover{background:#f2f7fd}
  #crtm .t{font-weight:600}
  #crtm .m{color:#556}
  #crtm .mine{color:#0a7d33;font-weight:600}
  #crtm .e{padding:8px 12px;color:#667}
  #crtm .e.warn{margin:8px 12px;border-radius:8px;background:#fff3cd;color:#6b4300;border:1px solid #e8a100}
  #crtm .f{padding:6px 12px 10px;color:#889;font-size:11px}`;

  function ensurePanel() {
    if (panel && document.body.contains(panel)) return panel;
    if (!document.body) return null;
    // Always use this version's CSS, even if another copy of the script already added its own.
    let st = document.getElementById('crtm-style');
    if (!st) {
      st = document.createElement('style');
      st.id = 'crtm-style';
      document.head.appendChild(st);
    }
    if (st.textContent !== CSS) st.textContent = CSS;
    panel = document.createElement('div');
    panel.id = 'crtm';
    panel.addEventListener('click', (ev) => {
      if (ev.target.classList.contains('ov')) { state.settingsOpen = false; render(); return; } // click outside the dialog
      const t = ev.target.closest('[data-k]');
      if (t) {
        const k = t.getAttribute('data-k');
        const v = t.getAttribute('data-v');
        if (k === 'settings') { state.settingsOpen = !state.settingsOpen; render(); }
        else if (k === 'full') { state.prefs.full = !state.prefs.full; savePrefs(); render(); } else if (k === 'flag') { state.prefs[v] = !state.prefs[v]; if (v === 'twoCol') state.prefs.twoColChosen = true; savePrefs(); render(); } else if (k === 'clear') { state.prefs[v === 'courtDates' ? 'courtDates' : 'dates'] = []; savePrefs(); render(); refresh(); }
        // One-of buttons: Classes | Courts, and the court length.
        else if (k === 'mode' || k === 'courtDur') { state.prefs[k] = k === 'courtDur' ? Number(v) : v; savePrefs(); render(); refresh(); } else toggle(k, v);
      } else if (ev.target.closest('.h') && !state.prefs.full) {
        state.prefs.collapsed = !state.prefs.collapsed;
        savePrefs();
        render();
      }
    });
    panel.addEventListener('change', (ev) => {
      const sel = ev.target.closest('select[data-lvl]');
      if (!sel) return;
      const pr = state.prefs;
      const v = Number(sel.value);
      if (sel.getAttribute('data-lvl') === 'lo') { pr.levelLo = v; if (pr.levelHi < v) pr.levelHi = v; }
      else { pr.levelHi = v; if (pr.levelLo > v) pr.levelLo = v; }
      savePrefs();
      render();
    });
    document.body.appendChild(panel);
    return panel;
  }

  function chips(key, opts, selected) {
    return opts.map((o) => {
      const on = selected.includes(o.id);
      return `<span class="c${on ? ' on' : ''}" data-k="${key}" data-v="${esc(o.id)}"${o.title ? ` title="${esc(o.title)}"` : ''}${on && o.color ? ` style="background:${o.color};border-color:${o.color}"` : ''}>${esc(o.label)}</span>`;
    }).join('');
  }
  // Same chips joined into one segmented button: rounded outer ends, flat inner edges; each section toggles on its own.
  // Every segmented button gets the same total width and equal sections, so two-section splits (Location, Type) line up
  // with each other, and three-section ones (Level, Time of day, Cost) with each other.
  const seg = (key, opts, selected) => `<span class="seg">${chips(key, opts, selected)}</span>`;
  // Two rows of 7 (the next 14 days from today); click a cell to toggle that date.
  // Settings you set once: your level range, layout.
  function settingsDialog() {
    if (!state.settingsOpen) return '';
    const pr = state.prefs;
    const lvlSel = (which, val) => `<select data-lvl="${which}">${LEVEL_STEPS.map((x) => `<option value="${x}"${x === val ? ' selected' : ''}>${x.toFixed(1)}</option>`).join('')}</select>`;
    return `<div class="ov"><div class="dlg" role="dialog" aria-label="Settings">
      <div class="dh"><b>Settings</b><span class="x" data-k="settings" data-v="x" title="Close (Esc)">✕</span></div>
      <small>My level</small>${lvlSel('lo', pr.levelLo)} to ${lvlSel('hi', pr.levelHi)}
      <small>Layout</small><span class="c${pr.twoCol ? ' on' : ''}" data-k="flag" data-v="twoCol">Two columns</span>
      <div class="df"><span class="c on" data-k="settings" data-v="x">Done</span></div></div></div>`;
  }
  function dateChips(selected, key = 'dates', days = DAYS_AHEAD) {
    const cells = upcomingDates().slice(0, days).map((x) => {
      const wd = x.d.toLocaleDateString('en-US', { weekday: 'short' });
      const we = x.d.getDay() === 0 || x.d.getDay() === 6;
      return `<span class="dc${selected.includes(x.key) ? ' on' : ''}${we ? ' we' : ''}${x.today ? ' today' : ''}" data-k="${key}" data-v="${x.key}" title="${x.today ? 'Today' : ''}"><i>${wd}</i><b>${x.d.getDate()}</b></span>`;
    }).join('');
    const cols = days === DAYS_AHEAD ? '' : ` style="grid-template-columns:repeat(${days},minmax(0,1fr));max-width:290px"`;
    return `<div class="dg"${cols}>${cells}</div>` + (selected.length ? `<span class="c" data-k="clear" data-v="${key}">clear dates</span>` : '');
  }

  function dayLabel(d) {
    return d ? d.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' }) : 'Date unknown';
  }
  function clock(d) {
    if (!d) return '';
    const h = d.getHours(), m = d.getMinutes();
    return `${h % 12 || 12}${m ? ':' + pad(m) : ''}${h >= 12 ? 'p' : 'a'}`;
  }

  const money = (n) => '$' + (Math.round(n * 100) % 100 ? n.toFixed(2) : String(Math.round(n)));
  // Cost filter: cheap / regular / expensive chips, each on or off; none on = any price.
  const passCost = (e) => !state.prefs.costs.length || state.prefs.costs.includes(costOf(e));
  function clsOf(e) {
    const p = state.prefs;
    if (!e.level) return 'fit'; // e.g. "ALL LEVELS"
    if (e.level.hi < p.levelLo) return 'low';
    if (e.level.lo > p.levelHi) return 'high';
    return 'fit';
  }
  // hideLoc: the location is already named once above these rows (column header, or the only location on), so no pill.
  function row(e, dim, hideLoc) {
    e.cls = clsOf(e);
    const href = `/Online/Events/Details/${ORG}/${e.nextReservationNumber}?resId=${e.nextReservationId}`;
    const time = `${clock(e.dt)}${e.dtEnd ? '–' + clock(e.dtEnd) : ''}`;
    const org = (e.organizers || []).map((o) => o.fullName || o.FullName).filter(Boolean).join(', ');
    const hrs = e.mins ? e.mins / 60 : 0;
    const dur = e.mins === 90 ? '<span class="tag d90">1.5 hr ★</span>'
      : e.mins === 60 ? '<span class="tag d60">1 hr</span>'
      : e.mins ? `<span class="tag d60">${Math.round(hrs * 100) / 100} hr</span>` : '';
    const lvl = !e.level ? '' : e.cls === 'high' ? `<span class="tag hi">${esc('high level ' + e.level.text)}</span>`
      : e.cls === 'low' ? `<span class="tag lo">${esc('low level ' + e.level.text)}</span>`
      : `<span class="tag lo">${esc(e.level.text)}</span>`;
    const price = e.drop ? `${money(e.drop)} drop-in`
      : e.full ? `no drop-in (series only: ${money(e.full)} for ${e.n})` : (e.displayCostText || '');
    const deal = e.deal ? `<span class="badge deal">👍 DEAL ${money(e.drop)} · ${Math.round(e.mins / 6) / 10} hr</span>` : '';
    const pricey = e.pricey ? `<span class="badge cost">💸 PRICY ${money(e.drop)} · ${Math.round(e.mins / 6) / 10} hr</span>` : '';
    const meta = [e.slotsInfo, price].filter(Boolean).join(' · ') + (e.isTaxable ? ' + tax' : '');
    const nameTxt = e.nameShown || String(e.eventName || '').replace(/\s+/g, ' ').trim();
    const pill = e.loc && !hideLoc ? `<span class="pill" style="background:${e.loc.color}">${esc(e.loc.label)}</span>` : '';
    return `<a class="r${e.loc ? ' loc' : ''}${dim ? ' dim' : ''}${e.deal ? ' deal' : ''}${e.pricey ? ' pricey' : ''}"${e.loc ? ` style="--lc:${e.loc.color}"` : ''} href="${esc(href)}"><div class="t">${esc(time)} ${dur} ${pill} ${esc(e.type ? e.type.short : '')} · ${esc(nameTxt)} ${lvl}</div>
      <div class="m">${deal}${pricey}${e.mine ? '<span class="mine">✓ you’re in</span> · ' : ''}${esc(meta)}${org ? ' · ' + esc(org) : ''}</div></a>`;
  }

  // Courts view: controls, and per day the free start times for each location (two columns when both are on).
  function courtsView() {
    const pr = state.prefs;
    const C = state.court;
    const colorOf = (s, i) => (state.locs.find((l) => l.id === s.id) || {}).color || PALETTE[i % PALETTE.length];
    const locOpts = SCHEDULERS.map((s, i) => ({ id: s.id, label: s.label, color: colorOf(s, i) }));
    const ctl = `<small>Location</small>${seg('courtLocs', locOpts, pr.courtLocs)}
      <small>Length</small>${seg('courtDur', COURT_DURS, [String(pr.courtDur)])}
      <small>Time of day</small>${seg('times', TIMES, pr.times)}
      <small>Cost</small>${seg('courtCosts', COURT_COSTS, pr.courtCosts)}
      <small>Date (none = today)</small>${dateChips(pr.courtDates, 'courtDates', COURT_DAYS)}`;

    const ranges = tierRanges();
    const dur = pr.courtDur;
    const priceOf = (s, g, sl) => prices[priceKey(s, g.key, sl.m, dur)];
    const passTier = (t) => !pr.courtCosts.length || !t || pr.courtCosts.includes(t);
    const row = (s, color, g, sl, pill) => {
      const pz = priceOf(s, g, sl);
      const v = pz ? pz.v : null;
      const t = tierOf(ranges, s, dur, v);
      const price = !state.costTpl ? ''
        : v == null ? (priceErrs.has(priceKey(s, g.key, sl.m, dur)) || C.priceErr ? '<span class="tag lo">price ?</span>' : '<span class="tag lo">$…</span>')
        : t === 'offpeak' ? `<span class="badge deal">👍 ${money(v)} off-peak</span>`
        : t === 'prime' ? `<span class="badge cost">💸 ${money(v)} prime</span>`
        : `<span class="tag lo">${money(v)}</span>`;
      const k = sl.free.length;
      const pl = pill ? `<span class="pill" style="background:${color}">${esc(s.label)}</span> ` : '';
      return `<a class="r loc" style="--lc:${color}" href="/Online/Reservations/Bookings/${ORG}?sId=${s.sId}" title="Open ${esc(s.label)} Book a Court">
        <div class="t">${pl}${esc(clock(sl.s) + '–' + clock(sl.e))} <span class="tag d60">${k} court${k > 1 ? 's' : ''}</span> ${price}</div>
        <div class="m">${esc(sl.free.map((c) => c.short).join(', '))}</div></a>`;
    };
    // One location's (or, stacked, every location's) rows for a day, with the price filter and a "hidden by price" count.
    let n = 0;
    const block = (g, cols, pill) => {
      const rows = [];
      let hidden = 0;
      cols.forEach((c) => shownSlots(c.slots).forEach((sl) => {
        const pz = priceOf(c.s, g, sl);
        if (!passTier(tierOf(ranges, c.s, dur, pz ? pz.v : null))) { hidden++; return; }
        rows.push({ sl, c });
      }));
      n += rows.length;
      rows.sort((a, b) => a.sl.m - b.sl.m || a.c.i - b.c.i);
      let out = rows.length ? rows.map(({ sl, c }) => row(c.s, c.color, g, sl, pill)).join('')
        : `<div class="e">No court free for ${COURT_DURS.find((x) => x.id === String(dur)).label}${hidden ? ' at that price' : ''}.</div>`;
      if (hidden) out += `<div class="sub">+${hidden} hidden by price</div>`;
      return out;
    };

    let res = '';
    if (C.status) res += `<div class="e">${esc(C.status)}</div>`;
    if (!state.costTpl) {
      res += `<div class="e warn">Prices: open <a href="/Online/Reservations/Bookings/${ORG}?sId=${SCHEDULERS[0].sId}">Book a Court</a>, click any free time so the booking form shows its price (don't book), then come back. The panel then asks the site the same way for each start time.</div>`;
    } else if (C.priceErr) {
      res += `<div class="e warn">Prices stopped: ${esc(C.priceErr)}. Open a court's booking form once more (don't book) so the panel can relearn the request.</div>`;
    }
    const sch = courtScheds();
    const cols0 = sch.map((s) => { const i = SCHEDULERS.indexOf(s); return { s, i, color: colorOf(s, i) }; });
    const split = pr.twoCol && cols0.length > 1;
    const grid = `grid-template-columns:repeat(${cols0.length},minmax(0,1fr))`;
    const named = split || cols0.length === 1 ? cols0 : [];
    if (named.length && C.groups.length) {
      res += `<div class="colbar${split ? '' : ' one'}" style="${grid}">` + named.map((c) =>
        `<div class="colh" style="border-color:${c.color};color:${c.color}">${esc(c.s.label)}</div>`).join('') + '</div>';
    }
    for (const g of C.groups) {
      const cols = g.cols.filter((c) => cols0.some((x) => x.s === c.s)).map((c) => Object.assign({}, c, cols0.find((x) => x.s === c.s)));
      res += `<div class="d">${esc(g.label)}</div>`;
      if (split) res += `<div class="cols" style="${grid}">` + cols.map((c) => `<div class="col">${block(g, [c], false)}</div>`).join('') + '</div>';
      else res += block(g, cols, cols.length > 1);
    }
    res += `<div class="f">Free = no booking on that court for the whole length · kids' courts left out · prices are the site's quote for the first free court, reused for the same weekday and time</div>`;
    return { ctl, res, n };
  }

  function render() {
    const p = ensurePanel();
    if (!p) return;
    const pr = state.prefs;
    const courts = pr.mode === 'courts';
    const cv = courts ? courtsView() : null;
    const n = courts ? cv.n : state.groups.reduce((s, g) => s + g.items.filter((e) => clsOf(e) === 'fit' && passCost(e)).length, 0);
    const busy = courts ? state.court.busy : state.busy;
    p.className = (pr.full ? 'full' : '') + (pr.twoCol && !pr.full ? ' two' : '');
    document.documentElement.style.overflow = pr.full ? 'hidden' : '';
    const head = `<div class="h"><b>Tennis filter</b><span>${busy ? 'loading…' : n + (courts ? ' free start times' : ' at your level')}
      <span class="fb" data-k="settings" data-v="x" title="Level range, layout">⚙ Settings</span><span class="fb" data-k="full" data-v="x">${pr.full ? '✕ Back to site (Esc)' : '⛶ Full page'}</span>${pr.full ? '' : pr.collapsed ? ' ▾' : ' ▴'}</span></div>`;
    if (pr.collapsed && !pr.full) { p.innerHTML = head + settingsDialog(); return; }

    const modeSeg = `<small>Show</small>${seg('mode', [{ id: 'classes', label: 'Classes' }, { id: 'courts', label: 'Courts' }], [pr.mode])}`;
    // Older copies (before 0.19) don't register in __crtmCopies, but each adds its own panel, so count those too.
    const nCopies = Math.max((window.__crtmCopies || []).length, document.querySelectorAll('#crtm').length);
    const warn = nCopies > 1 ? `<div class="e warn">⚠ ${nCopies} copies of this script are running (this one is ${esc(VERSION)}). Disable all but the newest in Tampermonkey, then reload.</div>` : '';
    if (courts) {
      p.innerHTML = head + `<div class="bd"><div class="ctl"><div class="g">${modeSeg}${cv.ctl}</div></div><div class="res">${warn}${cv.res}</div></div>` + settingsDialog();
      return;
    }

    let body = `<div class="ctl"><div class="g">${modeSeg}<small>Location</small>${seg('locations', state.locs, pr.locations)}
      <small>Type</small>${seg('types', TYPES.map((t) => ({ id: t.id, label: t.btn, title: t.label })), pr.types)}
      <small>Level <span class="gear" data-k="settings" data-v="x" title="Change your level range in Settings">⚙ change</span></small>${seg('levels', levelOpts(pr.levelLo, pr.levelHi), pr.levels)}
      <small>Time of day</small>${seg('times', TIMES, pr.times)}
      <small>Cost</small>${seg('costs', COSTS, pr.costs)}
      <small>Date (none = each event's next date)</small>${dateChips(pr.dates)}</div></div><div class="res">`;

    body += warn;
    if (state.status) body += `<div class="e">${esc(state.status)}</div>`;
    const byTime = (a, b) => a.ts - b.ts || (a.loc ? a.loc.idx : 99) - (b.loc ? b.loc.idx : 99);
    // One day's rows (or one location's rows, in two-column mode): fit first, then the optional too-high / too-low sections.
    // hideLoc: the location is named once above (column header / only one on), so rows don't repeat it.
    const block = (items, hideLoc) => {
      let out = '';
      const inCls = (c) => items.filter((e) => clsOf(e) === c).sort(byTime);
      const fitAll = inCls('fit');
      const fit = fitAll.filter(passCost), high = inCls('high').filter(passCost), low = inCls('low').filter(passCost);
      const hiddenCost = fitAll.length - fit.length;
      // Level button: none on = any level. Too high / too low get their own dimmed section when "Just right" is also on.
      const want = (c) => !pr.levels.length || pr.levels.includes(c);
      if (want('fit')) {
        if (!fit.length) out += `<div class="e">Nothing open at your level${hiddenCost ? ' and price' : ''}.</div>`;
        out += fit.map((e) => row(e, false, hideLoc)).join('');
        if (hiddenCost) out += `<div class="sub">+${hiddenCost} hidden by price</div>`;
      }
      const other = (list, c, name) => {
        if (!list.length) return '';
        if (!want(c)) return `<div class="sub">+${list.length} ${name}, hidden</div>`;
        return `<div class="sub">${name.charAt(0).toUpperCase() + name.slice(1)} (${list.length})</div>` + list.map((e) => row(e, want('fit'), hideLoc)).join('');
      };
      out += other(high, 'high', 'too high') + other(low, 'low', 'too low');
      if (!want('fit') && !(want('high') && high.length) && !(want('low') && low.length)) out = `<div class="e">Nothing open.</div>` + out;
      return out;
    };
    const cols = state.locs.filter((l) => !pr.locations.length || pr.locations.includes(l.id));
    const split = pr.twoCol && cols.length > 1;
    // Locations are named once, centered, in a bar at the top that stays put while you scroll (one cell per column, or a
    // single cell when one location is on); the days below don't repeat them.
    const grid = `grid-template-columns:repeat(${cols.length},minmax(0,1fr))`;
    const named = split ? cols : cols.length === 1 ? cols : [];
    if (named.length && state.groups.length) {
      body += `<div class="colbar${split ? '' : ' one'}" style="${grid}">` + named.map((l) =>
        `<div class="colh" style="border-color:${l.color};color:${l.color}">${esc(l.label)}</div>`).join('') + '</div>';
    }
    for (const g of state.groups) {
      body += `<div class="d">${esc(g.label)}</div>`;
      if (split) {
        body += `<div class="cols" style="${grid}">` + cols.map((l) =>
          `<div class="col">${block(g.items.filter((e) => e.loc && e.loc.id === l.id), true)}</div>`
        ).join('') + '</div>';
      } else body += block(g.items, cols.length === 1);
    }
    body += `<div class="f">Open events only · each date is asked of the site separately, so spots are that day's</div>`;
    p.innerHTML = head + `<div class="bd">${body}</div></div>` + settingsDialog();
  }

  document.addEventListener('keydown', (ev) => {
    if (ev.key !== 'Escape' || !panel) return;
    if (state.settingsOpen) { state.settingsOpen = false; render(); } // Esc closes the dialog first, then full page
    else if (state.prefs.full) { state.prefs.full = false; savePrefs(); render(); }
  });

  // Show the panel only on the events list route (the site is a SPA).
  function sync() {
    const on = location.pathname.toLowerCase().startsWith('/online/events/list/');
    if (!on) { if (panel) { panel.remove(); panel = null; document.documentElement.style.overflow = ''; } return; }
    if (!panel || !document.body.contains(panel)) { render(); if (state.template && !state.groups.length && !state.busy) refresh(); }
    // Courts need the page's session token, which it gets shortly after loading.
    if (state.prefs.mode === 'courts' && !state.court.loaded && !state.court.busy && tokH()) refresh();
  }
  updateLocs();
  setInterval(sync, 500);

  // Debug helpers: __crtm.dump() in the console shows what the panel is showing.
  window.__crtm = {
    state,
    cache,
    refresh,
    matches,
    categoryIds,
    dump: () => console.table(state.groups.flatMap((g) => g.items.map((e) => ({ day: g.label, cat: e.categoryName, name: e.eventName, start: e.next_EventStartDateTime, slots: e.slotsInfo })))),
    // Every open event name in the junior categories (all locations), and whether the Junior filter keeps it.
    juniors: async () => {
      const ids = state.categories.filter((c) => /junior/i.test(c.name)).map((c) => c.id);
      if (!ids.length || !state.template) return console.log('No junior categories loaded yet; reload the events list.');
      const { items } = await query(ids, null);
      const seen = new Map();
      items.forEach((e) => { const n = String(e.eventName || '').trim(); if (!seen.has(n)) seen.set(n, { name: n, category: e.categoryName, shown: juniorOk(n) }); });
      console.table([...seen.values()].sort((a, b) => b.shown - a.shown || a.name.localeCompare(b.name)));
    },
    // Courts view: what it knows (no token values are shown) and the free start times it is showing.
    courts: () => {
      console.log({ pageToken: !!tokH(), tokensSeen: tokCands().length, jwt: typeof window.jwtToken === 'string' && !!window.jwtToken,
        eventsHeaderNames: state.template ? Object.keys(state.template.headers || {}) : null,
        working: tokPair ? { headerToken: tokCands().indexOf(tokPair.h), urlToken: tokCands().indexOf(tokPair.q), bearer: tokPair.auth } : null,
        priceRequestLearned: !!state.costTpl, pricesKnown: Object.keys(prices).length, priceError: state.court.priceErr || '' });
      if (authFails.length) console.table(authFails);
      console.table(state.court.groups.flatMap((g) => g.cols.flatMap((c) => c.slots.map((sl) => ({
        day: g.label, location: c.s.label, start: clock(sl.s), end: clock(sl.e), free: sl.free.map((x) => x.short).join(', '),
        price: (prices[priceKey(c.s, g.key, sl.m, state.prefs.courtDur)] || {}).v,
      })))));
    },
  };
})();
