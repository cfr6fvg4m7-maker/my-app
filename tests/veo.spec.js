// Veo ハイライト編集(veo/): クリップの読み込み・スコアの自動計算・動画の書き出し(速いモード／ふつうモード)
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');

// 「必ず入れるシーン（前半開始・試合終了）が入っていません」の確認には「はい」と答える（このファイルのテストは、その確認が目的ではないため）
const acceptMust = (page) => page.on('dialog', (d) => { if (d.message().includes('必ず入れるシーン')) d.accept(); });


const clip = (file, name) => ({ name, mimeType: 'video/mp4', buffer: fs.readFileSync(path.join(__dirname, 'fixtures/veo', file)) });
// clip-a: 4秒、clip-b: 3秒(どちらも 640x360・30fps・H.264＋AAC)

async function addClips(page) {
  await page.fill('#L', '文教大学');
  await page.fill('#R', '西武文理大学');
  await page.setInputFiles('#file', [clip('clip-b.mp4', 'b_30分.mp4'), clip('clip-a.mp4', 'a_12分.mp4')]);
  await expect(page.locator('#list .it')).toHaveCount(2);
}

async function exportVideo(page) {
  await page.click('#exp');
  await expect(page.locator('#ps')).toContainText(/完成|失敗/, { timeout: 60_000 });
  await expect(page.locator('#ps')).toContainText('完成');
  return page.evaluate(async () => {
    const v = document.getElementById('ov');
    if (v.readyState < 1) await new Promise((r) => { v.onloadedmetadata = r; });
    return { mode: document.body.dataset.mode, w: v.videoWidth, h: v.videoHeight, size: (await (await fetch(v.src)).blob()).size };
  });
}

test.beforeEach(({ page }) => acceptMust(page));

test('ファイル名の「◯分」を読み取り、何分順に並べる。得点からスコアを数える', async ({ page }) => {
  await page.goto('/veo/index.html');
  await addClips(page);
  await expect(page.locator('#list .minin').nth(0)).toHaveValue('12');
  await expect(page.locator('#list .minin').nth(1)).toHaveValue('30');
  await page.locator('#list .it').nth(1).locator('select[data-a=type]').selectOption('goal');
  await expect(page.locator('#list .it').nth(1).locator('[data-a=sa]')).toHaveAttribute('placeholder', '1');
  await expect(page.locator('#list .it').nth(1).locator('[data-a=scorer]')).toBeVisible();
  await expect(page.locator('#cnt')).toHaveText('2本 ・ 合計0:07');
});

test('速いモードで1本のMP4にして、チャプターを作る', async ({ page }) => {
  await page.goto('/veo/index.html');
  await addClips(page);
  await page.locator('#list .it').nth(1).locator('select[data-a=type]').selectOption('goal');
  const r = await exportVideo(page);
  expect(r.mode).toBe('fast');
  expect([r.w, r.h]).toEqual([640, 360]);
  expect(r.size).toBeGreaterThan(10_000);
  const d = await page.evaluate(() => document.getElementById('ov').duration);
  expect(d).toBeGreaterThan(6.5);
  expect(d).toBeLessThan(7.5);
  await expect(page.locator('#chap')).toHaveValue('0:00 12分 チャンス\n0:04 30分 ゴール');
});

test('はじめを切ったクリップも書き出せる(キーフレームの途中から)', async ({ page }) => {
  await page.goto('/veo/index.html');
  await addClips(page);
  const first = page.locator('#list .it').nth(0);
  await first.locator('summary').click();
  await first.locator('button[data-a=ts][data-d="1"]').click();
  await page.locator('#list .it').nth(0).locator('button[data-a=ts][data-d="1"]').click(); // はじめ2秒カット → 2秒
  await expect(page.locator('#cnt')).toHaveText('2本 ・ 合計0:05');
  const r = await exportVideo(page);
  expect(r.mode).toBe('fast');
  const d = await page.evaluate(() => document.getElementById('ov').duration);
  expect(d).toBeGreaterThan(4.5);
  expect(d).toBeLessThan(5.5);
  await expect(page.locator('#chap')).toHaveValue('0:00 12分 チャンス\n0:02 30分 チャンス');
});

test('ふつうモード(再生しながら録画)でも作れる', async ({ page }) => {
  test.setTimeout(60_000);
  await page.goto('/veo/index.html?mode=normal');
  await addClips(page);
  const r = await exportVideo(page);
  expect(r.mode).toBe('normal');
  expect(r.size).toBeGreaterThan(10_000);
});

// 書き出した動画の中身(映像・音声の長さ、映像のコマ数)をページの中の mp4box で調べる
async function outInfo(page) {
  return page.evaluate(async () => {
    const buf = await (await fetch(document.getElementById('ov').src)).arrayBuffer();
    buf.fileStart = 0;
    const f = MP4Box.createFile();
    let info = null;
    f.onReady = (i) => { info = i; };
    f.appendBuffer(buf); f.flush();
    const v = info.videoTracks[0], a = info.audioTracks[0];
    return { v: v.duration / v.timescale, frames: v.nb_samples, a: a ? a.duration / a.timescale : null };
  });
}

test('音のないクリップが先でも、後のクリップの音が入る(音のない所は無音)', async ({ page }) => {
  await page.goto('/veo/index.html');
  await page.setInputFiles('#file', [clip('noaudio60.mp4', 'x_5分.mp4'), clip('clip-a.mp4', 'y_9分.mp4')]);
  await expect(page.locator('#list .it')).toHaveCount(2);
  expect((await exportVideo(page)).mode).toBe('fast');
  const i = await outInfo(page);
  expect(i.v).toBeGreaterThan(5.8);
  expect(i.a).toBeGreaterThan(5.8); // 2秒(無音)＋4秒
});

test('60fpsのクリップは30fpsに間引いて速く作る', async ({ page }) => {
  await page.goto('/veo/index.html');
  await page.setInputFiles('#file', [clip('noaudio60.mp4', 'x_5分.mp4')]);
  await expect(page.locator('#list .it')).toHaveCount(1);
  expect((await exportVideo(page)).mode).toBe('fast');
  const i = await outInfo(page);
  expect(i.frames).toBeGreaterThanOrEqual(58);
  expect(i.frames).toBeLessThanOrEqual(62);
});

test('音の周波数が違うクリップ：変換できる端末なら音を入れ、できなければ「音も入れて作り直す」を出す', async ({ page }) => {
  await page.goto('/veo/index.html');
  await page.setInputFiles('#file', [clip('clip-a.mp4', 'a_12分.mp4'), clip('a44k.mp4', 'b_30分.mp4')]);
  await expect(page.locator('#list .it')).toHaveCount(2);
  expect((await exportVideo(page)).mode).toBe('fast');
  const i = await outInfo(page);
  expect(i.a).toBeGreaterThan(5.8); // 音声は最後まで続く
  const canAac = await page.evaluate(async () => {
    try { return (await AudioEncoder.isConfigSupported({ codec: 'mp4a.40.2', sampleRate: 48000, numberOfChannels: 2, bitrate: 128000 })).supported; } catch (e) { return false; }
  });
  if (canAac) {
    await expect(page.locator('#redo')).toBeHidden();
  } else {
    await expect(page.locator('#ps')).toContainText('2本目は、音の形式が他のクリップと違い');
    await page.click('#redo');
    await expect(page.locator('#ps')).toContainText(/完成|失敗/, { timeout: 60_000 });
    await expect(page.locator('#ps')).toContainText('ふつうモード');
    await expect(page.locator('#redo')).toBeHidden();
  }
});

