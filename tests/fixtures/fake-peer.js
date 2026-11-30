// テスト用の PeerJS の代わり。テスト側(tests/okuru.spec.js の hub)が window.__fakeSend で受けた合図を
// ほかのページの window.__fakeRecv に配る(別々の端末 = 別々のブラウザコンテキストをつなぐため)。
// window.__fakePeerOffline = true にすると、そのページはサーバーにつながらない状態になる。
(() => {
  const b64 = (ab) => { let s = ''; new Uint8Array(ab).forEach((x) => { s += String.fromCharCode(x); }); return btoa(s); };
  const unb64 = (t) => Uint8Array.from(atob(t), (ch) => ch.charCodeAt(0)).buffer;
  const enc = (d) => {
    if (!d || typeof d !== 'object') return d;
    const o = {};
    for (const k of Object.keys(d)) o[k] = d[k] instanceof ArrayBuffer ? { __ab: b64(d[k]) } : d[k];
    return o;
  };
  const dec = (d) => {
    if (!d || typeof d !== 'object') return d;
    const o = {};
    for (const k of Object.keys(d)) o[k] = d[k] && d[k].__ab !== undefined ? unb64(d[k].__ab) : d[k];
    return o;
  };
  const bc = { postMessage: (m) => window.__fakeSend(m.k === 'data' ? { ...m, data: enc(m.data) } : m) };
  const peers = {}; // このページの Peer(id → Peer)
  const conns = {}; // このページの接続(cid → Conn)
  class Em {
    constructor() { this._h = {}; }
    on(ev, fn) { (this._h[ev] = this._h[ev] || []).push(fn); return this; }
    emit(ev, ...a) { (this._h[ev] || []).slice().forEach((f) => f(...a)); }
  }
  class Conn extends Em {
    constructor(peer, remote, cid) { super(); this.peerObj = peer; this.peer = remote; this.cid = cid; this.open = false; conns[cid] = this; }
    send(data) { if (this.open) bc.postMessage({ k: 'data', cid: this.cid, to: this.peer, data }); }
    close() {
      if (!conns[this.cid]) return;
      delete conns[this.cid];
      bc.postMessage({ k: 'close', cid: this.cid, to: this.peer });
      this.open = false; this.emit('close');
    }
  }
  class Peer extends Em {
    constructor(id) {
      super(); this.id = id; this.open = false; this.disconnected = false; this.destroyed = false;
      setTimeout(() => {
        if (this.destroyed) return;
        if (window.__fakePeerOffline) { this.disconnected = true; this.emit('error', { type: 'network' }); return; }
        peers[id] = this; this.open = true; this.emit('open', id);
      }, 20);
    }
    connect(remote) {
      const cid = Math.random().toString(36).slice(2);
      const c = new Conn(this, remote, cid);
      c.pending = setTimeout(() => { if (!c.open) { delete conns[cid]; this.emit('error', { type: 'peer-unavailable' }); } }, 400);
      bc.postMessage({ k: 'connect', from: this.id, to: remote, cid });
      return c;
    }
    reconnect() { this.disconnected = false; }
    destroy() {
      this.destroyed = true; this.open = false; delete peers[this.id];
      Object.values(conns).forEach((c) => { if (c.peerObj === this) c.close(); });
      this.emit('close');
    }
  }
  window.__fakeRecv = (m) => {
    console.log('recv', JSON.stringify(m).slice(0, 120), !!conns[m.cid]);
    if (m.k === 'data') m = { ...m, data: dec(m.data) };
    if (m.k === 'connect') {
      const p = peers[m.to];
      if (!p || p.destroyed) return;
      const c = new Conn(p, m.from, m.cid);
      c.open = true;
      p.emit('connection', c);
      bc.postMessage({ k: 'accept', cid: m.cid, to: m.from });
      setTimeout(() => c.emit('open'), 0);
    } else if (m.k === 'accept') {
      const c = conns[m.cid];
      if (!c || c.peerObj.id !== m.to) return;
      clearTimeout(c.pending); c.open = true; c.emit('open');
    } else if (m.k === 'data') {
      const c = conns[m.cid];
      if (c && c.peerObj.id === m.to) c.emit('data', m.data);
    } else if (m.k === 'close') {
      const c = conns[m.cid];
      if (c && c.peerObj.id === m.to) { delete conns[m.cid]; c.open = false; c.emit('close'); }
    }
  };
  window.Peer = Peer;
})();
