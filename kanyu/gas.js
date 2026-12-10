// 勧誘ノートの申込を受け取る Google Apps Script(Googleスプレッドシートの「拡張機能 → Apps Script」に貼り付けて使う)。
// 申込ページから届いた申込をこのシートに1行ずつ書き、勧誘ノート(合言葉 KEY を知っているアプリ)にだけ渡す。
// アプリの「受け取り用のコードをコピー」で、KEY が入った状態でコピーされる。
const KEY = '__KEY__';
const SHEET = '申込';
const COLS = ['申込', '名前', 'フリガナ', '3種所属', '2種所属', '出身高校', '出身中学', '身長', '体重', '希望ポジション', '緊急連絡先', '希望学部', '入試方法', '希望日', 'ひとこと'];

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
function out_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
function field_(text, label) {
  const line = text.split('\n').find((l) => l.replace(/^\s+/, '').startsWith(label + ':') || l.replace(/^\s+/, '').startsWith(label + '：'));
  return line ? line.replace(/^[^:：]*[:：]\s*/, '').trim() : '';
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
    // 「=」などで始まる内容が式として動かないように、先頭に ' を付ける
    const safe = (s) => (/^[=+\-@]/.test(s) ? "'" + s : s);
    sh.appendRow([id, new Date()].concat(COLS.map((c) => safe(field_(text, c))), [safe(text)]));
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