test('速いモードで読めない動画(HEVCなど)は、理由を出してふつうモードで作る', async ({ page }) => {
  test.setTimeout(60_000);
  await page.goto('/veo/index.html');
  const hevcOk = await page.evaluate(async () => {
    try { return (await VideoDecoder.isConfigSupported({ codec: 'hvc1.1.6.L60.90', codedWidth: 320, codedHeight: 180 })).supported; } catch (e) { return false; }
  });
  test.skip(hevcOk, 'この環境ではHEVCも速いモードで読める');
  await page.setInputFiles('#file', [clip('clip-a.mp4', 'a_12分.mp4'), clip('hevc.mp4', 'b_30分.mp4')]);
  await expect(page.locator('#list .it')).toHaveCount(2);
  await page.click('#exp');
  await expect(page.locator('#ps')).toContainText(/完成|失敗/, { timeout: 60_000 });
  // 速いモードが使えない理由を必ず日本語で出す。ふつうモードで再生できない端末なら、何本目がだめかも出す
  await expect(page.locator('#ps')).toContainText('2本目（b_30分.mp4）はHEVC');
  const ps = await page.textContent('#ps');
  if (ps.includes('失敗')) expect(ps).toContain('2本目（b_30分.mp4）は、この端末では再生できない形式です');
  else expect(ps).toContain('ふつうモード');
});

test('10分を超える動画は「長い動画です」と出し、書き出す前に確かめる', async ({ page }) => {
  await page.goto('/veo/index.html');
  await page.setInputFiles('#file', [clip('clip-a.mp4', 'a_12分.mp4'), clip('long.mp4', 'match.mp4')]);
  await expect(page.locator('#list .it')).toHaveCount(2);
  await expect(page.locator('#list .warn')).toHaveText('長い動画です（10分）。試合まるごとの動画なら ✕ で外してください');
  let msg = '';
  page.on('dialog', (d) => { if (d.message().includes('長い動画')) { msg = d.message(); d.dismiss(); } });
  await page.click('#exp');
  await expect.poll(() => msg).toContain('match.mp4（10分） は長い動画です');
  await expect(page.locator('#prog')).toBeHidden(); // やめたので作らない
  // ✕ で外すと警告は消える
  await page.locator('#list .it', { hasText: 'match.mp4' }).locator('button[data-a=del]').click();
  await expect(page.locator('#list .warn')).toHaveCount(0);
});

test('エンブレムを濃くしても、背景のグラデーションの色は変わらない', async ({ page }) => {
  await page.goto('/veo/index.html');
  // 半透明の薄いエンブレム：前の版では色を読み取らず、初期の青のままだった
  await page.setInputFiles('#RLf', path.join(__dirname, 'fixtures/veo/emblem-faint.png'));
  await expect(page.locator('#RRm')).toBeVisible();
  await expect(page.locator('#RC')).toHaveValue('#3d63e6');
  await page.reload(); // 開き直しても同じ
  await expect(page.locator('#RRm')).toBeVisible();
  await page.waitForTimeout(300);
  await expect(page.locator('#RC')).toHaveValue('#3d63e6');
});

test('⑤ ほかの動画とつなぐ：順番を変えてつなぎ、チャプターの時刻もずらす', async ({ page }) => {
  await page.goto('/veo/index.html');
  await expect(page.locator('#s5')).toHaveClass(/off/); // ハイライトを作るまでは使えない
  await addClips(page); // 12分(4秒)・30分(3秒)
  await exportVideo(page);
  await expect(page.locator('#s5')).not.toHaveClass(/off/);
  await expect(page.locator('#jlist .jit')).toHaveCount(1);
  await page.setInputFiles('#jfileA', [clip('a44k.mp4', 'インタビュー.mp4')]);
  await page.setInputFiles('#jfileB', [clip('clip-b.mp4', 'オープニング.mp4')]);
  await expect(page.locator('#toast')).toHaveText('1本 ハイライトの前に追加しました');
  await expect(page.locator('#jlist .jit .nm')).toHaveText(['オープニング.mp4', '④のハイライト', 'インタビュー.mp4']);
  // ↑↓でも入れ替えられる
  await page.locator('#jlist .jit', { hasText: 'インタビュー.mp4' }).locator('button[data-a=up]').click();
  await expect(page.locator('#jlist .jit .nm')).toHaveText(['オープニング.mp4', 'インタビュー.mp4', '④のハイライト']);
  await page.locator('#jlist .jit', { hasText: 'インタビュー.mp4' }).locator('button[data-a=down]').click();
  await expect(page.locator('#jlist .jit .nm')).toHaveText(['オープニング.mp4', '④のハイライト', 'インタビュー.mp4']);
  await page.locator('#jlist .jit', { hasText: 'インタビュー.mp4' }).locator('input[data-a=title]').fill('監督インタビュー');
  await page.click('#jexp');
  await expect(page.locator('#jps')).toContainText(/完成|失敗/, { timeout: 60_000 });
  await expect(page.locator('#jps')).toContainText('完成');
  // 3秒 + 7秒 + 2秒
  const d = await page.evaluate(async () => { const v = document.getElementById('jov'); if (v.readyState < 1) await new Promise((r) => { v.onloadedmetadata = r; }); return v.duration; });
  expect(d).toBeGreaterThan(11.5);
  expect(d).toBeLessThan(12.5);
  await expect(page.locator('#jchap')).toHaveValue('0:00 オープニング\n0:03 12分 チャンス\n0:07 30分 チャンス\n0:10 監督インタビュー');
  // ④の結果はそのまま
  await expect(page.locator('#chap')).toHaveValue('0:00 12分 チャンス\n0:04 30分 チャンス');
  // ✕ で外せる（ハイライトは外せない）
  await expect(page.locator('#jlist .jit.hl button[data-a=del]')).toHaveCount(0);
  await page.locator('#jlist .jit', { hasText: 'オープニング.mp4' }).locator('button[data-a=del]').click();
  await expect(page.locator('#jlist .jit')).toHaveCount(2);
});

test('⑤ つなぐ動画を入れずに押すと教える', async ({ page }) => {
  await page.goto('/veo/index.html');
  await addClips(page);
  await exportVideo(page);
  await page.click('#jexp');
  await expect(page.locator('#toast')).toHaveText('つなぐ動画を入れてください');
  await expect(page.locator('#jprog')).toBeHidden();
});

test('使い方ページを開いて、アプリに戻れる', async ({ page }) => {
  await page.goto('/veo/index.html');
  await page.click('header >> text=使い方');
  await expect(page).toHaveURL(/veo\/guide\.html$/);
  await expect(page.locator('h2')).toContainText(['準備', '1試合の情報', '5ほかの動画とつなぐ（使うときだけ）', 'うまくいかないとき']);
  const noScroll = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
  expect(noScroll).toBe(true); // スマホ幅で横にはみ出さない
  await page.click('header >> text=アプリに戻る');
  await expect(page).toHaveURL(/veo\/index\.html$/);
});

test('画質：720p（初期）と1080pを選べて、選んだほうを覚える', async ({ page }) => {
  await page.goto('/veo/index.html');
  await page.setInputFiles('#file', [clip('hd1080.mp4', 'a_12分.mp4'), clip('clip-a.mp4', 'b_30分.mp4')]);
  await expect(page.locator('#list .it')).toHaveCount(2);
  await expect(page.locator('#q button[data-q="720"]')).toHaveAttribute('aria-pressed', 'true');
  let r = await exportVideo(page);
  expect([r.w, r.h]).toEqual([1280, 720]);
  await page.click('#q button[data-q="1080"]');
  await expect(page.locator('#q button[data-q="1080"]')).toHaveAttribute('aria-pressed', 'true');
  r = await exportVideo(page);
  expect(r.mode).toBe('fast');
  expect([r.w, r.h]).toEqual([1920, 1080]);
  await page.reload();
  await expect(page.locator('#q button[data-q="1080"]')).toHaveAttribute('aria-pressed', 'true');
});

