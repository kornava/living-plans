/* Living Plans v3 — app */
(function(){
'use strict';
window.__errs = [];
window.addEventListener('error', function(e){ window.__errs.push(String(e.message || e.error || e)); });
window.addEventListener('unhandledrejection', function(e){ window.__errs.push('rejection: ' + String(e.reason)); });

/* ── constants & icons ─────────────────── */
const KEY = 'livingplans.v4';
const CARD_W = 330, COL_GAP = 56, PITCH = CARD_W + COL_GAP;
const ROW_GAP = 44, FORK_GAP = 36, MIN_SCALE = 0.7;
const SHELF_COL_GAP = 56, SHELF_ROW_GAP = 62, NEST_INDENT = 26;
const SHELF_INLINE_MAX = 2;  // fork groups bigger than this become their own section after the main path
const AI_BASE = 'https://api.deepseek.com';
const DEFAULT_MODEL = 'deepseek-flash';
const MODELS = [
  { id: 'deepseek-flash', label: 'DeepSeek Flash — fast' },
  { id: 'deepseek-v4-pro', label: 'DeepSeek V4 Pro — deeper' }
];
const SESSION_MAX = 150000;

const ICONS = {
  sparkle: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 2.2c.55 4.9 2.4 6.75 7.3 7.3-4.9.55-6.75 2.4-7.3 7.3-.55-4.9-2.4-6.75-7.3-7.3 4.9-.55 6.75-2.4 7.3-7.3Z"/><path fill="currentColor" opacity=".55" d="M19 15.2c.25 2.2 1.1 3.05 3.3 3.3-2.2.25-3.05 1.1-3.3 3.3-.25-2.2-1.1-3.05-3.3-3.3 2.2-.25 3.05-1.1 3.3-3.3Z"/></svg>',
  refresh: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M20 11a8 8 0 0 0-14.3-4.2M4 4v4.5h4.5"/><path d="M4 13a8 8 0 0 0 14.3 4.2M20 20v-4.5h-4.5"/></svg>',
  plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
  x: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg>',
  fork: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="7" cy="5" r="2.2"/><circle cx="17" cy="19" r="2.2"/><path d="M7 7.2v3.3a4 4 0 0 0 4 4h2.5a3.5 3.5 0 0 1 3.5 3.5"/></svg>',
  limit: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><circle cx="12" cy="12" r="8.5"/><path d="m6 6 12 12"/></svg>',
  edit: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h4l10.5-10.5a2.1 2.1 0 0 0-3-3L5 17v3Z"/><path d="m13.5 6 3 3"/></svg>',
  arrow: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>',
  menu: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M4 7h16M4 12h16M4 17h16"/></svg>',
  more: '<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/></svg>',
  trash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 7h14M10 7V4.5h4V7M7 7l.8 12h8.4L17 7"/></svg>',
  check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  map: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><circle cx="12" cy="12" r="2.4"/><path d="M12 9.6V4.6M14.3 13.2l4.3 2.5M9.7 13.2l-4.3 2.5"/><circle cx="12" cy="3.4" r="1.5" fill="currentColor" stroke="none"/><circle cx="19.9" cy="16.8" r="1.5" fill="currentColor" stroke="none"/><circle cx="4.1" cy="16.8" r="1.5" fill="currentColor" stroke="none"/></svg>',
  planview: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><path d="M12 3v18"/><rect x="6.2" y="5" width="11.6" height="4.2" rx="1.4"/><rect x="6.2" y="14.8" width="11.6" height="4.2" rx="1.4"/></svg>'
};
const ic = (n, cls) => (ICONS[n] || '').replace('<svg ', cls ? '<svg class="' + cls + '" ' : '<svg ');

/* ── small utilities ───────────────────── */
const $ = (s, el) => (el || document).querySelector(s);
const $$ = (s, el) => Array.from((el || document).querySelectorAll(s));
function esc(s){
  return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
const BANNED_RE = /\bcalm(?:ly)?\b/gi;
function calmstrip(v){
  if(v == null) return v;
  let s = String(v);
  if(!BANNED_RE.test(s)){ BANNED_RE.lastIndex = 0; return s; }
  BANNED_RE.lastIndex = 0;
  s = s.replace(/beautiful[,]?\s+(?:and\s+)?calm(?:ly)?\b/gi, 'beautiful')
    .replace(/\bcalm(?:ly)?\s+and\s+uncluttered\b/gi, 'uncluttered')
    .replace(/\bcalm(?:ly)?[,\s]+uncluttered\b/gi, 'uncluttered')
    .replace(/\breads?\s+calm(?:ly)?\b/gi, m => /^reads/i.test(m) ? 'reads clearly' : 'read clearly')
    .replace(/\bcalm(?:ly)?\s+and\s+/gi, '')
    .replace(/\band\s+calm(?:ly)?\b/gi, '')
    .replace(/[ \t]*\bcalm(?:ly)?\b[ \t]*,?[ \t]*/gi, ' ')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/[ \t]+([,.;:!?])/g, '$1')
    .replace(/([,;:])\s*([,.;:!?])/g, '$2');
  return s;
}
function scrubDeep(o){
  if(typeof o === 'string') return calmstrip(o);
  if(Array.isArray(o)){ for(let i = 0; i < o.length; i++) o[i] = scrubDeep(o[i]); return o; }
  if(o && typeof o === 'object'){ Object.keys(o).forEach(k => { o[k] = scrubDeep(o[k]); }); }
  return o;
}
function clean(v, max){
  const s = calmstrip(String(v == null ? '' : v).replace(/\s+/g, ' ').trim());
  return max ? s.slice(0, max).trim() : s;
}
const nowISO = () => new Date().toISOString();
let icCounter = 0;
function uid(p){ icCounter++; return p + '-' + Date.now().toString(36).slice(-4) + icCounter.toString(36) + Math.random().toString(36).slice(2, 5); }
function pad2(n){ return String(n).padStart(2, '0'); }
function toDateInput(iso){
  if(!iso) return '';
  const d = new Date(iso); if(isNaN(d.getTime())) return '';
  return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
}
function fromDateInput(v){
  if(!v) return null;
  const parts = String(v).split('-').map(Number);
  if(parts.length !== 3 || !parts[0] || !parts[1] || !parts[2]) return null;
  return new Date(parts[0], parts[1] - 1, parts[2], 10, 0, 0).toISOString();
}
function dayDiff(iso){
  const d = new Date(iso); if(isNaN(d.getTime())) return 0;
  d.setHours(0, 0, 0, 0);
  const t = new Date(); t.setHours(0, 0, 0, 0);
  return Math.round((d.getTime() - t.getTime()) / 86400000);
}
function rel(iso){
  if(!iso) return '';
  const n = dayDiff(iso);
  if(n === 0) return 'today';
  if(n === -1) return 'yesterday';
  if(n === 1) return 'tomorrow';
  if(n < 0){
    const a = -n;
    if(a < 14) return a + ' days ago';
    if(a < 60) return Math.round(a / 7) + ' weeks ago';
    return fmtDate(iso);
  }
  if(n < 14) return 'in ' + n + ' days';
  if(n < 60) return 'in ' + Math.round(n / 7) + ' weeks';
  return 'on ' + fmtDate(iso);
}
function fmtDate(iso){
  if(!iso) return '';
  const d = new Date(iso); if(isNaN(d.getTime())) return '';
  const s = d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  return d.getFullYear() === new Date().getFullYear() ? s : s + ' ' + d.getFullYear();
}
function fmtDateLong(iso){
  if(!iso) return '';
  const d = new Date(iso); if(isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
}
function relTime(iso){
  if(!iso) return '';
  const t = new Date(iso).getTime(); if(isNaN(t)) return '';
  const diff = (Date.now() - t) / 1000;
  if(diff < 45) return 'just now';
  if(diff < 3600) return Math.max(1, Math.round(diff / 60)) + ' min ago';
  if(diff < 86400) return Math.round(diff / 3600) + ' h ago';
  if(diff < 86400 * 14) return Math.round(diff / 86400) + ' d ago';
  return fmtDate(iso);
}
function isOverdue(iso){
  if(!iso) return false;
  const d = new Date(iso); if(isNaN(d.getTime())) return false;
  const t = new Date(); t.setHours(0, 0, 0, 0);
  return d.getTime() < t.getTime();
}
function daysSince(iso){ return (Date.now() - new Date(iso).getTime()) / 86400000; }
function numWord(n){
  const w = ['Zero', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten'];
  return n >= 0 && n <= 10 ? w[n] : String(n);
}
function parseJsonLoose(text){
  let t = String(text || '').trim();
  t = t.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '').trim();
  try{ return JSON.parse(t); }catch(e){}
  const i = t.indexOf('{'), j = t.lastIndexOf('}');
  if(i >= 0 && j > i){ try{ return JSON.parse(t.slice(i, j + 1)); }catch(e){} }
  throw new Error('The answer was not valid JSON.');
}
function trimSession(text, max){
  if(text.length <= max) return text;
  const head = Math.floor(max * 0.18), tail = max - head;
  return text.slice(0, head) + '\n\n[... middle of the session left out because it was very long ...]\n\n' + text.slice(-tail);
}
function compactSessionText(raw){
  const lines = raw.split(/\r?\n/).filter(l => l.trim());
  const out = []; let hits = 0;
  for(const line of lines){
    let done = false;
    if(line.trim().startsWith('{')){
      try{
        const o = JSON.parse(line);
        const role = o.role || (o.message && o.message.role) || o.type || '';
        let content = o.content !== undefined ? o.content : (o.message && o.message.content);
        if(Array.isArray(content)) content = content.map(c => (c && (c.text || c.content)) || '').join(' ');
        else if(content && typeof content === 'object') content = content.text || content.content || '';
        if(role && typeof content === 'string' && content.trim()){
          out.push(String(role).toUpperCase() + ': ' + content.trim()); hits++; done = true;
        }
      }catch(e){}
    }
    if(!done) out.push(line);
  }
  return hits >= 3 ? out.join('\n') : raw;
}

/* ── seed: six example plans ───────────── */
function seed(){
  const base = new Date(); base.setHours(10, 0, 0, 0);
  const at = (off, hour) => {
    const d = new Date(base);
    d.setDate(d.getDate() + off);
    if(hour != null) d.setHours(hour, 0, 0, 0);
    return d.toISOString();
  };
  const mk = (id, title, off, why, detail, ass, nc) => ({
    id: id, title: title, date: at(off), why: why, detail: detail || '',
    assumptions: (ass || []).map((x, i) => typeof x === 'string'
      ? { id: id + 'a' + (i + 1), text: x, checkedAt: null, recheckBy: null }
      : { id: x.id || (id + 'a' + (i + 1)), text: x.text, checkedAt: x.checkedAt || null, recheckBy: x.recheckBy || null }),
    notChosen: (nc || []).map(x => typeof x === 'string' ? { text: x, why: '' } : { text: x.text, why: x.why || '' })
  });

  /* ── 1 · a plan full of technology choices ── */
  const app = {
    id: 'p-app',
    title: 'Build the Living Plans app',
    intent: {
      need: 'Build a web app where a goal, the choices behind it and the options rejected stay readable for months.',
      limits: [
        { id: 'al1', text: 'No accounts in v1' },
        { id: 'al2', text: 'One screen, no dashboard noise' },
        { id: 'al3', text: 'Ship on GitHub Pages' }
      ],
      createdAt: at(-50), updatedAt: at(-1), recheckBy: at(30)
    },
    createdAt: at(-50), updatedAt: at(-1), lastCheckedAt: at(-1, 9),
    branches: [
      {
        id: 'main', name: 'Main path', forkDecisionId: null, status: 'active',
        closedReason: null, closedAt: null, reopenedAt: null,
        decisions: [
          mk('ad1', 'Build it as a web app', -48, 'A tree of choices needs a screen — and a web app opens everywhere.',
            'The Hermes preview pane can show any URL, so the same app can sit beside the chat. A native app would mean one codebase per system for a read-first tool.',
            ['I read plans on a laptop screen'],
            [{ text: 'Native desktop app', why: 'One codebase per system for a screen that mostly shows text.' }, { text: 'Paper and a notebook', why: 'No links, no search, nothing to re-read.' }]),
          mk('ad2', 'Start with one self-contained HTML file', -41, 'No build step, opens offline, one file to publish.',
            'Fonts, CSS and JS are inlined by a small build.py; the result is one index.html. It depends on the choice above: a web app is what makes a single file possible.',
            ['One file stays under a megabyte', 'Vanilla JS is enough for cards and a tree'],
            [{ text: 'React + Vite', why: 'Fast to grow — and a toolchain to keep alive for a one-screen app.' }, { text: 'Next.js + Supabase', why: 'Real accounts on day one — more than the first week needs.' }]),
          mk('ad3', 'Keep plans in the browser first', -34, 'No server to run, nothing to keep alive.',
            'localStorage holds one JSON object; Export/Import moves plans between machines. A server can be added later without changing the shape of a plan.',
            ['One person, one browser, is enough until plans exist'],
            [{ text: 'A small server on the VPS', why: 'One set of plans on every device — but a service to run from day one.' }, { text: 'Markdown files in the vault', why: 'Lovely in Obsidian; hard to edit a tree in a UI.' }])
        ]
      },
      {
        id: 'b-tree', name: 'Own the tree', forkDecisionId: 'ad1', status: 'active',
        closedReason: null, closedAt: null, reopenedAt: null,
        decisions: [
          mk('bt1', 'Draw the tree myself with cards and SVG', -27, 'Full control of the look, nothing to fight.',
            'Cards sit on a pixel grid, heights are measured from the DOM, wires are SVG curves. Other paths hang beside the spine at the step where they fork.',
            ['A few dozen cards per plan at most'],
            [{ text: 'React Flow', why: 'Pan and zoom ready-made — heavier, and a library’s look.' }, { text: 'Mermaid', why: 'Fast, but it reads as a diagram, not a place to stay.' }, { text: 'D3 tree layout', why: 'Gorgeous, and a week of work before the first plan.' }])
        ]
      },
      {
        id: 'b-model', name: 'DeepSeek Challenger', forkDecisionId: 'ad1', status: 'active',
        closedReason: null, closedAt: null, reopenedAt: null,
        decisions: [
          mk('bm1', 'Use DeepSeek for the Challenger', -20, 'Cheap, fast, already wired into Hermes, and its JSON mode behaves.',
            'deepseek-flash answers a Challenger pass in about a second. Deep thinking is switched off for structured calls: with it on, JSON came back wordy and slow.',
            ['A cent-scale model is strong enough to challenge a small plan'],
            [{ text: 'GPT-4o mini', why: 'A second vendor for about the same result.' }, { text: 'Claude Sonnet', why: 'Better prose, several times the price for two sentences.' }, { text: 'Local Llama', why: 'Free per call — and a GPU bill for anything useful.' }])
        ]
      },
      {
        id: 'b-hermes', name: 'Hermes session drafts', forkDecisionId: 'ad1', status: 'active',
        closedReason: null, closedAt: null, reopenedAt: null,
        decisions: [
          mk('bh1', 'Draft plans with Hermes, not copy-paste', -3, 'I already talk my choices out in sessions; the agent can read them.',
            'A small server on the VPS reads this profile’s sessions, groups them by goal, and can merge several sessions into one plan. Hermes calls the same API from a plugin.',
            ['Most plans span more than one session', 'Sessions are readable from the profile state database'],
            [{ text: 'A paste box', why: 'Works today — I would never keep it up to date.' }, { text: 'An automatic watcher', why: 'Would capture everything, including nothing.' }])
        ]
      },
      {
        id: 'b-canvas', name: 'Obsidian Canvas', forkDecisionId: 'ad1', status: 'closed',
        closedReason: 'Canvas files are JSON positioned by hand. The tree would not stay readable, and mobile Canvas is clumsy.',
        closedAt: at(-26), reopenedAt: null,
        decisions: [
          mk('ac1', 'Keep plans as canvas files', -45, 'Everything already lives in the vault.', '', [], [])
        ]
      },
      {
        id: 'b-pages', name: 'GitHub Pages', forkDecisionId: 'ad2', status: 'active',
        closedReason: null, closedAt: null, reopenedAt: null,
        decisions: [
          mk('bp1', 'Publish on GitHub Pages', -12, 'A public URL with zero servers to keep.',
            'The repo is public under kornava and Pages serves the built index.html from main. The same file runs offline. This path depends on the single-file choice above.',
            ['Pages keeps serving a 450 KB single file'],
            [{ text: 'Vercel', why: 'Great workflow, another account.' }, { text: 'Tailscale only', why: 'Works for me; not for sharing.' }])
        ]
      },
      {
        id: 'b-server', name: 'Server + Hermes plugin', forkDecisionId: 'ad3', status: 'active',
        closedReason: null, closedAt: null, reopenedAt: null,
        decisions: [
          mk('as1', 'Run a small server on the VPS', -5, 'It keeps the plans, the DeepSeek key and the session index.',
            'Python stdlib only: SQLite for plans, the app at /, JSON under /api. Bound to the Tailscale address so only my devices see it.',
            ['Tailscale-only access is enough for one owner'],
            [{ text: 'Supabase', why: 'Hosted and instant — plans leave my machines.' }]),
          mk('as2', 'Open the plan beside the chat', -1, 'The tree sits next to the conversation that changes it.',
            '', [], [{ text: 'A separate browser tab', why: 'Works, but the context switch loses the thread.' }])
        ]
      }
    ],
    findings: [
      {
        id: 'af1', targetType: 'option', targetId: 'ad3', optionIndex: 0,
        short: 'Reconsider the server: this plan now lives on three devices.',
        text: 'You chose localStorage when one browser was enough. The plan is now opened from Safari, the preview pane and the Mac — each keeps its own copy. A small server gives one set of plans, and takes the DeepSeek key out of the browser.',
        raisedAt: at(-1, 10), state: 'open', by: 'Challenger', source: 'seed', ruleKey: null
      },
      {
        id: 'af2', targetType: 'decision', targetId: 'ad2',
        short: 'One file is past 2,000 lines — set the split threshold now.',
        text: 'The single file is why the app ships in one drag, but every change now re-renders 2,000 lines. Decide the line count where a build step becomes cheaper than no build step.',
        raisedAt: at(-2, 9), state: 'open', by: 'Challenger', source: 'seed', ruleKey: null
      },
      {
        id: 'af3', targetType: 'decision', targetId: 'ad1',
        short: 'Who reads a plan on a phone?',
        text: 'If nobody opens a plan on a phone, the narrow layout can wait.',
        raisedAt: at(-33, 9), state: 'resolved', by: 'Challenger', source: 'seed', ruleKey: null,
        resolvedAt: at(-30, 18), resolution: 'Checked — plans get reread on the phone; the narrow layout stays.'
      }
    ]
  };

  /* ── 2 · AI bots (the owner's own example) ── */
  const bots = {
    id: 'p-bots',
    title: 'AI bots for small businesses',
    intent: {
      need: 'Sell digital products for passive\u00a0income — starting with simple AI bots for small businesses.',
      limits: [
        { id: 'l1', text: '€300 to start' },
        { id: 'l2', text: 'About 1 hour a day' },
        { id: 'l3', text: 'No custom client work' }
      ],
      createdAt: at(-110), updatedAt: at(-4), recheckBy: null
    },
    createdAt: at(-110), updatedAt: at(-1), lastCheckedAt: at(-1, 9),
    branches: [
      {
        id: 'main', name: 'Main path', forkDecisionId: null, status: 'active',
        closedReason: null, closedAt: null, reopenedAt: null,
        decisions: [
          {
            id: 'd1', title: 'Sell AI bots', date: at(-104),
            why: 'I know Hermes. Firms need simple bots.',
            detail: 'I could sell many digital things — templates, a course, designs. Bots win because I already build them with Hermes, and every business repeats the same answers all day.',
            assumptions: [
              { id: 'a1', text: 'Small businesses will pay for a bot without a demo call', checkedAt: at(-24), recheckBy: null },
              { id: 'a2', text: 'I can make one bot in a day', checkedAt: at(-24), recheckBy: at(10) }
            ],
            notChosen: [
              { text: 'Templates', why: 'Cheap and crowded; I have no audience.' },
              { text: 'A course', why: 'Needs an audience I do not have yet.' }
            ]
          },
          {
            id: 'd2', title: 'Automate the marketing', date: at(-97),
            why: 'Posting by hand would eat my only hour.',
            detail: 'The business has to run while I sleep, so the posting is scheduled, not hand-made every morning.',
            assumptions: [
              { id: 'a3', text: 'One scheduled post a day brings enough visitors', checkedAt: at(-20), recheckBy: null },
              { id: 'a4', text: 'I can write a week of posts in one hour', checkedAt: at(-20), recheckBy: null }
            ],
            notChosen: [
              { text: 'Post by hand daily', why: 'Takes the only hour I have.' },
              { text: 'Paid ads', why: 'Spends money before I know what sells.' }
            ]
          },
          {
            id: 'd3', title: 'Sell on a landing page', date: at(-90),
            why: 'One page sells while I sleep.',
            detail: 'No calls, no invoices by hand. A visitor reads the page, picks a bot, pays, and gets a link to start.',
            assumptions: [
              { id: 'a5', text: 'Owners will pay online without a call', checkedAt: null, recheckBy: null },
              { id: 'a6', text: 'One page is enough to explain the bot', checkedAt: null, recheckBy: null }
            ],
            notChosen: [
              { text: 'Sell only in chats', why: 'Every sale needs me online.' },
              { text: 'A marketplace', why: 'Fees, and no control over the story.' }
            ]
          },
          {
            id: 'd4', title: 'Use WhatsApp, not Telegram', date: at(-83),
            why: 'Owners already check WhatsApp daily.',
            detail: 'Telegram is big with tech people. WhatsApp is where local shops and clinics already answer customers — the bot should live where the owner looks.',
            assumptions: [
              { id: 'a7', text: 'Owners reply to a bot on WhatsApp', checkedAt: at(-12), recheckBy: null },
              { id: 'a8', text: 'A simple link is enough to start', checkedAt: at(-12), recheckBy: null }
            ],
            notChosen: [
              { text: 'Telegram', why: 'Less used by local businesses.' },
              { text: 'Email', why: 'Slow replies, easy to ignore.' }
            ]
          },
          {
            id: 'd5', title: 'GitHub + Cloudflare Pages', date: at(-76),
            why: 'Free, and the site updates when I push.',
            detail: 'The code lives on GitHub. Every push publishes the landing page on Cloudflare Pages — no server to look after.',
            assumptions: [
              { id: 'a9', text: 'The free plans are enough at the start', checkedAt: at(-8), recheckBy: null },
              { id: 'a10', text: 'I can deploy by pushing code', checkedAt: at(-8), recheckBy: null }
            ],
            notChosen: [
              { text: 'A WordPress site', why: 'Plugins and hosting to maintain.' },
              { text: 'Host on my VPS', why: 'One more thing to keep alive.' }
            ]
          },
          {
            id: 'd6', title: 'One bot for each trade', date: at(-68),
            why: 'Each trade asks different questions.',
            detail: 'A clinic bot, a shop bot, a garage bot. Each one comes with its own answers, so the owner recognises their business on the page.',
            assumptions: [
              { id: 'a11', text: 'Three bot types are enough to start', checkedAt: null, recheckBy: null },
              { id: 'a12', text: 'Buyers pick the bot for their trade', checkedAt: null, recheckBy: null }
            ],
            notChosen: [
              { text: 'One generic bot', why: 'Too vague to sell; answers feel wrong.' },
              { text: 'Restaurants only', why: 'Small market near me.' }
            ]
          }
        ]
      },
      {
        id: 'b-telegram', name: 'Add Telegram later', forkDecisionId: 'd4', status: 'active',
        closedReason: null, closedAt: null, reopenedAt: null,
        decisions: [
          {
            id: 'g1', title: 'Add Telegram after ten sales', date: at(-52),
            why: 'Some owners still prefer Telegram.',
            detail: 'Not now: one bot to run first. After ten sales, the same bot can be copied to Telegram for the owners who never open WhatsApp.',
            assumptions: [
              { id: 'ga1', text: 'Ten sales come before Telegram is needed', checkedAt: null, recheckBy: null }
            ],
            notChosen: [
              { text: 'Build both now', why: 'Two bots to run before one buyer.' }
            ]
          }
        ]
      },
      {
        id: 'b-manual', name: 'Post by hand daily', forkDecisionId: 'd2', status: 'closed',
        closedReason: 'It eats the one hour I have — and it does not sell while I sleep.',
        closedAt: at(-46), reopenedAt: null,
        decisions: [
          {
            id: 'h1', title: 'Post three videos a day', date: at(-56),
            why: 'Showing up daily gets noticed fast.',
            detail: 'A short video every morning, noon and evening, filmed and posted by hand.',
            assumptions: [
              { id: 'ha1', text: 'Three posts a day bring buyers', checkedAt: null, recheckBy: null },
              { id: 'ha2', text: 'I can keep it up for a month', checkedAt: null, recheckBy: null }
            ],
            notChosen: []
          }
        ]
      }
    ],
    findings: [
      {
        id: 'f1', targetType: 'decision', targetId: 'd1',
        short: 'Ask three owners what they would pay.',
        text: 'You chose AI bots because you know Hermes — not because a buyer said yes. Ask three owners what they would pay this week.',
        raisedAt: at(-1, 9), state: 'open', by: 'Challenger', source: 'seed', ruleKey: null
      },
      {
        id: 'f2', targetType: 'branch', targetId: 'b-manual',
        short: 'Is the reason still true?',
        text: 'This path stopped because posting by hand eats your hour. Schedulers now post a week of content in one hour. Is the reason still true?',
        raisedAt: at(-2, 9), state: 'open', by: 'Challenger', source: 'seed', ruleKey: null
      },
      {
        id: 'f3', targetType: 'decision', targetId: 'd4',
        short: 'Check WhatsApp’s rules for bots.',
        text: 'WhatsApp may limit simple bots or charge per chat. Check the rules before building.',
        raisedAt: at(-16, 9), state: 'resolved', by: 'Challenger', source: 'seed', ruleKey: null,
        resolvedAt: at(-12, 18), resolution: 'Checked: a click-to-chat link works for the first version.'
      },
      {
        id: 'f4', targetType: 'option', targetId: 'd4', optionIndex: 0,
        short: 'Reconsider Telegram for your first ten sales.',
        text: 'You already run Hermes on Telegram, so a bot there ships in an evening. WhatsApp Business needs a provider and approval. Start on Telegram, add WhatsApp when a buyer asks.',
        raisedAt: at(-1, 10), state: 'open', by: 'Challenger', source: 'seed', ruleKey: null
      }
    ]
  };

  /* ── 3 · a small trip plan ── */
  const trip = {
    id: 'p-trip',
    title: 'A slow trip to France in spring',
    intent: {
      need: 'Spend two slow weeks in France in April — see friends, finish admin, no rushing.',
      limits: [
        { id: 'tl1', text: 'Under €1,200' },
        { id: 'tl2', text: 'Before school holidays' },
        { id: 'tl3', text: 'No work meetings' }
      ],
      createdAt: at(-16), updatedAt: at(-2), recheckBy: null
    },
    createdAt: at(-16), updatedAt: at(-2), lastCheckedAt: at(-3, 9),
    branches: [
      {
        id: 'main', name: 'Main path', forkDecisionId: null, status: 'active',
        closedReason: null, closedAt: null, reopenedAt: null,
        decisions: [
          {
            id: 't1', title: 'Fly into Paris first', date: at(-15),
            why: 'Friends and admin are near Paris.',
            detail: 'Starting near Paris means no cross-country day while jet-lagged.',
            assumptions: [
              { id: 'ta1', text: 'A direct flight stays under €450', checkedAt: at(-3), recheckBy: null }
            ],
            notChosen: [
              { text: 'Fly into Marseille', why: 'Cheaper, but a long first day.' }
            ]
          },
          {
            id: 't2', title: 'Book the flat before the flights', date: at(-6),
            why: 'Dates set the flight price.',
            detail: '',
            assumptions: [
              { id: 'ta2', text: 'The flat is free 5–26 April', checkedAt: null, recheckBy: null }
            ],
            notChosen: [
              { text: 'Wait for a flight sale', why: 'Then pay more for the flat.' }
            ]
          }
        ]
      }
    ],
    findings: []
  };

  /* ── 4 · a small habit plan ── */
  const run = {
    id: 'p-run',
    title: 'Run 5 km without stopping',
    intent: {
      need: 'Run 5 km comfortably three times a week by the end of March.',
      limits: [
        { id: 'rl1', text: 'Three runs a week' },
        { id: 'rl2', text: 'No gym' },
        { id: 'rl3', text: 'Shoes under €80' }
      ],
      createdAt: at(-22), updatedAt: at(-1), recheckBy: null
    },
    createdAt: at(-22), updatedAt: at(-1), lastCheckedAt: at(-2, 9),
    branches: [
      {
        id: 'main', name: 'Main path', forkDecisionId: null, status: 'active',
        closedReason: null, closedAt: null, reopenedAt: null,
        decisions: [
          {
            id: 'r1', title: 'Start with 20 slow minutes', date: at(-21),
            why: 'Slow minutes build the habit safely.',
            detail: '',
            assumptions: [
              { id: 'ra1', text: 'Three mornings a week stay free', checkedAt: at(-2), recheckBy: null }
            ],
            notChosen: [
              { text: 'A couch-to-5K app', why: 'Another plan to follow; I know the basics.' }
            ]
          },
          {
            id: 'r2', title: 'Run every other day', date: at(-7),
            why: 'Rest days make legs stronger.',
            detail: '',
            assumptions: [
              { id: 'ra2', text: 'Mornings before work stay free', checkedAt: null, recheckBy: null }
            ],
            notChosen: [
              { text: 'Run daily', why: 'Sore knees after week one.' }
            ]
          }
        ]
      }
    ],
    findings: []
  };

  /* ── 5 · building a house: two chains, many parallel choices, a stated and an inferred closed path ── */
  const house = {
    id: 'p-house',
    title: 'Build the house in Sidi Ali Ben Aoun',
    intent: {
      need: 'Build a 120 m² house on our plot that we can move into without debt stress.',
      limits: [
        { id: 'hl1', text: 'No loan above 80,000 TND' },
        { id: 'hl2', text: 'Start the works this year' },
        { id: 'hl3', text: 'Keep the two olive trees' }
      ],
      createdAt: at(-150), updatedAt: at(-4), recheckBy: null
    },
    createdAt: at(-150), updatedAt: at(-4), lastCheckedAt: at(-1, 9),
    branches: [
      {
        id: 'main', name: 'Main path', forkDecisionId: null, status: 'active',
        closedReason: null, closedAt: null, reopenedAt: null,
        decisions: [
          mk('h1', 'Choose the architect', -122,
            'The plans must fit the plot, the trees and our budget.',
            'Three quotes, picked the one who walked the plot twice.',
            ['Quotes stay under 9,000 TND'],
            [{ text: 'Design–build contractor', why: 'Design rushed, 14,000 TND more' }]),
          mk('h2', 'Approve the plans and file the permit', -72,
            'Work cannot start without the approved permit.',
            'Filed at the municipality with the architect.',
            ['The permit comes back in about six weeks'],
            [{ text: 'Start before the permit', why: 'The fine risk is not worth it' }]),
          mk('h3', 'Sign the mason for the shell', -24,
            'He built my cousin’s house and is free in March.',
            'Price agreed per m², paid in three milestones.',
            ['Cement stays under 14 TND a bag'],
            [{ text: 'The cheapest quote from the town', why: 'No reference, no fixed price' }])
        ]
      },
      {
        id: 'b-hbudget', name: 'Set the budget split', forkDecisionId: '@goal', status: 'active',
        closedReason: null, closedAt: null, reopenedAt: null, inferred: false,
        decisions: [
          mk('hb1', 'Split the budget in three phases', -134,
            'Pay as the cash comes in, no loan.',
            'Phase 1: shell and roof. Phase 2: openings and plumbing. Phase 3: finishing.',
            ['Each phase is paid from savings, not credit'], [])
        ]
      },
      {
        id: 'b-hins', name: 'Choose the wall insulation', forkDecisionId: '@goal', status: 'active',
        closedReason: null, closedAt: null, reopenedAt: null, inferred: false,
        decisions: [
          mk('hi1', 'Double wall + 5 cm insulation', -40,
            'Cooler summers and far less heating in winter.',
            'Brick 12 cm + air gap and board + brick 10 cm.',
            ['The extra 6,000 TND fits phase two'], [])
        ]
      },
      {
        id: 'b-hroof', name: 'Decide the roof', forkDecisionId: '@goal', status: 'active',
        closedReason: null, closedAt: null, reopenedAt: null, inferred: false,
        decisions: [
          mk('hr1', 'Flat terrace roof, 8 cm insulation', -38,
            'We can add a room upstairs later without rebuilding the roof.',
            '', ['The slab can carry a future floor'], [])
        ]
      },
      {
        id: 'b-hwater', name: 'Pick the water heater', forkDecisionId: '@goal', status: 'active',
        closedReason: null, closedAt: null, reopenedAt: null, inferred: false,
        decisions: [
          mk('hw1', 'Solar water heater on the roof', -31,
            'Sun is free; electricity bills stay low in winter.',
            '300 L tank, two collectors.', [],
            [{ text: 'Electric heater', why: 'Winter bills would double' }])
        ]
      },
      {
        id: 'b-hdb', name: 'Design–build with one contractor', forkDecisionId: 'h1', status: 'closed',
        closedReason: 'The contractor’s design was 14,000 TND more and rushed the plan.',
        closedAt: at(-104), reopenedAt: null, inferred: false,
        decisions: [
          mk('hdb1', 'Build with one design–build firm', -120,
            'One contract, one price, one person to call.', '', [], [])
        ]
      },
      {
        id: 'b-hloan', name: 'Apply for a bank loan', forkDecisionId: '@goal', status: 'closed',
        closedReason: 'Asked about a bank loan in July, then switched to paying cash by phases; never came back to it. No reason was given.',
        closedAt: at(-138), reopenedAt: null, inferred: true,
        decisions: [
          mk('hln1', 'Apply for a bank loan', -146,
            'Asked about loan rates and the file to submit.', '', [], [])
        ]
      }
    ],
    findings: [
      { id: 'hf1', targetType: 'decision', targetId: 'hi1', state: 'open', raisedAt: at(-2, 9), short: 'Rock wool is cheaper now',
        text: 'Rock wool now costs less than the 5 cm board you priced in October — same thickness, better in summer. Check the quote before ordering.', by: 'ai' },
      { id: 'hf2', targetType: 'branch', targetId: 'b-hloan', state: 'open', raisedAt: at(-1, 9), short: 'Loan path never had a reason',
        text: 'The loan path was closed only because you stopped asking about it in July. Rates may have moved since — open it again if you want to compare.', by: 'ai' }
    ]
  };

  /* ── 6 · a master plan gathering two product plans ── */
  const master = {
    id: 'p-master',
    title: 'Make a living from my own products',
    master: true,
    members: ['p-app', 'p-bots'],
    intent: {
      need: 'Earn a steady income from products I build once and sell many times — no client hours.',
      limits: [
        { id: 'ml1', text: 'No client work' },
        { id: 'ml2', text: 'Evenings and weekends only' }
      ],
      createdAt: at(-60), updatedAt: at(-5), recheckBy: null
    },
    createdAt: at(-60), updatedAt: at(-5), lastCheckedAt: null,
    branches: [{ id: 'main', name: 'Main path', forkDecisionId: null, status: 'active', closedReason: null, closedAt: null, reopenedAt: null, decisions: [] }],
    findings: [],
    pins: {}
  };

  return {
    v: 3,
    plans: [app, bots, trip, run, house, master],
    ui: { view: 'plan', planId: 'p-app', query: '' },
    settings: { apiKey: '', model: DEFAULT_MODEL, serverUrl: '' }
  };
}

/* ── state ─────────────────────────────── */
function normalize(st){
  st.plans = Array.isArray(st.plans) ? st.plans : [];
  st.plans.forEach(p => {
    p.id = p.id || uid('p'); p.title = clean(p.title, 90) || 'Untitled plan';
    p.intent = p.intent || { need: '', limits: [] };
    p.intent.need = p.intent.need || '';
    p.intent.limits = Array.isArray(p.intent.limits) ? p.intent.limits : [];
    p.intent.limits.forEach(l => { if(typeof l === 'string') l.text = l; l.id = l.id || uid('l'); l.text = l.text || ''; });
    p.branches = Array.isArray(p.branches) ? p.branches : [];
    if(!p.branches.length) p.branches.push({ id: 'main', name: 'Main path', forkDecisionId: null, status: 'active', closedReason: null, closedAt: null, reopenedAt: null, decisions: [] });
    if(!p.branches.some(b => !b.forkDecisionId)) p.branches.unshift({ id: 'main', name: 'Main path', forkDecisionId: null, status: 'active', closedReason: null, closedAt: null, reopenedAt: null, decisions: [] });
    p.branches.forEach(b => {
      b.id = b.id || uid('b'); b.name = b.name || 'Path';
      b.status = b.status === 'closed' ? 'closed' : 'active';
      b.decisions = Array.isArray(b.decisions) ? b.decisions : [];
      b.forkedFromOption = (typeof b.forkedFromOption === 'string' && b.forkedFromOption.trim()) ? b.forkedFromOption.trim() : null;
      b.inferred = !!b.inferred;
      b.decisions.forEach(d => {
        d.id = d.id || uid('d'); d.title = d.title || 'Untitled decision';
        d.why = d.why || ''; d.detail = d.detail || '';
        d.assumptions = Array.isArray(d.assumptions) ? d.assumptions : [];
        d.notChosen = Array.isArray(d.notChosen) ? d.notChosen : [];
        d.assumptions.forEach(a => { a.id = a.id || uid('a'); a.text = a.text || ''; });
        d.notChosen.forEach(n => { if(typeof n === 'string') n.text = n; n.text = n.text || ''; n.why = n.why || ''; });
      });
    });
    p.findings = Array.isArray(p.findings) ? p.findings : [];
    p.findings.forEach(f => {
      f.id = f.id || uid('f'); f.state = f.state === 'resolved' ? 'resolved' : 'open';
      f.raisedAt = f.raisedAt || nowISO(); f.targetType = f.targetType || 'intent'; f.text = f.text || '';
      f.short = f.short || clean(f.text, 60);
      if(f.targetType === 'option'){ f.optionIndex = Math.max(0, parseInt(f.optionIndex, 10) || 0); }
    });
    delete p.queue;
    p.createdAt = p.createdAt || nowISO(); p.updatedAt = p.updatedAt || p.createdAt; p.lastCheckedAt = p.lastCheckedAt || null;
    p.master = !!p.master;
    p.members = Array.isArray(p.members) ? p.members.filter(x => typeof x === 'string') : [];
    if(!p.pins || typeof p.pins !== 'object' || Array.isArray(p.pins)) p.pins = {};
    scrubDeep(p);
  });
  st.ui = (st.ui && typeof st.ui === 'object') ? st.ui : {};
  if(!['plan', 'inbox'].includes(st.ui.view)) st.ui.view = 'plan';
  if(!st.plans.some(p => p.id === st.ui.planId)) st.ui.planId = st.plans[0] ? st.plans[0].id : null;
  if(typeof st.ui.query !== 'string') st.ui.query = '';
  if(!['map', 'plan'].includes(st.ui.planView)) st.ui.planView = 'map';
  if(typeof st.ui.helpSeen !== 'boolean') st.ui.helpSeen = false;
  if(typeof st.ui.showAll !== 'boolean') st.ui.showAll = false;
  if(!st.ui.unfold || typeof st.ui.unfold !== 'object') st.ui.unfold = {};
  st.settings = (st.settings && typeof st.settings === 'object') ? st.settings : {};
  st.settings.apiKey = typeof st.settings.apiKey === 'string' ? st.settings.apiKey : '';
  st.settings.serverUrl = typeof st.settings.serverUrl === 'string' ? st.settings.serverUrl : '';
  if(!MODELS.some(m => m.id === st.settings.model)) st.settings.model = DEFAULT_MODEL;
}
function load(){
  try{
    const raw = localStorage.getItem(KEY);
    if(raw){
      const st = JSON.parse(raw);
      if(st && Array.isArray(st.plans)){ normalize(st); return st; }
    }
  }catch(e){}
  const st = seed(); normalize(st); return st;
}
let S = load();
function saveLocal(){ try{ localStorage.setItem(KEY, JSON.stringify(S)); }catch(e){} }
function save(){ saveLocal(); serverChanged(); }

/* ── server connection (optional) ──────── */
let NET = { ok: false, base: '', ai: false, model: '', version: '', error: '' };
let SYNC = { last: {}, timer: null, dirty: false, flushing: false, pulling: false, pollId: null, warnedAt: 0, firstPull: true };
let pendingHashPlan = null;
saveLocal();
function apiUrl(path){ return (NET.base || '') + path; }
async function apiCall(path, body, opts){
  opts = opts || {};
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), opts.timeout || 30000);
  let res;
  try{
    res = await fetch(apiUrl(path), { method: body === undefined ? 'GET' : 'POST', signal: ctrl.signal,
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body) });
  }catch(err){ clearTimeout(timer); throw new Error(err && err.name === 'AbortError' ? 'The server took too long.' : 'The server is not reachable.'); }
  clearTimeout(timer);
  let data = null;
  try{ data = await res.json(); }catch(e){}
  if(!res.ok || (data && data.ok === false)) throw new Error((data && data.error) || ('Server error ' + res.status));
  return data || {};
}
async function probeServer(base){
  try{
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 3500);
    const res = await fetch(String(base || '').replace(/\/+$/, '') + '/api/health', { signal: ctrl.signal });
    clearTimeout(timer);
    if(!res.ok) return null;
    const h = await res.json();
    return (h && h.ok && h.name === 'living-plans') ? h : null;
  }catch(e){ return null; }
}
const aiAvailable = () => !!((NET.ok && NET.ai) || S.settings.apiKey);
const FRESH = new Set();
function freshFinding(f){ return !!(f && FRESH.has(f.id)); }
function syncServerFooter(){
  const el = $('#saveState'); if(!el) return;
  el.textContent = NET.ok ? 'Synced with your server' : 'Saved in this browser';
}
function syncHash(){
  try{
    const h = S.ui.view === 'inbox' ? '#/inbox' : (plan() ? '#/plan/' + encodeURIComponent(plan().id) : '');
    if(location.hash !== h) history.replaceState(null, '', h || (location.pathname + location.search));
  }catch(e){}
}
function canonVal(v){
  if(Array.isArray(v)) return '[' + v.map(canonVal).join(',') + ']';
  if(v && typeof v === 'object') return '{' + Object.keys(v).sort().filter(k => v[k] !== undefined).map(k => JSON.stringify(k) + ':' + canonVal(v[k])).join(',') + '}';
  return JSON.stringify(v === undefined ? null : v);
}
const sigOfPlans = arr => arr.slice().sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0).map(canonVal).join('\n');
function replacePlan(pl){
  const i = S.plans.findIndex(x => x.id === pl.id);
  if(i >= 0) S.plans[i] = pl; else S.plans.unshift(pl);
  normalize({ v: 3, plans: [pl], ui: { view: 'plan', planId: pl.id, query: '' }, settings: {} });
  SYNC.last[pl.id] = JSON.stringify(pl);
  saveLocal();
}
function adoptNewPlan(pl, msg){
  normalize({ v: 3, plans: [pl], ui: { view: 'plan', planId: pl.id, query: '' }, settings: {} });
  S.plans.unshift(pl);
  SYNC.last[pl.id] = JSON.stringify(pl);
  S.ui.view = 'plan'; S.ui.planId = pl.id; S.ui.query = '';
  selection = null; draft = null;
  saveLocal(); closeModalHard();
  const s = $('#search'); if(s) s.value = '';
  renderSidebarList(); renderTopbar(); renderStagePlan({ animate: true, scrollTop: 0 }); syncSelection(); renderInspector(); syncHash();
  toast(msg || 'Plan drafted — click any choice to fix it. Recheck lets the Challenger review it.');
}
async function flushServer(){
  if(!NET.ok || SYNC.flushing) return;
  if(SYNC.timer){ clearTimeout(SYNC.timer); SYNC.timer = null; }
  SYNC.flushing = true;
  const ids = new Set(S.plans.map(p => p.id));
  try{
    for(const p of S.plans){
      const s = JSON.stringify(p);
      if(SYNC.last[p.id] !== s){
        await apiCall('/api/plans', { plan: p }, { timeout: 15000 });
        SYNC.last[p.id] = s;
      }
    }
    for(const id of Object.keys(SYNC.last)){
      if(!ids.has(id)){
        await apiCall('/api/plans/delete', { id: id }, { timeout: 15000 });
        delete SYNC.last[id];
      }
    }
    SYNC.dirty = false;
  }catch(err){
    SYNC.dirty = true;
    if(Date.now() - SYNC.warnedAt > 20000){ SYNC.warnedAt = Date.now(); toast('Server unreachable — changes stay in this browser for now.'); }
  }
  SYNC.flushing = false;
}
function serverChanged(){
  if(!NET.ok) return;
  SYNC.dirty = true;
  if(SYNC.timer) clearTimeout(SYNC.timer);
  SYNC.timer = setTimeout(function(){ flushServer(); }, 450);
}
function rerenderAll(opts){
  if(!window.__booted) return;
  opts = opts || {};
  renderSidebarList(); renderTopbar(); syncServerFooter();
  const cur = S.ui.view === 'plan' ? plan() : null;
  const sameCur = !!(cur && opts.curSigBefore && opts.curSigBefore === canonVal(cur));
  if(S.ui.view === 'inbox') renderStageInbox({ keep: true });
  else if(cur && !sameCur && !mapDrag && !mapPan && !ghostAi && !draft) renderStagePlan({ animate: false, keepScroll: true });
  syncSelection(); renderInspector();
}
async function pullServerPlans(){
  if(!NET.ok || SYNC.pulling) return;
  SYNC.pulling = true;
  try{
    const res = await apiCall('/api/plans', undefined, { timeout: 20000 });
    const serverPlans = Array.isArray(res.plans) ? res.plans : [];
    if(!serverPlans.length){
      if(S.plans.length){ SYNC.last = {}; await flushServer(); }
    } else if(sigOfPlans(serverPlans) !== sigOfPlans(S.plans)){
      const rawById = {}; serverPlans.forEach(sp => { rawById[sp.id] = JSON.stringify(sp); });
      const curP0 = plan(); const curSigBefore = curP0 ? canonVal(curP0) : '';
      const serverIds = new Set(serverPlans.map(p => p.id));
      const serverIsExactSubset = SYNC.firstPull && serverPlans.every(sp => { const lp = S.plans.find(x => x.id === sp.id); return lp && JSON.stringify(lp) === JSON.stringify(sp); }) && S.plans.some(p => !serverIds.has(p.id));
      if(serverIsExactSubset){
        // Boot only: the server holds an older, smaller copy (a seed upload was interrupted) — finish pushing.
        // After the first pull, a smaller server is a deletion from another device, not a partial upload.
        serverPlans.forEach(sp => { SYNC.last[sp.id] = JSON.stringify(sp); });
        SYNC.firstPull = false;
        await flushServer();
        SYNC.pulling = false;
        return;
      }
      const order = {}; S.plans.forEach((p, i) => { order[p.id] = i; });
      serverPlans.sort((a, b) => {
        const ia = order[a.id] == null ? -1 : order[a.id], ib = order[b.id] == null ? -1 : order[b.id];
        return ia - ib;
      });
      S.plans = serverPlans; normalize(S);
      if(!S.plans.some(p => p.id === S.ui.planId)) S.ui.planId = S.plans[0] ? S.plans[0].id : null;
      if(selection && selection.type === 'decision' && plan() && !findDecision(plan(), selection.id)){ selection = null; draft = null; }
      SYNC.last = {}; S.plans.forEach(p => { const raw = rawById[p.id]; SYNC.last[p.id] = (raw != null) ? raw : ''; });
      if(pendingHashPlan && S.plans.some(p => p.id === pendingHashPlan)){ S.ui.view = 'plan'; S.ui.planId = pendingHashPlan; pendingHashPlan = null; }
      saveLocal();
      if(window.__booted) rerenderAll({ curSigBefore: curSigBefore });
      // the server copy can miss local defaults (ids, pins, flags): push the normalised copies so the two sides match from now on
      if(S.plans.some(p => SYNC.last[p.id] !== JSON.stringify(p))) serverChanged();
    } else {
      serverPlans.forEach(p => { SYNC.last[p.id] = JSON.stringify(p); });
    }
  }catch(err){ /* quiet; next poll retries */ }
  SYNC.firstPull = false;
  SYNC.pulling = false;
  if(window.__booted) syncServerFooter();
}
function startPolling(){
  if(SYNC.pollId) clearInterval(SYNC.pollId);
  SYNC.pollId = setInterval(function(){
    if(document.visibilityState !== 'visible') return;
    if(!NET.ok || SYNC.dirty || SYNC.timer || SYNC.flushing || SYNC.pulling) return;
    if(draft || checking || (modalState && (modalState.busy || modalState.kind === 'edit'))) return;
    pullServerPlans();
  }, 9000);
}
async function initServer(){
  const cands = [];
  if(location.protocol === 'http:' || location.protocol === 'https:') cands.push(location.origin);
  const saved = (S.settings.serverUrl || '').trim().replace(/\/+$/, '');
  if(saved && cands.indexOf(saved) < 0) cands.push(saved);
  let h = null, base = '';
  for(const c of cands){
    h = await probeServer(c);
    if(h){ base = c; break; }
  }
  if(!h){ NET = { ok: false, base: '', ai: false, model: '', version: '', error: '' }; syncServerFooter(); return; }
  NET = { ok: true, base: base, ai: !!h.ai, model: h.model || '', version: h.version || '', error: '' };
  SYNC.last = {};
  await pullServerPlans();
  startPolling();
  syncServerFooter();
  if(window.__booted) rerenderAll();
}

