// Veo取込（veo/veo-import.js）とアプリのZIP読み込みを、本物のVeoと同じ形のデータでくわしく確かめる
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');

// 「必ず入れるシーン（前半開始・試合終了）が入っていません」の確認には「はい」と答える（このファイルのテストは、その確認が目的ではないため）
const acceptMust = (page) => page.on('dialog', (d) => { if (d.message().includes('必ず入れるシーン')) d.accept(); });

const zlib = require('zlib');

const FX = (n) => fs.readFileSync(path.join(__dirname, 'fixtures/veo', n));
const SLUG = '20261122-recording-2a09-vdc6b219';

// 本物のVeoの /highlights/ と同じ形（持ち主の「Veo調べ」の結果をもとに作った）
function realHighlight({ id, start, duration = 25, type = 'shot_on_goal', file = 'clip-a.mp4', mp4 = true, render = 'standard' }) {
  return {
    created: '2026-11-22T20:22:53.872314+01:00', duration, id, start, type, ai_resolution: 1, annotations: null,
    camera_directions: null, comment: null, has_camera_directions: null, involved_players: [], is_ai_generated: true,
    modified: '2026-11-22T20:23:50.937999+01:00', permissions: {}, should_render: true, tags: [],
    videos: [{
      availability: 'available', height: 1080, identifier: id + '-v', mime_type: mp4 ? 'video/mp4' : 'application/x-mpegURL', render_type: render,
      thumbnail: `https://veo-content-ii.s3.eu-west-1.amazonaws.com/x/highlight-v2/${id}/thumbnail-854x480.jpg`,
      url: `https://c.veocdn.com/2a09783e/highlight-v2/${id}_1795375382.708757/video.mp4?x-correlation-id=c&Expires=1&Signature=sig&Key-Pair-Id=k&Hash-Algorithm=SHA256&f=${file}`,
    }],
  };
}

async function codes(page) {
  await page.goto('/veo/veo-import.html');
  await expect(page.locator('#st')).toHaveText('準備できました。');
  const long = decodeURIComponent((await page.evaluate(() => window.__veoImportCode)).slice('javascript:'.length));
  return { long };
}

// 偽のVeo。highlights は配列か {results:[…]}、status でログイン切れなど、cdn でCDNの返事を変えられる
async function fakeVeo(page, { title = 'TRMvs 駿河台大学 前半', highlights, hlStatus = 200, matchStatus = 200, cdn = () => 200, cors = true } = {}) {
  const seen = [];
  await page.route(`**/matches/${SLUG}/`, (r) => r.fulfill({ contentType: 'text/html; charset=utf-8', body: `<!doctype html><html><head><meta charset="utf-8"><title>Veo | ${title}</title><style>button{width:100%;height:200px}label{display:block}input{width:300px}*{font-size:30px}</style></head><body><h1>試合</h1></body></html>` }));
  await page.route(`**/api/app/matches/${SLUG}/`, (r) => r.fulfill({ status: matchStatus, json: { id: '2a09', slug: SLUG, title } }));
  await page.route(`**/api/app/matches/${SLUG}/highlights/`, (r) => r.fulfill({ status: hlStatus, json: hlStatus === 200 ? highlights : { detail: 'Authentication credentials were not provided.' } }));
  await page.route('https://veo-content-ii.s3.eu-west-1.amazonaws.com/**', (r) => r.fulfill({ status: 200, contentType: 'image/png', body: FX('emblem-faint.png') }));
  await page.route('https://c.veocdn.com/**', (r) => {
    const u = new URL(r.request().url()), f = u.searchParams.get('f'), st = cdn(f, seen.length);
    seen.push(f);
    const h = cors ? { 'Access-Control-Allow-Origin': '*' } : {};
    if (st !== 200) return r.fulfill({ status: st, headers: h, body: 'denied' });
    r.fulfill({ status: 200, headers: { ...h, 'Content-Type': 'video/mp4' }, body: FX(f) });
  });
  await page.goto(`/matches/${SLUG}/`);
  return seen;
}

