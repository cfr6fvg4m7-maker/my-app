// おくる(okuru/): iPhone とパソコンのあいだで写真・文章を送り合う
// 公開サーバーの代わりに tests/fixtures/fake-bus.js を使い、別々のブラウザコンテキスト(=別の端末)の合図を
// テスト側の hub で配る。データは本物の WebRTC で送る。
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');

const FAKE = fs.readFileSync(path.join(__dirname, 'fixtures', 'fake-bus.js'), 'utf8');

// 同じパソコンの中で WebRTC をつなぐため、ローカルIPを mDNS の名前に置き換えない
test.use({ launchOptions: { args: ['--disable-features=WebRtcHideLocalIpsWithMdns'] } });

// 合図を全ページに配る。ページごとに順番を守る
function makeHub() {
  const pages = new Set();
  const queues = new Map();
  const hub = {
    pages,
    async add(page) {
      pages.add(page);
      page.on('close', () => pages.delete(page));
      await page.exposeBinding('__fakeSend', ({ page: from }, m) => {
        if (hub.drop && hub.drop(m)) return;
        for (const p of pages) {
          if (p === from || p.isClosed()) continue;
          const prev = queues.get(p) || Promise.resolve();
          queues.set(p, prev.then(() => p.evaluate((msg) => window.__fakeRecv && window.__fakeRecv(msg), m)).catch(() => {}));
        }
      });
      await page.addInitScript(FAKE);
      if (process.env.DBG) { await page.addInitScript(() => { window.__okuruDebug = 1; }); const n = pages.size; page.on('console', (m) => fs.appendFileSync(process.env.DBG + '/' + process.pid + '.log', [n, Date.now() % 100000, m.text().slice(0, 110)].join(' ') + '\n')); }
    },
  };
  return hub;
}

