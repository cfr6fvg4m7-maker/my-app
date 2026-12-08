// ⑥ 実況を入れる：偽のマイク（ピー音）で録音して、実況入りの動画を作る
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');

// 「必ず入れるシーン（前半開始・試合終了）が入っていません」の確認には「はい」と答える（このファイルのテストは、その確認が目的ではないため）
const acceptMust = (page) => page.on('dialog', (d) => { if (d.message().includes('必ず入れるシーン')) d.accept(); });


test.use({ launchOptions: { args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--autoplay-policy=no-user-gesture-required'] } });

const clip = (file, name) => ({ name, mimeType: 'video/mp4', buffer: fs.readFileSync(path.join(__dirname, 'fixtures/veo', file)) });

async function makeHighlight(page, q) {
  await page.goto('/veo/index.html' + (q || ''));
  await page.setInputFiles('#file', [clip('clip-b.mp4', 'b_30分.mp4'), clip('clip-a.mp4', 'a_12分.mp4')]); // 4秒＋3秒
  await expect(page.locator('#list .it')).toHaveCount(2);
  await page.click('#exp');
  await expect(page.locator('#ps')).toContainText('完成', { timeout: 60_000 });
}
async function record(page) {
  await page.click('#nrec');
  await expect(page.locator('#nrec')).toHaveText('■ 録音をとめる');
  await expect(page.locator('#nst')).toContainText('● 録音中', { timeout: 10_000 });
  await expect(page.locator('#nst')).toContainText('録音できました', { timeout: 20_000 }); // 動画が終わると自動でとまる
  await expect(page.locator('#nrec')).toHaveText('● 録音スタート');
}
// 出来上がった動画の中身：映像のコマ数・音の形式・長さ・音の大きさ
async function outInfo(page, sel) {
  return page.evaluate(async (sel) => {
    const blob = await (await fetch(document.querySelector(sel).src)).blob(), buf = await blob.arrayBuffer();
    const r = { type: blob.type };
    if (window.MP4Box && /mp4/.test(blob.type)) {
      const b = buf.slice(0); b.fileStart = 0;
      const f = MP4Box.createFile(); let info = null; f.onReady = (i) => { info = i; }; f.appendBuffer(b); f.flush();
      const v = info.videoTracks[0], a = info.audioTracks[0];
      Object.assign(r, { frames: v.nb_samples, vdur: v.duration / v.timescale, acodec: a && a.codec, adur: a && a.duration / a.timescale });
    }
    try {
      const ab = await new OfflineAudioContext(1, 1, 48000).decodeAudioData(buf.slice(0));
      const d = ab.getChannelData(0); let s = 0; for (let i = 0; i < d.length; i++) s += d[i] * d[i];
      r.rms = Math.sqrt(s / d.length); r.audioSec = ab.duration;
    } catch (e) { r.decodeErr = String(e); }
    return r;
  }, sel);
}

test.beforeEach(({ page }) => acceptMust(page));

test('④のハイライトに実況を録音して、映像はそのまま・音だけ混ぜた動画を作る（速いモード）', async ({ page }) => {
  test.setTimeout(120_000);
  await makeHighlight(page);
  await expect(page.locator('#s6')).not.toHaveClass(/off/);
  await expect(page.locator('#nsel option')).toHaveText(['④のハイライト']);
  const src = await outInfo(page, '#ov');
  await record(page);
  await expect(page.locator('#ndone')).toBeVisible();
  await expect(page.locator('#nn')).toHaveValue('100');
  await expect(page.locator('#ng')).toHaveValue('30');
  // 実況つきで聞いてみる → とめる
  await page.click('#nplay');
  await expect(page.locator('#nplay')).toHaveText('❚❚ とめる');
  await page.click('#nplay');
  await expect(page.locator('#nplay')).toHaveText('▶ 実況つきで聞いてみる');
  // 作る
  await page.click('#nexp');
  await expect(page.locator('#nps')).toContainText(/完成|失敗/, { timeout: 60_000 });
  await expect(page.locator('#nps')).toContainText('完成');
  expect(await page.evaluate(() => document.body.dataset.nmode)).toBe('fast');
  const out = await outInfo(page, '#nov');
  expect(out.frames).toBe(src.frames); // 映像は作り直さずにそのまま
  expect(Math.abs(out.vdur - src.vdur)).toBeLessThan(0.05);
  expect(out.acodec).toMatch(/^(mp4a|opus|Opus)/); // この環境はAACが作れないのでOpus、iPhone/WindowsはAAC
  expect(Math.abs(out.adur - src.vdur)).toBeLessThan(0.2); // 音は動画の最後まで
  expect(out.rms).toBeGreaterThan(0.01);
  // 実況の音量を0にすると音が小さくなる（＝実況が混ざっている）
  await page.fill('#nn', '0'); await page.dispatchEvent('#nn', 'input');
  await page.fill('#ng', '100'); await page.dispatchEvent('#ng', 'input');
  await page.click('#nexp');
  await expect(page.locator('#nps')).toContainText('完成', { timeout: 60_000 });
  const gameOnly = await outInfo(page, '#nov');
  await page.fill('#nn', '100'); await page.dispatchEvent('#nn', 'input');
  await page.fill('#ng', '0'); await page.dispatchEvent('#ng', 'input');
  await page.click('#nexp');
  await expect(page.locator('#nps')).toContainText('完成', { timeout: 60_000 });
  const narrOnly = await outInfo(page, '#nov');
  expect(narrOnly.rms).toBeGreaterThan(0.005); // 実況だけでも音がある
  expect(Math.abs(narrOnly.rms - gameOnly.rms)).toBeGreaterThan(0.001); // 試合の音だけとは違う音
  // 保存できる
  const dl = page.waitForEvent('download');
  await page.click('#nsave');
  const d = await dl; // （テスト用のブラウザは日本語のファイル名を付けないので、中身が動画かだけ確かめる）
  const saved = fs.readFileSync(await d.path());
  expect(saved.slice(4, 8).toString()).toBe('ftyp');
});

test('⑤でつないだ動画にも実況を入れられる／録り直し', async ({ page }) => {
  test.setTimeout(120_000);
  await makeHighlight(page);
  await page.setInputFiles('#jfileA', clip('a44k.mp4', 'interview.mp4'));
  await expect(page.locator('#jlist .jit')).toHaveCount(2);
  await page.click('#jexp');
  await expect(page.locator('#jps')).toContainText('完成', { timeout: 60_000 });
  await expect(page.locator('#nsel option')).toHaveText(['④のハイライト', '⑤でつないだ動画']);
  await expect(page.locator('#nsel')).toHaveValue('join'); // つないだ動画が最初に選ばれる
  await record(page);
  await page.click('#nredo'); // 録り直し
  await expect(page.locator('#ndone')).toBeHidden();
  await expect(page.locator('#nst')).toContainText('録音できました', { timeout: 25_000 });
  await page.click('#nexp');
  await expect(page.locator('#nps')).toContainText('完成', { timeout: 60_000 });
  const out = await outInfo(page, '#nov');
  expect(out.vdur).toBeGreaterThan(8.5); // 7秒＋2秒
});

test('ふつうモード（動画を流しながら作る）でも実況入りの動画ができる', async ({ page }) => {
  test.setTimeout(120_000);
  await makeHighlight(page, '?mode=normal');
  await record(page);
  await page.click('#nexp');
  await expect(page.locator('#nps')).toContainText(/完成|失敗/, { timeout: 60_000 });
  await expect(page.locator('#nps')).toContainText('完成');
  expect(await page.evaluate(() => document.body.dataset.nmode)).toBe('normal');
  const out = await outInfo(page, '#nov');
  expect(out.rms).toBeGreaterThan(0.005);
});

test('マイクを使えないときは教える', async ({ page }) => {
  test.setTimeout(90_000);
  await makeHighlight(page);
  await page.evaluate(() => { navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException('denied', 'NotAllowedError')); });
  await page.click('#nrec');
  await expect(page.locator('#toast')).toHaveText('マイクを使えませんでした。設定でマイクを許可してください');
  await expect(page.locator('#nrec')).toHaveText('● 録音スタート');
});

test('録音を途中でとめても、そこまでの実況で作れる', async ({ page }) => {
  test.setTimeout(90_000);
  await makeHighlight(page);
  await page.click('#nrec');
  await expect(page.locator('#nst')).toContainText('● 録音中', { timeout: 10_000 });
  await page.waitForTimeout(1500);
  await page.click('#nrec'); // とめる
  await expect(page.locator('#nst')).toContainText('録音できました');
  await page.click('#nexp');
  await expect(page.locator('#nps')).toContainText('完成', { timeout: 60_000 });
  const out = await outInfo(page, '#nov');
  expect(out.vdur).toBeGreaterThan(6.5); // 動画は最後まで（実況が途中で終わっても）
});


test('1080pで作ったハイライトにも実況を入れられる／声と映像のずれが小さい', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto('/veo/index.html');
  await page.setInputFiles('#file', [clip('hd1080.mp4', 'a_10分.mp4'), clip('clip-a.mp4', 'b_20分.mp4')]);
  await expect(page.locator('#list .it')).toHaveCount(2);
  await page.click('#q button[data-q="1080"]'); // ④はクリップを入れてから押せる
  await page.click('#exp');
  await expect(page.locator('#ps')).toContainText('完成', { timeout: 60_000 });
  const src = await outInfo(page, '#ov');
  await record(page);
  const off = +(await page.evaluate(() => document.body.dataset.noffset));
  expect(off).toBeGreaterThanOrEqual(0);
  expect(off).toBeLessThan(0.5); // 録音開始〜動画開始のずれ（この分を自動で合わせる）
  await page.click('#nexp');
  await expect(page.locator('#nps')).toContainText('完成', { timeout: 60_000 });
  expect(await page.evaluate(() => document.body.dataset.nmode)).toBe('fast');
  const out = await outInfo(page, '#nov');
  expect(out.frames).toBe(src.frames);
  const wh = await page.evaluate(() => { const v = document.getElementById('nov'); return new Promise((r) => { const f = () => r([v.videoWidth, v.videoHeight]); v.readyState >= 1 ? f() : v.onloadedmetadata = f; }); });
  expect(wh).toEqual([1920, 1080]);
});

test('「録音中に試合の音を流す」を外すと、録音中の動画は音が出ない', async ({ page }) => {
  test.setTimeout(90_000);
  await makeHighlight(page);
  await page.uncheck('#nhear');
  await page.click('#nrec');
  await expect(page.locator('#nst')).toContainText('● 録音中', { timeout: 10_000 });
  expect(await page.evaluate(() => document.getElementById('nv').muted)).toBe(true);
  await page.click('#nrec');
  await expect(page.locator('#nst')).toContainText('録音できました');
  // 聞いてみるときは音が出る
  await page.click('#nplay');
  expect(await page.evaluate(() => document.getElementById('nv').muted)).toBe(false);
});

for (const [w, scheme] of [[320, 'light'], [390, 'dark']]) {
  test(`録音後の⑥の画面が崩れない（${w}px・${scheme}）`, async ({ browser }) => {
    test.setTimeout(90_000);
    const ctx = await browser.newContext({ viewport: { width: w, height: 800 }, colorScheme: scheme, permissions: ['microphone'] });
    const page = await ctx.newPage();
    acceptMust(page);
    await makeHighlight(page);
    await page.click('#nrec');
    await expect(page.locator('#nst')).toContainText('● 録音中', { timeout: 10_000 });
    await page.click('#nrec');
    await expect(page.locator('#ndone')).toBeVisible();
    const bad = await page.evaluate(() => {
      const out = [], s6 = document.getElementById('s6').getBoundingClientRect();
      if (document.documentElement.scrollWidth > innerWidth + 1) out.push('横にはみ出す');
      for (const el of document.querySelectorAll('#s6 *')) {
        if (el.closest('[hidden]')) continue;
        const b = el.getBoundingClientRect();
        if (b.width && (b.right > s6.right + 1 || b.left < s6.left - 1)) out.push('はみ出し ' + el.tagName + '#' + el.id);
        if (['BUTTON', 'INPUT'].includes(el.tagName) && el.type !== 'checkbox' && el.type !== 'range' && b.height < 40) out.push('小さい ' + el.id);
      }
      const a = document.getElementById('nplay').getBoundingClientRect(), r = document.getElementById('nredo').getBoundingClientRect();
      if (Math.min(a.right, r.right) - Math.max(a.left, r.left) > 2 && Math.min(a.bottom, r.bottom) - Math.max(a.top, r.top) > 2) out.push('ボタンが重なる');
      return out;
    });
    expect(bad).toEqual([]);
    await ctx.close();
  });
}
