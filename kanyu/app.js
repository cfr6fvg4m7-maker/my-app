// 勧誘ノート: サッカー部の新入部員(高校生)の勧誘を管理する。データはこの端末の localStorage('kanyu')に保存し、
// スプレッドシートとつないでいるときは、そこを通してパソコン・スマホで同じ中身にする(下の「同期」)。
'use strict';

const KEY = 'kanyu';
const ST = [
  ['lead', '気になる'], ['contact', '連絡中'], ['visit', '練習参加予定'], ['visited', '練習参加済み'],
  ['apply', '受験・出願予定'], ['join', '入部確定'], ['no', '見送り'],
];
const ST_NAME = Object.fromEntries(ST);
const ACTIVE = ['lead', 'contact', 'visit', 'visited', 'apply'];
// 申込ページで聞く項目(申込の文章の「見出し: 中身」と同じ見出し)
const INFO = [
  ['kana', 'フリガナ'], ['team3', '3種所属'], ['team2', '2種所属'], ['school', '出身高校'], ['jhs', '出身中学'],
  ['height', '身長'], ['weight', '体重'], ['pos', '希望ポジション'], ['emergency', '緊急連絡先'], ['faculty', '希望学部'], ['route', '入試方法'],
];
const QUIET_DAYS = 14; // これだけ連絡していないと「連絡する人」に出す

const DEFAULT_TPLS = [
  { id: 't1', name: '初回のあいさつ', body: '{名前}さん\n\nはじめまして。{部名}の{差出人}です。\n突然の連絡失礼します。{高校}でのプレーを見て、ぜひ一度うちの練習に参加してもらえたらと思い連絡しました。\n\n雰囲気を知ってもらうだけでも大丈夫です。気になることがあれば何でも聞いてください!\n練習参加の申込はこちらからできます👇\n{申込ページ}' },
  { id: 't2', name: '練習参加のご案内', body: '{名前}さん\n\n{部名}の{差出人}です。練習参加の申込ありがとうございます!\n\n📅 日にち: {日付}\n⏰ 時間: {時間}\n📍 場所: {場所}\n🚩 集合: {集合}\n🎒 持ち物: {持ち物}\n\n当日は部員が案内します。わからないことがあれば、このLINEに連絡してください。' },
  { id: 't3', name: '前日のリマインド', body: '{名前}さん\n\n明日 {日付} の練習、よろしくお願いします!\n⏰ {時間} / 🚩 {集合}\n🎒 {持ち物}\n\n気をつけて来てください。都合が悪くなったら遠慮なく連絡してください。\n{部名} {差出人}' },
  { id: 't4', name: '練習参加のお礼', body: '{名前}さん\n\n今日は練習に参加してくれてありがとうございました!{部名}の{差出人}です。\n実際にやってみてどうでしたか?気になったこと・聞きたいことがあれば何でも聞いてください。\nまたいつでも練習に来てください!' },
  { id: 't5', name: '久しぶりの連絡', body: '{名前}さん\n\nお久しぶりです。{部名}の{差出人}です。\n受験や部活は順調ですか?\nよければ、また練習に来てください。参加できる日はこちらから選べます👇\n{申込ページ}' },
  { id: 't6', name: '合格おめでとう', body: '{名前}さん\n\n合格おめでとうございます🎉 {部名}の{差出人}です。\n4月から一緒にサッカーができるのを部員一同楽しみにしています!\n入部の手続きや、春休み中の練習参加について、あらためて連絡します。' },
];

const newKey = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => 'abcdefghijkmnpqrstuvwxyz23456789'[b % 32]).join('');
let S = load();
if (!S.set.key) { S.set.key = newKey(); }
let tab = 'home';
let filter = 'active';

function load() {
  let d = {};
  try { d = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { d = {}; }
  return {
    people: d.people || [], visits: d.visits || [], removed: d.removed || [],
    // いったん入れて外した「入試のリマインド」(t7)が残っていたら消す
    tpls: (d.tpls || DEFAULT_TPLS.map((t) => ({ ...t }))).filter((t) => !(t.id === 't7' && t.name === '入試のリマインド')),
    set: { club: '', me: '', place: '', time: '', meet: '', bring: 'スパイク・トレーニングシューズ・すね当て・飲み物・着替え', staff: '', dates: '', gas: '', key: '', lastRecv: 0, ...(d.set || {}) },
  };
}
function save() { localStorage.setItem(KEY, JSON.stringify(S)); syncSoon(); }

// ---------- 小さな道具 ----------
const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const pad = (n) => String(n).padStart(2, '0');
const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const today = () => ymd(new Date());
const addDays = (s, n) => { const [y, m, d] = s.split('-').map(Number); return ymd(new Date(y, m - 1, d + n)); };
const WD = '日月火水木金土';
const wd = (s) => { const [y, m, d] = s.split('-').map(Number); return WD[new Date(y, m - 1, d).getDay()]; };
const md = (s) => s ? `${+s.slice(5, 7)}/${+s.slice(8, 10)}(${wd(s)})` : '';
const mdLong = (s) => s ? `${+s.slice(5, 7)}月${+s.slice(8, 10)}日(${wd(s)})` : '';
const daysBetween = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
const norm = (s) => String(s || '').replace(/[\s　]/g, '');
const schoolKey = (s) => norm(s).replace(/高等学校/g, '高校').replace(/サッカー部$/, '').toUpperCase();
const kanaKey = (s) => norm(s).replace(/[\u30a1-\u30f6]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));
const surname = (s) => { const t = String(s || '').trim().split(/[\s　]+/); return t.length > 1 ? t[0] : ''; };
// 同じ人か: 名前が同じ / ふりがなが同じ / 名字だけ書いて名前を高校の欄に書いた / 名字と高校が同じ(漢字の書き違い)
function samePerson(a, b) {
  if (norm(a.name) === norm(b.name)) return true;
  const ka = kanaKey(a.kana), kb = kanaKey(b.kana);
  if (ka && kb) return ka === kb;
  if (splitName(a, b) || splitName(b, a)) return true;
  const sa = schoolKey(a.school || a.team2), fa = surname(a.name);
  return !!fa && fa === surname(b.name) && !!sa && sa === schoolKey(b.school || b.team2);
}
const splitName = (a, b) => !!(a.school || a.team2) && norm(a.name) + norm(a.school || a.team2) === norm(b.name);
// 同じ人が2人になっていたら1人にまとめる(練習の予定・記録も)。消すほうの名前は名簿シート・Excel からも消す
function mergeDupes() {
  let n = 0;
  const score = (p) => (p.kana ? 2 : 0) + (String(p.id).startsWith('r') ? 2 : 0) + (p.result ? 1 : 0) + (p.pos ? 1 : 0);
  for (let i = 0; i < S.people.length; i++) {
    for (let j = i + 1; j < S.people.length; j++) {
      const a = S.people[i], b = S.people[j];
      if (!samePerson(a, b)) continue;
      const [keep, drop] = score(b) > score(a) ? [b, a] : [a, b];
      const split = splitName(drop, keep);
      for (const v of S.visits) if (v.pid === drop.id) v.pid = keep.id;
      S.visits = S.visits.filter((v, k, all) => all.findIndex((w) => w.pid === v.pid && w.date === v.date) === k);
      for (const [k, v] of Object.entries(drop)) {
        if (['id', 'name', 'log', 'created', 'status'].includes(k) || (split && (k === 'school' || k === 'team2'))) continue;
        if (v && !keep[k]) keep[k] = v;
      }
      if (drop.status === 'join' && keep.status !== 'no') keep.status = 'join';
      keep.log = [...(keep.log || []), ...(drop.log || [])].sort((x, y) => String(x.at).localeCompare(String(y.at)));
      if (norm(drop.name) !== norm(keep.name) && !S.removed.some((x) => x.id === 'x' + norm(drop.name))) S.removed.push({ id: 'x' + norm(drop.name), name: drop.name });
      S.people = S.people.filter((x) => x !== drop);
      n++; i = -1; break;
    }
  }
  return n;
}
const person = (id) => S.people.find((p) => p.id === id);
const visitsOf = (pid) => S.visits.filter((v) => v.pid === pid).sort((a, b) => a.date.localeCompare(b.date));
const lastContact = (p) => (p.log || []).reduce((m, l) => (l.at > m ? l.at : m), p.created || '');
const badge = (st) => `<span class="badge s-${st}">${esc(ST_NAME[st] || st)}</span>`;
const schoolOf = (p) => p.school || p.team2 || '';
const subOf = (p) => [schoolOf(p), p.grade, p.pos, p.route].filter(Boolean).join('・');

function toast(msg) {
  const t = $('#toast');
  t.textContent = msg; t.hidden = false;
  clearTimeout(toast.t); toast.t = setTimeout(() => { t.hidden = true; }, 2500);
}
async function copy(text) {
  try { await navigator.clipboard.writeText(text); toast('コピーしました'); return true; } catch (e) {
    const ta = document.createElement('textarea'); ta.value = text; document.body.append(ta); ta.select();
    const ok = document.execCommand('copy'); ta.remove(); toast(ok ? 'コピーしました' : 'コピーできませんでした'); return ok;
  }
}
function openLine(text) { location.href = 'https://line.me/R/share?text=' + encodeURIComponent(text); }
function download(name, text, type) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name;
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
function addLog(p, text) { (p.log = p.log || []).push({ at: today(), text }); }
// 状況は前にだけ進める(見送り・入部確定は自動で変えない)
function advance(p, to) {
  const order = ST.map((s) => s[0]);
  if (['join', 'no'].includes(p.status)) return;
  if (order.indexOf(to) > order.indexOf(p.status)) p.status = to;
}

