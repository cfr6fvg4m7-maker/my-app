// 勧誘ノート(kanyu/): 高校生の名簿・練習参加の申込ページと取り込み・連絡文・ホームの「連絡する人」
const { test, expect } = require('@playwright/test');

const NOW = new Date(2026, 11, 10, 10, 0); // 2026-12-10(木) 10:00

test.use({ permissions: ['clipboard-read', 'clipboard-write'] });

async function open(page, data) {
  await page.clock.install({ time: NOW });
  // クリップボードはテストどうしで共有されるので、ページごとの入れ物にする(同じタブの中では移動しても残る)
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: {
      writeText: async (t) => sessionStorage.setItem('__clip', t),
      readText: async () => sessionStorage.getItem('__clip') || '',
    } });
  });
  if (data) await page.addInitScript((d) => { if (!localStorage.getItem('kanyu')) localStorage.setItem('kanyu', JSON.stringify(d)); }, data);
  page.on('dialog', (d) => d.accept(d.type() === 'prompt' ? (page.__answers || []).shift() || '' : undefined));
  await page.goto('/kanyu/');
}
const SET = { club: '〇〇大学サッカー部', me: '営業部長の山田', place: '人工芝グラウンド', time: '9:00〜11:30', meet: '8:40に正門前', bring: 'スパイク', staff: '山田、佐藤', dates: '2026-12-19 9:00\n2026-12-26 9:00\n2026-12-01 9:00', placeV: 1 };

test('申込ページで入力 → LINEの文章 → アプリに取り込むと名簿と練習の予定に入る', async ({ page }) => {
  await open(page, { set: SET });
  await page.locator('.tabbar [data-tab="set"]').click();
  const url = await page.evaluate(() => window.__kanyu.applyUrl());
  expect(url).toContain('/kanyu/apply.html?');
  expect(url).not.toContain('2026-12-01'); // 過ぎた日は出さない

  // 高校生側
  await page.route('https://line.me/**', (r) => r.fulfill({ body: 'line' }));
  await page.goto(url);
  await expect(page.locator('#club')).toHaveText('〇〇大学サッカー部');
  await expect(page.locator('#dates label')).toHaveCount(2);
  await page.locator('label', { hasText: '入部希望' }).click();
  await page.fill('[name=name]', '鈴木 一郎');
  await page.fill('[name=kana]', 'スズキ イチロウ');
  await page.fill('[name=team3]', '〇〇FC U-15');
  await page.fill('[name=team2]', '△△高校サッカー部');
  await page.fill('[name=school]', '△△高校');
  await page.fill('[name=jhs]', '□□中学校');
  await page.fill('[name=height]', '176');
  await page.fill('[name=weight]', '68');
  await page.locator('#pos label', { hasText: 'FW' }).click();
  await page.locator('#pos label', { hasText: 'MF' }).click();
  await page.fill('[name=emergency]', '母 090-1111-2222');
  await page.fill('[name=faculty]', '経営学部');
  await page.selectOption('[name=route]', '総合型選抜');
  await page.locator('#dates label', { hasText: '12/19(土)' }).click();
  await page.fill('[name=note]', '寮はありますか');
  const [req] = await Promise.all([page.waitForRequest('https://line.me/**'), page.click('button[type=submit]')]);
  const text = decodeURIComponent(new URL(req.url()).searchParams.get('text'));
  expect(text).toContain('【練習体験・入部申込】〇〇大学サッカー部');
  expect(text).toContain('申込: 入部希望');
  expect(text).toContain('身長: 176cm');
  expect(text).toContain('希望ポジション: MF・FW');
  expect(text).toContain('希望日: 2026/12/19(土) 9:00');

  // 部長側: コピーした申込を取り込む
  await page.goto('/kanyu/');
  await page.evaluate((t) => navigator.clipboard.writeText(t), text);
  await page.locator('.tabbar [data-tab="set"]').click();
  await page.locator('summary', { hasText: 'その他' }).click();
  await page.click('[data-act="paste-apply"]');
  const view = page.locator('#dlg-view');
  await expect(view).toBeVisible();
  await expect(view.locator('h2')).toContainText('鈴木 一郎');
  await expect(view.locator('h2 .badge')).toHaveText('練習参加予定');
  await expect(view).toContainText('△△高校');
  for (const t of ['入部希望', 'スズキ イチロウ', '〇〇FC U-15', '△△高校サッカー部', '□□中学校', '176cm', '68kg', 'MF・FW', '母 090-1111-2222', '経営学部', '総合型選抜', '寮はありますか']) await expect(view).toContainText(t);
  await view.locator('[data-act="close-view"]').click();

  // 同じ申込をもう一度取り込んでも、人も予定も増えない
  await page.click('[data-act="paste-apply"]');
  await page.locator('[data-act="close-view"]').click();
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('kanyu')));
  expect(saved.people).toHaveLength(1);
  expect(saved.visits).toHaveLength(1);
  expect(saved.people[0]).toMatchObject({ kana: 'スズキ イチロウ', team3: '〇〇FC U-15', team2: '△△高校サッカー部', school: '△△高校', jhs: '□□中学校', height: '176cm', weight: '68kg', pos: 'MF・FW', emergency: '母 090-1111-2222', faculty: '経営学部', route: '総合型選抜', kind: '入部希望' });
  expect(saved.visits[0]).toMatchObject({ date: '2026-12-19', time: '9:00', state: 'plan' });

  await page.locator('.tabbar [data-tab="prac"]').click();
  await expect(page.locator('#prac-up')).toContainText('12/19(土)');
  await expect(page.locator('#prac-up')).toContainText('鈴木 一郎');
});

test('高校生を追加 → 連絡文(ひな形に名前・日付が入る) → 送ったと記録', async ({ page }) => {
  await open(page, { set: SET });
  await page.click('#btn-add');
  const f = page.locator('#f-person');
  await f.locator('[name=name]').fill('田中 健太');
  await f.locator('[name=school]').fill('□□高校');
  await f.locator('[name=pos]').fill('DF');
  await f.locator('[name=team2]').fill('□□高校サッカー部');
  await f.locator('[name=result]').fill('合格');
  await f.locator('button[value=save]').click();
  await expect.poll(() => page.evaluate(() => (JSON.parse(localStorage.getItem('kanyu') || '{}').people || [])[0]?.result)).toBe('合格'); // 合否もアプリで入れられる
  const view = page.locator('#dlg-view');
  await expect(view.locator('h2')).toContainText('田中 健太');

  // 練習参加を追加(次の練習日が最初に入っている)
  await view.locator('[data-act="add-visit"]').click();
  await expect(page.locator('#f-visit [name=date]')).toHaveValue('2026-12-19');
  await page.locator('#f-visit button[value=save]').click();

  await expect(view).toContainText('12/19(土) 9:00 予定');
  await page.locator('#dlg-view [data-act="msg"]').click();
  await expect(page.locator('#m-tpl')).toHaveValue('t2'); // 練習参加予定の人には「ご案内」
  const msg = await page.locator('#m-text').inputValue();
  expect(msg).toContain('田中 健太さん');
  expect(msg).toContain('12月19日(土)');
  expect(msg).toContain('人工芝グラウンド');
  expect(msg).toContain('〇〇大学サッカー部の営業部長の山田です');

  await page.click('[data-act="m-copy"]');
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(msg);
  await page.click('[data-act="m-log"]');
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('kanyu')));
  expect(saved.people[0].log.map((l) => l.text)).toContain('「練習参加のご案内」を送った');
});