test('前半開始・後半開始・試合終了のクリップも、ほかと同じ形で表示される（崩れない）', async ({ page }) => {
  await page.goto('/veo/index.html');
  await page.setInputFiles('#file', [clip('clip-a.mp4', 'Screen Recording 2026-11-29 13-39-24_1.mov'), clip('clip-b.mp4', 'b_30分.mp4')]);
  await expect(page.locator('#list .it')).toHaveCount(2);
  for (const t of ['kick1', 'kick2', 'end']) {
    const it = page.locator('#list .it', { hasText: 'Screen Recording' });
    await it.locator('select[data-a=type]').selectOption(t);
    const box = await it.boundingBox(), main = await it.locator('.main').boundingBox(), more = await it.locator('details.more').boundingBox();
    expect(Math.abs(main.width - box.width)).toBeLessThan(4); // 横いっぱい
    expect(Math.abs(more.width - box.width)).toBeLessThan(4);
    const play = await it.locator('button[data-a=play]').boundingBox();
    expect(more.y).toBeGreaterThan(play.y + play.height); // 「字幕・長さ・順番を変える」は▶より下に来る
    expect(play.x).toBeGreaterThan(box.x + box.width / 2); // ▶は右側にある
    expect(box.height).toBeLessThan(300); // 縦に細長くつぶれない
  }
});

test('チーム名が長くても、スコアボードは画面からはみ出さない', async ({ page }) => {
  await page.goto('/veo/index.html');
  await page.fill('#L', '文教大学サッカー部トップチーム');
  await page.fill('#R', '西武文理大学サッカー部トップチーム');
  // プレビューの左右の端に帯がかかっていない（＝帯が全部見えている）
  const edge = await page.evaluate(() => {
    const c = document.getElementById('pv'), x = c.getContext('2d'), y = Math.round(c.height / 2);
    return [x.getImageData(2, y, 1, 1).data[3], x.getImageData(c.width - 3, y, 1, 1).data[3], x.getImageData(c.width / 2, y, 1, 1).data[3]];
  });
  expect(edge).toEqual([0, 0, 255]);
});

test('↑↓で変えた順番のまま動画を作る（作るときに「何分」順に戻さない）', async ({ page }) => {
  await page.goto('/veo/index.html');
  await addClips(page); // 12分・30分の順に並ぶ
  const second = page.locator('#list .it').nth(1);
  await second.locator('summary').click();
  await second.locator('button[data-a=up]').click();
  await expect(page.locator('#list .minin').nth(0)).toHaveValue('30');
  await exportVideo(page);
  await expect(page.locator('#chap')).toHaveValue('0:00 30分 チャンス\n0:03 12分 チャンス');
  await expect(page.locator('#list .minin').nth(0)).toHaveValue('30'); // 画面の並びもそのまま
});

test('リーグのチームを選ぶと、チーム名とエンブレムが入る（文教は紫のまま、相手はエンブレムの色）', async ({ page }) => {
  await page.goto('/veo/index.html');
  await expect(page.locator('#RT option')).toHaveCount(16); // 案内＋14チーム＋その他
  await page.selectOption('#LT', '文教大学');
  await expect(page.locator('#L')).toHaveValue('文教大学');
  await expect(page.locator('#LRm')).toBeVisible();
  await expect(page.locator('#LC')).toHaveValue('#b13fe6');
  await page.selectOption('#RT', '駿河台大学');
  await expect(page.locator('#R')).toHaveValue('駿河台大学');
  await expect(page.locator('#RRm')).toBeVisible();
  await expect(page.locator('#RW')).not.toBeChecked(); // 同梱のエンブレムは背景が透明
  await expect.poll(() => page.locator('#RC').inputValue()).not.toBe('#3d63e6'); // 白鳥の青緑から色を読み取る
  // 開き直しても残る
  await page.reload();
  await expect(page.locator('#LT')).toHaveValue('文教大学');
  await expect(page.locator('#RT')).toHaveValue('駿河台大学');
  await expect(page.locator('#RRm')).toBeVisible();
  // 名前を書き換えると「その他」扱い
  await page.fill('#R', '練習試合の相手');
  await expect(page.locator('#RT')).toHaveValue('');
});

test('リーグの全チームのエンブレムがそろっている', async ({ page }) => {
  await page.goto('/veo/index.html');
  const names = await page.locator('#RT option').allTextContents();
  for (const n of names.slice(1, -1)) {
    await page.selectOption('#RT', n);
    await expect(page.locator('#toast')).toHaveText(n + ' を入れました');
    await expect(page.locator('#RLi')).toBeVisible();
  }
});

test('使い方ページのチーム一覧が、アプリで選べるチームと同じ', async ({ page }) => {
  await page.goto('/veo/index.html');
  const teams = (await page.locator('#RT option').allTextContents()).slice(1, -1);
  await page.goto('/veo/guide.html');
  const li = await page.locator('li', { hasText: '選べるチーム' }).textContent();
  expect(li.replace('選べるチーム：', '').split('／')).toEqual(teams);
});

test('動画のユニをタップして、グラデーションの色にする', async ({ page }) => {
  await page.goto('/veo/index.html');
  // クリップがまだないときは教える
  await page.click('button[data-pick="L"]');
  await expect(page.locator('#toast')).toContainText('先に③でクリップを入れて');
  await page.setInputFiles('#file', [clip('green.mp4', 'a_10分.mp4'), clip('white.mp4', 'b_20分.mp4')]);
  await expect(page.locator('#list .it')).toHaveCount(2);
  const pick = async (n, k) => {
    await page.locator('#list .it').nth(n).locator('button[data-a=play]').click();
    await page.waitForFunction(() => document.getElementById('v').videoWidth > 0 && document.getElementById('v').readyState >= 2);
    await page.click(`button[data-pick="${k}"]`);
    await expect(page.locator('#pickov')).toBeVisible();
    await expect(page.locator('#pickmsg')).toContainText('のユニをタップ');
    expect(await page.evaluate(() => document.getElementById('v').controls)).toBe(false);
    await page.locator('#pickov').click({ position: { x: 60, y: 60 } });
    await expect(page.locator('#pickov')).toBeHidden();
  };
  const rgb = async (id) => { const h = await page.locator(id).inputValue(); return [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)); };
  await pick(0, 'L'); // 緑 #1e8a3c のユニ
  const [r, g, b] = await rgb('#LC');
  expect(Math.abs(r - 0x1e)).toBeLessThan(16);
  expect(Math.abs(g - 0x8a)).toBeLessThan(16);
  expect(Math.abs(b - 0x3c)).toBeLessThan(16);
  await expect(page.locator('#toast')).toHaveText('自分のチームの色をユニの色にしました');
  await pick(1, 'R'); // 白いユニ・エンブレムなし → 紺
  await expect(page.locator('#toast')).toContainText('白いユニなので、文字が読める紺色にしました');
  await expect(page.locator('#RC')).toHaveValue('#2b3a67');
  await page.selectOption('#RT', '常磐大学'); // エンブレムあり → エンブレムの色（緑系）
  await expect(page.locator('#RRm')).toBeVisible();
  await pick(1, 'R');
  await expect(page.locator('#toast')).toContainText('エンブレムの色にしました');
  const [er, eg] = await rgb('#RC');
  expect(eg).toBeGreaterThan(er);
  await page.selectOption('#LT', '文教大学'); // チームの決まった色 → 紫
  await expect(page.locator('#LRm')).toBeVisible();
  await pick(1, 'L');
  await expect(page.locator('#toast')).toContainText('チームの色にしました');
  await expect(page.locator('#LC')).toHaveValue('#b13fe6');
  await pick(0, 'L'); // 緑に戻す（次の確認用）
  // 開き直しても残る
  await page.reload();
  expect((await rgb('#LC'))[1]).toBeGreaterThan(110);
  // やめるボタン
  await page.setInputFiles('#file', [clip('green.mp4', 'a_10分.mp4')]);
  await page.locator('#list .it').nth(0).locator('button[data-a=play]').click();
  await page.waitForFunction(() => document.getElementById('v').videoWidth > 0);
  await page.click('button[data-pick="R"]');
  await page.click('#pickno');
  await expect(page.locator('#pickov')).toBeHidden();
});