// ---------- 申込ページ ----------
// 練習日: 1行に1つ「2026-12-18 18:00〜20:00 / 練習試合 vs 〇〇 / 会場」(種類・会場はないこともある)
function parseDates(text) {
  return String(text || '').split(/\n/).map((l) => l.trim()).map((l) => {
    const m = l.match(/(\d{4})[-/](\d{1,2})[-/](\d{1,2})\s*(.*)$/);
    if (!m) return null;
    const [time = '', kind = '', place = ''] = m[4].split(/\s+\/\s+|^\/\s+/).map((x) => x.trim());
    return { date: `${m[1]}-${pad(m[2])}-${pad(m[3])}`, time, kind, place };
  }).filter(Boolean);
}
const fmtDate = (d) => [`${d.date} ${d.time || ''}`.trim()].concat(d.kind || d.place ? [d.kind || '練習', d.place || ''] : []).join(' / ').trim();
const isMatch = (d) => !!d.kind && d.kind !== '練習';
// 「18:00〜20:00 【練習試合 vs 〇〇】 @会場」
const dateInfo = (d) => [d.time, isMatch(d) ? `【${d.kind}】` : '', d.place ? '@' + d.place : ''].filter(Boolean).join(' ');
const dateOf = (date) => parseDates(S.set.dates).find((x) => x.date === date);
const DEFAULT_PLACE = '文教大学第3グラウンド';
const clean = (s) => String(s || '').replace(/[,|_]/g, ' ').replace(/\s+\/\s+/g, ' ').trim();
// 部のスプレッドシート(この URL のとき)は、短いリンク(a/・j/)にする。部名・練習日などはフォームがスプレッドシートから読む
const SHORT_GAS = 'https://script.google.com/macros/s/AKfycbwRUTAI61NxhXMlEKo8gGmP9q52TNyNSULE6q0h6arK_4Vv2XkOMG4uVZZk1oDWyny8Zw/exec';
function applyUrl() {
  if (String(S.set.gas || '').trim() === SHORT_GAS) return new URL('a/', location.href).toString();
  const u = new URL('apply.html', location.href);
  u.search = '';
  const p = new URLSearchParams();
  if (S.set.club) p.set('c', S.set.club);
  if (S.set.me) p.set('f', S.set.me);
  if (S.set.place) p.set('p', S.set.place);
  if (gasOk(S.set.gas)) p.set('u', S.set.gas.trim());
  const ds = parseDates(S.set.dates).filter((d) => d.date >= today());
  if (ds.length) p.set('d', ds.map((d) => d.date + '_' + clean(d.time) + (d.kind || d.place ? '|' + clean(d.kind) + '|' + clean(d.place) : '')).join(','));
  u.search = p.toString();
  return u.toString();
}
// 入部予定の人用の練習参加フォーム(名前・高校・参加したい日だけ。集合・持ち物も出す)
function joinUrl() {
  if (String(S.set.gas || '').trim() === SHORT_GAS) return new URL('j/', location.href).toString();
  const u = new URL(applyUrl());
  u.searchParams.set('t', 'join');
  u.searchParams.delete('f');
  if (S.set.meet) u.searchParams.set('g', S.set.meet);
  if (S.set.bring) u.searchParams.set('b', S.set.bring);
  return u.toString();
}

// 高校生から届いた「【練習参加申込】」の文章を読む
function parseApply(text) {
  if (!/(練習参加|入部)申込】/.test(text)) return null;
  const get = (k) => { const m = text.match(new RegExp('^\\s*' + k + '\\s*[:：]\\s*(.*)$', 'm')); return m ? m[1].trim() : ''; };
  const name = get('名前');
  if (!name) return null;
  const dates = [];
  const dl = get('希望日');
  const re = /(\d{4})\/(\d{1,2})\/(\d{1,2})(?:\([^)]*\))?\s*(\d{1,2}:\d{2}(?:\s*[〜~～-]\s*\d{1,2}:\d{2})?|時間未定)?/g;
  let m;
  while ((m = re.exec(dl))) dates.push({ date: `${m[1]}-${pad(m[2])}-${pad(m[3])}`, time: m[4] || '' });
  const a = { name, kind: get('申込'), contact: get('連絡先'), note: get('ひとこと'), dates };
  for (const [k, label] of INFO) a[k] = get(label);
  // 前の形の申込(ふりがな・高校・ポジション・学年)も読む
  a.kana = a.kana || get('ふりがな'); a.school = a.school || get('高校'); a.pos = a.pos || get('ポジション'); a.grade = get('学年');
  return a;
}
function importApply(text, quiet, gid) {
  const a = parseApply(text);
  if (!a) { if (quiet) return null; alert('「【練習体験・入部申込】」の文章が見つかりませんでした。高校生から届いたLINEの文章を全部コピーしてから押してください。'); return; }
  let p = S.people.find((x) => norm(x.name) === norm(a.name) && (!x.school || !a.school || norm(x.school) === norm(a.school)));
  if (!p) { // 名字だけ・漢字の書き違いでも、同じ人が1人だけならその人にする
    const c = S.people.filter((x) => samePerson(x, a));
    if (c.length === 1) { p = c[0]; if (splitName(a, p)) { a.school = ''; a.team2 = ''; } }
  }
  const isNew = !p;
  // スプレッドシートから受け取った申込は、申込の番号から id を作る(2台で同時に受け取っても同じ人になる)
  if (!p) { p = { id: gid ? 'g' + gid : uid(), name: a.name, status: 'lead', created: today(), log: [] }; S.people.push(p); }
  S.removed = S.removed.filter((x) => x.id !== 'x' + norm(a.name)); // 申込が来たら、前に消した人でもまた出す
  // 申込に書いてあることを新しい内容として入れる(空の項目は今のまま)
  for (const k of ['kind', 'grade', 'contact', ...INFO.map((x) => x[0])]) if (a[k]) p[k] = a[k];
  const added = [];
  for (const d of a.dates) {
    if (S.visits.some((v) => v.pid === p.id && v.date === d.date)) continue;
    const sd = dateOf(d.date) || {}; // 練習日の会場・種類(練習試合など)も入れる
    S.visits.push({ id: gid ? `g${gid}_${d.date}` : uid(), pid: p.id, date: d.date, time: d.time || sd.time || '', place: sd.place || '', note: isMatch(sd) ? sd.kind : '', state: 'plan' });
    added.push(md(d.date));
  }
  addLog(p, (a.kind ? `${a.kind}の` : '') + '申込が届いた' + (added.length ? `(${added.join('、')})` : '') + (a.note ? `\n「${a.note}」` : ''));
  if (a.kind === '入部予定' && p.status !== 'no') p.status = 'join';
  else advance(p, a.dates.length ? 'visit' : 'contact');
  if (!p.next) p.next = today();
  save(); render();
  if (quiet) return p;
  toast(`${p.name}さんの申込を${isNew ? '追加' : '取り込み'}しました` + (added.length ? `(${added.join('、')})` : ''));
  openView(p.id);
  return p;
}

