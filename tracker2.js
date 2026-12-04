/**
 * Analysis Tracker v3 — multi-site upgrade
 * Compatible script tag:
 * <script src="https://ansh4013.github.io/control/tracker.js" data-site="nexora" defer></script>
 *
 * Keeps the original CountAPI metric naming for existing sites.
 * Add a new site with data-site="research" and optionally:
 * data-counter-key="ansh4013_research_views"
 *
 * Privacy: respects DNT/GPC by default; no message text is stored or sent.
 */
(function () {
  'use strict';
  if (window.AnalysisTracker && window.AnalysisTracker.__v3Loaded) return;

  const SCRIPT = document.currentScript;
  const attr = (name) => SCRIPT && SCRIPT.getAttribute(name) || '';
  const API = 'https://countapi.mileshilliard.com/api/v1';
  const site = (attr('data-site') || inferSite()).toLowerCase().replace(/[^a-z0-9_-]/g, '');
  const KEY_MAP = {
    nexora: 'ansh4013_nexora_views',
    discipline: 'ansh4013_discipline_views',
    dashboard: 'ansh4013_dashboard_views'
  };
  const base = attr('data-counter-key') || KEY_MAP[site] || ('ansh4013_' + (site || 'website') + '_views');
  const prefix = base.endsWith('_views') ? base.slice(0, -6) : base;
  const debug = attr('data-debug') === 'true';
  const respectDnt = attr('data-respect-dnt') !== 'false';
  const log = (...args) => { if (debug) console.log('[AnalysisTracker]', ...args); };

  function inferSite() {
    const h = location.hostname + location.pathname;
    if (/aichatbot|nexora/i.test(h)) return 'nexora';
    if (/discipline/i.test(h)) return 'discipline';
    if (/dashboard/i.test(h)) return 'dashboard';
    return 'website';
  }
  function optedOut() {
    try { if (localStorage.getItem('analysis_optout') === '1') return true; } catch (_) {}
    return respectDnt && (navigator.doNotTrack === '1' || window.doNotTrack === '1' || navigator.globalPrivacyControl === true);
  }
  window.AnalysisPrivacy = {
    optOut() { try { localStorage.setItem('analysis_optout', '1'); } catch (_) {} },
    optIn() { try { localStorage.removeItem('analysis_optout'); } catch (_) {} },
    isOptedOut: optedOut
  };

  const noop = () => {};
  if (optedOut()) {
    window.AnalysisTracker = { site, disabled: true, track: noop, topic: noop,
      chat: { messageSent: noop, replyStarted: () => noop, replyReceived: noop, replyFailed: noop, feedback: noop, regenerate: noop, copied: noop, newConversation: noop } };
    return;
  }

  const dateKey = () => new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const slug = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 32);
  const queue = [];
  let active = 0;
  function pump() {
    while (active < 4 && queue.length) {
      const [key, done] = queue.shift(); active++;
      fetch(`${API}/hit/${encodeURIComponent(key)}`, { mode: 'cors', cache: 'no-store', keepalive: true })
        .then(r => r.json()).then(d => { log('hit', key, d.value); done(d.value); })
        .catch(e => { log('counter hit failed', key, e); done(null); })
        .finally(() => { active--; pump(); });
    }
  }
  const hit = (key) => new Promise(resolve => { queue.push([key, resolve]); pump(); });
  async function get(key) {
    try { const r = await fetch(`${API}/get/${encodeURIComponent(key)}`, { mode: 'cors', cache: 'no-store' }); const d = await r.json(); return d.value ?? 0; }
    catch (_) { return 0; }
  }
  function count(metric, daily = true) {
    hit(`${prefix}_${metric}`);
    if (daily) hit(`${prefix}_${metric}_${dateKey()}`);
  }
  function track(name, props) {
    const event = slug(name); if (!event) return;
    count(`ev_${event}`);
    log('custom event', event, props || {});
  }

  const topics = {
    coding: /\b(code|coding|bug|debug|javascript|python|java|html|css|api|sql|script|react|node|algorithm|git)\b/i,
    writing: /\b(write|essay|email|story|poem|letter|rewrite|grammar|blog|caption|translate)\b/i,
    study: /\b(explain|homework|math|exam|science|history|physics|chemistry|biology|learn|study|quiz)\b/i,
    business: /\b(marketing|startup|resume|career|business|sales|strategy|pitch|salary|linkedin)\b/i
  };
  function classifyTopic(text) {
    const t = String(text || '');
    for (const name of Object.keys(topics)) if (topics[name].test(t)) return name;
    return 'general';
  }
  let conversation = { started: false, messages: 0, ended: false };
  function endConversation() {
    if (!conversation.started || conversation.ended) return;
    conversation.ended = true;
    const n = conversation.messages;
    const bucket = n <= 1 ? 'mpc_1' : n === 2 ? 'mpc_2' : n <= 5 ? 'mpc_3_5' : 'mpc_6p';
    hit(`${prefix}_chat_${bucket}`);
  }
  const latencyBucket = ms => ms < 1000 ? 'lat_1' : ms < 2000 ? 'lat_2' : ms < 4000 ? 'lat_4' : ms < 8000 ? 'lat_8' : 'lat_9';
  const chat = {
    messageSent(text) {
      if (!conversation.started || conversation.ended) {
        conversation = { started: true, messages: 0, ended: false };
        count('chat_convos');
      }
      conversation.messages++;
      count('chat_msgs');
      if (text !== undefined) hit(`${prefix}_chat_topic_${classifyTopic(text)}`);
    },
    replyStarted() {
      const started = performance.now(); let finished = false;
      return (ok = true) => {
        if (finished) return; finished = true;
        if (ok) chat.replyReceived(performance.now() - started); else chat.replyFailed();
      };
    },
    replyReceived(ms) {
      count('chat_replies');
      hit(`${prefix}_chat_${latencyBucket(Math.max(0, Number(ms) || 0))}`);
    },
    replyFailed() { count('chat_errors'); },
    feedback(kind) { count(`chat_${kind === 'down' ? 'down' : 'up'}`); },
    regenerate() { hit(`${prefix}_chat_regen`); },
    copied() { hit(`${prefix}_chat_copy`); },
    newConversation() { endConversation(); conversation = { started: false, messages: 0, ended: false }; }
  };
  window.addEventListener('pagehide', endConversation);

  function sourceCategory() {
    try {
      const params = new URLSearchParams(location.search);
      const probe = (params.get('utm_source') || params.get('ref') || (document.referrer ? new URL(document.referrer).hostname : '')).toLowerCase();
      if (!probe) return 'direct';
      if (/(google|bing|duckduckgo|yahoo|baidu|search)/.test(probe)) return 'search';
      if (/(twitter|x\.com|facebook|instagram|linkedin|reddit|youtube|tiktok|whatsapp|telegram|discord)/.test(probe)) return 'social';
      if (/github/.test(probe)) return 'github';
      if (/(mail|email|newsletter|outlook)/.test(probe)) return 'email';
      if (document.referrer && new URL(document.referrer).hostname === location.hostname) return 'internal';
      return 'other';
    } catch (_) { return 'other'; }
  }
  function audience() {
    hit(`${prefix}_src_${sourceCategory()}`);
    hit(`${prefix}_dev_${/Mobi|Android|iPhone|iPad/i.test(navigator.userAgent) || innerWidth < 760 ? 'mobile' : 'desktop'}`);
    let first = null;
    try { first = localStorage.getItem(`an_first_${site}`); } catch (_) {}
    if (!first) {
      try { localStorage.setItem(`an_first_${site}`, dateKey()); } catch (_) {}
      count('new');
    } else count('returning');
  }
  function init() {
    hit(base); hit(`${prefix}_${dateKey()}`);
    const sessionKey = `an_tracker_session_${site}`;
    let newSession = false;
    try {
      if (!sessionStorage.getItem(sessionKey)) { sessionStorage.setItem(sessionKey, Date.now().toString()); newSession = true; }
    } catch (_) { newSession = true; }
    if (newSession) {
      hit(`${prefix}_sessions`); audience();
      let visibleSeconds = 0;
      const timer = setInterval(() => {
        if (document.visibilityState === 'visible') visibleSeconds++;
        if (visibleSeconds >= 30) { clearInterval(timer); hit(`${prefix}_engaged`); }
      }, 1000);
    }
    let errors = 0;
    window.addEventListener('error', e => { if (errors++ < 3) count('jserr'); });
    window.addEventListener('unhandledrejection', () => { if (errors++ < 3) count('jserr'); });
    hit('ansh4013_online_ping');
    log('Tracker active:', site, 'view key:', base);
    window.__NEXORA_TRACKER__ = {
      site, views: null, getViews: () => get(base),
      getAll: async () => ({ [site]: await get(base), onlinePings: await get('ansh4013_online_ping') })
    };
  }
  window.AnalysisTracker = { __v3Loaded: true, site, counterKey: base, track, topic: classifyTopic, classifyTopic, chat };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true }); else init();
})();