test('ホーム: 今日の練習参加・前日連絡・連絡する人・出欠の記録', async ({ page }) => {
  const P = (id, name, o = {}) => ({ id, name, school: 'X高校', grade: '高3', pos: 'MF', status: 'contact', created: '2026-11-01', log: [], ...o });
  await open(page, {
    set: SET,
    people: [
      P('a', '今日来る人', { status: 'visit' }),
      P('b', '明日来る人', { status: 'visit' }),
      P('c', '連絡予定すぎ', { next: '2026-12-08' }),
      P('d', 'ずっと連絡なし', { log: [{ at: '2026-11-10', text: 'LINE' }] }),
      P('e', '未連絡', { status: 'lead' }),
      P('f', '入部確定', { status: 'join', next: '2026-12-01' }),
      P('g', '先週来た', { status: 'visit' }),
    ],
    visits: [
      { id: 'v1', pid: 'a', date: '2026-12-10', time: '9:00', state: 'plan' },
      { id: 'v2', pid: 'b', date: '2026-12-11', time: '9:00', state: 'plan' },
      { id: 'v3', pid: 'g', date: '2026-12-05', time: '9:00', state: 'plan' },
    ],
  });
  const days = page.locator('#home-days');
  await expect(days).toContainText('今日 12/10(木) の練習参加 1人');
  await expect(days).toContainText('明日 12/11(金) の練習参加 1人');
  const todo = page.locator('#home-todo');
  await expect(todo).toContainText('連絡予定すぎ');
  await expect(todo).toContainText('2日すぎ');
  await expect(page.locator('#home-todo-n')).toHaveText('6人');
  await expect(todo.locator('.person')).toHaveCount(5); // はじめは5人だけ(連絡予定をすぎた人が先)
  await todo.locator('[data-act="home-all"]').click();
  await expect(todo.locator('.person')).toHaveCount(6);
  await expect(todo).toContainText('最後の連絡から30日');
  await expect(todo).toContainText('まだ一度も連絡していない');
  await expect(todo).not.toContainText('入部確定');
  await expect(todo).toContainText('出欠を記録していない');

  // 先週の人の出欠
  await todo.locator('[data-act="came"]').click();
  await expect(todo).not.toContainText('出欠を記録していない');
  // 今日の人が来た → 練習参加済み、明日お礼の連絡
  await days.locator('[data-act="came"]').click();
  let saved = await page.evaluate(() => JSON.parse(localStorage.getItem('kanyu')));
  const a = saved.people.find((p) => p.id === 'a');
  expect(a.status).toBe('visited');
  expect(a.next).toBe('2026-12-11');

  // 明日の人に前日連絡
  await days.locator('[data-act="msg"][data-tpl="t3"]').click();
  await expect(page.locator('#tab-msg')).toBeVisible();
  await expect(page.locator('#m-text')).toHaveValue(/明日来る人さん\n\n明日 12月11日\(金\) の練習/);

  // 上の数字(全体・合格・入部確定・練習に来る予定)
  await page.locator('.tabbar [data-tab="home"]').click();
  await expect(page.locator('#home-kpi button')).toHaveText(['7全体', '0合格', '1入部確定', '1練習に来る予定']);
  // 状況の数からフィルター
  await page.locator('#home-pipe [data-st="join"]').click();
  await expect(page.locator('#list .person')).toHaveCount(1);
  await expect(page.locator('#list')).toContainText('入部確定');

  // 部内向けまとめ
  const sum = await page.evaluate(() => window.__kanyu.fullSummary());
  expect(sum).toContain('12/11(金) 1人: 明日来る人');
  expect(sum).toContain('入部確定 1人: 入部確定(MF)');
});

test('申込の文章を読む: 複数の希望日・全角コロン', async ({ page }) => {
  await open(page);
  const r = await page.evaluate(() => window.__kanyu.parseApply('【練習参加申込】A部\n名前：佐藤 翼\n高校: B高校\n希望日: 2026/12/19(土) 9:00、2026/1/9(土)\n'));
  expect(r.name).toBe('佐藤 翼');
  expect(r.dates).toEqual([{ date: '2026-12-19', time: '9:00' }, { date: '2026-01-09', time: '' }]);
  expect(await page.evaluate(() => window.__kanyu.parseApply('ただのメッセージ'))).toBeNull();
});

// ---------- 申込の自動受け取り(Apps Script: kanyu/gas.js) ----------
const fs = require('fs');
const path = require('path');
const vm = require('vm');

// gas.js を Google のかわりの小さな部品で動かす。見た目の設定(線・色など)は何もしない部品で受ける
function fakeGas(key) {
  const noop = new Proxy(function () {}, { get: (t, k) => (k === 'build' ? () => ({}) : noop), apply: () => noop });
  const sheets = {};
  function makeSheet(name) {
    const rows = [];
    const range = (r, c, nr = 1, nc = 1) => new Proxy({}, { get: (t, k) => {
      if (k === 'getValues') return () => Array.from({ length: nr }, (_, i) => Array.from({ length: nc }, (_, j) => (rows[r - 1 + i] || [])[c - 1 + j] ?? ''));
      if (k === 'setValue') return (v) => { (rows[r - 1] = rows[r - 1] || [])[c - 1] = v; return noop; };
      if (k === 'setValues') return (vs) => { vs.forEach((row, i) => row.forEach((v, j) => { (rows[r - 1 + i] = rows[r - 1 + i] || [])[c - 1 + j] = v; })); return noop; };
      return noop;
    } });
    return new Proxy({ rows }, { get: (t, k) => {
      if (k === 'rows') return rows;
      if (k === 'appendRow') return (r) => rows.push(r);
      if (k === 'clear') return () => { rows.length = 0; };
      if (k === 'deleteRows') return (r, n) => { rows.splice(r - 1, n); };
      if (k === 'deleteRow') return (r) => { rows.splice(r - 1, 1); };
      if (k === 'getLastRow') return () => rows.length;
      if (k === 'getLastColumn') return () => Math.max(0, ...rows.map((r) => r.length));
      if (k === 'getMaxRows') return () => 1000;
      if (k === 'getRange') return range;
      if (k === 'getDataRange') return () => ({ getValues: () => rows.map((r) => r.slice()), getDisplayValues: () => rows.map((r) => r.map((v) => String(v ?? ''))) });
      return noop;
    } });
  }
  const ss = { getSheetByName: (n) => sheets[n] || null, insertSheet: (n) => (sheets[n] = makeSheet(n)) };
  const ctx = {
    SpreadsheetApp: new Proxy({}, { get: (t, k) => (k === 'getActiveSpreadsheet' ? () => ss : noop) }),
    ContentService: { MimeType: { JSON: 'json', CSV: 'csv', TEXT: 'text' }, createTextOutput: (t) => ({ setMimeType: (m) => ({ body: t, mime: m }) }) },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => props[k] ?? null, setProperty: (k, v) => { props[k] = v; } }) },
  };
  const props = {};
  const code = fs.readFileSync(path.join(__dirname, '..', 'kanyu', 'gas.js'), 'utf8').replace('__KEY__', key);
  vm.runInNewContext(code + '\nthis.doGet = doGet; this.doPost = doPost; this.setup = setup; this.fillSameMembers = fillSameMembers; this.tidyRoster = tidyRoster; this.copyApplies = copyApplies;', ctx);
  return {
    sheets, ctx,
    get rows() { return sheets['申込'] ? sheets['申込'].rows : []; },
    post: (text) => JSON.parse(ctx.doPost({ postData: { contents: text } }).body),
    get: (parameter) => JSON.parse(ctx.doGet({ parameter }).body),
    raw: (parameter) => ctx.doGet({ parameter }),
  };
}
const GAS = 'https://script.google.com/macros/s/AKfyTEST_123/exec';
const APPLY = '【練習体験・入部申込】A部\n申込: 練習体験\n名前: 山本 大地\nフリガナ: ヤマモト ダイチ\n出身高校: =C高校\n希望日: 2026/12/19(土) 9:00\nひとこと: よろしく';

test('gas.js: 申込を1行ずつ書き、合言葉が合うときだけ渡す', () => {
  const g = fakeGas('secret1');
  expect(g.post('こんにちは')).toEqual({ ok: false, error: 'form' });
  expect(g.post(APPLY)).toEqual({ ok: true, id: 1 });
  expect(g.post(APPLY.replace('山本 大地', '木村 蓮'))).toEqual({ ok: true, id: 2 });
  expect(g.rows[0][0]).toBe('番号');
  expect(g.rows[1].slice(2, 7)).toEqual(['練習体験', '山本 大地', 'ヤマモト ダイチ', '', '']);
  expect(g.rows[1][7]).toBe("'=C高校"); // 式として動かない
  expect(g.get({ key: 'wrong' })).toEqual({ ok: false, error: 'key' });
  const all = g.get({ key: 'secret1' });
  expect(all.items.map((i) => i.id)).toEqual([1, 2]);
  expect(all.items[0].text).toBe(APPLY);
  expect(g.get({ key: 'secret1', after: '1' }).items.map((i) => i.id)).toEqual([2]);
});

test('gas.js: 名簿シートに部の名簿の形で足し、出身校が同じ部員を入れる', () => {
  const g = fakeGas('s');
  g.ctx.setup();
  const mem = g.sheets['部員'].rows;
  mem.push(['吉村', '大宮東高等学校', '', ''], ['石塚', '大宮 東高校', '', ''], ['名和', '別の高校', '', '浦和レッズU-15'], ['森田', '', '〇〇中学校', ''], ['関係ない人', 'Z高校', '', '']);
  const text = ['【練習体験・入部申込】A部', '申込: 入部希望', '名前: 窪田 颯輔', 'フリガナ: くぼた そうすけ', '3種所属: 浦和レッズ U-15',
    '2種所属: ', '出身高校: 大宮東高校', '出身中学: 〇〇中学', '身長: 176cm', '体重: 68kg', '希望ポジション: MF・ST',
    '緊急連絡先: 母 090', '希望学部: 経営学部 経営学科', '入試方法: 公募型推薦', '希望日: 2026/12/19(土) 9:00、2026/12/26(土) 9:00', 'ひとこと: よろしく'].join('\n');
  expect(g.post(text).ok).toBe(true);
  const ro = g.sheets['名簿'].rows;
  expect(ro[0]).toEqual(['', '氏名', 'ふりがな', '合否', '入部意思', '志望学部', '出身チーム', 'ポジション', '備考']);
  expect(ro[1]).toEqual([1, '窪田 颯輔', 'くぼた そうすけ', '', '', '経営学部 経営学科', '大宮東高校', 'MF, ST',
    '公募型推薦、浦和レッズ U-15、よろしく、同じ出身校: 吉村、石塚、名和(U-15)、森田(中学校)']);
  expect(g.rows[1]).toContain('母 090'); // 細かい内容は「申込」シートに

  // 手で貼り付けた行(出身チームだけ)にも、空いているところだけ入れる
  ro.push([2, '手入力', '', '', '', '', '大宮東高校', '', 'メモ'], [3, '書いてある', '', '', '', '', '大宮東高校', '', '同じ出身校: 自分で書いた']);
  expect(g.ctx.fillSameMembers()).toBe(1);
  expect(ro[2][8]).toBe('メモ、同じ出身校: 吉村、石塚');
  expect(ro[3][8]).toBe('同じ出身校: 自分で書いた');
  // 整える: 合格の人を上に(番号はそのまま)、番号のない人に番号
  ro[3][3] = '合格'; ro.push(['', '番号なし', '', '不合格', '', '', '', '', '']);
  g.ctx.tidyRoster();
  expect(ro.slice(1).map((r) => [r[0], r[1]])).toEqual([[3, '書いてある'], [1, '窪田 颯輔'], [2, '手入力'], [4, '番号なし']]);
});

