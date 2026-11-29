/*
 * Veo の試合ページで、動画・クリップの情報がどこにあるかを調べるブックマークレット本体（調べる用）。
 * veo-check.html がこのファイルを読み込んで javascript: URL にする。
 * 集めた内容は画面に出すだけで、どこにも送らない。URLの中の署名・トークンなどは伏せ字にする。
 */
(function () {
  var ID = 'veo-check-overlay';
  var old = document.getElementById(ID);
  if (old) old.remove();
  var LIMIT = 12000;

  // URLの中の鍵っぽい値（署名・トークン・ポリシーなど）は伏せる
  function hide(u) {
    try {
      var x = new URL(u, location.href);
      x.searchParams.forEach(function (v, k) { if (/sig|token|key|policy|auth|expires|credential|session/i.test(k)) x.searchParams.set(k, '***'); });
      return x.href;
    } catch (e) { return String(u); }
  }
  function uniq(a) { return a.filter(function (v, i) { return v && a.indexOf(v) === i; }); }
  var isMedia = /\.(mp4|m3u8|mpd|ts|m4s|mov|webm)(\?|$)|video|clip|highlight|download|stream/i;

  var out = [];
  function add(title, lines) { out.push('## ' + title); (lines.length ? lines : ['（なし）']).forEach(function (l) { out.push(l); }); out.push(''); }

  add('ページ', [location.href.replace(/[?#].*$/, ''), document.title]);

  var vids = [];
  document.querySelectorAll('video, video source').forEach(function (v) {
    vids.push(hide(v.currentSrc || v.src || '') + (v.duration ? '  (' + Math.round(v.duration) + '秒)' : ''));
  });
  add('video タグ', uniq(vids));

  var links = [];
  document.querySelectorAll('a[href], [download]').forEach(function (a) {
    var h = a.getAttribute('href') || '';
    var t = (a.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 30);
    if (isMedia.test(h) || a.hasAttribute('download') || /download|ダウンロード/i.test(t)) links.push(t + ' → ' + hide(h));
  });
  add('ダウンロードっぽいリンク・ボタン', uniq(links).slice(0, 40));

  var res = [];
  try {
    performance.getEntriesByType('resource').forEach(function (r) {
      if (isMedia.test(r.name) || /\/api\//.test(r.name)) res.push(r.initiatorType + '  ' + hide(r.name).slice(0, 220));
    });
  } catch (e) {}
  add('ページが読み込んだ動画・API（最大60件）', uniq(res).slice(-60));

  // ページの中に置かれているデータ（Next.js などの埋め込みJSON）にクリップの手がかりがあるか
  var emb = [];
  document.querySelectorAll('script[type="application/json"], script#__NEXT_DATA__').forEach(function (s) {
    var t = s.textContent || '';
    var m = t.match(/"[^"]*(highlight|clip|video|url|download)[^"]*"\s*:/gi) || [];
    emb.push((s.id || s.type) + '  ' + t.length + '文字  キー例: ' + uniq(m).slice(0, 15).join(' '));
  });
  add('埋め込みデータ', emb);

  // 試合のID（URLの /matches/◯◯/ の部分）から、ありそうなAPIを試す（ログイン中のこのページからのみ）
  var slug = (location.pathname.match(/matches\/([^/]+)/) || [])[1] || '';
  var tries = slug ? [
    '/api/app/matches/' + slug + '/',
    '/api/app/matches/' + slug + '/highlights/',
    '/api/app/matches/' + slug + '/videos/',
    '/api/app/matches/' + slug + '/clips/'
  ] : [];

  function show() {
    var text = out.join('\n');
    if (text.length > LIMIT) text = text.slice(0, LIMIT) + '\n…（長いので省略）';
    var box = document.createElement('div');
    box.id = ID;
    box.style.cssText = 'position:fixed;inset:0;z-index:2147483647;background:rgba(0,0,0,.6);display:flex;align-items:center;justify-content:center;padding:12px;font:14px/1.5 -apple-system,system-ui,sans-serif';
    box.innerHTML = '<div style="background:#fff;color:#111;border-radius:12px;padding:14px;width:100%;max-width:640px;max-height:90vh;display:flex;flex-direction:column;gap:8px">' +
      '<b style="font-size:16px">Veoの調べ結果</b>' +
      '<span style="font-size:13px;color:#555">「コピー」を押して、Claudeに貼り付けて送ってください。URLの鍵の部分は***で伏せてあります。</span>' +
      '<textarea readonly style="flex:1;min-height:240px;font:12px/1.4 ui-monospace,monospace;border:1px solid #ccc;border-radius:8px;padding:8px"></textarea>' +
      '<div style="display:flex;gap:8px"><button data-x="copy" style="flex:1;min-height:44px;border-radius:10px;border:0;background:#7b3fe4;color:#fff;font-weight:700;font-size:16px">コピー</button>' +
      '<button data-x="close" style="min-height:44px;border-radius:10px;border:1px solid #ccc;background:#fff;padding:0 16px;font-size:16px">閉じる</button></div></div>';
    var ta = box.querySelector('textarea');
    ta.value = text;
    box.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('button');
      if (!b) return;
      if (b.dataset.x === 'close') { box.remove(); return; }
      var done = function () { b.textContent = 'コピーしました'; };
      if (navigator.clipboard) navigator.clipboard.writeText(text).then(done, function () { ta.select(); document.execCommand('copy'); done(); });
      else { ta.select(); document.execCommand('copy'); done(); }
    });
    document.body.appendChild(box);
  }

  if (!tries.length) { add('API', ['（URLに /matches/◯◯/ がないので試していません。試合のページで押してください）']); show(); return; }
  var lines = [];
  Promise.all(tries.map(function (u) {
    return fetch(u, { credentials: 'include', headers: { Accept: 'application/json' } }).then(function (r) {
      return r.text().then(function (t) {
        var keys = (t.match(/"[a-z_]*(url|video|clip|highlight|download|duration|start|end|title|tag|type)[a-z_]*"\s*:/gi) || []);
        var urls = (t.match(/https?:\/\/[^"\s]+/g) || []).filter(function (x) { return isMedia.test(x); }).map(hide);
        lines.push(u + '  →  ' + r.status + '  ' + (r.headers.get('content-type') || '') + '  ' + t.length + '文字');
        if (r.ok) {
          lines.push('  キー例: ' + uniq(keys).slice(0, 25).join(' '));
          uniq(urls).slice(0, 8).forEach(function (x) { lines.push('  動画っぽいURL: ' + x.slice(0, 220)); });
          lines.push('  先頭: ' + t.slice(0, 400).replace(/https?:\/\/[^"\s]+/g, function (x) { return hide(x); }));
        }
      });
    }).catch(function (e) { lines.push(u + '  →  エラー ' + e); });
  })).then(function () { add('API（試合: ' + slug + '）', lines); show(); });
})();