// ZIPを中身まで調べる（ファイル名・無圧縮・CRC・中身が元の動画と同じか）
function readZip(buf) {
  const eocd = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  const n = buf.readUInt16LE(eocd + 10), cdOff = buf.readUInt32LE(eocd + 16);
  const out = [];
  for (let i = 0, p = cdOff; i < n; i++) {
    expect(buf.readUInt32LE(p)).toBe(0x02014b50);
    const flags = buf.readUInt16LE(p + 8), method = buf.readUInt16LE(p + 10), crc = buf.readUInt32LE(p + 16), size = buf.readUInt32LE(p + 20);
    const nl = buf.readUInt16LE(p + 28), lo = buf.readUInt32LE(p + 42), name = buf.slice(p + 46, p + 46 + nl).toString('utf8');
    expect(buf.readUInt32LE(lo)).toBe(0x04034b50);
    const start = lo + 30 + buf.readUInt16LE(lo + 26) + buf.readUInt16LE(lo + 28), data = buf.slice(start, start + size);
    out.push({ name, flags, method, crc, size, data, crcOk: zlib.crc32(data) === crc });
    p += 46 + nl + buf.readUInt16LE(p + 30) + buf.readUInt16LE(p + 32);
  }
  return out;
}

async function saveZip(page, ov) {
  const dl = page.waitForEvent('download');
  await ov.locator('button[data-x=go]').click();
  const d = await dl;
  const p = test.info().outputPath('z.zip');
  await d.saveAs(p);
  return { name: d.suggestedFilename(), buf: fs.readFileSync(p) };
}

test.beforeEach(({ page }) => acceptMust(page));

test('本物のVeoと同じ形のデータ：一覧の順番・何分・種類・サムネイル', async ({ page }) => {
  const { long } = await codes(page);
  await fakeVeo(page, { highlights: [
    realHighlight({ id: 'c', start: 60, type: 'corner' }),
    realHighlight({ id: 'a', start: 0, type: 'kick_off' }),
    realHighlight({ id: 'b', start: 59, type: 'goal' }),
    realHighlight({ id: 'd', start: 2169, type: 'shot_on_goal' }),
    realHighlight({ id: 'e', start: 300, type: 'something_new' }),
    realHighlight({ id: 'hls', start: 400, mp4: false }), // mp4でない動画しかないクリップは出さない
  ] });
  await page.evaluate(long);
  const ov = page.locator('#veo-import-overlay');
  await expect(ov.locator('label.it .t')).toHaveText(['1分 キックオフ', '1分 ゴール', '2分 CK', '6分 something new', '37分 シュート']);
  await expect(ov.locator('label.it .m')).toHaveText(['録画の0:00・25秒', '録画の0:59・25秒', '録画の1:00・25秒', '録画の5:00・25秒', '録画の36:09・25秒']);
  await expect(ov.locator('.sub').first()).toHaveText('TRMvs 駿河台大学 前半：クリップ5本。アプリに入れるクリップを選んでください。');
  await expect(ov).toContainText('前半として計算');
  await expect(ov.locator('label.it img').first()).toHaveAttribute('src', /thumbnail-854x480\.jpg$/);
  await expect(ov.locator('button[data-x=go]')).toHaveText('選んだ5本をまとめて保存');
  // 全部はずす → 押せない、全部えらぶ → 戻る
  await ov.locator('button[data-x=none]').click();
  await expect(ov.locator('button[data-x=go]')).toBeDisabled();
  await expect(ov.locator('button[data-x=go]')).toHaveText('クリップを選んでください');
  await ov.locator('button[data-x=all]').click();
  await expect(ov.locator('button[data-x=go]')).toHaveText('選んだ5本をまとめて保存');
});

test('後半：45分を足す（録画の0秒 → 46分）。{results: […]} の形でも読める', async ({ page }) => {
  const { long } = await codes(page);
  await fakeVeo(page, { title: 'TRMvs 駿河台大学 後半', highlights: { results: [realHighlight({ id: 'a', start: 0 }), realHighlight({ id: 'b', start: 2700 })] } });
  await page.evaluate(long);
  const ov = page.locator('#veo-import-overlay');
  await expect(ov.locator('label.it .t')).toHaveText(['46分 シュート', '91分 シュート']);
  await expect(ov).toContainText('後半なので45分を足しています');
});