// ---------- 申込の自動受け取り(Googleスプレッドシート + Apps Script。kanyu/gas.js) ----------
const gasOk = (u) => /^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(String(u || '').trim());
async function gasGet(after) {
  const u = new URL(S.set.gas.trim());
  u.searchParams.set('key', S.set.key);
  u.searchParams.set('after', String(after));
  const res = await fetch(u.toString());
  const j = await res.json();
  if (!j.ok) throw new Error(j.error === 'key' ? '合言葉が合いません(コードをコピーし直して、もう一度デプロイしてください)' : 'エラー');
  return j;
}
// スプレッドシートの「名簿」シートから: 合否を人に入れる(合否に「入部」があれば入部確定)。名簿にだけいる人はアプリに足す。
// 名簿シートが元なので、アプリで消した人も名簿シートに残っていればまた入る
const isPass = (p) => /合格/.test(p.result || '') && !/不合格/.test(p.result);
function applyRoster(rows) {
  let added = 0, changed = 0;
  for (const r of rows || []) {
    if (!r.name || S.removed.some((x) => x.id === 'x' + norm(r.name))) continue; // アプリで消した人はもう入れない
    let p = S.people.find((x) => norm(x.name) === norm(r.name) || (r.kana && x.kana && norm(x.kana) === norm(r.kana)));
    if (!p) {
      p = { id: 'r' + norm(r.name), name: r.name, status: 'contact', created: today(), log: [{ at: today(), text: 'スプレッドシートの名簿から入った' }] };
      if (S.people.some((x) => x.id === p.id)) continue;
      S.people.push(p); added++;
      if (r.note) p.memo = r.note;
    }
    if (!p.kana && r.kana) p.kana = r.kana;
    if (!p.team2 && !p.school && r.team) p.team2 = r.team;
    if (!p.pos && r.pos) p.pos = r.pos;
    if (!p.faculty && r.faculty) p.faculty = r.faculty;
    // 名簿シートの合否が変わったときだけ入れる(アプリで直した合否は、名簿シートに入るまでそのまま)
    if ((p.rres ?? p.result ?? '') !== r.result) {
      if ((p.result || '') !== r.result) {
        if (r.result) addLog(p, `合否: ${r.result}(スプレッドシート)`);
        p.result = r.result; changed++;
      }
    }
    p.rres = r.result;
    if (/入部/.test(r.result) && p.status !== 'join') { p.status = 'join'; changed++; }
  }
  return { added, changed };
}
let receiving = false;
async function receive(manual) {
  if (!gasOk(S.set.gas) || receiving) { if (manual && !gasOk(S.set.gas)) { showTab('set'); $('#gas-setup').open = true; $('#auto').scrollIntoView(); } return; }
  receiving = true;
  const btn = $('#btn-recv'); btn.disabled = true;
  try {
    const j = await gasGet(S.set.lastRecv || 0);
    const items = j.items || [];
    const names = [];
    for (const it of items.sort((a, b) => a.id - b.id)) {
      const p = importApply(it.text, true, it.id);
      if (p) names.push(p.name);
      S.set.lastRecv = Math.max(S.set.lastRecv || 0, it.id);
    }
    const rc = applyRoster(j.roster);
    mergeDupes();
    S.set.lastCheck = new Date().toISOString();
    save(); render();
    const rmsg = [rc.added ? `名簿シートから ${rc.added}人` : '', rc.changed ? `合否の変更 ${rc.changed}件` : ''].filter(Boolean).join('・');
    if (names.length) toast(`新しい申込 ${names.length}件: ${names.join('、')}` + (rmsg ? `(${rmsg})` : ''));
    else if (rmsg) toast(rmsg);
    else if (manual) toast('新しい申込はありません');
  } catch (e) {
    if (manual) alert('受け取れませんでした: ' + e.message);
  } finally {
    receiving = false; btn.disabled = false; renderRecv();
  }
}
function renderRecv() {
  const on = gasOk(S.set.gas);
  const tm = (v) => new Date(v).toLocaleTimeString('ja-JP', { hour: '2-digit', minute: '2-digit' });
  const last = [S.set.lastCheck, S.set.lastSync].filter(Boolean).sort().pop();
  $('#recv-state').textContent = on
    ? '申込は自動で受け取り、パソコン・スマホで同じ中身になります' + (last ? `(最後に確かめた時刻 ${tm(last)})` : '')
    : 'スプレッドシートにつなぐと、申込が自動で入ります(設定の「スプレッドシート」)。';
  $('#btn-recv').textContent = on ? '今すぐ受け取る' : 'つなぎ方を見る';
  $('#gas-state').textContent = on ? 'つながっています ✓' : 'まだつながっていません';
  $('#gas-state').className = 'msg small' + (on ? ' ok' : '');
  if (!on) $('#gas-setup').open = true;
}
// ---------- 同期: パソコン・スマホで同じ中身にする(gas.js の隠しシート「アプリ」) ----------
// 前に同期したときの中身(base)を覚えておき、base から変わった方を残す(両方変えたときはこの端末の方)。
// 消したものも base と比べて分かる。名簿の人・練習の予定・ひな形は1件ずつ、設定は項目ごとに比べる
const SYNC_KEY = 'kanyu-sync';
const SYNC_SET = ['club', 'me', 'place', 'time', 'meet', 'bring', 'staff', 'dates'];
const LISTS = ['people', 'visits', 'tpls', 'removed'];
function snap() {
  const set = {};
  for (const k of SYNC_SET) set[k] = S.set[k] || '';
  set.lastRecv = S.set.lastRecv || 0;
  return JSON.parse(JSON.stringify({ people: S.people, visits: S.visits, tpls: S.tpls, removed: S.removed, set }));
}
function mergeData(local, base, remote) {
  const J = (x) => JSON.stringify(x);
  const out = { set: {} };
  for (const name of LISTS) {
    const L = new Map(local[name].map((x) => [x.id, x]));
    const B = new Map(((base && base[name]) || []).map((x) => [x.id, x]));
    const R = new Map(((remote && remote[name]) || []).map((x) => [x.id, x]));
    const ids = [...new Set([...R.keys(), ...L.keys()])];
    out[name] = ids.map((id) => {
      const l = L.get(id), b = B.get(id), r = R.get(id);
      if (J(l) === J(b)) return r; // こちらは変えていない → 向こうのまま(向こうで消していれば消える)
      if (J(r) === J(b)) return l; // 向こうは変えていない → こちらのまま
      return l || r; // 両方変えた → こちら(こちらで消して向こうで変えたなら向こう)
    }).filter(Boolean);
  }
  for (const k of SYNC_SET) {
    const l = local.set[k] || '', b = base ? base.set[k] || '' : '', r = (remote && remote.set[k]) || '';
    out.set[k] = l === b ? r : r === b ? l : (base ? l : r || l); // 初めての同期で両方に入っていたら、先に保存してあった方
  }
  out.set.lastRecv = Math.max(local.set.lastRecv || 0, (remote && remote.set.lastRecv) || 0);
  if (!base) dedupe(out);
  return out;
}
// 初めて同期するとき: 前から2台それぞれに入っていた同じ人(名前・高校が同じ)を1人にまとめる
function dedupe(d) {
  const kept = [], alias = {};
  d.people = d.people.filter((p) => {
    const q = kept.find((x) => norm(x.name) === norm(p.name) && (!x.school || !p.school || norm(x.school) === norm(p.school)));
    if (!q) { kept.push(p); return true; }
    alias[p.id] = q.id;
    for (const [f, v] of Object.entries(p)) if (v && !q[f]) q[f] = v;
    const seen = new Set((q.log || []).map((l) => l.at + l.text));
    q.log = [...(q.log || []), ...(p.log || []).filter((l) => !seen.has(l.at + l.text))].sort((a, b) => a.at.localeCompare(b.at));
    return false;
  });
  const vs = new Set();
  d.visits = d.visits.map((v) => (alias[v.pid] ? { ...v, pid: alias[v.pid] } : v))
    .filter((v) => { const k = v.pid + v.date; return vs.has(k) ? false : vs.add(k); });
}
function useData(d) {
  S.people = d.people; S.visits = d.visits; S.tpls = d.tpls.length ? d.tpls : S.tpls; S.removed = d.removed || [];
  for (const k of SYNC_SET) S.set[k] = d.set[k];
  S.set.lastRecv = d.set.lastRecv;
  localStorage.setItem(KEY, JSON.stringify(S));
}
let syncing = null, syncTimer = 0;
function syncSoon() { clearTimeout(syncTimer); if (gasOk(S.set.gas)) syncTimer = setTimeout(() => sync(), 1500); }
function sync() {
  if (!gasOk(S.set.gas)) return Promise.resolve();
  if (!syncing) syncing = doSync().finally(() => { syncing = null; });
  return syncing;
}
async function doSync() {
  clearTimeout(syncTimer);
  let base = null;
  try { base = JSON.parse(localStorage.getItem(SYNC_KEY)); } catch (e) { base = null; }
  const mine = base && base.gas === S.set.gas.trim() ? base : null; // 別のスプレッドシートにつなぎ直したら最初から
  try {
    for (let i = 0; i < 3; i++) {
      const u = new URL(S.set.gas.trim());
      u.searchParams.set('key', S.set.key); u.searchParams.set('sync', '1');
      const r = await (await fetch(u.toString())).json();
      if (!r.ok || typeof r.rev !== 'number') { S.set.syncOld = r.ok && typeof r.rev !== 'number'; renderSync(); return; }
      S.set.syncOld = false;
      const local = snap();
      let data = local;
      if (!mine || r.rev !== mine.rev) {
        data = mergeData(local, mine && mine.data, r.data);
        if (JSON.stringify(data) !== JSON.stringify(local)) { useData(data); fillSettings(); render(); }
      }
      if (r.data && JSON.stringify(data) === JSON.stringify(r.data)) { remember(r.rev, data); break; }
      const res = await (await fetch(S.set.gas.trim(), { method: 'POST', body: JSON.stringify({ key: S.set.key, rev: r.rev, data }) })).json();
      if (res.ok) { remember(res.rev, data); break; }
      if (res.error !== 'rev') break; // ほかの端末が先に保存した → もう一度読んで合わせる
    }
    S.set.lastSync = new Date().toISOString();
    localStorage.setItem(KEY, JSON.stringify(S));
  } catch (e) { /* つながらないときは次に開いたときにまた */ }
  renderSync();
  function remember(rev, data) { localStorage.setItem(SYNC_KEY, JSON.stringify({ gas: S.set.gas.trim(), rev, data })); base = { rev, data }; }
}
function renderSync() {
  const el = $('#sync-state');
  el.hidden = !(gasOk(S.set.gas) && S.set.syncOld);
  el.textContent = 'パソコン・スマホで同じ中身にするには、設定の「スプレッドシート」→「コードを新しくする」を行ってください。';
  renderRecv();
}

