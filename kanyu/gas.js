// 勧誘ノートの申込を受け取る Google Apps Script(Googleスプレッドシートの「拡張機能 → Apps Script」に貼り付けて使う)。
// - 申込ページから届いた申込を「名簿」シートに、部の名簿と同じ形(氏名・ふりがな・合否・入部意思・志望学部・出身チーム・
//   ポジション・備考)だけで1行ずつ足す。「ファイル → ダウンロード → Microsoft Excel」でExcelにできる
// - 「部員」シートに部員の出身校を書いておくと、「出身校が同じ部員」を自動で入れる
// - 「申込」シートには届いた文章をそのまま残し、勧誘ノート(合言葉 KEY を知っているアプリ)にだけ渡す
// - 勧誘ノートの中身(名簿・練習日など)を隠しシート「アプリ」に置き、パソコンとスマホで同じにする
// - 「名簿」シートの合否(合格・入部確定など)と、名簿にだけいる人をアプリに渡す
// アプリの「受け取り用のコードをコピー」で、KEY が入った状態でコピーされる。
const KEY = '__KEY__';
const SHEET = '申込';
const ROSTER = '名簿';
const MEMBERS = '部員';
const COLS = ['申込', '名前', 'フリガナ', '3種所属', '2種所属', '出身高校', '出身中学', '身長', '体重', '希望ポジション', '緊急連絡先', '希望学部', '入試方法', '希望日', 'ひとこと'];
// 名簿: 部の名簿と同じ列だけ(身長・体重・緊急連絡先などは「申込」シートにある)
const MAIN = ['', '氏名', 'ふりがな', '合否', '入部意思', '志望学部', '出身チーム', 'ポジション', '備考'];
const C = {}; MAIN.forEach((m, i) => { if (m) C[m] = i; }); // 列の場所(0から)
const WIDTHS = [40, 120, 170, 110, 110, 175, 155, 75, 300];
const FACULTY_COLORS = [['教育', '#e4d7f5'], ['経営', '#dde8f6'], ['国際', '#fde9c8'], ['人間科学', '#e2efda']];
const PINK = '#fde4f2';

function sheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(SHEET);
  if (!sh) {
    sh = ss.insertSheet(SHEET);
    sh.appendRow(['番号', '受付日時'].concat(COLS, ['原文']));
    sh.setFrozenRows(1);
  }
  return sh;
}
function members_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(MEMBERS);
  if (!sh) {
    sh = ss.insertSheet(MEMBERS);
    sh.appendRow(['名前', '出身高校', '出身中学', '3種所属(U-15のチーム)']);
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, 4).setFontWeight('bold');
  }
  return sh;
}
function roster_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(ROSTER);
  if (!sh) {
    sh = ss.insertSheet(ROSTER, 0);
    sh.appendRow(MAIN);
    look_(sh);
  } else if (sh.getLastRow() > 0) {
    const head = sh.getRange(1, 1, 1, Math.max(sh.getLastColumn(), MAIN.length)).getValues()[0].map((v) => String(v || '').trim());
    if (head.indexOf('氏名') >= 0 && MAIN.some((m, i) => i > 0 && head[i] !== m)) relayout_(sh, head);
  }
  return sh;
}
// 前の形(出身チーム・ポジション・志望学部・合否・出身校が同じ部員…の順)の名簿を、今の形の列の並びに直す。
// 直す前のものは「名簿(前の形)」として残す。「出身校が同じ部員」は備考の後ろに「同じ出身校: …」で入れる
function relayout_(sh, head) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const copy = sh.copyTo(ss);
  try { copy.setName('名簿(前の形)'); } catch (e) { copy.setName('名簿(前の形) ' + new Date().getTime()); }
  const rows = sh.getDataRange().getValues();
  const extra = head.map((h, i) => i).filter((i) => i > 0 && head[i] && MAIN.indexOf(head[i]) < 0 && head[i] !== '出身校が同じ部員');
  const same = head.indexOf('出身校が同じ部員');
  const out = rows.map((r, n) => {
    if (n === 0) return MAIN.concat(extra.map((i) => head[i]));
    const row = MAIN.map((m, k) => (k === 0 ? r[0] : head.indexOf(m) >= 0 ? r[head.indexOf(m)] : ''));
    if (same >= 0 && String(r[same] || '').trim()) row[C['備考']] = [String(row[C['備考']] || ''), '同じ出身校: ' + String(r[same]).trim()].filter(String).join('、');
    return row.concat(extra.map((i) => r[i]));
  });
  sh.clear();
  sh.getRange(1, 1, out.length, out[0].length).setValues(out);
  look_(sh);
  const bs = ss.getSheetByName(EXCEL_BASE);
  if (bs) bs.clear(); // 列が変わったので、Excel との前回の内容は使わない
}
// 見出し・列の幅・線・色(部の Excel の名簿と同じ見た目)
function look_(sh) {
  const n = Math.max(sh.getLastRow(), 1);
  sh.setFrozenRows(1);
  sh.getRange(1, 1, 1, MAIN.length).setFontWeight('bold').setHorizontalAlignment('center');
  WIDTHS.forEach((w, i) => sh.setColumnWidth(i + 1, w));
  sh.getRange(1, 1, n, MAIN.length).setBorder(true, true, true, true, true, true);
  sh.getRange(2, 1, n, 1).setHorizontalAlignment('right').setFontWeight('bold');
  setRules_(sh);
}
// 合格の行をピンク・合否を赤の太字・志望学部を学部の色に(あとから足した行にも効く)
function setRules_(sh) {
  const rows = sh.getMaxRows();
  const col = (k) => String.fromCharCode(65 + k);
  const res = sh.getRange(2, C['合否'] + 1, rows, 1), fac = sh.getRange(2, C['志望学部'] + 1, rows, 1), line = sh.getRange(2, 1, rows, MAIN.length);
  const pass = '=AND(ISNUMBER(SEARCH("合格",$' + col(C['合否']) + '2)),ISERROR(SEARCH("不合格",$' + col(C['合否']) + '2)))';
  const rule = () => SpreadsheetApp.newConditionalFormatRule();
  // 先にあるものが強い: 合否のマス → 合格の行 → 志望学部の色
  const rules = [
    rule().whenFormulaSatisfied(pass).setFontColor('#e00000').setBold(true).setBackground(PINK).setRanges([res]).build(),
    rule().whenFormulaSatisfied(pass).setBackground(PINK).setRanges([line]).build(),
  ].concat(FACULTY_COLORS.map(([w, c]) => rule().whenTextContains(w).setBackground(c).setRanges([fac]).build()));
  sh.setConditionalFormatRules(rules);
}
function out_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
function field_(text, label) {
  const line = text.split('\n').find((l) => l.replace(/^\s+/, '').startsWith(label + ':') || l.replace(/^\s+/, '').startsWith(label + '：'));
  return line ? line.replace(/^[^:：]*[:：]\s*/, '').trim() : '';
}
// 「=」などで始まる内容が式として動かないように、先頭に ' を付ける
function safe_(s) { return /^[=+\-@]/.test(s) ? "'" + s : s; }
// 比べるための形: 空白・記号を消し、「高等学校」→「高校」、「中学校」→「中学」、英字は大文字
function key_(s) {
  return String(s || '').replace(/[\s　・･\-－ー‐_]/g, '').replace(/高等学校/g, '高校').replace(/中学校/g, '中学').toUpperCase();
}
// 部員シートから、出身高校・出身中学・U-15のチームが同じ部員を探す(例: 吉村、石塚 / 名和(U-15) / 森田(中学校))
function sameMembers_(school, jhs, team3) {
  const rows = members_().getDataRange().getValues().slice(1);
  const s = key_(school), j = key_(jhs), t = key_(team3);
  const names = [];
  rows.forEach((r) => {
    const name = String(r[0] || '').trim();
    if (!name) return;
    if (s && key_(r[1]) === s) names.push(name);
    else if (t && key_(r[3]) === t) names.push(name + '(U-15)');
    else if (j && key_(r[2]) === j) names.push(name + '(中学校)');
  });
  return names.join('、');
}
function addRoster_(f) {
  const sh = roster_();
  // 入部予定の人の練習参加: 名簿にもういる人は、行は増やさない(練習の希望日は名簿に入れない。ひとことだけ備考に足す)
  if (f['申込'] === '入部予定') {
    const rows = sh.getDataRange().getValues();
    const i = rows.findIndex((r, k) => k > 0 && same_(r, [, f['名前'], f['フリガナ']]));
    if (i > 0) {
      const add = f['ひとこと'] || '';
      if (add) {
        sh.getRange(i + 1, C['備考'] + 1).setValue(safe_(addText_(rows[i][C['備考']], add)));
        pend_({ op: 'add', k: key_(rows[i][1]), c: C['備考'], v: add });
      }
      return;
    }
  }
  const r = sh.getLastRow() + 1;
  const pos = f['希望ポジション'].replace(/・/g, ', ');
  const route = f['入試方法'] && f['入試方法'] !== '未定' ? f['入試方法'] : '';
  const same = sameMembers_(f['出身高校'], f['出身中学'], f['3種所属']);
  const note = [route, f['3種所属'] ? (/U-?15|ジュニアユース|中学/i.test(f['3種所属']) ? '' : 'U-15 ') + f['3種所属'] : '', f['ひとこと'], same && '同じ出身校: ' + same].filter(String).join('、');
  const main = MAIN.map(() => '');
  main[0] = nextNo_(sh); main[C['氏名']] = f['名前']; main[C['ふりがな']] = f['フリガナ']; main[C['志望学部']] = f['希望学部'];
  main[C['出身チーム']] = f['2種所属'] || f['出身高校']; main[C['ポジション']] = pos; main[C['備考']] = note;
  sh.appendRow(main.map(safe_));
  sh.getRange(r, 1, 1, MAIN.length).setBorder(true, true, true, true, true, true);
  sh.getRange(r, 1).setHorizontalAlignment('center');
}