/* transient state */
let selection = null;
let draft = null;
let modalState = null;
let pendingSession = null;
let checking = false;
let menuOpen = false, planMenuOpen = false, sidebarOpen = false;
let lastInspKey = '';
let canvasW = 0, canvasH = 0;

/* ── accessors ─────────────────────────── */
const plan = () => S.plans.find(p => p.id === S.ui.planId) || S.plans[0] || null;
const mainBranch = p => p.branches.find(b => !b.forkDecisionId) || p.branches[0];
const validBranches = p => p.branches.filter(b => b.forkDecisionId && (b.forkDecisionId === '@goal' || findDecision(p, b.forkDecisionId)));
function findDecision(p, id){
  for(const b of p.branches){
    const i = b.decisions.findIndex(d => d.id === id);
    if(i >= 0) return { dec: b.decisions[i], br: b, idx: i };
  }
  return null;
}
const openFindings = p => p.findings.filter(f => f.state === 'open');
const openFindingsFor = (p, type, id) => p.findings.filter(f => f.state === 'open' && f.targetType === type && (type === 'intent' || f.targetId === id));
const allFindingsFor = (p, type, id) => p.findings.filter(f => f.targetType === type && (type === 'intent' || f.targetId === id));
const optFinding = (p, d, i) => { const a = p.findings.filter(f => f.state === 'open' && f.targetType === 'option' && f.targetId === d.id && (f.optionIndex || 0) === i); return a.length ? a[a.length - 1] : null; };
const openOnDecision = (p, d) => p.findings.filter(f => f.state === 'open' && f.targetId === d.id && (f.targetType === 'decision' || f.targetType === 'option'));
const totalOpen = () => S.plans.reduce((n, p) => n + openFindings(p).length, 0);
function locateFinding(fid){
  for(const p of S.plans){ const f = p.findings.find(x => x.id === fid); if(f) return { p: p, f: f }; }
  return null;
}
function planHaystack(p){
  const parts = [p.title, p.intent.need, ...p.intent.limits.map(l => l.text)];
  p.branches.forEach(b => {
    parts.push(b.name || '', b.closedReason || '');
    (b.decisions || []).forEach(d => {
      parts.push(d.title || '', d.why || '', d.detail || '');
      (d.assumptions || []).forEach(a => parts.push(a.text || ''));
      (d.notChosen || []).forEach(n => parts.push(n.text || '', n.why || ''));
    });
  });
  p.findings.forEach(f => parts.push(f.text || ''));
  return parts.join(' ').toLowerCase();
}
function targetKeyForFinding(f){
  if(f.targetType === 'intent') return 'intent';
  if(f.targetType === 'decision' || f.targetType === 'option') return 'd-' + f.targetId;
  if(f.targetType === 'branch'){
    const p = plan(); const b = p.branches.find(x => x.id === f.targetId);
    return (b && b.status === 'closed') ? 'stop-' + f.targetId : 'bh-' + f.targetId;
  }
  return null;
}
function findingTargetLine(p, f){
  if(f.targetType === 'intent') return 'Goal';
  if(f.targetType === 'decision'){
    const fd = findDecision(p, f.targetId);
    if(!fd) return 'Decision';
    return (fd.br.forkDecisionId ? 'On “' + fd.br.name + '”' : 'Main path') + ' · ' + fd.dec.title;
  }
  if(f.targetType === 'option'){
    const fd = findDecision(p, f.targetId);
    if(!fd) return 'Rejected option';
    const opt = (fd.dec.notChosen || [])[f.optionIndex || 0];
    return 'Instead of “' + (opt ? opt.text : 'a rejected option') + '” — after “' + fd.dec.title + '”';
  }
  if(f.targetType === 'branch'){
    const b = p.branches.find(x => x.id === f.targetId);
    if(!b) return 'Path';
    return 'Path · ' + b.name + (b.status === 'closed' ? ' (closed)' : '');
  }
  return '';
}

/* ── sidebar / topbar ──────────────────── */
function renderSidebarList(){
  const q = (S.ui.query || '').trim().toLowerCase();
  const list = S.plans.filter(p => !q || planHaystack(p).includes(q));
  const host = $('#planList');
  host.innerHTML = list.map(p => {
    const cnt = openFindings(p).length;
    const dcount = p.branches.reduce((n, b) => n + b.decisions.length, 0);
    const active = S.ui.view === 'plan' && S.ui.planId === p.id;
    const sub = (p.master ? 'master · ' + (p.members || []).length + ' linked · ' : '') + dcount + ' decision' + (dcount === 1 ? '' : 's') + ' · ' + (cnt ? '<span class="chk">' + cnt + ' to check</span>' : 'nothing new');
    return '<button class="plan-row' + (active ? ' active' : '') + '" data-act="openPlan" data-id="' + p.id + '">' +
      '<span class="pt">' + esc(p.title) + '</span>' +
      '<span class="ps">' + sub + '</span>' +
    '</button>';
  }).join('') || '<div class="plans-empty">' + (q ? 'No plan matches “' + esc(S.ui.query) + '”.' : 'No plans yet — start one above.') + '</div>';
  const pc = $('#planCount'); if(pc) pc.textContent = S.plans.length;
}
function renderTopbar(){
  const tb = $('#topbar'); if(!tb) return;
  const openAll = totalOpen();
  const menuBtn = '<button class="icon-btn menu-btn" data-act="toggleSidebar" aria-label="Open plans">' + ic('menu') + '</button>';
  const p = plan();
  let left = '', right = '';
  if(S.ui.view === 'inbox'){
    left = '<div class="crumbs"><span class="crumb-eyebrow">Challenger</span></div>';
    right = '<div class="top-actions"><button class="pillbtn" data-act="runPass" id="runPassBtn">' + ic('sparkle', 'sp-ic') + ' <span>Check all plans</span></button></div>';
  } else if(p){
    left = '<div class="crumbs"><span class="crumb-eyebrow">Plan</span><span class="crumb-dash">/</span><span class="crumb-plan">' + esc(p.title) + '</span></div>';
    right = '<div class="top-actions">' +
      (p.master ? '' : '<div class="viewtog" role="tablist" aria-label="View">' +
        '<button class="vt' + (S.ui.planView === 'map' ? ' on' : '') + '" role="tab" aria-selected="' + (S.ui.planView === 'map') + '" data-act="setView" data-view="map" title="See the whole plan as a map">' + ic('map') + '<span>Map</span></button>' +
        '<button class="vt' + (S.ui.planView === 'plan' ? ' on' : '') + '" role="tab" aria-selected="' + (S.ui.planView === 'plan') + '" data-act="setView" data-view="plan" title="Read it top to bottom">' + ic('planview') + '<span>Outline</span></button>' +
      '</div>') +
      '<button class="pillbtn' + (openAll ? ' amber' : '') + '" data-act="openInbox" title="Everything the Challenger flagged, in one list">' + ic('sparkle') + ' <span>To check</span>' + (openAll ? '<span class="badge">' + openAll + '</span>' : '') + '</button>' +
      '<button class="pillbtn" data-act="recheck" id="recheckBtn" title="Ask the Challenger to look over the whole plan again">' + ic('refresh') + ' <span>Check again</span></button>' +
      '<div class="planmenu-wrap"><button class="icon-btn" data-act="togglePlanMenu" aria-label="Plan menu">' + ic('more') + '</button>' +
        '<div class="planmenu" id="planMenu"><button class="danger" data-act="askDeletePlan">' + ic('trash') + 'Delete this plan</button></div>' +
      '</div>' +
    '</div>';
  } else {
    left = '<div class="crumbs"><span class="crumb-eyebrow">Plans</span></div>';
  }
  tb.innerHTML = menuBtn + left + right;
  if(checking) setCheckingVisual();
}
function setCheckingVisual(){
  if(S.ui.view === 'inbox'){
    const b = $('#runPassBtn');
    if(b){ b.disabled = true; b.innerHTML = ic('sparkle', 'spin') + ' <span>Reading…</span>'; }
  } else {
    const b = $('#recheckBtn');
    if(b){ b.disabled = true; b.innerHTML = ic('refresh', 'spin') + ' <span>Reading…</span>'; }
  }
}
function showThinking(text){
  const t = $('#thinking'); if(!t) return;
  const tx = $('#thinkingText'); if(tx) tx.textContent = text || 'Challenger is reading the plan…';
  t.classList.add('show');
}
function hideThinking(){ const t = $('#thinking'); if(t) t.classList.remove('show'); }

/* ── plan HTML ─────────────────────────── */
function planHTML(p){
  const main = mainBranch(p);
  const vb = validBranches(p);
  const ifnd = openFindingsFor(p, 'intent').length;
  const flagHtml = ifnd ? '<button class="intent-flag" data-act="selectIntent">' + ic('sparkle') + ' ' + ifnd + ' thing' + (ifnd > 1 ? 's' : '') + ' to check</button>' : '';
  const limitsHtml = p.intent.limits.length
    ? '<span class="lim-key">Limits</span>' + p.intent.limits.map(l => '<span class="limit">' + ic('limit') + esc(l.text) + '</span>').join('')
    : '';
  const parts = [];
  parts.push('<div class="roothead first" data-key="mainhead"><span class="rh-t">Main path</span><span class="rh-s"> · the line of steps you follow</span></div>');
  main.decisions.forEach((d, i) => parts.push(nodeHTML(p, main, d, i)));
  parts.push('<button class="ghost" data-key="ghost" data-act="addDecision" data-branch="' + main.id + '" aria-label="Add the next step">' +
    '<span class="plus">' + ic('plus') + '</span><span>' + (main.decisions.length ? 'Add the next step' : 'Add the first step') + '</span></button>');
  const heads = [];
  if(vb.some(b => b.forkDecisionId === '@goal')) heads.push(['roothead', 'Paths from the goal', 'they start at the goal, not at a step']);
  main.decisions.forEach(d => {
    const ks = vb.filter(b => b.forkDecisionId === d.id);
    if(ks.length > SHELF_INLINE_MAX) heads.push(['sect-' + d.id, 'Other paths from “' + d.title + '”', ks.length + ' path' + (ks.length === 1 ? '' : 's')]);
  });
  heads.forEach(hh => parts.push('<div class="roothead" data-key="' + hh[0] + '"><span class="rh-ic">' + ic('fork') + '</span><span class="rh-t">' + esc(hh[1]) + '</span><span class="rh-s"> · ' + esc(hh[2]) + '</span></div>'));
  vb.forEach(b => {
    const bhHtml = bheadHTML(p, b);
    if(bhHtml) parts.push(bhHtml);
    b.decisions.forEach((d, i) => parts.push(nodeHTML(p, b, d, i)));
    if(b.status === 'closed') parts.push(stopHTML(p, b));
    else parts.push('<button class="ghost" data-key="bg-' + b.id + '" data-act="addDecision" data-branch="' + b.id + '" aria-label="Add the next step to this path">' +
      '<span class="plus">' + ic('plus') + '</span><span>Add the next step</span></button>');
  });
  return '' +
    '<div class="hero">' +
      '<div class="hero-eyebrow"><span>Goal</span><span class="edot"></span></div>' +
      '<div class="intent-hit" role="button" tabindex="0" data-act="selectIntent" aria-label="Open the goal">' +
        '<h1 class="hero-title">' + esc(p.intent.need) + '</h1>' +
        '<div class="limits">' + limitsHtml + flagHtml + '</div>' +
      '</div>' +
    '</div>' +
    '<div class="stem"></div>' +
    '<div class="tree-outer"><div class="tree-box" id="treeBox"><div class="tree" id="tree">' +
      '<svg class="wires" id="wires" aria-hidden="true"></svg>' +
      parts.join('') +
    '</div></div></div>' +
    '<div class="tree-foot"><button class="hero-add" data-act="newPathFromGoal" title="Start a new path from the goal — it does not depend on any step of the main path">' + ic('fork') + '<span>New path from the goal</span></button></div>' +
    '<div class="swipe-hint">Swipe sideways to see the side paths</div>';
}
function nodeHTML(p, b, d, idx){
  const isMain = !b.forkDecisionId;
  const canBranch = isMain || b.status !== 'closed';
  const of = openOnDecision(p, d).sort((x, y) => new Date(y.raisedAt) - new Date(x.raisedAt));
  let ignored = '';
  if(d.notChosen && d.notChosen.length){
    const flagIx = [], restIx = [];
    d.notChosen.forEach((n, i) => (optFinding(p, d, i) ? flagIx : restIx).push(i));
    const show = flagIx.slice(0, 2);
    restIx.forEach(i => { if(show.length < 2) show.push(i); });
    const shown = show.map(i => {
      const n = d.notChosen[i]; const f = optFinding(p, d, i);
      return '<span class="otag' + (f ? ' flag' + (freshFinding(f) ? ' fresh' : '') : '') + '">' +
        (f ? ic('sparkle', 'otag-ic') : '') +
        '<span class="otxt">' + esc(n.text) + '</span>' +
        (canBranch ? '<button class="otag-fork" data-act="forkFromOption" data-dec="' + d.id + '" data-ix="' + i + '" aria-label="Start a new path from ' + esc(n.text) + '" title="Start a new path from this option">' + ic('plus') + '</button>' : '') +
      '</span>';
    }).join('');
    const more = d.notChosen.length - show.length;
    ignored = '<div class="ignored"><div class="ign-head"><span class="ign">Instead of</span></div><div class="otags">' + shown + (more > 0 ? '<span class="otag more">' + more + ' more</span>' : '') + '</div></div>';
  }
  let band = '';
  if(of.length){
    const f = of[0];
    band = '<div class="findband"><span class="fico">' + ic('sparkle') + '</span><div><div class="fname">Challenger</div><div class="ftxt">' + esc(f.short || f.text) + '</div></div>' + (of.length > 1 ? '<span class="fmore">+' + (of.length - 1) + '</span>' : '') + '</div>';
  }
  return '<article class="node' + ((!isMain && b.status === 'closed') ? ' dim' : '') + '" role="button" tabindex="0" data-key="d-' + d.id + '" data-act="selectNode" data-id="' + d.id + '" aria-label="Decision: ' + esc(d.title) + '">' +
    '<div class="meta"><span class="date">' + fmtDate(d.date) + '</span>' +
      (of.length ? '<span class="fchip">' + ic('sparkle') + of.length + '</span>' : '') +
    '</div>' +
    '<h3>' + esc(d.title) + '</h3>' +
    (d.why ? '<p class="why">' + esc(d.why) + '</p>' : '') +
    ignored + band +
    (canBranch ? '<button class="node-add" data-act="branchFromNode" data-id="' + d.id + '" aria-label="Start a new path from this decision" title="Start a new path from here">' + ic('plus') + '</button>' : '') +
  '</article>';
}
function bheadHTML(p, b){
  const fn = openFindingsFor(p, 'branch', b.id).length;
  if(b.status !== 'closed' && !fn && b.decisions.length && (!b.name || String(b.name).trim().toLowerCase() === String(b.decisions[0].title).trim().toLowerCase())) return '';
  return '<div class="bhead' + (b.status === 'closed' ? ' closed' : '') + '" role="button" tabindex="0" data-key="bh-' + b.id + '" data-act="selectBranch" data-id="' + b.id + '" aria-label="Path: ' + esc(b.name) + '">' +
    '<span class="bico">' + ic('fork') + '</span><span class="nm">' + esc(b.name) + '</span>' +
    (fn ? '<span class="fdot" title="' + fn + ' to check"></span>' : '') +
  '</div>';
}
function stopHTML(p, b){
  const fn = openFindingsFor(p, 'branch', b.id).length;
  return '<article class="stop" role="button" tabindex="0" data-key="stop-' + b.id + '" data-act="selectBranch" data-id="' + b.id + '" aria-label="Closed path: ' + esc(b.name) + '">' +
    '<div class="smeta"><i></i><span>Closed</span><span>·</span><span>' + fmtDate(b.closedAt) + '</span>' + (b.inferred ? '<span class="sinf" title="Deduced from the sessions — never stated outright">inferred</span>' : '') + '</div>' +
    '<p>' + esc(b.closedReason || 'No reason recorded.') + '</p>' +
    (fn ? '<div class="sflag">' + ic('sparkle') + ' Challenger · ' + fn + ' check' + (fn > 1 ? 's' : '') + '</div>' : '') +
    '<button class="mstop-ai" data-act="aiReopen" data-branch="' + b.id + '" title="Ask the Challenger if this closed path can be reopened">' + ic('sparkle') + '<span>Can this reopen?</span></button>' +
    '<div class="reopen">Open path</div>' +
  '</article>';
}

