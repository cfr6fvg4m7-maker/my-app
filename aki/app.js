'use strict';

/* 空き時間アプリの画面。計算は core.js。データはこの端末の localStorage だけに保存する。 */

const KEY = 'akiJikan';
const WEEK = ['日', '月', '火', '水', '木', '金', '土'];
const TIMETREE_URL = 'https://timetreeapp.com/calendars';
// ブックマーク「TimeTree取込」は Safari にあるので、ホーム画面アプリの中の簡易ブラウザではなく
// Safari 本体で開く(iOS の x-safari-https:)。
const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent) ||
  (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const timetreeLink = () => (isIOS ? 'x-safari-' + TIMETREE_URL : TIMETREE_URL);
const HOUR_PX = 44;

const DEFAULT_SETTINGS = {
  weekday: { start: '08:00', end: '23:00' },
  weekend: { start: '09:00', end: '23:00' },
  minFree: 30,
  buffer: 0,
  allDayBusy: false,
  komaFree: false, // 授業と授業の間(空きコマ)は空き時間に数えない // 「燃えるゴミ」などメモ的な終日予定が多いので、初期値は数えない
};

// ---- 保存 ----
function load() {
  let s = null;
  try { s = JSON.parse(localStorage.getItem(KEY)); } catch { s = null; }
  if (!s || typeof s !== 'object') s = {};
  // v1 → v2: 終日の予定で一日中「空きなし」になりやすかったので、初期値を変えた
  if (s.settings && (s.version || 1) < 2) s.settings.allDayBusy = false;
  return {
    version: 2,
    calendars: Array.isArray(s.calendars) ? s.calendars : [],
    events: Array.isArray(s.events) ? s.events : [],
    ignored: s.ignored && typeof s.ignored === 'object' ? s.ignored : {},
    importedAt: s.importedAt || null,
    classesAt: s.classesAt || null,
    shiftboardAt: s.shiftboardAt || null,
    classesSig: s.classesSig || null,
    settings: {
      ...DEFAULT_SETTINGS, ...(s.settings || {}),
      weekday: { ...DEFAULT_SETTINGS.weekday, ...((s.settings || {}).weekday || {}) },
      weekend: { ...DEFAULT_SETTINGS.weekend, ...((s.settings || {}).weekend || {}) },
    },
    ui: { view: 'week', listMin: 0, ...(s.ui || {}) },
  };
}
let state = load();
function save() {
  const clean = { ...state, events: state.events.map(({ _rec, ...x }) => x) };
  try { localStorage.setItem(KEY, JSON.stringify(clean)); } catch { toast('保存できませんでした(容量不足の可能性があります)'); }
  cache = null;
}

// ---- 表示の道具 ----
const $ = (sel, root = document) => root.querySelector(sel);
function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function now() { return Date.now(); }
function hhmm(t, day) {
  // その日の24:00は「24:00」と書く
  if (day != null && t - day >= DAY) return '24:00';
  const d = new Date(t);
  return `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;
}
function md(t) { const d = new Date(t); return `${d.getMonth() + 1}/${d.getDate()}(${WEEK[d.getDay()]})`; }
function dur(ms) {
  const m = Math.round(ms / MIN);
  const h = Math.floor(m / 60);
  const r = m % 60;
  if (!h) return `${r}分`;
  return r ? `${h}時間${r}分` : `${h}時間`;
}
function hoursShort(ms) {
  // 1時間未満は分で、それ以上は30分単位で切り捨て(長く見せない)
  const m = Math.round(ms / MIN);
  if (m <= 0) return '0h';
  if (m < 60) return `${m}分`;
  return `${(Math.floor(m / 30) / 2).toString()}h`;
}
function relDay(day) {
  const n = Math.round((day - startOfDay(now())) / DAY);
  if (n === 0) return '今日';
  if (n === 1) return '明日';
  if (n === 2) return 'あさって';
  return '';
}
function weekStart(t) { const d = new Date(startOfDay(t)); return addDays(d.getTime(), -((d.getDay() + 6) % 7)); } // 月曜はじまり
let toastTimer;
function toast(msg) {
  const el = $('#toast');
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, 2600);
}
async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* 下で予備の方法 */ }
  const ta = document.createElement('textarea');
  ta.value = text;
  document.body.appendChild(ta);
  ta.select();
  let ok = false;
  try { ok = document.execCommand('copy'); } catch { ok = false; }
  ta.remove();
  return ok;
}

// ---- 計算(表示する期間ごとにまとめて計算して使い回す) ----
let cache = null;
function usedCalendars() {
  const set = new Set();
  for (const c of state.calendars) if (c.use !== false) set.add(c.id);
  return set;
}
function computeDays(from, days) {
  const key = `${from}:${days}:${Math.floor(now() / MIN)}`;
  if (cache && cache.key === key) return cache.result;
  const to = addDays(from, days);
  const use = usedCalendars();
  const occ = [];
  for (const ev of state.events) {
    if (!use.has(ev.cal) || state.ignored[ev.id]) continue;
    for (const o of expandEvent(ev, from, to)) occ.push(o);
  }
  occ.sort((a, b) => a.s - b.s || (b.e - b.s) - (a.e - a.s));
  const t = now();
  const today = startOfDay(t);
  const result = [];
  for (let i = 0; i < days; i++) {
    const day = addDays(from, i);
    const next = addDays(day, 1);
    const list = occ.filter((o) => o.s < next && o.e > day);
    const win = dayWindow(day, state.settings);
    const past = day < today;
    const free = past ? [] : freeSlots(day, list, state.settings, day === today ? t : null);
    const total = free.reduce((a, f) => a + (f.e - f.s), 0);
    const koma = past || state.settings.komaFree ? [] : komaSlots(list);
    result.push({ day, win, occ: list, free, koma, total, past });
  }
  cache = { key, result };
  return result;
}
function dayInfo(day) { return computeDays(day, 1)[0]; }
function calName(id) { const c = state.calendars.find((x) => x.id === id); return c ? c.name : ''; }

// ---- 画面全体 ----
function render() {
  const has = state.events.length > 0 || state.calendars.length > 0;
  $('#empty').hidden = has;
  $('#main-ui').hidden = !has;
  if (!has) return;
  fixPendingCalendar();
  renderSummary();
  renderCalChips();
  for (const b of document.querySelectorAll('.seg button')) b.classList.toggle('on', b.dataset.view === state.ui.view);
  for (const v of ['week', 'month', 'list', 'add', 'shift']) $(`#panel-${v}`).hidden = state.ui.view !== v;
  if (state.ui.view === 'week') renderWeek();
  else if (state.ui.view === 'month') renderMonth();
  else if (state.ui.view === 'add') renderAdd();
  else if (state.ui.view === 'shift') renderShift();
  else renderList();
}

function renderSummary() {
  const el = $('#summary');
  const t = now();
  const today = startOfDay(t);
  const days = computeDays(today, 14);
  const d0 = days[0];
  let next = null;
  for (const d of days) {
    const f = d.free.find((x) => x.e > t);
    if (f) { next = { d, f }; break; }
  }
  const nowFree = next && next.f.s <= t + MIN; // 「今から」の空きは開始が今の時刻になる
  let sub;
  if (!next) sub = '2週間以内に空きはありません';
  else if (nowFree) sub = `いま空いています(${hhmm(next.f.e, next.d.day)}まで)`;
  else sub = `次の空き: ${relDay(next.d.day) || md(next.d.day)} ${hhmm(next.f.s)}〜${hhmm(next.f.e, next.d.day)}`;
  const stale = state.importedAt && t - state.importedAt > 3 * DAY;
  el.innerHTML = `
    <button type="button" class="sum" data-day="${next ? next.d.day : today}">
      <span class="sum-label">今日の空き</span>
      <span class="sum-big">${d0.total ? `あと ${esc(dur(d0.total))}` : 'なし'}</span>
      <span class="sum-sub">${esc(sub)}</span>
    </button>
    ${new Date(t).getDay() === 3 ? `<button type="button" class="shift-day" data-view="shift" data-shift-reset="1">📝 今日はシフトの提出日です。来週のシフト希望の文章を作る ›</button>` : ''}
    ${stale ? `<button type="button" class="stale" data-open="import">最後の取り込みから${Math.floor((t - state.importedAt) / DAY)}日たちました。取り込み直す ›</button>` : ''}`;
}

// ---- 表示するカレンダーの切り替え(押すたびにオン/オフ) ----
function renderCalChips() {
  const el = $('#cal-chips');
  el.innerHTML = state.calendars.map((c) => {
    const on = c.use !== false;
    return `<button type="button" class="cal-chip${on ? ' on' : ''}" data-calchip="${esc(c.id)}" aria-pressed="${on}" style="--c:${calColor(c.id)}"><i></i>${esc(c.name)}</button>`;
  }).join('');
}

// ---- 週(今日から7日) ----
function hourRange() {
  const s = state.settings;
  const a = Math.min(hm(s.weekday.start), hm(s.weekend.start));
  const endOf = (w) => (hm(w.end) <= hm(w.start) ? 1440 : hm(w.end));
  const b = Math.max(endOf(s.weekday), endOf(s.weekend));
  return { from: Math.floor(a / 60), to: Math.ceil(b / 60) };
}
// カレンダーごとの色(授業・シフトボードは決まった色、TimeTreeは並び順で)
const CAL_COLORS = ['#e0607e', '#3b82c4', '#14a38b', '#8b5cf6', '#d08a00', '#64748b', '#0ea5b7', '#b45309'];
function calColor(id) {
  if (id === CLASS_CAL) return '#5b6ee1';
  if (id === SB_CAL) return '#ea7a2e';
  const i = state.calendars.filter((c) => c.id !== CLASS_CAL && c.id !== SB_CAL).findIndex((c) => c.id === id);
  return CAL_COLORS[(i < 0 ? 0 : i) % CAL_COLORS.length];
}

// 重なる予定を横に並べる: [{o, col, cols}]
function layoutColumns(list) {
  const items = list.slice().sort((x, y) => x.s - y.s || y.e - x.e);
  const out = [];
  let group = []; let groupEnd = -Infinity; let colsEnd = [];
  const flush = () => { const n = colsEnd.length; for (const g of group) g.cols = n; group = []; colsEnd = []; };
  for (const o of items) {
    if (o.s >= groupEnd) { flush(); groupEnd = -Infinity; }
    let col = colsEnd.findIndex((e) => e <= o.s);
    if (col < 0) { col = colsEnd.length; colsEnd.push(o.e); } else colsEnd[col] = o.e;
    const it = { o, col, cols: 1 };
    group.push(it); out.push(it);
    groupEnd = Math.max(groupEnd, o.e);
  }
  flush();
  return out;
}

// ---- 週(今日から7日) ----
const NIGHT_PX = 14; // 時間帯の外(深夜・早朝)は1時間をこの高さに縮めて見せる
function renderWeek() {
  const el = $('#panel-week');
  const today = startOfDay(now());
  const ws = addDays(weekStart(today), (state.ui.weekOffset || 0) * 7); // 月曜はじまり
  const days = computeDays(ws, 7);
  const { from, to } = hourRange();
  // 時間帯の外に予定があるときだけ、そこを縮めて足す(夜勤など)
  let lo = from; let hi = to;
  for (const d of days) {
    for (const o of d.occ) {
      if (o.ev.allDay) continue;
      const a = (Math.max(o.s, d.day) - d.day) / 3600000;
      const b = (Math.min(o.e, addDays(d.day, 1)) - d.day) / 3600000;
      if (b <= a) continue;
      lo = Math.min(lo, Math.floor(a));
      hi = Math.max(hi, Math.ceil(b));
    }
  }
  const yh = (x) => {
    const c = Math.max(lo, Math.min(hi, x));
    if (c <= from) return (c - lo) * NIGHT_PX;
    const top = (from - lo) * NIGHT_PX;
    if (c <= to) return top + (c - from) * HOUR_PX;
    return top + (to - from) * HOUR_PX + (c - to) * NIGHT_PX;
  };
  const h = yh(hi);
  const y = (day, t) => yh((t - day) / 3600000);

  let hours = '';
  if (lo < from) hours += `<div class="hr night" style="top:0">${lo}時</div>`;
  for (let i = from; i < to; i += 2) hours += `<div class="hr" style="top:${yh(i)}px">${i}時</div>`;
  if (hi > to) hours += `<div class="hr night" style="top:${yh(to)}px">${to}時</div>`;
  let lines = '';
  for (let i = from + 2; i < to; i += 2) lines += `<div class="hline" style="top:${yh(i)}px"></div>`;
  if (lo < from) lines += `<div class="nightband" style="top:0;height:${yh(from)}px"></div>`;
  if (hi > to) lines += `<div class="nightband" style="top:${yh(to)}px;height:${h - yh(to)}px"></div>`;
  const anyAllDay = days.some((d) => d.occ.some((o) => o.ev.allDay));

  const cols = days.map((d) => {
    let inner = lines;
    const ws0 = y(d.day, d.win.s);
    const we0 = y(d.day, d.win.e);
    if (ws0 > yh(Math.max(lo, from)) - 0.5 && ws0 > 0) inner += `<div class="off" style="top:${yh(from)}px;height:${Math.max(0, ws0 - yh(from))}px"></div>`;
    if (we0 < yh(to)) inner += `<div class="off" style="top:${we0}px;height:${yh(to) - we0}px"></div>`;
    for (const k of d.koma) {
      const top = y(d.day, k.s);
      const ht = y(d.day, k.e) - top;
      inner += `<button type="button" class="koma" data-day="${d.day}" style="top:${top}px;height:${ht}px" aria-label="空きコマ ${esc(hhmm(k.s))}〜${esc(hhmm(k.e))}">${ht >= 22 ? '<span>空きコマ</span>' : ''}</button>`;
    }
    for (const f of d.free) {
      const top = y(d.day, f.s);
      const ht = y(d.day, f.e) - top;
      inner += `<button type="button" class="free" data-add="${f.s}" data-add-end="${f.e}" style="top:${top}px;height:${ht}px" aria-label="空き ${esc(hhmm(f.s))}〜${esc(hhmm(f.e, d.day))}">${ht >= 20 ? `<span>${esc(hoursShort(f.e - f.s))}</span>` : ''}</button>`;
    }
    const timed = d.occ.filter((o) => !o.ev.allDay);
    for (const { o, col, cols: n } of layoutColumns(timed)) {
      const top = Math.max(0, y(d.day, Math.max(o.s, d.day)));
      const bot = Math.min(h, y(d.day, Math.min(o.e, addDays(d.day, 1))));
      if (bot <= 0 || top >= h) continue;
      const ht = Math.max(14, bot - top);
      const w = 100 / n;
      const showTime = ht >= 34 && n === 1;
      inner += `<button type="button" class="busy${o.ev.pending ? ' pending' : ''}" data-ev="${esc(o.ev.id)}" data-s="${o.s}" style="top:${top}px;height:${ht}px;left:calc(${col * w}% + 1px);width:calc(${w}% - 2px);--c:${calColor(o.ev.cal)}${n > 1 ? ';font-size:8.5px;padding-left:4px' : ''}" aria-label="${esc(o.ev.title)}"><span>${showTime ? `<i>${esc(hhmm(o.s))}</i>` : ''}${esc(o.ev.title)}</span></button>`;
    }
    if (d.day === today) {
      const ny = y(d.day, now());
      if (ny > 0 && ny < h) inner += `<div class="nowline" style="top:${ny}px"></div>`;
    }
    const allDay = d.occ.filter((o) => o.ev.allDay);
    const wd = new Date(d.day).getDay();
    return `
      <div class="wcol${d.day === today ? ' is-today' : ''}">
        <button type="button" class="whead${d.day === today ? ' today' : ''}${wd === 0 ? ' sun' : wd === 6 ? ' sat' : ''}" data-day="${d.day}">
          <span class="wd">${WEEK[wd]}</span><span class="dn">${new Date(d.day).getDate()}</span>
          <span class="wt">${d.past ? '' : esc(hoursShort(d.total))}</span>
        </button>
        ${anyAllDay ? `<div class="allday">${allDay.length ? `<button type="button" class="chip" data-day="${d.day}" style="--c:${calColor(allDay[0].ev.cal)}">${esc(allDay[0].ev.title)}${allDay.length > 1 ? ` +${allDay.length - 1}` : ''}</button>` : ''}</div>` : ''}
        <div class="wbody" style="height:${h}px">${inner}</div>
      </div>`;
  }).join('');

  el.innerHTML = `
    <div class="nav">
      <button type="button" class="nav-btn" data-week="-1" aria-label="前の週"${state.ui.weekOffset > 0 ? '' : ' disabled'}>‹</button>
      <button type="button" class="nav-title" data-week="0">${state.ui.weekOffset ? '' : '今週 '}${esc(`${md(ws)} 〜 ${md(addDays(ws, 6))}`)}</button>
      <button type="button" class="nav-btn" data-week="1" aria-label="次の週">›</button>
    </div>
    <div class="week">
      <div class="hours"><div class="whead-sp"></div>${anyAllDay ? '<div class="allday"></div>' : ''}<div class="hcol" style="height:${h}px">${hours}</div></div>
      ${cols}
    </div>
    <p class="hint">緑の空き時間を押すと予定を入れられます・日付を押すとその日の詳細</p>`;
}

// ---- 月 ----
function renderMonth() {
  const el = $('#panel-month');
  const base = new Date(now());
  const m0 = new Date(base.getFullYear(), base.getMonth() + (state.ui.monthOffset || 0), 1).getTime();
  const gridStart = weekStart(m0);
  const month = new Date(m0).getMonth();
  const lastDay = new Date(new Date(m0).getFullYear(), month + 1, 0).getTime();
  const weeks = Math.ceil((daysBetween(gridStart, lastDay) + 1) / 7);
  const days = computeDays(gridStart, weeks * 7);
  const today = startOfDay(now());
  let cells = '';
  for (const d of days) {
    const dt = new Date(d.day);
    const inMonth = dt.getMonth() === month;
    if (!inMonth) { cells += '<div class="mcell blank"></div>'; continue; }
    const winLen = Math.max(1, d.win.e - d.win.s);
    const ratio = d.total / winLen;
    const lv = d.past ? 'p' : d.total === 0 ? 0 : ratio < 0.34 ? 1 : ratio < 0.67 ? 2 : 3;
    cells += `<button type="button" class="mcell lv${lv}${d.day === today ? ' today' : ''}" data-day="${d.day}">
      <span class="mdn">${dt.getDate()}</span>
      <span class="mh">${d.past ? '' : d.total ? esc(hoursShort(d.total)) : '–'}</span>
    </button>`;
  }
  el.innerHTML = `
    <div class="nav">
      <button type="button" class="nav-btn" data-month="-1" aria-label="前の月">‹</button>
      <button type="button" class="nav-title" data-month="0">${new Date(m0).getFullYear()}年${month + 1}月</button>
      <button type="button" class="nav-btn" data-month="1" aria-label="次の月">›</button>
    </div>
    <div class="mgrid">${['月', '火', '水', '木', '金', '土', '日'].map((w) => `<div class="mwd">${w}</div>`).join('')}${cells}</div>
    <p class="hint">数字は空いている時間。緑が濃いほど空いています</p>`;
}

// ---- リスト ----
const LIST_MINS = [0, 60, 180];
function filteredDays(min) {
  return computeDays(startOfDay(now()), 14).map((d) => ({ ...d, free: d.free.filter((f) => f.e - f.s >= min * MIN) }));
}
function shareText(days) {
  const lines = [];
  for (const d of days) {
    if (!d.free.length) continue;
    const full = d.free.length === 1 && d.free[0].s <= d.win.s && d.free[0].e >= d.win.e;
    lines.push(`${md(d.day)} ${full ? '終日OK' : d.free.map((f) => `${hhmm(f.s)}〜${hhmm(f.e, d.day)}`).join(', ')}`);
  }
  return lines.length ? `空いている時間\n${lines.join('\n')}` : '';
}
function renderList() {
  const el = $('#panel-list');
  const min = LIST_MINS.includes(state.ui.listMin) ? state.ui.listMin : 0;
  const days = filteredDays(min);
  const label = (m) => (m ? `${m / 60}時間以上` : 'すべて');
  el.innerHTML = `
    <div class="chips">${LIST_MINS.map((m) => `<button type="button" class="fchip${m === min ? ' on' : ''}" data-min="${m}">${label(m)}</button>`).join('')}</div>
    <ul class="dlist">
      ${days.map((d) => (d.free.length ? `
        <li>
          <button type="button" class="dl-head" data-day="${d.day}">
            <span>${esc(md(d.day))}${relDay(d.day) ? ` <span class="rel">${esc(relDay(d.day))}</span>` : ''}</span>
          </button>
          ${d.free.map((f) => `<button type="button" class="slot" data-add="${f.s}" data-add-end="${f.e}"><span class="st">${esc(hhmm(f.s))} 〜 ${esc(hhmm(f.e, d.day))}</span><span class="sd">${esc(dur(f.e - f.s))} ＋</span></button>`).join('')}
        </li>` : `
        <li class="none"><button type="button" class="dl-head" data-day="${d.day}"><span>${esc(md(d.day))}${relDay(d.day) ? ` <span class="rel">${esc(relDay(d.day))}</span>` : ''}</span><span>空きなし</span></button></li>`)).join('')}
    </ul>
    <button type="button" class="btn primary wide" id="copy-list">空き時間をコピーして送る</button>`;
}

// ---- シフト希望(水曜に、次の週の月〜日を LINE で出す) ----
function renderShift() {
  const el = $('#panel-shift');
  if (document.activeElement && document.activeElement.id === 'shift-text') return; // 入力中は描き直さない
  const mon = addDays(nextWeekMonday(now()), (state.ui.shiftOffset || 0) * 7);
  const days = computeDays(mon, 7);
  const blocks = days.flatMap((d) => shiftBlocks(d.day, d.occ, state.settings));
  const text = shiftText(blocks);
  const week = String(mon);
  // 手で直した文章は、描き直しで消さない(週が変わったら作り直す)
  const old = $('#shift-text');
  const keepEdit = old && old.dataset.week === week && old.value !== old.dataset.gen;
  const value = keepEdit ? old.value : text;
  el.innerHTML = `
    <div class="nav">
      <button type="button" class="nav-btn" data-shiftweek="-1" aria-label="前の週">‹</button>
      <button type="button" class="nav-title" data-shiftweek="0">${esc(md(mon))} 〜 ${esc(md(addDays(mon, 6)))}</button>
      <button type="button" class="nav-btn" data-shiftweek="1" aria-label="次の週">›</button>
    </div>
    <p class="hint">営業時間 11:00〜14:00・16:00〜22:30(土日は23:30)のうち、3時間以上空いている時間で作ります(授業・予定・空きコマは除く)</p>
    ${blocks.length ? '' : '<p class="small warn">この週は3時間以上空いている時間がありません</p>'}
    <textarea id="shift-text" class="shift-text" rows="${Math.max(8, blocks.length + 6)}" data-week="${esc(week)}">${esc(value)}</textarea>
    ${keepEdit ? '<p class="small muted">手で直した文章を表示しています。<button type="button" class="link small" id="shift-regen">作り直す</button></p>' : ''}
    <button type="button" class="btn primary wide" id="shift-copy">コピーする</button>
    <a class="btn wide" href="https://line.me/R/" target="_blank" rel="noopener">LINEを開く</a>`;
  $('#shift-text').dataset.gen = text;
}

// ---- シート(下から出る画面) ----
function openSheet(title, html) {
  $('#sheet-title').textContent = title;
  $('#sheet-body').innerHTML = html;
  const d = $('#sheet');
  if (!d.open) { if (d.showModal) d.showModal(); else d.setAttribute('open', ''); }
}
function closeSheet() { const d = $('#sheet'); if (d.close) d.close(); else d.removeAttribute('open'); }

function openDay(day) {
  const d = dayInfo(day);
  const items = [];
  for (const o of d.occ) items.push({ s: o.s, e: o.e, ev: o.ev, all: o.ev.allDay });
  for (const f of d.free) items.push({ s: f.s, e: f.e, free: true });
  for (const k of d.koma) items.push({ s: k.s, e: k.e, koma: true });
  items.sort((a, b) => (b.all ? 1 : 0) - (a.all ? 1 : 0) || a.s - b.s);
  const row = (x) => {
    if (x.koma) return `<li class="tl tl-koma"><span class="tt">${esc(hhmm(x.s))}〜${esc(hhmm(x.e, day))}</span>空きコマ ${esc(dur(x.e - x.s))}</li>`;
    if (x.free) return `<li class="tl tl-free"><span class="tt">${esc(hhmm(x.s))}〜${esc(hhmm(x.e, day))}</span><b>空き ${esc(dur(x.e - x.s))}</b><button type="button" class="add-mini" data-add="${x.s}" data-add-end="${x.e}">＋ 予定</button></li>`;
    const time = x.all ? '終日' : `${x.s < day ? '前日〜' : hhmm(x.s)}〜${x.e > addDays(day, 1) ? '翌日' : hhmm(x.e, day)}`;
    return `<li class="tl${x.ev.pending ? ' tl-pending' : ''}"><span class="tt">${esc(time)}</span><button type="button" class="link" data-ev="${esc(x.ev.id)}" data-s="${x.s}">${esc(x.ev.title)}</button> <span class="small muted">${x.ev.pending ? 'TimeTreeに追加待ち' : esc(calName(x.ev.cal))}</span></li>`;
  };
  const text = shareText([d]);
  openSheet(`${md(day)}${relDay(day) ? `(${relDay(day)})` : ''}`, `
    <ul class="timeline">${items.length ? items.map(row).join('') : '<li class="muted">予定も空きもありません</li>'}</ul>
    <button type="button" class="btn wide" data-add="${Math.max(day + 12 * 3600000, d.free[0] ? d.free[0].s : 0)}">＋ この日にTimeTreeの予定を入れる</button>
    ${text ? `<button type="button" class="btn primary wide" data-copy="${esc(text)}">この日の空き時間をコピー</button>` : ''}`);
}

function openEvent(id, s) {
  const ev = state.events.find((x) => x.id === id);
  if (!ev) return;
  const start = Number(s) || ev.s;
  const end = start + (ev.e - ev.s);
  const when = ev.allDay
    ? `${md(start)}${end - start > DAY ? ` 〜 ${md(end - DAY)}` : ''} 終日`
    : `${md(start)} ${hhmm(start)} 〜 ${startOfDay(end) !== startOfDay(start) ? md(end) + ' ' : ''}${hhmm(end)}`;
  if (ev.pending) {
    openSheet('TimeTreeに追加待ち', `
      <p class="ev-title">${esc(ev.title)}</p>
      <p>${esc(when)}</p>
      <p class="small muted">カレンダー: ${esc(calName(ev.cal))}</p>
      <p class="small">まだTimeTreeには入っていません。TimeTreeを開いて、ブックマーク「TimeTree取込」→「コピーした予定をTimeTreeに追加」を押してください。</p>
      <button type="button" class="btn primary wide" id="pending-copy">もう一度コピーしてTimeTreeを開く</button>
      <button type="button" class="btn wide danger" data-unpend="${esc(ev.id)}">この予定をやめる</button>`);
    return;
  }
  openSheet('予定', `
    <p class="ev-title">${esc(ev.title)}</p>
    <p>${esc(when)}${ev.rec ? ' <span class="small muted">(くり返し)</span>' : ''}</p>
    ${ev.note ? `<p class="small">${esc(ev.note)}</p>` : ''}
    <p class="small muted">カレンダー: ${esc(calName(ev.cal))}</p>
    <label class="check"><input type="checkbox" data-ignore="${esc(ev.id)}" ${state.ignored[ev.id] ? 'checked' : ''}> この予定があっても「空き」として数える</label>
    <p class="small muted">「リマインダー的な予定」「行かなくてもいい予定」などに使います。くり返しの予定は全部の回が対象です。</p>`);
}

// ---- TimeTreeに予定を入れる ----
function ttCalendars() { return state.calendars.filter((c) => c.id.startsWith('tt:')); }
// 予定を入れるのは「自分用カレンダー」だけ(家族・シフトなど共有のカレンダーには入れない)
const OWN_CAL_NAME = '自分用カレンダー';
function ownCalendar() {
  const cals = ttCalendars();
  return cals.find((c) => c.name === OWN_CAL_NAME) || cals.find((c) => c.name.includes('自分用')) || null;
}
// 追加待ちの予定は、必ず自分用カレンダーに入れる
function fixPendingCalendar() {
  const own = ownCalendar();
  if (!own) return;
  for (const e of state.events) if (e.pending && e.cal !== own.id) e.cal = own.id;
}
function toTimeInput(t) { const d = new Date(t); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; }
function pendingEvents() { return state.events.filter((e) => e.pending); }

// 「＋ 予定」タブ。入力中の文字が消えないよう、フォームは一度だけ作り、下の部分だけ描き直す
function renderAdd() {
  const box = $('#add-box');
  const own = ownCalendar();
  const sig = own ? own.id + own.name : '';
  if (!own) {
    box.dataset.sig = '';
    box.innerHTML = `<div class="card"><p>TimeTreeの「${OWN_CAL_NAME}」が見つかりません。TimeTreeの予定を取り込み直してください。</p>
      <button type="button" class="btn primary wide" data-open="import">取り込む</button></div>`;
    $('#add-extra').innerHTML = '';
    return;
  }
  if (box.dataset.sig !== sig || !$('#add-form')) {
    const s = Math.ceil(now() / (30 * MIN)) * 30 * MIN;
    box.dataset.sig = sig;
    box.innerHTML = `
      <form id="add-form" class="add-form card" autocomplete="off">
        <input name="title" placeholder="予定の名前(例: 買い物)" required enterkeyhint="done">
        <div class="form-row"><span>日付</span><input type="date" name="date" value="${esc(dayKey(s))}" required></div>
        <div class="form-row"><span>時間</span><input type="time" name="start" value="${esc(toTimeInput(s))}" required> 〜 <input type="time" name="end" value="${esc(toTimeInput(s + 3600000))}" required></div>
        <label class="check"><input type="checkbox" name="allDay"> 終日</label>
        <input type="hidden" name="cal" value="${esc(own.id)}">
        <div class="form-row"><span>カレンダー</span><b>${esc(own.name)}</b></div>
        <input name="note" placeholder="メモ(なくてもOK)">
        <div id="add-slots"></div>
        <button type="submit" class="btn primary wide">TimeTreeに入れる</button>
      </form>`;
  }
  renderAddSlots();
  const pend = pendingEvents().sort((a, b) => a.s - b.s);
  $('#add-extra').innerHTML = pend.length ? `
    <h3>TimeTreeに追加待ち(${pend.length}件)</h3>
    <ul class="dlist">${pend.map((e) => `<li><button type="button" class="dl-head" data-ev="${esc(e.id)}" data-s="${e.s}"><span>${esc(e.title)}</span><span class="small muted">${esc(md(e.s))} ${e.allDay ? '終日' : esc(hhmm(e.s))}</span></button></li>`).join('')}</ul>
    <button type="button" class="btn wide" id="pending-copy">まとめてコピーしてTimeTreeを開く</button>
    <button type="button" class="btn wide" id="pending-done">TimeTreeに追加できた(取り込み直す)</button>` : `
    <p class="hint">入れた予定は、TimeTreeのブックマーク「TimeTree取込」→「コピーした予定をTimeTreeに追加」でTimeTreeに入ります。</p>`;
}

// 選んだ日の空き時間を並べて、押すと時間に入れる
function renderAddSlots() {
  const f = $('#add-form');
  const el = $('#add-slots');
  if (!f || !el || !f.date.value) return;
  const d = dayInfo(parseDayKey(f.date.value));
  el.innerHTML = d.free.length
    ? `<p class="small muted">この日の空き(押すと時間に入ります)</p><div class="chips wrap">${d.free.map((x) => `<button type="button" class="fchip" data-fill="${x.s}" data-fill-end="${x.e}">${esc(hhmm(x.s))}〜${esc(hhmm(x.e, d.day))}</button>`).join('')}</div>`
    : '<p class="small muted">この日は空き時間がありません</p>';
}

// 空き時間を押したとき: 「＋ 予定」タブに切り替えて、その時間を入れる
function openAdd(start, end) {
  closeSheet();
  state.ui.view = 'add';
  save();
  render();
  const f = $('#add-form');
  if (!f) return;
  fillTime(Number(start) || now(), Number(end) || 0);
  window.scrollTo({ top: 0 });
  f.title.focus();
}
function fillTime(s, end) {
  const f = $('#add-form');
  const e = end ? Math.min(end, s + 3600000) : s + 3600000;
  f.date.value = dayKey(s);
  f.start.value = toTimeInput(s);
  f.end.value = toTimeInput(e);
  f.allDay.checked = false;
  renderAddSlots();
}

// 追加待ちの予定を、ブックマークで読める形にしてコピーする
function pendingPayload() {
  fixPendingCalendar();
  const tz = (Intl.DateTimeFormat().resolvedOptions().timeZone) || 'Asia/Tokyo';
  return JSON.stringify({
    kind: 'aki-add', v: 1,
    items: pendingEvents().map((e) => ({ cal: e.cal.replace(/^tt:/, ''), title: e.title, allDay: !!e.allDay, s: e.s, e: e.e, tz, note: e.note || undefined })),
  });
}
async function copyPendingAndGuide() {
  const ok = await copyText(pendingPayload());
  // TimeTreeから戻ってきたら「追加できた?」と聞くための印
  state.ui.sentAt = now();
  save();
  openSheet('あと少し', `
    <p>${ok ? `追加する予定(${pendingEvents().length}件)をコピーしました。` : 'コピーできませんでした。'}</p>
    <ol class="steps">
      <li><a class="btn primary wide" href="${esc(timetreeLink() + '#aki-add=' + encodeURIComponent(pendingPayload()))}" target="_blank" rel="noopener">TimeTreeを開く</a></li>
      <li>ブックマーク「<b>TimeTree取込</b>」→「<b>コピーした予定をTimeTreeに追加</b>」→ 出てきた入力欄を長押しして「<b>ペースト</b>」→「OK」→「<b>追加する</b>」</li>
      <li>そのまま出てくる「コピー」を押して、このアプリで「取り込む」→「貼り付けて取り込む」</li>
    </ol>
    <p class="small muted">それまでは、この予定は「追加待ち」として空き時間から外して表示します。</p>
    <p class="small muted">ブックマークを押したとき「コピーした予定をTimeTreeに追加」が出ない・一番上に「第◯版」と出ないときは、ブックマークが古いので<a href="bookmarklet.html">登録し直して</a>ください。</p>`);
}

function openImport() {
  openSheet('予定を取り込む', `
    <ol class="steps">
      <li><a class="btn wide" href="${timetreeLink()}" target="_blank" rel="noopener">TimeTreeを開く</a></li>
      <li>ブックマーク「<b>TimeTree取込</b>」→「<b>コピー</b>」</li>
      <li><button type="button" class="btn primary wide" id="paste-import">貼り付けて取り込む</button></li>
    </ol>
    <div class="also">
      <b>シフトボードのシフトも入れる</b>
      <p class="small muted">ショートカット「シフトをコピー」を実行してから、上の「貼り付けて取り込む」。<a href="shiftboard.html">ショートカットの作り方(最初に1回)</a>${state.shiftboardAt ? `(前回: ${esc(md(state.shiftboardAt))})` : ''}</p>
    </div>
    <div class="also">
      <b>manabaの授業も入れる</b>
      <p class="small muted">manaba課題アプリの「時間割」→「授業の時間を『空き時間』アプリに送る」を押してから、上の「貼り付けて取り込む」。${state.classesAt ? `(前回: ${esc(md(state.classesAt))})` : ''}</p>
    </div>
    <details class="more">
      <summary>うまくいかないとき・その他</summary>
      <p><a href="bookmarklet.html">ブックマーク「TimeTree取込」の設定</a></p>
      <p class="small muted">貼り付けできないときは、ここに長押しで「ペースト」:</p>
      <textarea id="paste-area" rows="3"></textarea>
      <button type="button" class="btn wide" id="paste-area-import">この内容で取り込む</button>
      <p class="small muted">Googleカレンダーなどの .ics ファイルも読み込めます。</p>
      <label class="btn wide file-btn">.ics ファイルを選ぶ<input type="file" id="ics-file" accept=".ics,text/calendar" multiple hidden></label>
    </details>`);
}

function openSettings() {
  const s = state.settings;
  const opt = (vals, cur, fmt) => vals.map((v) => `<option value="${v}"${v === cur ? ' selected' : ''}>${fmt(v)}</option>`).join('');
  const cals = state.calendars.map((c) => {
    const n = state.events.filter((e) => e.cal === c.id).length;
    return `<li><label class="check"><input type="checkbox" data-cal="${esc(c.id)}" ${c.use !== false ? 'checked' : ''}> ${esc(c.name)} <span class="small muted">${esc(c.source)}・${n}件</span></label>
      ${c.source === 'ファイル' ? `<button type="button" class="link small danger" data-delcal="${esc(c.id)}">削除</button>` : ''}</li>`;
  }).join('');
  const ign = state.events.filter((e) => state.ignored[e.id]);
  openSheet('設定', `
    <h3>空き時間を数える時間帯</h3>
    <div class="form-row"><span>平日</span><input type="time" data-set="weekday.start" value="${esc(s.weekday.start)}"> 〜 <input type="time" data-set="weekday.end" value="${esc(s.weekday.end)}"></div>
    <div class="form-row"><span>土日</span><input type="time" data-set="weekend.start" value="${esc(s.weekend.start)}"> 〜 <input type="time" data-set="weekend.end" value="${esc(s.weekend.end)}"></div>
    <p class="small muted">終わりを 0:00 にすると24時まで。寝ている時間などを外せます。</p>
    <h3>空き時間の条件</h3>
    <div class="form-row"><span>短いすき間を除く</span><select data-set="minFree">${opt([15, 30, 60, 90, 120], s.minFree, (v) => `${v}分未満`)}</select></div>
    <div class="form-row"><span>予定の前後に空ける</span><select data-set="buffer">${opt([0, 15, 30, 45, 60, 90], s.buffer, (v) => (v ? `${v}分(移動など)` : 'なし'))}</select></div>
    <label class="check"><input type="checkbox" data-set="allDayBusy" ${s.allDayBusy ? 'checked' : ''}> 終日の予定がある日は空きなしにする</label>
    <label class="check"><input type="checkbox" data-set="komaFree" ${s.komaFree ? 'checked' : ''}> 授業と授業の間の空きコマも空き時間に数える</label>
    <h3>カレンダー</h3>
    ${cals ? `<p class="small muted">チェックを外したカレンダーの予定は、空き時間の計算に入れません(家族の予定など)。</p><ul class="cal-list">${cals}</ul>` : '<p class="small muted">まだ取り込んでいません。</p>'}
    ${ign.length ? `<h3>空きとして数える予定</h3><ul class="cal-list">${ign.map((e) => `<li><span>${esc(e.title)}</span> <button type="button" class="link small" data-unignore="${esc(e.id)}">元に戻す</button></li>`).join('')}</ul>` : ''}
    <h3>データ</h3>
    <p class="small muted">予定はこの端末の中だけに保存され、どこにも送信しません。</p>
    <button type="button" class="btn wide danger" id="clear-all">取り込んだ予定をすべて消す</button>`);
}

// ---- 取り込み ----
function applyImport(cals, events, replace, { timetree = true } = {}) {
  // replace(cal) が true のカレンダーの予定を入れ替える。チェックの状態は引き継ぐ
  const prevUse = Object.fromEntries(state.calendars.map((c) => [c.id, c.use]));
  state.calendars = state.calendars.filter((c) => !replace(c.id) && !cals.some((n) => n.id === c.id));
  state.events = state.events.filter((e) => !replace(e.cal) && !cals.some((n) => n.id === e.cal));
  for (const c of cals) state.calendars.push({ ...c, use: prevUse[c.id] ?? true });
  state.events.push(...events);
  // もう存在しない予定の「空きとして数える」は消す
  const ids = new Set(state.events.map((e) => e.id));
  for (const id of Object.keys(state.ignored)) if (!ids.has(id)) delete state.ignored[id];
  if (timetree) state.importedAt = now();
  save();
}

function importText(text) {
  let data;
  try { data = JSON.parse(String(text).trim()); } catch { data = null; }
  if (!data && /BEGIN:VCALENDAR/.test(text)) { importIcs(text, 'ics:paste', '貼り付けたカレンダー'); return true; }
  if (!data && isShiftboardText(text)) {
    const { calendars, events } = parseShiftboardText(text);
    applyImport(calendars, events, (id) => id === SB_CAL, { timetree: false });
    state.shiftboardAt = now();
    save();
    closeSheet();
    render();
    toast(`シフトボードのシフトを取り込みました(${events.length}件)`);
    return true;
  }
  if (data && data.kind === 'aki-classes') {
    const { calendars, events } = normalizeClasses(data);
    applyImport(calendars, events, (id) => id === CLASS_CAL, { timetree: false });
    state.classesAt = now();
    save();
    closeSheet();
    render();
    toast(`授業の時間を取り込みました(${events.length}回分)`);
    return true;
  }
  if (!data || data.kind !== 'aki-timetree') {
    toast('取り込めるデータではありません。TimeTreeのブックマークか、manabaアプリの「空き時間アプリに送る」でコピーしてから押してください');
    return false;
  }
  const { calendars, events } = normalizeTimeTree(data);
  // 追加待ちの予定は、TimeTreeに入った(同じ名前・同じ開始の予定がある)ものだけ消す
  // 同じ名前(前後の空白は無視)で、開始が同じ分の予定があれば「入った」とみなす
  const key = (e) => `${String(e.title).trim()}|${Math.round(e.s / MIN)}`;
  const has = new Set(events.map(key));
  const stillPending = pendingEvents().filter((p) => !has.has(key(p)));
  applyImport(calendars, events, (id) => id.startsWith('tt:'));
  state.events.push(...stillPending);
  save();
  closeSheet();
  render();
  toast(`取り込みました(${calendars.length}カレンダー・${events.length}件)${stillPending.length ? ` ・追加待ち ${stillPending.length}件` : ''}`);
  return true;
}

function importIcs(text, calId, name) {
  const { calendars, events } = parseIcs(text, calId, name);
  applyImport(calendars, events, (id) => id === calId);
  closeSheet();
  render();
  toast(`「${calendars[0].name}」を読み込みました(${events.length}件)`);
}

function hashId(s) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}