// 申込ページから(誰でも送れる)
function doPost(e) {
  const raw = String((e && e.postData && e.postData.contents) || '');
  if (raw.charAt(0) === '{') {
    if (/^\{"key":"[^"]*",("v":\d+,)?"roster":/.test(raw)) return rosterPut_(raw);
    return syncPost_(raw);
  }
  const text = raw.slice(0, 5000);
  if (!/申込】/.test(text) || !field_(text, '名前')) return out_({ ok: false, error: 'form' });
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const sh = sheet_();
    const id = sh.getLastRow(); // 1行目は見出しなので、最初の申込が1番
    const at = new Date();
    const f = {};
    COLS.forEach((c) => { f[c] = field_(text, c); });
    sh.appendRow([id, at].concat(COLS.map((c) => safe_(f[c])), [safe_(text)]));
    addRoster_(f);
    PropertiesService.getScriptProperties().setProperty('copied', String(id));
    return out_({ ok: true, id: id });
  } finally {
    lock.releaseLock();
  }
}

// 勧誘ノートから(合言葉が合うときだけ)
function doGet(e) {
  const p = (e && e.parameter) || {};
  // 申込フォーム用: アプリで入れた練習日だけ(誰でも読める。高校生の情報は入れない)
  if (p.dates) {
    const s = (syncGet_().data || {}).set || {};
    const g = (k) => String(s[k] || '');
    return out_({ ok: true, dates: g('dates'), club: g('club'), place: g('place'), meet: g('meet'), bring: g('bring') });
  }
  if (p.key !== KEY) return out_({ ok: false, error: 'key' });
  if (p.format === 'csv') return rosterCsv_();
  if (p.sync) return out_(syncGet_());
  const after = Number(p.after || 0);
  const rows = sheet_().getDataRange().getValues().slice(1);
  const items = rows.filter((r) => Number(r[0]) > after).map((r) => ({ id: Number(r[0]), at: r[1] instanceof Date ? r[1].toISOString() : String(r[1]), text: String(r[r.length - 1]).replace(/^'/, '') }));
  return out_({ ok: true, items: items, roster: rosterRows_() });
}
// 名簿シートの人と合否(アプリに合否・入部確定を出し、名簿にだけいる人もアプリに入れる)
function rosterRows_() {
  if (!SpreadsheetApp.getActiveSpreadsheet().getSheetByName(ROSTER)) return [];
  const g = (r, m) => String(r[C[m]] || '').trim();
  return roster_().getDataRange().getDisplayValues().slice(1).map((r) => ({
    name: g(r, '氏名'), kana: g(r, 'ふりがな'), team: g(r, '出身チーム'), pos: g(r, 'ポジション'),
    faculty: g(r, '志望学部'), result: g(r, '合否'), note: g(r, '備考'),
  })).filter((x) => x.name);
}
// 次の番号(A列の一番大きい番号 + 1)
function nextNo_(sh) {
  const v = sh.getLastRow() > 1 ? sh.getRange(2, 1, sh.getLastRow() - 1, 1).getValues().map((r) => Number(r[0]) || 0) : [];
  return Math.max(0, ...v) + 1;
}

// Excel のマクロ(excel.bas)から: Excel の名簿と「名簿」シートを同じにする(合言葉が合うときだけ)。Excel が一番
// - Excel に入っているものは Excel の内容に。Excel で消したところは消し、Excel がもとから空のところだけ名簿シートの内容を残す
//   (前に同期したときの内容は隠しシート「Excel前回」に残す)
// - ただし、そのあと勧誘ノートで直した・消した人と、申込で備考に足したことは Excel にも入れる(隠しの「Excelへ」に覚えておく)
// - 同じ人(氏名か、ふりがなが同じ)が何行もあるときは1行にまとめる。名簿シートの並びは Excel と同じにする
// - Excel にだけいる人は名簿シートに足し、名簿シートにだけいる人(新しい申込など)は Excel に足す。
//   前に同期したあと Excel から消した人は名簿シートからも消す
// - v=2 以上(今のマクロ)には、Excel に書く内容を「タブ区切りの文字(日本語は \uXXXX)」で返す。v=3 には Excel で消す行(D)も返す
const EXCEL_BASE = 'Excel前回';
const PEND = 'xlPend';
const clean_ = (v) => String(v == null ? '' : v).replace(/^'/, '').trim();
function kanaKey_(s) {
  return String(s || '').replace(/[\s　・･]/g, '').replace(/[\u30a1-\u30f6]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));
}
// 同じ人か(氏名か、ふりがなが同じ)
function same_(a, b) {
  const ka = kanaKey_(a[C['ふりがな']]);
  return (!!clean_(a[1]) && key_(a[1]) === key_(b[1])) || (!!ka && ka === kanaKey_(b[C['ふりがな']]));
}
// 文に足す(もう入っているところは足さない)
function addText_(old, add) {
  old = clean_(old);
  const parts = clean_(add).split(/[、,]/).map((x) => x.trim()).filter((x) => x && old.indexOf(x) < 0);
  return [old].concat(parts).filter(String).join('、');
}
// 同じ人の行をまとめる: 空いているところは埋め、備考は足す
function mergeRow_(dst, src, cols) {
  cols.forEach((k) => {
    if (!clean_(dst[k])) dst[k] = src[k];
    else if (k === C['備考']) dst[k] = addText_(dst[k], src[k]);
  });
}
// あとで Excel にも入れること
function pend_(op) {
  const props = PropertiesService.getScriptProperties();
  const a = JSON.parse(props.getProperty(PEND) || '[]');
  a.push(op);
  while (a.length > 1 && JSON.stringify(a).length > 8000) a.shift();
  props.setProperty(PEND, JSON.stringify(a));
}
function rosterPut_(raw) {
  let j;
  try { j = JSON.parse(raw); } catch (err) { return out_({ ok: false, error: 'json' }); }
  const ver = Number(j.v) || 1, v2 = ver >= 2, v3 = ver >= 3;
  const ng = (e) => (v2 ? ContentService.createTextOutput('NG\t' + e).setMimeType(ContentService.MimeType.TEXT) : out_({ ok: false, error: e }));
  if (j.key !== KEY) return ng('key');
  const rows = Array.isArray(j.roster) ? j.roster : [];
  const ALIAS = { '名前': '氏名', 'フリガナ': 'ふりがな', '出身高校': '出身チーム', '希望ポジション': 'ポジション', '希望学部': '志望学部' };
  const name = (v) => { const s = String(v || '').replace(/[\s　]/g, ''); return ALIAS[s] || s; };
  const h = rows.slice(0, 20).findIndex((r) => Array.isArray(r) && r.some((v) => name(v) === '氏名'));
  if (h < 0) return ng('head');
  const head = rows[h].map(name);
  const map = []; // [Excel の列, 名簿シートの列]
  MAIN.forEach((m, k) => { const i = head.indexOf(m); if (k > 0 && i >= 0) map.push([i, k]); });
  const cols = map.map((x) => x[1]);
  const ni = head.indexOf('氏名');
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    // 勧誘ノートで消した人を先に名簿シートから消す(アプリでまだ保存していなくても)
    try { const app = syncGet_().data; if (app) appToRoster_(null, app); } catch (err) { /* アプリの中身が読めなくても同期は続ける */ }
    const sh = roster_();
    const have = sh.getDataRange().getValues();
    const W = Math.max(MAIN.length, ...have.map((x) => x.length));
    const pad = (x) => { x = (x || []).slice(); while (x.length < W) x.push(''); return x; };
    let bs = ss.getSheetByName(EXCEL_BASE);
    const base = {};
    if (bs) bs.getDataRange().getValues().forEach((r) => { if (String(r[0] || '')) base[String(r[0])] = r; });
    const props = PropertiesService.getScriptProperties();
    const ops = JSON.parse(props.getProperty(PEND) || '[]');
    // Excel の人
    const X = [];
    rows.slice(h + 1).forEach((r, n) => {
      if (!Array.isArray(r) || !clean_(r[ni])) return;
      const v = MAIN.map(() => '');
      map.forEach(([e, k]) => { v[k] = clean_(r[e]); });
      X.push({ n: h + 1 + n, v: v, force: {} });
    });
    // 勧誘ノート・申込で変わったところを先に入れる(Excel より新しいので、こちらにする)
    const keep = [];
    ops.forEach((op) => {
      const hit = X.filter((x) => !x.gone && key_(x.v[1]) === op.k);
      if (op.op === 'del') {
        if (v3) hit.forEach((x) => { x.gone = true; });
        else { keep.push(op); hit.forEach((x) => { x.skip = true; }); }
        return;
      }
      if (cols.indexOf(op.c) < 0) return;
      hit.forEach((x) => { x.v[op.c] = op.op === 'add' ? addText_(x.v[op.c], op.v) : clean_(op.v); x.force[op.c] = true; });
    });
    // Excel に同じ人が何行もいたら、上の行にまとめて下の行は消す
    if (v3) X.forEach((x, i) => {
      if (x.gone || x.skip) return;
      const y = X.slice(0, i).find((y) => !y.gone && !y.skip && same_(y.v, x.v));
      if (y) { mergeRow_(y.v, x.v, cols); cols.forEach((k) => { if (x.force[k]) y.force[k] = true; }); x.gone = true; x.dup = true; }
    });
    // 名簿シートに同じ人が何行もいたら、上の行にまとめる
    const ALL = MAIN.map((m, k) => k).slice(1);
    let S = [];
    have.slice(1).forEach((r) => {
      const x = pad(r);
      const y = clean_(x[1]) && S.find((y) => clean_(y[1]) && same_(y, x));
      if (y) mergeRow_(y, x, ALL); else S.push(x);
    });
    // 前に同期したあと Excel から消した人は、名簿シートからも消す(別の表で押したときに消えすぎないよう、多すぎるときは消さない)
    const gone = S.filter((s) => clean_(s[1]) && base[key_(s[1])] && !X.some((x) => same_(x.v, s)));
    let removed = 0;
    if (gone.length && gone.length <= Math.max(5, Object.keys(base).length * 0.3)) { S = S.filter((s) => gone.indexOf(s) < 0); removed = gone.length; }
    let no = Math.max(0, ...S.map((s) => Number(s[0]) || 0)) + 1;
    let updated = 0, added = 0;
    const used = [];
    const live = X.filter((x) => !x.gone && !x.skip);
    live.forEach((x) => {
      const free = S.filter((s) => clean_(s[1]) && used.indexOf(s) < 0);
      let s = free.find((s) => key_(s[1]) === key_(x.v[1])) || free.find((s) => same_(x.v, s));
      const isNew = !s;
      if (isNew) { s = pad([no++]); }
      const b = base[key_(x.v[1])];
      let diff = false;
      cols.forEach((k) => {
        const ex = x.v[k], cur = clean_(s[k]);
        let v = x.force[k] || ex || (b && clean_(b[k])) ? ex : cur;
        if (!b && k === C['備考'] && ex && cur) v = addText_(ex, cur); // 初めて合わせるとき、名簿シートにしかない備考(申込の希望日など)は足す
        if (v !== cur) { s[k] = safe_(v); diff = true; }
      });
      if (isNew) { S.push(s); added++; } else if (diff) updated++;
      used.push(s); x.s = s;
    });
    // 並びを Excel と同じにして書く(Excel にない人はそのあと)
    const out = [pad(have[0])].concat(live.map((x) => x.s), S.filter((s) => used.indexOf(s) < 0));
    if (JSON.stringify(out) !== JSON.stringify(have.map(pad))) {
      sh.getRange(1, 1, out.length, W).setValues(out);
      if (have.length > out.length) sh.deleteRows(out.length + 1, have.length - out.length);
      if (out.length > have.length) sh.getRange(have.length + 1, 1, out.length - have.length, MAIN.length).setBorder(true, true, true, true, true, true);
    }
    // 同期したあとの内容を「前回」として残す(Excel にもこの内容が入る)
    const snap = out.slice(1).filter((x) => clean_(x[1])).map((x) => [key_(x[1])].concat(x.slice(1, MAIN.length).map(clean_)));
    if (!bs) { bs = ss.insertSheet(EXCEL_BASE); bs.hideSheet(); }
    bs.clear();
    if (snap.length) bs.getRange(1, 1, snap.length, MAIN.length).setValues(snap);
    props.setProperty(PEND, JSON.stringify(keep));
    if (!v2) return out_({ ok: true, updated: updated, added: added });
    const esc = (v) => clean_(v).replace(/[^\x20-\x5b\x5d-\x7e]/g, (c) => '\\u' + ('000' + c.charCodeAt(0).toString(16)).slice(-4));
    const cm = MAIN.slice(1).map((m, k) => { const p = map.find((x) => x[1] === k + 1); return p ? p[0] : -1; });
    const lines = ['OK\t' + updated + '\t' + added + '\t' + removed, cm.join('\t')];
    out.forEach((x, i) => {
      if (i === 0 || !clean_(x[1])) return;
      const l = live.find((y) => y.s === x);
      lines.push([l ? l.n : -1].concat(x.slice(1, MAIN.length).map(esc)).join('\t'));
    });
    if (v3) X.forEach((x) => { if (x.gone) lines.push('D\t' + x.n); });
    return ContentService.createTextOutput(lines.join('\n')).setMimeType(ContentService.MimeType.TEXT);
  } finally {
    lock.releaseLock();
  }
}

// 勧誘ノートで直した・消した人を名簿シートに入れ、Excel にもあとで入れるよう覚えておく(前に保存した中身と比べる)
const APPCOL = [['name', '氏名'], ['kana', 'ふりがな'], ['result', '合否'], ['faculty', '志望学部'], ['team', '出身チーム'], ['pos', 'ポジション'], ['memo', '備考']];
function appVal_(p, f) { return clean_(f === 'team' ? (p.team2 || p.school) : p[f]); }
function appToRoster_(a, b) {
  if (!b || !SpreadsheetApp.getActiveSpreadsheet().getSheetByName(ROSTER)) return;
  const sh = roster_();
  const rows = sh.getDataRange().getValues();
  const find = (p) => rows.findIndex((r, i) => i > 0 && same_(r, [, p.name, p.kana]));
  const del = [];
  // 勧誘ノートで消した人(まだ名簿シート・Excel から消していない人)を消す
  const props = PropertiesService.getScriptProperties();
  const removed = (b.removed || []).map((x) => key_(x && x.name)).filter(String);
  let done = JSON.parse(props.getProperty('rmDone') || '[]').filter((k) => removed.indexOf(k) >= 0);
  removed.forEach((k) => {
    if (done.indexOf(k) >= 0) return;
    rows.forEach((r, i) => { if (i > 0 && key_(r[1]) === k && del.indexOf(i) < 0) del.push(i); });
    pend_({ op: 'del', k: k });
    done.push(k);
  });
  while (done.length > 1 && JSON.stringify(done).length > 8000) done.shift();
  props.setProperty('rmDone', JSON.stringify(done));
  // 勧誘ノートで直したところ(前に保存した中身と比べて変わったところだけ)
  const now = {};
  (b.people || []).forEach((p) => { now[p.id] = p; });
  ((a && a.people) || []).forEach((o) => {
    if (!o || !o.name) return;
    const p = now[o.id];
    const i = find(o);
    if (!p || i < 0 || del.indexOf(i) >= 0) return;
    let k0 = key_(o.name);
    APPCOL.forEach(([f, m]) => {
      const v = appVal_(p, f), c = C[m];
      if (v === appVal_(o, f) || clean_(rows[i][c]) === v || (c === 1 && !v)) return;
      rows[i][c] = safe_(v);
      sh.getRange(i + 1, c + 1).setValue(safe_(v));
      pend_({ op: 'set', k: k0, c: c, v: v });
      if (c === 1) k0 = key_(v);
    });
  });
  del.sort((x, y) => y - x).forEach((i) => sh.deleteRow(i + 1));
}

// ---------- 勧誘ノートの中身をパソコン・スマホで同じにする(合言葉が合うときだけ) ----------
// 中身(JSON)は隠しシート「アプリ」に入れる(1つのマスに入る文字数に限りがあるので分けて入れる)。
// rev は保存するたびに1つ増える番号。アプリは読んだときの rev を付けて送り、その間にほかの端末が保存していたら断る
const APP = 'アプリ';
const CHUNK = 40000;
function syncGet_() {
  const rev = Number(PropertiesService.getScriptProperties().getProperty('rev') || 0);
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(APP);
  if (!rev || !sh || !sh.getLastRow()) return { ok: true, rev: rev, data: null };
  const text = sh.getRange(1, 1, sh.getLastRow(), 1).getValues().map((r) => String(r[0])).join('');
  return { ok: true, rev: rev, data: JSON.parse(text) };
}
function syncPost_(raw) {
  let j;
  try { j = JSON.parse(raw); } catch (err) { return out_({ ok: false, error: 'json' }); }
  if (j.key !== KEY) return out_({ ok: false, error: 'key' });
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const props = PropertiesService.getScriptProperties();
    const rev = Number(props.getProperty('rev') || 0);
    if (Number(j.rev) !== rev) return out_({ ok: false, error: 'rev', rev: rev });
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    let sh = ss.getSheetByName(APP);
    if (!sh) { sh = ss.insertSheet(APP); sh.hideSheet(); }
    const prev = sh.getLastRow() ? sh.getRange(1, 1, sh.getLastRow(), 1).getValues().map((r) => String(r[0])).join('') : '';
    const text = JSON.stringify(j.data);
    const parts = [];
    for (let i = 0; i < text.length; i += CHUNK) parts.push([text.slice(i, i + CHUNK)]);
    sh.clear();
    const range = sh.getRange(1, 1, parts.length, 1);
    range.setNumberFormat('@'); // 文字のまま入れる(「=」で始まっても式にしない)
    range.setValues(parts);
    props.setProperty('rev', String(rev + 1));
    try { appToRoster_(prev ? JSON.parse(prev) : null, j.data); } catch (err) { /* 名簿シートに入れられなくても保存はできている */ }
    return out_({ ok: true, rev: rev + 1 });
  } finally {
    lock.releaseLock();
  }
}

// Excel の「データ → Webから」で読む用: 名簿シートを CSV で(先頭に BOM を付けて UTF-8 と分かるように)
function rosterCsv_() {
  const rows = roster_().getDataRange().getDisplayValues().map((r) => r.slice(0, MAIN.length));
  if (rows.length) rows[0][0] = 'No.';
  const q = (v) => (/[",\n\r]/.test(v) ? '"' + String(v).replace(/"/g, '""') + '"' : String(v));
  const csv = rows.filter((r, i) => i === 0 || r.some((v) => String(v).trim())).map((r) => r.map(q).join(',')).join('\r\n');
  return ContentService.createTextOutput('\ufeff' + csv).setMimeType(ContentService.MimeType.CSV);
}

// ---------- スプレッドシートのメニュー「勧誘」 ----------
function onOpen() {
  SpreadsheetApp.getUi().createMenu('勧誘')
    .addItem('名簿・部員シートを作る(これまでの申込も名簿に入れる)', 'setup')
    .addItem('出身校が同じ部員を備考に入れる(まだの人だけ)', 'fillSameMembers')
    .addItem('名簿を整える(合格の人を上に・番号・線・色)', 'tidyRoster')
    .addToUi();
}
function setup() {
  members_();
  roster_();
  sheet_();
  return copyApplies();
}
// 「申込」シートの申込のうち、まだ名簿に足していないもの(番号で覚えておく)を名簿に足す
function copyApplies() {
  const props = PropertiesService.getScriptProperties();
  const done = Number(props.getProperty('copied') || 0);
  let last = done, count = 0;
  sheet_().getDataRange().getValues().slice(1).forEach((r) => {
    const id = Number(r[0]);
    if (!(id > done)) return;
    const text = String(r[r.length - 1]);
    const f = {};
    COLS.forEach((c) => { f[c] = field_(text, c); });
    if (f['名前']) { addRoster_(f); count++; }
    last = Math.max(last, id);
  });
  props.setProperty('copied', String(last));
  return count;
}
// 備考に「同じ出身校: …」がまだない人に入れる(「出身チーム」を出身校・チームとして探す)
function fillSameMembers() {
  const sh = roster_();
  const n = sh.getLastRow() - 1;
  if (n < 1) return 0;
  const rows = sh.getRange(2, 1, n, MAIN.length).getValues();
  let count = 0;
  rows.forEach((r, i) => {
    const note = String(r[C['備考']] || '');
    if (!String(r[C['氏名']] || '').trim() || /同じ出身校/.test(note)) return;
    const v = sameMembers_(r[C['出身チーム']], '', '');
    if (v) { sh.getRange(i + 2, C['備考'] + 1).setValue([note, '同じ出身校: ' + v].filter(String).join('、')); count++; }
  });
  return count;
}
// 合格の人を上に(それぞれの中は今の順のまま)、番号がない人に番号、線と色を付け直す
function tidyRoster() {
  const sh = roster_();
  const n = sh.getLastRow() - 1;
  if (n < 1) return;
  const w = Math.max(sh.getLastColumn(), MAIN.length);
  const rows = sh.getRange(2, 1, n, w).getValues();
  const pass = (r) => /合格/.test(String(r[C['合否']])) && !/不合格/.test(String(r[C['合否']]));
  const sorted = rows.filter(pass).concat(rows.filter((r) => !pass(r)));
  let no = Math.max(0, ...rows.map((r) => Number(r[0]) || 0));
  sorted.forEach((r) => { if (String(r[C['氏名']] || '').trim() && !(Number(r[0]) > 0)) r[0] = ++no; });
  sh.getRange(2, 1, n, w).setValues(sorted);
  look_(sh);
}