/* ── tree layout & wires ───────────────── */
function layoutTree(animate){
  const p = plan(); const tree = $('#tree'); const svg = $('#wires'); const box = $('#treeBox');
  if(!p || !tree || !svg || !box) return;
  const els = $$('#tree [data-key]');
  const heights = {};
  els.forEach(el => { heights[el.dataset.key] = el.offsetHeight; });
  const main = mainBranch(p);
  const branches = validBranches(p);
  const TC = CARD_W / 2;                       // trunk centre, in "trunk-left = 0" coordinates
  const SLOT_R = SHELF_COL_GAP / 2;            // right slot left edge (relative to trunk centre)
  const SLOT_L = -SHELF_COL_GAP / 2 - CARD_W;  // left slot left edge
  const items = {};                            // key -> {left, y}
  const cardBox = {};                          // decisionId -> {left, y, h}
  const used = new Set();
  const colSeq = {};                           // branchId -> [{key, cx, top, bottom}]
  const branchFirstCard = {};                  // branchId -> y of its first card top
  const forkWires = [];                        // {x, tapY, dotY|null, tapDot|null, toX, toY, closed}
  const shelfBoxes = [];                       // dashed group frame around a shelf with 2+ paths
  const pendingShelves = [];                   // big fork groups laid out as sections after the main path
  const sectionRails = [];                     // vertical bus inside a parallel section (header -> row taps)
  const childrenOf = id => branches.filter(b => b.forkDecisionId === id && !used.has(b.id));

  function endKeyFor(b){ return b.status === 'closed' ? 'stop-' + b.id : 'bg-' + b.id; }

  function layoutColumn(branch, left, yStart, isMainCol){
    const cx = left + TC;
    const seq = [];
    let y = yStart;
    if(!isMainCol){
      const bk = 'bh-' + branch.id;
      if(heights[bk] != null){
        items[bk] = { left: left, y: y };
        y += (heights[bk] || 0) + 6;
      }
    }
    branch.decisions.forEach((d, ix) => {
      const k = 'd-' + d.id;
      const h = heights[k] || 0;
      items[k] = { left: left, y: y };
      cardBox[d.id] = { left: left, y: y, h: h };
      if(ix === 0) branchFirstCard[branch.id] = y;
      seq.push({ key: k, cx: cx, top: y, bottom: y + h });
      y += h;
      const kids = childrenOf(d.id);
      if(kids.length){
        if(isMainCol){
          if(kids.length > SHELF_INLINE_MAX){
            pendingShelves.push({ id: d.id, kids: kids });
          } else {
            const sb = layoutShelf(kids, left, y + ROW_GAP, d, y);
            y = sb + 14;
          }
        } else {
          y += ROW_GAP;
          for(const k2 of kids){
            used.add(k2.id);
            const ind = left + NEST_INDENT;
            const lk = 'bh-' + k2.id;
            items[lk] = { left: ind, y: y };
            y += (heights[lk] || 0) + 6;
            branchFirstCard[k2.id] = y;
            forkWires.push({ x: cx, tapY: cardBox[d.id].y + cardBox[d.id].h, dotY: cardBox[d.id].y + cardBox[d.id].h, toX: ind + TC, toY: y, closed: k2.status === 'closed' });
            const bottom = layoutColumn(k2, ind, y, false);
            y = bottom + 30;
          }
          y -= 30;
        }
      }
      y += ROW_GAP;
    });
    y -= ROW_GAP;
    if(!isMainCol){
      const ek = endKeyFor(branch);
      const gy = y + 28;
      items[ek] = { left: left, y: gy };
      seq.push({ key: ek, cx: cx, top: gy, bottom: gy + (heights[ek] || 0) });
      y = gy + (heights[ek] || 0);
    }
    colSeq[branch.id] = seq;
    return y;
  }

  // Shelf: parallel paths forked at one decision on the trunk; two slots centred on the trunk axis.
  function layoutShelf(kids, trunkLeft, topY, d, parentBottom){
    const tcx = trunkLeft + TC;
    let y = topY;
    for(let r = 0; r * 2 < kids.length; r++){
      const chunk = kids.slice(r * 2, r * 2 + 2);
      let rowBottom = y;
      const tapY = r === 0 ? parentBottom : y - 12;
      chunk.forEach((b, ci) => {
        const rightSlot = (chunk.length === 1) || ci === 1;
        const colLeft = tcx + (rightSlot ? SLOT_R : SLOT_L);
        used.add(b.id);
        const bottom = layoutColumn(b, colLeft, y, false);
        forkWires.push({ x: tcx, tapY: tapY, dotY: r === 0 ? parentBottom : null, tapDot: r === 0 ? null : tapY, toX: colLeft + TC, toY: branchFirstCard[b.id], closed: b.status === 'closed' });
        rowBottom = Math.max(rowBottom, bottom);
      });
      y = rowBottom + SHELF_ROW_GAP;
    }
    const shelfBottom = y - SHELF_ROW_GAP;
    if(kids.length >= 2){
      shelfBoxes.push({ x: tcx + SLOT_L - 16, y: topY - 14, w: (SLOT_R + CARD_W) - SLOT_L + 32, h: shelfBottom - topY + 28, n: kids.length });
    }
    return shelfBottom;
  }

  // Main path head + trunk.
  const headW0 = (SLOT_R + CARD_W - SLOT_L) + 32;
  const mainHeadH = heights['mainhead'] != null ? (heights['mainhead'] || 0) : 0;
  if(heights['mainhead'] != null) items['mainhead'] = { left: TC - headW0 / 2, y: 0, w: headW0 };
  const mainBottom = layoutColumn(main, 0, mainHeadH ? mainHeadH + 26 : 0, true);
  items['ghost'] = { left: 0, y: mainBottom + ROW_GAP };
  const lastKey = main.decisions.length ? 'd-' + main.decisions[main.decisions.length - 1].id : null;
  if(lastKey) colSeq[main.id].push({ key: 'ghost', cx: TC, top: mainBottom + ROW_GAP, bottom: mainBottom + ROW_GAP + (heights['ghost'] || 0) });

  // Parallel sections come AFTER the main path: root forks, then big fork groups (forked at a step).
  function layoutParallelSection(headKey, kids, topY){
    const headW = (SLOT_R + CARD_W - SLOT_L) + 32;
    const headY = topY + 60;
    const hasHead = heights[headKey] != null;
    if(hasHead) items[headKey] = { left: TC - headW / 2, y: headY, w: headW };
    const hh = hasHead ? (heights[headKey] || 0) : 0;
    const shelfTop = headY + hh + 22;
    const rowGap = 78;
    let y = shelfTop;
    let lastTapY = headY + hh;
    for(let r = 0; r * 2 < kids.length; r++){
      const chunk = kids.slice(r * 2, r * 2 + 2);
      let rowBottom = y;
      const tapY = r === 0 ? (headY + hh) : (y - 16);
      if(r > 0) lastTapY = Math.max(lastTapY, tapY);
      chunk.forEach((b, ci) => {
        const colLeft = (kids.length === 1) ? (TC - CARD_W / 2) : (TC + (ci === 1 ? SLOT_R : SLOT_L));
        used.add(b.id);
        const bottom = layoutColumn(b, colLeft, y, false);
        forkWires.push({ x: TC, tapY: tapY, dotY: null, tapDot: r === 0 ? null : tapY, toX: colLeft + TC, toY: branchFirstCard[b.id], closed: b.status === 'closed' });
        rowBottom = Math.max(rowBottom, bottom);
      });
      y = rowBottom + rowGap;
    }
    const sb = y - rowGap;
    if(lastTapY > headY + hh + 4) sectionRails.push({ x: TC, y1: headY + hh, y2: lastTapY });
    if(kids.length >= 2){
      shelfBoxes.push({ x: TC + SLOT_L - 16, y: shelfTop - 16, w: (SLOT_R + CARD_W) - SLOT_L + 32, h: sb - shelfTop + 30, n: kids.length, root: true });
    }
    return sb;
  }
  let cursorY = items['ghost'].y + (heights['ghost'] || 0);
  const rootKids = branches.filter(b => b.forkDecisionId === '@goal' && !used.has(b.id));
  if(rootKids.length) cursorY = layoutParallelSection('roothead', rootKids, cursorY);
  pendingShelves.forEach(ps => { cursorY = layoutParallelSection('sect-' + ps.id, ps.kids, cursorY); });

  // Bounds & positions.
  let minX = 0, maxX = CARD_W, maxY = 0;
  Object.keys(items).forEach(k => {
    const it = items[k];
    minX = Math.min(minX, it.left);
    maxX = Math.max(maxX, it.left + (it.w || CARD_W));
    maxY = Math.max(maxY, it.y + (heights[k] || 0));
  });
  const PAD = 22;
  const shift = PAD - minX;
  const W = maxX - minX + 2 * PAD;
  const H = maxY + 26;
  canvasW = W; canvasH = H;
  els.forEach(el => {
    const k = el.dataset.key; const o = items[k];
    if(!o){ el.style.display = 'none'; return; }
    el.style.left = (o.left + shift) + 'px';
    el.style.top = o.y + 'px';
  });

  // Wires: serial spines (vertical), forks (curves from the trunk spine to each parallel path's first card).
  const rnd = n => Math.round(n * 10) / 10;
  const mainP = [], activeP = [], closedP = [];
  Object.keys(colSeq).forEach(bid => {
    const seq = colSeq[bid]; if(!seq || seq.length < 2) return;
    const b = p.branches.find(x => x.id === bid);
    const closed = b && b.id !== main.id && b.status === 'closed';
    const isMainSeq = bid === main.id;
    for(let i = 0; i < seq.length - 1; i++){
      const a = seq[i], c = seq[i + 1];
      const x = rnd(a.cx + shift);
      const seg = '<path class="' + (isMainSeq ? 'w-main' : ('w-lane' + (closed ? ' closed' : ''))) + '" d="M ' + x + ' ' + rnd(a.bottom) + ' V ' + rnd(c.top) + '"/>';
      (isMainSeq ? mainP : (closed ? closedP : activeP)).push(seg);
    }
  });
  forkWires.forEach(w => {
    const fx = rnd(w.x + shift), tx = rnd(w.toX + shift), fy = rnd(w.tapY), ty = rnd(w.toY);
    const dy = Math.max(12, Math.round((ty - fy) * 0.45));
    const path = '<path class="w-fork' + (w.closed ? ' closed' : '') + '" d="M ' + fx + ' ' + fy + ' C ' + fx + ' ' + rnd(fy + dy) + ', ' + tx + ' ' + rnd(ty - dy) + ', ' + tx + ' ' + ty + '"/>';
    const dot = w.dotY != null ? '<circle cx="' + fx + '" cy="' + rnd(w.dotY) + '" r="2.8" fill="' + (w.closed ? '#A99E8B' : '#443C30') + '"/>' : '';
    const tapDot = w.tapDot != null ? '<circle cx="' + fx + '" cy="' + rnd(w.tapDot) + '" r="2.1" fill="#C2B7A2"/>' : '';
    (w.closed ? closedP : activeP).push(path + dot + tapDot);
  });
  const railsHTML = sectionRails.map(r => '<path class="w-fork" d="M ' + rnd(r.x + shift) + ' ' + rnd(r.y1) + ' V ' + rnd(r.y2) + '"/>').join('');
  const boxesHTML = shelfBoxes.map(b => '<rect class="shelf-box" x="' + rnd(b.x + shift) + '" y="' + rnd(b.y) + '" width="' + rnd(b.w) + '" height="' + rnd(b.h) + '" rx="22"/>' +
    (b.n > 1 && !b.root ? '<text class="shelf-cap" x="' + rnd(b.x + shift + 20) + '" y="' + rnd(b.y + b.h - 10) + '">' + b.n + ' other paths · from this step</text>' : '')).join('');
  svg.setAttribute('width', W); svg.setAttribute('height', H); svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
  svg.innerHTML = boxesHTML + railsHTML + closedP.join('') + mainP.join('') + activeP.join('');
  tree.style.width = W + 'px'; tree.style.height = H + 'px';
  box.style.width = '0px'; box.style.height = '0px';
  applyScale();
  const order = els.filter(el => el.style.display !== 'none').sort((a, b) => {
    const ya = parseFloat(a.style.top) || 0, yb = parseFloat(b.style.top) || 0;
    if(Math.abs(ya - yb) > 4) return ya - yb;
    return (parseFloat(a.style.left) || 0) - (parseFloat(b.style.left) || 0);
  });
  order.forEach((el, i) => el.style.setProperty('--i', i));
  tree.classList.toggle('animate', !!animate);
  const outer = tree.closest('.tree-outer');
  if(outer && outer.scrollWidth > outer.clientWidth + 2){
    outer.scrollLeft = Math.round((outer.scrollWidth - outer.clientWidth) / 2);
  }
}
function applyScale(){
  const tree = $('#tree'); const box = $('#treeBox'); if(!tree || !box || !canvasW) return;
  const outer = tree.closest('.tree-outer');
  let avail = 1000;
  if(outer){
    const cs = getComputedStyle(outer);
    avail = Math.max(200, outer.clientWidth - parseFloat(cs.paddingLeft || 0) - parseFloat(cs.paddingRight || 0));
  }
  const s = Math.max(MIN_SCALE, Math.min(1, avail / canvasW));
  tree.style.transform = 'scale(' + s + ')';
  box.style.width = (canvasW * s) + 'px';
  box.style.height = (canvasH * s) + 'px';
}

/* ── mind map view (v7) ────────────────── */
const MAP_W = 220, MAP_DISC = 352, MAP_CHAIN = 122, MAP_FORK = 154, MAP_PAD = 54;
/* readable-map folding: above FOLD_ON countable nodes the map folds fans & chains into "+N more" chips */
const FOLD_ON = 12, FOLD_FAN = 2, FOLD_FAN_SUB = 1, FOLD_CHAIN = 2, FOLD_CHAIN_OTHER = 1;
const HUB_COLORS = ['#3E5C45', '#96642A', '#55548A', '#7A4B63'];
let mapW = 0, mapH = 0, mapScale = 1, mapFit = 1, mapZoom = 1, mapZoomPlan = '', mapPan = null, mapDrag = null;
let mapSuppressClick = false, mapItemsByKey = null, mapState = null;
let ghostAi = null;   // temporary AI suggestions: { planId, mode:'serial'|'parallel', baseId, afterId, branchId, items:[{tid,title,why,detail,assumptions,notChosen}], busy }
let mapLastPlanKey = '', discTween = null, lastGhostSig = '';

/* ── model ─────────────────────────────── */
function mapModel(p, nested){
  const main = mainBranch(p), vb = validBranches(p);
  const byId = {}, byKey = {}, all = [], rootKids = [];
  const mkDec = (b, d, ownerId) => {
    const n = { kind: 'dec', key: 'd-' + d.id, id: d.id, b: b, d: d, ownerId: ownerId || null,
      closed: !!b.forkDecisionId && b.status === 'closed', chain: null, forks: [], w: MAP_W, h: 0,
      parentKey: null, edgeKind: null, edgeMain: false, edgeClosed: false, ai: false };
    byId[d.id] = n; byKey[n.key] = n; all.push(n); return n;
  };
  const mkStop = (b, ownerId) => {
    const n = { kind: 'stop', key: 'stop-' + b.id, id: b.id, b: b, ownerId: ownerId || null, closed: true, chain: null, forks: [],
      w: 206, h: 0, parentKey: null, edgeKind: null, edgeMain: false, edgeClosed: true, ai: false };
    byKey[n.key] = n; all.push(n); return n;
  };
  const mkAdd = () => {
    const n = { kind: 'add', key: 'ghost', b: main, closed: false, chain: null, forks: [], w: 190, h: 0,
      parentKey: null, edgeKind: null, edgeMain: false, edgeClosed: false, ai: false };
    byKey[n.key] = n; all.push(n); return n;
  };
  main.decisions.forEach(d => mkDec(main, d));
  vb.forEach(b => b.decisions.forEach(d => mkDec(b, d)));
  const dcount = {};
  main.decisions.forEach(d => { dcount[d.date] = (dcount[d.date] || 0) + 1; });
  vb.forEach(b => b.decisions.forEach(d => { dcount[d.date] = (dcount[d.date] || 0) + 1; }));
  let domDate = '', domN = 0, tot = 0;
  Object.keys(dcount).forEach(k => { tot += dcount[k]; if(dcount[k] > domN){ domN = dcount[k]; domDate = k; } });
  const hideDom = tot && domN >= tot * 0.6;
  all.forEach(n => { if(n.kind === 'dec') n.noDate = hideDom && n.d.date === domDate; });

  const wire = (b, i) => {
    const cur = byId[b.decisions[i].id], nxt = byId[b.decisions[i + 1].id];
    cur.chain = nxt; nxt.parentKey = cur.key; nxt.edgeKind = 'chain';
    nxt.edgeMain = !b.forkDecisionId;
    nxt.edgeClosed = nxt.edgeMain ? false : b.status === 'closed';
  };
  const attach = (b, n) => {
    const fk = b.forkDecisionId;
    const fork = (fk && fk !== '@goal') ? byId[fk] : null;
    if(!fork){ rootKids.push(n); n.parentKey = 'intent'; n.edgeKind = 'root'; }
    else { fork.forks.push(n); n.parentKey = fork.key; n.edgeKind = 'fork'; }
    n.edgeMain = false; n.edgeClosed = b.status === 'closed';
  };
  for(let i = 0; i < main.decisions.length - 1; i++) wire(main, i);
  if(main.decisions.length){
    const first = byId[main.decisions[0].id];
    rootKids.push(first); first.parentKey = 'intent'; first.edgeKind = 'root'; first.edgeMain = true; first.edgeClosed = false;
  }
  vb.forEach(b => {
    for(let i = 0; i < b.decisions.length - 1; i++) wire(b, i);
    if(b.status === 'closed'){
      const stop = mkStop(b);
      if(b.decisions.length){
        const tail = byId[b.decisions[b.decisions.length - 1].id];
        tail.chain = stop; stop.parentKey = tail.key; stop.edgeKind = 'chain'; stop.edgeMain = false; stop.edgeClosed = true;
      } else {
        attach(b, stop);
      }
    }
    if(b.decisions.length) attach(b, byId[b.decisions[0].id]);
  });

  // master plan: linked plans become hubs around the goal; their trees hang off the hub
  if(p.master && !nested){
    (p.members || []).forEach((mid, hubIdx) => {
      const mp = S.plans.find(q => q.id === mid);
      if(!mp || mp.id === p.id) return;
      const hIdx = (p.members || []).filter(x => S.plans.some(q => q.id === x)).indexOf(mid);
      const hub = { kind: 'hub', key: 'hub-' + mp.id, plan: mp, ownerId: mp.id, hubIdx: hIdx, closed: false, chain: null, forks: [],
        w: 196, h: 0, parentKey: 'intent', edgeKind: 'root', edgeMain: false, edgeClosed: false, ai: false };
      byKey[hub.key] = hub; all.push(hub); rootKids.push(hub);
      const mm = mapModel(mp, true);
      const rks = mm.rootKids.filter(rk => rk.kind !== 'add');
      rks.forEach(rk => { rk.parentKey = hub.key; rk.edgeKind = 'fork'; hub.forks.push(rk); });
      mm.all.forEach(n => { if(n.kind === 'add') return; n.ownerId = n.ownerId || mp.id; n.hubIdx = hIdx; all.push(n); byKey[n.key] = n; });
    });
  }

  // temporary AI suggestions (never saved until kept)
  if(!nested && ghostAi && ghostAi.planId === p.id && !p.master && ghostAi.items && ghostAi.items.length){
    if(ghostAi.mode === 'serial'){
      const anchor = byId[ghostAi.afterId || ghostAi.baseId];
      if(anchor){
        const lead = anchor.chain;
        let prev = anchor;
        ghostAi.items.forEach(it => {
          const g = { kind: 'ghost', key: 'g-' + it.tid, item: it, chain: null, forks: [], w: MAP_W, h: 0,
            parentKey: prev.key, edgeKind: 'chain', edgeMain: false, edgeClosed: false, ai: true };
          byKey[g.key] = g; all.push(g); prev.chain = g; prev = g;
        });
        prev.chain = lead || null;
      }
    } else {
      const base = (ghostAi.baseId && ghostAi.baseId !== '@goal') ? byId[ghostAi.baseId] : null;
      ghostAi.items.forEach(it => {
        const g = { kind: 'ghost', key: 'g-' + it.tid, item: it, chain: null, forks: [], w: MAP_W, h: 0,
          parentKey: base ? base.key : 'intent', edgeKind: base ? 'fork' : 'root', edgeMain: false, edgeClosed: false, ai: true };
        byKey[g.key] = g; all.push(g);
        if(base) base.forks.push(g); else rootKids.push(g);
      });
    }
  }

  if(!all.length && !rootKids.length) rootKids.push(mkAdd());
  return { all: all, byKey: byKey, rootKids: rootKids };
}


/* ── readable map: fold big fans & long chains into "+N more" chips ── */
function mapFoldTotals(p){
  if(p.master){
    const ids = p.members || [];
    let total = ids.length;   // hub cards
    ids.forEach(mid => { const mp = S.plans.find(q => q.id === mid); if(mp && mp.id !== p.id) total += mapFoldTotals(mp).total; });
    return { total: total, foldOn: total > FOLD_ON };
  }
  const decs = (p.branches || []).reduce((k, b) => k + (b.decisions ? b.decisions.length : 0), 0);
  const stops = (p.branches || []).filter(b => b.status === 'closed').length;
  return { total: decs, foldOn: (decs + stops) > FOLD_ON };
}
function updateMapFoldBar(p){
  const btn = $('#mapFoldBtn'); if(!btn) return;
  const t = p ? mapFoldTotals(p) : { total: 0, foldOn: false };
  if(!t.foldOn || S.ui.showAll === undefined && false){ btn.style.display = 'none'; return; }
  if(!t.foldOn){ btn.style.display = 'none'; return; }
  btn.style.display = '';
  btn.textContent = S.ui.showAll ? 'Show less' : ('Show all ' + t.total);
  btn.classList.toggle('on', !!S.ui.showAll);
  btn.title = S.ui.showAll ? 'Fold the map back to the readable view' : ('Show all ' + t.total + ' decisions on the map at once');
}
function mapFold(p, model){
  if(S.ui && S.ui.showAll) return model;
  const baseN = model.all.filter(n => n.kind === 'dec' || n.kind === 'stop' || n.kind === 'hub').length;
  if(baseN <= FOLD_ON) return model;
  const unfold = (S.ui.unfold && S.ui.unfold[p.id]) || {};
  const opOf = n => n.ownerId ? (S.plans.find(q => q.id === n.ownerId) || p) : p;
  const nFind = n => {
    if(n.kind === 'dec') return openOnDecision(opOf(n), n.d).length;
    if(n.kind === 'stop') return openFindingsFor(opOf(n), 'branch', n.b.id).length;
    if(n.kind === 'hub') return openFindings(n.plan).length;
    if(n.kind === 'ghost') return 0;
    return 0;
  };
  const memo = new Map();
  const stats = n => {
    if(memo.has(n)) return memo.get(n);
    const st = { cnt: 0, fnd: 0, date: 0 };
    memo.set(n, st);
    const walk = (x, guard) => {
      if(!x || guard > 80 || x.fold) return;
      st.cnt++; st.fnd += nFind(x) || 0;
      if(x.d && x.d.date){ const t = Date.parse(x.d.date) || 0; if(t > st.date) st.date = t; }
      if(x.kind === 'stop' && x.b && x.b.closedAt){ const t = Date.parse(x.b.closedAt) || 0; if(t > st.date) st.date = t; }
      if(x.chain) walk(x.chain, guard + 1);
      (x.forks || []).forEach(f => walk(f, guard + 1));
    };
    walk(n, 0);
    return st;
  };
  const mkFoldNode = (parentKey, o) => {
    const key = o.type === 'chain' ? ('foldc-' + o.branchId + '-' + parentKey) : ('fold-' + parentKey);
    return { kind: 'fold', key: key, id: key, b: o.b || null, closed: false, chain: null, forks: [], w: 150, h: 0,
      parentKey: parentKey, edgeKind: o.edgeKind || 'fork', edgeMain: false, edgeClosed: !!o.closed, ai: false,
      fold: { type: o.type, parent: parentKey, branchId: o.branchId || '', count: o.count, label: o.label, title: o.title || 'Show these', planId: p.id } };
  };
  const out = [];
  const seen = new Set();
  const add = n => { if(n && !seen.has(n)){ seen.add(n); out.push(n); } };

  // choose which children of a parent stay on the map
  function pickChildren(parentKey, list, isGoal, isHub){
    if(unfold[parentKey]) return list.slice();
    const keep = [], rest = [];
    list.forEach(c => {
      if(c.kind === 'add' || c.kind === 'ghost' || c.kind === 'hub' || c.edgeMain) keep.push(c);
      else rest.push(c);
    });
    // flagged paths always stay; then most recent
    const flagged = rest.filter(c => stats(c).fnd > 0);
    const plain = rest.filter(c => stats(c).fnd === 0).sort((a, b) => (stats(b).date - stats(a).date) || (stats(b).cnt - stats(a).cnt));
    const cap = isHub ? 1 : (isGoal ? FOLD_FAN : FOLD_FAN_SUB);
    const room = Math.max(0, cap - flagged.length);
    const taken = flagged.concat(plain.slice(0, room));
    const folded = rest.filter(c => taken.indexOf(c) < 0);
    if(!folded.length) return keep.concat(taken);
    const isRoute = !!(isGoal || isHub);
    const noun = isRoute ? 'route' : 'choice';
    const f = mkFoldNode(parentKey, {
      type: 'fan', count: folded.length,
      label: '+' + folded.length + ' more ' + noun + (folded.length === 1 ? '' : 's'),
      edgeKind: isGoal ? 'root' : 'fork',
      closed: folded.every(x => x.edgeClosed),
      title: 'Show these ' + folded.length + ' more ' + noun + (folded.length === 1 ? '' : 's') + ' on the map'
    });
    add(f);
    return keep.concat(taken).concat([f]);
  }

  const q = [];
  const chainShown = {};
  const roots = pickChildren('intent', model.rootKids, true, false);
  model.rootKids = roots;
  roots.forEach(r => { add(r); if(r.kind !== 'fold') q.push(r); });
  let guard = 0;
  while(q.length && guard++ < 400){
    const n = q.shift();
    // a route shows its first choice; everything after it waits in one "+N more choices" chip.
    // the main path is never folded, and an unfolded route shows its chain again.
    if(n.chain && n.kind !== 'fold'){
      const b = n.b;
      const bid = b && b.id ? b.id : ('x' + guard);
      const isMainChain = !n.ownerId && (!!n.edgeMain || !!(b && !b.forkDecisionId));
      chainShown[bid] = (chainShown[bid] || 0) + 1;
      const openRoute = isMainChain || unfold['after:' + bid] || unfold['chain:' + bid];
      if(openRoute){
        add(n.chain); q.push(n.chain);
      } else {
        const below = Math.max(0, (stats(n).cnt || 1) - 1);
        if(below > 0){
          const f = mkFoldNode(n.key, {
            type: 'chain', branchId: bid, count: below, b: b, closed: n.edgeClosed, edgeKind: 'chain',
            label: '+' + below + ' more choice' + (below === 1 ? '' : 's'),
            title: 'Show the ' + below + ' more choice' + (below === 1 ? '' : 's') + ' on this route'
          });
          n.chain = f; f.parentKey = n.key; f.edgeKind = 'chain';
          n.forks = [];   // routes from this choice are folded into the same chip
          add(f);
        }
      }
    }
    // routes from this choice
    if(n.forks && n.forks.length){
      const kids = pickChildren(n.key, n.forks, false, n.kind === 'hub');
      n.forks = kids;
      kids.forEach(k => { if(k.kind !== 'fold'){ add(k); q.push(k); } });
    }
  }
  // safety: anything we never visited is dropped from the model
  const keepKeys = {};
  out.forEach(n => { keepKeys[n.key] = n; });
  model.all = out;
  model.byKey = keepKeys;
  return model;
}

/* bring a card into comfortable view — zooms in when the map is too small to read */
function unfoldedParent(it){ return (it && it.n && it.n.parentKey) || null; }
function mapFocusKey(key, force){
  const st = $('#stage');
  if(!st || !st.classList.contains('mapmode') || !key) return;
  let it = mapItemsByKey && mapItemsByKey[key];
  if(!it && key === 'intent' && mapState) it = { X: mapState.sx, Y: mapState.sy };
  if(!it) return;
  if(mapScale < 0.9){
    mapZoom = Math.min(2.4, Math.max(mapZoom, 0.96 / Math.max(0.25, mapFit || 1)));
    applyMapScale();
  }
  const cw = st.clientWidth, ch = st.clientHeight;
  const vx = it.X * mapScale, vy = it.Y * mapScale;
  const dx = vx - st.scrollLeft, dy = vy - st.scrollTop;
  const comfy = dx > cw * 0.16 && dx < cw * 0.8 && dy > ch * 0.2 && dy < ch * 0.8;
  if(force === true || !comfy){
    const left = Math.max(0, Math.round(vx - cw / 2));
    const top = Math.max(0, Math.round(vy - ch / 2));
    if(document.hidden || !st.scrollTo){ st.scrollLeft = left; st.scrollTop = top; }
    else st.scrollTo({ left: left, top: top, behavior: 'smooth' });
  }
}

/* ── HTML ──────────────────────────────── */
function mapNodeHTML(p, n){
  const op = n.ownerId ? (S.plans.find(q => q.id === n.ownerId) || p) : p;
  if(n.kind === 'hub'){
    const hc = openFindings(n.plan).length;
    const dc = n.plan.branches.reduce((k, b) => k + b.decisions.length, 0);
    const hc0 = (typeof n.hubIdx === 'number' ? HUB_COLORS[n.hubIdx % HUB_COLORS.length] : '#7B6A4E');
    return '<article class="node mhub" style="--hc:' + hc0 + '" role="button" tabindex="0" data-key="' + n.key + '" data-act="openPlan" data-id="' + n.plan.id + '" aria-label="Open linked plan ' + esc(n.plan.title) + '">' +
      '<div class="mmeta"><span class="mhub-tag">' + ic('fork') + ' Linked plan</span>' + (hc ? '<span class="fchip">' + ic('sparkle') + hc + '</span>' : '') + '</div>' +
      '<h4>' + esc(n.plan.title) + '</h4>' +
      '<div class="mhub-meta">' + dc + ' decision' + (dc === 1 ? '' : 's') + ' · open ' + ic('arrow') + '</div>' +
    '</article>';
  }
  if(n.kind === 'ghost'){
    const it = n.item;
    return '<article class="node mnode gai" data-key="' + n.key + '" aria-label="Suggested decision: ' + esc(it.title) + '">' +
      '<div class="mmeta"><span class="gai-tag">' + ic('sparkle') + ' SUGGESTION</span></div>' +
      '<h4>' + esc(it.title) + '</h4>' +
      (it.why ? '<p class="mwhy">' + esc(it.why) + '</p>' : '') +
      '<div class="gai-acts">' +
        '<button class="gai-ok" data-act="ghostKeep" data-tid="' + it.tid + '" title="Add this decision to the plan">' + ic('check') + '<span>Keep</span></button>' +
        '<button class="gai-ed" data-act="ghostKeepEdit" data-tid="' + it.tid + '" title="Keep it and open the editor">' + ic('edit') + '<span>Edit</span></button>' +
        '<button class="gai-x" data-act="ghostDrop" data-tid="' + it.tid + '" title="Discard this suggestion">' + ic('x') + '</button>' +
      '</div>' +
    '</article>';
  }
  if(n.kind === 'stop'){
    const fn = openFindingsFor(op, 'branch', n.b.id).length;
    return '<article class="stop mstop" role="button" tabindex="0" data-key="' + n.key + '" data-plan="' + (n.ownerId || '') + '" data-act="selectBranch" data-id="' + n.b.id + '" aria-label="Closed path: ' + esc(n.b.name) + '">' +
      '<div class="smeta"><i></i><span>Closed</span><span>·</span><span>' + fmtDate(n.b.closedAt) + '</span>' + (n.b.inferred ? '<span class="sinf" title="Deduced from the sessions — never stated outright">inferred</span>' : '') + '</div>' +
      '<p>' + esc(n.b.closedReason || 'No reason recorded.') + '</p>' +
      (fn ? '<div class="sflag">' + ic('sparkle') + '<span>' + fn + ' to check</span></div>' : '') +
      '<button class="mstop-ai" data-act="aiReopen" data-branch="' + n.b.id + '" data-plan="' + (n.ownerId || '') + '" title="Ask the Challenger if this closed path can be reopened">' + ic('sparkle') + '<span>Can this reopen?</span></button>' +
    '</article>';
  }
  if(n.kind === 'add'){
    return '<button class="ghost-add" data-key="' + n.key + '" data-act="addDecision" data-branch="' + n.b.id + '">' + ic('plus') + '<span>Add the first step</span></button>';
  }
  if(n.kind === 'fold'){
    const f = n.fold;
    return '<button class="mfold' + (f.type === 'chain' ? ' chain' : '') + '" data-key="' + n.key + '" data-act="unfold" title="' + esc(f.title) + '" aria-label="' + esc(f.title) + '">' + '<span>' + esc(f.label) + '</span>' + ic('arrow') + '</button>';
  }
  const d = n.d, of = openOnDecision(op, d).length;
  const dp = n.ownerId || '';
  const own = !dp || dp === (plan() || {}).id;
  const aiRow = own ? ('<div class="mrow ai">' +
        '<span class="ailab">' + ic('sparkle') + '<span>AI</span></span>' +
        (n.closed
          ? '<button data-act="aiReopen" data-branch="' + n.b.id + '" data-plan="' + dp + '" title="Ask the Challenger if this closed path can be reopened">' + ic('refresh') + '<span>Can this reopen?</span></button>'
          : '<button data-act="aiSerial" data-id="' + d.id + '" title="AI suggestion — temporary, nothing is saved until you press Keep">' + ic('arrow') + '<span>Suggest next step</span></button>' +
            '<button data-act="aiParallel" data-id="' + d.id + '" title="AI suggestion — temporary, nothing is saved until you press Keep">' + ic('fork') + '<span>Suggest other paths</span></button>') +
      '</div>') : '';
  const acts = '<div class="macts" role="group" aria-label="What you can do from this choice">' +
      '<div class="mrow">' +
        '<button data-act="addDecisionCtx" data-branch="' + n.b.id + '" data-plan="' + dp + '" title="Add the choice that comes after this one">' + ic('plus') + '<span>Add next step</span></button>' +
        (n.closed ? '' : '<button data-act="branchFromNode" data-id="' + d.id + '" data-plan="' + dp + '" title="Add a different path from this choice — it sits beside this one">' + ic('fork') + '<span>Add another path</span></button>') +
      '</div>' +
      aiRow +
    '</div>';
  return '<article class="node mnode' + (n.closed ? ' dim' : '') + '" role="button" tabindex="0" data-key="' + n.key + '" data-plan="' + dp + '" data-act="selectNode" data-id="' + d.id + '" aria-label="Decision: ' + esc(d.title) + '"' + (d.why ? ' title="' + esc(d.why) + '"' : '') + '>' +
    ((n.noDate && !of) ? '' : '<div class="mmeta">' + (n.noDate ? '' : '<span class="mdate">' + fmtDate(d.date) + '</span>') + (of ? '<span class="fchip" title="' + of + ' finding' + (of === 1 ? '' : 's') + ' to check">' + ic('sparkle') + of + ' to check</span>' : '') + '</div>') +
    '<h4>' + esc(d.title) + '</h4>' +
    acts +
  '</article>';
}