test('gas.js: Excel用に名簿をCSVで渡す(合言葉が合うときだけ)', () => {
  const g = fakeGas('s');
  g.ctx.setup();
  g.post(APPLY.replace('ひとこと: よろしく', 'ひとこと: 寮は"ありますか", 遠いです'));
  expect(g.get({ key: 'x', format: 'csv' })).toEqual({ ok: false, error: 'key' });
  const r = g.raw({ key: 's', format: 'csv' });
  expect(r.mime).toBe('csv');
  const lines = r.body.split('\r\n');
  expect(lines[0]).toBe('\ufeffNo.,氏名,ふりがな,合否,入部意思,志望学部,出身チーム,ポジション,備考');
  expect(lines[1]).toBe('1,山本 大地,ヤマモト ダイチ,,,,\'=C高校,,"寮は""ありますか"", 遠いです"');
  expect(lines).toHaveLength(2);
});

test('gas.js: 名簿を作る前に届いていた申込も、あとから名簿に入る(2回押しても重ならない)', () => {
  const g = fakeGas('s');
  // 前のコードで届いていた申込(申込シートだけ)
  const t1 = new Date(2026, 11, 10, 16, 40), t2 = new Date(2026, 11, 10, 19, 10);
  g.ctx.SpreadsheetApp.getActiveSpreadsheet().insertSheet('申込').appendRow(['番号', '受付日時', '原文']);
  g.sheets['申込'].rows.push([1, t1, APPLY], [2, t2, APPLY.replace('山本 大地', '木村 蓮')]);
  expect(g.ctx.setup()).toBe(2);
  const ro = g.sheets['名簿'].rows;
  expect(ro.slice(1).map((r) => [r[0], r[1]])).toEqual([[1, '山本 大地'], [2, '木村 蓮']]);
  expect(g.ctx.setup()).toBe(0);
  // そのあと届いた申込は自動で足される
  g.post(APPLY.replace('山本 大地', '新しい人'));
  expect(ro.slice(1).map((r) => r[1])).toEqual(['山本 大地', '木村 蓮', '新しい人']);
  expect(g.ctx.copyApplies()).toBe(0);
});

test('申込ページで「申し込む」→ スプレッドシートに届き、アプリを開くと自動で名簿に入る', async ({ page }) => {
  await open(page, { set: { ...SET, gas: GAS, key: 'k123' } });
  const g = fakeGas('k123');
  await page.route(GAS + '*', async (r) => {
    const req = r.request();
    const u = new URL(req.url());
    const body = req.method() === 'POST' ? g.post(req.postData()) : g.get(Object.fromEntries(u.searchParams));
    await r.fulfill({ json: body, headers: { 'access-control-allow-origin': '*' } });
  });

  // 受け取り用のコードには合言葉が入る
  await page.locator('.tabbar [data-tab="set"]').click();
  await expect(page.locator('#gas-state')).toHaveText('つながっています ✓');
  await page.locator('#gas-setup summary').click(); // つないだあとは閉じている
  await page.locator('#gas-setup [data-act="gas-copy"]').click();
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toContain("const KEY = 'k123';");
  await page.click('[data-act="gas-test"]');
  await expect(page.locator('#gas-msg')).toContainText('つながりました');

  const url = await page.evaluate(() => window.__kanyu.applyUrl());
  expect(new URL(url).searchParams.get('u')).toBe(GAS);
  await page.goto(url);
  await expect(page.locator('#submit')).toHaveText('申し込む');
  await page.fill('[name=name]', '山本 大地');
  await page.fill('[name=kana]', 'ヤマモト ダイチ');
  await page.fill('[name=school]', 'C高校');
  await page.fill('[name=emergency]', '父 080-0000-0000');
  await page.locator('#dates label', { hasText: '12/26(土)' }).click();
  await page.click('#submit');
  await expect(page.locator('#done')).toBeVisible();
  expect(g.rows).toHaveLength(2);

  // アプリを開くと自動で受け取る
  await page.goto('/kanyu/');
  await expect(page.locator('#toast')).toContainText('新しい申込 1件: 山本 大地');
  let saved = await page.evaluate(() => JSON.parse(localStorage.getItem('kanyu')));
  expect(saved.people).toHaveLength(1);
  expect(saved.people[0]).toMatchObject({ name: '山本 大地', emergency: '父 080-0000-0000', status: 'visit' });
  expect(saved.visits[0].date).toBe('2026-12-26');
  expect(saved.set.lastRecv).toBe(1);

  // もう一度受け取っても増えない
  await page.click('#btn-recv');
  await expect(page.locator('#toast')).toContainText('新しい申込はありません');
  saved = await page.evaluate(() => JSON.parse(localStorage.getItem('kanyu')));
  expect(saved.people[0].log.filter((l) => /申込が届いた/.test(l.text))).toHaveLength(1);
});

test('申込ページ: 送れなかったときは「LINEで送る」を出す', async ({ page }) => {
  await page.clock.install({ time: NOW });
  await page.route(GAS + '*', (r) => r.abort());
  await page.goto('/kanyu/apply.html?c=A部&u=' + encodeURIComponent(GAS));
  await page.fill('[name=name]', 'X');
  await page.fill('[name=kana]', 'エックス');
  await page.fill('[name=school]', 'Y高校');
  await page.fill('[name=emergency]', '090');
  await page.click('#submit');
  await expect(page.locator('#send-msg')).toContainText('送れませんでした');
  await expect(page.locator('#line')).toBeVisible();
  await expect(page.locator('#done')).toBeHidden();
});

test('つなぐリンク: パソコンなどほかの端末で開くと、同じ申込を受け取れる', async ({ page, browser }) => {
  const g = fakeGas('k999');
  g.post(APPLY);
  const route = async (r) => {
    const req = r.request();
    const body = req.method() === 'POST' ? g.post(req.postData()) : g.get(Object.fromEntries(new URL(req.url()).searchParams));
    await r.fulfill({ json: body, headers: { 'access-control-allow-origin': '*' } });
  };
  await open(page, { set: { ...SET, gas: GAS, key: 'k999', lastRecv: 1 } });
  const link = await page.evaluate(() => window.__kanyu.joinLink());
  expect(link).toMatch(/\/kanyu\/#join=/);

  // 別の端末(何も設定していない)
  const ctx = await browser.newContext({ baseURL: 'http://localhost:8765', viewport: { width: 1200, height: 800 } });
  const pc = await ctx.newPage();
  await pc.clock.install({ time: NOW });
  await pc.route(GAS + '*', route);
  pc.on('dialog', (d) => d.accept());
  await pc.goto(link.replace('http://localhost:8765', ''));
  await expect(pc.locator('#toast')).toContainText('新しい申込 1件: 山本 大地');
  expect(pc.url()).not.toContain('join');
  const saved = await pc.evaluate(() => JSON.parse(localStorage.getItem('kanyu')));
  expect(saved.set).toMatchObject({ gas: GAS, key: 'k999', club: '〇〇大学サッカー部', lastRecv: 1 });
  expect(saved.people.map((p) => p.name)).toEqual(['山本 大地']);
  await ctx.close();
});

test('設定: 練習日はカレンダーで選んで追加・✕で消せる', async ({ page }) => {
  await open(page, { set: { ...SET, dates: '2026-12-01 9:00' } });
  await page.locator('.tabbar [data-tab="set"]').click();
  await expect(page.locator('#d-list .chip')).toHaveText(['12/1(火) 9:00(終了) ✕']);
  await expect(page.locator('#d-time')).toHaveValue('09:00'); // 設定の「練習の時間」9:00〜11:30 から
  await expect(page.locator('#d-end')).toHaveValue('11:30');
  await page.fill('#d-date', '2026-12-26');
  await page.click('[data-act="date-add"]');
  await page.fill('#d-date', '2026-12-19');
  await page.fill('#d-time', '13:30');
  await page.fill('#d-end', '');
  await page.click('[data-act="date-add"]');
  await page.fill('#d-date', '2027-01-09');
  await page.check('#d-tbd');
  await expect(page.locator('#d-time')).toBeDisabled();
  // 練習試合・ほかの会場
  await expect(page.locator('#d-vs')).toBeHidden();
  await page.selectOption('#d-kind', '練習試合');
  await page.fill('#d-vs', '〇〇大学');
  await page.fill('#d-place', '〇〇大学グラウンド');
  await page.click('[data-act="date-add"]');
  await expect(page.locator('#d-list .chip')).toHaveText(['12/1(火) 9:00(終了) ✕', '12/19(土) 13:30 @文教大学第3グラウンド ✕', '12/26(土) 9:00〜11:30 @文教大学第3グラウンド ✕', '1/9(土) 時間未定 【練習試合 vs 〇〇大学】 @〇〇大学グラウンド ✕']);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('kanyu')).set.dates)).toBe('2026-12-01 9:00\n2026-12-19 13:30 / 練習 / 文教大学第3グラウンド\n2026-12-26 9:00〜11:30 / 練習 / 文教大学第3グラウンド\n2027-01-09 時間未定 / 練習試合 vs 〇〇大学 / 〇〇大学グラウンド');
  await page.locator('#d-list .chip', { hasText: '12/1(' }).click();
  await expect(page.locator('#d-list .chip')).toHaveCount(3);
  const url = await page.evaluate(() => window.__kanyu.applyUrl());
  await page.goto(url);
  await expect(page.locator('#dates label')).toHaveText(['2026/12/19(土) 13:30 @文教大学第3グラウンド', '2026/12/26(土) 9:00〜11:30 @文教大学第3グラウンド', '2027/1/9(土) 時間未定 【練習試合 vs 〇〇大学】 @〇〇大学グラウンド']);
  await expect(page.locator('#place')).toHaveText(''); // 日ごとに会場があるので全体の練習場所は出さない
  // 申し込むと、練習の予定に会場・練習試合が入る
  const label = await page.locator('#dates input').nth(2).getAttribute('value');
  const text = `【練習体験・入部申込】A\n申込: 練習体験\n名前: 試合 太郎\n希望日: ${label}`;
  await page.goto('/kanyu/');
  await page.evaluate((t) => navigator.clipboard.writeText(t), text);
  await page.locator('.tabbar [data-tab="set"]').click();
  await page.locator('summary', { hasText: 'その他' }).click();
  await page.click('[data-act="paste-apply"]');
  const v = await page.evaluate(() => JSON.parse(localStorage.getItem('kanyu')).visits[0]);
  expect(v).toMatchObject({ date: '2027-01-09', time: '時間未定', place: '〇〇大学グラウンド', note: '練習試合 vs 〇〇大学' });
});