// ---- 操作 ----
document.addEventListener('click', async (e) => {
  const t = e.target.closest('button, [data-close]');
  if (!t) return;
  if (t.matches('[data-close]')) { closeSheet(); return; }
  if (t.id === 'btn-import' || t.dataset.open === 'import') { openImport(); return; }
  if (t.id === 'btn-settings') { openSettings(); return; }
  if (t.dataset.view) {
    state.ui.view = t.dataset.view;
    if (t.dataset.shiftReset) state.ui.shiftOffset = 0;
    save(); render(); window.scrollTo({ top: 0 });
    return;
  }
  if (t.dataset.shiftweek !== undefined) {
    state.ui.shiftOffset = t.dataset.shiftweek === '0' ? 0 : (state.ui.shiftOffset || 0) + Number(t.dataset.shiftweek);
    save(); render();
    return;
  }
  if (t.id === 'shift-regen') { const ta = $('#shift-text'); ta.value = ta.dataset.gen; render(); return; }
  if (t.id === 'shift-copy') { toast((await copyText($('#shift-text').value)) ? 'コピーしました。LINEに貼り付けて送ってください' : 'コピーできませんでした'); return; }
  if (t.dataset.week !== undefined) { state.ui.weekOffset = t.dataset.week === '0' ? 0 : Math.max(0, (state.ui.weekOffset || 0) + Number(t.dataset.week)); save(); render(); return; }
  if (t.dataset.month !== undefined) { state.ui.monthOffset = t.dataset.month === '0' ? 0 : (state.ui.monthOffset || 0) + Number(t.dataset.month); save(); render(); return; }
  if (t.dataset.min) { state.ui.listMin = Number(t.dataset.min); save(); render(); return; }
  if (t.dataset.add !== undefined) { openAdd(t.dataset.add, t.dataset.addEnd); return; }
  if (t.dataset.fill !== undefined) { fillTime(Number(t.dataset.fill), Number(t.dataset.fillEnd)); return; }
  if (t.id === 'pending-copy') { copyPendingAndGuide(); return; }
  if (t.id === 'pending-done') {
    // ブックマークで「コピー」してあれば、そのまま取り込み直す(TimeTreeに入った予定がアプリに出る)
    let text = '';
    try { text = await navigator.clipboard.readText(); } catch { text = ''; }
    let data = null;
    try { data = JSON.parse(String(text).trim()); } catch { data = null; }
    if (data && data.kind === 'aki-timetree') { importText(text); markPendingDone(true); return; }
    markPendingDone();
    return;
  }
  if (t.id === 'pending-not-yet') { state.ui.sentAt = null; save(); closeSheet(); return; }
  if (t.dataset.unpend) {
    state.events = state.events.filter((x) => x.id !== t.dataset.unpend);
    save(); closeSheet(); render(); toast('やめました');
    return;
  }
  if (t.dataset.calchip) {
    const c = state.calendars.find((x) => x.id === t.dataset.calchip);
    if (c) { c.use = c.use === false; save(); render(); }
    return;
  }
  if (t.dataset.ev) { openEvent(t.dataset.ev, t.dataset.s); return; }
  if (t.dataset.day) { openDay(Number(t.dataset.day)); return; }
  if (t.dataset.copy) { toast((await copyText(t.dataset.copy)) ? 'コピーしました' : 'コピーできませんでした'); return; }
  if (t.id === 'copy-list') {
    const text = shareText(filteredDays(state.ui.listMin || 60));
    if (!text) { toast('この条件の空き時間はありません'); return; }
    toast((await copyText(text)) ? 'コピーしました' : 'コピーできませんでした');
    return;
  }
  if (t.id === 'paste-import') {
    let text = '';
    try { text = await navigator.clipboard.readText(); } catch { toast('貼り付けできませんでした。「うまく貼り付けられないとき」の欄を使ってください'); return; }
    importText(text);
    return;
  }
  if (t.id === 'paste-area-import') { importText($('#paste-area').value); return; }
  if (t.dataset.unignore) { delete state.ignored[t.dataset.unignore]; save(); render(); openSettings(); return; }
  if (t.dataset.delcal) {
    if (!confirm('このカレンダーを削除しますか?')) return;
    const id = t.dataset.delcal;
    state.calendars = state.calendars.filter((c) => c.id !== id);
    state.events = state.events.filter((x) => x.cal !== id);
    save(); render(); openSettings();
    return;
  }
  if (t.id === 'clear-all') {
    if (!confirm('取り込んだ予定と設定したカレンダーをすべて消しますか?')) return;
    state.calendars = []; state.events = []; state.ignored = {}; state.importedAt = null;
    save(); closeSheet(); render();
  }
});