function mapDiscHTML(p){
  const need = p.intent.need || '';
  const fs = need.length <= 70 ? 22 : need.length <= 115 ? 19.5 : need.length <= 165 ? 17.8 : 16;
  const ifnd = openFindingsFor(p, 'intent').length;
  const allLim = p.intent.limits || [];
  const lims = allLim.slice(0, 3).map(l => '<span class="dlim" title="' + esc(l.text) + '">' + esc(l.text) + '</span>').join('') + (allLim.length > 3 ? '<span class="dlim more" title="' + esc(allLim.slice(3).map(l => l.text).join(' · ')) + '">+' + (allLim.length - 3) + '</span>' : '') + (allLim.length ? '<span class="dlim-sum" title="' + esc(allLim.map(l => l.text).join(' · ')) + '">' + allLim.length + ' limit' + (allLim.length === 1 ? '' : 's') + '</span>' : '');
  const mem = p.master ? '<div class="dmem">' + ic('fork') + '<span>Master plan · ' + (p.members || []).length + ' linked</span></div>' : '';
  return '<div class="disc" data-key="intent" data-act="selectIntent" role="button" tabindex="0" aria-label="Open the goal: ' + esc(need) + '">' +
    '<div class="deyebrow"><span>' + (p.master ? 'Master intent' : 'Intent') + '</span><span class="edot"></span></div>' +
    '<div class="dneed" style="font-size:' + fs + 'px">' + esc(need) + '</div>' +
    (lims ? '<div class="dlims">' + lims + '</div>' : '') +
    mem +
    (ifnd ? '<div class="dflag">' + ic('sparkle') + '<span>' + ifnd + ' to check</span></div>' : '') +
  '</div>';
}

function mapGHBar(p){
  if(!ghostAi || ghostAi.planId !== p.id) return '';
  if(ghostAi.busy) return '<div class="gai-bar busy">' + ic('sparkle') + '<span>Challenger is thinking' + (ghostAi.mode === 'parallel' ? ' of other paths' : ' of the next step') + '…</span></div>';
  const n = ghostAi.items.length;
  return '<div class="gai-bar">' + ic('sparkle') + '<span>' + n + (ghostAi.mode === 'parallel' ? ' suggested other paths' : (' suggested next step' + (n === 1 ? '' : 's'))) + ' — temporary, not saved until you keep them</span>' +
    '<button class="btn sm primary" data-act="ghostKeepAll">Keep all</button>' +
    '<button class="btn sm" data-act="ghostDiscard">Discard all</button></div>';
}

/* ── render ────────────────────────────── */
function renderStageMap(opts){
  opts = opts || {};
  const p = plan(); const stage = $('#stage');
  if(!p){ stage.innerHTML = stageEmptyHTML(); canvasW = 0; stage.classList.remove('mapmode'); $('#main').classList.remove('showzoom'); return; }
  const model = mapFold(p, mapModel(p));
  if(mapZoomPlan !== p.id){ mapZoomPlan = p.id; mapZoom = 1; }
  const samePlan = (mapLastPlanKey === p.id) && mapItemsByKey && mapState && $('#mapWorld');
  const prevPos = samePlan ? snapshotMapPositions() : null;
  const prevAnchor = (samePlan && opts.keepScroll) ? captureViewAnchor() : null;
  const prevScale = (samePlan && opts.keepScroll && !opts.refit) ? mapScale : 0;
  actHoverReset();
  stage.classList.add('mapmode');
  $('#main').classList.add('showzoom');
  stage.innerHTML = mapGHBar(p) +
    '<div class="mapwrap" id="mapWrap"><div class="mapworld" id="mapWorld">' +
      '<svg class="map-wires" id="mapWires" aria-hidden="true"></svg>' +
      mapDiscHTML(p) +
      model.all.map(n => mapNodeHTML(p, n)).join('') +
    '</div></div>';
  layoutMap(!!opts.animate);
  if(prevScale){
    /* same plan, same window: keep the scale the user is reading at instead of refitting to the new content */
    mapZoom = Math.max(0.39, Math.min(2.6, prevScale / Math.max(0.05, mapFit || 1)));
    applyMapScale();
  }
  mapLastPlanKey = p.id;
  mapAnimate(prevPos, !!opts.animate);
  if($('#mapHelp') && !S.ui.helpSeen) mapHelpSet(true);
  updateMapFoldBar(p);
  stage.style.scrollBehavior = 'auto';
  if(prevAnchor) restoreViewAnchor(prevAnchor);
  else if(!opts.keepScroll){ stage.scrollTop = 0; stage.scrollLeft = 0; }
  stage.style.scrollBehavior = '';
  syncSelection();
}

/* ── layout ────────────────────────────── */
function layoutMap(animate){
  const p = plan(); const world = $('#mapWorld'); const svg = $('#mapWires');
  if(!p || !world || !svg) return;
  const model = mapFold(p, mapModel(p));
  const nodes = model.all;
  nodes.forEach(n => {
    const el = world.querySelector('[data-key="' + n.key + '"]');
    n.el = el;
    if(el){ el.style.left = '0px'; el.style.top = '0px'; n.h = el.offsetHeight || 84; n.w = el.offsetWidth || n.w; }
  });
  const discR = MAP_DISC / 2;
  const rootKids = model.rootKids;
  let R1 = discR + 134;
  if(rootKids.length > 1) R1 = Math.max(R1, (rootKids.length * (MAP_W + 40)) / (2 * Math.PI));
  const DEG = Math.PI / 180;

  function place(n, ang, r, wedge){
    n.angle = ang;
    n.ix = Math.cos(ang * DEG) * r;
    n.iy = Math.sin(ang * DEG) * r;
    const chain = n.chain, forks = n.forks;
    if(!chain && !forks.length) return;
    const rk = r + MAP_FORK;
    const stepA = 2 * Math.asin(Math.min(.92, (MAP_W + 28) / (2 * rk))) / DEG * 1.06;
    const unit = Math.max(21, stepA);
    const k = forks.length;
    const maxHalf = Math.min(60, Math.max(unit * 0.5, wedge * 0.46));
    const offs = [];
    for(let j = 0; j < k; j++) offs.push(j - (k - 1) / 2);
    const peak = k > 1 ? (k - 1) / 2 * unit : 0;
    const sc = peak > maxHalf ? maxHalf / peak : 1;
    if(chain) place(chain, ang, r + MAP_CHAIN, Math.max(22, Math.min(140, wedge * 0.62)));
    const share = Math.max(20, (wedge * 0.94) / Math.max(1, k + (chain ? 0.7 : 0)));
    forks.forEach((f, j) => {
      let offAng;
      if(k > 1) offAng = offs[j] * unit * sc;
      else { const d1 = Math.min(unit * 0.8, Math.max(20, maxHalf)); offAng = -d1; }
      place(f, ang + offAng, rk, share);
    });
  }
  const nr = rootKids.length;
  const masterSpread = !!p.master && nr >= 2 && rootKids.every(n => n.kind === 'hub');
  rootKids.forEach((n, i) => {
    if(n.kind === 'add'){ place(n, 90, R1, 60); return; }
    if(masterSpread){
      const a = nr === 1 ? 0 : (-54 + i * (108 / (nr - 1)));
      place(n, a, R1, nr === 1 ? 300 : 220 / nr);
      return;
    }
    const a = nr === 1 ? -90 : (-90 + i * 360 / nr);
    place(n, a, R1, nr === 1 ? 360 : 360 / nr);
  });

  const pins = (!p.master && p.pins && typeof p.pins === 'object') ? p.pins : {};
  const items = nodes.map(n => {
    const it = { n: n, x: n.ix, y: n.iy, x0: n.ix, y0: n.iy, ix0: n.ix, iy0: n.iy, w: n.w, h: n.h, pin: false };
    const pin = pins[n.key];
    if(pin && isFinite(pin.dx) && isFinite(pin.dy)){ it.x0 += +pin.dx; it.y0 += +pin.dy; it.x = it.x0; it.y = it.y0; it.pin = true; }
    return it;
  });
  const PADX = 24, PADY = 16, discClear = discR + 32;
  function relax(rounds, spring){
    for(let it = 0; it < rounds; it++){
      let moved = false;
      for(let i = 0; i < items.length; i++){
        const a = items[i];
        if(a.pin) continue;
        if(spring){ a.x += (a.x0 - a.x) * spring; a.y += (a.y0 - a.y) * spring; }
        const qx = Math.max(a.x - a.w / 2, Math.min(a.x + a.w / 2, 0));
        const qy = Math.max(a.y - a.h / 2, Math.min(a.y + a.h / 2, 0));
        const qd = Math.hypot(qx, qy);
        if(qd < discClear){
          const need = Math.min(discClear - qd, 60);
          let ux = a.x - qx, uy = a.y - qy;
          if(Math.hypot(ux, uy) < 0.5){ ux = a.x; uy = a.y; }
          const L = Math.hypot(ux, uy) || 1;
          a.x += ux / L * need * 0.85; a.y += uy / L * need * 0.85; moved = true;
        }
        for(let j = i + 1; j < items.length; j++){
          const b = items[j];
          const dx = b.x - a.x, dy = b.y - a.y;
          const ox = (a.w + b.w) / 2 + PADX - Math.abs(dx);
          if(ox <= 0) continue;
          const oy = (a.h + b.h) / 2 + PADY - Math.abs(dy);
          if(oy <= 0) continue;
          moved = true;
          if(a.pin && b.pin) continue;
          const share = (a.pin || b.pin) ? 1 : 0.52;
          if(ox < oy){ const s = (dx >= 0 ? 1 : -1) * ox * share; if(!a.pin) a.x -= s; if(!b.pin) b.x += s; }
          else { const s = (dy >= 0 ? 1 : -1) * oy * share; if(!a.pin) a.y -= s; if(!b.pin) b.y += s; }
        }
      }
      if(!moved && it > 8) break;
    }
  }
  relax(60, 0.012);
  relax(90, 0.004);
  relax(70, 0);
  relax(30, 0);

  let minX = -discR, maxX = discR, minY = -discR, maxY = discR;
  items.forEach(it => {
    minX = Math.min(minX, it.x - it.w / 2); maxX = Math.max(maxX, it.x + it.w / 2);
    minY = Math.min(minY, it.y - it.h / 2); maxY = Math.max(maxY, it.y + it.h / 2);
  });
  const sx = MAP_PAD - minX, sy = MAP_PAD - minY;
  const W = Math.ceil(maxX - minX + 2 * MAP_PAD), H = Math.ceil(maxY - minY + 2 * MAP_PAD);
  mapW = W; mapH = H;
  mapItemsByKey = {};
  items.forEach(it => { mapItemsByKey[it.n.key] = it; it.X = it.x + sx; it.Y = it.y + sy; });
  mapState = { items: items, byKey: mapItemsByKey, sx: sx, sy: sy, discR: discR, W: W, H: H };
  svg.setAttribute('width', W); svg.setAttribute('height', H); svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
  world.style.width = W + 'px'; world.style.height = H + 'px';
  mapApplyLivePositions();
  const discEl = world.querySelector('.disc');
  if(discEl) discEl.style.left = Math.round(sx - discR) + 'px';
  if(discEl) discEl.style.top = Math.round(sy - discR) + 'px';
  const ordered = items.slice().sort((a, b) => Math.hypot(a.X - sx, a.Y - sy) - Math.hypot(b.X - sx, b.Y - sy));
  ordered.forEach((it, i) => { if(it.n.el) it.n.el.style.setProperty('--i', i); });
  if(discEl) discEl.style.setProperty('--i', 0);
  applyMapScale();
  world.classList.toggle('animate', !!animate);
}

function mapWireHTML(items, itemByKey, cx0, cy0, discR){
  const r10 = v => Math.round(v * 10) / 10;
  function anc(it, tx, ty){
    const dx = tx - it.X, dy = ty - it.Y;
    if(!dx && !dy) return { x: it.X, y: it.Y };
    const kx = Math.abs(dx) > 0.001 ? (it.w / 2) / Math.abs(dx) : Infinity;
    const ky = Math.abs(dy) > 0.001 ? (it.h / 2) / Math.abs(dy) : Infinity;
    const t = Math.min(kx, ky);
    return { x: it.X + dx * t, y: it.Y + dy * t };
  }
  const out = [];
  items.forEach(it => {
    const n = it.n;
    if(!n.parentKey) return;
    let start, end, par = null;
    if(n.edgeKind === 'root'){
      const dx = it.X - cx0, dy = it.Y - cy0;
      const L = Math.hypot(dx, dy) || 1;
      start = { x: cx0 + dx / L * (discR + 3), y: cy0 + dy / L * (discR + 3) };
      end = anc(it, cx0, cy0);
    } else {
      par = itemByKey[n.parentKey];
      if(!par) return;
      start = anc(par, it.X, it.Y); end = anc(it, par.X, par.Y);
    }
    const dx = end.x - start.x, dy = end.y - start.y;
    const L = Math.hypot(dx, dy) || 1;
    let d;
    if(n.edgeKind === 'chain'){ d = 'M ' + r10(start.x) + ' ' + r10(start.y) + ' L ' + r10(end.x) + ' ' + r10(end.y); }
    else {
      const bow = (n.edgeKind === 'root' ? 0.07 : 0.125) * L;
      const mx = (start.x + end.x) / 2 - dy / L * bow, my = (start.y + end.y) / 2 + dx / L * bow;
      d = 'M ' + r10(start.x) + ' ' + r10(start.y) + ' Q ' + r10(mx) + ' ' + r10(my) + ' ' + r10(end.x) + ' ' + r10(end.y);
    }
    const cls = n.kind === 'fold' ? 'mw-fold' : (n.ai ? 'mw-ai' : (typeof n.hubIdx === 'number' ? ('mw-h' + (n.hubIdx % HUB_COLORS.length)) : (n.edgeMain ? 'mw-main' : (n.edgeClosed ? 'mw-closed' : 'mw-br'))));
    let ttl = n.kind === 'fold' ? 'More choices — click to show' : 'From the goal';
    if(n.kind !== 'fold' && n.edgeKind !== 'root'){
      if(par){
        const pn = par.n;
        const nm = (pn.d && pn.d.title) || (pn.plan && pn.plan.title) || (pn.item && pn.item.title) || (pn.b && pn.b.name) || 'the step above';
        ttl = 'After “' + nm + '”';
      } else ttl = '';
    }
    out.push('<path class="whit" data-child="' + n.key + '" d="' + d + '"><title>' + esc(ttl) + '</title></path>');
    out.push('<path class="' + cls + '" d="' + d + '"/>');
    if(!n.ai && n.kind !== 'hub' && n.kind !== 'fold'){
      if(n.edgeKind === 'root') out.push('<circle class="mp-dot ' + cls + '-dot" cx="' + r10(start.x) + '" cy="' + r10(start.y) + '" r="4"/>');
      else if(n.edgeKind === 'fork') out.push('<circle class="mp-dot ' + cls + '-dot" cx="' + r10(start.x) + '" cy="' + r10(start.y) + '" r="2.8"/>');
    }
  });
  return out.join('');
}

function mapApplyLivePositions(){
  if(!mapState) return;
  const world = $('#mapWorld'), svg = $('#mapWires');
  if(!world || !svg) return;
  const st = mapState;
  st.items.forEach(it => {
    it.X = it.x + st.sx; it.Y = it.y + st.sy;
    if(it.n.el){ it.n.el.style.left = Math.round(it.X - it.w / 2) + 'px'; it.n.el.style.top = Math.round(it.Y - it.h / 2) + 'px'; }
  });
  svg.innerHTML = mapWireHTML(st.items, st.byKey, st.sx, st.sy, st.discR);
}

/* ── highlight lineage on hover ────────── */
function mapHighlight(key){
  const world = $('#mapWorld');
  if(!world || !mapItemsByKey || !key) return;
  const line = new Set();
  let k = key, guard = 0;
  while(k && k !== 'intent' && guard++ < 200){ line.add(k); const it = mapItemsByKey[k]; k = it ? it.n.parentKey : null; }
  Object.keys(mapItemsByKey).forEach(k2 => { const n = mapItemsByKey[k2].n; if(n.parentKey === key) line.add(k2); });
  world.classList.add('focusing');
  world.querySelectorAll('.mnode, .mstop, .mhub, .ghost-add, .disc').forEach(el => { el.classList.toggle('rel', line.has(el.dataset.key)); });
  world.querySelectorAll('.map-wires path[data-child]').forEach(p => { p.classList.toggle('rel', line.has(p.dataset.child)); });
}
function mapHighlightOff(){
  const world = $('#mapWorld'); if(!world) return;
  world.classList.remove('focusing');
  world.querySelectorAll('.rel').forEach(el => el.classList.remove('rel'));
}


function mapHelpSet(open){
  const h = $('#mapHelp'); if(!h) return;
  h.classList.toggle('open', !!open);
  const b = $('#mapHelpBtn'); if(b) b.classList.toggle('on', !!open);
  const mainEl = $('#main'); if(mainEl) mainEl.classList.toggle('help-open', !!open);
  const sc = document.getElementById('mapHelpScrim'); if(sc) sc.classList.toggle('open', !!open);
  if(open){ S.ui.helpSeen = true; saveLocal(); }
}
function mapHelpOpen(){ return !!($('#mapHelp') && $('#mapHelp').classList.contains('open')); }

/* ── motion (GSAP): entrance, FLIP on re-layout, suggestion pop, orb breath ── */
function snapshotMapPositions(){
  const out = {};
  if(mapItemsByKey){ Object.keys(mapItemsByKey).forEach(k => { const it = mapItemsByKey[k]; if(it) out[k] = { X: it.X, Y: it.Y }; }); }
  return out;
}
function mapAnimate(prev, entrance){
  const g = window.gsap;
  const world = document.getElementById('mapWorld');
  const reduce = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const prevSig = lastGhostSig;
  lastGhostSig = ghostAi ? ghostAi.items.map(x => x.tid).join(',') : '';
  const pageHidden = !!(document.hidden || document.visibilityState !== 'visible');
  if(!g || reduce || pageHidden || !world) return;
  if(discTween){ discTween.kill(); discTween = null; }
  const run = () => {
    if(entrance){
      g.from('#mapWorld .disc', { scale: 0.86, opacity: 0, duration: 0.7, ease: 'power3.out', clearProps: 'opacity,transform' });
      g.from('#mapWorld .mnode, #mapWorld .mstop, #mapWorld .mhub, #mapWorld .ghost-add', { scale: 0.9, opacity: 0, y: 14, duration: 0.55, ease: 'power3.out', stagger: { each: 0.028 }, clearProps: 'opacity,transform' });
      g.from('#mapWires', { opacity: 0, duration: 0.45, delay: 0.1, clearProps: 'opacity' });
    } else if(prev && mapItemsByKey){
      Object.keys(mapItemsByKey).forEach(k => {
        const it = mapItemsByKey[k]; const el = it && it.n && it.n.el; const po = prev[k];
        if(!el || !po) return;
        const dx = po.X - it.X, dy = po.Y - it.Y;
        if(Math.abs(dx) + Math.abs(dy) > 1.5) g.fromTo(el, { x: dx, y: dy }, { x: 0, y: 0, duration: 0.55, ease: 'power3.out', clearProps: 'transform' });
      });
    }
    const disc = document.querySelector('#mapWorld .disc');
    if(disc) discTween = g.to(disc, { scale: 1.012, duration: 3.6, repeat: -1, yoyo: true, ease: 'sine.inOut', transformOrigin: '50% 50%' });
    const sig = ghostAi ? ghostAi.items.map(x => x.tid).join(',') : '';
    if(ghostAi && sig && sig !== prevSig){
      g.from('#mapWorld .mnode.gai', { scale: 0.86, opacity: 0, y: -10, duration: 0.5, ease: 'back.out(1.7)', stagger: 0.08, clearProps: 'opacity,transform' });
      const bar = document.querySelector('.gai-bar'); if(bar) g.from(bar, { y: -12, opacity: 0, duration: 0.4, ease: 'power3.out', clearProps: 'opacity,transform' });
    }
    lastGhostSig = sig;
  };
  if(entrance || Object.keys(prev || {}).length || (ghostAi && ghostAi.items.length)){
    world.classList.add('no-t');
    run();
    g.delayedCall(0.95, () => world.classList.remove('no-t'));
  } else {
    run();
  }
}

/* ── scale & zoom ──────────────────────── */
/* the world point sitting at the middle of the viewport — lets a rescale or a re-render keep the view still */
function captureViewAnchor(){
  const st = $('#stage');
  if(!st || !st.classList.contains('mapmode') || !mapW || !mapH) return null;
  return { rx: (st.scrollLeft + st.clientWidth / 2) / Math.max(1, mapW * mapScale),
           ry: (st.scrollTop + st.clientHeight / 2) / Math.max(1, mapH * mapScale) };
}
function restoreViewAnchor(a){
  if(!a) return;
  const st = $('#stage'); if(!st || !mapW || !mapH) return;
  st.scrollLeft = Math.max(0, Math.round(a.rx * mapW * mapScale - st.clientWidth / 2));
  st.scrollTop = Math.max(0, Math.round(a.ry * mapH * mapScale - st.clientHeight / 2));
}
function applyMapScale(keepAnchor){
  const wrap = $('#mapWrap'), world = $('#mapWorld'), stage = $('#stage');
  if(!wrap || !world || !stage || !mapW || !mapH) return;
  const anchor0 = keepAnchor ? captureViewAnchor() : null;
  const aw = Math.max(240, stage.clientWidth - 22), ah = Math.max(240, stage.clientHeight - 18);
  const fit = Math.max(0.3, Math.min(1.06, Math.min(aw / mapW, ah / mapH)));
  mapFit = fit;
  const s = Math.max(0.25, Math.min(2.6, fit * mapZoom));
  mapScale = s;
  world.style.transform = 'scale(' + s + ')';
  wrap.style.width = Math.round(mapW * s) + 'px';
  wrap.style.height = Math.round(mapH * s) + 'px';
  wrap.style.marginTop = (mapZoom <= 1.001 ? Math.max(8, Math.round((ah - mapH * s) / 2)) : 8) + 'px';
  world.classList.toggle('tight', s < 0.87);
  const pct = $('#mapZoomPct');
  if(pct) pct.textContent = mapZoom === 1 ? 'Fit' : Math.round(s * 100) + '%';
  if(anchor0) restoreViewAnchor(anchor0);
}
function mapZoomBy(f){
  const st = $('#stage'); if(!st) return;
  const fx = (st.scrollLeft + st.clientWidth / 2) / Math.max(1, mapW * mapScale);
  const fy = (st.scrollTop + st.clientHeight / 2) / Math.max(1, mapH * mapScale);
  mapZoom = Math.max(0.5, Math.min(2.4, mapZoom * f));
  applyMapScale();
  if(mapZoom > 1.001){
    const st2 = $('#stage');
    st2.scrollLeft = Math.max(0, fx * mapW * mapScale - st2.clientWidth / 2);
    st2.scrollTop = Math.max(0, fy * mapH * mapScale - st2.clientHeight / 2);
  }
}
function mapZoomFit(){
  mapZoom = 1; applyMapScale();
  const st = $('#stage'); if(st){ st.scrollLeft = 0; st.scrollTop = 0; }
}
function mapTidy(){
  const p = plan(); if(!p) return;
  p.pins = {};
  save();
  renderStagePlan({ animate: true, keepScroll: false });
  toast('Layout tidied.');
}

/* ── AI: temporary suggestions ─────────── */
function ghostTid(){ return 'g' + Math.random().toString(36).slice(2, 8); }
function ghostItemByTid(tid){ return ghostAi ? ghostAi.items.find(x => x.tid === tid) || null : null; }
function mkDecFromGhost(it){
  return {
    id: uid('d'), title: clean(it.title, 90), date: nowISO(), why: clean(it.why, 200), detail: clean(it.detail, 400),
    assumptions: (it.assumptions || []).map(t => ({ id: uid('a'), text: clean(typeof t === 'string' ? t : t.text, 140), checkedAt: null, recheckBy: null })).filter(a => a.text),
    notChosen: (it.notChosen || []).map(n => ({ text: clean(typeof n === 'string' ? n : n.text, 60), why: clean(typeof n === 'string' ? '' : n.why, 100) })).filter(n => n.text)
  };
}
function ghostBarSync(){
  const stage = $('#stage'); if(!stage || !stage.classList.contains('mapmode')) return;
  const p = plan(); if(!p) return;
  const bar = stage.querySelector('.gai-bar'); const html = mapGHBar(p);
  if(!html){ if(bar) bar.remove(); return; }
  if(bar){ bar.outerHTML = html; } else { stage.insertAdjacentHTML('afterbegin', html); }
}
async function aiSuggest(mode, baseId){
  const p = plan(); if(!p) return;
  if(p.master){ toast('Open one of the linked plans to get AI suggestions.'); return; }
  if(ghostAi && ghostAi.busy) return;
  if(!NET.ok){ toast('AI suggestions need the Living Plans server.'); return; }
  if(!NET.ai){ toast('No DeepSeek key on the server.'); return; }
  let afterId = baseId || null, branchId = null;
  if(mode === 'serial'){
    const fd = baseId ? findDecision(p, baseId) : null;
    if(!fd){ toast('Pick a decision on a path first.'); return; }
    afterId = baseId; branchId = fd.br.id;
  }
  ghostAi = { planId: p.id, mode: mode === 'parallel' ? 'parallel' : 'serial', baseId: baseId || '@goal', afterId: afterId, branchId: branchId, items: [], busy: true };
  ghostBarSync();
  showThinking(mode === 'parallel' ? 'Challenger is thinking of other paths…' : 'Challenger is thinking of the next step…');
  try{
    const focus = (baseId && baseId !== '@goal') ? { type: 'decision', id: baseId } : { type: 'intent' };
    const r = await apiCall('/api/ai/continue', { id: p.id, mode: mode, focus: focus }, { timeout: 100000 });
    hideThinking();
    if(!ghostAi || ghostAi.planId !== p.id) return;
    ghostAi.items = (r.suggestions || []).map(s => ({ tid: ghostTid(), title: s.title, why: s.why || '', detail: s.detail || '', assumptions: s.assumptions || [], notChosen: s.notChosen || [] }));
    ghostAi.busy = false;
    if(!ghostAi.items.length){ ghostAi = null; ghostBarSync(); toast('No suggestion came back.'); return; }
    renderStagePlan({ animate: true, keepScroll: true });
    setTimeout(function(){ revealEls($$('#mapWorld .mnode.gai'), false); }, 480);
  }catch(err){
    hideThinking();
    ghostAi = null;
    ghostBarSync();
    toast('No suggestions: ' + String((err && err.message) || 'failed').slice(0, 110));
  }
}
function ghostKeep(tid, thenEdit){
  const p = plan(); if(!p || !ghostAi) return;
  const it = ghostItemByTid(tid); if(!it) return;
  let newId = null;
  if(ghostAi.mode === 'serial'){
    const b = p.branches.find(x => x.id === ghostAi.branchId);
    if(!b){ ghostAi = null; return; }
    const at = b.decisions.findIndex(d => d.id === ghostAi.afterId);
    const nd = mkDecFromGhost(it);
    b.decisions.splice(at >= 0 ? at + 1 : b.decisions.length, 0, nd);
    ghostAi.afterId = nd.id;
    newId = nd.id;
  } else {
    const nd = mkDecFromGhost(it);
    p.branches.push({ id: uid('b'), name: clean(it.title, 48), forkDecisionId: ghostAi.baseId || '@goal', status: 'active',
      closedReason: null, closedAt: null, reopenedAt: null, forkedFromOption: null, inferred: false, decisions: [nd] });
    newId = nd.id;
  }
  ghostAi.items = ghostAi.items.filter(x => x.tid !== tid);
  if(!ghostAi.items.length) ghostAi = null;
  p.updatedAt = nowISO();
  selection = newId ? { type: 'decision', id: newId } : null;
  draft = null;
  commit();
  if(!ghostAi) toast('Added to the plan.');
  if(thenEdit && newId) startEditDecision();
}
function ghostKeepAll(){
  if(!ghostAi) return;
  const tids = ghostAi.items.map(x => x.tid);
  tids.forEach(tid => { if(ghostAi && ghostAi.items.some(x => x.tid === tid)) ghostKeep(tid, false); });
  toast('Suggestions added to the plan.');
}
function ghostDrop(tid){
  if(!ghostAi) return;
  ghostAi.items = ghostAi.items.filter(x => x.tid !== tid);
  if(!ghostAi.items.length) ghostAi = null;
  renderStagePlan({ animate: false, keepScroll: true });
}
function ghostDiscard(){
  if(!ghostAi) return;
  ghostAi = null;
  renderStagePlan({ animate: false, keepScroll: true });
  toast('Suggestions discarded — nothing was saved.');
}

/* ── closed paths: ask the Challenger whether the reason to stay closed still holds ── */
let reopenBusy = null;
function setReopenBusy(branchId, busy){
  $$('#stage [data-act="aiReopen"], #inspector [data-act="aiReopen"]').forEach(x => {
    if(busy && x.dataset.branch === branchId){ x.classList.add('busy'); x.setAttribute('aria-busy', 'true'); }
    else if(!busy && x.classList.contains('busy')){ x.classList.remove('busy'); x.removeAttribute('aria-busy'); }
  });
}
async function aiReopen(branchId, planId){
  const p = (planId && S.plans.find(x => x.id === planId)) || selPlan() || plan();
  if(!p || !branchId) return;
  const b = p.branches.find(x => x.id === branchId); if(!b) return;
  if(b.status !== 'closed'){ toast('This path is already open.'); return; }
  if(reopenBusy) return;
  if(!NET.ok){ toast('AI needs the Living Plans server.'); return; }
  if(!NET.ai){ toast('No DeepSeek key on the server.'); return; }
  reopenBusy = branchId; setReopenBusy(branchId, true);
  showThinking('Challenger is reading this closed path…');
  let r = null, reopenErr = '';
  try{
    await flushServer();
    r = await apiCall('/api/ai/reopen', { id: p.id, branchId: branchId, model: S.settings.model || DEFAULT_MODEL }, { timeout: 90000 });
    if(r && r.plan) replacePlan(r.plan);
  }catch(err){ r = null; reopenErr = String((err && err.message) || 'failed'); }
  hideThinking(); reopenBusy = null;
  if(!r || !r.finding){
    setReopenBusy(branchId, false);
    toast('AI check failed: ' + String(reopenErr || 'no answer').slice(0, 110));
    return;
  }
  const p2 = S.plans.find(x => x.id === p.id) || p;
  markFreshAdded([r.finding]);
  S.ui.view = 'plan'; S.ui.planId = p2.id;
  selection = { type: 'branch', id: branchId, planId: p2.id }; draft = null; SCR = null;
  saveLocal();
  renderSidebarList(); renderTopbar();
  renderStagePlan({ animate: false, keepScroll: true });
  syncSelection(); renderInspector();
  toast(r.reopen ? 'The Challenger says this path is worth reopening — read the note.' : 'The Challenger says the reason to stay closed still holds.');
}

/* ── view switch & scale refresh ───────── */
function setPlanView(v){
  if(v !== 'map' && v !== 'plan') return;
  if(S.ui.planView === v) return;
  S.ui.planView = v;
  saveLocal();
  closePlanMenu();
  renderTopbar();
  renderStagePlan({ animate: true, scrollTop: 0 });
}
function refreshCanvasScale(){
  if(S.ui.view !== 'plan') return;
  if(S.ui.planView === 'map'){ if($('#mapWorld')) applyMapScale(true); }
  else if($('#tree')) applyScale();
}