test('申込の文章: 時間の幅・時間未定も読む', async ({ page }) => {
  await open(page);
  const r = await page.evaluate(() => window.__kanyu.parseApply('【練習体験・入部申込】\n名前: A\n希望日: 2026/12/26(土) 9:00〜11:30、2027/1/9(土) 時間未定'));
  expect(r.dates).toEqual([{ date: '2026-12-26', time: '9:00〜11:30' }, { date: '2027-01-09', time: '時間未定' }]);
});

test('同期: パソコンで変えた練習日・名簿がスマホにも入る(消したものも)', async ({ page, browser }) => {
  const g = fakeGas('ks');
  g.post(APPLY);
  const route = async (r) => {
    const req = r.request();
    const body = req.method() === 'POST' ? g.post(req.postData()) : g.get(Object.fromEntries(new URL(req.url()).searchParams));
    await r.fulfill({ json: body, headers: { 'access-control-allow-origin': '*' } });
  };
  // スマホ(前から使っていて、申込も受け取っている)
  await open(page, { set: { ...SET, gas: GAS, key: 'ks' } });
  await page.route(GAS + '*', route);
  await page.reload();
  await expect(page.locator('#recv-state')).toContainText('パソコン・スマホで同じ中身になります');
  await expect.poll(() => (g.get({ key: 'ks', sync: '1' }).data || { people: [] }).people.length).toBe(1);
  const phone = await page.evaluate(() => JSON.parse(localStorage.getItem('kanyu')));
  expect(phone.people.map((p) => p.name)).toEqual(['山本 大地']);

  // パソコン(前から別に使っていて、同じ人がいる + 自分だけの人もいる)
  const ctx = await browser.newContext({ baseURL: 'http://localhost:8765', viewport: { width: 1200, height: 800 } });
  const pc = await ctx.newPage();
  await pc.clock.install({ time: NOW });
  await pc.addInitScript((d) => { if (!localStorage.getItem('kanyu')) localStorage.setItem('kanyu', JSON.stringify(d)); },
    { people: [{ id: 'x1', name: '山本　大地', status: 'contact', memo: 'PCのメモ', log: [{ at: '2026-12-09', text: '電話した' }] }, { id: 'x2', name: '田中 翔', status: 'lead', log: [] }],
      visits: [], set: { ...SET, dates: '', gas: GAS, key: 'ks', lastRecv: 1 } });
  await pc.route(GAS + '*', route);
  await pc.goto('/kanyu/');
  await expect(pc.locator('#recv-state')).toContainText('最後に確かめた');
  let d = await pc.evaluate(() => JSON.parse(localStorage.getItem('kanyu')));
  expect(d.people.map((p) => p.name).sort()).toEqual(['山本 大地', '田中 翔']); // 同じ人は1人に
  expect(d.people.find((p) => p.name === '山本 大地')).toMatchObject({ memo: 'PCのメモ' });
  expect(d.set.dates).toBe(SET.dates); // スマホが先に保存していた練習日

  // パソコンで練習日を足し、田中さんを消す
  await pc.locator('.tabbar [data-tab="set"]').click();
  await pc.fill('#d-date', '2027-01-09');
  await pc.check('#d-tbd');
  await pc.click('[data-act="date-add"]');
  await pc.evaluate(() => {
    const s = JSON.parse(localStorage.getItem('kanyu'));
    s.people = s.people.filter((p) => p.name !== '田中 翔');
    localStorage.setItem('kanyu', JSON.stringify(s));
  });
  await pc.reload();
  await expect.poll(() => g.get({ key: 'ks', sync: '1' }).data.people.length).toBe(1);
  await ctx.close();

  // スマホで開き直すと入る
  await page.reload();
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('kanyu')).set.dates)).toContain('2027-01-09 時間未定');
  d = await page.evaluate(() => JSON.parse(localStorage.getItem('kanyu')));
  expect(d.people.map((p) => p.name)).toEqual(['山本 大地']);
  expect(d.people[0].memo).toBe('PCのメモ');
  await page.locator('.tabbar [data-tab="set"]').click();
  await expect(page.locator('#d-list .chip', { hasText: '時間未定' })).toHaveCount(1);
});

test('同期: スプレッドシートのコードが古いときは、新しくするよう知らせる', async ({ page }) => {
  await open(page, { set: { ...SET, gas: GAS, key: 'ko' } });
  await page.route(GAS + '*', (r) => r.fulfill({ json: { ok: true, items: [] }, headers: { 'access-control-allow-origin': '*' } }));
  await page.reload();
  await expect(page.locator('#sync-state')).toContainText('コードを新しくする');
});

test('名簿シートの合否・入部確定がアプリに出る(名簿にだけいる人も入る)', async ({ page }) => {
  const g = fakeGas('kr');
  g.post(APPLY); // 山本 大地 → 申込シートと名簿シートに入る
  const ro = g.sheets['名簿'].rows;
  ro[1][3] = '合格';
  ro.push([2, '写真 花子', 'しゃしん はなこ', '入部確定', '', '教育学部', 'D高校', 'GK', '一般']);
  ro.push([3, '不合 次郎', '', '不合格', '', '', 'E高校', 'FW', '']);
  expect(g.get({ key: 'kr' }).roster.map((r) => r.name)).toEqual(['山本 大地', '写真 花子', '不合 次郎']);
  await open(page, { set: { ...SET, gas: GAS, key: 'kr' } });
  await page.route(GAS + '*', async (r) => {
    const req = r.request();
    const body = req.method() === 'POST' ? g.post(req.postData()) : g.get(Object.fromEntries(new URL(req.url()).searchParams));
    await r.fulfill({ json: body, headers: { 'access-control-allow-origin': '*' } });
  });
  await page.reload();
  await expect(page.locator('#toast')).toContainText('名簿シートから 2人', { timeout: 15000 }); // 開いたとき: 同期のあとに受け取る(混んでいると時間がかかる)
  const d = await page.evaluate(() => JSON.parse(localStorage.getItem('kanyu')));
  const by = Object.fromEntries(d.people.map((p) => [p.name, p]));
  expect(by['山本 大地']).toMatchObject({ result: '合格', status: 'visit' });
  expect(by['写真 花子']).toMatchObject({ result: '入部確定', status: 'join', kana: 'しゃしん はなこ', team2: 'D高校', pos: 'GK', faculty: '教育学部', memo: '一般' });
  await page.locator('.tabbar [data-tab="list"]').click();
  await page.locator('#filters [data-st="pass"]').click();
  await expect(page.locator('#list .nm')).toHaveText(['山本 大地 練習参加予定 合格']);
  await expect(page.locator('#list .badge.res.pass')).toHaveCount(1);

  // 合否を変えたら、次に受け取るときに変わる。変わらなければ何もしない
  ro[1][3] = 'ほぼ合格';
  await page.click('.tabbar [data-tab="home"]');
  await page.click('#btn-recv');
  await expect(page.locator('#toast')).toContainText('合否の変更 1件');
  await page.click('#btn-recv');
  await expect(page.locator('#toast')).toContainText('新しい申込はありません');
});