// ほかの端末(パソコン・スタッフのスマホ)を同じスプレッドシートにつなぐリンク。
// 中身は # の後ろに入れるので、公開ページのサーバーには送られない
const JOIN_SET = ['club', 'me', 'place', 'time', 'meet', 'bring', 'staff', 'dates'];
function joinLink() {
  const d = { gas: S.set.gas.trim(), key: S.set.key };
  for (const k of JOIN_SET) if (S.set[k]) d[k] = S.set[k];
  return location.href.split('#')[0].split('?')[0] + '#join=' + encodeURIComponent(JSON.stringify(d));
}
function checkJoin() {
  const m = location.hash.match(/^#join=(.+)$/);
  if (!m) return;
  history.replaceState(null, '', location.pathname + location.search);
  let d = null;
  try { d = JSON.parse(decodeURIComponent(m[1])); } catch (e) { d = null; }
  if (!d || !gasOk(d.gas) || !d.key) { alert('リンクが途中で切れているようです。もう一度コピーして開いてください。'); return; }
  if (S.set.gas === d.gas && S.set.key === d.key) { toast('この端末はもうつながっています'); return; }
  if (!confirm('この端末でも申込を受け取るようにしますか?(これまでの申込もまとめて入ります)')) return;
  for (const k of JOIN_SET) if (d[k] && !S.set[k]) S.set[k] = d[k];
  S.set.gas = d.gas; S.set.key = d.key; S.set.lastRecv = 0;
  save(); fillSettings(); render();
  toast('つなぎました。申込を受け取っています…');
}
async function gasCode() {
  const res = await fetch('gas.js', { cache: 'no-cache' });
  return (await res.text()).replace('__KEY__', S.set.key);
}
async function excelMacro() {
  const res = await fetch('excel.bas', { cache: 'no-cache' });
  return (await res.text()).replace('__URL__', S.set.gas.trim()).replace('__KEY__', S.set.key);
}
async function pasteApply() {
  let text = '';
  try { text = await navigator.clipboard.readText(); } catch (e) { /* 読めないときは貼り付けてもらう */ }
  if (!/(練習参加|入部)申込】/.test(text)) text = prompt('高校生から届いた申込の文章を貼り付けてください') || '';
  if (text) importApply(text);
}

// ---------- 画面 ----------
function render() {
  renderHome(); renderList(); renderPrac(); renderMsgSelects(); renderTpls(); renderRecv(); renderSync();
  $('#staff-list').innerHTML = S.set.staff.split(/[、,，\s]+/).filter(Boolean).map((n) => `<option value="${esc(n)}">`).join('');
}

function personRow(p, extra = '') {
  const sch = schoolOf(p);
  return `<div class="person${isPass(p) ? ' passed' : ''}" data-act="view" data-id="${p.id}">
    <div class="main"><div class="nm">${esc(p.name)} ${badge(p.status)}${p.result ? ` <span class="badge res${isPass(p) ? ' pass' : ''}">${esc(p.result)}</span>` : ''}</div>
    <div class="sub">${sch ? `<span class="sch">${esc(sch)}</span>` : '<span>高校は未入力</span>'}${[p.pos, p.faculty, p.owner && '担当 ' + p.owner].filter(Boolean).map((x) => `<span>${esc(x)}</span>`).join('')}</div>${extra}</div>
    <div class="cols"><span class="c-sch">${esc(sch) || '<span class="muted">-</span>'}</span><span class="c-pos">${esc(p.pos || '')}</span><span class="c-fac">${esc(p.faculty || '')}</span></div><span class="muted">›</span></div>`;
}

function visitRow(v, opts = {}) {
  const p = person(v.pid); if (!p) return '';
  const t = today();
  let right = '';
  if (v.state === 'done') right = '<span class="done">来た ✓</span>';
  else if (v.state === 'absent') right = '<span class="absent">来なかった</span>';
  else if (v.date <= t) right = `<button class="btn small" data-act="came" data-id="${v.id}">来た</button><button class="btn small" data-act="absent" data-id="${v.id}">来なかった</button>`;
  if (opts.remind) right += `<button class="btn small" data-act="msg" data-id="${p.id}" data-tpl="t3" data-visit="${v.id}">前日連絡</button>`;
  if (v.state === 'done' && opts.thanks) right += `<button class="btn small" data-act="msg" data-id="${p.id}" data-tpl="t4" data-visit="${v.id}">お礼</button>`;
  // その日の時間・会場と同じなら書かない(見出しに出ている)
  const c = opts.common;
  const extra = [c && v.time === c.time ? '' : v.time, c && (!v.place || v.place === c.place) ? '' : v.place, v.note].filter(Boolean).join(' / ');
  return `<div class="visit">${opts.no ? `<span class="no">${opts.no}</span>` : ''}<div class="main" data-act="view" data-id="${p.id}"><b>${esc(p.name)}</b> <span class="muted small">${esc(subOf(p))}</span>
    ${extra ? `<div class="small muted">${esc(extra)}</div>` : ''}</div>
    ${right}<button class="btn small" data-act="edit-visit" data-id="${v.id}" aria-label="予定を直す">✎</button></div>`;
}

// これからの練習日(設定の練習日+予定のある日)ごとの人数
function dayCounts() {
  const t = today();
  const ds = new Set(parseDates(S.set.dates).map((d) => d.date).filter((d) => d >= t));
  const n = {};
  for (const v of S.visits) if (v.date >= t && person(v.pid)) { ds.add(v.date); n[v.date] = (n[v.date] || 0) + 1; }
  return [...ds].sort().map((d) => [d, n[d] || 0]);
}
// 日付を押すと、練習タブでその日の人だけを出す
let pracDay = '';
const countsHtml = (cs, on) => cs.map(([d, n]) => `<button type="button" class="cnt${n ? '' : ' zero'}${d === on ? ' on' : ''}" data-act="prac-day" data-date="${d}"><span>${md(d)}</span><b>${n}人</b></button>`).join('');

let homeAll = false;
function renderHome() {
  const t = today(), tm = addDays(t, 1);
  const cs = dayCounts();
  $('#home-count-card').hidden = !cs.length;
  $('#home-count').innerHTML = countsHtml(cs);
  const up = S.visits.filter((v) => v.date >= t && person(v.pid));
  // 上の数字: 全体・合格・入部確定・練習に来る予定の人(押すと名簿をしぼる)
  const nJoin = S.people.filter((p) => p.status === 'join').length;
  const kpi = [['all', '全体', S.people.length], ['pass', '合格', S.people.filter(isPass).length], ['join', '入部確定', nJoin], ['visit', '練習に来る予定', new Set(up.filter((v) => v.state === 'plan').map((v) => v.pid)).size]];
  $('#home-kpi').innerHTML = kpi.map(([k, n, v]) => `<button type="button" data-act="${k === 'visit' ? 'tab' : 'filter'}" data-st="${k}" data-tab="prac"><b>${v}</b><span>${n}</span></button>`).join('');
  // 今日・明日と、その次の練習(人がいる日だけ。最大3日)
  const dates = [...new Set(up.map((v) => v.date))].sort();
  const show = dates.filter((d) => d <= tm);
  for (const d of dates) if (d > tm && show.length < 3 && (show.length === 0 || d <= addDays(t, 7))) show.push(d);
  $('#home-days').innerHTML = show.length ? show.map((d) => {
    const vs = up.filter((v) => v.date === d);
    const label = d === t ? '今日' : d === tm ? '明日' : `あと${daysBetween(t, d)}日`;
    const info = dateOf(d);
    const common = info ? [info.time, isMatch(info) ? info.kind : '', info.place].filter(Boolean).join(' / ') : '';
    return `<div class="day${d === t ? ' today' : ''}"><div class="day-h"><div><b class="day-d">${label} ${md(d)} の練習参加</b> <span class="cnt-n">${vs.length}人</span>${common ? `<div class="small muted">${esc(common)}</div>` : ''}</div>
      <button class="btn small" data-act="day-share" data-date="${d}">部内に共有</button></div>
      ${vs.map((v, i) => visitRow(v, { remind: d === tm && v.state === 'plan', thanks: d === t, common: info, no: i + 1 })).join('')}</div>`;
  }).join('') : '<p class="muted small">これからの練習参加の予定はありません</p>';

  // 連絡する人
  const todo = [];
  for (const p of S.people) {
    if (!ACTIVE.includes(p.status)) continue;
    const last = lastContact(p);
    if (p.next && p.next <= t) todo.push([p, p.next < t ? `<span class="late">連絡予定 ${md(p.next)}(${daysBetween(p.next, t)}日すぎ)</span>` : '<span class="late">今日 連絡する</span>', '0' + p.next]);
    else if (p.status === 'lead' && !(p.log || []).length) todo.push([p, 'まだ一度も連絡していない', '1']);
    else if (!p.next && last && daysBetween(last, t) >= QUIET_DAYS) todo.push([p, `最後の連絡から${daysBetween(last, t)}日`, '2' + last]);
  }
  const unrec = S.visits.filter((v) => v.date < t && v.state === 'plan' && person(v.pid));
  todo.sort((a, b) => String(a[2]).localeCompare(String(b[2])));
  $('#home-todo-n').textContent = todo.length ? `${todo.length}人` : '';
  const LIMIT = 5;
  const list = homeAll ? todo : todo.slice(0, LIMIT);
  $('#home-todo').innerHTML = (unrec.length ? `<div class="warn-box"><h3>出欠を記録していない練習参加 ${unrec.length}件</h3>${unrec.map((v) => `<div class="small muted">${md(v.date)}</div>` + visitRow(v)).join('')}</div>` : '')
    + (todo.length ? list.map(([p, why]) => personRow(p, `<div class="small">${why}</div>`)).join('')
      + (todo.length > LIMIT ? `<button class="btn small more" type="button" data-act="home-all">${homeAll ? '少なくする' : `全部見る(あと${todo.length - LIMIT}人)`}</button>` : '')
      : '<p class="muted small">いまは連絡が必要な人はいません 👍</p>');

  const cnt = Object.fromEntries(ST.map(([k]) => [k, 0]));
  S.people.forEach((p) => { cnt[p.status] = (cnt[p.status] || 0) + 1; });
  $('#home-pipe').innerHTML = ST.map(([k, n]) => `<button data-act="filter" data-st="${k}"><b>${cnt[k]}</b><span>${n}</span></button>`).join('');
  const visitedPeople = new Set(S.visits.filter((v) => v.state === 'done').map((v) => v.pid)).size;
  $('#home-sum').textContent = S.people.length
    ? `全部で${S.people.length}人。練習に来てくれた人 ${visitedPeople}人、合格 ${S.people.filter(isPass).length}人、入部確定 ${cnt.join}人。`
    : '右上の「＋ 高校生」で追加するか、申込を取り込んでください。';
}

const byName = (a, b) => (a.kana || a.name).localeCompare(b.kana || b.name, 'ja');
const SORTS = {
  next: (a, b) => (a.next || '9999').localeCompare(b.next || '9999') || byName(a, b),
  pass: (a, b) => (isPass(b) - isPass(a)) || byName(a, b),
  school: (a, b) => (schoolOf(a) || 'ん').localeCompare(schoolOf(b) || 'ん', 'ja') || byName(a, b),
  name: byName,
};
function renderList() {
  const q = norm($('#q').value).toLowerCase();
  const fs = [['active', '勧誘中'], ['all', 'すべて'], ['pass', '合格'], ...ST];
  $('#filters').innerHTML = fs.map(([k, n]) => `<button class="chip ${filter === k ? 'on' : ''}" data-act="filter" data-st="${k}">${n}</button>`).join('');
  const t = today();
  const list = S.people.filter((p) => filter === 'all' || (filter === 'active' ? ACTIVE.includes(p.status) : filter === 'pass' ? isPass(p) : p.status === filter))
    .filter((p) => !q || norm([p.name, p.kana, p.school, p.jhs, p.team2, p.team3, p.pos, p.faculty, p.owner, p.memo].join(' ')).toLowerCase().includes(q))
    .sort(SORTS[S.set.sort] || SORTS.next);
  $('#sort').value = SORTS[S.set.sort] ? S.set.sort : 'next';
  const head = '<div class="list-head"><span class="main">名前</span><div class="cols"><span>高校</span><span>ポジション</span><span>志望学部</span></div><span class="arw">›</span></div>';
  $('#list').innerHTML = list.length ? `<div class="card"><div class="list-n muted small">${list.length}人</div>${head}${list.map((p) => {
    const nv = visitsOf(p.id).find((v) => v.date >= t && v.state === 'plan');
    const bits = [];
    if (nv) bits.push(`⚽ 練習 ${md(nv.date)}`);
    if (p.next) bits.push(p.next <= t ? `<span class="late">連絡 ${md(p.next)}</span>` : `連絡 ${md(p.next)}`);
    const extra = bits.length ? `<div class="small">${bits.join(' / ')}</div>` : '';
    if (!selMode) return personRow(p, extra);
    return personRow(p, extra).replace('data-act="view"', `data-act="sel-toggle"`).replace('<div class="main">', `<input type="checkbox" class="pick" ${picked.has(p.id) ? 'checked' : ''} tabindex="-1" aria-label="選ぶ"><div class="main">`);
  }).join('')}</div>` : '<p class="muted">該当する人はいません</p>';
  shown = list.map((p) => p.id);
  renderSel();
}
// ---------- まとめて選ぶ(名簿) ----------
let selMode = false, shown = [];
const picked = new Set();
function renderSel() {
  for (const id of [...picked]) if (!person(id)) picked.delete(id);
  $('#selbar').hidden = !selMode;
  $('#btn-sel').textContent = selMode ? 'やめる' : 'まとめて選ぶ';
  $('#sel-n').textContent = `${picked.size}人を選んでいます`;
  $('#sel-st').innerHTML = '<option value="">状況を変える…</option>' + ST.map(([k, n]) => `<option value="${k}">${n}にする</option>`).join('');
  document.body.classList.toggle('selecting', selMode);
}
$('#sel-st').addEventListener('change', (e) => {
  const st = e.target.value; e.target.value = '';
  if (!st || !picked.size) { if (st) toast('先に人を選んでください'); return; }
  if (!confirm(`${picked.size}人を「${ST_NAME[st]}」にしますか?`)) return;
  for (const id of picked) { const p = person(id); if (p && p.status !== st) { p.status = st; addLog(p, `状況を「${ST_NAME[st]}」にした`); } }
  const n = picked.size; picked.clear(); save(); render(); toast(`${n}人を「${ST_NAME[st]}」にしました`);
});

function renderPrac() {
  const t = today();
  const group = (vs, desc) => {
    const ds = [...new Set(vs.map((v) => v.date))].sort(); if (desc) ds.reverse();
    return ds.map((d) => dayBox(d, vs.filter((v) => v.date === d), d === addDays(t, 1))).join('');
  };
  const vs = S.visits.filter((v) => person(v.pid));
  const up = vs.filter((v) => v.date >= t);
  const cs = dayCounts();
  // 選んでいる日(はじめは、人がいる一番近い日)
  if (pracDay !== 'all' && !cs.some(([d]) => d === pracDay)) pracDay = (cs.find(([, n]) => n) || cs[0] || [''])[0];
  $('#prac-count').innerHTML = (cs.length > 1 ? `<button type="button" class="cnt all${pracDay === 'all' ? ' on' : ''}" data-act="prac-day" data-date="all"><span>すべて</span></button>` : '') + countsHtml(cs, pracDay);
  const show = pracDay === 'all' ? up : up.filter((v) => v.date === pracDay);
  $('#prac-up').innerHTML = show.length ? group(show)
    : pracDay && pracDay !== 'all' ? dayBox(pracDay, [], false)
    : '<p class="muted small">予定はありません。申込を取り込むか「＋ 予定」で追加します。</p>';
  const past = vs.filter((v) => v.date < t);
  $('#prac-past').innerHTML = past.length ? group(past, true) : '<p class="muted small">まだありません</p>';
}
// 監督に送る一覧: 日付・名前・出身高校・ポジション(選んでいる日。「すべて」ならこれからの全部)を印刷 → PDFで保存
function pracList() {
  const t = today();
  const vs = S.visits.filter((v) => person(v.pid) && v.date >= t && (pracDay === 'all' || !pracDay || v.date === pracDay));
  return vs.sort((a, b) => a.date.localeCompare(b.date) || person(a.pid).name.localeCompare(person(b.pid).name, 'ja'))
    .map((v) => { const p = person(v.pid); return { date: v.date, name: p.name, school: p.school || p.team2 || '', pos: p.pos || '' }; });
}
function pracPdf() {
  const list = pracList();
  if (!list.length) { toast('この日の練習参加の予定はありません'); return; }
  const one = pracDay && pracDay !== 'all';
  const title = `練習参加者一覧${one ? '(' + md(pracDay) + ')' : ''}`;
  let prev = '';
  const rows = list.map((r) => {
    const first = r.date !== prev; prev = r.date;
    const info = dateOf(r.date);
    const d = md(r.date) + (info && info.time ? ' ' + info.time : '');
    return `<tr${first ? ' class="first"' : ''}><td>${first ? esc(d) : ''}</td><td>${esc(r.name)}</td><td>${esc(r.school)}</td><td>${esc(r.pos)}</td></tr>`;
  }).join('');
  $('#print-area').innerHTML = `<h1>${esc((S.set.club ? S.set.club + ' ' : '') + title)}</h1>
    <p>${list.length}人 / ${mdLong(today())}作成</p>
    <table><thead><tr><th>日付</th><th>名前</th><th>出身高校</th><th>ポジション</th></tr></thead><tbody>${rows}</tbody></table>`;
  const old = document.title;
  document.title = title; // PDFのファイル名になる
  window.addEventListener('afterprint', () => { document.title = old; }, { once: true });
  window.print();
}
// 1日分: 見出しに日付・人数・その日の時間と会場(みんな同じなら1回だけ)。人は名前と高校を1行で
function dayBox(d, dv, remind) {
  const info = dateOf(d);
  const common = info ? [info.time, isMatch(info) ? info.kind : '', info.place].filter(Boolean).join(' / ') : '';
  const rows = dv.map((v, i) => visitRow(v, { remind: remind && v.state === 'plan', common: info, no: i + 1 })).join('');
  return `<div class="day"><div class="day-h"><div><b class="day-d">${md(d)}</b> <span class="cnt-n">${dv.length}人</span>${common ? `<div class="small muted">${esc(common)}</div>` : ''}</div>
    <button class="btn small" data-act="day-share" data-date="${d}">部内に共有</button></div>${rows || '<p class="muted small">この日の予定はまだありません</p>'}</div>`;
}

// ---------- 高校生の詳細 ----------
function openView(id) {
  const p = person(id); if (!p) return;
  const vs = visitsOf(id);
  const kv = [['合否', p.result], ['申込', p.kind], ...INFO.map(([k, label]) => [label, p[k]]), ['学年', p.grade], ['連絡先', p.contact], ['紹介・監督', p.via], ['担当', p.owner], ['次に連絡', p.next && md(p.next)], ['メモ', p.memo]]
    .filter(([, v]) => v).map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join('');
  $('#view').innerHTML = `<h2>${esc(p.name)} ${badge(p.status)}</h2>
    <div class="chips">${ST.map(([k, n]) => `<button class="chip ${p.status === k ? 'on' : ''}" data-act="set-st" data-id="${id}" data-st="${k}">${n}</button>`).join('')}</div>
    <dl class="kv">${kv}</dl>
    <div class="row">
      <button class="btn primary small" data-act="msg" data-id="${id}">💬 連絡文を作る</button>
      <button class="btn small" data-act="log" data-id="${id}">📝 連絡を記録</button>
      <button class="btn small" data-act="add-visit" data-id="${id}">⚽ 練習参加を追加</button>
      <button class="btn small" data-act="edit" data-id="${id}">✎ 編集</button>
    </div>
    <h3>練習参加</h3>${vs.length ? vs.map((v) => `<div class="small">${md(v.date)} ${esc(v.time || '')} ${v.state === 'done' ? '✓ 来た' : v.state === 'absent' ? '✕ 来なかった' : '予定'}${v.note ? ' / ' + esc(v.note) : ''}</div>`).join('') : '<p class="muted small">まだありません</p>'}
    <h3>連絡の記録</h3><ul class="log">${(p.log || []).slice().reverse().map((l) => `<li><time>${md(l.at)}</time>${esc(l.text)}</li>`).join('') || '<li class="muted">まだありません</li>'}</ul>
    <div class="row"><button class="btn" data-act="close-view">閉じる</button></div>`;
  const d = $('#dlg-view');
  if (!d.open) d.showModal();
}

function openEdit(id) {
  const p = id ? person(id) : null;
  const f = $('#f-person');
  f.reset();
  $('#p-status').innerHTML = ST.map(([k, n]) => `<option value="${k}">${n}</option>`).join('');
  $('#p-title').textContent = p ? `${p.name}さんを編集` : '高校生を追加';
  $('#p-del').hidden = !p;
  for (const el of f.elements) if (el.name) el.value = p ? (p[el.name] ?? '') : (el.name === 'status' ? 'lead' : el.name === 'grade' ? '高3' : '');
  f.dataset.id = id || '';
  $('#dlg-view').close();
  $('#dlg-person').showModal();
}
$('#dlg-person').addEventListener('close', () => {
  const d = $('#dlg-person'), f = $('#f-person');
  if (d.returnValue !== 'save') return;
  const data = Object.fromEntries(new FormData(f));
  if (!data.name.trim()) return;
  let p = person(f.dataset.id);
  if (!p) { p = { id: uid(), created: today(), log: [] }; S.people.push(p); }
  Object.assign(p, data, { name: data.name.trim() });
  save(); render(); openView(p.id);
});
// 人を消す(練習の予定も)。名簿シートから入った人がまた入らないように、名前を覚えておく
function removePeople(ids) {
  const set = new Set(ids);
  for (const p of S.people) if (set.has(p.id) && !S.removed.some((x) => x.id === 'x' + norm(p.name))) S.removed.push({ id: 'x' + norm(p.name), name: p.name });
  S.people = S.people.filter((x) => !set.has(x.id));
  S.visits = S.visits.filter((v) => !set.has(v.pid));
}
$('#p-del').addEventListener('click', () => {
  const p = person($('#f-person').dataset.id);
  if (!p || !confirm(`${p.name}さんを削除しますか?(練習参加の予定も消えます)`)) return;
  removePeople([p.id]);
  save(); $('#dlg-person').close(); render();
});

// ---------- 練習参加の予定 ----------
function nextPracticeDate() {
  const t = today();
  const d = parseDates(S.set.dates).find((x) => x.date >= t);
  return d || { date: t, time: '' };
}
function openVisit(vid, pid) {
  const v = S.visits.find((x) => x.id === vid);
  const f = $('#f-visit');
  if (!S.people.length) { alert('先に高校生を追加してください'); return; }
  $('#v-person').innerHTML = S.people.slice().sort((a, b) => a.name.localeCompare(b.name, 'ja')).map((p) => `<option value="${p.id}">${esc(p.name)}${p.school ? '(' + esc(p.school) + ')' : ''}</option>`).join('');
  const nd = nextPracticeDate();
  const init = v || { pid: pid || S.people[0].id, date: nd.date, time: nd.time || S.set.time, place: S.set.place, note: '' };
  for (const k of ['pid', 'date', 'time', 'place', 'note']) f.elements[k].value = init[k] || '';
  f.dataset.id = vid || '';
  f.dataset.back = $('#dlg-view').open ? init.pid : '';
  $('#v-del').hidden = !v;
  $('#dlg-view').close();
  $('#dlg-visit').showModal();
}
$('#dlg-visit').addEventListener('close', () => {
  const f = $('#f-visit');
  if ($('#dlg-visit').returnValue !== 'save') return;
  const data = Object.fromEntries(new FormData(f));
  let v = S.visits.find((x) => x.id === f.dataset.id);
  if (!v) { v = { id: uid(), state: 'plan' }; S.visits.push(v); }
  Object.assign(v, data);
  const p = person(v.pid);
  if (p && v.state === 'plan') advance(p, 'visit');
  save(); render();
  toast(`${p ? p.name : ''}さん ${md(v.date)} の練習参加を保存しました`);
  if (f.dataset.back) openView(f.dataset.back);
});
$('#v-del').addEventListener('click', () => {
  const id = $('#f-visit').dataset.id;
  if (!confirm('この練習参加の予定を削除しますか?')) return;
  S.visits = S.visits.filter((v) => v.id !== id);
  save(); $('#dlg-visit').close(); render();
});

function daySummary(d) {
  const vs = S.visits.filter((v) => v.date === d && person(v.pid));
  const lines = vs.map((v) => { const p = person(v.pid); return `・${p.name}(${[p.school, p.grade, p.pos].filter(Boolean).join('・')})${v.time ? ' ' + v.time : ''}${p.owner ? ' 担当:' + p.owner : ''}`; });
  return `【練習参加】${mdLong(d)} ${vs.length}人\n${lines.join('\n')}\n\n声かけ・案内よろしくお願いします!`;
}
function fullSummary() {
  const t = today();
  const up = S.visits.filter((v) => v.date >= t && person(v.pid));
  const ds = [...new Set(up.map((v) => v.date))].sort();
  let s = `【勧誘まとめ】${md(t)}時点\n\n■ 練習参加の予定\n`;
  s += ds.length ? ds.map((d) => `${md(d)} ${up.filter((v) => v.date === d).length}人: ` + up.filter((v) => v.date === d).map((v) => person(v.pid).name).join('、')).join('\n') : 'なし';
  s += '\n\n■ 状況\n';
  for (const [k, n] of ST) {
    const ps = S.people.filter((p) => p.status === k);
    if (ps.length) s += `${n} ${ps.length}人: ${ps.map((p) => p.name + (p.pos ? `(${p.pos})` : '')).join('、')}\n`;
  }
  const pos = {};
  S.people.filter((p) => p.status === 'join').forEach((p) => { pos[p.pos || '未定'] = (pos[p.pos || '未定'] || 0) + 1; });
  if (Object.keys(pos).length) s += `\n■ 入部確定のポジション\n${Object.entries(pos).map(([k, n]) => `${k} ${n}人`).join(' / ')}\n`;
  return s.trim();
}

// ---------- 連絡文 ----------
function renderMsgSelects() {
  const ps = $('#m-person'), cur = ps.value;
  ps.innerHTML = '<option value="">(宛先なし)</option>' + S.people.filter((p) => p.status !== 'no').sort((a, b) => a.name.localeCompare(b.name, 'ja'))
    .map((p) => `<option value="${p.id}">${esc(p.name)}${p.school ? '(' + esc(p.school) + ')' : ''}</option>`).join('');
  ps.value = person(cur) ? cur : '';
  const ts = $('#m-tpl'), ct = ts.value;
  ts.innerHTML = S.tpls.map((t) => `<option value="${t.id}">${esc(t.name)}</option>`).join('');
  if (S.tpls.some((t) => t.id === ct)) ts.value = ct;
  renderVisitSelect();
}
function renderVisitSelect(vid) {
  const pid = $('#m-person').value, t = today();
  const vs = pid ? visitsOf(pid) : [];
  const opts = vs.filter((v) => v.date >= addDays(t, -7)).map((v) => [v.id, `${md(v.date)} ${v.time || ''}(${v.state === 'plan' ? '予定' : v.state === 'done' ? '来た' : '来なかった'})`]);
  for (const d of parseDates(S.set.dates).filter((x) => x.date >= t)) if (!vs.some((v) => v.date === d.date)) opts.push(['d:' + d.date + '_' + d.time, `${md(d.date)} ${dateInfo(d)}(${isMatch(d) ? '練習試合' : '練習日'})`]);
  const sel = $('#m-visit'), cur = vid || sel.value;
  sel.innerHTML = '<option value="">(日付なし)</option>' + opts.map(([v, n]) => `<option value="${esc(v)}">${esc(n)}</option>`).join('');
  sel.value = opts.some(([v]) => v === cur) ? cur : (opts.find(([v]) => !v.startsWith('d:')) || opts[0] || [''])[0];
}
function msgVars() {
  const p = person($('#m-person').value) || {};
  const sv = $('#m-visit').value;
  let v = S.visits.find((x) => x.id === sv);
  if (!v && sv.startsWith('d:')) { const [date, time] = sv.slice(2).split('_'); v = { date, time }; }
  v = v || {};
  return {
    名前: p.name || '〇〇', 高校: p.school || '高校', 日付: v.date ? mdLong(v.date) : '〇月〇日', 時間: v.time || S.set.time || '〇:〇〇〜',
    場所: v.place || S.set.place || '(場所)', 集合: S.set.meet || '(集合場所・時間)', 持ち物: S.set.bring || '(持ち物)',
    部名: S.set.club || 'サッカー部', 差出人: S.set.me || '(自分の名前)', 申込ページ: applyUrl(),
  };
}
function fillMsg() {
  const t = S.tpls.find((x) => x.id === $('#m-tpl').value);
  const vars = msgVars();
  $('#m-text').value = t ? t.body.replace(/\{([^{}]+)\}/g, (m, k) => (k in vars ? vars[k] : m)) : '';
}
function openMsg(pid, tplId, vid) {
  $('#dlg-view').close();
  showTab('msg');
  $('#m-person').value = pid || '';
  if (tplId) $('#m-tpl').value = tplId;
  else {
    const p = person(pid);
    $('#m-tpl').value = !p ? 't1' : p.status === 'lead' ? 't1' : p.status === 'visit' ? 't2' : p.status === 'visited' ? 't4' : 't5';
  }
  renderVisitSelect(vid);
  fillMsg();
}
function logSent() {
  const p = person($('#m-person').value);
  if (!p) { toast('宛先を選ぶと記録できます'); return; }
  const t = S.tpls.find((x) => x.id === $('#m-tpl').value);
  addLog(p, `「${t ? t.name : '連絡'}」を送った`);
  advance(p, 'contact');
  if (p.next && p.next <= today()) p.next = '';
  save(); render();
  toast(`${p.name}さんに送ったと記録しました`);
}

function renderTpls() {
  if ($('#tpl-list').contains(document.activeElement)) return;
  $('#tpl-list').innerHTML = S.tpls.map((t) => `<div class="tpl" data-id="${t.id}">
    <input type="text" class="tpl-name" value="${esc(t.name)}" aria-label="ひな形の名前">
    <textarea class="tpl-body" rows="6" aria-label="ひな形の文面">${esc(t.body)}</textarea>
    <div class="row"><button class="btn small danger" data-act="tpl-del" data-id="${t.id}">このひな形を削除</button></div></div>`).join('');
}
$('#tpl-list').addEventListener('input', (e) => {
  const box = e.target.closest('.tpl'); if (!box) return;
  const t = S.tpls.find((x) => x.id === box.dataset.id); if (!t) return;
  t.name = $('.tpl-name', box).value; t.body = $('.tpl-body', box).value;
  save();
});
$('#tpl-list').addEventListener('focusout', () => setTimeout(() => { renderMsgSelects(); }, 0));

// ---------- 設定 ----------
const SET_FIELDS = { club: 's-club', me: 's-me', place: 's-place', time: 's-time', meet: 's-meet', bring: 's-bring', staff: 's-staff', dates: 's-dates', gas: 's-gas' };
function fillSettings() { for (const [k, id] of Object.entries(SET_FIELDS)) if (document.activeElement !== $('#' + id)) $('#' + id).value = S.set[k] || ''; $('#share-open').href = applyUrl(); $('#jshare-open').href = joinUrl(); renderDates(); }
// 練習日: 日にちと時間を選んで「追加」。中身は今までどおり1行1日の文字で持つ
function setDates(list) {
  const seen = new Set();
  list = list.filter((d) => { const k = fmtDate(d); return seen.has(k) ? false : seen.add(k); }).sort((a, b) => (a.date + pad5(a.time)).localeCompare(b.date + pad5(b.time)));
  S.set.dates = list.map(fmtDate).join('\n');
  $('#s-dates').value = S.set.dates; save(); $('#share-open').href = applyUrl(); $('#jshare-open').href = joinUrl(); renderDates(); render();
}
function pad5(t) { return /^\d:/.test(t) ? '0' + t : t; }
function renderDates() {
  const t = today(), list = parseDates(S.set.dates);
  $('#d-list').innerHTML = list.length ? list.map((d, i) => `<button class="chip${d.date < t ? ' past' : ''}${isMatch(d) ? ' match' : ''}" type="button" data-act="date-del" data-i="${i}" title="消す">${md(d.date)} ${esc(dateInfo(d))}${d.date < t ? '(終了)' : ''} ✕</button>`).join('') : '<span class="muted small">まだありません。日にちと時間を選んで「追加」を押してください。</span>';
  const places = [...new Set([DEFAULT_PLACE, ...list.map((d) => d.place).filter(Boolean)])];
  $('#d-places').innerHTML = places.map((x) => `<option value="${esc(x)}">`).join('');
  if (!$('#d-place').value) $('#d-place').value = DEFAULT_PLACE;
  $('#d-vs-wrap').hidden = $('#d-kind').value !== '練習試合';
  if (!$('#d-time').value) {
    const m = [...String(S.set.time || '').matchAll(/(\d{1,2}):(\d{2})/g)];
    $('#d-time').value = m[0] ? `${pad(m[0][1])}:${m[0][2]}` : '09:00';
    $('#d-end').value = m[1] ? `${pad(m[1][1])}:${m[1][2]}` : '';
  }
}
$('#d-tbd').addEventListener('change', (e) => { $('#d-time').disabled = $('#d-end').disabled = e.target.checked; });
$('#d-kind').addEventListener('change', (e) => { $('#d-vs-wrap').hidden = e.target.value !== '練習試合'; });
// 会場を入れる前に入れた練習日は、会場を「文教大学第3グラウンド」にする(この端末で1回だけ)
function migrateDates() {
  if (S.set.placeV) return;
  S.set.placeV = 1;
  if (!S.set.dates) return;
  S.set.dates = parseDates(S.set.dates).map((d) => fmtDate(d.place ? d : { ...d, kind: d.kind || '練習', place: DEFAULT_PLACE })).join('\n');
  save();
}
for (const [k, id] of Object.entries(SET_FIELDS)) {
  $('#' + id).addEventListener('input', (e) => { S.set[k] = e.target.value; save(); $('#share-open').href = applyUrl(); $('#jshare-open').href = joinUrl(); });
  $('#' + id).addEventListener('change', () => render());
}

function toCsv() {
  const head = ['名前', ...INFO.map((x) => x[1]), '申込', '学年', '状況', '連絡先', '紹介・監督', '担当', '次に連絡', '最後の連絡', '練習参加(来た回数)', 'メモ'];
  const q = (s) => `"${String(s ?? '').replace(/"/g, '""')}"`;
  const rows = S.people.map((p) => [p.name, ...INFO.map((x) => p[x[0]]), p.kind, p.grade, ST_NAME[p.status], p.contact, p.via, p.owner, p.next, lastContact(p), S.visits.filter((v) => v.pid === p.id && v.state === 'done').length, p.memo]);
  return '﻿' + [head, ...rows].map((r) => r.map(q).join(',')).join('\r\n');
}

$('#restore').addEventListener('change', async (e) => {
  const file = e.target.files[0]; e.target.value = '';
  if (!file) return;
  try {
    const d = JSON.parse(await file.text());
    if (!Array.isArray(d.people)) throw new Error('形式が違います');
    if (!confirm(`バックアップ(${d.people.length}人)で、いまのデータを置き換えますか?`)) return;
    localStorage.setItem(KEY, JSON.stringify(d)); S = load(); fillSettings(); render(); toast('戻しました');
  } catch (err) { alert('読み込めませんでした: ' + err.message); }
});

// ---------- タブ・操作 ----------
function showTab(name) {
  tab = name;
  document.querySelectorAll('.tab').forEach((s) => { s.hidden = s.id !== 'tab-' + name; });
  document.querySelectorAll('.tabbar button').forEach((b) => b.classList.toggle('on', b.dataset.tab === name));
  if (name === 'msg' && !$('#m-text').value) fillMsg();
  window.scrollTo(0, 0);
}
document.querySelector('.tabbar').addEventListener('click', (e) => { const b = e.target.closest('[data-tab]'); if (b) showTab(b.dataset.tab); });
$('#btn-add').addEventListener('click', () => openEdit(''));
$('#q').addEventListener('input', renderList);
$('#sort').addEventListener('change', (e) => { S.set.sort = e.target.value; save(); renderList(); });
$('#m-person').addEventListener('change', () => { renderVisitSelect(); fillMsg(); });
$('#m-tpl').addEventListener('change', fillMsg);
$('#m-visit').addEventListener('change', fillMsg);

document.addEventListener('click', async (e) => {
  const el = e.target.closest('[data-act]'); if (!el) return;
  const { act, id } = el.dataset;
  const t = today();
  switch (act) {
    case 'view': openView(id); break;
    case 'close-view': $('#dlg-view').close(); break;
    case 'edit': openEdit(id); break;
    case 'filter': filter = el.dataset.st; showTab('list'); renderList(); break;
    case 'tab': showTab(el.dataset.tab); break;
    case 'sel-mode': selMode = !selMode; picked.clear(); renderList(); break;
    case 'sel-toggle': if (picked.has(id)) picked.delete(id); else picked.add(id); renderList(); break;
    case 'sel-all': { const all = shown.every((x) => picked.has(x)); for (const x of shown) if (all) picked.delete(x); else picked.add(x); renderList(); break; }
    case 'sel-del': {
      if (!picked.size) { toast('先に人を選んでください'); break; }
      if (!confirm(`${picked.size}人を削除しますか?(練習参加の予定も消えます。スプレッドシートの名簿シートからは消えません)`)) break;
      const n = picked.size; removePeople([...picked]); picked.clear(); save(); render(); toast(`${n}人を削除しました`); break;
    }
    case 'set-st': { const p = person(id); p.status = el.dataset.st; addLog(p, `状況を「${ST_NAME[p.status]}」にした`); save(); render(); openView(id); break; }
    case 'log': {
      const p = person(id);
      const text = prompt(`${p.name}さんとの連絡の内容(例: 電話で12/19の練習に来ると返事)`);
      if (text === null) return;
      addLog(p, text || '連絡した'); advance(p, 'contact');
      const nx = prompt('次に連絡する日(例: 12/20)。なければ空のまま', p.next && p.next > t ? md(p.next).replace(/\(.\)/, '') : '');
      if (nx) { const m = nx.match(/(?:(\d{4})[-/])?(\d{1,2})[-/](\d{1,2})/); if (m) { let y = m[1] ? +m[1] : +t.slice(0, 4); let d = `${y}-${pad(m[2])}-${pad(m[3])}`; if (!m[1] && d < t) d = `${y + 1}-${pad(m[2])}-${pad(m[3])}`; p.next = d; } }
      else if (p.next && p.next <= t) p.next = '';
      save(); render(); openView(id); break;
    }
    case 'add-visit': openVisit('', id); break;
    case 'edit-visit': openVisit(id); break;
    case 'came': case 'absent': {
      const v = S.visits.find((x) => x.id === id); const p = person(v.pid);
      v.state = act === 'came' ? 'done' : 'absent';
      addLog(p, `${md(v.date)}の練習に${act === 'came' ? '来た' : '来なかった'}`);
      if (act === 'came') { advance(p, 'visited'); if (!p.next || p.next < addDays(t, 1)) p.next = addDays(v.date > t ? v.date : t, 1); }
      save(); render();
      if (act === 'came') toast(`${p.name}さん: 来た(明日お礼の連絡を予定に入れました)`);
      break;
    }
    case 'msg': openMsg(id, el.dataset.tpl, el.dataset.visit); break;
    case 'm-copy': copy($('#m-text').value); break;
    case 'm-line': openLine($('#m-text').value); break;
    case 'm-log': logSent(); break;
    case 'tpl-add': S.tpls.push({ id: uid(), name: '新しいひな形', body: '{名前}さん\n\n{部名}の{差出人}です。\n' }); save(); renderTpls(); renderMsgSelects(); break;
    case 'tpl-del': if (confirm('このひな形を削除しますか?')) { S.tpls = S.tpls.filter((x) => x.id !== id); save(); renderTpls(); renderMsgSelects(); } break;
    case 'tpl-reset': if (confirm('ひな形を最初の文面に戻しますか?(追加・変更したものは消えます)')) { S.tpls = DEFAULT_TPLS.map((x) => ({ ...x })); save(); renderTpls(); renderMsgSelects(); fillMsg(); } break;
    case 'paste-apply': pasteApply(); break;
    case 'recv': receive(true); break;
    case 'join-copy': if (gasOk(S.set.gas)) copy(joinLink()); else toast('先に上の手順でつないでください'); break;
    case 'excel-copy': {
      if (!gasOk(S.set.gas)) { toast('先に上の手順でつないでください'); break; }
      const u = new URL(S.set.gas.trim()); u.searchParams.set('key', S.set.key); u.searchParams.set('format', 'csv');
      copy(u.toString()); break;
    }
    case 'join-line': if (gasOk(S.set.gas)) openLine('勧誘ノートで申込を受け取るためのリンクです(部のスタッフ用。高校生には送らないでください)\n' + joinLink()); else toast('先に上の手順でつないでください'); break;
    case 'excel-macro':
      if (!gasOk(S.set.gas)) { toast('先に上の手順でつないでください'); break; }
      try { await copy(await excelMacro()); } catch (err) { alert('マクロを読み込めませんでした。ネットにつながっているか確かめてください。'); }
      break;
    case 'gas-copy': try { await copy(await gasCode()); } catch (err) { alert('コードを読み込めませんでした。ネットにつながっているか確かめてください。'); } break;
    case 'gas-test': {
      const msg = $('#gas-msg');
      if (!gasOk(S.set.gas)) { msg.textContent = '「https://script.google.com/macros/s/…/exec」の形のURLを貼り付けてください'; msg.className = 'msg err'; break; }
      msg.textContent = '確かめています…'; msg.className = 'msg';
      try { const items = (await gasGet(0)).items || []; msg.textContent = `つながりました。これまでの申込 ${items.length}件。申込ページのリンクを送り直してください。`; msg.className = 'msg ok'; refresh(); }
      catch (err) { msg.textContent = 'つながりませんでした: ' + (err.message === 'Failed to fetch' ? 'URLとデプロイの「アクセスできるユーザー: 全員」を確かめてください' : err.message); msg.className = 'msg err'; }
      break;
    }
    case 'date-add': {
      const d = $('#d-date').value, hm = (v) => (v ? `${+v.slice(0, 2)}:${v.slice(3, 5)}` : '');
      if (!d) { toast('日にちを選んでください'); break; }
      const st = hm($('#d-time').value), en = hm($('#d-end').value);
      const time = $('#d-tbd').checked ? '時間未定' : st && en ? `${st}〜${en}` : st || (en ? `〜${en}` : '');
      const kind = $('#d-kind').value === '練習試合' ? ('練習試合' + ($('#d-vs').value.trim() ? ' vs ' + $('#d-vs').value.trim() : '')) : '練習';
      setDates([...parseDates(S.set.dates), { date: d, time, kind: clean(kind), place: clean($('#d-place').value) }]);
      $('#d-date').value = ''; $('#d-vs').value = ''; toast(`${md(d)}を追加しました`); break;
    }
    case 'date-del': { const list = parseDates(S.set.dates); list.splice(+el.dataset.i, 1); setDates(list); break; }
    case 'share-copy': copy(applyUrl()); break;
    case 'jshare-copy': copy(joinUrl()); break;
    case 'jshare-line': openLine(`入部予定のみなさんへ\n${S.set.club || 'サッカー部'}の練習に参加できる日を教えてください👇\n${joinUrl()}`); break;
    case 'share-line': openLine(`${S.set.club || 'サッカー部'}の練習に参加してみませんか?\n参加したい日を選んで申込できます👇\n${applyUrl()}`); break;
    case 'day-share': copy(daySummary(el.dataset.date)); break;
    case 'prac-pdf': pracPdf(); break;
    case 'home-all': homeAll = !homeAll; renderHome(); break;
    case 'prac-day': pracDay = el.dataset.date; if ($('#tab-prac').hidden) showTab('prac'); renderPrac(); break;
    case 'share-summary': copy(fullSummary()); break;
    case 'export-csv': download(`勧誘名簿_${t}.csv`, toCsv(), 'text/csv'); break;
    case 'backup': download(`勧誘ノート_${t}.json`, JSON.stringify(S, null, 1), 'application/json'); break;
  }
});

migrateDates();
if (mergeDupes()) save();
fillSettings();
render();
renderRecv();
checkJoin();
async function refresh() { await sync(); await receive(false); }
refresh();
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') refresh(); else if (syncTimer) sync(); });
setInterval(() => { if (document.visibilityState === 'visible') sync(); }, 60000);
if (S.people.length === 0 && !S.set.club) toast('まず「⚙ 設定」で部名・自分の名前・練習場所を入れてください');
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js');
window.__kanyu = { parseApply, applyUrl, joinUrl, fullSummary, receive, joinLink, sync, mergeData, importApply };