test('ZIPが正しい：無圧縮・UTF-8の名前・CRCと中身が元の動画と同じ・名前がぶつからない', async ({ page }) => {
  const { long } = await codes(page);
  const seen = await fakeVeo(page, { highlights: [
    realHighlight({ id: 'a', start: 300, type: 'shot_on_goal', file: 'clip-a.mp4' }),
    realHighlight({ id: 'b', start: 310, type: 'shot_on_goal', file: 'clip-b.mp4' }), // 同じ6分・シュート
    realHighlight({ id: 'c', start: 320, type: 'shot_on_goal', file: 'a44k.mp4' }),  // もう1本
    realHighlight({ id: 'd', start: 1000, type: 'goal', file: 'noaudio60.mp4' }),
  ] });
  await page.evaluate(long);
  const ov = page.locator('#veo-import-overlay');
  await expect(ov.locator('label.it')).toHaveCount(4);
  const z = await saveZip(page, ov);
  expect(z.name).toBe(`Veo_${SLUG}.zip`);
  const all = readZip(z.buf);
  expect(all[0].name).toBe('veo_match.txt'); // 試合名のメモ
  expect(JSON.parse(all[0].data.toString('utf8'))).toEqual({ title: 'TRMvs 駿河台大学 前半', slug: SLUG });
  const files = all.filter((f) => f.name.endsWith('.mp4'));
  expect(files.map((f) => f.name)).toEqual(['veo_前半_06分_シュート.mp4', 'veo_前半_06分_シュート_2.mp4', 'veo_前半_06分_シュート_3.mp4', 'veo_前半_17分_ゴール.mp4']);
  for (const f of files) {
    expect(f.method).toBe(0); // 無圧縮
    expect(f.flags & 0x0800).toBe(0x0800); // 名前はUTF-8
    expect(f.crcOk).toBe(true);
  }
  expect(files.map((f) => f.size)).toEqual(['clip-a.mp4', 'clip-b.mp4', 'a44k.mp4', 'noaudio60.mp4'].map((n) => FX(n).length));
  expect(Buffer.compare(files[1].data, FX('clip-b.mp4'))).toBe(0);
  expect(seen).toEqual(['clip-a.mp4', 'clip-b.mp4', 'a44k.mp4', 'noaudio60.mp4']); // 1本ずつ順番に取りにいく
  await expect(ov).toContainText('4本をZIPにしました');
  await expect(ov).toContainText(`Veo_${SLUG}.zip`);
  // もう一度保存できる
  const again = page.waitForEvent('download');
  await ov.locator('button[data-x=again]').click();
  expect((await again).suggestedFilename()).toBe(`Veo_${SLUG}.zip`);
});