test('名簿: まとめて選んで状況を変える・削除(名簿シートから消した人はもう入らない)', async ({ page }) => {
  const g = fakeGas('ks2');
  const ro = g.sheets['名簿'] || (g.ctx.setup(), g.sheets['名簿']);
  ro.rows.push([1, '一 太郎', '', 'A高校', 'FW', '', '合格', '', ''], [2, '二 次郎', '', 'B高校', 'MF', '', '', '', ''], [3, '三 三郎', '', 'C高校', 'DF', '', '', '', '']);
  await open(page, { set: { ...SET, gas: GAS, key: 'ks2' } });
  await page.route(GAS + '*', async (r) => {
    const req = r.request();
    const body = req.method() === 'POST' ? g.post(req.postData()) : g.get(Object.fromEntries(new URL(req.url()).searchParams));
    await r.fulfill({ json: body, headers: { 'access-control-allow-origin': '*' } });
  });
  await page.reload();
  await expect(page.locator('#toast')).toContainText('名簿シートから 3人');
  await page.locator('.tabbar [data-tab="list"]').click();
  await page.click('#btn-sel');
  await expect(page.locator('#selbar')).toBeVisible();
  await page.locator('#list .person', { hasText: '一 太郎' }).click();
  await page.locator('#list .person', { hasText: '二 次郎' }).click();
  await expect(page.locator('#sel-n')).toHaveText('2人を選んでいます');
  await page.selectOption('#sel-st', 'join');
  await expect(page.locator('#toast')).toContainText('2人を「入部確定」にしました');
  let d = await page.evaluate(() => JSON.parse(localStorage.getItem('kanyu')));
  expect(d.people.filter((p) => p.status === 'join').map((p) => p.name).sort()).toEqual(['一 太郎', '二 次郎']);

  await page.locator('#filters [data-st="all"]').click();
  await page.locator('#list .person', { hasText: '三 三郎' }).click();
  await page.click('[data-act="sel-del"]');
  await expect(page.locator('#toast')).toContainText('1人を削除しました');
  // もう一度受け取っても、消した人は入らない
  await page.click('.tabbar [data-tab="home"]');
  await page.click('#btn-recv');
  await expect(page.locator('#toast')).toContainText('新しい申込はありません');
  d = await page.evaluate(() => JSON.parse(localStorage.getItem('kanyu')));
  expect(d.people.map((p) => p.name).sort()).toEqual(['一 太郎', '二 次郎']);
  await page.locator('.tabbar [data-tab="list"]').click();
  await page.click('[data-act="sel-mode"] >> nth=0');
  await expect(page.locator('#selbar')).toBeHidden();
});

test('申込フォーム: リンクに日付がなくても、アプリで入れた最新の練習日が出る', async ({ page }) => {
  const g = fakeGas('kd');
  const data = { people: [{ id: 'a', name: '秘密 太郎' }], visits: [], tpls: [], removed: [], set: { dates: '2026-12-01 9:00\n2026-12-19 9:00〜11:30\n2026-12-26 時間未定', lastRecv: 0 } };
  g.post(JSON.stringify({ key: 'kd', rev: 0, data }));
  const r = g.get({ dates: '1' });
  expect(r).toEqual({ ok: true, dates: data.set.dates, club: '', place: '', meet: '', bring: '' });
  expect(JSON.stringify(r)).not.toContain('秘密');
  await page.clock.install({ time: NOW });
  await page.route(GAS + '*', async (rt) => rt.fulfill({ json: g.get(Object.fromEntries(new URL(rt.request().url()).searchParams)), headers: { 'access-control-allow-origin': '*' } }));
  await page.goto('/kanyu/apply.html?u=' + encodeURIComponent(GAS));
  await expect(page.locator('#dates label')).toHaveText(['2026/12/19(土) 9:00〜11:30', '2026/12/26(土) 時間未定']);
  await expect(page.locator('#free-wrap')).toBeHidden();
});

test('練習日ごとの人数: ホームと練習タブに、これからの練習日ごとの人数が出る(0人の日も)', async ({ page }) => {
  const P = (id, name) => ({ id, name, school: 'X高校', status: 'visit', created: '2026-11-01', log: [] });
  await open(page, {
    set: SET, // 練習日 12/19・12/26(12/1は終わり)
    people: [P('a', 'A'), P('b', 'B'), P('c', 'C')],
    visits: [
      { id: 'v1', pid: 'a', date: '2026-12-19', state: 'plan' },
      { id: 'v2', pid: 'b', date: '2026-12-19', state: 'plan' },
      { id: 'v3', pid: 'c', date: '2026-12-12', state: 'plan' },
      { id: 'v4', pid: 'c', date: '2026-12-05', state: 'done' },
    ],
  });
  await expect(page.locator('#home-count .cnt')).toHaveText(['12/12(土)1人', '12/19(土)2人', '12/26(土)0人']);
  await page.locator('.tabbar [data-tab="prac"]').click();
  await expect(page.locator('#prac-count .cnt')).toHaveText(['すべて', '12/12(土)1人', '12/19(土)2人', '12/26(土)0人']);
  // はじめは一番近い日だけ。日付を押すとその日の人だけ
  await expect(page.locator('#prac-up .day-h')).toHaveCount(1);
  await expect(page.locator('#prac-up .day-h')).toContainText('12/12(土) 1人');
  await page.locator('#prac-count .cnt', { hasText: '12/19' }).click();
  await expect(page.locator('#prac-up .day-h')).toContainText('12/19(土) 2人');
  await expect(page.locator('#prac-up .day-h')).toContainText('9:00'); // その日の時間は見出しに1回だけ
  await expect(page.locator('#prac-up .visit')).toHaveCount(2);
  await page.locator('#prac-count .cnt', { hasText: 'すべて' }).click();
  await expect(page.locator('#prac-up .day-h')).toHaveCount(2);
  // 監督に送るPDF: 日付・名前・出身高校・ポジションの表を印刷(PDFで保存)
  await page.evaluate(() => { window.print = () => { window.__printed = document.title; }; });
  await page.locator('[data-act="prac-pdf"]').click();
  expect(await page.evaluate(() => window.__printed)).toBe('練習参加者一覧');
  await expect(page.locator('#print-area th')).toHaveText(['日付', '名前', '出身高校', 'ポジション']);
  await expect(page.locator('#print-area tbody tr')).toHaveCount(3);
  await expect(page.locator('#print-area tbody tr').first()).toContainText('12/12(土)');
  await expect(page.locator('#print-area tbody tr').first()).toContainText('X高校');
  await page.locator('#prac-count .cnt', { hasText: '12/19' }).click();
  await page.locator('[data-act="prac-pdf"]').click();
  await expect(page.locator('#print-area tbody tr')).toHaveCount(2);
  expect(await page.evaluate(() => window.__printed)).toBe('練習参加者一覧(12/19(土))');
  // ホームの日付を押すと、練習タブのその日が出る
  await page.locator('.tabbar [data-tab="home"]').click();
  await page.locator('#home-count .cnt', { hasText: '12/19' }).click();
  await expect(page.locator('#tab-prac')).toBeVisible();
  await expect(page.locator('#prac-up .day-h')).toContainText('12/19(土) 2人');
});

test('同じ人が2人になっていたら1人にまとめる(名字だけ・名前を高校の欄に・漢字の書き違い)。違う人はまとめない', async ({ page }) => {
  const P = (id, name, o = {}) => ({ id, name, status: 'contact', created: '2026-11-01', log: [], ...o });
  await open(page, {
    set: SET,
    people: [
      P('r1', '大須賀 賢飛', { kana: 'おおすが けんと', team2: '埼玉平成高校', pos: 'DF', result: '合格' }),
      P('g1', '大須賀', { school: '賢飛', status: 'join' }),
      P('r2', '阿久根 修之介', { kana: 'あくね しゅうのすけ', team2: '茂原北陵高校' }),
      P('g2', '阿久根 脩之介', { school: '茂原北陵高等学校' }),
      P('r3', '小島 樹', { kana: 'こじま いつき', team2: '叡明高校' }),
      P('r4', '小島 大明', { kana: 'こじま ひろあき', team2: '駿台学園' }),
    ],
    visits: [
      { id: 'v1', pid: 'g1', date: '2026-12-19', state: 'plan' },
      { id: 'v2', pid: 'g2', date: '2026-12-26', state: 'plan' },
    ],
  });
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('kanyu')).people.length)).toBe(4);
  const d = await page.evaluate(() => JSON.parse(localStorage.getItem('kanyu')));
  const o = d.people.find((p) => p.id === 'r1');
  expect(o).toMatchObject({ name: '大須賀 賢飛', team2: '埼玉平成高校', status: 'join' });
  expect(o.school).toBeUndefined(); // 「賢飛」は高校にしない
  expect(d.visits.find((v) => v.id === 'v1').pid).toBe('r1');
  expect(d.visits.find((v) => v.id === 'v2').pid).toBe('r2');
  expect(d.people.map((p) => p.name)).toEqual(['大須賀 賢飛', '阿久根 修之介', '小島 樹', '小島 大明']);
  expect(d.removed.map((x) => x.name)).toEqual(['大須賀', '阿久根 脩之介']); // 名簿シート・Excel の間違った行も消す
  // これから届く申込も、名字だけなら同じ人に入る
  await page.evaluate(() => window.__kanyu.importApply('【入部予定 練習参加申込】A部\n申込: 入部予定\n名前: 大須賀\n出身高校: 賢飛\n希望日: 2026/12/26(土) 9:00', true));
  const d2 = await page.evaluate(() => JSON.parse(localStorage.getItem('kanyu')));
  expect(d2.people).toHaveLength(4);
  expect(d2.visits.filter((v) => v.pid === 'r1').map((v) => v.date)).toEqual(['2026-12-19', '2026-12-26']);
});

