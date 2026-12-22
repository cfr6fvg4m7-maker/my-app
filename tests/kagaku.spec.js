// 化学テスト対策(kagaku/): 解説を読む → 理解チェックに全部正解 → 基礎問題が開く、間違いは復習へ、過去問・直前まとめ
const { test, expect } = require('@playwright/test');

// 名前ドリル: ルールのカードが出ていたら「このルールで問題を解く」を押してから答えを見る
async function reveal(page) {
  const rule = page.getByRole('button', { name: 'このルールで問題を解く ▶' });
  if (await rule.isVisible()) await rule.click();
  await page.getByRole('button', { name: '答えを見る' }).click();
}

async function open(page) {
  await page.clock.install({ time: new Date(2026, 11, 15, 9, 0) }); // 2026-12-15(火)
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  await page.goto('/kagaku/');
  return errs;
}

test('今日: 試験までの日数と今日の単元', async ({ page }) => {
  const errs = await open(page);
  await expect(page.locator('.hero')).toContainText('あと 7 日');
  const tomorrow = page.locator('.card', { hasText: '明日から' });
  await expect(tomorrow).toContainText('「科学的」とは');
  await expect(tomorrow).toContainText('実験の安全と応急処置');
  await expect(tomorrow).toContainText('酸化物・二元化合物');
  await tomorrow.locator('.unit-row', { hasText: '過去問(今日の範囲) 42問' }).click();
  await expect(page.locator('.set-head')).toContainText('今日の範囲の過去問(42問)');
  await expect(page.locator('.set-year').first()).toContainText('2024');
  expect(errs).toEqual([]);
});

test('解説を全部読むまで理解チェックは出ず、チェックに全部正解すると基礎問題が開く', async ({ page }) => {
  await open(page);
  await page.locator('.tabbar [data-tab="units"]').click();
  await page.locator('.unit-row', { hasText: '「科学的」とは' }).click();
  await expect(page.locator('.locked')).toContainText('🔒');
  await expect(page.locator('.check')).toHaveCount(0);
  await expect(page.locator('details.sec')).toHaveCount(1);
  for (let i = 0; i < 5; i++) await page.locator('.next').click();
  await expect(page.locator('details.sec')).toHaveCount(5);
  const check = page.locator('.check');
  await expect(check).toBeVisible();

  // 1問目: わざと間違える → 説明と「読み直す」
  const q1 = check.locator('.q').first();
  await q1.locator('.choice', { hasText: '正確性' }).click();
  await expect(q1.locator('.bad')).toContainText('ちがいます');
  await q1.getByRole('button', { name: /読み直す/ }).click();
  await expect(page.locator('details.sec[data-i="0"]')).toHaveAttribute('open', '');
  await q1.locator('.choice', { hasText: '実証性・再現性・客観性' }).click();
  await check.locator('.q').nth(1).locator('.choice', { hasText: /^再現性$/ }).click();
  await expect(page.locator('.locked')).toHaveCount(1);
  await check.locator('.q').nth(2).locator('.choice', { hasText: '多くの人に認められる' }).click();
  await expect(page.locator('.locked')).toHaveCount(0);
  await expect(page.locator('.check .good').last()).toContainText('合格');

  // 基礎問題: 1問目を間違え、記述は「できた」
  await page.getByRole('button', { name: '基礎問題を解く' }).click();
  await page.locator('.choice', { hasText: '普遍性' }).click();
  await expect(page.locator('.fb .bad')).toBeVisible();
  await expect(page.locator('.choice.ok')).toHaveText('実証性');
  await page.getByRole('button', { name: '次の問題 →' }).click();
  await page.locator('.choice', { hasText: '再現性が確かめられていない' }).click();
  await page.getByRole('button', { name: '次の問題 →' }).click();
  await page.getByRole('button', { name: /答えを見る/ }).click();
  await expect(page.locator('.fb .model')).toContainText('実証性');
  await page.getByRole('button', { name: '⭕ できた' }).click();
  await page.getByRole('button', { name: '結果を見る' }).click();
  await expect(page.locator('.big')).toHaveText('2 / 3 正解');

  // 復習に間違えた1問
  await page.locator('.tabbar [data-tab="review"]').click();
  await expect(page.locator('.card').first()).toContainText('間違えた基礎問題 1問');
  await page.getByRole('button', { name: 'まとめて解き直す' }).click();
  await page.locator('.choice', { hasText: /^実証性$/ }).click();
  await page.getByRole('button', { name: '結果を見る' }).click();
  await page.locator('.tabbar [data-tab="review"]').click();
  await expect(page.locator('.card').first()).toContainText('間違えた基礎問題 0問');

  // 記録は開き直しても残る
  await page.reload();
  await page.locator('.tabbar [data-tab="units"]').click();
  await expect(page.locator('.unit-row', { hasText: '「科学的」とは' })).toContainText('3/3 正解');
});

