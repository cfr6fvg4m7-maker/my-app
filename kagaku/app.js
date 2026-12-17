// 化学テスト対策(kagaku/): 単元ごとに 解説 → 理解チェック → 基礎問題、過去問、復習、直前まとめ。
// 中身は data.js(window.KAGAKU)。記録は localStorage 'kagaku' のこの端末の中だけ。
(() => {
  const { UNITS, COMPOUNDS, CMP, HAZ, PAST, PLAN, EXAM_DATE, NAME_CATS, NAME_GUIDE, NAME_RULES, RULE_OF, NAME_BASICS, ELEM, YT, YT_UNIT } = window.KAGAKU;
  const KEY = 'kagaku';
  const $ = (s, el = document) => el.querySelector(s);
  const main = $('#main');

  // ---- 記録 ----
  // read: {単元: 読み終えた解説の数}, checked: {単元: true}, res: {問題id: 'ok'|'ng'}, past: {過去問id: 'ok'|'ng'}, name: {化学式: 'ok'|'ng'}
  let S = load();
  function load() {
    try { return Object.assign({ read: {}, checked: {}, res: {}, past: {}, name: {}, mock: {}, memo: {} }, JSON.parse(localStorage.getItem(KEY) || '{}')); }
    catch { return { read: {}, checked: {}, res: {}, past: {}, name: {}, mock: {}, memo: {} }; }
  }
  const save = () => localStorage.setItem(KEY, JSON.stringify(S));

  // ---- 表示の部品 ----
  // {{Fe2O3}} → 下付き・上付きの化学式
  function chem(s) {
    return s.replace(/\^(\d*[+\-−])/g, '<sup>$1</sup>').replace(/([A-Za-z)\]])(\d+)/g, '$1<sub>$2</sub>');
  }
  const fmt = (h) => String(h).replace(/\{\{(.+?)\}\}/g, (_, s) => chem(s));
  const unitOf = (id) => UNITS.find((u) => u.id === id);
  const qid = (u, i) => `${u.id}-${i}`;
  function shuffle(a) {
    const b = a.slice();
    for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; }
    return b;
  }
  function el(html) { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; }
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const dayLabel = (d) => { const t = new Date(d + 'T00:00'); return `${t.getMonth() + 1}/${t.getDate()}(${'日月火水木金土'[t.getDay()]})`; };

  function status(u) {
    const read = S.read[u.id] || 0;
    const done = u.quiz.filter((q, i) => S.res[qid(u, i)]).length;
    const ok = u.quiz.filter((q, i) => S.res[qid(u, i)] === 'ok').length;
    if (S.checked[u.id] && done === u.quiz.length) return { step: 3, text: `基礎問題 ${ok}/${u.quiz.length} 正解`, cls: ok === u.quiz.length ? 'done' : 'part' };
    if (S.checked[u.id]) return { step: 2, text: '③ 基礎問題へ', cls: 'part' };
    if (read >= u.lesson.length) return { step: 1, text: '② 理解チェックへ', cls: 'part' };
    if (read > 0) return { step: 0, text: `① 解説 ${read}/${u.lesson.length}`, cls: 'part' };
    return { step: 0, text: 'まだ', cls: '' };
  }

  // ---- 画面の切り替え ----
  let tab = 'today';
  let onPastMark = null;
  function go(t, ...args) {
    tab = t;
    onPastMark = null;
    document.querySelectorAll('.tabbar button').forEach((b) => b.classList.toggle('on', b.dataset.tab === t.split(':')[0]));
    main.innerHTML = '';
    window.scrollTo(0, 0);
    ({ today: viewToday, units: viewUnits, unit: viewUnit, quiz: viewQuiz, past: viewPast, review: viewReview, cram: viewCram, names: viewNames, drill: viewDrill, print: viewPrint })[t](...args);
  }
  document.querySelector('.tabbar').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-tab]');
    if (b) go(b.dataset.tab);
  });

  // ---- 今日 ----
  function viewToday() {
    const t = today();
    const left = Math.round((new Date(EXAM_DATE + 'T00:00') - new Date(t + 'T00:00')) / 86400000);
    const plan = PLAN.find((p) => p.d === t) || (t < PLAN[0].d ? PLAN[0] : null);
    const ngCount = Object.values(S.res).filter((v) => v === 'ng').length + Object.values(S.past).filter((v) => v === 'ng').length;
    main.append(el(`<div class="card hero"><div class="count">${left > 0 ? `試験まで あと <b>${left}</b> 日` : left === 0 ? '<b>今日が試験</b>' : '試験は終わりました'}</div>
      <div class="muted small">教科教育法「理科I」化学 ${dayLabel(EXAM_DATE)}</div></div>`));
    const c = el(`<div class="card today-tasks"><h2>${plan && plan.d > t ? '明日から' : '今日やること'} ${plan ? dayLabel(plan.d) : ''}</h2><div class="list"></div></div>`);
    const list = $('.list', c);
    if (plan) {
      const tasks = dayTasks(plan);
      const done = tasks.filter((x) => x.done).length;
      if (tasks.length) {
        c.insertBefore(el(`<div class="prog"><div class="bar"><i style="width:${Math.round((done / tasks.length) * 100)}%"></i></div><span class="small"><b>${done}</b> / ${tasks.length} 完了</span></div>`), list);
        c.insertBefore(nextCard(plan.d > t), list);
      }
      if (plan.note) list.append(el(`<p class="muted small">${plan.note}</p>`));
      const pr = el(`<button type="button" class="btn small print-btn">📄 この日のレジュメ(印刷・PDF)</button>`);
      pr.onclick = () => go('print', plan.d);
      list.append(pr);
      for (const x of tasks) {
        const r = el(`<button type="button" class="unit-row task ${x.done ? 'is-done' : ''}"><span class="ic">${x.done ? '✅' : x.icon}</span><span class="t"><b>${x.label}</b><span class="muted small">${x.sub}</span></span><span class="st ${x.done ? 'done' : x.part ? 'part' : ''}">${x.prog}</span></button>`);
        r.onclick = () => runTask(x);
        list.append(r);
      }
    } else list.append(el('<p class="muted">予定はありません</p>'));
    main.append(c);
    main.append(namesCard());
    const left2 = PLAN.filter((p) => p.d < t).flatMap(dayTasks).filter((x) => !x.done);
    if (left2.length) {
      const c2 = el('<div class="card"><h2>前の日の残り</h2><div class="list"></div></div>');
      for (const x of left2) { const r = el(`<button type="button" class="unit-row task"><span class="ic">${x.icon}</span><span class="t"><b>${x.label}</b><span class="muted small">${dayLabel(x.d)}の分</span></span><span class="st part">${x.prog}</span></button>`); r.onclick = () => runTask(x); $('.list', c2).append(r); }
      main.append(c2);
    }
    const p = el(`<div class="card"><h2>試験までの予定</h2><table class="tbl plan"></table>
      <p class="muted small">各単元: ① 解説をしっかり読む → ② 理解チェック(全部正解で次へ) → ③ 基礎問題</p></div>`);
    for (const d of PLAN) {
      p.querySelector('table').append(el(`<tr class="${d.d === t ? 'now' : ''}"><td>${dayLabel(d.d)}</td><td>${[...d.units.map((id) => unitOf(id).title), ...(d.mock || []).map((m) => m.label)].filter(Boolean).join('・') || d.note}</td><td><button type="button" class="btn small" data-print="${d.d}">📄</button></td></tr>`));
      p.querySelector(`[data-print="${d.d}"]`).onclick = () => go('print', d.d);
    }
    main.append(p);
    if (ngCount) {
      const r = el(`<div class="card"><h2>間違えた問題 ${ngCount}問</h2><button class="btn primary" type="button">復習する</button></div>`);
      $('button', r).onclick = () => go('review');
      main.append(r);
    }
  }
  // ---- その日のタスク(単元 → 名前ドリル → 過去問)を順番に進める ----
  const catLabel = (cat) => (cat === 'all' ? '全部まぜる' : cat === 'ng' ? '❌だった問題だけ' : NAME_CATS.find((x) => x.id === cat).label);
  function dayTasks(plan) {
    const out = [];
    for (const id of plan.units) {
      const u = unitOf(id), st = status(u);
      out.push({ d: plan.d, kind: 'unit', id, icon: u.icon, label: u.title, sub: '単元: 解説 → 理解チェック → 基礎問題', done: st.step === 3, part: st.step > 0 || (S.read[id] || 0) > 0, prog: st.text });
    }
    for (const cat of plan.drill || []) {
      const pool = drillPool(cat);
      const ans = pool.filter((cp) => S.name[cp.f]).length;
      const done = cat === 'ng' ? pool.length === 0 : ans === pool.length;
      out.push({ d: plan.d, kind: 'drill', cat, icon: '🏷️', label: `名前ドリル: ${catLabel(cat)}`, sub: cat === 'ng' ? '❌がなくなるまで' : '全部の問題に⭕か❌を付ける', done, part: ans > 0, prog: cat === 'ng' ? `残り ${pool.length}` : `${ans}/${pool.length}` });
    }
    // その日の単元の過去問(全部の年から集める)
    const rng = rangeItems(plan.units);
    if (rng.length) {
      const ans = rng.filter(([p, it, i]) => S.past[`${p.year}-${i}`]).length;
      out.push({ d: plan.d, kind: 'set', set: { units: plan.units, label: '今日の範囲の過去問' }, icon: '📝', label: `過去問(今日の範囲) ${rng.length}問`, sub: '今日やった単元の問題を全部の年から。答えを考えてから「答えを見る」→ ⭕/❌', done: ans === rng.length, part: ans > 0, prog: `${ans}/${rng.length}` });
    }
    // まとめ問題(年ごとに本番と同じ形で通す。毎日の採点とは別に記録)
    for (const m of plan.mock || []) {
      const its = mockItems(m);
      const ans = its.filter(([p, it, i]) => S.mock[`${m.id}|${p.year}-${i}`]).length;
      out.push({ d: plan.d, kind: 'set', set: { mock: m.id, years: m.years, label: m.label }, icon: '🏁', label: m.label, sub: `まとめ問題 ${its.length}問(${m.years.join('・')})。時間を計って通しで`, done: ans === its.length, part: ans > 0, prog: `${ans}/${its.length}` });
    }
    for (const y of plan.past || []) {
      const p = PAST.find((x) => x.year === y);
      const ans = p.items.filter((it, i) => S.past[`${y}-${i}`]).length;
      out.push({ d: plan.d, kind: 'past', year: y, icon: '📝', label: `過去問 ${y}`, sub: '答えを考えてから「答えを見る」→ ⭕/❌', done: ans === p.items.length, part: ans > 0, prog: `${ans}/${p.items.length}` });
    }
    return out;
  }
  function rangeItems(units) {
    const out = [];
    for (const p of PAST) p.items.forEach((it, i) => { if (units.includes(it.unit)) out.push([p, it, i]); });
    return out;
  }
  function mockItems(m) {
    const out = [];
    for (const y of m.years) { const p = PAST.find((x) => x.year === y); p.items.forEach((it, i) => out.push([p, it, i])); }
    return out;
  }
  function nextTask() {
    for (const p of PLAN) for (const x of dayTasks(p)) if (!x.done) return x;
    return null;
  }
  function runTask(x) {
    if (x.kind === 'unit') {
      const u = unitOf(x.id);
      if (S.checked[u.id]) go('quiz', { unit: u.id, rest: true });
      else go('unit', x.id);
    } else if (x.kind === 'drill') go('drill', { cat: x.cat, dir: 'f2n', rest: true });
    else if (x.kind === 'set') go('past', { set: x.set, rest: true });
    else { pastYear = x.year; go('past', { rest: true }); }
  }
  // 「次のタスクへ」のカード(今日・各画面の終わりに出す)
  function nextCard(ahead) {
    const x = nextTask();
    const t = today();
    if (!x) return el('<div class="card next-task done"><p class="good"><b>🎉 予定のタスクは全部終わりました!</b></p><p class="small">「復習」で❌を解き直し、「直前」タブを読み返しましょう。</p></div>');
    const when = x.d < t ? `${dayLabel(x.d)}の残り` : x.d > t && !ahead ? `🎉 今日の分は完了! ${dayLabel(x.d)}の分を先に進める` : '';
    const c = el(`<div class="next-task">${when ? `<p class="small">${when}</p>` : ''}<button type="button" class="btn primary big-next">▶ 次: ${x.label}</button></div>`);
    $('button', c).onclick = () => runTask(x);
    return c;
  }
  // わからなかったときの YouTube(検索結果)
  function ytBox(list, title = '📺 わからなかったら動画で') {
    const c = el(`<div class="yt"><p class="small"><b>${title}</b></p><div class="chips"></div></div>`);
    for (const [label, q] of list) $('.chips', c).append(el(`<a class="chip yt-link" target="_blank" rel="noopener" href="https://www.youtube.com/results?search_query=${encodeURIComponent(q)}">▶ ${label}</a>`));
    return c;
  }
  function unitRow(u) {
    const s = status(u);
    const r = el(`<button type="button" class="unit-row"><span class="ic">${u.icon}</span><span class="t"><b>${u.title}</b><span class="muted small">${u.exams}</span></span><span class="st ${s.cls}">${s.text}</span></button>`);
    r.onclick = () => go('unit', u.id);
    return r;
  }

  // ---- 単元の一覧 ----
  function viewUnits() {
    const c = el('<div class="card"><h2>基礎から(単元)</h2><p class="muted small">上から順に。試験によく出る順・分かりやすい順に並んでいます。</p><div class="list"></div></div>');
    for (const u of UNITS) $('.list', c).append(unitRow(u));
    main.append(namesCard(), c);
  }

  // ---- メモ(解説の見出しごと。打つとすぐ保存) ----
  function memoBox(uid, i) {
    const k = `${uid}-${i}`;
    const w = el(`<div class="memo"><label class="small"><b>✏️ メモ</b> <span class="muted">(授業を聞きながら・解説を読みながら。自動で保存)</span></label><textarea rows="3" placeholder="先生が言ったこと、大事そうなこと、わからなかったこと…"></textarea><span class="memo-st muted small"></span></div>`);
    const ta = $('textarea', w), st = $('.memo-st', w);
    ta.value = S.memo[k] || '';
    const fit = () => { ta.style.height = 'auto'; ta.style.height = Math.max(ta.scrollHeight, 72) + 'px'; };
    let tm;
    ta.oninput = () => { fit(); if (ta.value.trim()) S.memo[k] = ta.value; else delete S.memo[k]; save(); st.textContent = '保存しました'; clearTimeout(tm); tm = setTimeout(() => (st.textContent = ''), 1200); };
    requestAnimationFrame(fit);
    return w;
  }
  const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

  // ---- 単元: 解説 → 理解チェック → 基礎問題 ----
  function viewUnit(id, openSec) {
    const u = unitOf(id);
    const back = el('<button class="btn small back" type="button">← 単元の一覧</button>');
    back.onclick = () => go('units');
    main.append(back);
    main.append(el(`<div class="card"><h2>${u.icon} ${u.title}</h2><p class="muted small">${u.exams}</p><ol class="steps"><li data-s="0">解説</li><li data-s="1">理解チェック</li><li data-s="2">基礎問題</li></ol></div>`));
    const steps = main.querySelectorAll('.steps li');
    const lesson = el('<div class="lesson"></div>');
    const chk = el('<div></div>');
    const go3 = el('<div></div>');
    main.append(lesson);
    if (YT_UNIT[u.id]) { const y = el('<div class="card"></div>'); y.append(ytBox(YT_UNIT[u.id]), el('<p class="muted small">YouTubeの検索結果が開きます。短めの動画を1本見てから解説に戻ると分かりやすいです。</p>')); main.append(y); }
    main.append(chk, go3);
    const ms = u.lesson.map((s, i) => [s, S.memo[`${u.id}-${i}`]]).filter(([, m]) => m);
    if (ms.length) main.append(el(`<details class="card"><summary>✏️ この単元のメモ(${ms.length})</summary>${ms.map(([s, m], ) => `<p class="small"><b>${s.h}</b><br>${esc(m).replace(/\n/g, '<br>')}</p>`).join('')}</details>`));

    function paint() {
      const read = S.read[u.id] || 0;
      const all = read >= u.lesson.length;
      steps.forEach((li) => {
        const s = +li.dataset.s;
        li.className = s === 0 ? (all ? 'done' : 'now') : s === 1 ? (S.checked[u.id] ? 'done' : all ? 'now' : '') : (S.checked[u.id] ? 'now' : 'lock');
      });
      lesson.innerHTML = '';
      u.lesson.forEach((sec, i) => {
        if (i > read) return;
        const d = el(`<details class="card sec" data-i="${i}"><summary>${i + 1}. ${sec.h}</summary><div class="body">${fmt(sec.html)}</div></details>`);
        d.open = !all || i === openSec;
        $('.body', d).append(memoBox(u.id, i));
        if (i === read && !all) {
          const b = el(`<button class="btn primary next" type="button">${i + 1 < u.lesson.length ? '理解した → 次の説明へ' : '理解した → 理解チェックへ'}</button>`);
          b.onclick = () => { S.read[u.id] = i + 1; save(); paint(); const n = lesson.querySelector(`[data-i="${i + 1}"]`); (n || chk).scrollIntoView({ behavior: 'smooth', block: 'start' }); };
          $('.body', d).append(b);
        }
        lesson.append(d);
      });
      if (all) lesson.prepend(el('<p class="muted small center">解説は全部読みました。見直すときは見出しをタップ</p>'));
      paintCheck(all);
      go3.innerHTML = '';
      if (S.checked[u.id]) {
        const b = el(`<div class="card"><h2>③ 基礎問題(${u.quiz.length}問)</h2><p class="muted small">間違えたら、関係する解説にすぐ戻れます。</p><button class="btn primary" type="button">基礎問題を解く</button></div>`);
        $('button', b).onclick = () => go('quiz', { unit: u.id });
        go3.append(b);
        if (status(u).step === 3) go3.append(nextCard());
      } else {
        go3.append(el('<div class="card locked"><h2>🔒 ③ 基礎問題</h2><p class="muted small">解説を最後まで読んで、理解チェックに全部正解すると解けます。</p></div>'));
      }
    }

    function paintCheck(all) {
      chk.innerHTML = '';
      if (!all) return;
      const c = el(`<div class="card check"><h2>② 理解チェック</h2><p class="muted small">全部正解すると基礎問題が開きます。間違えたら解説を読み直してから、もう一度選んでください。</p></div>`);
      const ok = new Set();
      u.check.forEach((q, qi) => {
        const box = el(`<div class="q"><p class="qt">${qi + 1}. ${fmt(q.q)}</p><div class="choices"></div><div class="fb"></div></div>`);
        const order = shuffle(q.c.map((t, i) => i));
        if (S.checked[u.id]) ok.add(qi);
        for (const i of order) {
          const b = el(`<button type="button" class="choice">${fmt(q.c[i])}</button>`);
          if (S.checked[u.id] && i === q.a) b.classList.add('ok');
          b.onclick = () => {
            if (ok.has(qi)) return;
            const fb = $('.fb', box);
            if (i === q.a) {
              b.classList.add('ok'); ok.add(qi);
              box.querySelectorAll('.choice.ng').forEach((x) => x.classList.add('dim'));
              fb.innerHTML = `<p class="good">⭕ 正解。${fmt(q.why)}</p>`;
              if (ok.size === u.check.length && !S.checked[u.id]) { S.checked[u.id] = true; save(); paint(); go3.scrollIntoView({ behavior: 'smooth' }); }
            } else {
              b.classList.add('ng');
              fb.innerHTML = `<p class="bad">❌ ちがいます。${fmt(q.why)}</p>`;
              fb.append(reread(u, q.sec, () => { const d = lesson.querySelector(`[data-i="${q.sec}"]`); d.open = true; d.scrollIntoView({ behavior: 'smooth' }); }));
            }
          };
          $('.choices', box).append(b);
        }
        c.append(box);
      });
      if (S.checked[u.id]) c.append(el('<p class="good">✅ 理解チェック合格</p>'));
      chk.append(c);
    }
    paint();
    if (openSec != null) { const d = lesson.querySelector(`[data-i="${openSec}"]`); if (d) { d.open = true; d.scrollIntoView(); } }
  }
  function reread(u, sec, fn) {
    const b = el(`<button type="button" class="btn small">📖 解説「${u.lesson[sec].h}」を読み直す</button>`);
    b.onclick = fn || (() => go('unit', u.id, sec));
    return b;
  }

  // ---- 問題を解く(基礎問題・復習) ----
  // opt: {unit} = その単元の基礎問題 / {ids:[問題id]} = 復習
  function viewQuiz(opt) {
    const items = opt.ids
      ? opt.ids.map((id) => { const [uid, i] = id.split(/-(?=\d+$)/); const u = unitOf(uid); return { u, q: u.quiz[+i], id }; })
      : unitOf(opt.unit).quiz.map((q, i) => ({ u: unitOf(opt.unit), q, id: qid(unitOf(opt.unit), i) })).filter((it, _, a) => !opt.rest || !S.res[it.id] || a.every((x) => S.res[x.id]));
    let k = 0, score = 0;
    const back = el(`<button class="btn small back" type="button">← ${opt.unit ? '単元に戻る' : '復習に戻る'}</button>`);
    back.onclick = () => (opt.unit ? go('unit', opt.unit) : go('review'));
    main.append(back);
    const box = el('<div></div>');
    main.append(box);

    function show() {
      box.innerHTML = '';
      if (k >= items.length) return finish();
      const { u, q, id } = items[k];
      const c = el(`<div class="card quiz"><p class="muted small">${opt.unit ? '③ 基礎問題' : '復習'} ${k + 1}/${items.length}${opt.ids ? `・${u.title}` : ''}</p>
        <p class="qt">${fmt(q.q)}</p><div class="choices"></div><div class="fb"></div></div>`);
      const fb = $('.fb', c);
      const next = el(`<button class="btn primary" type="button">${k + 1 < items.length ? '次の問題 →' : '結果を見る'}</button>`);
      next.onclick = () => { k++; show(); window.scrollTo(0, 0); };
      const record = (ok) => { S.res[id] = ok ? 'ok' : 'ng'; save(); if (ok) score++; };
      if (q.c) {
        for (const i of shuffle(q.c.map((t, i) => i))) {
          const b = el(`<button type="button" class="choice">${fmt(q.c[i])}</button>`);
          b.onclick = () => {
            if (c.dataset.done) return;
            c.dataset.done = '1';
            const ok = i === q.a;
            record(ok);
            c.querySelectorAll('.choice').forEach((x, j) => x.classList.add('dim'));
            b.classList.remove('dim'); b.classList.add(ok ? 'ok' : 'ng');
            [...c.querySelectorAll('.choice')].find((x) => x.innerHTML === fmt(q.c[q.a])).classList.replace('dim', 'ok');
            fb.innerHTML = ok ? `<p class="good">⭕ 正解。${fmt(q.why)}</p>` : `<p class="bad">❌ ちがいます。${fmt(q.why)}</p>`;
            if (!ok) fb.append(reread(u, q.sec));
            fb.append(next);
          };
          $('.choices', c).append(b);
        }
      } else {
        const show = el('<button class="btn primary" type="button">自分で答えを考えてから → 答えを見る</button>');
        show.onclick = () => {
          show.remove();
          fb.innerHTML = `<div class="model">${fmt(q.ans)}</div><p class="muted small">採点のポイント: ${fmt(q.why)}</p><p>書けましたか?</p>`;
          const row = el('<div class="row"><button class="btn ok" type="button">⭕ できた</button><button class="btn ng" type="button">❌ できなかった</button></div>');
          row.children[0].onclick = () => { record(true); row.remove(); fb.append(next); };
          row.children[1].onclick = () => { record(false); row.remove(); fb.append(reread(u, q.sec), next); };
          fb.append(row);
        };
        $('.choices', c).append(show);
      }
      box.append(c);
    }
    function finish() {
      const c = el(`<div class="card center"><h2>結果</h2><p class="big"><b>${score}</b> / ${items.length} 正解</p><div class="row center"></div></div>`);
      const ng = items.filter((it) => S.res[it.id] === 'ng').map((it) => it.id);
      if (ng.length) {
        const b = el(`<button class="btn primary" type="button">間違えた ${ng.length} 問をもう一度</button>`);
        b.onclick = () => go('quiz', { ids: ng, unit: opt.unit });
        $('.row', c).append(b);
      } else c.append(el('<p class="good">全問正解! 🎉</p>'));
      const b2 = el(`<button class="btn" type="button">${opt.unit ? '単元に戻る' : '今日に戻る'}</button>`);
      b2.onclick = () => (opt.unit ? go('unit', opt.unit) : go('today'));
      $('.row', c).append(b2);
      box.append(c);
      if (opt.unit) box.append(nextCard());
    }
    show();
  }

  // ---- 過去問 ----
  let pastYear = PAST[0].year;
  function viewPast(opt) {
    const head = el('<div class="card"><h2>過去問</h2><p class="muted small">自分で答えを考えてから「答えを見る」。できたか自分で採点します(×は「復習」に入る)。</p><div class="chips"></div></div>');
    for (const p of PAST) {
      const b = el(`<button type="button" class="chip ${p.year === pastYear ? 'on' : ''}">${p.year}</button>`);
      b.onclick = () => { pastYear = p.year; go('past'); };
      $('.chips', head).append(b);
    }
    main.append(head);
    if (opt && opt.set) return viewPastSet(opt);
    const p = PAST.find((x) => x.year === pastYear);
    main.append(el(`<p class="muted small">${p.label}</p>`));
    p.items.forEach((it, i) => main.append(pastItem(p, it, i)));
    const nx = el('<div></div>');
    main.append(nx);
    onPastMark = () => {
      nx.innerHTML = '';
      if (p.items.every((it, i) => S.past[`${p.year}-${i}`])) { nx.append(el(`<p class="good center">✅ ${p.year} は全部採点しました</p>`)); nx.append(nextCard()); }
    };
    onPastMark();
    if (opt && opt.rest) { const i = p.items.findIndex((it, i) => !S.past[`${p.year}-${i}`]); if (i > 0) document.getElementById(`past-${p.year}-${i}`)?.scrollIntoView(); }
  }
  // 今日の範囲 / まとめ問題: 年ごとの見出しを付けて並べる
  function viewPastSet(opt) {
    const st = opt.set;
    const its = st.mock ? mockItems({ years: st.years }) : rangeItems(st.units);
    const mk = st.mock;
    const isDone = ([p, it, i]) => (mk ? S.mock[`${mk}|${p.year}-${i}`] : S.past[`${p.year}-${i}`]);
    main.append(el(`<div class="card set-head"><h2>${mk ? '🏁 ' : '📝 '}${st.label}(${its.length}問)</h2><p class="muted small">${mk ? '本番と同じ形で年ごとに通して解く。ここの⭕/❌は毎日の採点とは別に記録します(❌は「復習」に入る)。' : '今日の単元(' + st.units.map((id) => unitOf(id).title).join('・') + ')の問題を、全部の年から集めました。'}</p></div>`));
    let last = '';
    for (const [p, it, i] of its) {
      if (p.year !== last) { last = p.year; main.append(el(`<h3 class="set-year">${p.year}: ${p.label}</h3>`)); }
      main.append(pastItem(p, it, i, mk));
    }
    const nx = el('<div></div>');
    main.append(nx);
    onPastMark = () => {
      nx.innerHTML = '';
      if (its.every(isDone)) { nx.append(el(`<p class="good center">✅ ${st.label}は全部採点しました</p>`)); nx.append(nextCard()); }
    };
    onPastMark();
    if (opt.rest) { const f = its.findIndex((x) => !isDone(x)); if (f > 0) { const [p, , i] = its[f]; document.getElementById(`past-${p.year}-${i}`)?.scrollIntoView(); } }
  }
  // 過去問の答え: 模範解答(書く答え)と解説(なぜ・覚え方)
  const modelOf = (it) => it.model || it.ans || unitOf(it.unit).lesson[it.sec ?? 0].html;
  const LIST_EXP = '名前をタップすると、その化合物の「名前の作り方」(手順)が出ます。基本の流れ: ① 陽性の元素(陽イオン)を前、陰性の元素(陰イオン)を後ろに書く ② 日本語名は後ろから読む(陰性の部分「〜化」「〜酸」→ 陽性の部分)③ 数は倍数接頭語(一・二・三…/mono・di・tri…)か、酸化数(ローマ数字)で表す。くわしくは「名前ドリル」の「名前の作り方(全体の流れ)」へ。';
  const expOf = (it) => it.exp || (it.list ? LIST_EXP : `くわしくは単元「${unitOf(it.unit).title}」の解説「${unitOf(it.unit).lesson[it.sec ?? 0].h}」を読み直す。`);
  function pastItem(p, it, i, mk) {
    const id = `${p.year}-${i}`;
    const u = unitOf(it.unit);
    const cur = mk ? S.mock[`${mk}|${id}`] : S.past[id];
    const mark = cur === 'ok' ? '<span class="good">⭕</span>' : cur === 'ng' ? '<span class="bad">❌</span>' : '';
    const c = el(`<div class="card past" id="past-${id}"><p class="qt">${i + 1}. ${fmt(it.q)} ${mark}</p><div class="ans"></div></div>`);
    const ans = $('.ans', c);
    const b = el('<button class="btn" type="button">答えを見る</button>');
    b.onclick = () => {
      b.remove();
      if (it.list) {
        const t = el('<table class="tbl names"><tr><th>式</th><th>名前(タップで表示)</th></tr></table>');
        for (const f of it.list) {
          const cp = CMP[f];
          const tr = el(`<tr><td class="f">${chem(f)}</td><td class="hide"><span class="tap">タップ</span><span class="nm">${cp.ja}<br><i>${cp.en}</i>${cp.note ? `<br><span class="muted small">${fmt(cp.note)}</span>` : ''}${cp.how ? `<details class="how"><summary>名前の作り方</summary>${howList(cp)}</details>` : ''}</span></td></tr>`);
          tr.onclick = () => tr.children[1].classList.remove('hide');
          t.append(tr);
        }
        const all = el('<button class="btn small" type="button">全部表示</button>');
        all.onclick = () => t.querySelectorAll('.hide').forEach((x) => x.classList.remove('hide'));
        ans.append(el('<h4 class="ans-h">✍️ 模範解答</h4>'), all, t);
      } else {
        ans.append(el('<h4 class="ans-h">✍️ 模範解答<span class="muted small">(試験ではこう書く)</span></h4>'));
        if (it.haz) ans.append(hazTable());
        else ans.append(el(`<div class="model">${fmt(modelOf(it))}</div>`));
      }
      ans.append(el(`<div class="exp"><h4 class="ans-h">💡 解説</h4><div>${fmt(expOf(it))}</div></div>`));
      const row = el('<div class="row"><button class="btn ok" type="button">⭕ できた</button><button class="btn ng" type="button">❌ できなかった</button></div>');
      // まとめ問題の採点は S.mock にも記録し、S.past(復習)も最新の結果にする
      const markIt = (v) => { if (mk) S.mock[`${mk}|${id}`] = v; S.past[id] = v; save(); c.replaceWith(pastItem(p, it, i, mk)); onPastMark?.(); };
      row.children[0].onclick = () => markIt('ok');
      row.children[1].onclick = () => markIt('ng');
      ans.append(row, reread(u, it.sec ?? 0));
    };
    ans.append(b);
    return c;
  }
  function hazTable() {
    const t = el('<table class="tbl haz"><tr><th>物質</th><th>消防法</th><th>毒物</th><th>劇物</th></tr></table>');
    for (const [name, k, note] of HAZ) {
      const m = (x) => (k.includes('?') ? '?' : k.includes(x) ? '○' : '');
      t.append(el(`<tr class="${k.includes('?') ? 'q' : ''}"><td>${name}${note ? `<br><span class="muted small">${note}</span>` : ''}</td><td>${m('fire')}</td><td>${m('doku')}</td><td>${m('geki')}</td></tr>`));
    }
    const w = el('<div></div>');
    w.append(t, el('<p class="todo small">? は授業の答えで確かめる。濃度で変わるもの(%付き)に注意。</p>'));
    return w;
  }

  // ---- 復習 ----
  function viewReview() {
    const ids = Object.keys(S.res).filter((k) => S.res[k] === 'ng' && (() => { const [uid, i] = k.split(/-(?=\d+$)/); return unitOf(uid)?.quiz[+i]; })());
    const c = el(`<div class="card"><h2>間違えた基礎問題 ${ids.length}問</h2></div>`);
    if (ids.length) {
      const b = el('<button class="btn primary" type="button">まとめて解き直す</button>');
      b.onclick = () => go('quiz', { ids: shuffle(ids) });
      c.append(b);
      const ul = el('<ul class="small"></ul>');
      for (const k of ids) { const [uid, i] = k.split(/-(?=\d+$)/); ul.append(el(`<li>${unitOf(uid).title}: ${fmt(unitOf(uid).quiz[+i].q)}</li>`)); }
      c.append(ul);
    } else c.append(el('<p class="muted">ありません。基礎問題を解くと、間違えた問題がここに集まります。</p>'));
    main.append(c);
    const pk = Object.keys(S.past).filter((k) => S.past[k] === 'ng');
    const c2 = el(`<div class="card"><h2>できなかった過去問 ${pk.length}問</h2></div>`);
    if (!pk.length) c2.append(el('<p class="muted">ありません。</p>'));
    for (const k of pk) {
      const [y, i] = k.split('-');
      const p = PAST.find((x) => x.year === y);
      const it = p?.items[+i];
      if (!it) continue;
      c2.append(pastItem(p, it, +i));
    }
    main.append(c2);
    const nk = COMPOUNDS.filter((cp) => S.name[cp.f] === 'ng');
    const c3 = el(`<div class="card"><h2>名前ドリルで❌ ${nk.length}問</h2></div>`);
    if (nk.length) {
      const b = el('<button class="btn primary" type="button">❌だけ練習する</button>');
      b.onclick = () => go('drill', { cat: 'ng', dir: 'f2n' });
      c3.append(b);
    } else c3.append(el('<p class="muted">ありません。</p>'));
    main.append(c3);
  }

  // ---- 名前ドリル ----
  const howList = (cp) => `<ol class="how-steps">${cp.how.map((h) => `<li>${fmt(h)}</li>`).join('')}</ol>`;
  const drillPool = (cat) => COMPOUNDS.filter((cp) => cp.how && (cat === 'all' || (cat === 'ng' ? S.name[cp.f] === 'ng' : cp.cat === cat)));
  function namesCard() {
    const all = COMPOUNDS.filter((cp) => cp.how);
    const ok = all.filter((cp) => S.name[cp.f] === 'ok').length;
    const c = el(`<div class="card names-card"><h2>🏷️ 名前ドリル</h2><p class="muted small">化学式 → 名前を答えて、1問ずつ「名前の作り方」を確かめる。全 ${all.length} 問・⭕ ${ok} 問</p><button class="btn primary" type="button">名前ドリルへ</button></div>`);
    $('button', c).onclick = () => go('names');
    return c;
  }
  let drillDir = 'f2n';
  function viewNames() {
    const back = el('<button class="btn small back" type="button">← 基礎から</button>');
    back.onclick = () => go('units');
    main.append(back);
    const g = el(`<details class="card guide"><summary>📘 名前の作り方(全体の流れ)</summary><div class="body">${fmt(NAME_GUIDE)}</div></details>`);
    const yy = el('<div class="card"></div>');
    yy.append(ytBox(NAME_CATS.flatMap((c) => YT[c.id] || []), '📺 わからなかったら動画で(種類別)'));
    main.append(g, yy);
    const c = el(`<div class="card"><h2>🏷️ 名前ドリル</h2>
      <p class="muted small">答えを頭の中(か紙)に書いてから「答えを見る」。名前の作り方を読んで、⭕/❌ を自分で付けます。❌は「復習」に集まります。</p>
      <p><b>向き</b></p><div class="chips dir"></div>
      <p><b>種類を選んで始める</b></p><div class="list cats"></div></div>`);
    for (const [d, label] of [['f2n', '化学式 → 名前'], ['n2f', '名前 → 化学式']]) {
      const b = el(`<button type="button" class="chip ${drillDir === d ? 'on' : ''}">${label}</button>`);
      b.onclick = () => { drillDir = d; go('names'); };
      $('.dir', c).append(b);
    }
    for (const cat of [...NAME_CATS, { id: 'all', label: '全部まぜる' }, { id: 'ng', label: '❌だった問題だけ' }]) {
      const pool = drillPool(cat.id);
      const ok = pool.filter((cp) => S.name[cp.f] === 'ok').length;
      const b = el(`<button type="button" class="unit-row"><span class="t"><b>${cat.label}</b></span><span class="st ${pool.length && ok === pool.length ? 'done' : ok ? 'part' : ''}">⭕ ${ok}/${pool.length}</span></button>`);
      b.disabled = !pool.length;
      b.onclick = () => go('drill', { cat: cat.id, dir: drillDir });
      $('.cats', c).append(b);
    }
    main.append(c);
    const t = el('<details class="card"><summary>📋 一覧で見る(作り方つき)</summary></details>');
    for (const cat of NAME_CATS) {
      t.append(el(`<h3>${cat.label}</h3>`));
      // ルールごとに: ルールの説明 → そのルールの化合物
      for (const r of NAME_RULES[cat.id] || []) {
        t.append(el(`<div class="rule-point small"><b>📘 ${r.title}</b><br>${fmt(r.point)}</div>`));
        const tb = el('<table class="tbl names"></table>');
        for (const cp of drillPool(cat.id).filter((x) => RULE_OF[x.f] === r)) tb.append(el(`<tr><td class="f">${chem(cp.f)}</td><td>${cp.ja}<br><i>${cp.en}</i><details class="how"><summary>名前の作り方</summary>${howList(cp)}</details></td></tr>`));
        t.append(tb);
      }
    }
    main.append(t);
  }
  // 化学式に出てくる元素の読み方(日本語・英語)
  function elemTable(fs) {
    const set = [...new Set(fs.flatMap((f) => f.match(/[A-Z][a-z]?/g) || []))].filter((e) => ELEM[e]);
    if (!set.length) return '';
    return `<details class="elems small"><summary>🔤 出てくる元素の読み方</summary><table class="tbl">${set.map((e) => `<tr><td class="f">${e}</td><td>${ELEM[e]}</td></tr>`).join('')}</table></details>`;
  }
  function viewDrill(opt) {
    const pool0 = drillPool(opt.cat);
    const fresh = pool0.filter((cp) => !S.name[cp.f]);
    // ルールの順に並べる(同じルールの中はシャッフル)。ルールが変わるところで先に「ルールと例題」を出す
    const ruleIdx = (cp) => { const r = RULE_OF[cp.f]; return r ? NAME_CATS.findIndex((c) => c.id === r.cat) * 100 + NAME_RULES[r.cat].indexOf(r) : 9999; };
    const items = shuffle(opt.rest && opt.cat !== 'ng' && fresh.length ? fresh : pool0).sort((x, y) => ruleIdx(x) - ruleIdx(y));
    const seen = new Set();
    const label = [...NAME_CATS, { id: 'all', label: '全部' }, { id: 'ng', label: '❌だった問題' }].find((c) => c.id === opt.cat).label;
    let k = 0, score = 0;
    const back = el('<button class="btn small back" type="button">← 名前ドリル</button>');
    back.onclick = () => go('names');
    main.append(back);
    const box = el('<div></div>');
    main.append(box);
    function show() {
      box.innerHTML = '';
      if (k >= items.length) {
        const c = el(`<div class="card center"><h2>結果</h2><p class="big"><b>${score}</b> / ${items.length} できた</p><div class="row center"></div></div>`);
        const ng = items.filter((cp) => S.name[cp.f] === 'ng').length;
        if (ng) { const b = el(`<button class="btn primary" type="button">❌の ${ng} 問をもう一度</button>`); b.onclick = () => go('drill', { cat: 'ng', dir: opt.dir }); $('.row', c).append(b); }
        else c.append(el('<p class="good">全部できた! 🎉</p>'));
        const b2 = el('<button class="btn" type="button">名前ドリルに戻る</button>');
        b2.onclick = () => go('names');
        $('.row', c).append(b2);
        box.append(c);
        box.append(nextCard());
        return;
      }
      const cp = items[k];
      const r = RULE_OF[cp.f];
      if (r && !seen.has(r.id)) {
        const n = items.filter((x) => RULE_OF[x.f] === r).length;
        const rs = NAME_RULES[r.cat];
        const rc = el(`<div class="card rule"><p class="muted small">名前ドリル(${label}) — 次の ${n} 問で使うルール(${NAME_CATS.find((c) => c.id === r.cat).label} ${rs.indexOf(r) + 1}/${rs.length})</p>
          ${seen.size === 0 ? `<details class="basics" open><summary>🔰 はじめての人へ: まずこれだけ(用語の説明)</summary>${fmt(NAME_BASICS)}</details>` : ''}
          <h2>📘 ${r.title}</h2>
          ${r.easy ? `<div class="easy"><b>🔰 やさしく言うと</b><br>${fmt(r.easy)}</div>` : ''}
          <details class="rule-more"><summary class="small">くわしいルール</summary><div class="rule-point">${fmt(r.point)}</div></details>
          ${elemTable([r.ex.f, ...r.list])}
          <p class="small"><b>考える順番</b></p><ol class="hint-steps">${r.steps.map((s) => `<li>${fmt(s)}</li>`).join('')}</ol>
          <div class="model"><p class="small"><b>例題</b></p><p class="drill-f">${chem(r.ex.f)}</p><ol class="how-steps">${r.ex.steps.map((s) => `<li>${fmt(s)}</li>`).join('')}</ol></div>
          <button class="btn primary" type="button">このルールで問題を解く ▶</button></div>`);
        $('button', rc).onclick = () => { seen.add(r.id); show(); window.scrollTo(0, 0); };
        box.append(rc);
        return;
      }
      const q = opt.dir === 'n2f' ? `<p class="qt">${cp.ja.split(' / ')[0]}</p><p class="muted small">${cp.en.split(' / ')[0]}</p><p class="muted small">→ 化学式は?</p>` : `<p class="drill-f">${chem(cp.f)}</p><p class="muted small">→ 日本語の名前と英語の名前は?</p>`;
      const hint = r ? `<details class="rule-hint" open><summary class="small">📘 ルール: ${r.title}(この順番で考える)</summary><ol class="hint-steps">${r.steps.map((s) => `<li>${fmt(s)}</li>`).join('')}</ol>${r.easy ? `<details class="small"><summary>🔰 わからないとき</summary><p>${fmt(r.easy)}</p>${elemTable([cp.f])}</details>` : ''}</details>` : '';
      const c = el(`<div class="card quiz drill"><p class="muted small">名前ドリル(${label}) ${k + 1}/${items.length}</p>${q}${hint}<div class="fb"></div></div>`);
      const fb = $('.fb', c);
      const b = el('<button class="btn primary" type="button">答えを見る</button>');
      b.onclick = () => {
        b.remove();
        fb.append(el(`<div class="model">${opt.dir === 'n2f' ? `<p class="drill-f">${chem(cp.f)}</p>` : ''}<p><b>${cp.ja}</b><br><i>${cp.en}</i></p>${cp.note ? `<p class="muted small">${fmt(cp.note)}</p>` : ''}<p class="small"><b>名前の作り方</b></p>${howList(cp)}</div>`));
        if (YT[cp.cat]) fb.append(ytBox(YT[cp.cat]));
        const row = el('<div class="row"><button class="btn ok" type="button">⭕ できた</button><button class="btn ng" type="button">❌ できなかった</button></div>');
        const next = (ok) => { S.name[cp.f] = ok ? 'ok' : 'ng'; save(); if (ok) score++; k++; show(); window.scrollTo(0, 0); };
        row.children[0].onclick = () => next(true);
        row.children[1].onclick = () => next(false);
        fb.append(row);
      };
      fb.append(b);
      box.append(c);
    }
    show();
  }

  // ---- 直前まとめ ----
  function viewCram() {
    main.append(el('<div class="card"><h2>直前まとめ</h2><p class="muted small">試験の朝はこれだけ見る。</p></div>'));
    for (const u of UNITS) {
      const c = el(`<details class="card"><summary>${u.icon} ${u.title}</summary><ul>${u.sum.map((s) => `<li>${fmt(s)}</li>`).join('')}</ul></details>`);
      main.append(c);
    }
    const n = el('<details class="card"><summary>🏷️ 化合物の名前(過去問に出たもの全部)</summary></details>');
    const t = el('<table class="tbl names"><tr><th>式</th><th>日本語 / 英語</th></tr></table>');
    for (const cp of COMPOUNDS.filter((x) => !x.drillOnly)) t.append(el(`<tr><td class="f">${chem(cp.f)}</td><td>${cp.ja}<br><i>${cp.en}</i></td></tr>`));
    n.append(t);
    main.append(n);
    const h = el('<details class="card"><summary>⚖️ 消防法・毒物・劇物の表</summary></details>');
    h.append(hazTable());
    main.append(h);
  }

  // ---- 日ごとのレジュメ(授業ノート)。印刷 → 「PDFとして保存」でPDFにもできる ----
  function viewPrint(d, full) {
    const plan = PLAN.find((p) => p.d === d) || PLAN[0];
    const i = PLAN.indexOf(plan);
    const bar = el(`<div class="card no-print print-bar"><button class="btn small back" type="button">← 今日</button>
      <button class="btn primary" type="button">🖨️ 印刷 / PDFに保存</button>
      <a class="btn" href="pdf/${plan.d}${full ? '-full' : ''}.pdf" target="_blank" rel="noopener">📥 PDFファイルを開く</a>
      <div class="chips mode"><button type="button" class="chip ${full ? '' : 'on'}">🗒️ まとめ版(A4 2〜4ページ)</button><button type="button" class="chip ${full ? 'on' : ''}">📚 くわしい版(解説全部・枚数が多い)</button></div>
      <p class="muted small">iPhone: 「印刷 / PDFに保存」→ 共有ボタン →「ファイルに保存」でPDFになります。うまくいかないときは「PDFファイルを開く」。</p>
      <div class="chips days"></div></div>`);
    const btns = bar.querySelectorAll('button');
    btns[0].onclick = () => go('today');
    btns[1].onclick = () => window.print();
    const mb = bar.querySelectorAll('.mode button');
    mb[0].onclick = () => go('print', plan.d, false);
    mb[1].onclick = () => go('print', plan.d, true);
    PLAN.forEach((p) => { const b = el(`<button type="button" class="chip ${p === plan ? 'on' : ''}">${dayLabel(p.d)}</button>`); b.onclick = () => go('print', p.d, full); $('.chips.days', bar).append(b); });
    main.append(bar);
    const doc = el(`<article class="resume ${full ? '' : 'short'}"></article>`);
    const units = plan.units.map(unitOf);
    const final = !units.length;
    doc.append(el(`<header class="r-head"><div class="r-sub">教科教育法「理科I」化学 試験対策レジュメ(試験 ${dayLabel(EXAM_DATE)})</div>
      <h1>${i + 1}日目 ${dayLabel(plan.d)} ${final ? (plan.d === EXAM_DATE ? '試験当日の朝チェック' : '総まとめノート') : units.map((u) => u.title).join('・')}</h1>
      ${plan.note ? `<p class="r-note">${plan.note}</p>` : ''}
      <ul class="r-todo">${dayTasks(plan).map((x) => `<li>☐ ${x.label}</li>`).join('')}</ul></header>`));
    const sumBox = (u) => `<div class="r-sum"><b>✅ 要点まとめ(${u.title})</b><ul>${u.sum.map((s) => `<li>${fmt(s)}</li>`).join('')}</ul></div>`;
    const namesTbl = (list, how) => `<table class="tbl names r-names"><tr><th>式</th><th>日本語 / 英語</th>${how ? '<th>名前の作り方</th>' : ''}</tr>${list.map((cp) => `<tr><td class="f">${chem(cp.f)}</td><td>${cp.ja}<br><i>${cp.en}</i></td>${how ? `<td>${cp.how ? howList(cp) : ''}</td>` : ''}</tr>`).join('')}</table>`;
    // まとめ版: 要点・過去問(同じ問題は1つにまとめる)・名前の表・メモ欄だけ。2段組みで枚数を少なく
    const memoOf = (u) => u.lesson.map((l, k) => [l, S.memo[`${u.id}-${k}`]]).filter(([, m]) => m).map(([l, m]) => `<div class="r-mine"><b>${fmt(l.h)}</b>: ${esc(m).replace(/\n/g, '<br>')}</div>`).join('');
    const pastShort = (list) => {
      const g = new Map();
      for (const [p, it] of list) {
        const k = it.list ? 'list' : it.haz ? 'haz' : it.ans ? it.q.replace(/[\s、。,.「」()()]/g, '').slice(0, 24) : it.model ? it.model.slice(0, 60) : `${it.unit}-${it.sec ?? 0}`;
        if (!g.has(k)) g.set(k, { it, years: [] });
        if (!g.get(k).years.includes(p.year)) g.get(k).years.push(p.year);
      }
      return [...g.values()].map(({ it, years }) => {
        const u = unitOf(it.unit);
        const ans = it.list ? '→ 下の「名前」の表' : it.haz ? '→ 下の「消防法・毒物・劇物の表」' : it.model || it.ans ? fmt(it.model || it.ans) : `→ くわしい版「${fmt(u.lesson[it.sec ?? 0].h)}」`;
        return `<li><span class="r-y">${years.join('・')}</span> ${it.list ? '化学式の名前を答える問題' : fmt(it.q)}<div class="r-a">${ans}</div></li>`;
      }).join('');
    };
    const namesShort = (list) => `<table class="r-nm">${list.map((cp) => `<tr><td class="f">${chem(cp.f)}</td><td>${cp.ja}</td><td><i>${cp.en}</i></td></tr>`).join('')}</table>`;
    if (!full && !final) {
      for (const u of units) {
        const s = el(`<section class="r-u2"><h2>${u.icon} ${u.title} <span class="r-exams">${u.exams}</span></h2><ul class="r-pts">${u.sum.map((x) => `<li>${fmt(x)}</li>`).join('')}</ul></section>`);
        const mine = memoOf(u);
        if (mine) s.append(el(`<div class="r-memo"><b>✏️ 自分のメモ</b>${mine}</div>`));
        const pl = rangeItems([u.id]);
        if (pl.length) s.append(el(`<div><h3>📝 過去問に出た問題(${pl.length}問 → 同じものをまとめて)</h3><ol class="r-pl">${pastShort(pl)}</ol></div>`));
        doc.append(s);
      }
      const nm = new Map();
      for (const c of (plan.drill || []).filter((c) => NAME_CATS.some((x) => x.id === c))) for (const cp of drillPool(c)) if (!cp.drillOnly) nm.set(cp.f, cp);
      for (const [, it] of rangeItems(plan.units)) for (const f of it.list || []) if (CMP[f]) nm.set(f, CMP[f]);
      if (nm.size) doc.append(el(`<section class="r-u2"><h2>🏷️ 名前(${nm.size})</h2>${namesShort([...nm.values()])}</section>`));
      if (rangeItems(plan.units).some(([, it]) => it.haz)) { const h = el('<section class="r-u2"><h2>⚖️ 消防法・毒物・劇物の表</h2></section>'); h.append(hazTable()); doc.append(h); }
      doc.append(el('<section class="r-u2 r-free"><h2>✏️ メモ(授業・解説を見ながら)</h2><div class="r-lines big"></div></section>'));
    } else if (!full) {
      const s = el('<section class="r-u2"><h2>⚡ 全単元の要点</h2></section>');
      for (const u of UNITS) s.append(el(`<div><h3>${u.icon} ${u.title}</h3><ul class="r-pts">${u.sum.map((x) => `<li>${fmt(x)}</li>`).join('')}</ul></div>`));
      doc.append(s);
      doc.append(el(`<section class="r-u2"><h2>🏷️ 化合物の名前(過去問に出たもの全部)</h2>${namesShort(COMPOUNDS.filter((x) => !x.drillOnly))}</section>`));
      const h = el('<section class="r-u2"><h2>⚖️ 消防法・毒物・劇物の表</h2></section>');
      h.append(hazTable());
      doc.append(h);
    } else if (!final) {
      for (const u of units) {
        const s = el(`<section class="r-unit"><h2>${u.icon} ${u.title}</h2><p class="r-exams">${u.exams}</p></section>`);
        s.append(el(sumBox(u)));
        u.lesson.forEach((l, k) => { const m = S.memo[`${u.id}-${k}`]; s.append(el(`<div class="r-lesson"><h3>${k + 1}. ${fmt(l.h)}</h3><div>${fmt(l.html)}</div><div class="r-memo"><b>✏️ メモ</b>${m ? `<div class="r-mine">${esc(m).replace(/\n/g, '<br>')}</div>` : ''}<div class="r-lines"></div></div></div>`)); });
        const qs = [...u.check, ...u.quiz];
        s.append(el(`<div class="r-quiz"><h3>確認問題(答えは下)</h3><ol>${qs.map((q) => `<li>${fmt(q.q)}${q.c ? `<div class="r-ch">${q.c.map((c, j) => `(${'アイウエオカキク'[j]}) ${fmt(c)}`).join(' ')}</div>` : ''}</li>`).join('')}</ol>
          <h4>答え</h4><ol class="r-ans">${qs.map((q) => `<li>${q.c ? `(${'アイウエオカキク'[q.a]}) ${fmt(q.c[q.a])}` : fmt(q.ans)}${q.why ? ` — ${fmt(q.why)}` : ''}</li>`).join('')}</ol></div>`));
        doc.append(s);
      }
      const cats = (plan.drill || []).filter((c) => NAME_CATS.some((x) => x.id === c));
      for (const c of cats) doc.append(el(`<section class="r-unit"><h2>🏷️ 名前: ${catLabel(c)}</h2>${namesTbl(drillPool(c), true)}</section>`));
      const rng = rangeItems(plan.units);
      if (rng.length) {
        const s = el(`<section class="r-unit"><h2>📝 今日の範囲の過去問と答え(${rng.length}問)</h2></section>`);
        for (const [p, it] of rng) {
          const u = unitOf(it.unit);
          const ans = it.list ? namesTbl(it.list.map((f) => CMP[f]).filter(Boolean)) : it.haz ? '<p>→ 下の「消防法・毒物・劇物の表」</p>' : it.model || it.ans ? fmt(it.model || it.ans) : `→ 上の「${u.title}」${(it.sec ?? 0) + 1}. ${fmt(u.lesson[it.sec ?? 0].h)}`;
          s.append(el(`<div class="r-past"><p class="qt"><span class="r-y">${p.year}</span> ${fmt(it.q)}</p><div class="r-a"><b>✍️ 模範解答:</b> ${ans}</div>${it.exp ? `<div class="r-e"><b>💡 解説:</b> ${fmt(it.exp)}</div>` : ''}</div>`));
        }
        if (rng.some(([, it]) => it.haz)) { const h = el('<div><h3>消防法・毒物・劇物の表</h3></div>'); h.append(hazTable()); s.append(h); }
        doc.append(s);
      }
    } else {
      const s = el('<section class="r-unit"><h2>⚡ 全単元の要点まとめ</h2></section>');
      for (const u of UNITS) s.append(el(sumBox(u)));
      doc.append(s);
      doc.append(el(`<section class="r-unit"><h2>🏷️ 化合物の名前(過去問に出たもの全部)</h2>${namesTbl(COMPOUNDS.filter((x) => !x.drillOnly))}</section>`));
      const h = el('<section class="r-unit"><h2>⚖️ 消防法・毒物・劇物の表</h2></section>');
      h.append(hazTable());
      doc.append(h);
    }
    doc.querySelectorAll('details').forEach((x) => { x.open = true; });
    main.append(doc);
  }

  window.__kagaku = { go, get state() { return S; }, reset() { S = load(); } };
  go('today');

  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js');
})();