document.addEventListener('change', async (e) => {
  const t = e.target;
  if (t.form && t.form.id === 'add-form') { if (t.name === 'date') renderAddSlots(); return; }
  if (t.dataset.set) {
    const path = t.dataset.set.split('.');
    let v = t.type === 'checkbox' ? t.checked : t.value;
    if (t.tagName === 'SELECT') v = Number(v);
    if (t.type === 'time' && !v) return;
    if (path.length === 2) state.settings[path[0]][path[1]] = v;
    else state.settings[path[0]] = v;
    save(); render();
    return;
  }
  if (t.dataset.cal) {
    const c = state.calendars.find((x) => x.id === t.dataset.cal);
    if (c) c.use = t.checked;
    save(); render();
    return;
  }
  if (t.dataset.ignore) {
    if (t.checked) state.ignored[t.dataset.ignore] = true;
    else delete state.ignored[t.dataset.ignore];
    save(); render();
    return;
  }
  if (t.id === 'ics-file') {
    for (const f of t.files) {
      const text = await f.text();
      importIcs(text, 'ics:' + hashId(f.name), f.name.replace(/\.ics$/i, ''));
    }
  }
});

document.addEventListener('submit', (e) => {
  if (e.target.id !== 'add-form') return;
  e.preventDefault();
  const f = e.target;
  const title = f.title.value.trim();
  if (!title) return;
  const day = parseDayKey(f.date.value);
  const allDay = f.allDay.checked;
  let s = allDay ? day : day + hm(f.start.value) * MIN;
  let en = allDay ? addDays(day, 1) : day + hm(f.end.value) * MIN;
  if (!allDay && en <= s) { toast('終わりの時刻を開始より後にしてください'); return; }
  const own = ownCalendar();
  if (!own) { toast(`「${OWN_CAL_NAME}」が見つかりません`); return; }
  state.events.push({ id: `p:${Date.now().toString(36)}`, cal: own.id, title, allDay, s, e: en, note: f.note.value.trim() || undefined, pending: true });
  f.title.value = '';
  f.note.value = '';
  save();
  render();
  copyPendingAndGuide();
});