test('過去問: 化合物の名前はタップで表示、できなかったものは復習に入る', async ({ page }) => {
  const errs = await open(page);
  await page.locator('.tabbar [data-tab="past"]').click();
  await page.locator('.chip', { hasText: '2018' }).click();
  const item = page.locator('.past', { hasText: '次の物質の日本語名を答えなさい' });
  await item.getByRole('button', { name: '答えを見る' }).click();
  const row = item.locator('tr', { has: page.locator('td.f', { hasText: /^Fe2O3$/ }) });
  await expect(row.locator('td.f sub').first()).toHaveText('2');
  await expect(row.locator('.nm')).toBeHidden();
  await row.click();
  await expect(row.locator('.nm')).toContainText('酸化鉄(III)');
  await item.getByRole('button', { name: '❌ できなかった' }).click();
  await page.locator('.tabbar [data-tab="review"]').click();
  await expect(page.locator('.card', { hasText: 'できなかった過去問 1問' })).toBeVisible();

  // 表の問題・解説を答えにする問題
  await page.locator('.tabbar [data-tab="past"]').click();
  await page.locator('.chip', { hasText: '2021' }).click();
  const haz = page.locator('.past', { hasText: '別紙の表1' });
  await haz.getByRole('button', { name: '答えを見る' }).click();
  await expect(haz.locator('tr', { hasText: '水銀' })).toContainText('○');
  const k = page.locator('.past', { hasText: '「科学的」の意味すること' });
  await k.getByRole('button', { name: '答えを見る' }).click();
  await expect(k.locator('.model')).toContainText('再現性');
  await expect(k.locator('.ans-h').first()).toContainText('模範解答');
  await expect(k.locator('.exp')).toContainText('じつ・さい・きゃく');
  // 全部の過去問に模範解答と解説がある
  const miss = await page.evaluate(() => window.KAGAKU.PAST.flatMap((p) => p.items.map((it, i) => [p.year + '-' + i, it])).filter(([, it]) => !(it.model || it.ans || it.list || it.haz) || !(it.exp || it.list)).map(([k]) => k));
  expect(miss).toEqual([]);
  expect(errs).toEqual([]);
});

test('全部の単元が開けて、過去問の答えが全部出せる', async ({ page }) => {
  const errs = await open(page);
  const units = await page.evaluate(() => window.KAGAKU.UNITS.map((u) => [u.id, u.lesson.length]));
  for (const [id, n] of units) {
    await page.evaluate(([id, n]) => { const s = JSON.parse(localStorage.getItem('kagaku') || '{}'); s.read = Object.assign(s.read || {}, { [id]: n }); localStorage.setItem('kagaku', JSON.stringify(s)); window.__kagaku.reset(); window.__kagaku.go('unit', id); }, [id, n]);
    await expect(page.locator('details.sec')).toHaveCount(n);
    await expect(page.locator('.check')).toBeVisible();
  }
  await page.locator('.tabbar [data-tab="past"]').click();
  for (const y of ['2024', '2021', '2020', '2018', 'プリント', 'プリント2']) {
    await page.locator('.chip').getByText(y, { exact: true }).click();
    const btn = page.getByRole('button', { name: '答えを見る' });
    for (let n = await btn.count(); n > 0; n--) await btn.first().click();
    await expect(page.getByRole('button', { name: '答えを見る' })).toHaveCount(0);
  }
  // 授業テキストに合わせた答え
  await page.locator('.chip', { hasText: '2021' }).click();
  const ghs = page.locator('.past', { hasText: 'GHSで分類' });
  await ghs.getByRole('button', { name: '答えを見る' }).click();
  await expect(ghs).toContainText('水生環境有害性');
  await page.locator('.tabbar [data-tab="cram"]').click();
  await expect(page.locator('details.card')).toHaveCount(17);
  expect(errs).toEqual([]);
});