test('アプリ：Veo取込のZIPとふつうの動画を一緒に選んでも、全部入って何分・種類が正しい', async ({ page }) => {
  const { long } = await codes(page);
  await fakeVeo(page, { highlights: [
    realHighlight({ id: 'a', start: 300, type: 'shot_on_goal', file: 'clip-a.mp4' }),
    realHighlight({ id: 'b', start: 310, type: 'shot_on_goal', file: 'clip-b.mp4' }),
    realHighlight({ id: 'd', start: 1000, type: 'goal', file: 'a44k.mp4' }),
  ] });
  await page.evaluate(long);
  const z = await saveZip(page, page.locator('#veo-import-overlay'));
  await page.goto('/veo/index.html');
  await page.setInputFiles('#file', [
    { name: `Veo_${SLUG}.zip`, mimeType: 'application/zip', buffer: z.buf },
    { name: 'my_30分.mp4', mimeType: 'video/mp4', buffer: FX('clip-b.mp4') },
  ]);
  await expect(page.locator('#list .it')).toHaveCount(4);
  const mins = await page.locator('#list .minin').evaluateAll((els) => els.map((e) => e.value));
  expect(mins).toEqual(['6', '6', '17', '30']); // 「06分」は「6」として入る・何分の順に並ぶ
  const types = await page.locator('#list .it select[data-a=type]').evaluateAll((els) => els.map((e) => e.value));
  expect(types).toEqual(['chance', 'chance', 'goal', 'chance']);
  // 長さも読めている（ZIPの中の動画をそのまま使えている）
  await expect(page.locator('#cnt')).toHaveText('4本 ・ 合計0:12');
  const r = await page.evaluate(async () => { document.getElementById('exp').click(); return true; });
  expect(r).toBe(true);
  await expect(page.locator('#ps')).toContainText(/完成|失敗/, { timeout: 60_000 });
  await expect(page.locator('#ps')).toContainText('完成');
  await expect(page.locator('#chap')).toHaveValue('0:00 6分 チャンス\n0:04 6分 チャンス\n0:07 17分 ゴール\n0:09 30分 チャンス');
});

test('アプリ：圧縮されたZIP・動画が入っていないZIP・壊れたZIPは、わかる言葉で教える', async ({ page }) => {
  await page.goto('/veo/index.html');
  // 圧縮（deflate）されたZIPを作る
  const data = FX('clip-a.mp4'), comp = zlib.deflateRawSync(data), nm = Buffer.from('x_5分.mp4');
  const lh = Buffer.alloc(30); lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(0x0800, 6); lh.writeUInt16LE(8, 8); lh.writeUInt32LE(zlib.crc32(data), 14); lh.writeUInt32LE(comp.length, 18); lh.writeUInt32LE(data.length, 22); lh.writeUInt16LE(nm.length, 26);
  const ch = Buffer.alloc(46); ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(20, 4); ch.writeUInt16LE(20, 6); ch.writeUInt16LE(0x0800, 8); ch.writeUInt16LE(8, 10); ch.writeUInt32LE(zlib.crc32(data), 16); ch.writeUInt32LE(comp.length, 20); ch.writeUInt32LE(data.length, 24); ch.writeUInt16LE(nm.length, 28);
  const eo = Buffer.alloc(22); eo.writeUInt32LE(0x06054b50, 0); eo.writeUInt16LE(1, 8); eo.writeUInt16LE(1, 10); eo.writeUInt32LE(46 + nm.length, 12); eo.writeUInt32LE(30 + nm.length + comp.length, 16);
  const deflated = Buffer.concat([lh, nm, comp, ch, nm, eo]);
  await page.setInputFiles('#file', { name: 'a.zip', mimeType: 'application/zip', buffer: deflated });
  await expect(page.locator('#toast')).toContainText('a.zip：圧縮されたZIPは読めません');
  await expect(page.locator('#list .it')).toHaveCount(0);
  // 動画が入っていないZIP（空のZIP）
  const empty = Buffer.alloc(22); empty.writeUInt32LE(0x06054b50, 0);
  await page.setInputFiles('#file', { name: 'b.zip', mimeType: 'application/zip', buffer: empty });
  await expect(page.locator('#toast')).toHaveText('b.zip：中に動画がありませんでした');
  // ZIPではないもの
  await page.setInputFiles('#file', { name: 'c.zip', mimeType: 'application/zip', buffer: Buffer.from('this is not a zip') });
  await expect(page.locator('#toast')).toHaveText('c.zip：ZIPを読めませんでした');
  await expect(page.locator('#list .it')).toHaveCount(0);
});