test('名簿の一覧: 高校・ポジション・学部を出し、合格の人は色を付け、並びを変えられる', async ({ page }) => {
  const P = (id, name, o = {}) => ({ id, name, status: 'contact', created: '2026-11-01', log: [], ...o });
  await open(page, { set: SET, people: [P('a', 'あ', { kana: 'あ', team2: 'Z高校', pos: 'GK' }), P('b', 'い', { kana: 'い', school: 'A高校', pos: 'FW', faculty: '経営学部', result: '合格' })] });
  await page.locator('.tabbar [data-tab="list"]').click();
  await page.locator('#filters .chip', { hasText: 'すべて' }).click();
  const rows = page.locator('#list .person');
  await expect(rows.nth(0)).toContainText('Z高校'); // 名簿シートから入った人は出身チーム
  await expect(rows.nth(1)).toHaveClass(/passed/);
  await page.selectOption('#sort', 'pass');
  await expect(rows.nth(0)).toContainText('い');
  await page.selectOption('#sort', 'school');
  await expect(rows.nth(0)).toContainText('A高校');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('kanyu')).set.sort)).toBe('school');
});

test('入部予定の人用フォーム: 名前・高校・参加したい日だけ → 名簿シートは行を増やさず備考に足し、アプリでは入部確定のまま予定が入る', async ({ page }) => {
  await open(page, {
    set: { ...SET, gas: GAS, key: 'k9' },
    people: [{ id: 'j1', name: '濱田 空輝', status: 'join', created: '2026-11-01', log: [] }],
  });
  const g = fakeGas('k9');
  g.ctx.setup();
  g.sheets['名簿'].appendRow([1, '濱田 空輝', 'はまだ そら', '入部', '', '', 'A高校', 'MF', 'スポーツ推薦']);
  await page.route(GAS + '*', async (r) => {
    const req = r.request();
    const u = new URL(req.url());
    const body = req.method() === 'POST' ? g.post(req.postData()) : g.get(Object.fromEntries(u.searchParams));
    await r.fulfill({ json: body, headers: { 'access-control-allow-origin': '*' } });
  });
  await page.locator('.tabbar [data-tab="set"]').click();
  await expect(page.locator('#jshare-open')).toHaveAttribute('href', /t=join/);
  const url = await page.evaluate(() => window.__kanyu.joinUrl());
  await page.goto(url);
  await expect(page.locator('#pill')).toHaveText('入部予定の人 練習参加フォーム');
  await expect(page.locator('[name=kana]')).toBeHidden();
  await expect(page.locator('[name=emergency]')).toBeHidden();
  await expect(page.locator('#info')).toHaveText('集合: 8:40に正門前 / 持ち物: スパイク');
  await page.fill('[name=name]', '濱田 空輝');
  await page.fill('[name=school]', 'A高校');
  await page.click('#submit'); // 日を選んでいない
  await expect(page.locator('#send-msg')).toContainText('参加したい日を選んでください');
  expect(g.rows).toHaveLength(1);
  await page.locator('#dates label', { hasText: '12/19(土)' }).click();
  await page.fill('[name=note]', '10時に着きます');
  await page.click('#submit');
  await expect(page.locator('#done-h')).toHaveText('送りました ✅');
  const roster = g.sheets['名簿'].rows;
  expect(roster).toHaveLength(2); // 行は増えない
  expect(roster[1][8]).toBe('スポーツ推薦、10時に着きます');

  await page.goto('/kanyu/');
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('kanyu')).visits.length)).toBe(1);
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('kanyu')));
  expect(saved.people).toHaveLength(1);
  expect(saved.people[0].status).toBe('join');
  expect(saved.visits[0]).toMatchObject({ pid: 'j1', date: '2026-12-19' });
});

test('Excel → スプレッドシート: マクロに URL と合言葉が入り、送ると同じ氏名は書き換え・新しい人は足す', async ({ page }) => {
  const g = fakeGas('kx');
  g.ctx.setup();
  g.sheets['名簿'].appendRow([1, '濱田 空輝', 'はまだ そら', '', '', '', 'A高校', 'MF', 'メモ']);
  g.sheets['名簿'].appendRow([2, '申込だけの人', '', '', '', '', 'B高校', '', '']);
  const send = (roster, key = 'kx') => g.post(JSON.stringify({ key, roster }));
  expect(send([['x']], 'ng')).toEqual({ ok: false, error: 'key' });
  expect(send([['No.', 'なまえ']])).toEqual({ ok: false, error: 'head' });
  const res = send([
    ['名簿(12月)'],
    ['No.', '氏名', 'ふりがな', '出身チーム', 'ポジション', '志望学部', '合否', '出身校が同じ部員', '備考'],
    ['1', '濱田　空輝', 'はまだ そら', 'A高校', 'FW', '経営学部', '合格', '', 'メモ'],
    ['2', '新しい 人', 'あたらしい ひと', 'C高校', 'GK', '', '', '', '=1+1'],
    ['', '', '', '', '', '', '', '', ''],
  ]);
  expect(res).toEqual({ ok: true, updated: 1, added: 1 });
  const r = g.sheets['名簿'].rows;
  expect(r).toHaveLength(4);
  expect(r[1].slice(1, 9)).toEqual(['濱田　空輝', 'はまだ そら', '合格', '', '経営学部', 'A高校', 'FW', 'メモ']);
  expect(r[2]).toEqual([3, '新しい 人', 'あたらしい ひと', '', '', '', 'C高校', 'GK', "'=1+1"]); // 並びは Excel と同じ
  expect(r[3][1]).toBe('申込だけの人'); // 消さない(Excel にない人はそのあと)
  expect(send(r.map((x) => x.map(String)))).toMatchObject({ ok: true, updated: 0, added: 0 }); // 2回送っても増えない
  // 申込の文章や同期とは混ざらない
  expect(g.post(JSON.stringify({ key: 'kx', rev: 0, data: { people: [] } }))).toMatchObject({ ok: true, rev: 1 });

  await open(page, { set: { ...SET, gas: GAS, key: 'kx' } });
  await page.route(GAS + '*', (rt) => rt.fulfill({ json: g.get(Object.fromEntries(new URL(rt.request().url()).searchParams)), headers: { 'access-control-allow-origin': '*' } }));
  await page.locator('.tabbar [data-tab="set"]').click();
  await page.locator('summary', { hasText: 'Excelとスプレッドシートを同じにする' }).click();
  await page.click('[data-act="excel-macro"]');
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toContain(`Const GAS_URL As String = "${GAS}"`);
  const text = await page.evaluate(() => navigator.clipboard.readText());
  expect(text).toContain('Const GAS_KEY As String = "kx"');
  expect(text).toContain('Sub スプレッドシートへ送る()');
  expect(text).toContain('Sub Auto_Open()'); // 開いたら自動で同期
  expect(text).toContain('WatchBook');
});