test('名前ドリル: 全部の化合物に作り方があり、答えると⭕❌が記録され、❌は復習に出る', async ({ page }) => {
  const errs = await open(page);
  const missing = await page.evaluate(() => window.KAGAKU.COMPOUNDS.filter((c) => !c.how || !c.cat).map((c) => c.f));
  expect(missing).toEqual([]);
  await page.locator('.tabbar [data-tab="units"]').click();
  await page.getByRole('button', { name: '名前ドリルへ' }).click();
  await page.locator('.unit-row', { hasText: '錯体' }).click();
  // 先にルールと例題 → そのルールの問題(考える順番のヒントつき)
  await expect(page.locator('.rule h2')).toContainText('錯イオン・電荷0の錯体の名前');
  await expect(page.locator('.rule .how-steps li').first()).toBeVisible();
  await page.getByRole('button', { name: 'このルールで問題を解く ▶' }).click();
  await expect(page.locator('.drill')).toContainText('1/23');
  await expect(page.locator('.drill .rule-hint')).toContainText('錯イオン・電荷0の錯体の名前');
  await page.getByRole('button', { name: '答えを見る' }).click();
  await expect(page.locator('.drill ol.how-steps li').first()).toBeVisible();
  await page.getByRole('button', { name: '❌ できなかった' }).click();
  await reveal(page);
  await page.getByRole('button', { name: '⭕ できた' }).click();
  await expect(page.locator('.drill')).toContainText('3/23');
  const st = await page.evaluate(() => Object.values(window.__kagaku.state.name));
  expect(st.sort()).toEqual(['ng', 'ok']);
  // 名前 → 化学式 の向き
  await page.getByRole('button', { name: '← 名前ドリル' }).click();
  await page.locator('.chip', { hasText: '名前 → 化学式' }).click();
  await page.locator('.unit-row', { hasText: '全部まぜる' }).click();
  await reveal(page);
  await expect(page.locator('.drill .model .drill-f')).toBeVisible();
  await page.locator('.tabbar [data-tab="review"]').click();
  await expect(page.locator('.card', { hasText: '名前ドリルで❌ 1問' })).toBeVisible();
  // 過去問の名前の表にも作り方が出る
  await page.locator('.tabbar [data-tab="past"]').click();
  await page.locator('.past', { hasText: '次の物質の日本語の名称' }).getByRole('button', { name: '答えを見る' }).click();
  await page.getByRole('button', { name: '全部表示' }).click();
  await expect(page.locator('details.how').first()).toBeVisible();
  expect(errs).toEqual([]);
});