test('Veo調べブックマーク：動画やAPIの情報を集めて、鍵の部分は伏せる', async ({ page }) => {
  await page.goto('/veo/veo-check.html');
  await expect(page.locator('#st')).toHaveText('準備できました。');
  const code = await page.evaluate(() => window.__veoCheckCode);
  expect(code.startsWith('javascript:')).toBe(true);
  // 偽のVeo試合ページ（ログイン中の想定）
  const html = fs.readFileSync(path.join(__dirname, 'fixtures/veo/fake-veo/index.html'), 'utf8');
  await page.route('**/matches/abc123/', (r) => r.fulfill({ contentType: 'text/html', body: html }));
  await page.route('**/api/app/matches/abc123/highlights/', (r) => r.fulfill({ json: { results: [{ id: 1, title: 'ゴール', video_url: 'https://cdn.example.com/h1.mp4?X-Amz-Signature=zzz&X-Amz-Credential=ccc', start: 600, duration: 25 }] } }));
  await page.route('**/api/app/matches/abc123/', (r) => r.fulfill({ status: 200, json: { slug: 'abc123', title: '文教 vs 駿河台' } }));
  await page.route('**/api/app/matches/abc123/videos/', (r) => r.fulfill({ status: 404, body: 'not found' }));
  await page.route('**/api/app/matches/abc123/clips/', (r) => r.fulfill({ status: 403, body: 'forbidden' }));
  await page.goto('/matches/abc123/');
  await page.evaluate(decodeURIComponent(code.slice('javascript:'.length)));
  const ta = page.locator('#veo-check-overlay textarea'); // Playwright は Shadow DOM の中も探せる
  await expect(ta).toBeVisible();
  await expect(page.locator('#veo-check-overlay .warn')).toHaveCount(1); // テストのページは veo.co ではないので注意が出る
  const text = await ta.inputValue();
  expect(text).toContain('## video タグ');
  expect(text).toContain('clip-a.mp4?Signature=***&Expires=***&w=1'); // 鍵は伏せ、ほかは残す
  expect(text).toContain('Download → https://cdn.example.com/clip1.mp4?token=***');
  expect(text).toContain('__NEXT_DATA__');
  expect(text).toContain('/api/app/matches/abc123/highlights/  →  200');
  expect(text).toContain('"video_url":');
  expect(text).toContain('動画っぽいURL: https://cdn.example.com/h1.mp4?X-Amz-Signature=***&X-Amz-Credential=***');
  expect(text).toContain('/api/app/matches/abc123/clips/  →  403');
  for (const secret of ['SECRET', 'abc123&', 'zzz', 'ccc']) expect(text).not.toContain(secret);
  await page.click('#veo-check-overlay button[data-x=close]');
  await expect(page.locator('#veo-check-overlay')).toHaveCount(0);
});

test('Veo調べ：ボタンを横いっぱいにするページの上でも、結果画面が崩れない', async ({ page }) => {
  await page.goto('/veo/veo-check.html'); // このページ自体が button{width:100%} などの見た目を持っている
  await expect(page.locator('#st')).toHaveText('準備できました。');
  const code = await page.evaluate(() => window.__veoCheckCode);
  await page.evaluate(decodeURIComponent(code.slice('javascript:'.length)));
  const copy = await page.locator('#veo-check-overlay button[data-x=copy]').boundingBox();
  const close = await page.locator('#veo-check-overlay button[data-x=close]').boundingBox();
  const ta = await page.locator('#veo-check-overlay textarea').boundingBox();
  expect(copy.width).toBeGreaterThan(150); // 細く縦長につぶれない
  expect(copy.height).toBeLessThan(70);
  expect(close.height).toBeLessThan(70);
  expect(Math.abs(copy.y - close.y)).toBeLessThan(4); // 横に並ぶ
  expect(copy.y).toBeGreaterThan(ta.y + ta.height - 1); // 結果欄の下
  await expect(page.locator('#veo-check-overlay .warn')).toContainText('Veoのページではありません');
});