test('Excel ⇄ スプレッドシート(v2): Excelが一番。Excelに入っているものはExcelの内容、Excelが空のところはスプレッドシートの内容に。片方にだけいる人は両方に', () => {
  const g = fakeGas('kv');
  g.ctx.setup();
  const R = g.sheets['名簿'];
  R.appendRow([1, '阿久根 修之介', 'あくね', '合格', '', '経営学部', '茂原北陵高校', 'MF', '文教第一希望']);
  const sync = (roster) => g.ctx.doPost({ postData: { contents: JSON.stringify({ key: 'kv', v: 2, roster }) } }).body;
  // Excel の並び: 氏名・ふりがな・合否・入部意思・志望学部・出身チーム・ポジション・備考(A列は番号)
  const HEAD = ['', '氏名', 'ふりがな', '合否', '入部意思', '志望学部', '出身チーム', 'ポジション', '備考'];
  const X = [HEAD,
    ['2', '阿久根　修之介', 'あくね', '合格', '有', '経営学部', '茂原北陵高校', 'MF', '文教第一希望'],
    ['8', '高橋 龍之介', 'たかはし', '合格', '有', '経営学部', 'X高校', 'MF', ''],
  ];
  const dec = (s) => s.replace(/\\u([0-9a-f]{4})/g, (m, h) => String.fromCharCode(parseInt(h, 16)));
  // マクロ(excel.bas)と同じやり方で、返ってきた内容を Excel の表に入れる
  const apply = (xl, res) => {
    const lines = res.split('\n');
    expect(lines[0]).toMatch(/^OK\t\d+\t\d+\t\d+$/);
    const m = lines[1].split('\t').map(Number);
    for (const l of lines.slice(2)) {
      const d = l.split('\t');
      let row = +d[0] >= 0 ? xl[+d[0]] : null;
      if (!row) { row = HEAD.map(() => ''); xl.push(row); }
      m.forEach((c, k) => { if (c >= 0) row[c] = dec(d[k + 1]); });
    }
    return lines[0];
  };
  let res = sync(X);
  expect(res.split('\n')[1]).toBe('1\t2\t3\t4\t5\t6\t7\t8'); // 名簿シートの列 → Excel の列(同じ並び)
  expect(apply(X, res)).toBe('OK\t1\t1\t0');
  expect(R.rows.map((r) => r[1])).toEqual(['氏名', '阿久根　修之介', '高橋 龍之介']);

  // スプレッドシート側: 新しい申込が届き、阿久根の合否が変わる / Excel 側: 高橋の備考を書く
  g.post('【練習体験・入部申込】A部\n申込: 練習体験\n名前: 山本 大地\nフリガナ: やまもと だいち\n出身高校: C高校\n希望日: 2026/12/19(土) 9:00\nひとこと: よろしく');
  R.rows[1][3] = '入部確定';
  R.rows[1][8] = '';
  X[2][8] = '指定校推薦'; X[2][4] = '';
  R.rows[2][4] = '迷い中';
  res = sync(X);
  apply(X, res);
  expect(X[1][3]).toBe('合格'); // Excel に入っている → スプレッドシートで変えても Excel の内容に戻る
  expect(R.rows[1][3]).toBe('合格');
  expect(R.rows[1][8]).toBe('文教第一希望');
  expect(X[2][4]).toBe(''); // Excel で消した → スプレッドシートでも消す
  expect(R.rows[2][4]).toBe('');
  expect(X[1][4]).toBe('有'); // 入部意思も同じになる
  expect(R.rows[1][4]).toBe('有');
  expect(R.rows[2][8]).toBe('指定校推薦'); // Excel で変えた → スプレッドシートへ
  expect(X[3].slice(1, 9)).toEqual(['山本 大地', 'やまもと だいち', '', '', '', 'C高校', '', 'よろしく']); // 新しい申込が Excel に
  // 両方で同じ人の同じところを変えたら、Excel で変えたほうにする
  R.rows[2][3] = '不合格'; X[2][3] = 'ほぼ合格';
  apply(X, sync(X));
  expect(R.rows[2][3]).toBe('ほぼ合格');
  expect(X[2][3]).toBe('ほぼ合格');
  // もう一度やっても何も変わらない
  expect(sync(X).split('\n')[0]).toBe('OK\t0\t0\t0');
  expect(X).toHaveLength(4);
  // 合言葉が違うとき
  expect(g.ctx.doPost({ postData: { contents: JSON.stringify({ key: 'x', v: 2, roster: X }) } }).body).toBe('NG\tkey');
});

test('Excel ⇄ スプレッドシート(v3): 同じ人は1行にまとめ、勧誘ノートで直した・消した人と申込の備考はExcelにも入る。Excelで消した人は名簿シートからも消す', () => {
  const g = fakeGas('kw');
  g.ctx.setup();
  const R = g.sheets['名簿'];
  const HEAD = ['', '氏名', 'ふりがな', '合否', '入部意思', '志望学部', '出身チーム', 'ポジション', '備考'];
  // 名簿シートに同じ人が何行も(漢字違い・同じ名前)
  R.appendRow([1, '寺田 侑哉', 'てらだ ゆうや', '', '', '', '札幌大谷高校', 'MF', '公募型推薦']);
  R.appendRow([2, '河原田侑他', 'カワハラダユウタ', '', '', '人間科学部', '長野日大高校', 'MF', '総合型選抜']);
  R.appendRow([3, '河原田侑他', 'カワハラダユウタ', '', '', '人間科学部', '長野日大高校', 'MF', '総合型選抜、1/17参加希望']);
  R.appendRow([4, '森田', '', '', '', '', '開成', '', '12/18参加希望']);
  const sync = (roster) => g.ctx.doPost({ postData: { contents: JSON.stringify({ key: 'kw', v: 3, roster }) } }).body;
  const dec = (s) => s.replace(/\\u([0-9a-f]{4})/g, (m, h) => String.fromCharCode(parseInt(h, 16)));
  // マクロと同じやり方: 書いて、足して、D の行を下から消す
  const apply = (xl, res) => {
    const lines = res.split('\n');
    const m = lines[1].split('\t').map(Number);
    const dels = [];
    for (const l of lines.slice(2)) {
      const d = l.split('\t');
      if (d[0] === 'D') { dels.push(+d[1]); continue; }
      let row = +d[0] >= 0 ? xl[+d[0]] : null;
      if (!row) { row = HEAD.map(() => ''); row[0] = String(Math.max(...xl.slice(1).map((r) => +r[0] || 0)) + 1); xl.push(row); }
      m.forEach((c, k) => { if (c >= 0) row[c] = dec(d[k + 1]); });
    }
    dels.sort((a, b) => b - a).forEach((i) => xl.splice(i, 1));
    return lines[0];
  };
  const X = [HEAD,
    ['1', '寺田　優哉', 'てらだ　ゆうや', '合格', '有', '経営学部', '札幌大谷高校', 'MF', '公募型推薦、文教第一希望'],
    ['2', '河原田　侑他', 'かわはらだ　ゆうた', '合格', '有', '人間科学部心理学科', '長野日本大学高校', 'CMF', '総合型推薦'],
    ['3', '濱田 空輝', 'はまだ そら', '', '', '教育学部', '栃木SC', 'CMF', ''],
  ];
  apply(X, sync(X));
  // 同じ人は1行に(ふりがなが同じなら漢字が違っても同じ人)。Excel の内容が一番、名簿シートにしかない備考は足す
  expect(X.map((r) => r[1])).toEqual(['氏名', '寺田　優哉', '河原田　侑他', '濱田 空輝', '森田']);
  expect(X[2][8]).toBe('総合型推薦、総合型選抜、1/17参加希望');
  expect(X[4][0]).toBe('4'); // 足した人は続きの番号
  expect(R.rows.map((r) => r[1])).toEqual(['氏名', '寺田　優哉', '河原田　侑他', '濱田 空輝', '森田']); // 並びも Excel と同じ
  expect(sync(X).split('\n')[0]).toBe('OK\t0\t0\t0');

  // Excel に同じ人が2行あったら、上にまとめて下は消す
  X.push(['5', '河原田侑他', 'カワハラダユウタ', '', '', '', '', '', '2/1参加希望']);
  apply(X, sync(X));
  expect(X.map((r) => r[1])).toEqual(['氏名', '寺田　優哉', '河原田　侑他', '濱田 空輝', '森田']);
  expect(X[2][8]).toContain('2/1参加希望');

  // 入部予定の申込: 名簿の人の備考に足し、Excel にも入る(Excel の備考に書いてあっても)
  g.post('【入部予定 練習参加申込】A部\n申込: 入部予定\n名前: 河原田 侑他\n希望日: 2027/01/24(日) 9:00\nひとこと: 自動車学校があります');
  apply(X, sync(X));
  expect(X[2][8]).toContain('自動車学校があります');
  expect(X[2][8]).not.toContain('1/24'); // 練習の希望日は名簿に入れない

  // 勧誘ノートで: 寺田の合否を直す・森田を消す
  const people = [
    { id: 'a', name: '寺田　優哉', kana: 'てらだ　ゆうや', result: '合格' },
    { id: 'b', name: '森田', team2: '開成' },
    { id: 'c', name: '濱田 空輝' },
  ];
  let rev = g.post(JSON.stringify({ key: 'kw', rev: 0, data: { people, removed: [] } })).rev;
  rev = g.post(JSON.stringify({ key: 'kw', rev, data: { people: [{ ...people[0], result: '入部確定', pos: 'MF, CB' }, people[2]], removed: [{ id: 'x森田', name: '森田' }] } })).rev;
  expect(rev).toBe(2);
  expect(R.rows.map((r) => r[1])).toEqual(['氏名', '寺田　優哉', '河原田　侑他', '濱田 空輝']);
  expect(R.rows[1][3]).toBe('入部確定');
  apply(X, sync(X));
  expect(X.map((r) => r[1])).toEqual(['氏名', '寺田　優哉', '河原田　侑他', '濱田 空輝']); // Excel からも消える
  expect(X[1][3]).toBe('入部確定'); // Excel に書いてあっても、勧誘ノートで直したほうに
  expect(X[1][7]).toBe('MF, CB');
  // そのあと Excel で直したら、また Excel が一番
  X[1][3] = '合格';
  apply(X, sync(X));
  expect(R.rows[1][3]).toBe('合格');

  // Excel で消した人は、名簿シートからも消す
  X.splice(3, 1);
  apply(X, sync(X));
  expect(R.rows.map((r) => r[1])).toEqual(['氏名', '寺田　優哉', '河原田　侑他']);
  expect(sync(X).split('\n')[0]).toBe('OK\t0\t0\t0');
});