test('今日のタスク: 「次」ボタンで単元 → 名前ドリル → 過去問の順に進み、終わると明日の分を先に進められる', async ({ page }) => {
  const errs = await open(page);
  const nextBtn = page.locator('.big-next').first();
  await expect(nextBtn).toContainText('「科学的」とは');
  await expect(page.locator('.today-tasks .prog')).toContainText('0 / 5');
  // 12/16 の単元3つを終わらせたことにする
  await page.evaluate(() => {
    const K = window.KAGAKU, s = { read: {}, checked: {}, res: {}, past: {}, name: {} };
    for (const id of ['kagakuteki', 'shidou', 'anzen']) { const u = K.UNITS.find((x) => x.id === id); s.read[id] = u.lesson.length; s.checked[id] = true; u.quiz.forEach((q, i) => { s.res[`${id}-${i}`] = 'ok'; }); }
    localStorage.setItem('kagaku', JSON.stringify(s)); window.__kagaku.reset(); window.__kagaku.go('today');
  });
  await expect(page.locator('.today-tasks .prog')).toContainText('3 / 5');
  await nextBtn.click();
  await expect(page.locator('.rule h2')).toContainText('化学式は陽性→陰性');
  await page.getByRole('button', { name: 'このルールで問題を解く ▶' }).click();
  await expect(page.locator('.drill')).toContainText('名前ドリル(酸化物・二元化合物(1-2)) 1/35');
  // 名前ドリルを全部採点(ルールが変わるたびにルールのカード)→ 次は今日の範囲の過去問
  const n = 35;
  for (let i = 0; i < n; i++) { await reveal(page); await page.getByRole('button', { name: '⭕ できた' }).click(); }
  await expect(page.locator('.big-next')).toContainText('過去問(今日の範囲) 42問');
  await page.locator('.big-next').click();
  const cnt = await page.locator('.past').count();
  expect(cnt).toBe(42);
  for (let i = 0; i < cnt; i++) {
    const c = page.locator('.past').nth(i);
    await c.getByRole('button', { name: '答えを見る' }).click();
    await c.getByRole('button', { name: '⭕ できた' }).click();
  }
  await expect(page.locator('.next-task')).toContainText('今日の分は完了');
  await expect(page.locator('.big-next')).toContainText('薬品の購入');
  await page.locator('.tabbar [data-tab="today"]').click();
  await expect(page.locator('.today-tasks .prog')).toContainText('5 / 5');
  expect(errs).toEqual([]);
});

test('わからなかったときの YouTube: 単元・名前ドリルに検索リンクが出る', async ({ page }) => {
  const errs = await open(page);
  await page.evaluate(() => window.__kagaku.go('unit', 'sakutai'));
  const a = page.locator('a.yt-link').first();
  await expect(a).toHaveAttribute('href', /^https:\/\/www\.youtube\.com\/results\?search_query=/);
  await expect(a).toHaveAttribute('target', '_blank');
  await page.evaluate(() => window.__kagaku.go('drill', { cat: 'yuki', dir: 'f2n' }));
  await reveal(page);
  await expect(page.locator('.drill a.yt-link').first()).toBeVisible();
  expect(errs).toEqual([]);
});

test('まとめ問題: 最後の日に年ごと通しで解け、毎日の採点とは別に記録される', async ({ page }) => {
  const errs = await open(page);
  await page.locator('.card', { hasText: '試験までの予定' }).first().waitFor();
  await expect(page.locator('main')).toContainText('まとめ① 2024年を通しで');
  // 2024 を毎日の範囲で全部⭕にしても、まとめ①は未完了のまま
  await page.evaluate(() => {
    const K = window.KAGAKU, s = { read: {}, checked: {}, res: {}, past: {}, name: {} };
    K.PAST.find((p) => p.year === '2024').items.forEach((it, i) => { s.past['2024-' + i] = 'ok'; });
    localStorage.setItem('kagaku', JSON.stringify(s)); window.__kagaku.reset();
    window.__kagaku.go('past', { set: { mock: 'm1', years: ['2024'], label: 'まとめ① 2024年を通しで' } });
  });
  await expect(page.locator('.set-head')).toContainText('まとめ① 2024年を通しで(28問)');
  await expect(page.locator('.past .good')).toHaveCount(0);
  const c = page.locator('.past').first();
  await c.getByRole('button', { name: '答えを見る' }).click();
  await c.getByRole('button', { name: '❌ できなかった' }).click();
  const st = await page.evaluate(() => window.__kagaku.state);
  expect(st.mock['m1|2024-0']).toBe('ng');
  expect(st.past['2024-0']).toBe('ng');
  expect(errs).toEqual([]);
});