test('うまくいかないとき：ログインしていない・クリップ0本・途中の1本だけ取れない・途中でやめる', async ({ page }) => {
  const { long } = await codes(page);
  const ov = page.locator('#veo-import-overlay');
  // ログインしていない（401）
  await fakeVeo(page, { highlights: [], hlStatus: 401, matchStatus: 401 });
  await page.evaluate(long);
  await expect(ov.locator('.err')).toHaveText('クリップの一覧を読めませんでした（401）。Veoにログインしているか確かめてください。');
  await ov.locator('button[data-x=close]').click();
  await expect(ov).toHaveCount(0);
  // クリップ0本
  await page.unrouteAll();
  await fakeVeo(page, { highlights: [] });
  await page.evaluate(long);
  await expect(ov.locator('.err')).toHaveText('この試合にはクリップ（ハイライト）がありません。');
  // 2本目だけ取れない（403）→ 1本ずつのリンクに切り替わり、全部のリンクが出る
  await page.unrouteAll();
  const seen = await fakeVeo(page, { highlights: [realHighlight({ id: 'a', start: 10 }), realHighlight({ id: 'b', start: 70, file: 'clip-b.mp4' }), realHighlight({ id: 'c', start: 130 })], cdn: (f, i) => (i === 1 ? 403 : 200) });
  await page.evaluate(long);
  await ov.locator('button[data-x=go]').click();
  await expect(ov.locator('.err')).toContainText('HTTP 403');
  await expect(ov.locator('.list a')).toHaveText(['1分 シュート（25秒）', '2分 シュート（25秒）', '3分 シュート（25秒）']);
  await expect(ov.locator('.list a').first()).toHaveAttribute('href', /Signature=sig/); // リンクは本物のURL（伏せない）
  expect(seen.length).toBe(2); // 失敗したところで止まる
  // CORS で止められた：ページからは「読み込みに失敗（TypeError: Failed to fetch）」に見えるので、それと同じ状態を作る
  // （Playwright の偽サーバーではCORSの止め方をそのまま再現できないため）
  await page.unrouteAll();
  await fakeVeo(page, { highlights: [realHighlight({ id: 'a', start: 10 })] });
  await page.route('https://c.veocdn.com/**', (r) => r.abort('failed'));
  await page.evaluate(long);
  await ov.locator('button[data-x=go]').click();
  await expect(ov.locator('.err')).toContainText('まとめて取ってこられませんでした');
  await expect(ov.locator('.list a')).toHaveCount(1);
  // 途中でやめる
  await page.unrouteAll();
  let release;
  const gate = new Promise((r) => { release = r; });
  await fakeVeo(page, { highlights: [realHighlight({ id: 'a', start: 10 }), realHighlight({ id: 'b', start: 70 })] });
  await page.route('https://c.veocdn.com/**', async (r) => { await gate; r.fulfill({ status: 200, headers: { 'Access-Control-Allow-Origin': '*' }, body: FX('clip-a.mp4') }); });
  await page.evaluate(long);
  await ov.locator('button[data-x=go]').click();
  await expect(ov).toContainText('1/2本目を取得中');
  let downloaded = false;
  page.on('download', () => { downloaded = true; });
  await ov.locator('button[data-x=close]').click(); // やめる
  await expect(ov).toHaveCount(0);
  release();
  await page.waitForTimeout(800);
  expect(downloaded).toBe(false); // やめたら保存しない
});

test('「短いコード」で登録しても動く／設定ページが崩れない／長いコードの大きさ', async ({ page }) => {
  await page.goto('/veo/veo-import.html');
  await expect(page.locator('#st')).toHaveText('準備できました。');
  const long = await page.evaluate(() => window.__veoImportCode);
  expect(long.length).toBeLessThan(30000); // ブックマークに入る大きさ
  // 設定ページ：スマホ幅で横にはみ出さない
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  // 短いコード：veo-import.js をこのサイトから読み込んで動く
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.click('#copyShort');
  await expect(page.locator('#st')).toContainText('短いコードをコピーしました');
  const short = await page.evaluate(() => navigator.clipboard.readText());
  expect(short).toMatch(/^javascript:/);
  expect(short).toContain('veo-import.js');
  await fakeVeo(page, { highlights: [realHighlight({ id: 'a', start: 10 })] });
  await page.evaluate(decodeURI(short.slice('javascript:'.length)));
  await expect(page.locator('#veo-import-overlay label.it')).toHaveCount(1);
});

