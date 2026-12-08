// Veo ハイライト編集(veo/): 画面崩れのチェック
// いろいろな状態・画面幅・ダークモードで、はみ出し・重なり・文字のつぶれ（1文字ずつ縦に並ぶ）がないかを機械的に調べる
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');

// 「必ず入れるシーン（前半開始・試合終了）が入っていません」の確認には「はい」と答える（このファイルのテストは、その確認が目的ではないため）
const acceptMust = (page) => page.on('dialog', (d) => { if (d.message().includes('必ず入れるシーン')) d.accept(); });


const F = (n) => fs.readFileSync(path.join(__dirname, 'fixtures/veo', n));
const file = (f, name) => ({ name, mimeType: 'video/mp4', buffer: F(f) });

// 崩れの一覧を返す（なければ空）
async function problems(page) {
  return page.evaluate(() => {
    const out = [];
    const vis = (el) => !el.closest('[hidden]') && getComputedStyle(el).display !== 'none' && getComputedStyle(el).visibility !== 'hidden';
    const name = (el) => `${el.tagName.toLowerCase()}${el.id ? '#' + el.id : ''}${el.className && typeof el.className === 'string' ? '.' + el.className.trim().replace(/\s+/g, '.') : ''}`;
    const vw = document.documentElement.clientWidth;
    if (document.documentElement.scrollWidth > vw + 1) out.push(`ページが横にはみ出す（${document.documentElement.scrollWidth}px > ${vw}px）`);
    for (const el of document.querySelectorAll('main *, header *')) {
      if (!vis(el)) continue;
      const b = el.getBoundingClientRect();
      const text = [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent.trim()).join('');
      // 文字があるのに幅がほぼない・細すぎる（今回の崩れ：幅0の箱から文字が1文字ずつはみ出していた）
      if (text.length >= 3 && b.width < 40 && b.height > 60) out.push(`文字がつぶれている: ${name(el)} 「${text.slice(0, 12)}」 幅${Math.round(b.width)}px`);
      if (!b.width) continue;
      const card = el.closest('.card, header');
      if (card) {
        const c = card.getBoundingClientRect();
        if (b.right > c.right + 1 || b.left < c.left - 1) out.push(`カードからはみ出し: ${name(el)}`);
      }
    }
    // 数字の入力欄が縮んで数字が切れていないか
    for (const el of document.querySelectorAll('#list .scin, #list .minin, #list .gsin')) if (vis(el) && el.getBoundingClientRect().width < 44) out.push(`入力欄が縮んでいる: ${name(el)} 幅${Math.round(el.getBoundingClientRect().width)}px`);
    // クリップ・つなぐ動画の行：中身は行の幅いっぱいに並ぶはず
    for (const it of document.querySelectorAll('#list .it, #jlist .jit')) {
      if (!vis(it)) continue;
      const w = it.getBoundingClientRect().width;
      const kids = it.classList.contains('it') ? [...it.children] : [...it.children].filter((k) => !k.classList.contains('bar'));
      for (const k of kids) if (vis(k) && k.getBoundingClientRect().width < (it.classList.contains('it') ? w * 0.9 : 60)) out.push(`行の中身が細い: ${name(it)} > ${name(k)}（${Math.round(k.getBoundingClientRect().width)}px / ${Math.round(w)}px）`);
    }
    // 並んだもの同士の重なり
    for (const par of document.querySelectorAll('.it .main, .it .mrow, .jit, .row, .adj, .two, .act, header')) {
      if (!vis(par)) continue;
      const kids = [...par.children].filter((k) => vis(k) && k.getBoundingClientRect().width);
      for (let i = 0; i < kids.length; i++) for (let j = i + 1; j < kids.length; j++) {
        const a = kids[i].getBoundingClientRect(), b = kids[j].getBoundingClientRect();
        if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 2 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 2) out.push(`重なり: ${name(kids[i])} と ${name(kids[j])}`);
      }
    }
    return [...new Set(out)];
  });
}

test.beforeEach(({ page }) => acceptMust(page));

for (const [width, scheme] of [[320, 'light'], [390, 'dark'], [768, 'light']]) {
  test(`画面崩れがない（${width}px・${scheme === 'dark' ? 'ダーク' : 'ライト'}）`, async ({ browser }) => {
    test.setTimeout(90_000);
    const page = await browser.newPage({ viewport: { width, height: 800 }, colorScheme: scheme, locale: 'ja-JP' });
    acceptMust(page);
    await page.goto('/veo/index.html');
    expect(await problems(page), '最初の画面').toEqual([]);

    await page.fill('#L', '文教大学サッカー部');
    await page.fill('#R', '西武文理大学サッカー部');
    await page.setInputFiles('#LLf', { name: 'e.png', mimeType: 'image/png', buffer: F('emblem-faint.png') });
    await expect(page.locator('#LRm')).toBeVisible();
    await page.setInputFiles('#file', [
      file('clip-a.mp4', 'Screen Recording 2026-11-29 13-39-24_1.mov'), file('clip-b.mp4', 'b_30分.mp4'),
      file('a44k.mp4', 'c_44分.mp4'), file('noaudio60.mp4', 'd_88分.mp4'), file('long.mp4', 'match.mp4'),
      file('clip-a.mp4', 'e_60分.mp4'), file('clip-b.mp4', 'f_70分.mp4'),
    ]);
    await expect(page.locator('#list .it')).toHaveCount(7);
    // 種類を全部そろえる（チャンス・ピンチ・得点・失点・前半開始・後半開始・試合終了）
    const set = (name, t) => page.locator('#list .it', { hasText: name }).locator('select[data-a=type]').selectOption(t);
    await set('Screen Recording', 'kick1');
    await set('b_30分', 'goal');
    await set('c_44分', 'concede');
    await set('d_88分', 'end');
    await set('e_60分', 'kick2');
    await set('f_70分', 'pinch');
    await page.locator('#list .it', { hasText: 'b_30分' }).locator('[data-a=scorer]').fill('4年　立沢太郎（浦和南高等学校サッカー部）');
    expect(await problems(page), 'クリップ全種類').toEqual([]);
    await page.evaluate(() => document.querySelectorAll('#list details.more').forEach((d) => { d.open = true; }));
    expect(await problems(page), '「字幕・長さ・順番を変える」を開いた').toEqual([]);

    await page.locator('#list .it', { hasText: 'match.mp4' }).locator('button[data-a=del]').click();
    await page.click('#q button[data-q="1080"]');
    await page.click('#exp');
    await expect(page.locator('#ps')).toContainText(/%|準備|読み込み/);
    expect(await problems(page), '作っている途中').toEqual([]);
    await expect(page.locator('#ps')).toContainText(/完成|失敗/, { timeout: 60_000 });

    await page.setInputFiles('#jfileB', file('clip-b.mp4', 'とても長いファイル名のオープニング動画_2026-11-29_最終版.mp4'));
    await page.setInputFiles('#jfileA', file('clip-a.mp4', 'interview.mp4'));
    await expect(page.locator('#jlist .jit')).toHaveCount(3);
    await page.click('#jexp');
    await expect(page.locator('#jps')).toContainText(/完成|失敗/, { timeout: 60_000 });
    expect(await problems(page), '完成後・⑤').toEqual([]);

    await page.goto('/veo/guide.html');
    expect(await problems(page), '使い方ページ').toEqual([]);
    await page.close();
  });
}