/* ── action pill hover intent: keeps the pill open while the pointer crosses from the card to the pill ── */
let actHideT = null;
function actHoverReset(){ clearTimeout(actHideT); actHideT = null; $$('.mnode.act-open').forEach(x => x.classList.remove('act-open')); }
function actHoverOn(card){ clearTimeout(actHideT); actHideT = null; $$('.mnode.act-open').forEach(x => { if(x !== card) x.classList.remove('act-open'); }); if(card) card.classList.add('act-open'); }
function actHoverOffSoon(card){ clearTimeout(actHideT); actHideT = setTimeout(function(){ if(card && card.matches && card.matches(':hover')) return; if(card) card.classList.remove('act-open'); }, 300); }
/* ── map pointer interactions ──────────── */
(function initMapInteractions(){
  const stage = $('#stage'); if(!stage) return;
  stage.addEventListener('pointerdown', function(e){
    if(S.ui.view !== 'plan' || S.ui.planView !== 'map') return;
    if(e.pointerType === 'mouse' && e.button !== 0) return;
    const nodeEl = e.target.closest('.mnode:not(.gai), .mstop, .mhub');
    const actEl = e.target.closest('[data-act]');
    if(actEl && actEl !== nodeEl) return;   // an inner button or link, not the card itself
    if(nodeEl && nodeEl.dataset.key && mapItemsByKey && mapItemsByKey[nodeEl.dataset.key] && !(plan() || {}).master){
      const it = mapItemsByKey[nodeEl.dataset.key];
      mapDrag = { key: nodeEl.dataset.key, x: e.clientX, y: e.clientY, origX: it.x, origY: it.y, moved: false };
    }
    mapPan = { x: e.clientX, y: e.clientY, sl: this.scrollLeft, st: this.scrollTop, moved: false };
  });
  window.addEventListener('pointermove', function(e){
    if(mapDrag){
      const dx = e.clientX - mapDrag.x, dy = e.clientY - mapDrag.y;
      if(!mapDrag.moved && Math.hypot(dx, dy) > 5){
        mapDrag.moved = true; mapPan = null;
        document.body.classList.add('map-dragging');
      }
      if(mapDrag.moved){
        const it = mapItemsByKey[mapDrag.key]; if(!it) return;
        it.x = mapDrag.origX + dx / (mapScale || 1); it.y = mapDrag.origY + dy / (mapScale || 1);
        mapApplyLivePositions();
      }
      return;
    }
    if(!mapPan) return;
    const dx = e.clientX - mapPan.x, dy = e.clientY - mapPan.y;
    if(Math.abs(dx) + Math.abs(dy) > 4) mapPan.moved = true;
    const st = $('#stage'); if(!st) return;
    st.scrollLeft = mapPan.sl - dx; st.scrollTop = mapPan.st - dy;
  });
  window.addEventListener('pointerup', function(){
    if(mapDrag && mapDrag.moved){
      const p = plan(); const it = mapItemsByKey[mapDrag.key];
      if(p && it && !p.master){
        p.pins = (p.pins && typeof p.pins === 'object') ? p.pins : {};
        p.pins[mapDrag.key] = { dx: Math.round(it.x - it.ix0), dy: Math.round(it.y - it.iy0) };
        p.updatedAt = nowISO(); save();
      }
      mapSuppressClick = true; setTimeout(() => { mapSuppressClick = false; }, 80);
      document.body.classList.remove('map-dragging');
      renderStagePlan({ animate: false, keepScroll: true });
    } else if(mapPan && !mapPan.moved && mapDrag){
      /* plain click on a card — let the click handler open it */
    }
    mapDrag = null; mapPan = null;
  });
  stage.addEventListener('wheel', function(e){
    if(S.ui.view === 'plan' && S.ui.planView === 'map' && (e.ctrlKey || e.metaKey)){ e.preventDefault(); mapZoomBy(e.deltaY < 0 ? 1.12 : 1 / 1.12); }
  }, { passive: false });
  stage.addEventListener('mouseover', function(e){
    if(S.ui.view !== 'plan' || S.ui.planView !== 'map') return;
    const hit = e.target.closest ? e.target.closest('.whit, .mnode, .mstop, .mhub') : null;
    if(!hit) return;
    const key = hit.classList.contains('whit') ? hit.dataset.child : (hit.dataset.key || '');
    if(key) mapHighlight(key);
    const card = e.target.closest ? e.target.closest('.mnode:not(.gai)') : null;
    if(card) actHoverOn(card);
  });
  stage.addEventListener('mouseout', function(e){
    if(S.ui.view !== 'plan' || S.ui.planView !== 'map') return;
    const hit = e.target.closest ? e.target.closest('.whit, .mnode, .mstop, .mhub') : null;
    if(!hit) return;
    const to = e.relatedTarget && e.relatedTarget.closest ? e.relatedTarget.closest('.whit, .mnode, .mstop, .mhub') : null;
    if(!to) mapHighlightOff();
    const card = e.target.closest ? e.target.closest('.mnode:not(.gai)') : null;
    if(card){ const rt = e.relatedTarget; if(!(rt && card.contains && card.contains(rt))) actHoverOffSoon(card); }
  });
})();

/* ── stage rendering ───────────────────── */
function stageEmptyHTML(){
  return '<div class="stage-empty">' +
    '<div class="star">' + ic('sparkle') + '</div>' +
    '<h2>No plans yet.</h2>' +
    '<p>Start a plan, or let the Challenger turn a session into one.</p>' +
    '<button class="btn primary" data-act="openNewPlan">New plan</button>' +
  '</div>';
}
function renderStagePlan(opts){
  opts = opts || {};
  const p = plan(); const stage = $('#stage');
  if(!p){ stage.innerHTML = stageEmptyHTML(); canvasW = 0; stage.classList.remove('mapmode'); $('#main').classList.remove('showzoom'); return; }
  if(S.ui.planView === 'map' || p.master){ renderStageMap(opts); return; }
  stage.classList.remove('mapmode');
  $('#main').classList.remove('showzoom');
  if(mapHelpOpen()) mapHelpSet(false);
  actHoverReset();
  const keep = stage.scrollTop;
  stage.innerHTML = planHTML(p);
  layoutTree(!!opts.animate);
  stage.style.scrollBehavior = 'auto';
  if(opts.scrollTop != null) stage.scrollTop = opts.scrollTop;
  else if(opts.keepScroll) stage.scrollTop = keep;
  else stage.scrollTop = 0;
  stage.style.scrollBehavior = '';
  syncSelection();
}
function renderStageInbox(opts){
  opts = opts || {};
  const stage = $('#stage');
  stage.classList.remove('mapmode');
  $('#main').classList.remove('showzoom');
  if(mapHelpOpen()) mapHelpSet(false);
  const keep = stage.scrollTop;
  stage.innerHTML = inboxHTML();
  stage.style.scrollBehavior = 'auto';
  stage.scrollTop = opts.keep ? keep : 0;
  stage.style.scrollBehavior = '';
}
function commit(opts){
  opts = opts || {};
  const p = plan(); if(p) p.updatedAt = nowISO();
  save();
  renderSidebarList(); renderTopbar();
  if(S.ui.view === 'inbox') renderStageInbox({ keep: true });
  else renderStagePlan({ animate: false, keepScroll: true });
  renderInspector();
  if(opts.focusId){
    requestAnimationFrame(() => {
      const el = document.querySelector('#stage [data-key="d-' + opts.focusId + '"]');
      if(el) el.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'smooth' });
    });
  }
}

/* ── inbox ─────────────────────────────── */
function inboxHTML(){
  const all = [];
  S.plans.forEach(p => p.findings.filter(f => f.state === 'open').forEach(f => all.push({ p: p, f: f })));
  all.sort((a, b) => new Date(b.f.raisedAt) - new Date(a.f.raisedAt));
  const resolvedCount = S.plans.reduce((n, p) => n + p.findings.filter(f => f.state === 'resolved').length, 0);
  const last = S.plans.map(p => p.lastCheckedAt).filter(Boolean).sort().pop();
  const n = all.length;
  const title = n ? (n <= 10 ? numWord(n) + ' thing' + (n === 1 ? '' : 's') + ' worth a look.' : n + ' things worth a look.') : 'All quiet.';
  return '<div class="inbox">' +
    '<div class="inbox-eyebrow">' + ic('sparkle') + '<span>Challenger</span></div>' +
    '<h1>' + title + '</h1>' +
    '<p class="lead">' + (n ? 'The Challenger reads the plan and speaks only when something could change a choice.' : 'Nothing can change a choice today. The Challenger will speak when something can.') + '</p>' +
    '<div class="inbox-meta">' +
      '<span>' + n + ' open</span>' +
      (last ? '<span>Last check ' + relTime(last) + '</span>' : '') +
      (resolvedCount ? '<span>' + resolvedCount + ' resolved</span>' : '') +
    '</div>' +
    (n ? all.map(x => findingCardInbox(x.p, x.f)).join('') : '') +
    (n ? '<div class="resolved-line">' + ic('sparkle') + ' The Challenger stays quiet unless something could change a choice.</div>' : '') +
  '</div>';
}
function findingCardInbox(p, f){
  const b = f.targetType === 'branch' ? p.branches.find(x => x.id === f.targetId) : null;
  const closedBranch = b && b.status === 'closed';
  return '<article class="finding" role="button" tabindex="0" data-act="openFinding" data-fid="' + f.id + '">' +
    '<div class="fm"><span class="plan">' + esc(p.title) + '</span><span class="sep">·</span><span class="tg">' + esc(findingTargetLine(p, f)) + '</span><span class="time">' + relTime(f.raisedAt) + '</span></div>' +
    '<p class="ft">' + esc(f.text) + '</p>' +
    '<div class="frow">' +
      (closedBranch ? '<button class="btn accent sm" data-act="reopenFromFinding" data-fid="' + f.id + '">' + ic('fork') + ' Reopen path</button>' : '') +
      '<span class="link">Open in plan ' + ic('arrow') + '</span>' +
    '</div>' +
  '</article>';
}

/* ── selection ─────────────────────────── */
function syncSelection(){
  $$('#stage .selected').forEach(el => el.classList.remove('selected'));
  const hero = $('#stage .hero'); if(hero) hero.classList.remove('sel');
  if(!selection || !plan()) return;
  if(selection.type === 'intent'){
    if(hero) hero.classList.add('sel');
    const hit = $('#stage .intent-hit'); if(hit) hit.classList.add('selected');
    const disc = $('#stage .disc'); if(disc) disc.classList.add('selected');
  } else if(selection.type === 'decision'){
    const el = document.querySelector('#stage .node[data-id="' + selection.id + '"]');
    if(el) el.classList.add('selected');
  } else if(selection.type === 'branch'){
    const bh = document.querySelector('#stage .bhead[data-id="' + selection.id + '"]');
    if(bh) bh.classList.add('selected');
    const st = document.querySelector('#stage .stop[data-id="' + selection.id + '"]');
    if(st) st.classList.add('selected');
  } else if(selection.type === 'compose'){
    const p = plan(); const b = p.branches.find(x => x.id === selection.branchId);
    if(b && b.forkDecisionId){
      const bh = document.querySelector('#stage .bhead[data-id="' + b.id + '"]');
      if(bh) bh.classList.add('selected');
    } else {
      const gh = document.querySelector('#stage .ghost[data-key="ghost"]');
      if(gh) gh.classList.add('selected');
    }
  }
}
function selectBy(type, id, planId){
  selection = { type: type, id: id }; if(planId) selection.planId = planId; draft = null; SCR = null;
  syncSelection(); renderInspector();
}
function selPlan(){
  if(selection && selection.planId){ const x = S.plans.find(q => q.id === selection.planId); if(x) return x; }
  return plan();
}
function withOrigin(p, html){
  if(!p || p === plan()) return html;
  return html.replace('<div class="insp-body">', '<div class="insp-body"><div class="fromplan">' + ic('fork') + '<span>From “' + esc(p.title) + '”</span></div>');
}
function selectIntent(){ selection = { type: 'intent' }; draft = null; SCR = null; syncSelection(); renderInspector(); }
function closeInspector(){ selection = null; draft = null; SCR = null; syncSelection(); renderInspector(); }
function scrollToEl(sel){
  requestAnimationFrame(() => {
    const el = document.querySelector(sel);
    if(el) el.scrollIntoView({ block: 'center', inline: 'center', behavior: 'smooth' });
  });
}

/* ── inspector ─────────────────────────── */
let shiftTimer = null;
function revealEls(els, center){
  const st = $('#stage'); if(!st || !els || !els.length) return;
  const s = st.getBoundingClientRect();
  const insp = $('#inspector');
  let right = s.right;
  if(insp && insp.classList.contains('open')){ const ir = insp.getBoundingClientRect(); if(ir.left < right) right = Math.max(s.left + 140, ir.left); }
  const bar = st.querySelector('.gai-bar');
  const vis = { top: s.top + 16 + (bar ? 46 : 0), bottom: s.bottom - 16, left: s.left + 16, right: right - 16 };
  let top = Infinity, bottom = -Infinity, left = Infinity, right2 = -Infinity;
  els.forEach(el => { if(!el) return; const r = el.getBoundingClientRect(); top = Math.min(top, r.top); bottom = Math.max(bottom, r.bottom); left = Math.min(left, r.left); right2 = Math.max(right2, r.right); });
  const vh = vis.bottom - vis.top, vw = vis.right - vis.left, bh = bottom - top, bw = right2 - left;
  let dx = 0, dy = 0;
  if(center){
    if(bh <= vh){ const lo = vis.top - top, hi = vis.bottom - bottom; dy = Math.max(lo, Math.min(hi, (vis.top + vis.bottom) / 2 - (top + bottom) / 2)); }
    else dy = vis.top - top;
    if(bw <= vw){ const lo = vis.left - left, hi = vis.right - right2; dx = Math.max(lo, Math.min(hi, (vis.left + vis.right) / 2 - (left + right2) / 2)); }
    else dx = vis.left - left;
  } else {
    if(top < vis.top) dy = top - vis.top;
    else if(bottom > vis.bottom) dy = bottom - vis.bottom;
    if(left < vis.left) dx = left - vis.left;
    else if(right2 > vis.right) dx = right2 - vis.right;
  }
  if(Math.abs(dy) > 3 || Math.abs(dx) > 3){
    if(document.hidden || !st.scrollBy){ st.scrollLeft += dx; st.scrollTop += dy; }
    else st.scrollBy({ left: dx, top: dy, behavior: 'smooth' });
  }
}
function nudgeIntoView(){
  revealEls($$('#stage .disc.selected, #stage .node.selected, #stage .stop.selected, #stage .bhead.selected, #stage .ghost.selected'));
}
function updateInspectorShift(has){
  const wide = window.innerWidth >= 1280;
  $('#main').classList.toggle('insp-open', !!(has && wide));
  $('#app').classList.toggle('has-insp', !!(has && wide));
  clearTimeout(shiftTimer);
  /* the side panel floats over the map, so nothing rescaled: only nudge the map if the chosen card sits under the panel */
  shiftTimer = setTimeout(function(){
    if(S.ui.view === 'plan' && has){ nudgeIntoView(); }
  }, 60);
}
function renderInspector(){
  const insp = $('#inspector');
  const has = !!(draft || selection);
  if(!has){ insp.classList.remove('open'); insp.setAttribute('aria-hidden', 'true'); lastInspKey = ''; updateInspectorShift(false); return; }
  const html = draft ? editorHTML(draft) : selectionHTML();
  if(!html){ insp.classList.remove('open'); insp.setAttribute('aria-hidden', 'true'); updateInspectorShift(false); return; }
  const prevBody = insp.querySelector('.insp-body');
  const prevTop = prevBody ? prevBody.scrollTop : 0;
  const key = draft ? ('d:' + draft.kind + ':' + (draft.id || draft.branchId || draft.forkId || '')) : ('s:' + selection.type + ':' + (selection.id || ''));
  const same = key === lastInspKey;
  insp.innerHTML = html;
  insp.classList.add('open'); insp.setAttribute('aria-hidden', 'false');
  updateInspectorShift(true);
  if(same && prevTop){ const nb = insp.querySelector('.insp-body'); if(nb) nb.scrollTop = prevTop; }
  lastInspKey = key;
}
function selectionHTML(){
  if(!selection) return '';
  const p = selPlan();
  if(!p) return '';
  if(selection.type === 'intent') return withOrigin(p, intentInspector(p));
  if(selection.type === 'decision'){
    const fd = findDecision(p, selection.id); if(!fd) return '';
    return withOrigin(p, decisionInspector(p, fd));
  }
  if(selection.type === 'branch'){
    const b = p.branches.find(x => x.id === selection.id); if(!b) return '';
    return withOrigin(p, branchInspector(p, b));
  }
  return '';
}
function findingsBlock(p, type, id){
  const fs = allFindingsFor(p, type, id);
  if(!fs.length) return '<p class="quiet">Nothing open here.</p>';
  const open = fs.filter(f => f.state === 'open');
  const res = fs.filter(f => f.state === 'resolved');
  return open.concat(res).map(f => {
    const isOpen = f.state === 'open';
    return '<div class="fcard' + (isOpen ? '' : ' resolved') + '">' +
      '<p class="ft">' + esc(f.text) + '</p>' +
      (f.state === 'resolved' && f.resolution ? '<div class="fres">' + esc(f.resolution) + '</div>' : '') +
      '<div class="fm">' + ic('sparkle') + '<span>Challenger · ' + (isOpen ? 'raised ' + relTime(f.raisedAt) : 'resolved ' + relTime(f.resolvedAt)) + '</span>' +
        (isOpen ? '<button class="act" data-act="resolveFinding" data-fid="' + f.id + '">Mark resolved</button>' : '') +
      '</div>' +
    '</div>';
  }).join('');
}
function assRow(a){
  const due = !!(a.recheckBy && isOverdue(a.recheckBy) && (!a.checkedAt || new Date(a.checkedAt) < new Date(a.recheckBy)));
  const held = !!a.checkedAt && !due;
  let meta;
  if(due) meta = 'Check was due ' + rel(a.recheckBy);
  else if(a.checkedAt) meta = 'Checked ' + rel(a.checkedAt);
  else if(a.recheckBy) meta = 'Check due ' + rel(a.recheckBy);
  else meta = 'No check yet';
  return '<div class="ass ' + (due ? 'due' : held ? 'held' : '') + '">' +
    '<span class="amark"></span>' +
    '<div><div class="at">' + esc(a.text) + '</div><div class="am">' + meta + '</div></div>' +
  '</div>';
}
function ncRow(p, dec, n, i){
  const f = optFinding(p, dec, i);
  return '<div class="nc' + (f ? ' flagged' : '') + '">' +
    '<span class="xmark">—</span>' +
    '<div class="nc-main">' +
      '<div class="t">' + esc(n.text) + (f ? ' <span class="optsp">' + ic('sparkle', 'otag-ic') + '</span>' : '') + '</div>' +
      (n.why ? '<div class="w">' + esc(n.why) + '</div>' : '') +
      (f ? '<div class="ncf"><span class="ncf-ic">' + ic('sparkle') + '</span><div><div class="ncf-t">' + esc(f.text) + '</div><div class="ncf-m"><span>Challenger · reconsider this option</span><button class="act" data-act="resolveFinding" data-fid="' + f.id + '">Mark resolved</button></div></div></div>' : '') +
    '</div>' +
    '<button class="nc-fork" data-act="forkFromOption" data-dec="' + dec.id + '" data-ix="' + i + '" title="Start a new path from this option">' + ic('fork') + '<span>Path</span></button>' +
  '</div>';
}
function inspHead(eyebrow, dotCls, closeAct){
  return '<div class="insp-head">' +
    '<div class="insp-eyebrow"><span class="dot' + (dotCls ? ' ' + dotCls : '') + '"></span><span>' + eyebrow + '</span></div>' +
    '<button class="icon-btn" data-act="' + (closeAct || 'closeInspector') + '" aria-label="Close">' + ic('x') + '</button>' +
  '</div>';
}
function decisionInspector(p, fd){
  const dec = fd.dec, br = fd.br;
  const isMain = !br.forkDecisionId;
  const eyebrow = isMain ? ('Decided <span class="sep">·</span> ' + fmtDateLong(dec.date)) : (esc(br.name) + ' <span class="sep">·</span> ' + fmtDateLong(dec.date));
  const dotCls = openOnDecision(p, dec).length ? 'amber' : '';
  return inspHead(eyebrow, dotCls) +
    '<div class="insp-body">' +
      '<h2 class="insp-title">' + esc(dec.title) + '</h2>' +
      '<div class="insp-sub">' + (isMain ? 'On the main path' : 'On the path “' + esc(br.name) + '”' + (br.status === 'closed' ? ' · closed' : '')) + '</div>' +
      '<section class="insp-sec"><h3 class="lbl">Why this choice</h3>' + (dec.why ? '<p class="prose">' + esc(dec.why) + '</p>' : '<p class="quiet">No reason written down yet.</p>') + '</section>' +
      (dec.detail ? '<section class="insp-sec"><h3 class="lbl">More detail</h3><p class="prose">' + esc(dec.detail) + '</p></section>' : '') +
      '<section class="insp-sec"><h3 class="lbl">What it assumes</h3>' + (dec.assumptions.length ? dec.assumptions.map(assRow).join('') : '<p class="quiet">Nothing written down yet. Edit to add one.</p>') + '</section>' +
      '<section class="insp-sec"><h3 class="lbl">Instead of</h3>' + (dec.notChosen.length ? dec.notChosen.map((n, i) => ncRow(p, dec, n, i)).join('') : '<p class="quiet">Nothing ignored here.</p>') + '</section>' +
      '<section class="insp-sec"><h3 class="lbl">Challenger</h3>' + findingsBlock(p, 'decision', dec.id) + recheckNote('decision:' + dec.id) + '</section>' +
    '</div>' +
    '<div class="insp-foot">' +
      '<button class="btn primary grow" data-act="branchFrom">' + ic('fork') + ' New path</button>' +
      '<button class="btn" data-act="recheckScope" data-scope="decision" data-id="' + dec.id + '" title="Recheck this decision only">' + ic('refresh') + ' Recheck</button>' +
      '<button class="btn" data-act="editDecision">' + ic('edit') + ' Edit</button>' +
      '<button class="btn delbtn" data-act="askDeleteDecision" data-id="' + dec.id + '" title="Delete this decision" aria-label="Delete this decision">' + ic('trash') + '</button>' +
    '</div>';
}
function intentInspector(p){
  const fsOpen = openFindingsFor(p, 'intent').length;
  return inspHead('Goal <span class="sep">·</span> ' + esc(p.title), fsOpen ? 'amber' : '') +
    '<div class="insp-body">' +
      '<h2 class="insp-title">' + esc(p.intent.need) + '</h2>' +
      '<div class="insp-sub">Created ' + fmtDateLong(p.intent.createdAt) + (p.intent.updatedAt ? ' · edited ' + rel(p.intent.updatedAt) : '') + '</div>' +
      '<section class="insp-sec"><h3 class="lbl">Limits</h3>' +
        (p.intent.limits.length ? '<div class="ilimits">' + p.intent.limits.map(l => '<div class="ilimit">' + ic('limit') + '<span>' + esc(l.text) + '</span></div>').join('') + '</div>' : '<p class="quiet">No limits written down. Limits keep a plan honest.</p>') +
      '</section>' +
      '<section class="insp-sec"><h3 class="lbl">Challenger</h3>' + findingsBlock(p, 'intent', p.id) + recheckNote('intent') + '</section>' +
    '</div>' +
    '<div class="insp-foot">' +
      '<button class="btn primary grow" data-act="editIntent">' + ic('edit') + ' Edit goal</button>' +
      '<button class="btn" data-act="recheckScope" data-scope="intent" title="Recheck the goal only">' + ic('refresh') + ' Recheck</button>' +
    '</div>';
}
function branchInspector(p, b){
  const isClosed = b.status === 'closed';
  const isGoalFork = b.forkDecisionId === '@goal';
  const fd = (b.forkDecisionId && !isGoalFork) ? findDecision(p, b.forkDecisionId) : null;
  let sub = isGoalFork ? 'Forks from the goal' : (fd ? ('Forks from “' + esc(fd.dec.title) + '”') : 'The main path');
  if(b.forkedFromOption) sub += ' · from the rejected option “' + esc(b.forkedFromOption) + '”';
  const fs = allFindingsFor(p, 'branch', b.id);
  const footer = isClosed
    ? '<button class="btn accent grow" data-act="reopenBranch">' + ic('fork') + ' Reopen path</button><button class="btn" data-act="recheckScope" data-scope="branch" data-id="' + b.id + '" title="Recheck this path only">' + ic('refresh') + ' Recheck</button>'
    : '<button class="btn primary grow" data-act="addDecision" data-branch="' + b.id + '">' + ic('plus') + ' Add decision</button><button class="btn" data-act="recheckScope" data-scope="branch" data-id="' + b.id + '" title="Recheck this path only">' + ic('refresh') + '</button><button class="btn" data-act="startCloseBranch">Close</button>';
  let body = '';
  if(isClosed){
    body += '<section class="insp-sec"><h3 class="lbl">Why this path stopped</h3>' +
      '<p class="prose">' + esc(b.closedReason || 'No reason recorded.') + '</p>' +
      '<div class="insp-sub">Closed ' + fmtDateLong(b.closedAt) + ' · ' + rel(b.closedAt) + (b.reopenedAt ? ' · reopened ' + rel(b.reopenedAt) : '') + '</div></section>';
    if(b.inferred) body += '<div class="infernote">' + ic('sparkle') + '<span>Inferred from the sessions — you never said this outright. If it is wrong, reopen the path and close it again with your own reason.</span></div>';
    body += '<div class="insp-ai"><button class="btn" data-act="aiReopen" data-branch="' + b.id + '" data-plan="' + p.id + '">' + ic('sparkle') + ' Ask the Challenger if this can reopen</button></div>';
  } else if(b.reopenedAt){
    body += '<section class="insp-sec"><h3 class="lbl">History</h3><p class="quiet">Reopened ' + rel(b.reopenedAt) + '. It was closed because: ' + esc(b.closedReason || 'no reason recorded') + '</p></section>';
  }
  if(b.decisions.length){
    body += '<section class="insp-sec"><h3 class="lbl">On this path</h3><div class="plist">' +
      b.decisions.map((d, i) => '<button data-act="selectDecisionJump" data-id="' + d.id + '"><span class="n">·</span><span>' + esc(d.title) + '</span></button>').join('') +
      '</div></section>';
  }
  const brNote = recheckNote('branch:' + b.id);
  if(fs.length || brNote) body += '<section class="insp-sec"><h3 class="lbl">Challenger</h3>' + findingsBlock(p, 'branch', b.id) + brNote + '</section>';
  const dotCls = openFindingsFor(p, 'branch', b.id).length ? 'amber' : (isClosed ? 'faint' : '');
  return inspHead('Path <span class="sep">·</span> ' + (isClosed ? 'Stopped ' + fmtDate(b.closedAt) : 'Open'), dotCls) +
    '<div class="insp-body">' +
      '<h2 class="insp-title">' + esc(b.forkDecisionId ? b.name : 'Main path') + '</h2>' +
      '<div class="insp-sub">' + sub + '</div>' +
      body +
    '</div>' +
    '<div class="insp-foot">' + footer + '</div>';
}