async function device(browser, hub, opts = {}) {
  const { dialog, ...ctxOpts } = opts;
  const context = await browser.newContext({ baseURL: 'http://localhost:8765', viewport: { width: 390, height: 844 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo', permissions: ['clipboard-read', 'clipboard-write'], acceptDownloads: true, ...ctxOpts });
  const page = await context.newPage();
  // 「〇〇とつなぎますか?」などの確認は、ふつうは OK。opts.dialog = false なら「キャンセル」
  page.on('dialog', (d) => (opts.dialog === false ? d.dismiss() : d.accept()));
  await hub.add(page);
  await page.goto('/okuru/');
  await expect(page.locator('#mycode')).toHaveText(/^[0-9A-Z]{4} [0-9A-Z]{4}$/);
  return page;
}
// アプリを閉じる(閉じるときの pagehide を起こしてから)
async function quit(page) {
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pagehide')));
  await page.waitForTimeout(100);
  await page.close();
}
async function reopen(page, hub) {
  const p = await page.context().newPage();
  await quit(page);
  await hub.add(p);
  await p.goto('/okuru/');
  return p;
}

const IPHONE_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';

async function pair(browser, hub) {
  const phone = await device(browser, hub, { userAgent: IPHONE_UA });
  const pc = await device(browser, hub, { viewport: { width: 1200, height: 800 } });
  await expect(phone.locator('#pair')).toBeVisible();
  const code = (await phone.locator('#mycode').textContent()).replace(' ', '');
  await pc.fill('#pair-input', code.toLowerCase().slice(0, 4) + '-' + code.slice(4));
  await pc.click('#pair-form button');
  await expect(pc.locator('#status')).toHaveText(/iPhone とつながっています/, { timeout: 15000 });
  await expect(phone.locator('#status')).toHaveText(/パソコン とつながっています/, { timeout: 15000 });
  await expect(phone.locator('#pair')).toBeHidden();
  await expect(phone.locator('#send-title')).toHaveText('パソコン に送る');
  return { phone, pc };
}

// 小さな PNG(1x1)
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');

test.describe('おくる', () => {
  if (process.env.DBG) test.beforeEach(({}, ti) => fs.appendFileSync(process.env.DBG + '/' + process.pid + '.log', '=== ' + ti.title + ' ' + ti.repeatEachIndex + '\n'));
  test('コードは8文字で見まちがえやすい文字を使わない。自分のコードや短いコードは断る', async ({ browser }) => {
    const hub = makeHub();
    const p = await device(browser, hub);
    const code = (await p.locator('#mycode').textContent()).replace(' ', '');
    expect(code).not.toMatch(/[01ILO]/);
    await p.fill('#pair-input', 'ABC');
    await p.click('#pair-form button');
    await expect(p.locator('#pair-msg')).toHaveText('コードは8文字です');
    await p.fill('#pair-input', code);
    await p.click('#pair-form button');
    await expect(p.locator('#pair-msg')).toContainText('この端末のコード');
    await p.clock.install();
    await p.fill('#pair-input', 'ZZZZ2222');
    await p.click('#pair-form button');
    await expect(p.locator('#pair-msg')).toContainText('つないでいます');
    await p.clock.runFor(21000);
    await expect(p.locator('#pair-msg')).toContainText('相手からの合図が届きません');
  });

  test('iPhone→パソコン: 文章と写真が届き、コピー・保存できる。開き直しても残る', async ({ browser }) => {
    const hub = makeHub();
    let { phone, pc } = await pair(browser, hub);

    // 文章
    await phone.fill('#text', 'メモです\nhttps://example.com/a');
    await phone.click('#btn-send-text');
    await expect(phone.locator('#outbox li').first()).toContainText('✓ 届きました');
    await expect(phone.locator('#text')).toHaveValue('');
    const textItem = pc.locator('#inbox li').first();
    await expect(textItem.locator('.text')).toHaveText('メモです\nhttps://example.com/a');
    await expect(textItem.locator('.text a')).toHaveAttribute('href', 'https://example.com/a');
    await textItem.getByRole('button', { name: 'コピー' }).click();
    expect(await pc.evaluate(() => navigator.clipboard.readText())).toBe('メモです\nhttps://example.com/a');

    // 写真(2枚まとめて)と大きいファイル(かたまりに分けて送る)
    const big = Buffer.alloc(1.3 * 1024 * 1024);
    for (let i = 0; i < big.length; i++) big[i] = (i * 7) % 251;
    await phone.setInputFiles('#pick-media', [
      { name: 'IMG_0001.png', mimeType: 'image/png', buffer: PNG },
      { name: 'IMG_0002.png', mimeType: 'image/png', buffer: PNG },
    ]);
    await phone.setInputFiles('#pick-file', [{ name: 'big.bin', mimeType: 'application/octet-stream', buffer: big }]);
    await expect(phone.locator('#outbox li .st.done')).toHaveCount(4, { timeout: 20000 });
    await expect(pc.locator('#inbox li')).toHaveCount(4);
    await expect(pc.locator('#inbox li img')).toHaveCount(2);
    await expect.poll(() => pc.locator('#inbox li img').first().evaluate((img) => img.naturalWidth)).toBe(1);

    const bigItem = pc.locator('#inbox li', { hasText: 'big.bin' });
    await expect(bigItem.locator('.meta')).toContainText('1.3MB');
    const [dl] = await Promise.all([pc.waitForEvent('download'), bigItem.getByRole('button', { name: '保存' }).click()]);
    expect(dl.suggestedFilename()).toBe('big.bin');
    expect(fs.readFileSync(await dl.path()).equals(big)).toBe(true);
    await expect(bigItem.locator('.saved')).toHaveText('保存済み');

    // まだ保存していないもの(写真2枚)をまとめて保存
    const got = [];
    pc.on('download', (d) => got.push(d.suggestedFilename()));
    await pc.click('#btn-save-all');
    await expect.poll(() => got.sort()).toEqual(['IMG_0001.png', 'IMG_0002.png']);
    await expect(pc.locator('#btn-save-all')).toBeHidden();

    // 開き直しても受け取ったものが残り、自動でつながる
    pc = await reopen(pc, hub);
    await expect(pc.locator('#inbox li')).toHaveCount(4);
    await expect(pc.locator('#status')).toHaveText(/iPhone とつながっています/, { timeout: 15000 });
    await expect(phone.locator('#status')).toHaveText(/パソコン とつながっています/, { timeout: 15000 });

    // 削除
    await pc.locator('#inbox li', { hasText: 'big.bin' }).getByRole('button', { name: '削除' }).click();
    await expect(pc.locator('#inbox li')).toHaveCount(3);
  });

  test('パソコン→iPhone: 貼り付けで送れる。相手が閉じているあいだは待って、開いたら届く', async ({ browser }) => {
    const hub = makeHub();
    let { phone, pc } = await pair(browser, hub);

    // パソコンで Ctrl+V(入力欄の外)すると、その文章を送る
    await pc.evaluate(() => {
      const dt = new DataTransfer();
      dt.setData('text/plain', 'パソコンから');
      document.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true }));
    });
    await expect(phone.locator('#inbox li .text')).toHaveText('パソコンから');
    // iPhone では「まとめて保存」は出さない
    await expect(phone.locator('#btn-save-all')).toBeHidden();

    // iPhone のアプリを閉じる → パソコンから送ると待機
    const phoneCtx = phone.context();
    await quit(phone);
    await expect(pc.locator('#status')).toHaveText(/iPhone でこのページが開いていません/);
    await pc.fill('#text', 'あとで届く');
    await pc.click('#btn-send-text');
    await expect(pc.locator('#outbox li').first()).toContainText('相手が開いたら送ります');

    // iPhone で開き直すと届く
    phone = await phoneCtx.newPage();
    await hub.add(phone);
    await phone.goto('/okuru/');
    await expect(phone.locator('#inbox li .text').first()).toHaveText('あとで届く', { timeout: 15000 });
    await expect(pc.locator('#outbox li').first()).toContainText('✓ 届きました');
    await expect(phone.locator('#inbox li')).toHaveCount(2);
  });

  test('相手が何も言わずに止まったら(iPhoneを裏に回したときなど)、20秒で切れたと判断して、届かなかった分を送り直す', async ({ browser }) => {
    const hub = makeHub();
    const phone = await device(browser, hub, { userAgent: IPHONE_UA });
    const pcCtx = await browser.newContext({ baseURL: 'http://localhost:8765' });
    const pc = await pcCtx.newPage();
    await pc.clock.install();
    await hub.add(pc);
    await pc.goto('/okuru/');
    const code = (await phone.locator('#mycode').textContent()).replace(' ', '');
    await pc.fill('#pair-input', code);
    await pc.click('#pair-form button');
    await expect(pc.locator('#status')).toHaveText(/iPhone とつながっています/, { timeout: 15000 });
    // iPhone 側が止まる(合図が届かなくなる)
    await phone.evaluate(() => { window.__okuruDrop = true; });
    await pc.fill('#text', '止まっている間に送った');
    await pc.click('#btn-send-text');
    await expect(pc.locator('#outbox li').first()).toContainText('送信中');
    await pc.clock.runFor(26000);
    await expect(pc.locator('#status')).toHaveText(/iPhone でこのページが開いていません/);
    await expect(pc.locator('#outbox li').first()).toContainText('相手が開いたら送ります');
    // iPhone が戻ってくると届く
    await phone.evaluate(() => { window.__okuruDrop = false; });
    await expect(phone.locator('#inbox li .text')).toHaveText('止まっている間に送った', { timeout: 10000 });
    await expect(pc.locator('#outbox li').first()).toContainText('✓ 届きました');
  });

  test('合図は届くのに直接つながらないとき(モバイル回線など)は、同じWi-Fiにつなぐよう表示する', async ({ browser }) => {
    const hub = makeHub();
    hub.drop = (m) => m.includes('"answer"'); // answer が届かない = 直接つながらない
    const phone = await device(browser, hub, { userAgent: IPHONE_UA });
    const pcCtx = await browser.newContext({ baseURL: 'http://localhost:8765' });
    const pc = await pcCtx.newPage();
    await pc.clock.install();
    await hub.add(pc);
    await pc.goto('/okuru/');
    await expect(pc.locator('#mycode')).toHaveText(/^[0-9A-Z]{4} [0-9A-Z]{4}$/);
    const code = (await phone.locator('#mycode').textContent()).replace(' ', '');
    await phone.clock.install();
    await pc.fill('#pair-input', code);
    await pc.click('#pair-form button');
    await expect(pc.locator('#pair-msg')).toContainText('相手が見つかりました', { timeout: 10000 });
    await pc.clock.runFor(16000);
    await phone.clock.runFor(16000);
    await expect(pc.locator('#pair-msg')).toContainText('同じWi-Fi');
  });

  test('安全: つないだあとは、コードを知っている別の端末からはつながらない。知らない相手からの接続はキャンセルできる', async ({ browser }) => {
    const hub = makeHub();
    const { phone, pc } = await pair(browser, hub);
    const phoneCode = (await phone.locator('#mycode').textContent()).replace(' ', '');
    // 第三者が iPhone のコードを入れてつなごうとしても、iPhone はつながらず相手も変わらない
    const other = await device(browser, hub, { viewport: { width: 1200, height: 800 } });
    await other.fill('#pair-input', phoneCode);
    await other.click('#pair-form button');
    await other.waitForTimeout(3000);
    await expect(other.locator('#pair')).toBeVisible();
    await expect(other.locator('#status')).not.toHaveText(/とつながっています/);
    await expect(phone.locator('#status')).toHaveText(/パソコン とつながっています/);
    await phone.click('#btn-settings');
    await expect(phone.locator('#partner-name')).toContainText((await pc.locator('#mycode').textContent()));

    // まだ相手のいない端末に、知らない端末がつなごうとしたら確認が出て、キャンセルすればつながらない
    const lonely = await device(browser, hub, { userAgent: IPHONE_UA, dialog: false });
    const lonelyCode = (await lonely.locator('#mycode').textContent()).replace(' ', '');
    const stranger = await device(browser, hub, { viewport: { width: 1200, height: 800 } });
    await stranger.fill('#pair-input', lonelyCode);
    await stranger.click('#pair-form button');
    await stranger.waitForTimeout(3000);
    await expect(lonely.locator('#pair')).toBeVisible();
    await expect(stranger.locator('#pair')).toBeVisible();
    await expect(stranger.locator('#pair-msg')).toHaveText('相手の端末で断られました');
  });

    test('つなぎ直し・名前の変更', async ({ browser }) => {
    const hub = makeHub();
    const { phone, pc } = await pair(browser, hub);
    await phone.click('#btn-settings');
    await phone.fill('#my-name', '自分のiPhone');
    await phone.locator('#my-name').dispatchEvent('change');
    await expect(pc.locator('#status')).toHaveText(/自分のiPhone とつながっています/, { timeout: 15000 });
    await phone.click('#btn-repair');
    await expect(phone.locator('#pair')).toBeVisible();
    await expect(phone.locator('#send')).toBeHidden();
  });

  test('スマホ幅で横にはみ出さない(ライト・ダーク)', async ({ browser }) => {
    const hub = makeHub();
    const { phone } = await pair(browser, hub);
    await phone.fill('#text', 'x'.repeat(300));
    await phone.click('#btn-send-text');
    for (const scheme of ['light', 'dark']) {
      await phone.emulateMedia({ colorScheme: scheme });
      expect(await phone.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
      const bg = await phone.evaluate(() => getComputedStyle(document.body).backgroundColor);
      expect(bg).toBe(scheme === 'dark' ? 'rgb(17, 19, 23)' : 'rgb(243, 245, 249)');
    }
  });
});
