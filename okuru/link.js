// おくる: 端末どうしを WebRTC で直接つなぐ部分。
// つなぐための短い合図(SDP)は、無料の公開サーバー5つ(PeerJS・ntfy.sh・MQTT ブローカー3つ)に同時に流し、
// どれか1つでも届けばつながる。写真・文章そのものは WebRTC のデータチャネルで端末どうし直接送る(暗号化される)。
//
// 合図の流れ: つながっていない側は数秒ごとに knock を送る。knock を受けたら、コードの小さい方が offer を作り、
// 大きい方が answer を返す(向きを決めておくと、両方から同時につなぐ衝突が起きない)。
(() => {
  'use strict';

  const ICE = window.__okuruIce || [
    { urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] },
    { urls: 'turn:eu-0.turn.peerjs.com:3478', username: 'peerjs', credential: 'peerjsp' },
    { urls: 'turn:us-0.turn.peerjs.com:3478', username: 'peerjs', credential: 'peerjsp' },
    { urls: ['turn:openrelay.metered.ca:80', 'turn:openrelay.metered.ca:443', 'turn:openrelay.metered.ca:443?transport=tcp'], username: 'openrelayproject', credential: 'openrelayproject' },
  ];
  const BROKERS = window.__okuruBrokers || [
    ['EMQX', 'wss://broker.emqx.io:8084/mqtt'],
    ['HiveMQ', 'wss://broker.hivemq.com:8884/mqtt'],
    ['Mosquitto', 'wss://test.mosquitto.org:8081/mqtt'],
  ];
  const PEERJS = 'wss://0.peerjs.com/peerjs';
  const TOPIC = (code) => 'okuru/v1/' + code;
  const rid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

  class Em {
    constructor() { this._h = {}; }
    on(ev, fn) { (this._h[ev] = this._h[ev] || []).push(fn); return this; }
    emit(ev, ...a) { (this._h[ev] || []).slice().forEach((f) => { try { f(...a); } catch (e) { console.error(e); } }); }
  }

  // ---------- 合図の通り道1: MQTT 3.1.1(QoS 0 だけの最小限の実装) ----------
  const te = new TextEncoder(), td = new TextDecoder();
  const str = (s) => { const b = te.encode(s); return [b.length >> 8, b.length & 255, ...b]; };
  function packet(type, body) {
    const len = [];
    let n = body.length;
    do { let d = n % 128; n = Math.floor(n / 128); if (n > 0) d |= 128; len.push(d); } while (n > 0);
    return new Uint8Array([type, ...len, ...body]);
  }
  class Mqtt extends Em {
    constructor(name, url, myCode) {
      super();
      this.name = name; this.url = url; this.topic = TOPIC(myCode); this.ok = false; this.wait = 3000;
      this.start();
    }
    start() {
      clearTimeout(this.timer);
      if (this.stopped) return;
      let ws;
      try { ws = new WebSocket(this.url, ['mqtt']); } catch (e) { this.retry(); return; }
      ws.binaryType = 'arraybuffer';
      this.ws = ws;
      this.buf = new Uint8Array(0);
      ws.onopen = () => {
        // CONNECT: プロトコル名 MQTT / レベル4 / clean session / keepalive 60秒 / クライアントID
        ws.send(packet(0x10, [...str('MQTT'), 4, 2, 0, 60, ...str('okuru-' + rid())]));
      };
      ws.onmessage = (e) => this.read(new Uint8Array(e.data));
      ws.onclose = ws.onerror = () => { if (this.ws !== ws) return; this.ws = null; this.down(); this.retry(); };
    }
    read(bytes) {
      const b = new Uint8Array(this.buf.length + bytes.length);
      b.set(this.buf); b.set(bytes, this.buf.length);
      let p = 0;
      while (p < b.length) {
        let len = 0, mul = 1, q = p + 1, d;
        do { if (q >= b.length) { this.buf = b.slice(p); return; } d = b[q++]; len += (d & 127) * mul; mul *= 128; } while (d & 128);
        if (q + len > b.length) break;
        this.handle(b[p] >> 4, b.subarray(q, q + len));
        p = q + len;
      }
      this.buf = b.slice(p);
    }
    handle(type, body) {
      if (type === 2) { // CONNACK
        if (body[1] !== 0) { this.ws && this.ws.close(); return; }
        this.ws.send(packet(0x82, [0, 1, ...str(this.topic), 0])); // SUBSCRIBE
        clearInterval(this.ping);
        this.ping = setInterval(() => { try { this.ws && this.ws.send(new Uint8Array([0xc0, 0])); } catch (e) { /* 次で */ } }, 30000);
      } else if (type === 9) { // SUBACK
        this.ok = true; this.wait = 3000; this.emit('state');
      } else if (type === 3) { // PUBLISH(QoS 0)
        const tl = (body[0] << 8) | body[1];
        this.emit('msg', td.decode(body.subarray(2 + tl)));
      }
    }
    send(toCode, text) {
      if (!this.ok || !this.ws) return;
      try { this.ws.send(packet(0x30, [...str(TOPIC(toCode)), ...te.encode(text)])); } catch (e) { /* 次で */ }
    }
    down() { clearInterval(this.ping); if (this.ok) { this.ok = false; this.emit('state'); } }
    retry() {
      clearTimeout(this.timer);
      if (this.stopped) return;
      this.timer = setTimeout(() => this.start(), this.wait);
      this.wait = Math.min(this.wait * 2, 60000);
    }
    kick() { if (!this.ws && !this.stopped) { this.wait = 3000; this.start(); } }
    stop() { this.stopped = true; this.down(); clearTimeout(this.timer); try { this.ws && this.ws.close(); } catch (e) { /* 閉じるだけ */ } this.ws = null; }
  }

  // ---------- 合図の通り道2: PeerJS の公開サーバー ----------
  // このサーバーは PeerJS 本来の形(本物の SDP が入った OFFER)しか中継せず、ほかの形を送ると切断する。
  // そこで、使い捨ての本物の SDP を入れ物にして、合図は label に入れて送る。
  let carrier = null;
  function carrierSdp() {
    if (!carrier) {
      carrier = (async () => {
        const pc = new RTCPeerConnection();
        pc.createDataChannel('x');
        const o = await pc.createOffer();
        pc.close();
        return o.sdp;
      })();
    }
    return carrier;
  }
  class PeerjsBus extends Em {
    constructor(myCode) { super(); this.name = 'PeerJS'; this.id = 'okuru-' + myCode; this.ok = false; this.wait = 3000; this.start(); }
    start() {
      clearTimeout(this.timer);
      if (this.stopped) return;
      let ws;
      try { ws = new WebSocket(`${PEERJS}?key=peerjs&id=${this.id}&token=${rid()}&version=1.5.4`); } catch (e) { this.retry(); return; }
      this.ws = ws;
      ws.onmessage = (e) => {
        let m; try { m = JSON.parse(e.data); } catch (err) { return; }
        if (m.type === 'OPEN') { this.ok = true; this.wait = 3000; this.emit('state'); }
        else if (m.type === 'ID-TAKEN') { this.wait = 20000; ws.close(); } // 少し前の自分がまだ残っている
        else if (m.type === 'OFFER' && m.payload && typeof m.payload.label === 'string' && m.payload.label[0] === '{') this.emit('msg', m.payload.label);
      };
      clearInterval(this.hb);
      this.hb = setInterval(() => { try { if (ws.readyState === 1) ws.send('{"type":"HEARTBEAT"}'); } catch (e) { /* 次で */ } }, 5000);
      ws.onclose = ws.onerror = () => { if (this.ws !== ws) return; this.ws = null; clearInterval(this.hb); this.down(); this.retry(); };
    }
    async send(toCode, text) {
      if (!this.ok || !this.ws) return;
      const sdp = await carrierSdp().catch(() => null);
      if (!sdp || !this.ws) return;
      const payload = { sdp: { sdp, type: 'offer' }, type: 'data', connectionId: 'dc_' + rid(), label: text, reliable: false, serialization: 'binary' };
      try { this.ws.send(JSON.stringify({ type: 'OFFER', payload, dst: 'okuru-' + toCode })); } catch (e) { /* 次で */ }
    }
    down() { if (this.ok) { this.ok = false; this.emit('state'); } }
    retry() {
      clearTimeout(this.timer);
      if (this.stopped) return;
      this.timer = setTimeout(() => this.start(), this.wait);
      this.wait = Math.min(this.wait * 2, 60000);
    }
    kick() { if (!this.ws && !this.stopped) { this.wait = 3000; this.start(); } }
    stop() { this.stopped = true; this.down(); clearTimeout(this.timer); clearInterval(this.hb); try { this.ws && this.ws.close(); } catch (e) { /* 閉じるだけ */ } this.ws = null; }
  }

  // ---------- 合図の通り道3: ntfy.sh(受け取りは WebSocket、送るのは POST。保存しない設定で送る) ----------
  class NtfyBus extends Em {
    constructor(myCode) { super(); this.name = 'ntfy'; this.topic = 'okuru-v1-' + myCode; this.ok = false; this.wait = 3000; this.start(); }
    start() {
      clearTimeout(this.timer);
      if (this.stopped) return;
      let ws;
      try { ws = new WebSocket(`wss://ntfy.sh/${this.topic}/ws`); } catch (e) { this.retry(); return; }
      this.ws = ws;
      ws.onmessage = (e) => {
        let m; try { m = JSON.parse(e.data); } catch (err) { return; }
        if (m.event === 'open') { this.ok = true; this.wait = 3000; this.emit('state'); }
        else if (m.event === 'message' && typeof m.message === 'string') this.emit('msg', m.message);
      };
      ws.onclose = ws.onerror = () => { if (this.ws !== ws) return; this.ws = null; this.down(); this.retry(); };
    }
    send(toCode, text) {
      if (!this.ok || text.length > 3900) return; // 4KB を超えると添付ファイル扱いになるので送らない
      // ntfy.sh は1日に送れる数に上限があるので、くり返し送る knock は1分に1回まで
      if (text.includes('"type":"knock"')) { if (Date.now() - (this.lastKnock || 0) < 60000) return; this.lastKnock = Date.now(); }
      fetch('https://ntfy.sh/okuru-v1-' + toCode, { method: 'POST', body: text, headers: { Cache: 'no', Firebase: 'no' } }).catch(() => {});
    }
    down() { if (this.ok) { this.ok = false; this.emit('state'); } }
    retry() {
      clearTimeout(this.timer);
      if (this.stopped) return;
      this.timer = setTimeout(() => this.start(), this.wait);
      this.wait = Math.min(this.wait * 2, 60000);
    }
    kick() { if (!this.ws && !this.stopped) { this.wait = 3000; this.start(); } }
    stop() { this.stopped = true; this.down(); clearTimeout(this.timer); try { this.ws && this.ws.close(); } catch (e) { /* 閉じるだけ */ } this.ws = null; }
  }

  // ---------- データチャネル1本 = 相手との接続1つ ----------
  // send({ ... }) で送る。data に ArrayBuffer があるときは [見出しの長さ4バイト][見出しJSON][中身] のバイナリで送る。
  class Conn extends Em {
    constructor(pc, dc, peer) {
      super();
      this.pc = pc; this.dc = dc; this.peer = peer; this.open = false;
      dc.binaryType = 'arraybuffer';
      // 'open' を知らせる前に届いたもの(受ける側では開いた直後に届くことがある)は取っておき、知らせたあとに渡す
      this.early = [];
      const opened = () => {
        if (this.open || this.closed) return;
        this.open = true;
        this.emit('open');
        const q = this.early; this.early = null;
        q.forEach((d) => this.emit('data', d));
      };
      dc.onopen = opened;
      if (dc.readyState === 'open') setTimeout(opened, 0);
      dc.onmessage = (e) => {
        if (window.__okuruDrop) return; // テスト用: 止まった端末のふり
        let d;
        if (typeof e.data === 'string') {
          try { d = JSON.parse(e.data); } catch (err) { return; }
          if (d && d.t === 'bye') { this.close(); return; } // 相手が閉じた
        }
        else {
          const v = new DataView(e.data);
          const hl = v.getUint32(0);
          d = JSON.parse(td.decode(new Uint8Array(e.data, 4, hl)));
          d.data = e.data.slice(4 + hl);
        }
        if (window.__okuruDebug && d.t !== 'chunk' && d.t !== 'got') console.log('dc msg', d.t, this.early ? 'early' : 'live', (this._h.data || []).length);
        if (this.early) this.early.push(d); else this.emit('data', d);
      };
      dc.onclose = () => this.close();
      pc.addEventListener('connectionstatechange', () => {
        if (pc.connectionState === 'failed' || pc.connectionState === 'closed') this.close();
      });
    }
    send(obj) {
      if (!this.open || this.dc.readyState !== 'open' || window.__okuruDrop) { if (window.__okuruDebug) console.log('dc send SKIP', obj.t, this.open, this.dc.readyState); return; }
      if (obj.data instanceof ArrayBuffer) {
        const { data, ...head } = obj;
        const h = te.encode(JSON.stringify(head));
        const out = new Uint8Array(4 + h.length + data.byteLength);
        new DataView(out.buffer).setUint32(0, h.length);
        out.set(h, 4); out.set(new Uint8Array(data), 4 + h.length);
        this.dc.send(out.buffer);
      } else { if (window.__okuruDebug && obj.t !== 'got') console.log('dc send', obj.t, this.dc.readyState); this.dc.send(JSON.stringify(obj)); }
    }
    close() {
      if (this.closed) return;
      this.closed = true;
      const was = this.open;
      this.open = false;
      try { if (this.dc.readyState === 'open') this.dc.send('{"t":"bye"}'); } catch (e) { /* 送れなくてもよい */ }
      try { this.dc.close(); } catch (e) { /* もう閉じている */ }
      try { this.pc.close(); } catch (e) { /* もう閉じている */ }
      if (was) this.emit('close'); else this.emit('fail');
    }
  }

  // ---------- 全体 ----------
  // createLink(myCode): .on('conn', (conn) => …) で新しい接続、.on('state') で合図の通り道の状態が変わったとき。
  // .knock(code) で相手に「つないで」と頼む。.paths() で各通り道の状態。
  function createLink(myCode) {
    const link = new Em();
    const seen = new Set(), seenOrder = [];
    let session = null; // つなぎ途中/つながっている WebRTC { code, sid, pc, conn, at, pend: [] }

    const buses = window.__okuruBus
      ? [window.__okuruBus(myCode)]
      : [new PeerjsBus(myCode), new NtfyBus(myCode), ...BROKERS.map(([n, u]) => new Mqtt(n, u, myCode))]
        .filter((b) => !window.__okuruOnly || b.name === window.__okuruOnly || (b.stop(), false));
    buses.forEach((b) => {
      b.on('state', () => link.emit('state'));
      b.on('msg', (t) => { let m; try { m = JSON.parse(t); } catch (e) { return; } receive(m); });
    });

    function post(to, m) {
      const text = JSON.stringify({ ...m, id: rid(), from: myCode, to });
      if (window.__okuruDebug) console.log('post', text.slice(0, 120));
      buses.forEach((b) => b.send(to, text));
    }

    function receive(m) {
      if (window.__okuruDebug) console.log('recv', JSON.stringify(m).slice(0, 120));
      if (!m || m.to !== myCode || !m.from || m.from === myCode || seen.has(m.id)) return;
      if (link.allow && !link.allow(m.from)) return; // つないでよい相手以外の合図は無視する
      seen.add(m.id); seenOrder.push(m.id);
      if (seenOrder.length > 300) seen.delete(seenOrder.shift());
      link.emit('heard', m.from); // 相手からの合図が届いた(どこまで進んだかの表示用)
      if (m.type === 'knock') onKnock(m);
      else if (m.type === 'offer') onOffer(m);
      else if (m.type === 'answer') onAnswer(m);
      else if (m.type === 'ice') onIce(m);
    }

    const connected = (code) => session && session.code === code && session.conn && session.conn.open;
    let lastReply = 0;
    function onKnock(m) {
      if (window.__okuruDebug) console.log('knock from', m.from, 'session', session && session.code, session && session.conn && session.conn.open, session && Date.now() - session.at);
      link.emit('knock', m.from);
      if (myCode < m.from) {
        // こちらが offer を作る側。offer を作ったばかり(8秒以内)なら返事を待つ。
        // つながったばかり(3秒以内)なら、つながる前に出された knock が遅れて届いただけなので無視する
        if (session && session.code === m.from) {
          const open = session.conn && session.conn.open;
          if (!open && Date.now() - session.at < 8000) return;
          if (open && Date.now() - session.at < 3000) return;
        }
        offer(m.from);
      } else if (Date.now() - lastReply > 1500) {
        // 相手が offer を作る側なので、knock を返して offer を作ってもらう
        lastReply = Date.now();
        post(m.from, { type: 'knock' });
      }
    }

    function newPc(code, sid) {
      const pc = new RTCPeerConnection({ iceServers: ICE });
      const s = { code, sid, pc, at: Date.now(), pend: [], sent: false, late: [] };
      if (window.__okuruDebug) {
        pc.addEventListener('connectionstatechange', () => console.log('pc', sid, pc.connectionState));
        pc.addEventListener('iceconnectionstatechange', () => console.log('ice', sid, pc.iceConnectionState));
      }
      pc.onicecandidate = (e) => {
        if (!e.candidate) return;
        // 最初の合図を送ったあとに見つかった経路は、追加で送る
        if (s.sent) post(code, { type: 'ice', sid, c: e.candidate.toJSON() });
      };
      return s;
    }
    function gathered(pc) {
      return new Promise((res) => {
        if (pc.iceGatheringState === 'complete') { res(); return; }
        const t = setTimeout(res, 1500);
        pc.addEventListener('icegatheringstatechange', () => { if (pc.iceGatheringState === 'complete') { clearTimeout(t); res(); } });
      });
    }
    function adopt(s, dc) {
      const old = session;
      session = s;
      s.conn = new Conn(s.pc, dc, s.code);
      if (window.__okuruDebug) ['open', 'close', 'fail'].forEach((ev) => s.conn.on(ev, () => console.log('conn', ev, s.sid, session === s)));
      s.conn.on('open', () => { if (session === s) { s.at = Date.now(); link.emit('conn', s.conn); } });
      s.conn.on('fail', () => { if (session === s) session = null; link.emit('failed', s.code); });
      // 15秒たっても直接つながらなければ、失敗としてやり直す
      setTimeout(() => { if (s.conn && !s.conn.open && !s.conn.closed) s.conn.close(); }, 15000);
      s.conn.on('close', () => { if (session === s) session = null; });
      if (old && old !== s && old.conn) old.conn.close();
    }

    async function offer(code) {
      const s = newPc(code, rid());
      adopt(s, s.pc.createDataChannel('okuru', { ordered: true, negotiated: true, id: 0 }));
      try {
        await s.pc.setLocalDescription(await s.pc.createOffer());
        await gathered(s.pc);
        if (session !== s) return;
        s.sent = true;
        post(code, { type: 'offer', sid: s.sid, sdp: s.pc.localDescription.sdp });
      } catch (e) { if (window.__okuruDebug) console.log('offer error', e && e.message); s.conn.close(); }
    }

    async function onOffer(m) {
      if (myCode < m.from) return; // 向きが逆の offer は無視(こちらが作る側)
      const s = newPc(m.from, m.sid);
      const old = session;
      session = s;
      if (old && old.conn) old.conn.close();
      // 両側で同じ番号のチャネルを作る(negotiated)。相手からの知らせを待つ方式より、開いた直後の取りこぼしがない
      adopt(s, s.pc.createDataChannel('okuru', { ordered: true, negotiated: true, id: 0 }));
      try {
        await s.pc.setRemoteDescription({ type: 'offer', sdp: m.sdp });
        await flushIce(s);
        await s.pc.setLocalDescription(await s.pc.createAnswer());
        await gathered(s.pc);
        if (session !== s) return;
        s.sent = true;
        post(m.from, { type: 'answer', sid: s.sid, sdp: s.pc.localDescription.sdp });
      } catch (e) { if (s.conn) s.conn.close(); else { try { s.pc.close(); } catch (err) { /* 閉じるだけ */ } } if (session === s) session = null; }
    }

    async function onAnswer(m) {
      const s = session;
      if (!s || s.sid !== m.sid || s.pc.signalingState !== 'have-local-offer') return;
      try { await s.pc.setRemoteDescription({ type: 'answer', sdp: m.sdp }); await flushIce(s); } catch (e) { s.conn && s.conn.close(); }
    }

    async function onIce(m) {
      const s = session;
      if (!s || s.sid !== m.sid) return;
      if (!s.pc.remoteDescription) { s.pend.push(m.c); return; }
      try { await s.pc.addIceCandidate(m.c); } catch (e) { /* 使えない経路は無視 */ }
    }
    async function flushIce(s) {
      const list = s.pend.splice(0);
      for (const c of list) { try { await s.pc.addIceCandidate(c); } catch (e) { /* 無視 */ } }
    }

    link.knock = (code) => {
      if (connected(code)) return;
      // 相手がいるか knock で確かめる。返事の knock が来たら、コードの小さい方が offer を作る
      post(code, { type: 'knock' });
    };
    link.paths = () => buses.map((b) => ({ name: b.name, ok: b.ok }));
    link.ready = () => buses.some((b) => b.ok);
    link.kick = () => buses.forEach((b) => b.kick && b.kick());
    link.stop = () => { buses.forEach((b) => b.stop && b.stop()); if (session && session.conn) session.conn.close(); session = null; };
    return link;
  }

  window.OkuruLink = { createLink };
})();
