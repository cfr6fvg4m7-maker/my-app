// 勧誘ノートの申込を受け取る Google Apps Script(Googleスプレッドシートの「拡張機能 → Apps Script」に貼り付けて使う)。
// - 申込ページから届いた申込を「名簿」シートに、部の名簿と同じ形(氏名・ふりがな・出身チーム・ポジション・志望学部・合否・
//   出身校が同じ部員・備考)で1行ずつ足す。「ファイル → ダウンロード → Microsoft Excel」でExcelにできる
// - 「部員」シートに部員の出身校を書いておくと、「出身校が同じ部員」を自動で入れる
// - 「申込」シートには届いた文章をそのまま残し、勧誘ノート(合言葉 KEY を知っているアプリ)にだけ渡す
// アプリの「受け取り用のコードをコピー」で、KEY が入った状態でコピーされる。
const KEY = '__KEY__';
const SHEET = '申込';
const ROSTER = '名簿';
const MEMBERS = '部員';
const COLS = ['申込', '名前', 'フリガナ', '3種所属', '2種所属', '出身高校', '出身中学', '身長', '体重', '希望ポジション', '緊急連絡先', '希望学部', '入試方法', '希望日', 'ひとこと'];
// 名簿: A〜I が部の名簿の形、J は空ける、K から右は申込の細かい内容
const MAIN = ['', '氏名', 'ふりがな', '出身チーム', 'ポジション', '志望学部', '合否', '出身校が同じ部員', '備考'];
const EXTRA = ['出身高校', '出身中学', '3種所属', '身長', '体重', '緊急連絡先', '入試方法', '申込', '希望日', '受付日時'];
const X = MAIN.length + 2; // EXTRA の最初の列(K)
const FACULTY_COLORS = [['教育', '#e4d7f5'], ['経営', '#dde8f6'], ['国際', '#fde9c8'], ['人間科学', '#e2efda']];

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
    sh.appendRow(MAIN.concat([''], EXTRA));
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, MAIN.length).setFontWeight('bold').setHorizontalAlignment('center');
    sh.getRange(1, X, 1, EXTRA.length).setFontWeight('bold').setHorizontalAlignment('center').setBackground('#eeeeee');
    [30, 110, 150, 170, 100, 170, 80, 140, 260].forEach((w, i) => sh.setColumnWidth(i + 1, w));
    sh.setColumnWidth(MAIN.length + 1, 20);
    setRules_(sh);
  }
  return sh;
}
// 志望学部の色・合格の赤字・合格の行をピンクに(あとから足した行にも効く)
function setRules_(sh) {
  const rows = sh.getMaxRows();
  const fac = sh.getRange(2, 6, rows, 1), res = sh.getRange(2, 7, rows, 1), line = sh.getRange(2, 1, rows, MAIN.length);
  const rule = () => SpreadsheetApp.newConditionalFormatRule();
  const rules = FACULTY_COLORS.map(([w, c]) => rule().whenTextContains(w).setBackground(c).setRanges([fac]).build());
  rules.push(rule().whenTextEqualTo('不合格').setFontColor('#000000').setRanges([res]).build());
  rules.push(rule().whenTextContains('合格').setFontColor('#e00000').setBold(true).setRanges([res]).build());
  rules.push(rule().whenFormulaSatisfied('=OR($G2="合格",$G2="ほぼ合格")').setBackground('#fde4f2').setRanges([line]).build());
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
// 「2026/12/19(土) 9:00、2026/12/26(土)」→「12/19・12/26参加希望」
function shortDates_(s) {
  const m = String(s || '').match(/\d{4}\/\d{1,2}\/\d{1,2}/g);
  return m ? m.map((d) => d.replace(/^\d{4}\//, '')).join('・') + '参加希望' : '';
}
function addRoster_(f, at) {
  const sh = roster_();
  const r = sh.getLastRow() + 1;
  const pos = f['希望ポジション'].replace(/・/g, ', ');
  const route = f['入試方法'] && f['入試方法'] !== '未定' ? f['入試方法'] : '';
  const note = [route, f['3種所属'] ? (/U-?15|ジュニアユース|中学/i.test(f['3種所属']) ? '' : 'U-15 ') + f['3種所属'] : '', shortDates_(f['希望日']), f['ひとこと']].filter(String).join('、');
  const main = [r - 1, f['名前'], f['フリガナ'], f['2種所属'] || f['出身高校'], pos, f['希望学部'], '',
    sameMembers_(f['出身高校'], f['出身中学'], f['3種所属']), note];
  const extra = [f['出身高校'], f['出身中学'], f['3種所属'], f['身長'], f['体重'], f['緊急連絡先'], f['入試方法'], f['申込'], f['希望日'], at];
  sh.appendRow(main.map(safe_).concat([''], extra.map(safe_)));
  sh.getRange(r, 1, 1, MAIN.length).setBorder(true, true, true, true, true, true);
  sh.getRange(r, 1).setHorizontalAlignment('center');
}

// 申込ページから(誰でも送れる)
function doPost(e) {
  const text = String((e && e.postData && e.postData.contents) || '').slice(0, 5000);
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
    addRoster_(f, at);
    return out_({ ok: true, id: id });
  } finally {
    lock.releaseLock();
  }
}

// 勧誘ノートから(合言葉が合うときだけ)
function doGet(e) {
  const p = (e && e.parameter) || {};
  if (p.key !== KEY) return out_({ ok: false, error: 'key' });
  const after = Number(p.after || 0);
  const rows = sheet_().getDataRange().getValues().slice(1);
  const items = rows.filter((r) => Number(r[0]) > after).map((r) => ({ id: Number(r[0]), at: r[1] instanceof Date ? r[1].toISOString() : String(r[1]), text: String(r[r.length - 1]).replace(/^'/, '') }));
  return out_({ ok: true, items: items });
}

// ---------- スプレッドシートのメニュー「勧誘」 ----------
function onOpen() {
  SpreadsheetApp.getUi().createMenu('勧誘')
    .addItem('名簿・部員シートを作る(これまでの申込も名簿に入れる)', 'setup')
    .addItem('出身校が同じ部員を入れる(空いているところだけ)', 'fillSameMembers')
    .addItem('名簿の番号・線・色を整える', 'tidyRoster')
    .addToUi();
}
function setup() {
  members_();
  roster_();
  sheet_();
  return copyApplies();
}
// 「申込」シートにあって「名簿」にまだない申込を、名簿に足す(受付日時で見分ける)
function copyApplies() {
  const ro = roster_();
  const atCol = X + EXTRA.length - 1; // 名簿の「受付日時」の列
  const n = ro.getLastRow() - 1;
  const have = {};
  if (n > 0) ro.getRange(2, atCol, n, 1).getValues().forEach((r) => { if (r[0]) have[new Date(r[0]).getTime()] = true; });
  let count = 0;
  sheet_().getDataRange().getValues().slice(1).forEach((r) => {
    const at = r[1];
    if (!at || have[new Date(at).getTime()]) return;
    const text = String(r[r.length - 1]);
    const f = {};
    COLS.forEach((c) => { f[c] = field_(text, c); });
    if (!f['名前']) return;
    addRoster_(f, at);
    count++;
  });
  return count;
}
// 名簿の「出身校が同じ部員」が空の行に入れる(手で貼り付けた行は「出身チーム」を出身校として探す)
function fillSameMembers() {
  const sh = roster_();
  const n = sh.getLastRow() - 1;
  if (n < 1) return 0;
  const rows = sh.getRange(2, 1, n, X + 2).getValues();
  let count = 0;
  rows.forEach((r, i) => {
    if (!String(r[1] || '').trim() || String(r[7] || '').trim()) return;
    const v = sameMembers_(r[X - 1] || r[3], r[X], r[X + 1]);
    if (v) { sh.getRange(i + 2, 8).setValue(v); count++; }
  });
  return count;
}
function tidyRoster() {
  const sh = roster_();
  const n = sh.getLastRow() - 1;
  if (n < 1) return;
  const nums = [];
  for (let i = 1; i <= n; i++) nums.push([i]);
  sh.getRange(2, 1, n, 1).setValues(nums).setHorizontalAlignment('center');
  sh.getRange(1, 1, n + 1, MAIN.length).setBorder(true, true, true, true, true, true);
  setRules_(sh);
}