// 下に引いて閉じる代わりに、外側を押したら閉じる
$('#sheet').addEventListener('click', (e) => { if (e.target.id === 'sheet') closeSheet(); });

// Safari で開いたとき用: #import=... で直接取り込む
function importFromHash() {
  const m = location.hash.match(/^#import=(.+)$/);
  if (!m) return;
  history.replaceState(null, '', location.pathname + location.search);
  try { importText(decodeURIComponent(m[1])); } catch { toast('取り込めませんでした'); }
}

// manaba課題アプリと保存場所が同じとき(Safari・パソコンなど)は、時間割を自動で読む。
// iPhoneのホーム画面アプリどうしは保存場所が別なので、そのときはコピー&貼り付けで渡す。
function syncClassesFromManaba() {
  if (typeof classEventsForAki !== 'function') return;
  let mb = null;
  try { mb = JSON.parse(localStorage.getItem('manabaPwa')); } catch { mb = null; }
  if (!mb || !mb.timetable) return;
  const items = classEventsForAki(mb, dayKey(addDays(startOfDay(now()), -1)));
  if (!items.length) return;
  const sig = hashId(JSON.stringify(items.map((x) => [x.date, x.start, x.end, x.title, x.room])));
  if (sig === state.classesSig && state.calendars.some((c) => c.id === CLASS_CAL)) return;
  const { calendars, events } = normalizeClasses({ items });
  applyImport(calendars, events, (id) => id === CLASS_CAL, { timetree: false });
  state.classesAt = now();
  state.classesSig = sig;
  save();
}

syncClassesFromManaba();
render();
importFromHash();
// 時間がたつと「これから」の空きが変わるので、1分ごと・画面に戻ったときに描き直す
setInterval(() => { if (!document.hidden && !$('#sheet').open) render(); }, 60000);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) return;
  render();
  askPendingDone();
});