test('日ごとのレジュメ: 今日の画面から開けて、PDFファイルもある', async ({ page }) => {
  const errs = await open(page);
  await page.getByRole('button', { name: '📄 この日のレジュメ(印刷・PDF)' }).click();
  const r = page.locator('.resume');
  await expect(r.locator('h1')).toContainText('1日目 12/16');
  await expect(r).toContainText('過去問に出た問題');
  await expect(r).toContainText('名前(');
  await page.getByRole('button', { name: '📚 くわしい版(解説全部・枚数が多い)' }).click();
  await expect(r).toContainText('要点まとめ(「科学的」とは)');
  await expect(r).toContainText('確認問題(答えは下)');
  await expect(r).toContainText('今日の範囲の過去問と答え(42問)');
  await expect(r).toContainText('名前: 酸化物・二元化合物');
  await expect(page.getByRole('button', { name: '🖨️ 印刷 / PDFに保存' })).toBeVisible();
  await page.locator('.print-bar .chip').getByText('12/21(月)').click();
  await expect(r.locator('h1')).toContainText('総まとめノート');
  for (const p of await page.evaluate(() => window.KAGAKU.PLAN.map((x) => x.d))) {
    for (const f of [`${p}.pdf`, `${p}-full.pdf`]) expect((await page.request.get(`/kagaku/pdf/${f}`)).status(), f).toBe(200);
  }
  expect(errs).toEqual([]);
});

test('メモ: 解説の見出しごとに書けて、開き直しても残り、レジュメにも出る', async ({ page }) => {
  const errs = await open(page);
  await page.evaluate(() => window.__kagaku.go('unit', 'kagakuteki'));
  const ta = page.locator('.sec .memo textarea').first();
  await ta.fill('先生: じつ・さい・きゃく は毎年出る');
  await expect(page.locator('.memo-st').first()).toContainText('保存しました');
  await page.reload();
  await page.evaluate(() => window.__kagaku.go('unit', 'kagakuteki'));
  await expect(page.locator('.sec .memo textarea').first()).toHaveValue('先生: じつ・さい・きゃく は毎年出る');
  await expect(page.locator('details.card', { hasText: 'この単元のメモ(1)' })).toBeVisible();
  await page.evaluate(() => window.__kagaku.go('print', '2026-12-16'));
  await expect(page.locator('.r-mine').first()).toContainText('じつ・さい・きゃく');
  await expect(page.locator('.r-lines').first()).toBeVisible();
  expect(errs).toEqual([]);
});

test('自動翻訳で化学式・英語名が書きかわらないようにしてある', async ({ page }) => {
  await open(page);
  await expect(page.locator('html')).toHaveAttribute('translate', 'no');
  await expect(page.locator('meta[name="google"]')).toHaveAttribute('content', 'notranslate');
  // 全部の化合物にルールがある
  const miss = await page.evaluate(() => window.KAGAKU.COMPOUNDS.filter((c) => c.how && !window.KAGAKU.RULE_OF[c.f]).map((c) => c.f));
  expect(miss).toEqual([]);
});

test('名前ドリル: ゼロからでもわかるように用語の説明・やさしく言うと・元素の読み方が出る', async ({ page }) => {
  const errs = await open(page);
  await page.evaluate(() => window.__kagaku.go('drill', { cat: 'nibun', dir: 'f2n' }));
  await expect(page.locator('.basics')).toContainText('化学式の読み方');
  await expect(page.locator('.rule .easy')).toContainText('やさしく言うと');
  await page.locator('.rule .elems summary').click();
  await expect(page.locator('.rule .elems')).toContainText('ナトリウム sodium');
  await page.getByRole('button', { name: 'このルールで問題を解く ▶' }).click();
  await expect(page.locator('.drill .rule-hint')).toContainText('わからないとき');
  // 全部のルールに「やさしく言うと」がある
  const miss = await page.evaluate(() => Object.values(window.KAGAKU.NAME_RULES).flat().filter((r) => !r.easy).map((r) => r.id));
  expect(miss).toEqual([]);
  expect(errs).toEqual([]);
});

test('表がカードからはみ出さない(直前・名前ドリルの一覧・過去問)', async ({ page }) => {
  await open(page);
  const over = async () => page.evaluate(() => [...document.querySelectorAll('table')].filter((t) => t.offsetParent && t.getBoundingClientRect().right > t.closest('.card, .resume, details, main').getBoundingClientRect().right + 1).length);
  await page.locator('.tabbar [data-tab="cram"]').click();
  await page.evaluate(() => document.querySelectorAll('details').forEach((d) => { d.open = true; }));
  expect(await over()).toBe(0);
  await page.evaluate(() => window.__kagaku.go('names'));
  await page.evaluate(() => document.querySelectorAll('details').forEach((d) => { d.open = true; }));
  expect(await over()).toBe(0);
});
