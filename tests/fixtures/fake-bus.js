// テスト用: 公開サーバーの代わりの「合図の通り道」。テスト側(tests/okuru.spec.js の hub)が
// window.__fakeSend で受けた合図を、ほかのページの window.__fakeRecv に配る。
// window.__okuruDrop = true にすると、その端末は止まったふり(合図もデータも出入りしない)。
// WebRTC は本物を使う(同じパソコンの中なので STUN/TURN は使わない)。
window.__okuruIce = [];
window.__okuruBus = () => {
  const h = {};
  const bus = {
    name: 'テスト', ok: false,
    on(ev, fn) { (h[ev] = h[ev] || []).push(fn); return bus; },
    send(to, text) { if (bus.ok && !window.__okuruDrop) window.__fakeSend(text); },
    stop() { bus.ok = false; },
  };
  window.__fakeRecv = (text) => { if (bus.ok && !window.__okuruDrop) (h.msg || []).forEach((f) => f(text)); };
  setTimeout(() => { bus.ok = true; (h.state || []).forEach((f) => f()); }, 20);
  return bus;
};