// 追加待ちを「追加できた」にする: 次にTimeTreeを取り込むまでは、ふつうの予定として空き時間から外しておく
function markPendingDone(quiet) {
  const n = pendingEvents().length;
  for (const e of state.events) if (e.pending) { e.pending = false; e.added = true; }
  state.ui.sentAt = null;
  save();
  closeSheet();
  render();
  if (n && !quiet) toast(`追加待ちから消しました(${n}件)。TimeTreeを取り込み直すと、TimeTreeの予定として出ます`);
}

// TimeTreeから戻ってきたとき、追加待ちがあれば「追加できた?」と聞く
function askPendingDone() {
  const sent = state.ui.sentAt;
  if (!sent || !pendingEvents().length || now() - sent < 5000 || $('#sheet').open) return;
  openSheet('TimeTreeに追加できましたか?', `
    <ul class="timeline">${pendingEvents().sort((a, b) => a.s - b.s).map((e) => `<li class="tl tl-pending"><span class="tt">${esc(md(e.s))} ${e.allDay ? '終日' : esc(hhmm(e.s))}</span>${esc(e.title)}</li>`).join('')}</ul>
    <button type="button" class="btn primary wide" id="pending-done">追加できた(取り込み直す)</button>
    <button type="button" class="btn wide" id="pending-not-yet">まだ</button>`);
}

if ('serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
