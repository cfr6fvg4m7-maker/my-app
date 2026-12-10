// 勧誘ノート(kanyu/): 高校生の名簿・練習参加の申込ページと取り込み・連絡文・ホームの「連絡する人」
const { test, expect } = require('@playwright/test');

const NOW = new Date(2026, 11, 10, 10, 0); // 2026-12-10(木) 10:00

test.use({ permissions: ['clipboard-read', 'clipboard-write'] });

async function open(page, data) {
  await page.clock.install({ time: NOW });
  if (data) await page.addInitScript((d) => { if (!localStorage.getItem('kanyu')) localStorage.setItem('kanyu', JSON.stringify(d)); }, data);
  page.on('dialog', (d) => d.accept(d.type() === 'prompt' ? (page.__answers || []).shift() || '' : undefined));
  await page.goto('/kanyu/');
}
const SET = { club: '〇〇大学サッカー部', me: '営業部長の山田', place: '人工芝グラウンド', time: '9:00〜11:30', meet: '8:40に正門前', bring: 'スパイク', staff: '山田、佐藤', dates: '2026-12-19 9:00\n2026-12-26 9:00\n2026-12-01 9:00' };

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
  await f.locator('button[value=save]').click();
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

  // 状況の数からフィルター
  await page.locator('.tabbar [data-tab="home"]').click();
  await page.locator('#home-pipe [data-st="join"]').click();
  await expect(page.locator('#list .person')).toHaveCount(1);
  await expect(page.locator('#list')).toContainText('入部確定');

  // 部内向けまとめ
  const sum = await page.evaluate(() => window.__kanyu.fullSummary());
  expect(sum).toContain('12/11(金) 明日来る人');
  expect(sum).toContain('入部確定 1人: 入部確定(MF)');
});

test('申込の文章を読む: 複数の希望日・全角コロン', async ({ page }) => {
  await open(page);
  const r = await page.evaluate(() => window.__kanyu.parseApply('【練習参加申込】A部\n名前：佐藤 翼\n高校: B高校\n希望日: 2026/12/19(土) 9:00、2026/1/9(土)\n'));
  expect(r.name).toBe('佐藤 翼');
  expect(r.dates).toEqual([{ date: '2026-12-19', time: '9:00' }, { date: '2026-01-09', time: '' }]);
  expect(await page.evaluate(() => window.__kanyu.parseApply('ただのメッセージ'))).toBeNull();
});