test('Veoのページの見た目（大きな文字・横いっぱいのボタンなど）が効いても、一覧が崩れない', async ({ page }) => {
  const { long } = await codes(page);
  await fakeVeo(page, { highlights: Array.from({ length: 12 }, (_, i) => realHighlight({ id: 'h' + i, start: i * 200 })) });
  await page.evaluate(long);
  const ov = page.locator('#veo-import-overlay');
  await expect(ov.locator('label.it')).toHaveCount(12);
  await expect(ov.locator('#many')).toBeHidden(); // 15本以下では出ない
  const go = await ov.locator('button[data-x=go]').boundingBox(), cl = await ov.locator('button[data-x=close]').boundingBox();
  expect(go.height).toBeLessThan(70);
  expect(Math.abs(go.y - cl.y)).toBeLessThan(4);
  const vp = page.viewportSize();
  expect(go.y + go.height).toBeLessThanOrEqual(vp.height); // 12本あってもボタンは画面の中（一覧はスクロール）
  const row = await ov.locator('label.it').first().boundingBox();
  expect(row.height).toBeLessThan(100);
});

test('16本以上選ぶと「何回かに分けると安心」と出る', async ({ page }) => {
  const { long } = await codes(page);
  await fakeVeo(page, { highlights: Array.from({ length: 18 }, (_, i) => realHighlight({ id: 'h' + i, start: i * 100 })) });
  await page.evaluate(long);
  const ov = page.locator('#veo-import-overlay');
  await expect(ov.locator('#many')).toBeVisible();
  for (let i = 0; i < 3; i++) await ov.locator('label.it input').nth(i).uncheck();
  await expect(ov.locator('#many')).toBeHidden(); // 15本に減らすと消える
});

