// おくる: iPhone とパソコンのあいだで写真・文章を直接(WebRTC)送り合う。
// つなぐための合図だけ公開サーバー(okuru/link.js)を使い、中身は端末どうしで直接送る。
// 設定は localStorage の okuru、受け取ったものは IndexedDB の okuru(この端末の中だけ)。
(() => {
  'use strict';

  const PREFIX = 'okuru-';
  const ALPHA = '23456789ABCDEFGHJKMNPQRSTUVWXYZ'; // 見まちがえやすい 0 1 I L O は使わない
  const CHUNK = 60 * 1024; // 1回に送る大きさ(iPhone の Safari でも受け取れる大きさ)
  const WINDOW = 48; // 返事を待たずに送ってよいかたまりの数(約3MB)
  const $ = (id) => document.getElementById(id);
  const isPhone = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Macintosh/.test(navigator.userAgent));
  if (isPhone) document.documentElement.classList.add('is-phone');

  // ---------- 設定 ----------
  const S = load();
  function load() {
    let s = {};
    try { s = JSON.parse(localStorage.getItem('okuru') || '{}') || {}; } catch (e) { s = {}; }
    if (!s.myCode) s.myCode = Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => ALPHA[b % ALPHA.length]).join('');
    if (!s.myName) s.myName = guessName();
    return s;
  }
  function save() { try { localStorage.setItem('okuru', JSON.stringify(S)); } catch (e) { /* 保存できなくても動かす */ } }
  save();
  function guessName() {
    const ua = navigator.userAgent;
    if (/iPhone/.test(ua)) return 'iPhone';
    if (/iPad/.test(ua) || (navigator.maxTouchPoints > 1 && /Macintosh/.test(ua))) return 'iPad';
    if (/Android/.test(ua)) return 'スマホ';
    if (/Macintosh/.test(ua)) return 'Mac';
    return 'パソコン';
  }
  const fmtCode = (c) => c.slice(0, 4) + ' ' + c.slice(4);
  const normCode = (v) => String(v || '').toUpperCase().replace(/[^0-9A-Z]/g, '');
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

  // ---------- 受け取ったもの(IndexedDB) ----------
  let dbp = null;
  function db() {
    if (!dbp) {
      dbp = new Promise((res, rej) => {
        const r = indexedDB.open('okuru', 1);
        r.onupgradeneeded = () => r.result.createObjectStore('items', { keyPath: 'id' });
        r.onsuccess = () => res(r.result);
        r.onerror = () => rej(r.error);
      });
    }
    return dbp;
  }
  async function tx(mode, fn) {
    const d = await db();
    return new Promise((res, rej) => {
      const t = d.transaction('items', mode);
      const out = fn(t.objectStore('items'));
      t.oncomplete = () => res(out && out.result);
      t.onerror = () => rej(t.error);
    });
  }
  const dbAll = () => tx('readonly', (s) => s.getAll());
  const dbPut = (item) => tx('readwrite', (s) => s.put(item));
  const dbDel = (id) => tx('readwrite', (s) => s.delete(id));
  const dbClear = () => tx('readwrite', (s) => s.clear());
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});

  // ---------- 表示 ----------
  let toastTimer;
  function toast(msg) {
    const t = $('toast');
    t.textContent = msg; t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { t.hidden = true; }, 2500);
  }
  function setStatus(state, text) {
    $('status').dataset.state = state;
    $('status-text').textContent = text;
  }
  function showMain() {
    const paired = !!S.partner;
    $('pair').hidden = paired;
    $('send').hidden = !paired;
    $('inbox-card').hidden = !paired && !items.length;
    $('settings').hidden = true;
    $('mycode').textContent = fmtCode(S.myCode);
    $('mycode2').textContent = fmtCode(S.myCode);
    $('partner-name').textContent = S.partner ? `${S.partner.name}(${fmtCode(S.partner.code)})` : 'なし';
    $('send-title').textContent = S.partner ? `${S.partner.name} に送る` : '送る';
    updateStatus();
  }
  function updateStatus() {
    drawPaths();
    if (!link) return setStatus('wait', '準備中…');
    if (S.partner && isOpen(conn)) return setStatus('on', `${S.partner.name} とつながっています`);
    if (!link.ready()) return setStatus('wait', sinceStart() > 15000 ? 'つなぐためのサーバーに届きません。再試行中…' : '準備中…');
    if (!S.partner) return setStatus('wait', 'つなぐ相手を待っています');
    const f = failed[S.partner.code];
    if (f && Date.now() - f < 60000) return setStatus('off', `${S.partner.name} と直接つながりません。同じWi-Fiにつないでください`);
    setStatus('off', `${S.partner.name} でこのページが開いていません`);
  }
  const started = Date.now();
  const sinceStart = () => Date.now() - started;
  function drawPaths() {
    const el = $('paths');
    if (!el || !link) return;
    el.textContent = '合図の通り道: ' + pathsText();
  }
  const pathsText = () => (link ? link.paths().map((p) => `${p.name} ${p.ok ? '○' : '×'}`).join(' / ') : '');

  // ---------- つなぐ(okuru/link.js) ----------
  let link = null, conn = null, knockTimer = null;
  // 相手の確認(hello)が済んだ接続だけを「つながっている」とみなす
  const isOpen = (c) => !!(c && c.open && c._ok);

  function startLink() {
    if (link) return;
    if (!window.OkuruLink) { setStatus('off', 'つなぐ部品を読み込めませんでした'); return; }
    link = window.OkuruLink.createLink(S.myCode);
    link.on('state', () => { updateStatus(); if (link.ready()) knockPartner(); });
    // 安全のため: 相手が決まったら、その相手(とコードを入れてつなぎ始めた相手)以外の合図は受けない
    link.allow = (code) => !S.partner || code === S.partner.code || code === pairing;
        link.on('conn', (c) => setupConn(c));
    link.on('heard', (code) => {
      heard[code] = Date.now();
      if (pairing === code && !/直接/.test($('pair-msg').textContent)) pairMsg('相手が見つかりました。つないでいます…');
    });
    link.on('failed', (code) => {
      failed[code] = Date.now();
      if (pairing === code) pairMsg(NO_DIRECT, true);
      updateStatus();
    });
    knockLoop();
    updateStatus();
  }
  function stopLink() {
    if (!link) return;
    const l = link; link = null;
    if (conn) { conn = null; resetSending(); }
    l.stop();
  }

  // つながっていないあいだは、相手に数秒ごとに「つないで」と合図する
  // (公開サーバーに負担をかけないよう、最初の数回は5秒おき、そのあとは15秒おき)
  let lastKnock = 0, knocks = 0;
  function knockPartner() {
    if (!link || !link.ready() || !S.partner || isOpen(conn) || Date.now() - lastKnock < 1000) return;
    lastKnock = Date.now();
    knocks++;
    link.knock(S.partner.code);
  }
  function knockLoop(fresh) {
    clearTimeout(knockTimer);
    if (fresh) knocks = 0;
    knockPartner();
    if (pairing && link) link.knock(pairing);
    updateStatus();
    knockTimer = setTimeout(knockLoop, document.hidden ? 60000 : knocks < 4 ? 5000 : 15000);
  }

  // どこまで進んだか(相手からの合図が届いた時刻・直接つながらなかった時刻)
  const heard = {}, failed = {};
  const NO_DIRECT = '相手は見つかりましたが、直接つながりませんでした(ネットワークの制限)。iPhoneをパソコンと同じWi-Fiにつないで、もう一度押してください';
  let pairing = null, pairTimer = null; // つなぎ始めた相手のコード
  function startPairing(code) {
    pairing = code;
    link.knock(code);
    clearTimeout(pairTimer);
    pairTimer = setTimeout(() => {
      if (pairing !== code) return;
      pairing = null;
      if (heard[code]) pairMsg(NO_DIRECT, true);
      else pairMsg('相手からの合図が届きません。相手の端末でこのページを開いたまま、コードを確かめてもう一度押してください(' + pathsText() + ')', true);
    }, 20000);
  }

  function setupConn(c) {
    if (window.__okuruDebug) console.log('setupConn');
    const old = conn;
    conn = c;
    if (old && old !== c) { resetSending(); old.close(); }
    c._lastRx = Date.now();
    c.on('data', (d) => { c._lastRx = Date.now(); onData(c, d); });
    c.on('close', () => {
      if (conn === c) { conn = null; resetSending(); updateStatus(); knockLoop(true); }
    });
    // hello は相手から hello が来るまで1秒おきに送り直す(念のため)
    const hello = () => { if (conn === c && c.open && !c._gotHello && (c._helloN = (c._helloN || 0) + 1) <= 10) { c.send({ t: 'hello', code: S.myCode, name: S.myName }); setTimeout(hello, 1000); } };
    hello();
    updateStatus();
    if (S.partner) pump();
  }

  function onHello(c, d) {
    const code = normCode(d.code);
    if (!code || c._rejected) return;
    const name = String(d.name || '相手').slice(0, 20);
    // 安全のため: 一度つないだ相手以外からの接続は受けない。
    // まだ相手がいないときは、自分でコードを入れた相手か、画面で「つなぐ」を選んだ相手だけを受ける
    if (!c._ok && code !== (S.partner && S.partner.code) && code !== pairing) {
      if (S.partner || !confirm(`「${name}」(コード ${fmtCode(code)})とつなぎますか?\n心当たりがなければ「キャンセル」を押してください。`)) {
        c._rejected = true;
        if (conn === c) conn = null;
        try { c.send({ t: 'reject' }); } catch (e) { /* 送れなくてもよい */ }
        setTimeout(() => c.close(), 300);
        updateStatus();
        return;
      }
    }
    c._ok = true;
    c._prev = S.partner || null;
    const was = S.partner && S.partner.code;
    S.partner = { code, name: String(d.name || '相手').slice(0, 20) };
    save();
    if (pairing || was !== code) { toast(`${S.partner.name} とつながりました`); pairMsg(''); }
    pairing = null; clearTimeout(pairTimer);
    showMain();
    pump();
  }

  // ---------- 送る ----------
  const outbox = []; // { id, kind, text | file, name, size, state, sentChunks, acked, el }
  let sending = null;

  function addOut(item) {
    item.id = uid();
    item.state = 'wait';
    const li = document.createElement('li');
    li.innerHTML = '<span class="name"></span><span class="st"></span>';
    li.querySelector('.name').textContent = item.kind === 'text' ? '✎ ' + item.text.replace(/\s+/g, ' ').slice(0, 60) : (item.file.type.startsWith('image/') ? '🖼 ' : item.file.type.startsWith('video/') ? '🎬 ' : '📄 ') + item.name;
    item.el = li;
    $('outbox').prepend(li);
    outbox.push(item);
    drawOut(item);
    pump();
  }
  function drawOut(item) {
    const st = item.el.querySelector('.st');
    st.classList.toggle('done', item.state === 'done');
    if (item.state === 'done') st.textContent = '✓ 届きました';
    else if (item.state === 'send') st.textContent = item.kind === 'file' && item.n > 1 ? `送信中 ${Math.floor((item.acked / item.n) * 100)}%` : '送信中…';
    else st.textContent = isOpen(conn) ? '待機中' : '相手が開いたら送ります';
  }
  function resetSending() {
    if (sending) {
      const s = sending;
      s.state = 'wait'; sending = null;
      if (s.wake) { const w = s.wake; s.wake = null; w(); }
    }
    outbox.forEach((o) => { if (o.state !== 'done') drawOut(o); });
  }

  async function pump() {
    if (sending || !isOpen(conn)) { outbox.forEach((o) => { if (o.state === 'wait') drawOut(o); }); return; }
    const item = outbox.find((o) => o.state === 'wait');
    if (!item) return;
    sending = item;
    item.state = 'send';
    item.acked = 0;
    item.lastProg = Date.now();
    const c = conn;
    drawOut(item);
    if (item.kind === 'text') {
      c.send({ t: 'text', id: item.id, text: item.text, at: Date.now() });
      return;
    }
    const f = item.file;
    item.n = Math.max(1, Math.ceil(f.size / CHUNK));
    c.send({ t: 'file', id: item.id, name: item.name, type: f.type || 'application/octet-stream', size: f.size, n: item.n, at: Date.now() });
    for (let i = 0; i < item.n; i++) {
      // 相手の返事が追いつくまで待つ(大きな動画でもメモリを使いすぎない)
      while (i - item.acked >= WINDOW) {
        await new Promise((r) => { item.wake = r; });
        if (sending !== item || conn !== c) return;
      }
      if (sending !== item || conn !== c) return;
      const buf = await f.slice(i * CHUNK, (i + 1) * CHUNK).arrayBuffer();
      if (sending !== item || conn !== c) return;
      c.send({ t: 'chunk', id: item.id, i, data: buf });
    }
  }

  function onAck(d) {
    const item = sending && sending.id === d.id ? sending : null;
    if (!item) return;
    if (d.t === 'got') {
      item.acked = Math.max(item.acked, d.i + 1);
      item.lastProg = Date.now();
      drawOut(item);
      if (item.wake) { const w = item.wake; item.wake = null; w(); }
      return;
    }
    // ok: 全部届いた
    item.state = 'done';
    sending = null;
    drawOut(item);
    if (item.wake) { const w = item.wake; item.wake = null; w(); }
    item.file = null;
    pump();
  }

  function sendText(text) {
    text = String(text || '');
    if (!text.trim()) { toast('文章が空です'); return false; }
    addOut({ kind: 'text', text });
    return true;
  }
  function sendFiles(files) {
    Array.from(files || []).forEach((f, i) => {
      const name = f.name && f.name !== 'image.png' ? f.name : `画像_${stamp()}${i ? '_' + i : ''}.${(f.type.split('/')[1] || 'bin').replace('jpeg', 'jpg')}`;
      addOut({ kind: 'file', file: f, name, size: f.size });
    });
  }
  function stamp() {
    const d = new Date(), p = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
  }

  // ---------- 受け取る ----------
  const incoming = {}; // id → { meta, parts }
  async function onData(c, d) {
    if (!d || typeof d !== 'object') return;
    if (window.__okuruDebug && d.t !== 'chunk' && d.t !== 'got') console.log('data', d.t);
    if (d.t === 'ping') { c.send({ t: 'pong' }); return; }
    if (d.t === 'pong') return;
    if (d.t === 'hello') { c._gotHello = true; return onHello(c, d); }
    if (d.t === 'reject') {
      // 相手に断られた: つなぐ前の状態に戻す
      if (c._ok) { S.partner = c._prev; save(); }
      c._ok = false;
      if (conn === c) conn = null;
      c.close();
      showMain();
      pairMsg('相手の端末で断られました', true);
      return;
    }
    if (!c._ok) return; // 相手の確認が済むまでは何も受け取らない
    if (d.t === 'got' || d.t === 'ok') return onAck(d);
    if (d.t === 'text') {
      if (!items.some((x) => x.id === d.id)) await addItem({ id: d.id, kind: 'text', text: String(d.text), at: Date.now(), from: S.partner ? S.partner.name : '' });
      c.send({ t: 'ok', id: d.id });
      return;
    }
    if (d.t === 'file') {
      incoming[d.id] = { meta: d, parts: new Array(d.n), got: 0 };
      return;
    }
    if (d.t === 'chunk') {
      const inc = incoming[d.id];
      if (!inc) return;
      if (!inc.parts[d.i]) inc.got++;
      inc.parts[d.i] = d.data;
      c.send({ t: 'got', id: d.id, i: d.i });
      if (inc.got === inc.meta.n) {
        delete incoming[d.id];
        const m = inc.meta;
        if (!items.some((x) => x.id === m.id)) {
          const blob = new Blob(inc.parts, { type: m.type });
          await addItem({ id: m.id, kind: 'file', name: String(m.name), type: m.type, size: blob.size, blob, at: Date.now(), from: S.partner ? S.partner.name : '' });
        }
        c.send({ t: 'ok', id: m.id });
      }
    }
  }

  let items = [];
  let unread = 0;
  async function addItem(item) {
    items.unshift(item);
    try { await dbPut(item); } catch (e) { toast('この端末に保存できませんでした(空き容量を確かめてください)'); }
    $('inbox').prepend(renderItem(item));
    refreshInbox();
    if (document.hidden) { unread++; document.title = `(${unread}) おくる`; }
    toast(item.kind === 'text' ? '文章が届きました' : `「${item.name}」が届きました`);
  }

  const urls = new Map();
  function urlOf(item) {
    if (!urls.has(item.id)) urls.set(item.id, URL.createObjectURL(item.blob));
    return urls.get(item.id);
  }
  function fileOf(item) { return new File([item.blob], item.name, { type: item.type }); }

  function linkify(el, text) {
    const re = /https?:\/\/[^\s<>"']+/g;
    let last = 0, m;
    while ((m = re.exec(text))) {
      el.append(text.slice(last, m.index));
      const a = document.createElement('a');
      a.href = m[0]; a.textContent = m[0]; a.target = '_blank'; a.rel = 'noopener';
      el.append(a);
      last = m.index + m[0].length;
    }
    el.append(text.slice(last));
  }

  function btn(label, fn, cls = '') {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'btn small ' + cls; b.textContent = label;
    b.addEventListener('click', fn);
    return b;
  }

  function renderItem(item) {
    const li = document.createElement('li');
    li.dataset.id = item.id;
    const meta = document.createElement('div');
    meta.className = 'meta';
    const d = new Date(item.at);
    meta.textContent = `${d.getMonth() + 1}/${d.getDate()} ${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;
    if (item.from) meta.textContent += ` ・ ${item.from}から`;
    if (item.kind === 'file') meta.textContent += ` ・ ${size(item.size)}`;
    const savedMark = document.createElement('span');
    savedMark.className = 'saved';
    savedMark.textContent = item.saved ? '保存済み' : '';
    meta.append(' ', savedMark);
    li.append(meta);
    const acts = document.createElement('div');
    acts.className = 'acts';

    if (item.kind === 'text') {
      const t = document.createElement('div');
      t.className = 'text';
      linkify(t, item.text);
      li.append(t);
      acts.append(btn('コピー', () => copyText(item.text), 'primary'));
    } else {
      if (item.type.startsWith('image/')) {
        const img = document.createElement('img');
        img.src = urlOf(item); img.alt = item.name; img.loading = 'lazy';
        li.append(img);
      } else if (item.type.startsWith('video/')) {
        const v = document.createElement('video');
        v.src = urlOf(item); v.controls = true; v.preload = 'metadata'; v.playsInline = true;
        li.append(v);
      }
      const name = document.createElement('div');
      name.className = 'file';
      name.textContent = item.name;
      li.append(name);
      const shareable = isPhone && navigator.canShare && (() => { try { return navigator.canShare({ files: [fileOf(item)] }); } catch (e) { return false; } })();
      if (shareable) {
        acts.append(btn(item.type.startsWith('image/') || item.type.startsWith('video/') ? '写真に保存・共有' : '保存・共有', () => {
          navigator.share({ files: [fileOf(item)] }).then(() => markSaved(item)).catch(() => {});
        }, 'primary'));
      } else {
        acts.append(btn('保存', () => download(item), 'primary'));
      }
      if (!isPhone && item.type.startsWith('image/') && window.ClipboardItem && navigator.clipboard && navigator.clipboard.write) {
        acts.append(btn('画像をコピー', () => copyImage(item)));
      }
    }
    acts.append(btn('削除', async () => {
      items = items.filter((x) => x !== item);
      await dbDel(item.id).catch(() => {});
      if (urls.has(item.id)) { URL.revokeObjectURL(urls.get(item.id)); urls.delete(item.id); }
      li.remove();
      refreshInbox();
    }));
    li.append(acts);
    return li;
  }

  function size(n) {
    if (n < 1024) return n + 'B';
    if (n < 1024 * 1024) return (n / 1024).toFixed(0) + 'KB';
    return (n / 1024 / 1024).toFixed(1) + 'MB';
  }

  function markSaved(item) {
    item.saved = true;
    dbPut(item).catch(() => {});
    const li = $('inbox').querySelector(`li[data-id="${item.id}"] .saved`);
    if (li) li.textContent = '保存済み';
    refreshInbox();
  }
  function download(item) {
    const a = document.createElement('a');
    a.href = urlOf(item); a.download = item.name;
    document.body.append(a); a.click(); a.remove();
    markSaved(item);
  }
  async function copyText(text) {
    try { await navigator.clipboard.writeText(text); toast('コピーしました'); }
    catch (e) {
      const ta = document.createElement('textarea');
      ta.value = text; document.body.append(ta); ta.select();
      const ok = document.execCommand && document.execCommand('copy');
      ta.remove();
      toast(ok ? 'コピーしました' : 'コピーできませんでした。長押しで選んでください');
    }
  }
  async function copyImage(item) {
    try {
      let blob = item.blob;
      if (blob.type !== 'image/png') {
        // ブラウザのクリップボードは PNG しか受け付けないので変換する
        const bmp = await createImageBitmap(blob);
        const cv = document.createElement('canvas');
        cv.width = bmp.width; cv.height = bmp.height;
        cv.getContext('2d').drawImage(bmp, 0, 0);
        blob = await new Promise((r) => cv.toBlob(r, 'image/png'));
      }
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      toast('画像をコピーしました(貼り付けできます)');
    } catch (e) { toast('画像をコピーできませんでした。「保存」を使ってください'); }
  }

  function refreshInbox() {
    $('inbox-empty').hidden = items.length > 0;
    $('btn-clear').hidden = items.length === 0;
    $('btn-save-all').hidden = isPhone || !items.some((x) => x.kind === 'file' && !x.saved);
    $('inbox-card').hidden = !S.partner && !items.length;
  }

  async function loadInbox() {
    try { items = (await dbAll()) || []; } catch (e) { items = []; }
    items.sort((a, b) => b.at - a.at);
    const ul = $('inbox');
    ul.textContent = '';
    items.forEach((it) => ul.append(renderItem(it)));
    refreshInbox();
  }

  // ---------- 画面の操作 ----------
  function pairMsg(text, err) {
    const m = $('pair-msg');
    m.textContent = text;
    m.classList.toggle('err', !!err);
  }
  $('pair-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const code = normCode($('pair-input').value);
    if (code.length !== 8) { pairMsg('コードは8文字です', true); return; }
    if (code === S.myCode) { pairMsg('それはこの端末のコードです。相手の端末に出ているコードを入れてください', true); return; }
    if (!link || !link.ready()) { pairMsg('まだ準備中です。少し待ってからもう一度押してください', true); return; }
    pairMsg('つないでいます…(相手の端末でもこのページを開いておいてください)');
    startPairing(code);
  });
  $('pair-input').addEventListener('input', () => pairMsg(''));

  $('pick-media').addEventListener('change', (e) => { sendFiles(e.target.files); e.target.value = ''; });
  $('pick-file').addEventListener('change', (e) => { sendFiles(e.target.files); e.target.value = ''; });
  $('btn-send-text').addEventListener('click', () => { if (sendText($('text').value)) $('text').value = ''; });
  $('text').addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); $('btn-send-text').click(); }
  });
  $('btn-paste').addEventListener('click', async () => {
    try {
      const t = await navigator.clipboard.readText();
      if (t && t.trim()) sendText(t); else toast('コピーした文章がありません');
    } catch (e) { toast('読み取れませんでした。上の欄に貼り付けて「文章を送る」を押してください'); }
  });

  // パソコン: ドラッグ&ドロップと Ctrl+V で送る
  let dragDepth = 0;
  const hasFiles = (e) => e.dataTransfer && Array.from(e.dataTransfer.types || []).includes('Files');
  window.addEventListener('dragenter', (e) => { if (!S.partner || !hasFiles(e)) return; e.preventDefault(); dragDepth++; $('drop').hidden = false; });
  window.addEventListener('dragover', (e) => { if (S.partner && hasFiles(e)) e.preventDefault(); });
  window.addEventListener('dragleave', () => { if (--dragDepth <= 0) { dragDepth = 0; $('drop').hidden = true; } });
  window.addEventListener('drop', (e) => {
    dragDepth = 0; $('drop').hidden = true;
    if (!S.partner || !hasFiles(e)) return;
    e.preventDefault();
    sendFiles(e.dataTransfer.files);
  });
  document.addEventListener('paste', (e) => {
    if (!S.partner) return;
    const files = e.clipboardData && Array.from(e.clipboardData.files || []);
    if (files && files.length) { e.preventDefault(); sendFiles(files); return; }
    const tag = (document.activeElement && document.activeElement.tagName) || '';
    if (tag === 'TEXTAREA' || tag === 'INPUT') return; // 入力欄への貼り付けはそのまま
    const t = e.clipboardData && e.clipboardData.getData('text');
    if (t && t.trim()) { e.preventDefault(); sendText(t); }
  });

  $('btn-save-all').addEventListener('click', async () => {
    const list = items.filter((x) => x.kind === 'file' && !x.saved).reverse();
    for (const it of list) { download(it); await new Promise((r) => setTimeout(r, 300)); }
  });
  $('btn-clear').addEventListener('click', async () => {
    if (!confirm('受け取ったものを全部消しますか?')) return;
    await dbClear().catch(() => {});
    urls.forEach((u) => URL.revokeObjectURL(u)); urls.clear();
    items = [];
    $('inbox').textContent = '';
    refreshInbox();
  });

  $('btn-settings').addEventListener('click', () => {
    const st = $('settings');
    if (!st.hidden) { showMain(); return; }
    $('my-name').value = S.myName;
    st.hidden = false;
    st.scrollIntoView({ block: 'start' });
  });
  $('my-name').addEventListener('change', (e) => {
    S.myName = e.target.value.trim().slice(0, 20) || guessName();
    save();
    if (isOpen(conn)) conn.send({ t: 'hello', code: S.myCode, name: S.myName });
  });
  $('btn-settings-close').addEventListener('click', showMain);
  $('btn-repair').addEventListener('click', () => {
    if (!confirm('今の相手との設定を消して、別の端末とつなぎ直しますか?')) return;
    S.partner = null; save();
    if (conn) { const c = conn; conn = null; c.close(); }
    showMain();
    window.scrollTo(0, 0);
  });

  // 生きているか5秒ごとに確かめる。返事が20秒ないつながりは切ってつなぎ直す
  // (iPhoneはアプリが裏に回ると、切れたことを知らせずに止まることがあるため)
  function dropConn() {
    const c = conn;
    if (!c) return;
    conn = null; resetSending(); updateStatus();
    try { c.close(); } catch (e) { /* もう切れている */ }
    knockPartner();
  }
  setInterval(() => {
    if (!isOpen(conn) || document.hidden) return;
    if (Date.now() - (conn._lastRx || 0) > 20000) { dropConn(); return; }
    // 送っているのに15秒進まないときも、つなぎ直して送り直す
    if (sending && Date.now() - sending.lastProg > 15000) { dropConn(); return; }
    conn.send({ t: 'ping' });
  }, 5000);

  // アプリに戻ってきたらつなぎ直す
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) return;
    unread = 0; document.title = 'おくる';
    if (isOpen(conn) && Date.now() - (conn._lastRx || 0) > 8000) dropConn();
    if (!link) startLink(); else { link.kick(); knockLoop(true); }
  });
  window.addEventListener('online', () => { if (link) { link.kick(); knockLoop(true); } });
  // 閉じるときは相手にすぐ切れたことが伝わるように閉じる
  window.addEventListener('pagehide', stopLink);
  window.addEventListener('pageshow', (e) => { if (e.persisted) startLink(); });

  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }

  loadInbox().then(() => { showMain(); });
  showMain();
  startLink();
})();