test('gas.js: 勧誘ノートで前に消した人も、名簿シートと Excel から消す(1回だけ)', () => {
  const g = fakeGas('kr');
  g.ctx.setup();
  const R = g.sheets['名簿'];
  R.appendRow([1, '井上 翔', '', '', '', '', '大智学園高校', 'FW', '']);
  R.appendRow([2, '井上 瑛翔', 'いのうえ えいと', '', '', '', '大智学園高校', 'FW', '']);
  const X = [['', '氏名', 'ふりがな'], ['1', '井上 翔', ''], ['2', '井上 瑛翔', 'いのうえ えいと']];
  g.ctx.doPost({ postData: { contents: JSON.stringify({ key: 'kr', v: 3, roster: X }) } });
  // 消したのはこの仕組みより前(前の中身との比べではわからない)
  const rev = g.post(JSON.stringify({ key: 'kr', rev: 0, data: { people: [{ id: 'b', name: '井上 瑛翔' }], removed: [{ id: 'x井上翔', name: '井上 翔' }] } })).rev;
  expect(R.rows.map((r) => r[1])).toEqual(['氏名', '井上 瑛翔']);
  const res = g.ctx.doPost({ postData: { contents: JSON.stringify({ key: 'kr', v: 3, roster: X }) } }).body;
  expect(res.split('\n')).toContain('D\t1'); // Excel からも消す
  // Excel でまた足したら、もう消さない
  g.post(JSON.stringify({ key: 'kr', rev, data: { people: [{ id: 'b', name: '井上 瑛翔' }], removed: [{ id: 'x井上翔', name: '井上 翔' }] } }));
  const res2 = g.ctx.doPost({ postData: { contents: JSON.stringify({ key: 'kr', v: 3, roster: X }) } }).body;
  expect(res2.split('\n')).not.toContain('D\t1');
  expect(R.rows.map((r) => r[1])).toContain('井上 翔');
});

test('gas.js: 勧誘ノートで消した人は、アプリで保存し直さなくても Excel の同期のときに消す', () => {
  const g = fakeGas('ks');
  g.ctx.setup();
  const R = g.sheets['名簿'];
  R.appendRow([1, '森田', '', '', '', '', '開成', '', '']);
  R.appendRow([2, '濱田 空輝', '', '', '', '', '', '', '']);
  // 前の GAS のときに保存された中身(消した人の名前が入っている)
  const A = g.sheets['アプリ'] || g.ctx.SpreadsheetApp.getActiveSpreadsheet().insertSheet('アプリ');
  A.appendRow([JSON.stringify({ people: [{ id: 'a', name: '濱田 空輝' }], removed: [{ id: 'x森田', name: '森田' }] })]);
  g.ctx.PropertiesService.getScriptProperties().setProperty('rev', '5');
  const X = [['', '氏名'], ['1', '森田'], ['2', '濱田 空輝']];
  const res = g.ctx.doPost({ postData: { contents: JSON.stringify({ key: 'ks', v: 3, roster: X }) } }).body;
  expect(res.split('\n')).toContain('D\t1');
  expect(R.rows.map((r) => r[1])).toEqual(['氏名', '濱田 空輝']);
});

test('gas.js: 前の形の名簿シートは、部の Excel と同じ列の並びに直す(前のものは残す)', () => {
  const g = fakeGas('kl');
  const ss = g.ctx.SpreadsheetApp.getActiveSpreadsheet();
  const old = ss.insertSheet('名簿');
  old.appendRow(['', '氏名', 'ふりがな', '出身チーム', 'ポジション', '志望学部', '合否', '出身校が同じ部員', '備考', '自分で足した列']);
  old.appendRow([1, '阿久根 修之介', 'あくね', '茂原北陵高校', 'MF', '経営学部', '合格', '吉村', '文教第一希望', 'x']);
  old.appendRow([2, '濱田 空輝', 'はまだ', '栃木SC U-18', 'CMF', '教育学部', '他大学受験', '', '→神奈川大学', '']);
  const roster = g.get({ key: 'kl' }).roster;
  expect(old.rows[0]).toEqual(['', '氏名', 'ふりがな', '合否', '入部意思', '志望学部', '出身チーム', 'ポジション', '備考', '自分で足した列']);
  expect(old.rows[1]).toEqual([1, '阿久根 修之介', 'あくね', '合格', '', '経営学部', '茂原北陵高校', 'MF', '文教第一希望、同じ出身校: 吉村', 'x']);
  expect(old.rows[2]).toEqual([2, '濱田 空輝', 'はまだ', '他大学受験', '', '教育学部', '栃木SC U-18', 'CMF', '→神奈川大学', '']);
  expect(roster[0]).toMatchObject({ name: '阿久根 修之介', result: '合格', team: '茂原北陵高校', pos: 'MF', faculty: '経営学部' });
  // 2回目は何もしない
  g.get({ key: 'kl' });
  expect(old.rows[1][8]).toBe('文教第一希望、同じ出身校: 吉村');
});

test('入部予定の人用フォーム: 日程がまだ決まっていなくても「まだ決まっていない」で送れる', async ({ page }) => {
  await open(page, { set: { ...SET, gas: GAS, key: 'kt' } });
  const g = fakeGas('kt');
  g.ctx.setup();
  await page.route(GAS + '*', async (r) => {
    const req = r.request();
    const body = req.method() === 'POST' ? g.post(req.postData()) : g.get(Object.fromEntries(new URL(req.url()).searchParams));
    await r.fulfill({ json: body, headers: { 'access-control-allow-origin': '*' } });
  });
  await page.goto(await page.evaluate(() => window.__kanyu.joinUrl()));
  await page.fill('[name=name]', '河原 太郎');
  await page.fill('[name=school]', 'N高校');
  await page.click('#submit');
  await expect(page.locator('#send-msg')).toContainText('日程はまだ決まっていない');
  await page.locator('label', { hasText: '日程はまだ決まっていない' }).click();
  await page.click('#submit');
  await expect(page.locator('#done-h')).toHaveText('送りました ✅');
  expect(g.rows[1].join('|')).toContain('未定(決まったら連絡)');
});

test('設定: 会場を入れる前の練習日は、会場を文教大学第3グラウンドにする', async ({ page }) => {
  await open(page, { set: { ...SET, placeV: 0, dates: '2026-12-18 18:00〜20:00\n2027-01-30 13:00〜15:00 / 練習試合 / X' } });
  await page.locator('.tabbar [data-tab="set"]').click();
  await expect(page.locator('#d-list .chip')).toHaveText(['12/18(金) 18:00〜20:00 @文教大学第3グラウンド ✕', '1/30(土) 13:00〜15:00 【練習試合】 @X ✕']);
  const set = await page.evaluate(() => JSON.parse(localStorage.getItem('kanyu')).set);
  expect(set.dates).toBe('2026-12-18 18:00〜20:00 / 練習 / 文教大学第3グラウンド\n2027-01-30 13:00〜15:00 / 練習試合 / X');
  expect(set.placeV).toBe(1);
});

test('短いリンク: 部のスプレッドシートのときは a/・j/ になり、部名・練習日・集合などはスプレッドシートから出る', async ({ page }) => {
  const REAL = 'https://script.google.com/macros/s/AKfycbwRUTAI61NxhXMlEKo8gGmP9q52TNyNSULE6q0h6arK_4Vv2XkOMG4uVZZk1oDWyny8Zw/exec';
  const g = fakeGas('kz');
  g.post(JSON.stringify({ key: 'kz', rev: 0, data: { set: { club: 'テスト大学サッカー部', place: '第3グラウンド', meet: '正門', bring: 'スパイク', dates: '2026-12-19 9:00 / 練習試合 vs A / Bグラウンド', staff: '秘密' }, people: [{ name: '高校生' }] } }));
  await page.route(REAL + '*', async (r) => {
    const req = r.request();
    const body = req.method() === 'POST' ? g.post(req.postData()) : g.get(Object.fromEntries(new URL(req.url()).searchParams));
    await r.fulfill({ json: body, headers: { 'access-control-allow-origin': '*' } });
  });
  // 誰でも読めるのは部名・場所・集合・持ち物・練習日だけ
  expect(Object.keys(g.get({ dates: '1' })).sort()).toEqual(['bring', 'club', 'dates', 'meet', 'ok', 'place']);
  await open(page, { set: { ...SET, gas: REAL, key: 'kz' } });
  const urls = await page.evaluate(() => [window.__kanyu.applyUrl(), window.__kanyu.joinUrl()]);
  expect(urls).toEqual(['http://localhost:8765/kanyu/a/', 'http://localhost:8765/kanyu/j/']);
  await page.goto(urls[1]);
  await expect(page).toHaveURL(/apply\.html\?s=1&t=join/);
  await expect(page.locator('#club')).toHaveText('テスト大学サッカー部');
  await expect(page.locator('#dates label')).toHaveText(['2026/12/19(土) 9:00 【練習試合 vs A】 @Bグラウンド']);
  await expect(page.locator('#info')).toHaveText('集合: 正門 / 持ち物: スパイク');
  await page.fill('[name=name]', '短い 太郎');
  await page.fill('[name=school]', 'C高校');
  await page.locator('#dates label').first().click();
  await page.click('#submit');
  await expect(page.locator('#done-h')).toHaveText('送りました ✅');
  expect(g.rows[1].join('|')).toContain('短い 太郎');
  await page.goto(urls[0]);
  await expect(page.locator('#submit')).toHaveText('申し込む');
  await expect(page.locator('#pill')).toHaveText('練習体験・入部 申込フォーム');
});
