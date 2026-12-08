// ③のコマ送り：1コマずつ・1秒ずつ動かして、止めた位置をはじめ・おわり・ゴールの瞬間に使う
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');

// 「必ず入れるシーン（前半開始・試合終了）が入っていません」の確認には「はい」と答える（このファイルのテストは、その確認が目的ではないため）
const acceptMust = (page) => page.on('dialog', (d) => { if (d.message().includes('必ず入れるシーン')) d.accept(); });


const clip = (file, name) => ({ name, mimeType: 'video/mp4', buffer: fs.readFileSync(path.join(__dirname, 'fixtures/veo', file)) });
const t = (page) => page.evaluate(() => document.getElementById('v').currentTime);

async function open(page) {
  await page.goto('/veo/index.html');
  await page.setInputFiles('#file', [clip('clip-a.mp4', 'a_12分.mp4'), clip('clip-b.mp4', 'b_30分.mp4')]); // 4秒・3秒（30fps）
  await expect(page.locator('#list .it')).toHaveCount(2);
  await expect(page.locator('#fbar')).toBeHidden(); // ▶を押すまでは出ない
  await page.locator('#list .it').nth(0).locator('button[data-a=play]').click();
  await expect(page.locator('#fbar')).toBeVisible();
  await expect(page.locator('#fname')).toHaveText('a_12分.mp4');
  await page.locator('#fbar button[data-f="-1s"]').click(); // 止まる
  await expect.poll(() => page.evaluate(() => document.getElementById('v').paused)).toBe(true);
}

test.beforeEach(({ page }) => acceptMust(page));

test('1コマずつ・1秒ずつ動かせて、今の位置が出る', async ({ page }) => {
  await open(page);
  await page.evaluate(() => { const v = document.getElementById('v'); v.currentTime = 1; });
  await expect.poll(() => t(page)).toBeCloseTo(1, 2);
  for (let i = 0; i < 3; i++) await page.click('#fbar button[data-f="1"]');
  await expect.poll(() => t(page)).toBeCloseTo(1.1, 2); // 3コマ＝0.1秒
  await page.click('#fbar button[data-f="-1"]');
  await expect.poll(() => t(page)).toBeCloseTo(1.0667, 2);
  await page.click('#fbar button[data-f="1s"]');
  await expect.poll(() => t(page)).toBeCloseTo(2.0667, 2);
  await expect(page.locator('#ft')).toHaveText('2.07秒');
  // 端より先には行かない
  for (let i = 0; i < 5; i++) await page.click('#fbar button[data-f="-1s"]');
  await expect.poll(() => t(page)).toBe(0);
  // PC：← → で1コマ、Shift＋→ で1秒
  await page.locator('body').click({ position: { x: 5, y: 5 } });
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await expect.poll(() => t(page)).toBeCloseTo(0.0667, 2);
  await page.keyboard.press('Shift+ArrowRight');
  await expect.poll(() => t(page)).toBeCloseTo(1.0667, 2);
  // 入力欄の中では ← → は動画を動かさない
  await page.locator('#list .minin').first().focus();
  await page.keyboard.press('ArrowLeft');
  await expect.poll(() => t(page)).toBeCloseTo(1.0667, 2);
});

test('止めた位置を「ここからはじめる」「ここでおわる」にすると、0.1秒単位でカットされて動画の長さが変わる', async ({ page }) => {
  await open(page);
  await page.evaluate(() => { document.getElementById('v').currentTime = 0.5; });
  await expect.poll(() => t(page)).toBeCloseTo(0.5, 2);
  await page.click('#fbar button[data-set=ts]');
  await expect(page.locator('#toast')).toHaveText('はじめを 0.5秒目 にしました');
  await page.evaluate(() => { document.getElementById('v').currentTime = 2.7; });
  await expect.poll(() => t(page)).toBeCloseTo(2.7, 2);
  await page.click('#fbar button[data-set=te]');
  await expect(page.locator('#toast')).toHaveText('おわりを 2.7秒目 にしました');
  const first = page.locator('#list .it').nth(0);
  await first.locator('summary').click();
  await expect(first.locator('.adj').nth(0)).toContainText('0.5秒');
  await expect(first.locator('.adj').nth(1)).toContainText('1.3秒'); // 4秒 − 2.7秒
  await expect(first.locator('.sub')).toContainText('2秒'); // 2.2秒 → 表示は四捨五入
  // おわりより後を「はじめ」にはできない
  await page.evaluate(() => { document.getElementById('v').currentTime = 3.5; });
  await expect.poll(() => t(page)).toBeCloseTo(3.5, 2);
  await page.click('#fbar button[data-set=ts]');
  await expect(page.locator('#toast')).toHaveText('おわりより前の位置で押してください');
  // ±1秒のボタンも0.1秒単位を保つ
  await first.locator('button[data-a=ts][data-d="1"]').click();
  await expect(page.locator('#list .it').nth(0).locator('.adj').nth(0)).toContainText('1.5秒');
  // 作った動画の長さに反映される（1.5〜2.7秒＝1.2秒 ＋ 3秒）
  await page.click('#exp');
  await expect(page.locator('#ps')).toContainText('完成', { timeout: 60_000 });
  const d = await page.evaluate(async () => { const v = document.getElementById('ov'); if (v.readyState < 1) await new Promise((r) => { v.onloadedmetadata = r; }); return v.duration; });
  expect(d).toBeGreaterThan(4.0);
  expect(d).toBeLessThan(4.5);
  await expect(page.locator('#chap')).toHaveValue('0:00 12分 チャンス\n0:01 30分 チャンス');
});

test('得点・失点のクリップだけ「ここをゴールの瞬間に」が出て、ゴールの瞬間が決まる', async ({ page }) => {
  await open(page);
  await expect(page.locator('#fbar button[data-set=gs]')).toBeHidden();
  await page.locator('#list .it').nth(0).locator('select[data-a=type]').selectOption('goal');
  await expect(page.locator('#fbar button[data-set=gs]')).toBeVisible();
  await page.evaluate(() => { document.getElementById('v').currentTime = 1.8; });
  await expect.poll(() => t(page)).toBeCloseTo(1.8, 2);
  await page.click('#fbar button[data-set=gs]');
  await expect(page.locator('#toast')).toHaveText('ゴールの瞬間を 1.8秒目 にしました');
  await expect(page.locator('#list .it').nth(0).locator('[data-a=gs]')).toHaveValue('1.8');
  await page.locator('#list .it').nth(0).locator('select[data-a=type]').selectOption('chance');
  await expect(page.locator('#fbar button[data-set=gs]')).toBeHidden();
  // 再生しているクリップを消すとコマ送りも消える
  await page.locator('#list .it').nth(0).locator('button[data-a=del]').click();
  await expect(page.locator('#fbar')).toBeHidden();
});