// ---- Veo取込（ブックマークレット）
async function veoImportCode(page) {
  await page.goto('/veo/veo-import.html');
  await expect(page.locator('#st')).toHaveText('準備できました。');
  return decodeURIComponent((await page.evaluate(() => window.__veoImportCode)).slice('javascript:'.length));
}
async function fakeVeo(page, { title = 'TRMvs 駿河台大学 後半', cdnStatus = 200 } = {}) {
  const slug = '20261122-recording-2a09-test';
  const hl = (id, start, type, file) => ({ id, start, duration: 25, type, is_ai_generated: true,
    videos: [{ mime_type: 'video/mp4', render_type: 'standard', url: `https://c.veocdn.com/x/highlight-v2/${id}/video.mp4?Expires=1&Signature=s&f=${file}`, thumbnail: '' }] });
  await page.route(`**/matches/${slug}/`, (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><html><head><title>Veo | ' + title + '</title><style>button{width:100%}</style></head><body><h1>試合</h1></body></html>' }));
  await page.route(`**/api/app/matches/${slug}/`, (r) => r.fulfill({ json: { slug, title } }));
  await page.route(`**/api/app/matches/${slug}/highlights/`, (r) => r.fulfill({ json: [hl('c3', 1500, 'corner', 'clip-b.mp4'), hl('g1', 125, 'goal', 'clip-a.mp4'), hl('s2', 610, 'shot_on_goal', 'a44k.mp4')] }));
  await page.route('https://c.veocdn.com/**', (r) => {
    const f = new URL(r.request().url()).searchParams.get('f');
    if (cdnStatus !== 200) return r.fulfill({ status: cdnStatus, body: 'no' });
    r.fulfill({ status: 200, headers: { 'Access-Control-Allow-Origin': '*', 'Content-Type': 'video/mp4' }, body: fs.readFileSync(path.join(__dirname, 'fixtures/veo', f)) });
  });
  await page.goto(`/matches/${slug}/`);
}

test('Veo取込：クリップを選んでまとめてZIPに保存し、アプリで選ぶと全部入る', async ({ page }) => {
  const code = await veoImportCode(page);
  await fakeVeo(page);
  await page.evaluate(code);
  const ov = page.locator('#veo-import-overlay');
  await expect(ov.locator('label.it')).toHaveCount(3);
  // 録画の時間順・後半は45分を足す（125秒 → 2分台 → 48分）
  await expect(ov.locator('label.it .t')).toHaveText(['48分 ゴール', '56分 シュート', '71分 CK']);
  await expect(ov.locator('label.it .m').first()).toHaveText('録画の2:05・25秒');
  await ov.locator('label.it').nth(2).locator('input').uncheck(); // CKは入れない
  await expect(ov.locator('button[data-x=go]')).toHaveText('選んだ2本をまとめて保存');
  const dl = page.waitForEvent('download');
  await ov.locator('button[data-x=go]').click();
  const d = await dl;
  expect(d.suggestedFilename()).toBe('Veo_20261122-recording-2a09-test.zip');
  const zipPath = test.info().outputPath('veo.zip');
  await d.saveAs(zipPath);
  const zipBuf = fs.readFileSync(zipPath); // 日本語を含む場所のファイルはそのまま渡せないので、中身で渡す
  await expect(ov).toContainText('2本をZIPにしました');
  // アプリの③でZIPを選ぶ
  await page.goto('/veo/index.html');
  await page.setInputFiles('#file', { name: 'Veo_20261122-recording-2a09-test.zip', mimeType: 'application/zip', buffer: zipBuf });
  await expect(page.locator('#list .it')).toHaveCount(2);
  // 後半の録画なので「後半」として入り、何分は後半の中の時間（表示は45分を足して48分・56分）
  await expect(page.locator('#list .minin').nth(0)).toHaveValue('3');
  await expect(page.locator('#list .minin').nth(1)).toHaveValue('11');
  await expect(page.locator('#list .it').nth(0).locator('select[data-a=p]')).toHaveValue('2');
  await expect(page.locator('#list .it').nth(0).locator('.dmin')).toHaveText('→ 48分');
  await expect(page.locator('#list .it').nth(0).locator('select[data-a=type]')).toHaveValue('goal');
  await expect(page.locator('#list .it').nth(1).locator('select[data-a=type]')).toHaveValue('chance');
  await expect(page.locator('#list .it .sub').nth(0)).toContainText('veo_後半_03分_ゴール.mp4');
  // 取り込んだクリップでそのまま動画が作れる（長さは4秒＋2秒）
  const r = await exportVideo(page);
  expect(r.mode).toBe('fast');
  await expect(page.locator('#chap')).toHaveValue('0:00 48分 ゴール\n0:04 56分 チャンス');
});

test('Veo取込：動画を取ってこられないときは、1本ずつ開けるリンクを出す', async ({ page }) => {
  const code = await veoImportCode(page);
  await fakeVeo(page, { cdnStatus: 403 });
  await page.evaluate(code);
  const ov = page.locator('#veo-import-overlay');
  await expect(ov.locator('label.it')).toHaveCount(3);
  await ov.locator('button[data-x=go]').click();
  await expect(ov.locator('.err')).toContainText('まとめて取ってこられませんでした（HTTP 403）');
  await expect(ov.locator('.list a')).toHaveCount(3);
  await expect(ov.locator('.list a').first()).toHaveText('48分 ゴール（25秒）');
});

test('Veo取込：試合のページ以外で押すと教える／ボタンが崩れない', async ({ page }) => {
  const code = await veoImportCode(page); // このページは button{width:100%} を持っている
  await page.evaluate(code);
  const ov = page.locator('#veo-import-overlay');
  await expect(ov.locator('.err')).toContainText('Veoの試合のページで押してください');
  const b = await ov.locator('button[data-x=close]').boundingBox();
  expect(b.height).toBeLessThan(70);
  expect(b.width).toBeLessThan(200);
});


test('まだ使えない④⑤⑥には、どうすれば使えるかが出る', async ({ page }) => {
  await page.goto('/veo/index.html');
  await expect(page.locator('#s3 .lock')).toHaveText('③でクリップを入れると使えます');
  await expect(page.locator('#s5 .lock')).toHaveText('④で動画を作ると使えます');
  await expect(page.locator('#s6 .lock')).toHaveText('④で動画を作ると使えます');
  await page.setInputFiles('#file', [clip('clip-a.mp4', 'a_12分.mp4')]);
  await expect(page.locator('#s3 .lock')).toBeHidden();
  await expect(page.locator('#s5 .lock')).toBeVisible();
  await exportVideo(page);
  await expect(page.locator('#s5 .lock')).toBeHidden();
  await expect(page.locator('#s6 .lock')).toBeHidden();
});

// ---- 必ず入れるシーン
test('必ず入れるシーン：入っていないものは赤字、動画を選ぶ・入れたクリップから選ぶで入る', async ({ page }) => {
  await page.goto('/veo/index.html');
  const st = (k) => page.locator(`#must .mslot[data-k="${k}"] .mstate`);
  await expect(st('kick1')).toHaveText('まだ入っていません');
  await expect(st('kick1')).toHaveClass(/ng/);
  await expect(st('half')).toHaveText('まだ入っていません（なくてもOK）');
  await expect(st('kick2')).toHaveText('まだ入っていません（なくてもOK）');
  await expect(st('end')).toHaveText('まだ入っていません');
  await expect(page.locator('#must select[data-pickfor="end"]')).toBeDisabled(); // クリップがまだない
  await page.setInputFiles('#file', [clip('clip-a.mp4', 'a_12分.mp4'), clip('clip-b.mp4', 'b_30分.mp4'), clip('a44k.mp4', 'c_88分.mp4')]);
  await expect(page.locator('#list .it')).toHaveCount(3);
  // 動画を選ぶ → 前半開始として入り、一番上に来る
  await page.setInputFiles('#must input[data-must="kick1"]', clip('noaudio60.mp4', 'kickoff.mp4'));
  await expect(page.locator('#toast')).toHaveText('前半開始のクリップを入れました');
  await expect(st('kick1')).toHaveText('✓ kickoff.mp4');
  await expect(st('kick1')).toHaveClass(/ok/);
  await expect(page.locator('#list .it').first()).toContainText('前半開始');
  // 入れたクリップから選ぶ → 試合終了になり、一番下へ
  await page.selectOption('#must select[data-pickfor="end"]', { label: '88分 c_88分.mp4' });
  await expect(page.locator('#toast')).toHaveText('「c_88分.mp4」を試合終了にしました');
  await expect(st('end')).toHaveText('✓ c_88分.mp4');
  await expect(page.locator('#list .it').last()).toContainText('試合終了');
  // 前半終了：30分のクリップを選ぶ → 後半開始より前（45分の位置）に並ぶ
  await page.selectOption('#must select[data-pickfor="half"]', { label: '30分 b_30分.mp4' });
  const order = await page.locator('#list .it select[data-a=type]').evaluateAll((els) => els.map((e) => e.value));
  expect(order).toEqual(['kick1', 'chance', 'half', 'end']);
  // もう入っているシーンに別の動画を選ぶと、入れ替えるか聞く（はい → 前のは「チャンス」に戻る）
  page.once('dialog', (d) => { expect(d.message()).toContain('前半開始はもう入っています'); d.accept(); });
  await page.setInputFiles('#must input[data-must="kick1"]', clip('clip-a.mp4', 'kickoff2.mp4'));
  await expect(st('kick1')).toHaveText('✓ kickoff2.mp4');
  expect(await page.locator('#list .it select[data-a=type]').evaluateAll((els) => els.filter((e) => e.value === 'kick1').length)).toBe(1);
});

test('前半開始・試合終了がないまま作ろうとすると確かめる（前半終了・後半開始はなくてもOK）', async ({ page }) => {
  await page.goto('/veo/index.html');
  await page.setInputFiles('#file', [clip('clip-a.mp4', 'a_12分.mp4')]);
  await expect(page.locator('#list .it')).toHaveCount(1);
  let msg = '';
  page.removeAllListeners('dialog');
  page.once('dialog', (d) => { msg = d.message(); d.dismiss(); });
  await page.click('#exp');
  await expect.poll(() => msg).toBe('前半開始と試合終了のクリップが入っていません（③の「必ず入れるシーン」で入れられます）。このまま作りますか？');
  await expect(page.locator('#prog')).toBeHidden(); // やめたので作らない
  // 両方入れると、聞かずに作る
  await page.setInputFiles('#must input[data-must="kick1"]', clip('clip-b.mp4', 'kickoff.mp4'));
  await page.setInputFiles('#must input[data-must="end"]', clip('a44k.mp4', 'end.mp4'));
  let asked = false;
  page.on('dialog', (d) => { asked = true; d.dismiss(); });
  await page.click('#exp');
  await expect(page.locator('#ps')).toContainText('完成', { timeout: 60_000 });
  expect(asked).toBe(false);
  await expect(page.locator('#chap')).toHaveValue('0:00 前半開始\n0:03 12分 チャンス\n0:07 試合終了');
});

test('前半終了のクリップは、スコアボードが画面中央に大きく出る（試合終了と同じ）', async ({ page }) => {
  await page.goto('/veo/index.html');
  await page.fill('#L', '文教大学');
  await page.fill('#R', '駿河台大学');
  await page.setInputFiles('#file', [clip('clip-a.mp4', 'a_12分.mp4')]);
  await page.locator('#list .it select[data-a=type]').selectOption('half');
  await expect(page.locator('#list .it')).toContainText('前半終了');
  // 1フレーム目の画面中央あたり（帯の高さ）に、帯の色（紫〜青）があるか
  const r = await exportVideo(page);
  const px = await page.evaluate(async () => {
    const v = document.getElementById('ov'); v.currentTime = 1; await new Promise((r) => { v.onseeked = r; });
    const c = document.createElement('canvas'); c.width = v.videoWidth; c.height = v.videoHeight; const x = c.getContext('2d'); x.drawImage(v, 0, 0);
    const y = Math.round(c.height * 0.6 + 84 * c.height / 720 / 2), d = x.getImageData(Math.round(c.width / 2) - 40, y, 1, 1).data; return [d[0], d[1], d[2]];
  });
  expect(px[2]).toBeGreaterThan(150); // 青みがある（スコアボードの帯）
  expect(r.mode).toBe('fast');
});

// ---- 試合の形式（前半・後半／1本目・2本目…）
test('前半・後半：後半は何分に45分を足して表示し、前半→後半の順に並ぶ', async ({ page }) => {
  await page.goto('/veo/index.html');
  await expect(page.locator('#fmt button[data-fmt=half]')).toHaveAttribute('aria-pressed', 'true'); // 最初は前半・後半
  await expect(page.locator('#honrow')).toBeHidden();
  await page.setInputFiles('#file', [clip('clip-a.mp4', 'a_後半_12分.mp4'), clip('clip-b.mp4', 'b_30分.mp4'), clip('a44k.mp4', 'c_後半_3分.mp4')]);
  await expect(page.locator('#list .it')).toHaveCount(3);
  // ファイル名の「後半」を読んで後半に。並びは 前半30分 → 後半3分 → 後半12分
  const per = await page.locator('#list .it select[data-a=p]').evaluateAll((els) => els.map((e) => e.value));
  expect(per).toEqual(['1', '2', '2']);
  const mins = await page.locator('#list .minin').evaluateAll((els) => els.map((e) => e.value));
  expect(mins).toEqual(['30', '3', '12']);
  await expect(page.locator('#list .it').nth(2).locator('.dmin')).toHaveText('→ 57分');
  await expect(page.locator('#list .it').nth(0).locator('.dmin')).toHaveCount(0); // 前半はそのまま
  // 前半30分のクリップを後半にすると、後半30分（75分）になって一番下へ
  await page.locator('#list .it').nth(0).locator('select[data-a=p]').selectOption('2');
  await expect(page.locator('#list .it').nth(2).locator('.dmin')).toHaveText('→ 75分');
  // 後半開始を入れると自動で後半に置かれ、後半の最初に並ぶ
  await page.locator('#list .it').nth(0).locator('select[data-a=type]').selectOption('kick2');
  const types = await page.locator('#list .it select[data-a=type]').evaluateAll((els) => els.map((e) => e.value));
  expect(types[0]).toBe('kick2');
  await page.locator('#list .it').nth(0).locator('select[data-a=type]').selectOption('chance');
  const r = await exportVideo(page);
  expect(r.mode).toBe('fast');
  // 字幕・チャプターは表示の分（後半は+45）
  await expect(page.locator('#chap')).toHaveValue('0:00 48分 チャンス\n0:02 57分 チャンス\n0:06 75分 チャンス');
});

test('1本目・2本目…：本数を選べて、「2本目 12分」と表示し、開始・終了も「◯本目開始」「◯本目終了」になる', async ({ page }) => {
  await page.goto('/veo/index.html');
  await page.click('#fmt button[data-fmt=hon]');
  await expect(page.locator('#honrow')).toBeVisible();
  await expect(page.locator('#hon')).toHaveValue('3');
  await expect(page.locator('#fmthint')).toContainText('何本目');
  // 必ず入れるシーンの名前も変わる
  // 本数（3本）に合わせて、各本の開始・終了の枠が出る（最後は試合終了）
  await expect(page.locator('#must .mslot b')).toHaveText(['1本目開始', '1本目終了', '2本目開始', '2本目終了', '3本目開始', '試合終了']);
  await expect(page.locator('#must .mslot .mstate.ng')).toHaveCount(2); // 必ずは1本目開始と試合終了
  await page.setInputFiles('#file', [clip('clip-a.mp4', 'x_3本目_5分.mp4'), clip('clip-b.mp4', 'y_12分.mp4'), clip('a44k.mp4', 'z_2本目_20分.mp4'), clip('noaudio60.mp4', 'start.mp4')]);
  await expect(page.locator('#list .it')).toHaveCount(4);
  await expect(page.locator('#list .it').first().locator('select[data-a=p] option')).toHaveText(['1本目', '2本目', '3本目']);
  // start.mp4（何分なし）を 3本目開始 にする
  const st = page.locator('#list .it', { hasText: 'start.mp4' });
  await st.locator('select[data-a=type]').selectOption('kick2');
  await page.locator('#list .it', { hasText: 'start.mp4' }).locator('select[data-a=p]').selectOption('3');
  await expect(page.locator('#list .it', { hasText: 'start.mp4' }).locator('.min')).toHaveText('3本目開始');
  const r = await exportVideo(page);
  expect(r.mode).toBe('fast');
  await expect(page.locator('#chap')).toHaveValue('0:00 1本目 12分 チャンス\n0:03 2本目 20分 チャンス\n0:05 3本目開始\n0:07 3本目 5分 チャンス');
  // 本数を4にすると選べる本が増える。形式は開き直しても残る
  await page.selectOption('#hon', '4');
  await expect(page.locator('#list .it').first().locator('select[data-a=p] option')).toHaveCount(4);
  await expect(page.locator('#must .mslot')).toHaveCount(8); // 4本 × 開始・終了
  // 3本目開始の枠には、さっきの start.mp4 が入っている
  await expect(page.locator('#must .mslot[data-k=kick2][data-p="3"] .mstate')).toHaveText('✓ start.mp4');
  // 2本目終了の枠に「入れたクリップから選ぶ」→ そのクリップが2本目の終わりに並ぶ
  await page.selectOption('#must .mslot[data-k=half][data-p="2"] select', { label: '2本目 20分 z_2本目_20分.mp4' });
  await expect(page.locator('#toast')).toHaveText('「z_2本目_20分.mp4」を2本目終了にしました');
  await expect(page.locator('#list .it', { hasText: 'z_2本目_20分.mp4' }).locator('.min')).toHaveText('2本目終了');
  // 4本目開始の枠に動画を選ぶ → 4本目の開始として入る
  await page.setInputFiles('#must .mslot[data-k=kick2][data-p="4"] input', clip('clip-a.mp4', 'h4.mp4'));
  await expect(page.locator('#toast')).toHaveText('4本目開始のクリップを入れました');
  await expect(page.locator('#list .it', { hasText: 'h4.mp4' }).locator('.min')).toHaveText('4本目開始');
  await page.reload();
  await expect(page.locator('#fmt button[data-fmt=hon]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#hon')).toHaveValue('4');
  // 前半・後半に戻すと、名前も戻る
  await page.click('#fmt button[data-fmt=half]');
  await expect(page.locator('#must .mslot b')).toHaveText(['前半開始', '前半終了', '後半開始', '試合終了']);
});

test('1本目・2本目…のとき、字幕にも「2本目 12分」が出る（動画の左下）', async ({ page }) => {
  await page.goto('/veo/index.html');
  await page.click('#fmt button[data-fmt=hon]');
  await page.setInputFiles('#file', [clip('clip-a.mp4', 'a_2本目_12分.mp4')]);
  await expect(page.locator('#list .it')).toHaveCount(1);
  const first = page.locator('#list .it').first();
  await first.locator('summary').click();
  await expect(first.locator('[data-a=text]')).toHaveValue('2本目 12分');
  await first.locator('select[data-a=type]').selectOption('goal');
  await expect(page.locator('#list .it').first().locator('[data-a=text]')).toHaveValue('2本目 12分 ゴール！');
});

// ---- 次の動画へ（リセット）
test('次の動画へ：クリップと作った動画を消し、チーム・形式などは残す。保存していないときは教える', async ({ page }) => {
  await page.goto('/veo/index.html');
  await expect(page.locator('#next')).toBeHidden(); // 動画を作るまでは出ない
  await page.fill('#L', '文教大学');
  await page.fill('#R', '駿河台大学');
  await page.click('#fmt button[data-fmt=hon]');
  await page.setInputFiles('#file', [clip('clip-a.mp4', 'a_1本目_12分.mp4'), clip('clip-b.mp4', 'b_1本目_30分.mp4')]);
  await expect(page.locator('#list .it')).toHaveCount(2);
  await page.click('#q button[data-q="1080"]');
  await exportVideo(page);
  await expect(page.locator('#next')).toBeVisible();
  await page.setInputFiles('#jfileA', clip('a44k.mp4', 'interview.mp4'));
  await page.click('#jexp');
  await expect(page.locator('#jps')).toContainText('完成', { timeout: 60_000 });
  // 保存していない → 確認に出る。「いいえ」なら消さない
  let msg = '';
  page.removeAllListeners('dialog');
  page.once('dialog', (d) => { msg = d.message(); d.dismiss(); });
  await page.click('#reset');
  await expect.poll(() => msg).toContain('まだ保存していない動画があります（④のハイライト・⑤でつないだ動画）');
  await expect(page.locator('#list .it')).toHaveCount(2);
  // ④を保存すると、その分は言われなくなる
  const dl = page.waitForEvent('download');
  await page.click('#save');
  await dl;
  page.once('dialog', (d) => { msg = d.message(); d.accept(); });
  await page.click('#reset');
  await expect.poll(() => msg).toContain('（⑤でつないだ動画）');
  expect(msg).not.toContain('④のハイライト');
  // 消えたもの
  await expect(page.locator('#list .it')).toHaveCount(0);
  await expect(page.locator('#s3')).toHaveClass(/off/);
  await expect(page.locator('#s5')).toHaveClass(/off/);
  await expect(page.locator('#s6')).toHaveClass(/off/);
  await expect(page.locator('#out')).toBeHidden();
  await expect(page.locator('#jout')).toBeHidden();
  await expect(page.locator('#jlist .jit')).toHaveCount(0); // つないだ動画も消える（ハイライトもまだない）
  await expect(page.locator('#stage')).toBeHidden();
  await expect(page.locator('#next')).toBeHidden();
  await expect(page.locator('#must .mslot[data-k=kick1] .mstate')).toHaveText('まだ入っていません');
  await expect(page.locator('#toast')).toHaveText('リセットしました。次の動画のクリップを入れてください');
  // 残ったもの
  await expect(page.locator('#L')).toHaveValue('文教大学');
  await expect(page.locator('#R')).toHaveValue('駿河台大学');
  await expect(page.locator('#fmt button[data-fmt=hon]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#q button[data-q="1080"]')).toHaveAttribute('aria-pressed', 'true');
  // 続けて次の動画（2本目）を作れる
  acceptMust(page);
  await page.setInputFiles('#file', [clip('clip-b.mp4', 'c_2本目_5分.mp4')]);
  await expect(page.locator('#list .it')).toHaveCount(1);
  await page.click('#q button[data-q="720"]');
  await exportVideo(page);
  await expect(page.locator('#chap')).toHaveValue('0:00 2本目 5分 チャンス');
  await expect(page.locator('#jlist .jit')).toHaveCount(1);
});

test('動画を作っている途中でページが読み込み直されたら、何が起きたか知らせる（作り終われば出ない）', async ({ page }) => {
  await page.goto('/veo/index.html');
  await expect(page.locator('#crash')).toBeHidden();
  await page.setInputFiles('#file', [clip('clip-a.mp4', 'a_12分.mp4')]);
  await exportVideo(page);
  await page.reload();
  await expect(page.locator('#crash')).toBeHidden(); // ちゃんと作り終わった
  // 作っている途中で読み込み直された（iPhoneのメモリ不足と同じ状態）
  await page.evaluate(() => sessionStorage.setItem('veo-busy', '1'));
  await page.reload();
  await expect(page.locator('#crash')).toBeVisible();
  await expect(page.locator('#crash')).toContainText('ほかのアプリやSafariのタブを閉じて');
  await page.click('#crashok');
  await expect(page.locator('#crash')).toBeHidden();
  await page.reload();
  await expect(page.locator('#crash')).toBeHidden(); // 1回だけ
});

test('書き出したMP4は、箱の並びと大きさが正しい（できた部分から順に手放す書き出し方）', async ({ page }) => {
  await page.goto('/veo/index.html');
  await page.setInputFiles('#file', [clip('hd1080.mp4', 'a_12分.mp4'), clip('clip-b.mp4', 'b_30分.mp4')]);
  await expect(page.locator('#list .it')).toHaveCount(2);
  await page.click('#q button[data-q="1080"]');
  await exportVideo(page);
  const boxes = await page.evaluate(async () => {
    const d = new Uint8Array(await (await fetch(document.getElementById('ov').src)).arrayBuffer()), v = new DataView(d.buffer), out = [];
    for (let i = 0; i < d.length;) { let sz = v.getUint32(i); const t = String.fromCharCode(...d.subarray(i + 4, i + 8)); if (sz === 1) sz = Number(v.getBigUint64(i + 8)); if (!sz) break; out.push(t); i += sz; if (i === d.length) out.push('END'); }
    return out;
  });
  expect(boxes).toEqual(['ftyp', 'mdat', 'moov', 'END']); // mdat の大きさが正しく書き直され、最後までぴったり読める
});

test('作った動画は保存領域（OPFS）に直接書き出す。使えない端末では少しずつ手放す書き出し方になる', async ({ page }) => {
  await page.goto('/veo/index.html');
  await page.setInputFiles('#file', [clip('hd1080.mp4', 'a_12分.mp4'), clip('clip-b.mp4', 'b_30分.mp4')]);
  await expect(page.locator('#list .it')).toHaveCount(2);
  await page.click('#q button[data-q="1080"]');
  let r = await exportVideo(page);
  expect(await page.evaluate(() => document.body.dataset.out)).toBe('opfs');
  expect([r.w, r.h]).toEqual([1920, 1080]);
  const opfs = await page.evaluate(async () => { const d = await (await navigator.storage.getDirectory()).getDirectoryHandle('veo-out'); let n = 0; for await (const _ of d.keys()) n++; return n; });
  expect(opfs).toBe(1);
  // 保存できる（中身はMP4）
  const dl = page.waitForEvent('download');
  await page.click('#save');
  const saved = fs.readFileSync(await (await dl).path());
  expect(saved.slice(4, 8).toString()).toBe('ftyp');
  // 保存領域が使えない端末 → 少しずつ手放す方式でも作れる
  await page.evaluate(() => { FileSystemFileHandle.prototype.createWritable = undefined; });
  r = await exportVideo(page);
  expect(await page.evaluate(() => document.body.dataset.out)).toBe('blob');
  expect([r.w, r.h]).toEqual([1920, 1080]);
  // 次の動画へ → 保存領域のファイルも消える
  page.removeAllListeners('dialog');
  page.on('dialog', (d) => d.accept());
  await page.click('#reset');
  await expect.poll(() => page.evaluate(async () => { try { await (await navigator.storage.getDirectory()).getDirectoryHandle('veo-out'); return 'ある'; } catch (e) { return 'ない'; } })).toBe('ない');
});

test('「回転して表示する」印のある動画（iPhoneの縦撮り・画面収録など）も正しい向きで描き、書き出しは横長のまま', async ({ page }) => {
  // rotated.mp4：640x360 の映像に「90度回して表示」の印。正しく見ると縦長（360x640）
  await page.goto('/veo/index.html');
  await page.setInputFiles('#file', [clip('rotated.mp4', 'a_12分.mp4')]);
  await expect(page.locator('#list .it')).toHaveCount(1);
  await page.locator('#list .it select[data-a=type]').selectOption('kick1');
  const r = await exportVideo(page);
  expect(r.mode).toBe('fast');
  expect([r.w, r.h]).toEqual([1280, 720]); // 横長のまま（縦長のクリップは黒い帯つきで真ん中）
  // 書き出した動画の真ん中（スコアボード・字幕のない所）が、ブラウザが正しい向きで表示した元動画と同じ絵か。逆向きに回した絵とも比べる
  const r2 = await page.evaluate(async () => {
    const grab = async (src, t, sx, sy, sw, sh) => {
      const v = document.createElement('video'); v.muted = true; v.src = src; await new Promise((r) => { v.onloadeddata = r; });
      v.currentTime = t; await new Promise((r) => { v.onseeked = r; });
      const c = document.createElement('canvas'); c.width = 12; c.height = 16; const x = c.getContext('2d');
      x.drawImage(v, sx, sy, sw, sh, 0, 0, 12, 16); return x.getImageData(0, 0, 12, 16).data;
    };
    const src = URL.createObjectURL(await (await fetch('/tests/fixtures/veo/rotated.mp4')).blob());
    // 元動画（正しい向きで 360x640）の縦 25%〜65%、書き出し（1280x720 の真ん中 405x720）の同じ所
    const a = await grab(src, 1.2, 0, 160, 360, 256), w = 720 * 360 / 640, b = await grab(document.getElementById('ov').src, 1.2, (1280 - w) / 2, 180, w, 288);
    const d = (p, q) => { let s = 0; for (let i = 0; i < p.length; i += 4) s += Math.abs(p[i] - q[i]) + Math.abs(p[i + 1] - q[i + 1]) + Math.abs(p[i + 2] - q[i + 2]); return s / (p.length / 4); };
    const flip = new Uint8ClampedArray(b.length); for (let i = 0; i < b.length; i += 4) { const j = b.length - 4 - i; flip[i] = b[j]; flip[i + 1] = b[j + 1]; flip[i + 2] = b[j + 2]; flip[i + 3] = 255; }
    return { ok: d(a, b), wrong: d(a, flip) };
  });
  expect(r2.ok).toBeLessThan(r2.wrong * 0.6); // 正しい向きのほうがはっきり近い
});

test('縦長のときでも字幕が横からはみ出さない（長い字幕は小さくする）', async ({ page }) => {
  await page.goto('/veo/index.html');
  await page.setInputFiles('#file', [clip('clip-a.mp4', 'a_12分.mp4')]);
  const first = page.locator('#list .it').first();
  await first.locator('summary').click();
  await first.locator('[data-a=text]').fill('とても長い字幕のテストです。横からはみ出さないように小さくなります');
  const r = await exportVideo(page);
  // 一番右の列（字幕の高さ）に字幕の色（マゼンタ）が出ていない＝はみ出していない
  const edge = await page.evaluate(async () => {
    const v = document.getElementById('ov'); v.currentTime = 1; await new Promise((r) => { v.onseeked = r; });
    const c = document.createElement('canvas'); c.width = v.videoWidth; c.height = v.videoHeight; const x = c.getContext('2d'); x.drawImage(v, 0, 0);
    const d = x.getImageData(c.width - 3, Math.round(c.height * 0.85), 3, Math.round(c.height * 0.1)).data; let mag = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i] > 180 && d[i + 2] > 180 && d[i + 1] < 120) mag++;
    return mag;
  });
  expect(edge).toBe(0);
});