/* ── editors ───────────────────────────── */
function editorHTML(d){
  const p = (d.planId && S.plans.find(x => x.id === d.planId)) || plan() || selPlan();
  let eyebrow = '', title = '', note = '', body = '', saveLabel = 'Save';
  if(d.kind === 'editDecision'){
    const loc = findDecision(p, d.id);
    eyebrow = 'Edit <span class="sep">·</span> ' + (loc ? esc(loc.br.forkDecisionId ? loc.br.name : 'Main path') : 'Step');
    saveLabel = 'Save decision';
    body =
      '<div class="field"><label>Decision</label><input class="input" data-df="title" value="' + esc(d.title) + '" placeholder="What was chosen, in a few words"></div>' +
      '<div class="field"><label>Why this choice</label><textarea class="input" data-df="why" rows="3" placeholder="The reason in one plain sentence">' + esc(d.why) + '</textarea></div>' +
      '<div class="field"><label>More detail <span class="opt">optional</span></label><textarea class="input" data-df="detail" rows="3" placeholder="Extra context — shown only when someone opens the choice">' + esc(d.detail) + '</textarea></div>' +
      '<div class="field"><label>Date</label><input class="input" type="date" data-df="date" value="' + esc(d.date) + '"></div>' +
      '<div class="field"><label>What it assumes</label>' +
        d.assumptions.map((a, i) =>
          '<div class="edititem">' +
            '<div class="formrow"><input class="input" data-arr="assumptions" data-sub="text" data-ix="' + i + '" value="' + esc(a.text) + '" placeholder="Assumption"><button class="xbtn" data-act="draftDelAss" data-ix="' + i + '" aria-label="Remove assumption">×</button></div>' +
            '<div class="formrow"><input class="input narrow" type="date" data-arr="assumptions" data-sub="due" data-ix="' + i + '" value="' + esc(a.due) + '"><span class="hintlabel">' + (a.checked ? 'Checked ' + fmtDate(a.checked) : 'Check by (optional)') + '</span></div>' +
          '</div>'
        ).join('') +
        '<button class="addlink" data-act="draftAddAss">+ Add assumption</button>' +
      '</div>' +
      '<div class="field"><label>Instead of <span class="opt">options you ignored</span></label>' +
        d.notChosen.map((n, i) =>
          '<div class="edititem">' +
            '<div class="formrow"><input class="input" data-arr="notChosen" data-sub="text" data-ix="' + i + '" value="' + esc(n.text) + '" placeholder="Option you ignored"><button class="xbtn" data-act="draftDelNc" data-ix="' + i + '" aria-label="Remove option">×</button></div>' +
            '<div class="formrow"><input class="input" data-arr="notChosen" data-sub="why" data-ix="' + i + '" value="' + esc(n.why || '') + '" placeholder="Why you ignored it"></div>' +
          '</div>'
        ).join('') +
        '<button class="addlink" data-act="draftAddNc">+ Add an ignored option</button>' +
      '</div>';
  } else if(d.kind === 'addDecision'){
    const b = p.branches.find(x => x.id === d.branchId);
    eyebrow = 'New step <span class="sep">·</span> ' + (b && b.forkDecisionId ? esc(b.name) : 'Main path');
    const last = b && b.decisions.length ? b.decisions[b.decisions.length - 1] : null;
    note = last ? ('Next step on this path — it depends on “' + esc(last.title) + '”.') : 'The first step on this path.';
    saveLabel = 'Add step';
    body =
      '<p class="editor-note">' + note + '</p>' +
      '<div class="field"><label>Decision</label><input class="input" data-df="title" value="' + esc(d.title) + '" placeholder="What was chosen, in a few words"></div>' +
      '<div class="field"><label>Why this choice</label><textarea class="input" data-df="why" rows="3" placeholder="The reason in one plain sentence">' + esc(d.why) + '</textarea></div>' +
      '<div class="field"><label>What it assumes <span class="opt">optional · one per line</span></label><textarea class="input" data-df="assumptionsText" rows="3" placeholder="e.g. A buyer will pay before seeing a unit">' + esc(d.assumptionsText) + '</textarea></div>';
  } else if(d.kind === 'newBranch'){
    const isGoal = d.forkId === '@goal';
    const loc = isGoal ? null : findDecision(p, d.forkId);
    eyebrow = 'New path <span class="sep">·</span> ' + (isGoal ? 'from the goal' : 'forks at a step');
    if(isGoal){
      note = 'A path that starts from the goal — for a choice that does not depend on any step on another path.';
    } else if(d.forkOption){
      note = 'A new path built on the option you rejected — split from “' + esc(loc ? loc.dec.title : '') + '”. It runs beside the paths that start from the same step.';
    } else {
      note = 'A new path from “' + esc(loc ? loc.dec.title : '') + '”. It runs beside the other paths from that step; nothing after that choice has to change.';
    }
    saveLabel = 'Create path';
    body =
      '<p class="editor-note">' + note + '</p>' +
      '<div class="field"><label>Name this path</label><input class="input" data-df="name" value="' + esc(d.name) + '" placeholder="e.g. Start with shops"></div>' +
      '<div class="field"><label>First decision on it</label><input class="input" data-df="title" value="' + esc(d.title) + '" placeholder="What would you do instead?"></div>' +
      '<div class="field"><label>Why this choice</label><textarea class="input" data-df="why" rows="3" placeholder="The reason in one plain sentence">' + esc(d.why) + '</textarea></div>';
  } else if(d.kind === 'editIntent'){
    eyebrow = 'Edit goal';
    saveLabel = 'Save goal';
    body =
      '<div class="field"><label>The goal, in plain words</label><textarea class="input" data-df="need" rows="4">' + esc(d.need) + '</textarea></div>' +
      '<div class="field"><label>Limits</label>' +
        d.limits.map((l, i) =>
          '<div class="formrow"><input class="input" data-df="limit" data-ix="' + i + '" value="' + esc(l.text) + '" placeholder="e.g. No debt"><button class="xbtn" data-act="draftDelLimit" data-ix="' + i + '" aria-label="Remove limit">×</button></div>'
        ).join('') +
        '<button class="addlink" data-act="draftAddLimit">+ Add a limit</button>' +
      '</div>';
  } else if(d.kind === 'closeBranch'){
    const b = p.branches.find(x => x.id === d.branchId);
    eyebrow = 'Close path';
    title = b ? esc(b.name) : '';
    note = 'The path stops here. Its reason stays on the tree, so “why did we stop?” always has an answer.';
    saveLabel = 'Close this path';
    body =
      '<p class="editor-note">' + note + '</p>' +
      '<div class="field"><label>Why does this path stop?</label><textarea class="input" data-df="reason" rows="4" placeholder="The reason it stopped">' + esc(d.reason) + '</textarea></div>';
  }
  return inspHead(eyebrow, 'amber', 'cancelDraft') +
    '<div class="insp-body">' +
      (title ? '<h2 class="insp-title sm">' + title + '</h2>' : '') +
      body +
    '</div>' +
    '<div class="insp-foot">' +
      '<button class="btn" data-act="cancelDraft">Cancel</button>' +
      '<button class="btn primary grow" data-act="saveDraft">' + saveLabel + '</button>' +
    '</div>';
}
function focusDraftField(names){
  requestAnimationFrame(() => {
    for(const n of names){
      const el = document.querySelector('#inspector [data-df="' + n + '"]');
      if(el){ el.focus(); if(el.select) el.select(); return; }
    }
  });
}
function startEditDecision(){
  const p = selPlan(); if(!selection || selection.type !== 'decision') return;
  const fd = findDecision(p, selection.id); if(!fd) return;
  const d = fd.dec;
  draft = {
    kind: 'editDecision', id: d.id, planId: p.id, title: d.title, why: d.why || '', detail: d.detail || '', date: toDateInput(d.date),
    assumptions: d.assumptions.map(a => ({ id: a.id, text: a.text, due: toDateInput(a.recheckBy), checked: a.checkedAt || null })),
    notChosen: d.notChosen.map(n => ({ text: n.text, why: n.why || '' }))
  };
  renderInspector(); focusDraftField(['title']);
}
function startEditIntent(){
  const p = selPlan();
  draft = { kind: 'editIntent', planId: p.id, need: p.intent.need, limits: p.intent.limits.map(l => ({ id: l.id, text: l.text })) };
  renderInspector(); focusDraftField(['need']);
}
function startNewBranch(opts){
  opts = opts || {};
  const p = (opts.planId && S.plans.find(x => x.id === opts.planId)) || selPlan() || plan();
  let forkId = opts.forkId || null;
  if(!forkId && selection && selection.type === 'decision') forkId = selection.id;
  if(!forkId) return;
  let loc = null;
  if(forkId !== '@goal'){ loc = findDecision(p, forkId); if(!loc) return; }
  let opt = null;
  if(opts.optionIx != null && loc && loc.dec.notChosen[opts.optionIx]) opt = loc.dec.notChosen[opts.optionIx];
  draft = {
    kind: 'newBranch', forkId: forkId, planId: p.id,
    forkOption: opt ? opt.text : '', forkOptionIx: opt ? opts.optionIx : null,
    name: opt ? clean(opt.text, 48) : '', title: opt ? opt.text : '', why: ''
  };
  if(forkId !== '@goal'){ selection = { type: 'decision', id: forkId }; if(p !== plan()) selection.planId = p.id; syncSelection(); }
  renderInspector(); focusDraftField([opt ? 'title' : 'name']);
}
function startAddDecision(branchId, planId){
  const p = (planId && S.plans.find(x => x.id === planId)) || plan(); if(!p) return;
  const b = p.branches.find(x => x.id === branchId) || mainBranch(p);
  const backSel = b.forkDecisionId ? { type: 'branch', id: b.id } : null;
  if(backSel && p !== plan()) backSel.planId = p.id;
  draft = { kind: 'addDecision', branchId: b.id, planId: p.id, title: '', why: '', assumptionsText: '', backSel: backSel };
  selection = { type: 'compose', branchId: b.id }; if(p !== plan()) selection.planId = p.id;
  syncSelection(); renderInspector(); focusDraftField(['title']);
}
function startCloseBranch(){
  if(!selection || selection.type !== 'branch') return;
  const p = selPlan() || plan();
  draft = { kind: 'closeBranch', branchId: selection.id, planId: p && p.id, reason: '' };
  renderInspector(); focusDraftField(['reason']);
}
function cancelDraft(){
  if(!draft){ closeInspector(); return; }
  const back = draft.backSel !== undefined ? draft.backSel : selection;
  draft = null; selection = back || null;
  syncSelection(); renderInspector();
}
function reviewChangeAfterEdit(p, summary){
  if(!p || !summary || !NET.ok || !NET.ai) return;
  const pid = p.id;
  apiCall('/api/plans/change', { id: pid, summary: summary, model: S.settings.model || DEFAULT_MODEL }, { timeout: 90000 }).then(function(r){
    if(!r || !r.ok) return;
    if(r.plan){ const k = S.plans.findIndex(x => x.id === pid); if(k >= 0){ S.plans[k] = r.plan; normalize(S); saveLocal(); } }
    const added = r.added || [];
    if(!added.length) return;
    markFreshAdded(added);
    renderSidebarList(); renderTopbar();
    const cur = plan();
    if(S.ui.view === 'plan' && cur && (cur.id === pid || (cur.master && (cur.members || []).includes(pid)))){
      renderStagePlan({ animate: false, keepScroll: true }); renderInspector(); syncSelection();
    }
    if(S.ui.view === 'inbox') renderStageInbox({ keep: true });
    toast(added.length + ' thing' + (added.length === 1 ? '' : 's') + ' to look at after your change.');
  }).catch(function(){});
}
function intentChangeSummary(beforeNeed, beforeLimits, afterNeed, afterLimits){
  const parts = [];
  if(beforeNeed !== afterNeed) parts.push('Goal rewritten to: “' + afterNeed + '”');
  const b = (beforeLimits || []).map(x => x.text), a = (afterLimits || []).map(x => x.text);
  b.filter(x => a.indexOf(x) < 0).forEach(x => parts.push('Limit removed: “' + x + '”'));
  a.filter(x => b.indexOf(x) < 0).forEach(x => parts.push('Limit added: “' + x + '”'));
  return parts.join('; ');
}
function saveDraft(){
  if(!draft) return;
  const k = draft.kind;
  const p = (draft.planId && S.plans.find(x => x.id === draft.planId)) || plan();
  if(!p){ return; }
  const inOther = (x) => p !== plan() && x;
  if(k === 'editDecision'){
    if(!draft.title.trim()){ toast('A decision needs a title.'); return; }
    const fd = findDecision(p, draft.id); if(!fd) return;
    const d = fd.dec;
    const before = { title: d.title, why: d.why, detail: d.detail, ass: d.assumptions.map(a => a.text).join(' | '), nc: d.notChosen.map(n => n.text).join(' | ') };
    d.title = clean(draft.title, 90);
    d.why = clean(draft.why, 200);
    d.detail = clean(draft.detail, 600);
    d.date = fromDateInput(draft.date) || d.date;
    d.assumptions = draft.assumptions.filter(a => a.text.trim()).map(a => ({
      id: a.id || uid('a'), text: clean(a.text, 140), checkedAt: a.checked || null, recheckBy: fromDateInput(a.due) || null
    }));
    d.notChosen = draft.notChosen.filter(n => n.text.trim()).map(n => ({ text: clean(n.text, 60), why: clean(n.why, 110) }));
    d.editedAt = nowISO();
    const ch = [];
    if(before.title !== d.title) ch.push('The decision is now called “' + d.title + '” (was “' + before.title + '”).');
    if(before.why !== d.why) ch.push('Its reason was rewritten to: “' + d.why + '”.');
    if(before.detail !== d.detail) ch.push('Its detail was edited.');
    if(before.ass !== d.assumptions.map(a => a.text).join(' | ')) ch.push('It now assumes: ' + (d.assumptions.map(a => a.text).join(' | ') || 'nothing') + '.');
    if(before.nc !== d.notChosen.map(n => n.text).join(' | ')) ch.push('Its rejected options are now: ' + (d.notChosen.map(n => n.text).join(' | ') || 'none') + '.');
    draft = null; p.updatedAt = nowISO(); commit(); toast('Decision saved.');
    if(ch.length && !p.master) reviewChangeAfterEdit(p, 'Decision “' + d.title + '” changed: ' + ch.join(' '));
  } else if(k === 'addDecision'){
    if(!draft.title.trim()){ toast('Name the decision in a few words.'); return; }
    const b = p.branches.find(x => x.id === draft.branchId); if(!b) return;
    const nd = {
      id: uid('d'), title: clean(draft.title, 90), date: nowISO(), why: clean(draft.why, 200), detail: '',
      assumptions: (draft.assumptionsText || '').split('\n').map(s => clean(s, 140)).filter(Boolean).map(t => ({ id: uid('a'), text: t, checkedAt: null, recheckBy: null })),
      notChosen: []
    };
    b.decisions.push(nd);
    const other = inOther(true);
    selection = { type: 'decision', id: nd.id }; if(other) selection.planId = p.id; draft = null;
    p.updatedAt = nowISO();
    commit({ focusId: nd.id });
    toast('Step added — it sits after the step above it.');
  } else if(k === 'newBranch'){
    if(!draft.name.trim()){ toast('Name the new path.'); return; }
    if(!draft.title.trim()){ toast('Give the new path its first decision.'); return; }
    const bid = uid('b'), did = uid('d');
    p.branches.push({
      id: bid, name: clean(draft.name, 50), forkDecisionId: draft.forkId, status: 'active',
      closedReason: null, closedAt: null, reopenedAt: null,
      forkedFromOption: draft.forkOption || null, inferred: false,
      decisions: [{ id: did, title: clean(draft.title, 90), date: nowISO(), why: clean(draft.why, 200), detail: '', assumptions: [], notChosen: [] }]
    });
    const wasGoal = draft.forkId === '@goal', wasOpt = !!draft.forkOption;
    const other = inOther(true);
    selection = { type: 'decision', id: did }; if(other) selection.planId = p.id; draft = null;
    p.updatedAt = nowISO();
    commit({ focusId: did });
    toast(wasGoal ? 'Parallel path created from the goal.' : wasOpt ? 'Parallel path created from the rejected option.' : 'Parallel path created — it runs beside the other paths.');
  } else if(k === 'editIntent'){
    if(!draft.need.trim()){ toast('The goal needs a sentence.'); return; }
    const bNeed = p.intent.need, bLim = p.intent.limits.map(l => ({ text: l.text }));
    p.intent.need = clean(draft.need, 320);
    p.intent.limits = draft.limits.filter(l => l.text.trim()).map(l => ({ id: l.id || uid('l'), text: clean(l.text, 100) }));
    p.intent.updatedAt = nowISO();
    draft = null; p.updatedAt = nowISO(); commit(); toast('Goal saved.');
    const ch = intentChangeSummary(bNeed, bLim, p.intent.need, p.intent.limits);
    if(ch) reviewChangeAfterEdit(p, ch);
  } else if(k === 'closeBranch'){
    if(!draft.reason.trim()){ toast('Write why this path stops.'); return; }
    const b = p.branches.find(x => x.id === draft.branchId); if(!b) return;
    b.status = 'closed'; b.closedAt = nowISO(); b.closedReason = clean(draft.reason, 200); b.reopenedAt = null; b.inferred = false;
    draft = null; p.updatedAt = nowISO(); commit(); toast('Path closed — its reason stays on the tree.');
    reviewChangeAfterEdit(p, 'Path “' + b.name + '” was closed: ' + b.closedReason);
  }
}
function draftAddAss(){ if(!draft || !draft.assumptions) return; draft.assumptions.push({ id: null, text: '', due: '', checked: null }); renderInspector(); const els = $$('#inspector [data-arr="assumptions"][data-sub="text"]'); if(els.length) els[els.length - 1].focus(); }
function draftDelAss(i){ if(!draft || !draft.assumptions) return; draft.assumptions.splice(i, 1); renderInspector(); }
function draftAddNc(){ if(!draft || !draft.notChosen) return; draft.notChosen.push({ text: '', why: '' }); renderInspector(); const els = $$('#inspector [data-arr="notChosen"][data-sub="text"]'); if(els.length) els[els.length - 1].focus(); }
function draftDelNc(i){ if(!draft || !draft.notChosen) return; draft.notChosen.splice(i, 1); renderInspector(); }
function draftAddLimit(){ if(!draft || !draft.limits) return; draft.limits.push({ id: null, text: '' }); renderInspector(); const els = $$('#inspector [data-df="limit"]'); if(els.length) els[els.length - 1].focus(); }
function draftDelLimit(i){ if(!draft || !draft.limits) return; draft.limits.splice(i, 1); renderInspector(); }

/* ── AI: DeepSeek client & prompts ─────── */
async function aiChat(messages, opts){
  opts = opts || {};
  const st = S.settings || {};
  const key = (opts.key || st.apiKey || '').trim();
  if(!key) throw new Error('No DeepSeek key');
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), opts.timeout || 90000);
  let res;
  const body = {
    model: opts.model || st.model || DEFAULT_MODEL,
    messages: messages,
    temperature: opts.temperature == null ? 0.3 : opts.temperature,
    max_tokens: opts.max_tokens || 1500,
    response_format: opts.json === false ? undefined : { type: 'json_object' },
    stream: false
  };
  // Structured tasks (Challenger checks, session drafts) are faster and cleaner without deep reasoning.
  if(!opts.thinking) body.thinking = { type: 'disabled' };
  try{
    res = await fetch(AI_BASE + '/chat/completions', {
      method: 'POST', signal: ctrl.signal,
      headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + key },
      body: JSON.stringify(body)
    });
  }catch(err){
    clearTimeout(timer);
    throw new Error(err && err.name === 'AbortError' ? 'DeepSeek took too long to answer.' : 'Could not reach DeepSeek.');
  }
  clearTimeout(timer);
  let data = null;
  try{ data = await res.json(); }catch(e){}
  if(!res.ok){
    const msg = data && data.error && data.error.message ? String(data.error.message) : ('DeepSeek error ' + res.status);
    throw new Error(msg.slice(0, 160));
  }
  const content = data && data.choices && data.choices[0] && data.choices[0].message ? (data.choices[0].message.content || '') : '';
  if(opts.json === false) return content;
  return parseJsonLoose(content);
}

const CHALLENGER_SYSTEM = "You are the Challenger inside the \"Living Plans\" app.\nA plan has a GOAL, LIMITS, a MAIN PATH of decisions (d1, d2 ...), BRANCHES (b1, b2 ...; some closed with a reason) and, on each decision, the options the owner rejected (\"Instead of\", keys like d2.o1).\nYour one job: say when a DECISION is no longer the right choice, or when a different choice is now better. Nothing else.\nFor each decision ask: is the choice still true \u2014 is there a newer, cheaper, simpler or better way? Did an assumption under it stop being true? Would an option on its \"Instead of\" list now be the better pick?\nSilence is the normal answer. Return 0 findings unless something REAL beats the decision. Never invent a finding because you were asked to look.\nRules:\n- Return 0 to 2 findings. Never pad.\n- \"target\" must be a key from the plan: \"intent\", \"dN\", \"dN.oM\", \"bN\", \"bN.M\" or \"bN.M.oK\".\n- Every finding must do exactly ONE of these, concretely: (a) name a specific alternative that now beats the decision and say why; (b) show with a concrete fact or date why an assumption under the decision is no longer true; (c) say why a closed path should reopen because the reason it closed no longer holds.\n- The strongest target is a rejected option that now looks like the better pick \u2014 target that option key.\n- FORBIDDEN \u2014 never write: add a test, add a check, add a reminder, set a date, narrow the scope, compromise, do a small version, measure or prove something, define criteria, verify with users, or any other process advice; never comment on wording, naming or tone.\n- \"short\": max 52 characters, the point itself in plain words. No rhetorical questions.\n- \"text\": max 190 characters \u2014 one plain sentence naming the concrete reason or alternative (subject + what changed + the better choice).\n- Write to the owner in the second person (\"you\"). Never mention plan keys in \"short\" or \"text\".\n- Outside facts (a price, a release, a rule) must be stated as something to verify, not as a fact.\n- Do not repeat existing open or resolved findings.\n- Never use the word \"calm\" (banned).\nReply with JSON only: {\"findings\":[{\"target\":\"...\",\"short\":\"...\",\"text\":\"...\"}]}";

function planForAI(p, focus){
  if(focus) return focusedPlanForAI(p, focus);
  const lines = []; const keyMap = {};
  lines.push('GOAL: ' + p.intent.need);
  lines.push('LIMITS: ' + (p.intent.limits.length ? p.intent.limits.map(l => l.text).join(' · ') : 'none written'));
  const main = mainBranch(p);
  const addDec = (key, d, indent) => {
    keyMap[key] = { type: 'decision', id: d.id };
    lines.push(indent + '[' + key + '] ' + d.title + ' — Why: ' + (d.why || '-'));
    if(d.detail) lines.push(indent + '    Detail: ' + d.detail);
    if(d.assumptions.length) lines.push(indent + '    Assumes: ' + d.assumptions.map(a => a.text + (a.recheckBy ? ' (check by ' + toDateInput(a.recheckBy) + (a.checkedAt ? ', last checked ' + toDateInput(a.checkedAt) : '') + ')' : '')).join('; '));
    if(d.notChosen.length){
      const bits = d.notChosen.map((n, i) => {
        const k = key + '.o' + (i + 1);
        keyMap[k] = { type: 'option', id: d.id, optionIndex: i };
        return '[' + k + '] ' + n.text + (n.why ? ' (' + n.why + ')' : '');
      });
      lines.push(indent + '    Instead of: ' + bits.join('; '));
    }
  };
  lines.push('', 'MAIN PATH:');
  main.decisions.forEach((d, i) => addDec('d' + (i + 1), d, ''));
  const branches = validBranches(p);
  branches.forEach((b, bi) => {
    const bk = 'b' + (bi + 1); keyMap[bk] = { type: 'branch', id: b.id };
    let fk;
    if(b.forkDecisionId === '@goal') fk = 'the goal';
    else { const fd = findDecision(p, b.forkDecisionId); fk = fd ? ('d' + (main.decisions.findIndex(x => x.id === fd.dec.id) + 1)) : 'd1'; }
    lines.push('', 'BRANCH [' + bk + '] "' + b.name + '" — forks after ' + fk + ', status: ' + b.status + (b.status === 'closed' ? '. Closed because: ' + (b.closedReason || '-') + (b.closedAt ? ' (closed ' + toDateInput(b.closedAt) + ')' : '') : ''));
    b.decisions.forEach((d, i) => addDec(bk + '.' + (i + 1), d, '  '));
  });
  const findKey = f => {
    if(f.targetType === 'intent') return 'intent';
    let base = '';
    const mi = main.decisions.findIndex(x => x.id === f.targetId);
    if(mi >= 0) base = 'd' + (mi + 1);
    if(!base){
      for(let bi = 0; bi < branches.length; bi++){
        if(f.targetType === 'branch' && branches[bi].id === f.targetId) return 'b' + (bi + 1);
        const di = branches[bi].decisions.findIndex(x => x.id === f.targetId);
        if(di >= 0){ base = 'b' + (bi + 1) + '.' + (di + 1); break; }
      }
    }
    if(!base) return '';
    if(f.targetType === 'option') return base + '.o' + ((f.optionIndex || 0) + 1);
    return base;
  };
  const openF = p.findings.filter(f => f.state === 'open');
  const resF = p.findings.filter(f => f.state === 'resolved');
  lines.push('', 'EXISTING OPEN FINDINGS (do not repeat): ' + (openF.length ? openF.map(f => '[' + findKey(f) + '] ' + f.text).join(' | ') : 'none'));
  lines.push('EXISTING RESOLVED FINDINGS (do not repeat): ' + (resF.length ? resF.map(f => f.text + (f.resolution ? ' (resolved: ' + f.resolution + ')' : '')).join(' | ') : 'none'));
  lines.push('', 'TODAY: ' + new Date().toISOString().slice(0, 10));
  keyMap.intent = { type: 'intent', id: p.id };
  return { text: lines.join('\n'), keyMap: keyMap };
}

function focusedPlanForAI(p, focus){
  const head = [
    'GOAL: ' + p.intent.need,
    'LIMITS: ' + (p.intent.limits.length ? p.intent.limits.map(l => l.text).join(' · ') : 'none written')
  ];
  const body = []; const keyMap = {};
  const main = mainBranch(p);
  const branches = validBranches(p);
  const addDec = (key, d, indent) => {
    keyMap[key] = { type: 'decision', id: d.id };
    body.push(indent + '[' + key + '] ' + d.title + ' — Why: ' + (d.why || '-'));
    if(d.detail) body.push(indent + '    Detail: ' + d.detail);
    if(d.assumptions.length) body.push(indent + '    Assumes: ' + d.assumptions.map(a => a.text).join('; '));
    if(d.notChosen.length){
      const bits = d.notChosen.map((n, i) => {
        const k = key + '.o' + (i + 1);
        keyMap[k] = { type: 'option', id: d.id, optionIndex: i };
        return '[' + k + '] ' + n.text + (n.why ? ' (' + n.why + ')' : '');
      });
      body.push(indent + '    Instead of: ' + bits.join('; '));
    }
  };
  const ft = focus.type;
  let focusLine = '';
  if(ft === 'intent'){
    keyMap.intent = { type: 'intent', id: p.id };
    focusLine = 'FOCUS — challenge ONLY the goal and its limits. Every finding must target "intent". Do not comment on any decision or path.';
  } else if(ft === 'decision'){
    let d = null, key = null;
    const mi = main.decisions.findIndex(x => x.id === focus.id);
    if(mi >= 0){ d = main.decisions[mi]; key = 'd' + (mi + 1); }
    else {
      for(let bi = 0; bi < branches.length && !key; bi++){
        const j = branches[bi].decisions.findIndex(x => x.id === focus.id);
        if(j >= 0){ d = branches[bi].decisions[j]; key = 'b' + (bi + 1) + '.' + (j + 1); }
      }
    }
    if(!key) return planForAI(p);
    addDec(key, d, '');
    focusLine = 'FOCUS — challenge ONLY this decision and the options it rejected. Every finding must target one of: ' + Object.keys(keyMap).map(k => '"' + k + '"').join(', ') + '. Do not comment on anything else.';
  } else if(ft === 'branch'){
    const bi = branches.findIndex(b => b.id === focus.id);
    if(bi < 0) return planForAI(p);
    const b = branches[bi]; const bk = 'b' + (bi + 1);
    keyMap[bk] = { type: 'branch', id: b.id };
    body.push('PATH [' + bk + '] "' + b.name + '" — status: ' + b.status + (b.status === 'closed' ? '. Closed because: ' + (b.closedReason || '-') : ''));
    b.decisions.forEach((d, i) => addDec(bk + '.' + (i + 1), d, '  '));
    focusLine = 'FOCUS — challenge ONLY this path and its decisions. Every finding must target one of: ' + Object.keys(keyMap).map(k => '"' + k + '"').join(', ') + '. Do not comment on anything else.';
  } else {
    return planForAI(p);
  }
  const allowedIds = new Set(Object.keys(keyMap).map(k => keyMap[k].id));
  const inF = f => ft === 'intent' ? f.targetType === 'intent' : (f.targetType !== 'intent' && allowedIds.has(f.targetId));
  const openF = p.findings.filter(f => f.state === 'open' && inF(f));
  const resF = p.findings.filter(f => f.state === 'resolved' && inF(f));
  const lines = head.concat(['', focusLine, ''], body, ['',
    'EXISTING OPEN FINDINGS ON THIS (do not repeat): ' + (openF.length ? openF.map(f => f.text).join(' | ') : 'none'),
    'EXISTING RESOLVED FINDINGS ON THIS (do not repeat): ' + (resF.length ? resF.map(f => f.text).join(' | ') : 'none'),
    '', 'TODAY: ' + new Date().toISOString().slice(0, 10)]);
  return { text: lines.join('\n'), keyMap: keyMap };
}

function findingInFocus(p, f, focus){
  if(!focus) return true;
  if(focus.type === 'intent') return f.targetType === 'intent';
  if(focus.type === 'decision') return f.targetId === focus.id && (f.targetType === 'decision' || f.targetType === 'option');
  if(focus.type === 'branch'){
    if(f.targetType === 'branch' && f.targetId === focus.id) return true;
    if(f.targetType === 'decision' || f.targetType === 'option'){
      const fd = findDecision(p, f.targetId);
      return !!(fd && fd.br.id === focus.id);
    }
    return false;
  }
  return true;
}

let SCR = null;
function recheckNote(selKey){
  if(!SCR || SCR.key !== selKey) return '';
  if(SCR.error) return '<div class="rnote err">' + ic('sparkle') + '<span>Challenger check failed: ' + esc(String(SCR.error).slice(0, 120)) + '</span></div>';
  if(SCR.n) return '<div class="rnote">' + ic('sparkle') + '<span>Just checked — ' + SCR.n + ' new finding' + (SCR.n === 1 ? '' : 's') + ' on this ' + SCR.what + '.</span></div>';
  return '<div class="rnote quiet">' + ic('sparkle') + '<span>' + esc(SCR.msg || 'Just checked — nothing new.') + '</span></div>';
}

function addFinding(p, f, source){
  const targetId = f.targetType === 'intent' ? p.id : f.targetId;
  const nf = {
    id: uid('f'), targetType: f.targetType, targetId: targetId,
    short: clean(f.short || f.text, 64), text: clean(f.text, 260),
    raisedAt: nowISO(), state: 'open', by: 'Challenger', source: source || 'rule', ruleKey: f.ruleKey || null
  };
  if(f.targetType === 'option') nf.optionIndex = f.optionIndex || 0;
  p.findings.push(nf);
  return nf;
}
function localFindings(p){
  const out = [];
  const seen = new Set(p.findings.map(f => f.ruleKey).filter(Boolean));
  const rules = [];
  p.branches.forEach(b => b.decisions.forEach(d => d.assumptions.forEach(a => {
    if(a.recheckBy && isOverdue(a.recheckBy) && (!a.checkedAt || new Date(a.checkedAt) < new Date(a.recheckBy))){
      rules.push({ targetType: 'decision', targetId: d.id, ruleKey: 'assumption:' + a.id, short: 'A check is due.', text: 'The check on “' + a.text + '” is due ' + rel(a.recheckBy) + '. Is it still true?' });
    }
  })));
  if(p.intent.recheckBy && isOverdue(p.intent.recheckBy)){
    rules.push({ targetType: 'intent', targetId: p.id, ruleKey: 'intent:' + p.id, short: 'Is this still the goal?', text: 'The goal was due for a recheck ' + rel(p.intent.recheckBy) + '. Is it still the goal?' });
  }
  p.branches.filter(b => b.forkDecisionId && b.status === 'closed' && b.closedAt && daysSince(b.closedAt) > 60).forEach(b => {
    rules.push({ targetType: 'branch', targetId: b.id, ruleKey: 'closed:' + b.id, short: 'Is the reason still true?', text: '“' + b.name + '” has been closed for ' + Math.round(daysSince(b.closedAt) / 7) + ' weeks. Conditions may have changed — is the reason still true?' });
  });
  rules.forEach(r => { if(!seen.has(r.ruleKey)) out.push(r); });
  return out;
}
function normalizeAiFindings(p, out, keyMap){
  const arr = Array.isArray(out && out.findings) ? out.findings : [];
  const norm = s => String(s || '').toLowerCase().replace(/[^a-z0-9à-ÿ ]+/gi, '').replace(/\s+/g, ' ').trim();
  const existing = p.findings.map(f => norm(f.text));
  const res = [];
  for(const item of arr.slice(0, 6)){
    if(res.length >= 2) break;
    if(!item || typeof item !== 'object') continue;
    const key = String(item.target || '').trim();
    const t = keyMap[key]; if(!t) continue;
    const text = clean(item.text, 240); if(text.length < 15) continue;
    const short = clean(item.short || text, 64);
    const n = norm(text);
    if(existing.some(e => e && (e === n || e.slice(0, 50) === n.slice(0, 50) || e.includes(n) || n.includes(e)))) continue;
    if(res.some(r => norm(r.text) === n)) continue;
    const f = { targetType: t.type, targetId: t.id, short: short, text: text };
    if(t.type === 'option') f.optionIndex = t.optionIndex || 0;
    res.push(f);
  }
  return res;
}
async function runPass(p, opts){
  opts = opts || {};
  const focus = opts.focus || null;
  const added = [];
  localFindings(p).forEach(f => { if(!focus || findingInFocus(p, f, focus)) added.push(addFinding(p, f, 'rule')); });
  let aiError = null;
  if(S.settings.apiKey && opts.ai !== false){
    try{
      const planText = planForAI(p, focus);
      const out = await aiChat([
        { role: 'system', content: CHALLENGER_SYSTEM },
        { role: 'user', content: 'Here is the plan:\n\n' + planText.text + (focus ? '\n\nFOCUS: this check is limited to the focus above. Every finding must target a key inside it.' : '') + '\n\nReturn JSON: {"findings":[{"target":"<key from the plan>","short":"...","text":"..."}]}. 0 to 2 findings.' }
      ], { json: true, temperature: 0.4, max_tokens: 900, timeout: 60000 });
      normalizeAiFindings(p, out, planText.keyMap).forEach(f => { if(!focus || findingInFocus(p, f, focus)) added.push(addFinding(p, f, 'ai')); });
    }catch(err){ aiError = (err && err.message) ? err.message : 'AI check failed'; }
  }
  p.lastCheckedAt = nowISO();
  if(added.length) p.updatedAt = nowISO();
  return { added: added, aiError: aiError };
}
function noResultMessage(aiError){
  if(aiError) return 'AI check failed: ' + String(aiError).slice(0, 110);
  if(!aiAvailable()) return 'Nothing new from the built-in checks. Connect the server or add a DeepSeek key in Settings for AI checks.';
  return 'Nothing new — the Challenger has nothing to add right now.';
}
async function serverRecheck(pid){
  await flushServer();
  return await apiCall('/api/plans/recheck', { id: pid, model: S.settings.model || DEFAULT_MODEL }, { timeout: 90000 });
}
function markFreshAdded(added){
  if(!added || !added.length) return;
  added.forEach(f => { if(f && f.id) FRESH.add(f.id); });
  setTimeout(() => { FRESH.clear(); }, 8000);
}
async function recheckCurrent(){
  if(checking) return;
  const p = plan(); if(!p) return;
  const pid = p.id;
  checking = true; setCheckingVisual(); showThinking('Challenger is reading the plan…');
  let res;
  if(NET.ok){
    try{
      const r = await serverRecheck(pid);
      replacePlan(r.plan);
      res = { added: r.added || [], aiError: r.aiError || null };
    }catch(err){
      try{ res = await runPass(plan()); save(); }catch(e2){ res = { added: [], aiError: (err && err.message) || 'Check failed' }; }
    }
  } else {
    try{ res = await runPass(p); }catch(err){ res = { added: [], aiError: (err && err.message) || 'Check failed' }; }
    save();
  }
  checking = false; hideThinking();
  markFreshAdded(res.added);
  renderSidebarList();
  const stillHere = S.plans.some(x => x.id === pid);
  if(S.ui.view === 'plan' && S.ui.planId === pid && stillHere){
    renderTopbar(); renderStagePlan({ animate: false, keepScroll: true }); renderInspector(); syncSelection();
    if(res.added.length) openResultsSheet(pid, res.added);
    else toast(noResultMessage(res.aiError));
  } else {
    renderTopbar();
    if(S.ui.view === 'inbox') renderStageInbox({ keep: true });
    if(res.added.length) toast(res.added.length + ' new thing' + (res.added.length === 1 ? '' : 's') + ' to check.');
    else toast(noResultMessage(res.aiError));
  }
}
async function recheckScoped(scope, id){
  if(checking) return;
  const p = selPlan(); if(!p) return;
  const pid = p.id;
  const focus = scope === 'intent' ? { type: 'intent' } : { type: scope, id: id };
  const selKey = scope === 'intent' ? 'intent' : (scope + ':' + id);
  const what = scope === 'intent' ? 'goal' : (scope === 'branch' ? 'path' : 'decision');
  checking = true; setCheckingVisual();
  showThinking('Challenger is reading this ' + what + '…');
  let res;
  if(NET.ok){
    try{
      await flushServer();
      const r = await apiCall('/api/plans/recheck', { id: pid, model: S.settings.model || DEFAULT_MODEL, focus: focus }, { timeout: 90000 });
      if(r.plan) replacePlan(r.plan);
      res = { added: r.added || [], aiError: r.aiError || null };
    }catch(err){
      try{ res = await runPass(plan(), { focus: focus }); save(); }
      catch(e2){ res = { added: [], aiError: (err && err.message) || 'Check failed' }; }
    }
  } else {
    try{ res = await runPass(p, { focus: focus }); }catch(err){ res = { added: [], aiError: (err && err.message) || 'Check failed' }; }
    save();
  }
  checking = false; hideThinking();
  markFreshAdded(res.added);
  SCR = { key: selKey, n: (res.added || []).length, what: what, error: res.aiError || null,
          msg: (!res.aiError && !aiAvailable()) ? 'Built-in checks found nothing new.' : null };
  renderSidebarList(); renderTopbar();
  const curP = plan();
  const stillHere = S.plans.some(x => x.id === pid);
  if(S.ui.view === 'plan' && curP && (S.ui.planId === pid || (curP.master && (curP.members || []).includes(pid))) && stillHere){
    renderStagePlan({ animate: false, keepScroll: true });
    renderInspector(); syncSelection();
    if(res.added && res.added.length) toast(res.added.length + ' finding' + (res.added.length === 1 ? '' : 's') + ' on this ' + what + '.');
    else toast(res.aiError ? ('Challenger check failed: ' + String(res.aiError).slice(0, 110))
      : (!aiAvailable() ? 'Built-in checks found nothing new here.' : 'Nothing new on this ' + what + '.'));
  }
}

async function runPassInbox(){
  if(checking) return;
  checking = true; setCheckingVisual();
  let total = 0; const errors = [];
  if(NET.ok){
    await flushServer();
    for(const p of S.plans.slice()){
      try{
        const r = await serverRecheck(p.id);
        replacePlan(r.plan);
        total += (r.added || []).length;
        if(r.aiError) errors.push(r.aiError);
      }catch(e){ errors.push(String((e && e.message) || e)); }
    }
  } else {
    const jobs = S.plans.map(p => runPass(p).then(r => ({ p: p, r: r })).catch(e => ({ p: p, r: { added: [], aiError: (e && e.message) || 'Check failed' } })));
    const results = await Promise.all(jobs);
    results.forEach(x => { total += x.r.added.length; if(x.r.aiError) errors.push(x.r.aiError); });
    save();
  }
  checking = false;
  renderSidebarList(); renderTopbar(); renderStageInbox({ keep: true });
  if(total) toast(total + ' new thing' + (total === 1 ? '' : 's') + ' to check.');
  else if(errors.length) toast('AI check failed: ' + String(errors[0]).slice(0, 110));
  else if(!aiAvailable()) toast('Nothing new from the built-in checks. Connect the server or add a DeepSeek key in Settings for AI checks.');
  else toast('Nothing new — every plan is quiet.');
}

/* ── Challenger sheet ──────────────────── */
function openResultsSheet(pid, added){
  const p = S.plans.find(x => x.id === pid); if(!p) return;
  const n = added.length;
  const heading = n <= 10 ? numWord(n) + ' thing' + (n === 1 ? '' : 's') + ' worth a look.' : n + ' things worth a look.';
  $('#sheetBackdrop').innerHTML = '<div class="modal wide" role="dialog" aria-modal="true" aria-label="Challenger results">' +
    '<button class="icon-btn modal-x" data-act="closeSheet" aria-label="Close">' + ic('x') + '</button>' +
    '<div class="m-eyebrow">' + ic('sparkle') + '<span>Challenger <span>·</span> ' + esc(p.title) + '</span></div>' +
    '<h2>' + heading + '</h2>' +
    '<p class="lead">Only things that could change a choice. Everything else stayed quiet.</p>' +
    '<div class="sheet-list">' + added.map(f =>
      '<button class="srow" data-act="openFinding" data-fid="' + f.id + '"><span class="srow-t">' + esc(f.text) + '</span><span class="srow-foot"><span class="srow-m">' + esc(findingTargetLine(p, f)) + '</span><span class="srow-a">' + ic('arrow') + '</span></span></button>'
    ).join('') + '</div>' +
    '<div class="m-foot"><button class="btn" data-act="closeSheet">Done</button><button class="btn primary" data-act="sheetOpenInbox">Open Challenger</button></div>' +
  '</div>';
  $('#sheetBackdrop').classList.add('open');
}
function closeSheet(){ $('#sheetBackdrop').classList.remove('open'); }