test('ほかの人が使うための案内：アプリ③→使い方→登録ページ→PC用のドラッグボタン', async ({ page }) => {
  await page.goto('/veo/index.html');
  await page.click('a.vi');
  await expect(page).toHaveURL(/guide\.html#veo$/);
  await expect(page.locator('#veo h2')).toHaveText('Veoからクリップを取り込む');
  await expect(page.locator('#first')).toContainText('部のチームに参加しているアカウント');
  await page.locator('#first a', { hasText: 'Veo取込の設定ページ' }).click();
  await expect(page).toHaveURL(/veo-import\.html$/);
  await expect(page.locator('h1')).toHaveText('Veo取込の登録');
  await expect(page.locator('#st')).toHaveText('準備できました。');
  await expect(page.locator('#drag')).toHaveAttribute('href', /^javascript:/);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  // 使い方ページの「うまくいかないとき」にVeo取込のことが書いてある
  await page.goto('/veo/guide.html');
  for (const t of ['試合のページで押してください', 'クリップの一覧を読めませんでした', 'まとめて取ってこられませんでした']) await expect(page.locator('main')).toContainText(t);
});

test('試合名の「◯本目」を読み取る：一覧は「3本目 2分」、アプリでは自動で「1本目・2本目…」の3本目に入る', async ({ page }) => {
  const { long } = await codes(page);
  await fakeVeo(page, { title: 'TRM vs 駿河台大学 3本目', highlights: [realHighlight({ id: 'a', start: 70, type: 'goal' }), realHighlight({ id: 'b', start: 300, file: 'clip-b.mp4' })] });
  await page.evaluate(long);
  const ov = page.locator('#veo-import-overlay');
  await expect(ov.locator('label.it .t')).toHaveText(['3本目 2分 ゴール', '3本目 6分 シュート']); // 45分は足さない
  await expect(ov).toContainText('3本目として、その本の中の時間で計算');
  const z = await saveZip(page, ov);
  expect(readZip(z.buf).map((f) => f.name)).toEqual(['veo_match.txt', 'veo_3本目_02分_ゴール.mp4', 'veo_3本目_06分_シュート.mp4']);
  // アプリは「前半・後半」のまま → 取り込むと「1本目・2本目…」の3本に切り替わる
  await page.goto('/veo/index.html');
  await expect(page.locator('#fmt button[data-fmt=half]')).toHaveAttribute('aria-pressed', 'true');
  await page.setInputFiles('#file', { name: `Veo_${SLUG}.zip`, mimeType: 'application/zip', buffer: z.buf });
  await expect(page.locator('#list .it')).toHaveCount(2);
  await expect(page.locator('#fmt button[data-fmt=hon]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#hon')).toHaveValue('3');
  await expect(page.locator('#toast')).toHaveText('試合の形式を「1本目・2本目…」にしました', { timeout: 5000 });
  const per = await page.locator('#list .it select[data-a=p]').evaluateAll((els) => els.map((e) => e.value));
  expect(per).toEqual(['3', '3']);
  const first = page.locator('#list .it').first();
  await first.locator('summary').click();
  await expect(first.locator('[data-a=text]')).toHaveValue('3本目 2分 ゴール！');
});

test('全角の「２本目」も読める。本数が足りなければ増やす', async ({ page }) => {
  const { long } = await codes(page);
  await fakeVeo(page, { title: '練習試合 ２本目', highlights: [realHighlight({ id: 'a', start: 10 })] });
  await page.evaluate(long);
  const ov = page.locator('#veo-import-overlay');
  await expect(ov.locator('label.it .t')).toHaveText(['2本目 1分 シュート']);
  await ov.locator('button[data-x=close]').click();
  // アプリ：もう「1本目・2本目…」の2本のときに「4本目」のクリップ → 4本に増やす
  await page.goto('/veo/index.html');
  await page.click('#fmt button[data-fmt=hon]');
  await page.selectOption('#hon', '2');
  await page.setInputFiles('#file', { name: 'veo_４本目_03分_シュート.mp4', mimeType: 'video/mp4', buffer: FX('clip-a.mp4') });
  await expect(page.locator('#list .it')).toHaveCount(1);
  await expect(page.locator('#hon')).toHaveValue('4');
  await expect(page.locator('#list .it select[data-a=p]')).toHaveValue('4');
  await expect(page.locator('#list .minin')).toHaveValue('3');
  await expect(page.locator('#toast')).toHaveText('本数を4本にしました', { timeout: 5000 });
});

// ---- ZIPを2つ以上入れるとき、どのZIPが何本目かを聞いて混ざらないようにする
async function veoZip(page, long, title, highlights) {
  await page.unrouteAll();
  await fakeVeo(page, { title, highlights });
  await page.evaluate(long);
  return (await saveZip(page, page.locator('#veo-import-overlay'))).buf;
}
test('ZIPを2つまとめて選ぶと「どのZIPが何本目か」を聞き、選んだ本に分けて入る（試合名・本数・何分〜何分を出す）', async ({ page }) => {
  const { long } = await codes(page);
  // どちらの試合名にも「◯本目」がない（持ち主のときと同じ）
  const z1 = await veoZip(page, long, 'TRM vs 常磐大学 A', [realHighlight({ id: 'a', start: 540 }), realHighlight({ id: 'b', start: 900, file: 'clip-b.mp4' })]);
  const z2 = await veoZip(page, long, 'TRM vs 常磐大学 B', [realHighlight({ id: 'c', start: 120, file: 'a44k.mp4' })]);
  await page.goto('/veo/index.html');
  await page.click('#fmt button[data-fmt=hon]');
  await page.setInputFiles('#file', [{ name: 'Veo_A.zip', mimeType: 'application/zip', buffer: z1 }, { name: 'Veo_B.zip', mimeType: 'application/zip', buffer: z2 }]);
  const dlg = page.locator('#zipdlg');
  await expect(dlg).toBeVisible();
  await expect(dlg.locator('.zrow')).toHaveCount(2);
  await expect(dlg.locator('.zrow').nth(0)).toContainText('TRM vs 常磐大学 A');
  await expect(dlg.locator('.zrow').nth(0)).toContainText('2本のクリップ・10分〜16分');
  await expect(dlg.locator('.zrow').nth(1)).toContainText('1本のクリップ・3分〜3分');
  // わからないときは選んだ順に 1本目・2本目
  await expect(dlg.locator('select').nth(0)).toHaveValue('1');
  await expect(dlg.locator('select').nth(1)).toHaveValue('2');
  // B を1本目、A を2本目にして入れる
  await dlg.locator('select').nth(0).selectOption('2');
  await dlg.locator('select').nth(1).selectOption('1');
  await page.click('#zipok');
  await expect(dlg).toBeHidden();
  await expect(page.locator('#list .it')).toHaveCount(3);
  // 1本目（B）→ 2本目（A）の順に並び、どの試合から来たかが出る
  const rows = await page.locator('#list .it').evaluateAll((els) => els.map((e) => [e.querySelector('select[data-a=p]').value, e.querySelector('.src').textContent]));
  expect(rows).toEqual([['1', '2Veo：TRM vs 常磐大学 B'], ['2', '1Veo：TRM vs 常磐大学 A'], ['2', '1Veo：TRM vs 常磐大学 A']]);
  await page.click('#exp');
  await expect(page.locator('#ps')).toContainText('完成', { timeout: 60_000 });
  await expect(page.locator('#chap')).toHaveValue('0:00 1本目 3分 チャンス\n0:02 2本目 10分 チャンス\n0:06 2本目 16分 チャンス');
});

test('「やめる」でZIPは入れない／試合名で何本目かわかる1つのZIPは聞かない／前半・後半で2つとも「前半」なら2つ目は後半にする', async ({ page }) => {
  const { long } = await codes(page);
  const zA = await veoZip(page, long, 'TRMvs 駿河台大学 前半', [realHighlight({ id: 'a', start: 60 })]);
  const zB = await veoZip(page, long, 'TRMvs 駿河台大学 前半', [realHighlight({ id: 'b', start: 120 })]); // 試合名をつけ間違えた
  await page.goto('/veo/index.html');
  // 1つだけで試合名からわかる → 聞かずに入る
  await page.setInputFiles('#file', { name: 'Veo_A.zip', mimeType: 'application/zip', buffer: zA });
  await expect(page.locator('#list .it')).toHaveCount(1);
  await expect(page.locator('#zipdlg')).toBeHidden();
  // 2つ → 聞く。2つとも「前半」なので2つ目は後半を選んでおく
  await page.setInputFiles('#file', [{ name: 'Veo_A.zip', mimeType: 'application/zip', buffer: zA }, { name: 'Veo_B.zip', mimeType: 'application/zip', buffer: zB }]);
  await expect(page.locator('#zipdlg')).toBeVisible();
  await expect(page.locator('#zipdlg select').nth(0)).toHaveValue('1');
  await expect(page.locator('#zipdlg select').nth(1)).toHaveValue('2');
  await expect(page.locator('#zipdlg select').nth(0).locator('option')).toHaveText(['前半', '後半']);
  // やめる → 入らない
  await page.click('#zipno');
  await expect(page.locator('#zipdlg')).toBeHidden();
  await expect(page.locator('#toast')).toHaveText('ZIPは入れませんでした');
  await expect(page.locator('#list .it')).toHaveCount(1);
});

test('前半・後半の形式でZIPを3つ入れると「1本目・2本目…」に切り替えて聞く', async ({ page }) => {
  const { long } = await codes(page);
  const z = [];
  for (const t of ['練習 A', '練習 B', '練習 C']) z.push(await veoZip(page, long, t, [realHighlight({ id: t, start: 60 })]));
  await page.goto('/veo/index.html');
  await page.setInputFiles('#file', z.map((b, i) => ({ name: `Veo_${i}.zip`, mimeType: 'application/zip', buffer: b })));
  await expect(page.locator('#zipdlg')).toBeVisible();
  await expect(page.locator('#fmt button[data-fmt=hon]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#zipdlg select').nth(2)).toHaveValue('3');
  await page.click('#zipok');
  await expect(page.locator('#list .it')).toHaveCount(3);
  await expect(page.locator('#hon')).toHaveValue('3');
});

