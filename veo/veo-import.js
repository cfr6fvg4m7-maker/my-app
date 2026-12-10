/*
 * Veo の試合ページから、クリップ（ハイライト）をまとめて取ってきて1つのZIPに保存するブックマークレット本体。
 * veo-import.html がこのファイルを読み込んで javascript: URL にする。
 * ZIPの中のファイル名に「何分」と種類を入れておき、アプリの③でZIPを選ぶと全部まとめて入る。
 * 取ってきた動画はこの端末の中だけで扱い、どこにも送らない。
 */
(function () {
  var ID = 'veo-import-overlay';
  var old = document.getElementById(ID);
  if (old) old.remove();

  var TYPES = { goal: 'ゴール', shot_on_goal: 'シュート', shot: 'シュート', corner: 'CK', corner_kick: 'CK', free_kick: 'FK', penalty: 'PK', penalty_kick: 'PK', kick_off: 'キックオフ', save: 'セーブ', offside: 'オフサイド', throw_in: 'スローイン', goal_kick: 'ゴールキック', card: 'カード', foul: 'ファウル' };
  var typeJa = function (t) { return TYPES[t] || (t ? String(t).replace(/_/g, ' ') : 'クリップ'); };
  var two = function (n) { return (n < 10 ? '0' : '') + n; };
  var mmss = function (s) { s = Math.max(0, Math.round(s)); return Math.floor(s / 60) + ':' + two(s % 60); };

  // ---- 画面（まわりのページの見た目が効かないよう Shadow DOM に作る）
  var host = document.createElement('div');
  host.id = ID;
  host.style.cssText = 'all:initial;position:fixed;inset:0;z-index:2147483647';
  var root = host.attachShadow ? host.attachShadow({ mode: 'open' }) : host;
  root.innerHTML = '<style>' +
    '*{box-sizing:border-box}[hidden]{display:none!important}' +
    '.bg{position:fixed;inset:0;background:rgba(0,0,0,.6);display:flex;align-items:center;justify-content:center;padding:10px;font:15px/1.5 -apple-system,system-ui,sans-serif;color:#111}' +
    '.box{background:#fff;border-radius:14px;padding:14px;width:100%;max-width:640px;max-height:92vh;display:flex;flex-direction:column;gap:10px}' +
    '#body{display:flex;flex-direction:column;gap:10px;min-height:0;flex:1}h1{font-size:18px;margin:0}.sub{font-size:13px;color:#555;margin:0}.err{margin:0;background:#fde8e8;color:#b42318;border-radius:8px;padding:8px 10px;font-weight:700}' +
    '.list{overflow:auto;flex:1;display:grid;gap:6px;min-height:80px}' +
    'label.it{display:grid;grid-template-columns:28px 96px 1fr;gap:8px;align-items:center;border:1px solid #ddd;border-radius:10px;padding:6px}' +
    'label.it input{width:22px;height:22px;margin:0}img{width:96px;height:54px;object-fit:cover;border-radius:6px;background:#eee}' +
    '.t{font-weight:800}.m{font-size:12px;color:#666}' +
    '.row{display:flex;gap:8px;flex-wrap:wrap}button{font:700 16px -apple-system,system-ui,sans-serif;min-height:46px;border-radius:10px;margin:0;width:auto;padding:0 14px;border:1px solid #ccc;background:#fff;color:#111}' +
    '.go{flex:1;border:0;background:linear-gradient(90deg,#9b2fd6,#3d63e6);color:#fff}button:disabled{opacity:.5}' +
    '.bar{height:10px;background:#eee;border-radius:5px;overflow:hidden}.bar i{display:block;height:100%;width:0;background:linear-gradient(90deg,#9b2fd6,#3d63e6)}' +
    'a{color:#3d63e6;font-weight:700}' +
    '</style><div class="bg"><div class="box"><h1>Veo取込</h1><div id="body"><p class="sub">クリップの一覧を読み込み中…</p></div></div></div>';
  document.body.appendChild(host);
  var $ = function (s) { return root.querySelector(s); };
  var body = $('#body');
  var close = function () { host.remove(); };

  function fail(msg) {
    body.innerHTML = '<p class="err"></p><div class="row" style="margin-top:10px"><button data-x="close">閉じる</button></div>';
    $('.err').textContent = msg;
    $('[data-x=close]').onclick = close;
  }

  var slug = (location.pathname.match(/matches\/([^/]+)/) || [])[1];
  if (!slug) { fail('Veoの試合のページで押してください（Veoにログインして、クリップの一覧が見えるページを開いてから押します）。'); return; }

  Promise.all([
    fetch('/api/app/matches/' + slug + '/', { credentials: 'include', headers: { Accept: 'application/json' } }).then(function (r) { return r.ok ? r.json() : {}; }).catch(function () { return {}; }),
    fetch('/api/app/matches/' + slug + '/highlights/', { credentials: 'include', headers: { Accept: 'application/json' } }).then(function (r) { if (!r.ok) throw new Error('クリップの一覧を読めませんでした（' + r.status + '）。Veoにログインしているか確かめてください。'); return r.json(); })
  ]).then(function (res) {
    var match = res[0] || {}, raw = res[1];
    var arr = Array.isArray(raw) ? raw : (raw && (raw.results || raw.highlights)) || [];
    var title = String(match.title || document.title.replace(/^Veo \| /, '') || 'Veo');
    // 試合名から「◯本目」（全角の数字も）か「後半」を読む
    var hm = title.replace(/[０-９]/g, function (d) { return String.fromCharCode(d.charCodeAt(0) - 0xFEE0); }).match(/(\d+)\s*本目/);
    var hon = hm ? +hm[1] : 0, second = !hon && /後半|2nd|second/i.test(title);
    var items = arr.map(function (h) {
      var vids = (h.videos || []).filter(function (v) { return v && v.url && (!v.mime_type || /mp4/.test(v.mime_type)); });
      var v = vids.filter(function (x) { return x.render_type === 'standard'; })[0] || vids[0];
      var start = +h.start || 0, rmin = Math.floor(start / 60) + 1, min = rmin + (second ? 45 : 0);
      return { id: h.id, start: start, dur: +h.duration || 0, type: h.type, url: v && v.url, thumb: v && v.thumbnail || h.thumbnail, min: min, rmin: rmin, half: hon ? hon + '本目' : second ? '後半' : '前半', label: hon ? hon + '本目 ' + rmin + '分' : min + '分' };
    }).filter(function (x) { return x.url; }).sort(function (a, b) { return a.start - b.start; });
    if (!items.length) { fail('この試合にはクリップ（ハイライト）がありません。'); return; }
    showList(items, title, second, hon);
  }).catch(function (e) { fail(e.message || String(e)); });

  function showList(items, title, second, hon) {
    body.innerHTML = '<p class="sub"></p><div class="row"><button data-x="all">全部えらぶ</button><button data-x="none">全部はずす</button></div>' +
      '<div class="list"></div>' +
      '<p class="sub">「何分」は録画の時間から計算した目安です（' + (hon ? hon + '本目として、その本の中の時間で計算' : second ? '後半なので45分を足しています' : '前半として計算') + '）。アプリで直せます。</p>' +
      '<p class="err" id="many" hidden>本数が多いと、iPhoneでは途中で止まることがあります。15本くらいずつ、何回かに分けると安心です。</p>' +
      '<div class="row"><button class="go" data-x="go"></button><button data-x="close">閉じる</button></div>';
    $('.sub').textContent = title + '：クリップ' + items.length + '本。アプリに入れるクリップを選んでください。';
    var list = $('.list');
    items.forEach(function (it, i) {
      var l = document.createElement('label');
      l.className = 'it';
      l.innerHTML = '<input type="checkbox" checked><img alt=""><span><span class="t"></span><br><span class="m"></span></span>';
      l.querySelector('input').dataset.i = i;
      if (it.thumb) l.querySelector('img').src = it.thumb;
      l.querySelector('.t').textContent = it.label + ' ' + typeJa(it.type);
      l.querySelector('.m').textContent = '録画の' + mmss(it.start) + '・' + Math.round(it.dur) + '秒';
      list.appendChild(l);
    });
    var picked = function () { return [].slice.call(root.querySelectorAll('.list input:checked')).map(function (c) { return items[+c.dataset.i]; }); };
    var upd = function () { var n = picked().length; $('[data-x=go]').textContent = n ? '選んだ' + n + '本をまとめて保存' : 'クリップを選んでください'; $('[data-x=go]').disabled = !n; $('#many').hidden = n <= 15; };
    list.addEventListener('change', upd); upd();
    $('[data-x=all]').onclick = function () { root.querySelectorAll('.list input').forEach(function (c) { c.checked = true; }); upd(); };
    $('[data-x=none]').onclick = function () { root.querySelectorAll('.list input').forEach(function (c) { c.checked = false; }); upd(); };
    $('[data-x=close]').onclick = close;
    $('[data-x=go]').onclick = function () { download(picked(), title); };
  }

  // ---- 取ってきてZIP（無圧縮）にする
  var CRC = (function () { var t = new Uint32Array(256); for (var n = 0; n < 256; n++) { var c = n; for (var k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  function crc32(u) { var c = 0xFFFFFFFF; for (var i = 0; i < u.length; i++) c = CRC[(c ^ u[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
  function zip(files) { // files: [{name, blob, crc, size}]（中身はBlobのまま。メモリに全部を持たない）
    var enc = new TextEncoder(), parts = [], central = [], off = 0;
    files.forEach(function (f) {
      var nm = enc.encode(f.name), crc = f.crc, sz = f.size;
      var h = new DataView(new ArrayBuffer(30));
      h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, 0, true);
      h.setUint32(14, crc, true); h.setUint32(18, sz, true); h.setUint32(22, sz, true); h.setUint16(26, nm.length, true);
      parts.push(h.buffer, nm, f.blob);
      var c = new DataView(new ArrayBuffer(46));
      c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true);
      c.setUint32(16, crc, true); c.setUint32(20, sz, true); c.setUint32(24, sz, true); c.setUint16(28, nm.length, true); c.setUint32(42, off, true);
      central.push(c.buffer, nm);
      off += 30 + nm.length + sz;
    });
    var cs = central.reduce(function (s, b) { return s + b.byteLength; }, 0);
    var e = new DataView(new ArrayBuffer(22));
    e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, cs, true); e.setUint32(16, off, true);
    return new Blob(parts.concat(central, [e.buffer]), { type: 'application/zip' });
  }

  function download(sel, title) {
    body.innerHTML = '<p class="sub" id="st">準備中…</p><div class="bar"><i></i></div><div class="row"><button data-x="close">やめる</button></div>';
    var stop = false;
    $('[data-x=close]').onclick = function () { stop = true; close(); };
    var files = [], i = 0, used = {};
    (function next() {
      if (stop) return;
      if (i >= sel.length) return finish();
      var it = sel[i];
      $('#st').textContent = (i + 1) + '/' + sel.length + '本目を取得中…（' + it.label + ' ' + typeJa(it.type) + '）';
      fetch(it.url).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.arrayBuffer(); }).then(function (b) {
        var base = 'veo_' + it.half + '_' + two(it.rmin) + '分_' + typeJa(it.type).replace(/[\\/:*?"<>|\s]/g, ''); // アプリが「前半・後半」と「その中の何分」を読む
        var nm = base, k = 2; while (used[nm]) nm = base + '_' + k++; used[nm] = 1;
        var u = new Uint8Array(b); // CRCを計算したら、すぐBlobにしてメモリから手放す
        files.push({ name: nm + '.mp4', crc: crc32(u), size: u.length, blob: new Blob([u], { type: 'video/mp4' }) });
        u = b = null;
        i++; $('.bar i').style.width = (i / sel.length * 100) + '%';
        next();
      }).catch(function (e) { linksOnly(sel, e); });
    })();
    function finish() {
      $('#st').textContent = 'ZIPを作っています…';
      setTimeout(function () {
        // 試合名のメモ（アプリが「どのZIPが何本目か」を聞くときに出す）
        var memo = new TextEncoder().encode(JSON.stringify({ title: title, slug: slug }));
        var blob = zip([{ name: 'veo_match.txt', crc: crc32(memo), size: memo.length, blob: new Blob([memo]) }].concat(files)), a = document.createElement('a');
        var name = 'Veo_' + slug + '.zip'; // 日本語のファイル名は付かないブラウザがあるので英数字にする
        a.href = URL.createObjectURL(blob); a.download = name;
        a.style.display = 'none'; document.body.appendChild(a); a.click(); // 結果画面（Shadow DOM）の中だとファイル名が付かないので、ページ本体に置く
        body.innerHTML = '<p class="sub" style="font-size:15px;color:#111"><b>' + files.length + '本をZIPにしました。</b>「ダウンロード」を押して保存してください。</p>' +
          '<p class="sub">保存したら、アプリの③「クリップをえらぶ」→「ファイルを選択」→「ダウンロード」の中の <b></b> を選ぶと、全部まとめて入ります。</p>' +
          '<div class="row"><button class="go" data-x="again">もう一度保存する</button><button data-x="close">閉じる</button></div>';
        root.querySelectorAll('.sub b')[1].textContent = name;
        $('[data-x=again]').onclick = function () { a.click(); };
        $('[data-x=close]').onclick = close;
      }, 30);
    }
  }

  // 動画を取ってこられないとき（Veoが止めているなど）：1本ずつ開けるリンクを並べる
  function linksOnly(sel, e) {
    body.innerHTML = '<p class="err">動画をまとめて取ってこられませんでした（' + String(e && e.message || e).slice(0, 80) + '）。</p>' +
      '<p class="sub">代わりに、下のリンクを1本ずつ長押し →「リンク先のファイルをダウンロード」で保存できます。</p><div class="list"></div>' +
      '<div class="row"><button data-x="close">閉じる</button></div>';
    var list = $('.list');
    sel.forEach(function (it) {
      var a = document.createElement('a');
      a.href = it.url; a.target = '_blank'; a.rel = 'noopener';
      a.textContent = it.label + ' ' + typeJa(it.type) + '（' + Math.round(it.dur) + '秒）';
      list.appendChild(a);
    });
    $('[data-x=close]').onclick = close;
  }
})();