/* ── findings actions ──────────────────── */
function resolveFinding(fid){
  const loc = locateFinding(fid); if(!loc) return;
  loc.f.state = 'resolved'; loc.f.resolvedAt = nowISO(); loc.f.resolution = loc.f.resolution || 'Marked resolved.';
  loc.p.updatedAt = nowISO(); save();
  renderSidebarList(); renderTopbar();
  if(S.ui.view === 'inbox') renderStageInbox({ keep: true });
  else renderStagePlan({ animate: false, keepScroll: true });
  renderInspector(); syncSelection();
  toast('Marked resolved.');
}
function reopenBranch(pid, bid){
  const p = S.plans.find(x => x.id === pid); if(!p) return;
  const b = p.branches.find(x => x.id === bid); if(!b || b.status !== 'closed') return;
  b.status = 'active'; b.reopenedAt = nowISO();
  p.findings.forEach(f => {
    if(f.state === 'open' && f.targetType === 'branch' && f.targetId === bid){
      f.state = 'resolved'; f.resolvedAt = nowISO(); f.resolution = 'Path reopened.';
    }
  });
  p.updatedAt = nowISO(); save();
  renderSidebarList();
  if(S.ui.view === 'inbox'){
    renderTopbar(); renderStageInbox({ keep: true }); renderInspector();
  } else if(S.ui.planId === pid){
    renderTopbar(); renderStagePlan({ animate: false, keepScroll: true }); renderInspector(); syncSelection();
  } else { renderTopbar(); }
  toast('“' + b.name + '” reopened — it is an active path again.');
}
function openFinding(fid){
  const loc = locateFinding(fid); if(!loc) return;
  const p = loc.p, f = loc.f;
  closeSheet();
  S.ui.view = 'plan'; S.ui.planId = p.id; save();
  selection = null; draft = null;
  renderSidebarList(); renderTopbar();
  renderStagePlan({ animate: true, scrollTop: 0 });
  let sel = null;
  if(f.targetType === 'intent') sel = { type: 'intent' };
  else if((f.targetType === 'decision' || f.targetType === 'option') && findDecision(p, f.targetId)) sel = { type: 'decision', id: f.targetId };
  else if(f.targetType === 'branch' && p.branches.some(b => b.id === f.targetId)) sel = { type: 'branch', id: f.targetId };
  selection = sel || { type: 'intent' };
  syncSelection(); renderInspector();
  const key = targetKeyForFinding(f);
  setTimeout(() => {
    const el = key === 'intent' ? document.querySelector('#stage .hero') : document.querySelector('#stage [data-key="' + key + '"]');
    if(el){
      el.scrollIntoView({ block: 'center', inline: 'center', behavior: 'smooth' });
      if(el.classList.contains('node')){ el.classList.add('flash'); setTimeout(() => el.classList.remove('flash'), 1500); }
    }
  }, 90);
}

/* ── navigation / plan management ──────── */
function closeSidebar(){ sidebarOpen = false; $('#sidebar').classList.remove('open'); $('#sidebarScrim').classList.remove('open'); }
function closeMenu(){ menuOpen = false; $('#sideMenu').classList.remove('open'); }
function closePlanMenu(){ planMenuOpen = false; const m = $('#planMenu'); if(m) m.classList.remove('open'); }
function openPlan(id){
  if(!S.plans.some(p => p.id === id)) return;
  S.ui.view = 'plan'; S.ui.planId = id; selection = null; draft = null; ghostAi = null; mapHighlightOff(); save();
  closeSidebar(); closeMenu(); closePlanMenu(); closeSheet();
  renderSidebarList(); renderTopbar();
  renderStagePlan({ animate: true, scrollTop: 0 });
  syncSelection(); renderInspector(); syncHash();
}
function openInbox(){
  S.ui.view = 'inbox'; selection = null; draft = null; save();
  closeSidebar(); closeMenu(); closePlanMenu();
  renderSidebarList(); renderTopbar();
  renderStageInbox();
  syncSelection(); renderInspector(); syncHash();
}
let lastDelete = null;
function askDeleteDecision(id){
  closePlanMenu();
  const p = selPlan() || plan(); if(!p) return;
  const fd = findDecision(p, id); if(!fd) return;
  modalState = { kind: 'deleteDecision', planId: p.id, decId: id };
  renderModal(); $('#modalBackdrop').classList.add('open');
  setTimeout(() => { const el = $('#modalBackdrop [data-act="confirmDeleteDecision"]'); if(el) el.focus(); }, 90);
}
function confirmDeleteDecision(){
  if(!modalState || modalState.kind !== 'deleteDecision') return;
  const p = S.plans.find(x => x.id === modalState.planId);
  const fd = p ? findDecision(p, modalState.decId) : null;
  if(!p || !fd){ closeModalHard(); return; }
  lastDelete = { planId: p.id, planJson: JSON.stringify(p) };
  const b = fd.br, idx = fd.idx, dec = fd.dec;
  const prev = idx > 0 ? b.decisions[idx - 1] : null;
  const fallbackFork = prev ? prev.id : (b.forkDecisionId || '@goal');
  p.branches.forEach(x => { if(x.forkDecisionId === dec.id) x.forkDecisionId = fallbackFork; });
  p.findings = p.findings.filter(f => f.targetId !== dec.id);
  b.decisions.splice(idx, 1);
  let removedBranch = false;
  if(b.forkDecisionId && !b.decisions.length){
    removedBranch = true;
    p.branches = p.branches.filter(x => x.id !== b.id);
    p.findings = p.findings.filter(f => !(f.targetType === 'branch' && f.targetId === b.id));
    p.branches.forEach(x => { if(x.forkDecisionId === b.id) x.forkDecisionId = '@goal'; });
  }
  if(selection && selection.type === 'decision' && selection.id === dec.id){ selection = null; }
  if(ghostAi && ghostAi.planId === p.id) ghostAi = null;
  draft = null; closeModalHard();
  p.updatedAt = nowISO();
  commit();
  toast(removedBranch ? 'Decision deleted — its empty path went too.' : 'Decision deleted.', { act: 'undoDeleteDecision', label: 'Undo' });
  if(p !== plan() || true) reviewChangeAfterEdit(p, 'Decision “' + dec.title + '” was deleted from the plan.' + (removedBranch ? ' Its path had no other decisions and was removed too.' : '') + ' Paths that forked from it now fork from ' + (prev ? 'the previous step' : 'the goal') + '.');
}
function undoDeleteDecision(){
  if(!lastDelete) return;
  const k = S.plans.findIndex(x => x.id === lastDelete.planId);
  if(k < 0) return;
  S.plans[k] = JSON.parse(lastDelete.planJson);
  lastDelete = null; draft = null; selection = null;
  normalize(S); save();
  renderSidebarList(); renderTopbar(); renderStagePlan({ animate: false, keepScroll: true }); syncSelection(); renderInspector();
  toast('Decision restored.');
}
function askDeletePlan(){
  closePlanMenu();
  const p = plan(); if(!p) return;
  modalState = { kind: 'deletePlan', planId: p.id };
  renderModal(); $('#modalBackdrop').classList.add('open');
  setTimeout(() => { const el = $('#modalBackdrop [data-act="confirmDeletePlan"]'); if(el) el.focus(); }, 90);
}
function confirmDeletePlan(){
  if(!modalState || modalState.kind !== 'deletePlan') return;
  const id = modalState.planId; const p = S.plans.find(x => x.id === id);
  S.plans = S.plans.filter(x => x.id !== id);
  if(S.ui.planId === id) S.ui.planId = S.plans[0] ? S.plans[0].id : null;
  selection = null; draft = null;
  closeModalHard();
  save();
  renderSidebarList(); renderTopbar();
  if(S.ui.view === 'plan') renderStagePlan({ animate: true, scrollTop: 0 });
  else renderStageInbox({ keep: true });
  syncSelection(); renderInspector();
  toast(p ? ('“' + p.title + '” deleted.') : 'Plan deleted.');
}

/* ── modals ────────────────────────────── */
function openModal(kind){
  if(kind === 'newPlan') modalState = { kind: 'newPlan', title: '', need: '', limits: '' };
  else if(kind === 'settings') modalState = { kind: 'settings', key: '', model: S.settings.model || DEFAULT_MODEL, keep: !!S.settings.apiKey, cleared: false, status: null, testBusy: false, serverUrl: S.settings.serverUrl || '', serverBusy: false, serverStatus: null };
  else if(kind === 'session') modalState = { kind: 'session', tab: (NET.ok ? 'sessions' : 'paste'), text: '', lang: 'English', length: 'short', files: [], busy: false, error: '', scan: null, scanBusy: false, scanError: '', scanMeta: null, picked: null, selected: {}, manualOpen: false, sessionList: null, listBusy: false, sQuery: '' };
  else if(kind === 'reset') modalState = { kind: 'reset' };
  else if(kind === 'about') modalState = { kind: 'about' };
  else return;
  renderModal();
  $('#modalBackdrop').classList.add('open');
  setTimeout(() => { const el = $('#modalBackdrop [data-mf], #modalBackdrop [data-act="createPlan"]'); if(el) el.focus(); }, 90);
}
function closeModalHard(){
  modalState = null; pendingSession = null;
  $('#modalBackdrop').classList.remove('open');
}
function closeModal(){
  if(modalState && modalState.kind === 'settings' && pendingSession){
    modalState = pendingSession; pendingSession = null; renderModal(); return;
  }
  closeModalHard();
}
function selectOptions(list, current){
  return list.map(o => '<option value="' + esc(o.value) + '"' + (o.value === current ? ' selected' : '') + '>' + esc(o.label) + '</option>').join('');
}
function renderModal(){
  if(!modalState) return;
  const k = modalState.kind; let html = '';
  if(k === 'newPlan'){
    html = '<div class="modal" role="dialog" aria-modal="true" aria-label="New plan">' +
      '<button class="icon-btn modal-x" data-act="closeModal" aria-label="Close">' + ic('x') + '</button>' +
      '<div class="m-eyebrow">' + ic('sparkle') + '<span>New plan</span></div>' +
      '<h2>Start a living plan.</h2>' +
      '<p class="lead">The goal, and the limits you will not cross. Choices come after.</p>' +
      '<div class="field"><label>Plan name</label><input class="input" data-mf="title" value="' + esc(modalState.title) + '" placeholder="e.g. AI bots for small businesses" autocomplete="off"></div>' +
      '<div class="field"><label>The goal, in plain words</label><textarea class="input" data-mf="need" rows="3" placeholder="e.g. Sell digital products for passive income — starting with simple AI bots.">' + esc(modalState.need) + '</textarea></div>' +
      '<div class="field"><label>Limits <span class="opt">one per line · optional</span></label><textarea class="input" data-mf="limits" rows="3" placeholder="e.g. €300 to start&#10;About 1 hour a day&#10;No custom client work">' + esc(modalState.limits) + '</textarea></div>' +
      (S.plans.filter(x => !x.master).length ? '<div class="field"><label>Link existing plans <span class="opt">optional — a plan that gathers others is a master plan</span></label><div class="memberpick">' + S.plans.filter(x => !x.master).map(x => '<label class="mchk"><input type="checkbox" data-mf="member" value="' + x.id + '"><span>' + esc(x.title) + '</span></label>').join('') + '</div><div class="hintline">Ticked plans appear around this plan\'s goal; editing anything here edits that plan.</div></div>' : '') +
      '<div class="m-foot"><button class="btn" data-act="closeModal">Cancel</button><button class="btn primary" data-act="createPlan">Create plan</button></div>' +
    '</div>';
  } else if(k === 'settings'){
    const st = modalState;
    const placeholder = st.keep ? '•••••••• saved — paste a new key to replace' : 'sk-...';
    const status = st.status ? ('<span id="settingsStatus" class="' + (st.status.ok ? 'ok' : '') + '">' + esc(st.status.msg) + '</span>') : '<span id="settingsStatus"></span>';
    const srvLine = st.serverStatus
      ? '<span class="' + (st.serverStatus.ok ? 'ok' : '') + '">' + esc(st.serverStatus.msg) + '</span>'
      : (NET.ok ? 'Connected to ' + esc(NET.base) + (NET.ai ? ' — AI ready.' : ' — no DeepSeek key on the server.') : 'Not connected — plans stay in this browser.');
    html = '<div class="modal" role="dialog" aria-modal="true" aria-label="Settings">' +
      '<button class="icon-btn modal-x" data-act="closeModal" aria-label="Close">' + ic('x') + '</button>' +
      '<div class="m-eyebrow">' + ic('sparkle') + '<span>Settings</span></div>' +
      '<h2>Server &amp; AI</h2>' +
      '<p class="lead">' + (NET.ok
        ? 'Connected to your Living Plans server. The Challenger and session drafts run there — no key is needed in this browser.'
        : 'Without a server, the Challenger and drafts call DeepSeek directly from this browser. Your key stays here and is sent only to api.deepseek.com.') + '</p>' +
      '<div class="field"><label>Living Plans server <span class="opt">optional</span></label>' +
        '<div class="formrow"><input class="input" data-mf="serverUrl" value="' + esc(st.serverUrl || '') + '" placeholder="http://100.127.94.46:8790" autocomplete="off" spellcheck="false">' +
        '<button class="btn sm" data-act="connectServer"' + (st.serverBusy ? ' disabled' : '') + '>' + (st.serverBusy ? 'Checking…' : 'Connect') + '</button>' +
        (NET.ok && S.settings.serverUrl ? '<button class="btn sm" data-act="disconnectServer">Disconnect</button>' : '') + '</div>' +
        '<div class="hintline" id="serverStatusLine">' + srvLine + '</div>' +
      '</div>' +
      '<div class="field"><label>DeepSeek API key <span class="opt">when no server is connected</span></label>' +
        '<div class="formrow"><input class="input" type="password" data-mf="key" value="' + esc(st.key) + '" placeholder="' + esc(placeholder) + '" autocomplete="off" spellcheck="false">' +
        (st.keep ? '<button class="btn sm" data-act="clearKey">Remove</button>' : '') + '</div>' +
        '<div class="hintline">' + (st.keep ? 'A key is saved in this browser.' : (st.cleared ? 'The saved key will be removed when you save.' : 'No key saved yet.')) + '</div>' +
      '</div>' +
      '<div class="field"><label>Model <span class="opt">for both paths</span></label><select class="input" data-mf="model">' + selectOptions(MODELS.map(m => ({ value: m.id, label: m.label })), st.model) + '</select></div>' +
      '<div class="seterr" id="settingsStatusWrap">' + status + '</div>' +
      '<div class="m-foot"><div class="foot-left"><button class="btn" data-act="testKey" id="testKeyBtn"' + (st.testBusy ? ' disabled' : '') + '>' + (st.testBusy ? 'Testing…' : 'Test key') + '</button></div><button class="btn" data-act="closeModal">Cancel</button><button class="btn primary" data-act="saveSettings">Save</button></div>' +
    '</div>';
  } else if(k === 'session'){
    html = sessionModalHTML(modalState);
  } else if(k === 'reset'){
    html = '<div class="modal" role="dialog" aria-modal="true" aria-label="Restore example plans">' +
      '<button class="icon-btn modal-x" data-act="closeModal" aria-label="Close">' + ic('x') + '</button>' +
      '<div class="m-eyebrow">' + ic('sparkle') + '<span>Example plans</span></div>' +
      '<h2>Restore the example plans?</h2>' +
      '<p class="lead">This replaces your plans with the six example plans. Your AI and server settings stay as they are.</p>' +
      '<div class="m-foot"><button class="btn" data-act="closeModal">Cancel</button><button class="btn primary" data-act="confirmReset">Restore examples</button></div>' +
    '</div>';
  } else if(k === 'about'){
    html = '<div class="modal" role="dialog" aria-modal="true" aria-label="About">' +
      '<button class="icon-btn modal-x" data-act="closeModal" aria-label="Close">' + ic('x') + '</button>' +
      '<div class="m-eyebrow">' + ic('sparkle') + '<span>Living Plans</span></div>' +
      '<h2>One goal. Every choice. Nothing lost.</h2>' +
      '<div class="about">' +
        '<p><b>What this is.</b> A goal at the top, the choices you made down the middle, the options you ignored on each card, and every closed path with its reason. The Challenger flags only what could change a choice.</p>' +
        '<p><b>What runs where.</b> Served by your Living Plans server, plans, sessions and AI live on the VPS — the same plans from every device. Opened as a single file, plans stay in this browser and your DeepSeek key, set in Settings, is called directly from this page.</p>' +
        '<p><b>Demo data.</b> The six example plans are samples. Restore them any time from the menu.</p>' +
      '</div>' +
      '<div class="m-foot"><button class="btn" data-act="exportPlans">Export JSON</button><button class="btn primary" data-act="closeModal">Close</button></div>' +
    '</div>';
  } else if(k === 'deleteDecision'){
    const p = S.plans.find(x => x.id === modalState.planId);
    const fd = p ? findDecision(p, modalState.decId) : null;
    const dec = fd ? fd.dec : null;
    const br = fd ? fd.br : null;
    const others = br ? br.decisions.length - 1 : 0;
    const forked = p && dec ? p.branches.filter(x => x.forkDecisionId === dec.id).length : 0;
    let note = 'The decision and its findings are removed.';
    if(others > 0) note += ' The decisions after it stay and move up one step.';
    if(forked > 0) note += ' ' + forked + ' path' + (forked === 1 ? '' : 's') + ' that forked from it now fork from ' + (fd.idx > 0 ? 'the previous step.' : 'the goal.');
    if(br && br.forkDecisionId && others === 0) note += ' It is the only decision on its path, so the path goes too.';
    html = '<div class="modal" role="dialog" aria-modal="true" aria-label="Delete decision">' +
      '<button class="icon-btn modal-x" data-act="closeModal" aria-label="Close">' + ic('x') + '</button>' +
      '<div class="m-eyebrow">' + ic('trash') + '<span>Delete decision</span></div>' +
      '<h2>Delete “' + esc(dec ? dec.title : 'this decision') + '”?</h2>' +
      '<p class="lead">' + esc(note) + ' You can undo right after.</p>' +
      '<div class="m-foot"><button class="btn" data-act="closeModal">Cancel</button><button class="btn danger" data-act="confirmDeleteDecision">Delete decision</button></div>' +
    '</div>';
  } else if(k === 'deletePlan'){
    const p = S.plans.find(x => x.id === modalState.planId);
    html = '<div class="modal" role="dialog" aria-modal="true" aria-label="Delete plan">' +
      '<button class="icon-btn modal-x" data-act="closeModal" aria-label="Close">' + ic('x') + '</button>' +
      '<div class="m-eyebrow">' + ic('sparkle') + '<span>Delete plan</span></div>' +
      '<h2>Delete “' + esc(p ? p.title : 'this plan') + '”?</h2>' +
      '<p class="lead">This removes the plan and its whole tree from this browser. Export first if you want a copy.</p>' +
      '<div class="m-foot"><button class="btn" data-act="closeModal">Cancel</button><button class="btn danger" data-act="confirmDeletePlan">Delete plan</button></div>' +
    '</div>';
  }
  $('#modalBackdrop').innerHTML = html;
}
function createPlan(){
  if(!modalState || modalState.kind !== 'newPlan') return;
  const title = clean(modalState.title, 90), need = clean(modalState.need, 320);
  if(!title){ toast('Give the plan a name.'); const el = $('#modalBackdrop [data-mf="title"]'); if(el) el.focus(); return; }
  if(!need){ toast('Write the goal in one sentence.'); const el = $('#modalBackdrop [data-mf="need"]'); if(el) el.focus(); return; }
  const limits = modalState.limits.split('\n').map(s => clean(s, 100)).filter(Boolean).map(t => ({ id: uid('l'), text: t }));
  const members = (modalState.kind === 'newPlan' ? $$('#modalBackdrop [data-mf="member"]:checked') : []).map(el => el.value).filter(id => S.plans.some(x => x.id === id));
  const isMaster = members.length > 0;
  const p = {
    id: uid('p'), title: title,
    intent: { need: need, limits: limits, createdAt: nowISO(), updatedAt: nowISO(), recheckBy: null },
    createdAt: nowISO(), updatedAt: nowISO(), lastCheckedAt: null,
    branches: [{ id: 'main', name: 'Main path', forkDecisionId: null, status: 'active', closedReason: null, closedAt: null, reopenedAt: null, decisions: [] }],
    findings: [], master: isMaster, members: members, pins: {}
  };
  S.plans.unshift(p);
  S.ui.view = 'plan'; S.ui.planId = p.id; S.ui.planView = 'map'; mapZoomPlan = ''; selection = null; draft = null;
  save(); closeModalHard();
  renderSidebarList(); renderTopbar(); renderStagePlan({ animate: true, scrollTop: 0 }); syncSelection(); renderInspector();
  toast(isMaster ? 'Master plan created — edit anything here, it changes that plan.' : 'Plan created — add its first decision.');
  if(!isMaster) startAddDecision('main');
}
function confirmReset(){
  const st = S.settings;
  S = seed(); normalize(S); S.settings = st; save();
  selection = null; draft = null; checking = false;
  closeModalHard(); closeSheet(); closeMenu(); closePlanMenu(); closeSidebar();
  const s = $('#search'); if(s) s.value = '';
  renderSidebarList(); renderTopbar(); renderStagePlan({ animate: true, scrollTop: 0 }); syncSelection(); renderInspector(); syncHash();
  toast('Example plans restored.');
}
function exportPlans(){
  closeMenu(); closePlanMenu();
  const data = { app: 'living-plans', version: 4, exportedAt: nowISO(), plans: S.plans };
  try{
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    const url = URL.createObjectURL(blob);
    a.href = url; a.download = 'living-plans.json';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1200);
    toast('Exported living-plans.json');
  }catch(e){ toast('Export is blocked here — open the page in a browser.'); }
}

/* ── settings actions ──────────────────── */
function setSettingsStatus(msg, ok, busy){
  if(modalState && modalState.kind === 'settings'){
    modalState.status = msg ? { msg: msg, ok: !!ok } : null;
    modalState.testBusy = !!busy;
  }
  const w = $('#settingsStatusWrap');
  if(w) w.innerHTML = msg ? '<span id="settingsStatus" class="' + (ok ? 'ok' : '') + '">' + esc(msg) + '</span>' : '<span id="settingsStatus"></span>';
  const b = $('#testKeyBtn');
  if(b){ b.disabled = !!busy; b.textContent = busy ? 'Testing…' : 'Test key'; }
}
function clearKey(){
  if(!modalState || modalState.kind !== 'settings') return;
  modalState.cleared = true; modalState.keep = false; modalState.key = '';
  modalState.status = null; modalState.testBusy = false;
  renderModal();
}
async function testKey(){
  if(!modalState || modalState.kind !== 'settings' || modalState.testBusy) return;
  const candidate = modalState.key.trim() || (modalState.cleared ? '' : (S.settings.apiKey || ''));
  if(!candidate){ setSettingsStatus('Enter a key first, or save one.', false, false); return; }
  setSettingsStatus('Testing…', false, true);
  try{
    await aiChat([{ role: 'user', content: 'Reply with the single word: ok' }], { key: candidate, model: modalState.model, json: false, temperature: 0, max_tokens: 5, timeout: 25000 });
    setSettingsStatus('Key works — DeepSeek answered.', true, false);
  }catch(err){
    setSettingsStatus('Key test failed: ' + String((err && err.message) || 'unknown error').slice(0, 120), false, false);
  }
}
function saveSettings(){
  if(!modalState || modalState.kind !== 'settings') return;
  const model = MODELS.some(m => m.id === modalState.model) ? modalState.model : DEFAULT_MODEL;
  let key = S.settings.apiKey || '';
  if(modalState.cleared) key = '';
  else if(modalState.key.trim()) key = modalState.key.trim();
  const serverUrl = (modalState.serverUrl || '').trim().replace(/\/+$/, '');
  S.settings = { apiKey: key, model: model, serverUrl: serverUrl };
  saveLocal();
  if(pendingSession){ modalState = pendingSession; pendingSession = null; renderModal(); toast('Settings saved.'); return; }
  closeModalHard();
  toast('Settings saved.' + (NET.ok ? ' Connected to your server.' : (key ? ' AI key saved in this browser.' : '')));
}
async function connectServer(){
  if(!modalState || modalState.kind !== 'settings' || modalState.serverBusy) return;
  let url = (modalState.serverUrl || '').trim().replace(/\/+$/, '');
  if(!url && (location.protocol === 'http:' || location.protocol === 'https:')) url = location.origin;
  if(!url){ modalState.serverStatus = { ok: false, msg: 'Enter a server URL, e.g. http://100.127.94.46:8790' }; renderModal(); return; }
  modalState.serverBusy = true; modalState.serverStatus = { ok: true, msg: 'Checking ' + url + '…' }; renderModal();
  const h = await probeServer(url);
  modalState.serverBusy = false;
  if(!h){
    modalState.serverStatus = { ok: false, msg: 'No Living Plans server answered at that address.' };
    renderModal(); return;
  }
  S.settings.serverUrl = url; saveLocal();
  NET = { ok: true, base: url, ai: !!h.ai, model: h.model || '', version: h.version || '', error: '' };
  SYNC.last = {}; SYNC.dirty = false;
  await pullServerPlans();
  startPolling();
  modalState.serverStatus = { ok: true, msg: 'Connected — ' + (h.plans || 0) + ' plan' + ((h.plans || 0) === 1 ? '' : 's') + ', AI ' + (h.ai ? 'ready.' : 'has no DeepSeek key.') };
  syncServerFooter(); rerenderAll(); renderModal();
  toast('Connected to your Living Plans server.');
}
function disconnectServer(){
  if(location.origin === NET.base && location.protocol.indexOf('http') === 0){
    toast('This page is served by the server — disconnect only works on a saved server URL.');
    return;
  }
  S.settings.serverUrl = ''; saveLocal();
  NET = { ok: false, base: '', ai: false, model: '', version: '', error: '' };
  SYNC.last = {}; SYNC.dirty = false;
  if(modalState && modalState.kind === 'settings'){ modalState.serverUrl = ''; modalState.serverStatus = { ok: true, msg: 'Disconnected — plans stay in this browser.' }; renderModal(); }
  syncServerFooter(); rerenderAll();
  toast('Disconnected from the server.');
}