test('iPhoneの画面収録（縦長で記録・回転の印・左右に黒い帯）：正しい向きで、黒い帯を切って16:9いっぱいに入る', async ({ page }) => {
  // screenrec.mp4：clip-b（16:9）の左右に黒い帯をつけ（780x360）、縦長（360x780）で記録して「90度回して表示」の印をつけたもの（持ち主の画面収録と同じ作り）
  await page.goto('/veo/index.html');
  await page.setInputFiles('#file', [clip('screenrec.mp4', 'ScreenRecording_12分.mov')]);
  await expect(page.locator('#list .it')).toHaveCount(1);
  await page.locator('#list .it .minin').fill('');
  await page.locator('#list .it .minin').dispatchEvent('change');
  const r = await exportVideo(page);
  expect(r.mode).toBe('fast');
  expect([r.w, r.h]).toEqual([1280, 720]); // 16:9
  const cmp = await page.evaluate(async () => {
    const grab = async (src, t) => {
      const v = document.createElement('video'); v.muted = true; v.src = src; await new Promise((r) => { v.onloadeddata = r; });
      v.currentTime = t; await new Promise((r) => { v.onseeked = r; });
      const c = document.createElement('canvas'); c.width = 32; c.height = 18; const x = c.getContext('2d');
      x.drawImage(v, 0, v.videoHeight * 0.25, v.videoWidth, v.videoHeight * 0.5, 0, 4.5, 32, 9); // 真ん中の帯（字幕・スコアボードを避ける）
      return x.getImageData(0, 4, 32, 10).data;
    };
    const ref = await grab(URL.createObjectURL(await (await fetch('/tests/fixtures/veo/clip-b.mp4')).blob()), 1.2);
    const out = await grab(document.getElementById('ov').src, 1.2);
    const d = (p, q) => { let s = 0; for (let i = 0; i < p.length; i += 4) s += Math.abs(p[i] - q[i]) + Math.abs(p[i + 1] - q[i + 1]) + Math.abs(p[i + 2] - q[i + 2]); return s / (p.length / 4); };
    const flip = new Uint8ClampedArray(out.length); for (let i = 0; i < out.length; i += 4) { const j = out.length - 4 - i; flip[i] = out[j]; flip[i + 1] = out[j + 1]; flip[i + 2] = out[j + 2]; flip[i + 3] = 255; }
    // 左右の端が黒くないか（帯が切れて、映像が横いっぱい）
    const v = document.getElementById('ov'); v.currentTime = 1.2; await new Promise((r) => { v.onseeked = r; });
    const c = document.createElement('canvas'); c.width = v.videoWidth; c.height = v.videoHeight; const x = c.getContext('2d'); x.drawImage(v, 0, 0);
    const lum = (px, py) => { const p = x.getImageData(px, py, 1, 1).data; return p[0] * .299 + p[1] * .587 + p[2] * .114; };
    return { ok: d(ref, out), wrong: d(ref, flip), left: lum(4, 360), right: lum(1275, 360) };
  });
  expect(cmp.ok).toBeLessThan(cmp.wrong * 0.5); // 正しい向き
  expect(cmp.ok).toBeLessThan(60); // 帯が切れて元の16:9の絵と同じ並び
  expect(cmp.left).toBeGreaterThan(40); // 左右の端まで映像
  expect(cmp.right).toBeGreaterThan(40);
});

test('黒い余白のないクリップは切らない（ふつうのVeoのクリップはそのまま）', async ({ page }) => {
  await page.goto('/veo/index.html');
  await page.setInputFiles('#file', [clip('hd1080.mp4', 'a_12分.mp4')]);
  await expect(page.locator('#list .it')).toHaveCount(1);
  const r = await exportVideo(page);
  expect([r.w, r.h]).toEqual([1280, 720]);
});