/* ── session → plan ────────────────────── */
function openSessionModal(){
  closeSidebar(); closeMenu();
  pendingSession = null;
  openModal('session');
  if(modalState && modalState.kind === 'session' && modalState.tab === 'sessions' && !modalState.scan && !modalState.scanBusy) loadScan(false);
}
function setSessionBusy(b){
  if(modalState && modalState.kind === 'session') modalState.busy = !!b;
  const btn = $('#draftBtn');
  if(btn){
    btn.disabled = !!b;
    btn.textContent = b ? (modalState && modalState.tab === 'sessions' ? 'Reading the sessions…' : 'Reading the session…') : 'Draft the plan';
  }
}
function setSessionError(msg){
  if(modalState && modalState.kind === 'session') modalState.error = msg || '';
  const el = $('#sessionError'); if(el) el.textContent = msg || '';
}
function updateSessionFilesLabel(){
  const lbl = $('#sessionFilesLabel'); if(!lbl || !modalState) return;
  const files = modalState.files || [];
  lbl.textContent = files.length ? (files.length + ' file' + (files.length === 1 ? '' : 's') + ' added') : 'or add .txt, .md, .json or .jsonl files';
}
function pickedSessionIds(){
  const st = modalState; if(!st) return [];
  if(st.picked && st.picked.type === 'topic' && st.scan) return ((st.scan.topics[st.picked.ix] || {}).sessions || []).slice();
  if(st.picked && st.picked.type === 'manual') return Object.keys(st.selected || {}).filter(id => st.selected[id]);
  return [];
}
function sessionTab(tab){
  if(!modalState || modalState.kind !== 'session') return;
  modalState.tab = tab === 'paste' ? 'paste' : 'sessions'; modalState.error = '';
  renderModal();
  if(modalState.tab === 'sessions' && !modalState.scan && !modalState.scanBusy) loadScan(false);
  if(modalState.tab === 'sessions' && modalState.manualOpen && !modalState.sessionList) loadSessions();
}
async function loadScan(refresh){
  if(!modalState || modalState.kind !== 'session') return;
  const st = modalState;
  if(refresh){
    if(st.scanBusy) return;
    st.scanBusy = true; st.scanError = ''; renderModal();
    try{
      const res = await apiCall('/api/sessions/scan', { refresh: true }, { timeout: 330000 });
      st.scanBusy = false;
      st.scan = { topics: Array.isArray(res.topics) ? res.topics : [], scannedAt: res.scannedAt || null, sessionCount: res.sessionCount || 0, cached: false };
      st.scanMeta = { sessionCount: res.sessionCount || 0 };
      if(res.error) st.scanError = String(res.error);
      if(st.scan.topics.length && !(st.picked && st.picked.type === 'manual')) st.picked = { type: 'topic', ix: 0 };
      if(st.picked && st.picked.type === 'topic' && st.picked.ix >= st.scan.topics.length) st.picked = st.scan.topics.length ? { type: 'topic', ix: 0 } : null;
    }catch(err){
      st.scanBusy = false;
      st.scanError = String((err && err.message) || 'The scan failed.').slice(0, 200);
    }
    if(modalState === st) renderModal();
    return;
  }
  try{
    const res = await apiCall('/api/sessions/scan', { refresh: false }, { timeout: 20000 });
    if(modalState !== st) return;
    st.scanMeta = { sessionCount: res.sessionCount || 0 };
    st.scan = { topics: Array.isArray(res.topics) ? res.topics : [], scannedAt: res.scannedAt || null, sessionCount: res.sessionCount || 0, cached: !!res.cached };
    if(res.error && !st.scan.topics.length) st.scanError = String(res.error);
    if(st.scan.topics.length && !st.picked) st.picked = { type: 'topic', ix: 0 };
    renderModal();
  }catch(err){
    if(modalState === st){ st.scanMeta = { sessionCount: 0 }; st.scanError = String((err && err.message) || ''); renderModal(); }
  }
}
function pickTopic(ix){
  if(!modalState || modalState.kind !== 'session' || !modalState.scan) return;
  modalState.picked = { type: 'topic', ix: ix };
  renderModal();
}
function openManual(){
  if(!modalState || modalState.kind !== 'session') return;
  modalState.manualOpen = true;
  renderModal();
  if(!modalState.sessionList && !modalState.listBusy) loadSessions();
  setTimeout(() => { const el = $('#sessionSearch'); if(el) el.focus(); }, 60);
}
async function loadSessions(){
  if(!modalState || modalState.kind !== 'session' || modalState.listBusy) return;
  const st = modalState;
  st.listBusy = true; renderModal();
  try{
    const res = await apiCall('/api/sessions/list', { query: st.sQuery || '', limit: 80 }, { timeout: 30000 });
    st.sessionList = Array.isArray(res.sessions) ? res.sessions : [];
  }catch(err){
    st.sessionList = [];
    st.error = String((err && err.message) || 'Could not load sessions.');
  }
  st.listBusy = false;
  if(modalState === st) renderModal();
}
function toggleSession(id){
  if(!modalState || modalState.kind !== 'session') return;
  const st = modalState;
  st.selected = st.selected || {};
  if(st.selected[id]) delete st.selected[id]; else st.selected[id] = true;
  const any = Object.keys(st.selected).some(k => st.selected[k]);
  st.picked = any ? { type: 'manual' } : null;
  renderModal();
}
async function draftFromSessions(){
  if(!modalState || modalState.kind !== 'session' || modalState.busy) return;
  const st = modalState;
  const ids = pickedSessionIds();
  if(!ids.length){ st.error = 'Pick a group or choose at least one session.'; renderModal(); return; }
  st.error = ''; setSessionBusy(true);
  try{
    const res = await apiCall('/api/ai/draft', { sessionIds: ids }, { timeout: 260000 });
    adoptNewPlan(res.plan);
  }catch(err){
    setSessionBusy(false);
    setSessionError(String((err && err.message) || 'Could not draft the plan.').slice(0, 200));
  }
}
async function draftFromSession(){
  if(!modalState || modalState.kind !== 'session' || modalState.busy) return;
  const st = modalState;
  const raw = (st.text || '').trim();
  if(raw.length < 40){ setSessionError('Paste a session or add a file first.'); return; }
  if(!NET.ok && !S.settings.apiKey){ setSessionError('Add your DeepSeek key in Settings first.'); return; }
  setSessionError(''); setSessionBusy(true);
  try{
    let np;
    if(NET.ok){
      const res = await apiCall('/api/ai/draft-text', { text: raw }, { timeout: 260000 });
      np = res.plan;
    } else {
      const compact = compactSessionText(raw);
      const trimmed = trimSession(compact, SESSION_MAX);
      const sys = [
        'You turn raw session transcripts into a "Living Plan": one goal plus a tree of the owner\'s choices.',
        'Write in English, in plain everyday words the owner will still recognise a month from now.',
        'THE OWNER IS THE POINT OF VIEW. Record what the OWNER wants, decides, rejects and assumes — in their own terms. The assistant is only context: keep its suggestions only where the owner accepted or acted on them. Never put the assistant\'s own ideas, tool runs, file names, commands or code details into the plan unless the owner adopted them.',
        'Put yourself in the owner\'s place: a month later they should nod at every line — nothing they would not understand or never said. Deduce where they are heading.',
        'ONE FLAT LIST OF DECISIONS. Do NOT choose a "main path" yourself: list every choice the owner made in time order, with "after": 0 when it does not depend on an earlier choice (the normal case — most choices are independent and run in parallel), or the 1-based number of the earlier decision it truly depends on. A real dependency means the later choice could not have been made, or makes no sense, without the earlier CHOICE — not merely without the product existing. Two features, fixes or aspects of the same product are SIBLINGS (both "after": 0, or both forked at the step where that work started), never a chain. Merely being later in time, on the same topic or part of the same project is NOT a dependency — write 0. Self-check: could this decision have been made even if the earlier decision had gone differently? If yes → 0. Do NOT force either way: a real plan mixes short real chains (e.g. "Rent the shop" after "Choose the location") with many parallel choices; zero chains is fine when nothing truly depends. Naming the app, choosing a host, buying a domain, publishing, opening an account, a feature or a fix are never dependencies on another choice (write 0). Never chain by topic.',
        'Shape of the JSON:',
        '- "title": plan name, max 6 words, as the owner would say it.',
        '- "goal": one sentence from the owner\'s point of view. Max 160 characters.',
        '- "limits": 0 to 5 hard limits the owner stated or clearly showed. Never turn a decision into a limit.',
        '- "decisions": every choice the owner made, in time order — no cap (3, 12 or 20; do not pad). Each: "title" (2–7 words, verb-first when an action, max 60 chars), "why" (one plain sentence in the owner\'s terms, max 90 chars), "detail" (optional, max 320 chars), "assumptions" (0–4), "notChosen" (0–4 rejected options {"text": max 50, "why": max 80}), "after" (0, or the 1-based number of the earlier decision it truly depends on).',
        '- "branches": 0 to 6 DROPPED routes (not independent decisions — those go in "decisions"): alternatives the owner tried and dropped, AND routes the sessions show were silently abandoned. Each: "name" (max 40), "forkAfter" (1-based number of the decision it split from, 0 for the goal), "status": "closed" with "closedReason" (max 160: the owner\'s reason in their words, OR — when you deduced the drop yourself — a plain observation of what happened and when, e.g. "Asked about X on 14 Nov, then dropped it; work moved to Y. No reason was given."), "inferred" (true ONLY when you deduced the drop; false or omitted when the owner said why), "decisions" (1–3, same shape without "after").',
        'READ BETWEEN THE LINES — ABANDONED ROUTES. Owners rarely say "I gave up on X". Look for a thread the owner asked about, tried or leaned toward and then never came back to: they asked about a framework, a price, a supplier or a route, then the work continued on something else; an option stops appearing; a question stays unanswered while another route is pursued. When the sessions show that clearly, record it as a closed branch with "inferred": true and the observation as the reason. Never invent a drop — only when the sessions visibly show it.',
        'READ FOR WHAT WAS NEVER SAID — abandoned routes. Scan the transcript for an option the owner looked into or asked about (a host, a tool, a price, a supplier, a route) that then disappears without a stated reason while the owner moves on. Add it as a closed branch with "inferred": true and the observed drop as the reason, e.g. owner asks about Cloudflare Pages, then puts it on GitHub Pages and never mentions Cloudflare again → {name:"Host on Cloudflare Pages", forkAfter:0, status:"closed", inferred:true, closedReason:"Asked about Cloudflare Pages on 10 Nov, then chose GitHub Pages the same day and never came back to it. No reason was given."}. Never invent a drop, never mark a stated reason as inferred.',
        'SUPERSEDED CHOICES: when a later decision replaces an earlier one, keep only the final choice and put the replaced one in its "notChosen". Drop temporary debugging and old states.',
        'BANNED WORD: never write the word "calm" (or "calmly") anywhere.',
        'Leave "branches" empty when the owner dropped no route.',
        'If the transcript has no clear choice, still return the best goal and at least one decision the owner actually took.',
        'Reply with JSON only.'
      ].join('\n');
      const usr = 'Extract the Living Plan from these session(s):\n<<<SESSION\n' + trimmed + '\nSESSION>>>';
      const out = await aiChat([{ role: 'system', content: sys }, { role: 'user', content: usr }], { json: true, temperature: 0.4, max_tokens: 6000, timeout: 180000 });
      np = buildPlanFromAI(out);
    }
    adoptNewPlan(np);
  }catch(err){
    setSessionBusy(false);
    setSessionError(String((err && err.message) || 'Could not draft the plan.').slice(0, 180));
  }
}
function sessionModalHTML(st){
  const server = NET.ok;
  const useServer = server && st.tab === 'sessions';
  const tabs = server ? '<div class="tabs">' +
      '<button class="tab' + (st.tab === 'sessions' ? ' on' : '') + '" data-act="sessionTab" data-tab="sessions">' + ic('sparkle') + ' From your sessions</button>' +
      '<button class="tab' + (st.tab === 'paste' ? ' on' : '') + '" data-act="sessionTab" data-tab="paste">Paste text</button>' +
    '</div>' : '';
  let body = '';
  if(useServer){
    const topics = st.scan ? (st.scan.topics || []) : [];
    const meta = st.scanMeta || {};
    const nSess = (st.scan && st.scan.sessionCount) || meta.sessionCount || 0;
    let scanHTML = '';
    if(st.scanBusy){
      scanHTML = '<div class="scan-card running">' +
        '<div class="scan-orb">' + ic('sparkle') + '</div>' +
        '<div class="scan-body"><div class="scan-t">Deep scan in progress…</div>' +
        '<div class="scan-s">Reading ' + (nSess || 'all') + ' sessions at high reasoning — looking for topics you came back to, even across sessions. Usually 20–90 seconds.</div></div>' +
      '</div>';
    } else if(topics.length){
      const metaBits = [];
      if(st.scan && st.scan.scannedAt) metaBits.push('Scanned ' + fmtDate(st.scan.scannedAt));
      if(nSess) metaBits.push(nSess + ' sessions read');
      scanHTML = '<div class="scan-head"><div><div class="scan-lbl">' + ic('sparkle') + ' Suggested topics</div>' +
          '<div class="scan-sub">' + metaBits.join(' · ') + '</div></div>' +
          '<button class="linkbtn" data-act="scanSessions">Scan again</button></div>' +
        '<div class="topics">' + topics.map((tp, i) => {
          const picked = st.picked && st.picked.type === 'topic' && st.picked.ix === i;
          const ns = (tp.sessions || []).length;
          return '<button class="topic' + (picked ? ' picked' : '') + '" data-act="pickTopic" data-ix="' + i + '">' +
            '<span class="cc-radio"></span>' +
            '<span class="cc-body">' +
              '<span class="cc-head"><span class="cc-title">' + esc(tp.title) + '</span><span class="cc-conf ' + esc(tp.confidence || 'medium') + '">' + esc(tp.confidence || 'medium') + '</span></span>' +
              (tp.why ? '<span class="cc-why">' + esc(tp.why) + '</span>' : '') +
              '<span class="tp-ev">' + ns + ' session' + (ns === 1 ? '' : 's') + ' · ' + (tp.messageCount || 0) + ' messages' + (tp.span ? ' · ' + esc(tp.span) : '') + '</span>' +
              '<span class="cc-sess">' + (tp.sessionTitles || []).map(x => '“' + esc(x) + '”').join(' · ') + '</span>' +
              ((tp.decisionsHint && tp.decisionsHint.length) ? '<span class="tp-hints">' + tp.decisionsHint.map(h => '<span class="tp-hint">' + esc(h) + '</span>').join('') + '</span>' : '') +
            '</span></button>';
        }).join('') + '</div>' +
        '<div class="scan-foot"><span class="hintline">A topic can span several sessions, or one long session. Pick one, then draft.</span></div>';
    } else {
      scanHTML = '<div class="scan-card">' +
        '<div class="scan-orb">' + ic('sparkle') + '</div>' +
        '<div class="scan-body"><div class="scan-t">Find the topics worth a plan.</div>' +
        '<div class="scan-s">DeepSeek reads all ' + (nSess ? nSess : 'of your') + ' sessions with high reasoning and suggests topics you talked about more than once — even when they are scattered across different sessions.</div>' +
        '<button class="btn primary scan-btn" data-act="scanSessions">' + ic('sparkle') + ' Scan all sessions</button></div>' +
      '</div>';
    }
    const scanErr = st.scanError && !st.scanBusy && !topics.length ? '<div class="notice"><span>' + esc(st.scanError) + '</span></div>' : '';
    let man;
    if(st.manualOpen){
      const list = st.sessionList || [];
      man = '<div class="manual">' +
        '<div class="manual-bar"><input class="input" id="sessionSearch" data-mf="sQuery" value="' + esc(st.sQuery || '') + '" placeholder="Filter sessions by name" autocomplete="off"><button class="btn sm" data-act="loadSessions" data-refresh="1">Search</button></div>' +
        (st.listBusy && !list.length ? '<div class="skeleton"><div class="sk"></div><div class="sk"></div></div>' :
          (list.length ? '<div class="session-list">' + list.map(s => {
            const on = !!st.selected[s.id];
            return '<button class="session-row' + (on ? ' on' : '') + '" data-act="toggleSession" data-id="' + esc(s.id) + '">' +
              '<span class="scheck">' + (on ? '✓' : '') + '</span>' +
              '<span class="sbody"><span class="stitle">' + esc(s.title) + '</span>' +
              '<span class="smeta">' + fmtDate(s.lastActivityAt || s.startedAt) + ' · ' + s.messageCount + ' messages' + (s.snippet ? ' · “' + esc(s.snippet.slice(0, 70)) + '…”' : '') + '</span></span></button>';
          }).join('') + '</div>' : '<p class="quiet">No sessions match.</p>')) +
      '</div>';
    } else {
      man = '<button class="linkbtn" data-act="openManual">Or pick sessions yourself →</button>';
    }
    body = '<div class="scan-wrap">' + scanHTML + scanErr + '</div>' +
      '<div class="manual-wrap">' + man + '</div>' +
      '<div class="seterr" id="sessionError">' + esc(st.error || '') + '</div>';
  } else {
    const noKey = !server && !S.settings.apiKey;
    const filesLabel = st.files.length ? (st.files.length + ' file' + (st.files.length === 1 ? '' : 's') + ' added') : 'or add .txt, .md, .json or .jsonl files';
    body = (noKey ? '<div class="notice"><span>Add a DeepSeek key first — it takes a few seconds.</span><button class="linkbtn" data-act="openSettingsFromSession">Open settings</button></div>' : '') +
      '<div class="field"><label>Session text</label><textarea class="input mono" id="sessionText" data-mf="text" rows="9" placeholder="Paste a session here — or add a file below.">' + esc(st.text) + '</textarea>' +
        '<div class="file-row"><button class="btn sm" data-act="pickSessionFiles">Add files…</button><span class="hintline" id="sessionFilesLabel">' + esc(filesLabel) + '</span></div>' +
      '</div>' +
      '<div class="seterr" id="sessionError">' + esc(st.error || '') + '</div>';
  }
  const n = useServer ? pickedSessionIds().length : 0;
  const canDraft = useServer ? n > 0 : true;
  const btnLabel = st.busy ? (useServer ? 'Reading the sessions…' : 'Reading the session…') : (useServer && n > 0 ? 'Draft the plan · ' + n + ' session' + (n === 1 ? '' : 's') : 'Draft the plan');
  return '<div class="modal wide" role="dialog" aria-modal="true" aria-label="Draft from sessions">' +
    '<button class="icon-btn modal-x" data-act="closeModal" aria-label="Close">' + ic('x') + '</button>' +
    '<div class="m-eyebrow">' + ic('sparkle') + '<span>From your sessions</span></div>' +
    '<h2>Turn sessions into a plan.</h2>' +
    '<p class="lead">' + (server
      ? 'DeepSeek scans everything you talked about and suggests the topics worth a plan — one session or several.'
      : 'Paste one or more Hermes sessions. The Challenger finds the goal, the choices, what you ignored, and the paths you closed.') + '</p>' +
    tabs + body +
    '<div class="m-foot"><button class="btn" data-act="closeModal">Cancel</button><button class="btn primary" id="draftBtn" data-act="' + (useServer ? 'draftFromSessions' : 'draftFromSession') + '"' + (st.busy || !canDraft ? ' disabled' : '') + '>' + esc(btnLabel) + '</button></div>' +
  '</div>';
}

function buildPlanFromAI(o){
  o = (o && typeof o === 'object') ? o : {};
  const dateISO = nowISO();
  const mk = (raw) => {
    raw = (raw && typeof raw === 'object') ? raw : {};
    const title = clean(raw.title, 70);
    if(!title) return null;
    const ass = (Array.isArray(raw.assumptions) ? raw.assumptions : []).map(x => clean(typeof x === 'string' ? x : (x && x.text), 120)).filter(Boolean).slice(0, 4).map(x => ({ id: uid('a'), text: x, checkedAt: null, recheckBy: null }));
    const nc = (Array.isArray(raw.notChosen) ? raw.notChosen : []).map(x => {
      if(typeof x === 'string') return { text: clean(x, 60), why: '' };
      return { text: clean(x && x.text, 60), why: clean(x && x.why, 90) };
    }).filter(n => n.text).slice(0, 4);
    return { id: uid('d'), title: title, date: dateISO, why: clean(raw.why, 180), detail: clean(raw.detail, 500), assumptions: ass, notChosen: nc };
  };
  const rawList = (Array.isArray(o.decisions) ? o.decisions : []).slice(0, 24);
  const items = []; const posToItem = {};
  rawList.forEach((raw, k) => {
    if(!raw || typeof raw !== 'object') return;
    const d = mk(raw); if(!d) return;
    const aft = parseInt(raw.after != null ? raw.after : (raw.dependsOn != null ? raw.dependsOn : 0), 10) || 0;
    posToItem[k + 1] = items.length;
    items.push({ d: d, aft: aft, pos: k + 1 });
  });
  if(!items.length) throw new Error('The session did not contain a clear plan. Try a longer session.');
  const n = items.length;
  const parent = new Array(n).fill(-1);
  items.forEach((it, i) => {
    if(it.aft > 0 && it.aft !== it.pos){ const j = posToItem[it.aft]; if(j != null && j < i) parent[i] = j; }
  });
  const children = Array.from({ length: n }, () => []);
  for(let i = 0; i < n; i++) if(parent[i] >= 0) children[parent[i]].push(i);
  const depth = new Array(n).fill(1);
  for(let i = n - 1; i >= 0; i--) if(children[i].length) depth[i] = 1 + Math.max.apply(null, children[i].map(c => depth[c]));
  const roots = [];
  for(let i = 0; i < n; i++) if(parent[i] === -1) roots.push(i);
  roots.sort((a, b) => (depth[b] - depth[a]) || (a - b));
  const mainIdx = [];
  let cur = roots[0];
  while(cur != null){
    mainIdx.push(cur);
    const kids = children[cur].slice().sort((a, b) => (depth[b] - depth[a]) || (a - b));
    cur = kids.length ? kids[0] : null;
  }
  const mainPos = new Map(); mainIdx.forEach((i, k) => mainPos.set(i, k));
  const mainDecs = mainIdx.map(i => items[i].d);
  const used = new Set(mainIdx);
  const branchList = [];
  function emitChain(start){
    const chain = []; let cur = start;
    while(cur != null && !used.has(cur)){
      used.add(cur); chain.push(cur);
      const ks = children[cur].slice().sort((a, b) => (depth[b] - depth[a]) || (a - b)).filter(c => !used.has(c));
      cur = ks.length ? ks[0] : null;
    }
    return chain;
  }
  function addBranch(chain, forkId){
    if(!chain.length) return;
    const decs = chain.map(i => items[i].d);
    branchList.push({ id: uid('b'), name: clean(decs[0].title, 44) || 'Another path', forkDecisionId: forkId, status: 'active', closedReason: null, closedAt: null, reopenedAt: null, forkedFromOption: null, inferred: false, decisions: decs });
  }
  function spawnSides(path){
    for(const idx of path){
      const cs = children[idx].slice().sort((a, b) => (depth[b] - depth[a]) || (a - b));
      for(const c of cs){
        if(used.has(c)) continue;
        const ch = emitChain(c);
        addBranch(ch, items[idx].d.id);
        spawnSides(ch);
      }
    }
  }
  spawnSides(mainIdx);
  for(const r of roots.slice(1)){
    if(used.has(r)) continue;
    const ch = emitChain(r);
    addBranch(ch, '@goal');
    spawnSides(ch);
  }
  for(const raw of (Array.isArray(o.branches) ? o.branches : []).slice(0, 16)){
    if(!raw || typeof raw !== 'object') continue;
    const decs = (Array.isArray(raw.decisions) ? raw.decisions : []).map(mk).filter(Boolean).slice(0, 4);
    if(!decs.length) continue;
    const reason = clean(raw.closedReason, 180);
    const closed = raw.status === 'closed' && reason;
    const fa = parseInt(raw.forkAfter, 10) || 0;
    const j = posToItem[fa];
    const forkId = (j != null && mainPos.has(j)) ? mainDecs[mainPos.get(j)].id : '@goal';
    branchList.push({ id: uid('b'), name: clean(raw.name, 48) || clean(decs[0].title, 40) || 'Another path', forkDecisionId: forkId, status: closed ? 'closed' : 'active', closedReason: closed ? reason : null, closedAt: closed ? dateISO : null, reopenedAt: null, forkedFromOption: null, inferred: !!(closed && raw.inferred), decisions: decs });
  }
  const limits = (Array.isArray(o.limits) ? o.limits : []).map(x => clean(typeof x === 'string' ? x : (x && x.text), 120)).filter(Boolean).slice(0, 5).map(x => ({ id: uid('l'), text: x }));
  return {
    id: uid('p'), title: clean(o.title, 70) || 'Plan from a session',
    intent: { need: clean(o.goal, 320) || 'Not written yet — edit the goal.', limits: limits, createdAt: dateISO, updatedAt: dateISO, recheckBy: null },
    createdAt: dateISO, updatedAt: dateISO, lastCheckedAt: null,
    branches: [{ id: 'main', name: 'Main path', forkDecisionId: null, status: 'active', closedReason: null, closedAt: null, reopenedAt: null, decisions: mainDecs }].concat(branchList.slice(0, 60)),
    findings: []
  };
}

/* ── toast ─────────────────────────────── */
let toastTimer = null;
function toast(msg, act){
  const el = $('#toast'); if(!el) return;
  if(act && act.act){
    el.innerHTML = '<span>' + esc(msg) + '</span><button class="toast-act" data-act="' + esc(act.act) + '">' + esc(act.label || 'Undo') + '</button>';
  } else el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), act && act.act ? 6500 : 3800);
}

/* ── events ────────────────────────────── */
function onField(el){
  if(el.id === 'search'){ S.ui.query = el.value; renderSidebarList(); return; }
  if(el.dataset && el.dataset.mf && modalState){
    const f = el.dataset.mf;
    modalState[f] = el.value;
    if(modalState.kind === 'settings' && f === 'key' && el.value) modalState.cleared = false;
    return;
  }
  if(!draft) return;
  if(el.dataset.arr){
    const i = +el.dataset.ix;
    const arr = draft[el.dataset.arr];
    if(arr && arr[i]) arr[i][el.dataset.sub] = el.value;
    return;
  }
  if(el.dataset.df){
    const f = el.dataset.df;
    if(f === 'limit'){ const i = +el.dataset.ix; if(draft.limits && draft.limits[i]) draft.limits[i].text = el.value; }
    else draft[f] = el.value;
  }
}
document.addEventListener('click', function(e){
  if(mapSuppressClick){ mapSuppressClick = false; return; }
  if(menuOpen && !e.target.closest('.side-foot')) closeMenu();
  if(planMenuOpen && !e.target.closest('.planmenu-wrap')) closePlanMenu();
  const t = e.target.closest('[data-act]');
  if(!t){
    if(e.target.id === 'stage' || e.target.classList.contains('tree-outer') || e.target.id === 'treeBox' || e.target.classList.contains('mapwrap') || e.target.classList.contains('mapworld') || e.target.classList.contains('map-wires')){
      if(selection || draft){ selection = null; draft = null; syncSelection(); renderInspector(); }
    }
    return;
  }
  const act = t.dataset.act;
  switch(act){
    case 'openPlan': openPlan(t.dataset.id); break;
    case 'openNewPlan': closeSidebar(); closeMenu(); openModal('newPlan'); break;
    case 'openSession': openSessionModal(); break;
    case 'sessionTab': sessionTab(t.dataset.tab); break;
    case 'pickTopic': pickTopic(+t.dataset.ix); break;
    case 'scanSessions': loadScan(true); break;
    case 'openManual': openManual(); break;
    case 'loadSessions': loadSessions(); break;
    case 'toggleSession': toggleSession(t.dataset.id); break;
    case 'draftFromSessions': draftFromSessions(); break;
    case 'connectServer': connectServer(); break;
    case 'disconnectServer': disconnectServer(); break;
    case 'branchFromNode': { const pid = t.dataset.plan || null; selection = { type: 'decision', id: t.dataset.id }; if(pid) selection.planId = pid; draft = null; syncSelection(); startNewBranch({ forkId: t.dataset.id, planId: pid }); break; }
    case 'forkFromOption': { const pp0 = selPlan(); const fd = findDecision(pp0, t.dataset.dec); if(!fd) break; draft = null; startNewBranch({ forkId: t.dataset.dec, optionIx: +t.dataset.ix, planId: pp0.id }); break; }
    case 'newPathFromGoal': draft = null; startNewBranch({ forkId: '@goal' }); break;
    case 'toggleSidebar': sidebarOpen = !sidebarOpen; $('#sidebar').classList.toggle('open', sidebarOpen); $('#sidebarScrim').classList.toggle('open', sidebarOpen); break;
    case 'closeSidebar': closeSidebar(); break;
    case 'toggleMenu': menuOpen = !menuOpen; $('#sideMenu').classList.toggle('open', menuOpen); break;
    case 'openSettings': closeMenu(); pendingSession = null; openModal('settings'); break;
    case 'openSettingsFromSession': if(modalState && modalState.kind === 'session'){ pendingSession = modalState; openModal('settings'); } break;
    case 'exportPlans': exportPlans(); break;
    case 'importPlans': closeMenu(); $('#importFile').click(); break;
    case 'openAbout': closeMenu(); openModal('about'); break;
    case 'askReset': closeMenu(); openModal('reset'); break;
    case 'closeModal': closeModal(); break;
    case 'closeModalBackdrop': if(e.target === t) closeModal(); break;
    case 'confirmReset': confirmReset(); break;
    case 'createPlan': createPlan(); break;
    case 'clearKey': clearKey(); break;
    case 'testKey': testKey(); break;
    case 'saveSettings': saveSettings(); break;
    case 'pickSessionFiles': $('#sessionFiles').click(); break;
    case 'draftFromSession': draftFromSession(); break;
    case 'togglePlanMenu': planMenuOpen = !planMenuOpen; closeMenu(); { const m = $('#planMenu'); if(m) m.classList.toggle('open', planMenuOpen); } break;
    case 'askDeletePlan': askDeletePlan(); break;
    case 'confirmDeletePlan': confirmDeletePlan(); break;
    case 'openInbox': closeMenu(); openInbox(); break;
    case 'setView': setPlanView(t.dataset.view); break;
    case 'mapZoomIn': mapZoomBy(1.16); break;
    case 'mapZoomOut': mapZoomBy(1 / 1.16); break;
    case 'mapZoomFit': mapZoomFit(); break;
    case 'recheck': recheckCurrent(); break;
    case 'recheckScope': recheckScoped(t.dataset.scope, t.dataset.id || null); break;
    case 'runPass': runPassInbox(); break;
    case 'selectIntent': selectIntent(); break;
    case 'selectNode': selectBy('decision', t.dataset.id, t.dataset.plan || null); if(t.dataset.key) mapFocusKey(t.dataset.key, false); break;
    case 'selectBranch': selectBy('branch', t.dataset.id, t.dataset.plan || null); if(t.dataset.key) mapFocusKey(t.dataset.key, false); break;
    case 'unfold': {
      const p = plan(); const it = mapItemsByKey && mapItemsByKey[t.dataset.key];
      if(!p || !it || !it.n.fold) break;
      const f = it.n.fold; const parentKey = f.parent || it.n.parentKey;
      const before = {}; Object.keys(mapItemsByKey || {}).forEach(k => { before[k] = 1; });
      S.ui.unfold = S.ui.unfold || {}; const u = (S.ui.unfold[p.id] = S.ui.unfold[p.id] || {});
      if(f.type === 'chain') u['after:' + f.branchId] = true; else u[f.parent] = true;
      saveLocal();
      renderStagePlan({ animate: true, keepScroll: true });
      let fresh = 0;
      Object.keys(mapItemsByKey || {}).forEach(k => {
        if(before[k]) return; const node = mapItemsByKey[k]; const el = node && node.n && node.n.el;
        if(el && node.n.kind !== 'fold'){ el.classList.add('just'); fresh++; }
      });
      if(fresh){ setTimeout(() => { document.querySelectorAll('#mapWorld .just').forEach(el => el.classList.remove('just')); }, 2600); }
      mapFocusKey(f.type === 'chain' ? (parentKey || unfoldedParent(it)) : f.parent, true);
      const isRoute = f.label.indexOf('route') >= 0;
      const unit = isRoute ? 'route' : 'choice';
      toast('Showing ' + f.count + ' more ' + unit + (f.count === 1 ? '' : 's') + (f.type === 'chain' ? ' on this route' : '') + '.');
      break;
    }
    case 'toggleMapFold': {
      const p = plan(); S.ui.showAll = !S.ui.showAll;
      if(p && !S.ui.showAll && S.ui.unfold){ S.ui.unfold[p.id] = {}; }
      if(S.ui.showAll) mapZoom = 1;   // 'Show all' means see the whole plan: fit it
      saveLocal(); renderStagePlan({ animate: true, keepScroll: true, refit: true });
      toast(S.ui.showAll ? 'Showing every decision on the map.' : 'Showing the readable view — the +N groups are back.');
      break;
    }
    case 'closeInspector': closeInspector(); break;
    case 'editDecision': startEditDecision(); break;
    case 'editIntent': startEditIntent(); break;
    case 'branchFrom': startNewBranch(); break;
    case 'addDecision': startAddDecision(t.dataset.branch || mainBranch(plan()).id, t.dataset.plan || null); break;
    case 'addDecisionCtx': startAddDecision(t.dataset.branch, t.dataset.plan || null); break;
    case 'aiSerial': aiSuggest('serial', t.dataset.id); break;
    case 'aiParallel': aiSuggest('parallel', t.dataset.id); break;
    case 'aiReopen': aiReopen(t.dataset.branch, t.dataset.plan || null); break;
    case 'ghostKeep': ghostKeep(t.dataset.tid, false); break;
    case 'ghostKeepEdit': ghostKeep(t.dataset.tid, true); break;
    case 'ghostDrop': ghostDrop(t.dataset.tid); break;
    case 'ghostKeepAll': ghostKeepAll(); break;
    case 'ghostDiscard': ghostDiscard(); break;
    case 'mapTidy': mapTidy(); break;
    case 'toggleMapHelp': mapHelpSet(!mapHelpOpen()); break;
    case 'closeMapHelp': mapHelpSet(false); break;
    case 'askDeleteDecision': askDeleteDecision(t.dataset.id); break;
    case 'confirmDeleteDecision': confirmDeleteDecision(); break;
    case 'undoDeleteDecision': undoDeleteDecision(); break;
    case 'startCloseBranch': startCloseBranch(); break;
    case 'saveDraft': saveDraft(); break;
    case 'cancelDraft': cancelDraft(); break;
    case 'draftAddAss': draftAddAss(); break;
    case 'draftDelAss': draftDelAss(+t.dataset.ix); break;
    case 'draftAddNc': draftAddNc(); break;
    case 'draftDelNc': draftDelNc(+t.dataset.ix); break;
    case 'draftAddLimit': draftAddLimit(); break;
    case 'draftDelLimit': draftDelLimit(+t.dataset.ix); break;
    case 'selectDecisionJump': { const keepPid = selection && selection.planId; selection = { type: 'decision', id: t.dataset.id }; if(keepPid) selection.planId = keepPid; draft = null; syncSelection(); renderInspector(); scrollToEl('.node[data-id="' + t.dataset.id + '"]'); break; }
    case 'resolveFinding': resolveFinding(t.dataset.fid); break;
    case 'reopenBranch': { const pp0 = selPlan(); const b = pp0 && selection && pp0.branches.find(x => x.id === selection.id); if(b) reopenBranch(pp0.id, b.id); break; }
    case 'reopenFromFinding': { const loc = locateFinding(t.dataset.fid); if(loc) reopenBranch(loc.p.id, loc.f.targetId); break; }
    case 'openFinding': openFinding(t.dataset.fid); break;
    case 'closeSheet': closeSheet(); break;
    case 'closeSheetBackdrop': if(e.target === t) closeSheet(); break;
    case 'sheetOpenInbox': closeSheet(); openInbox(); break;
  }
});
document.addEventListener('input', function(e){ onField(e.target); });
document.addEventListener('change', function(e){ if(e.target && e.target.dataset && (e.target.dataset.mf || e.target.dataset.arr || e.target.dataset.df)) onField(e.target); });
document.addEventListener('keydown', function(e){
  if((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k'){
    e.preventDefault();
    if(window.innerWidth <= 1040){ sidebarOpen = true; $('#sidebar').classList.add('open'); $('#sidebarScrim').classList.add('open'); }
    const s = $('#search'); if(s){ s.focus(); s.select(); }
    return;
  }
  if(e.key === 'Escape'){
    if(modalState){ closeModal(); return; }
    if($('#sheetBackdrop').classList.contains('open')){ closeSheet(); return; }
    if(planMenuOpen){ closePlanMenu(); return; }
    if(menuOpen){ closeMenu(); return; }
    if(sidebarOpen){ closeSidebar(); return; }
    if(draft){ cancelDraft(); return; }
    if(selection){ closeInspector(); return; }
    return;
  }
  if(e.key === 'Enter' && e.target && e.target.id === 'sessionSearch'){ e.preventDefault(); loadSessions(); return; }
  if(e.key === 'Enter' || e.key === ' '){
    const tag = (e.target.tagName || '').toUpperCase();
    if(['INPUT', 'TEXTAREA', 'SELECT', 'BUTTON'].includes(tag)) return;
    const t = e.target.closest && e.target.closest('[data-act]');
    if(t && t.getAttribute('role') === 'button'){ e.preventDefault(); t.click(); }
  }
});
$('#importFile').addEventListener('change', async function(e){
  const file = e.target.files && e.target.files[0];
  e.target.value = '';
  if(!file) return;
  try{
    const txt = await file.text();
    const data = JSON.parse(txt);
    const plans = Array.isArray(data) ? data : data.plans;
    if(!Array.isArray(plans) || !plans.length) throw new Error('no plans');
    plans.forEach(p => { if(!p || typeof p.title !== 'string' || !p.intent || !Array.isArray(p.branches)) throw new Error('bad plan'); });
    S.plans = plans; S.ui.planId = plans[0].id; S.ui.view = 'plan'; S.ui.query = '';
    selection = null; draft = null; normalize(S); save(); closeMenu();
    const s = $('#search'); if(s) s.value = '';
    renderSidebarList(); renderTopbar(); renderStagePlan({ animate: true, scrollTop: 0 }); syncSelection(); renderInspector();
    toast('Imported ' + plans.length + ' plan' + (plans.length === 1 ? '' : 's') + '.');
  }catch(err){
    toast('That file is not a Living Plans export.');
  }
});
$('#sessionFiles').addEventListener('change', async function(e){
  const files = Array.from(e.target.files || []);
  e.target.value = '';
  if(!files.length || !modalState || modalState.kind !== 'session') return;
  let added = 0; const errors = [];
  for(const f of files){
    try{
      let text = await f.text();
      text = compactSessionText(text);
      const block = '\n\n--- ' + f.name + ' ---\n' + text;
      modalState.text = (modalState.text || '') + block;
      if(!modalState.files.includes(f.name)) modalState.files.push(f.name);
      added++;
    }catch(err){ errors.push(f.name); }
  }
  const ta = $('#sessionText'); if(ta) ta.value = modalState.text || '';
  updateSessionFilesLabel();
  setSessionError(errors.length ? ('Could not read: ' + errors.join(', ')) : '');
  if(added) toast(added + ' file' + (added === 1 ? '' : 's') + ' added to the session text.');
});
window.addEventListener('resize', function(){
  updateInspectorShift(!!(draft || selection));
  refreshCanvasScale();
});
if(window.ResizeObserver){
  try{
    new ResizeObserver(function(){ refreshCanvasScale(); }).observe($('#stage'));
  }catch(e){}
}

/* ── boot ──────────────────────────────── */
function boot(){
  const s = $('#search'); if(s) s.value = S.ui.query || '';
  const mh = (location.hash || '').match(/^#\/plan\/([^/]+)/);
  if(mh){
    const id = decodeURIComponent(mh[1]);
    if(S.plans.some(p => p.id === id)){ S.ui.view = 'plan'; S.ui.planId = id; }
    else pendingHashPlan = id;
  }
  if(location.hash === '#/inbox') S.ui.view = 'inbox';
  if(!['plan', 'inbox'].includes(S.ui.view)) S.ui.view = 'plan';
  if(S.ui.view === 'plan' && !plan() && S.plans.length) S.ui.view = 'inbox';
  S.plans.forEach(p => p.findings.forEach(f => { if(f.state === 'open' && daysSince(f.raisedAt) < 1.5) FRESH.add(f.id); }));
  setTimeout(() => { FRESH.clear(); }, 7000);
  renderSidebarList(); renderTopbar(); syncServerFooter();
  if(S.ui.view === 'inbox') renderStageInbox();
  else renderStagePlan({ animate: true, scrollTop: 0 });
  syncSelection(); renderInspector();
  window.__booted = true;
  initServer().catch(function(){});
}
if(document.fonts && document.fonts.ready){
  Promise.race([document.fonts.ready, new Promise(r => setTimeout(r, 700))]).then(boot).catch(boot);
} else {
  boot();
}
})();
