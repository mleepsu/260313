// 우리 둘만 — 화면과 동작. 데이터는 api(Supabase 또는 데모)를 통해서만 다룬다.
const $ = s => document.querySelector(s);
const HEART_PATH = 'M12 20.5c-5-3.4-8.5-6.6-8.5-10.4A4.6 4.6 0 0 1 12 7.3a4.6 4.6 0 0 1 8.5 2.8c0 3.8-3.5 7-8.5 10.4z';
const HEART = `<svg viewBox="0 0 24 24"><path d="${HEART_PATH}" stroke-linejoin="round"/></svg>`;
const SMILE = '<svg viewBox="0 0 24 24"><circle cx="11" cy="12.5" r="8.5"/><path d="M7.6 14.3a4 4 0 0 0 6.8 0" stroke-linecap="round"/><circle cx="8.3" cy="10.4" r=".6" fill="currentColor"/><circle cx="13.7" cy="10.4" r=".6" fill="currentColor"/><path d="M19.5 2.5v5M17 5h5" stroke-linecap="round"/></svg>';
const BUBBLE = '<svg viewBox="0 0 24 24"><path d="M20.5 11.5a8.5 8.5 0 0 1-12.6 7.4L3.5 20l1.2-4.1A8.5 8.5 0 1 1 20.5 11.5z" stroke-linejoin="round"/></svg>';

let api = null;
let posts = [], comments = [], likes = [], names = {};
const views = new Map();
let started = false;

/* ---------- 작은 도우미 ---------- */
const meId = () => api && api.me && api.me.id;
const nm = id => id === meId() ? (names[id] || '나') : (names[id] || '친구');
const ts = r => Date.parse(r.created_at);
const HEARTE = '❤️';
const REACTS = ['😂', '😍', '😮', '😢', '👏', '🔥'];
const emo = l => l.emoji || HEARTE;
const likeKey = l => l.post_id + '|' + l.user_id + '|' + emo(l);
const status = t => { $('#status').textContent = t; };
let statusTimer = 0;
const flash = t => { status(t); clearTimeout(statusTimer); statusTimer = setTimeout(() => status(''), 5000); };

function show(id) {
  for (const s of ['g-loading', 'g-setup', 'g-auth', 'g-denied', 'g-name']) $('#' + s).hidden = s !== id;
  $('#gate').hidden = false;
  $('#app').hidden = true;
}

function ago(t) {
  const d = (Date.now() - t) / 1000;
  if (d < 60) return '방금';
  if (d < 3600) return Math.floor(d / 60) + '분 전';
  if (d < 86400) return Math.floor(d / 3600) + '시간 전';
  const a = new Date(t), n = new Date();
  const days = Math.round((new Date(n.getFullYear(), n.getMonth(), n.getDate()) - new Date(a.getFullYear(), a.getMonth(), a.getDate())) / 864e5);
  if (days === 1) return '어제';
  if (days < 7) return days + '일 전';
  return (a.getFullYear() !== n.getFullYear() ? a.getFullYear() + '년 ' : '') + (a.getMonth() + 1) + '월 ' + a.getDate() + '일';
}

function errText(err, fallback) {
  const m = (err && (err.message || err.error_description)) || '';
  if (/Invalid login credentials/i.test(m)) return '이메일이나 비밀번호가 맞지 않아요.';
  if (/already registered|already exists/i.test(m)) return '이미 있는 계정이에요. 로그인해 주세요.';
  if (/Password should be/i.test(m)) return '비밀번호는 6자 이상이어야 해요.';
  if (/Email not confirmed/i.test(m)) return '메일함에서 인증 링크를 먼저 눌러 주세요.';
  if (/rate limit/i.test(m)) return '요청이 너무 많아요. 잠시 후 다시 해 주세요.';
  if (/row-level security|violates|permission/i.test(m)) return fallback + ' 권한이 없어요.';
  if (/Failed to fetch|NetworkError|Load failed/i.test(m)) return '인터넷 연결을 확인해 주세요.';
  return fallback + (m ? ' (' + m + ')' : '');
}

/* ---------- 미디어 ---------- */
function mediaEl(p, controls) {
  let el;
  if (p.kind === 'video') {
    el = document.createElement('video');
    el.playsInline = true; el.preload = 'metadata';
    if (controls) el.controls = true; else el.muted = true;
  } else {
    el = document.createElement('img');
    el.alt = p.caption || '사진'; el.loading = 'lazy'; el.decoding = 'async';
  }
  if (p.path) api.mediaUrl(p.path).then(u => { if (u) el.src = p.kind === 'video' ? u + '#t=0.1' : u; }).catch(() => {});
  return el;
}

/* ---------- 게시물 한 장 ---------- */
function makePost(p) {
  const el = document.createElement('article');
  el.className = 'post';
  el.id = 'p-' + p.id;
  el.style.setProperty('--r', ((p.id.charCodeAt(p.id.length - 1) % 5) - 2) * 0.35 + 'deg');
  el.innerHTML = `<div class="ph"><span class="av"></span><div class="who"><b></b><time></time></div><button class="more" aria-label="더보기" hidden>⋯</button><div class="menu" hidden></div></div>
  <div class="print"><div class="shot"></div><p class="cap"></p></div>
  <div class="acts"><button class="ib like" aria-pressed="false" aria-label="좋아요">${HEART}</button><button class="ib rb" aria-label="반응 남기기" aria-expanded="false">${SMILE}</button><button class="ib cb" aria-label="댓글 달기">${BUBBLE}</button><span class="lc"></span></div>
  <div class="picker" hidden></div>
  <div class="pills"></div>
  <ul class="cmts"></ul>
  <form class="cf"><input id="c-${p.id}" maxlength="300" autocomplete="off" enterkeyhint="send" placeholder="댓글 달기…" aria-label="댓글"><button disabled>게시</button></form>`;
  const q = s => el.querySelector(s);
  const r = { el, av: q('.av'), nm: q('.who b'), tm: q('.who time'), more: q('.more'), menu: q('.menu'), shot: q('.shot'),
    cap: q('.cap'), like: q('.like'), rb: q('.rb'), pk: q('.picker'), pills: q('.pills'), lc: q('.lc'), cm: q('.cmts'), form: q('.cf'), inp: q('.cf input'), send: q('.cf button') };

  if (p.kind === 'text') {
    r.shot.className = 'shot note';
    const t = document.createElement('p');
    t.textContent = p.caption || '';
    t.classList.toggle('long', (p.caption || '').length > 80);
    r.shot.appendChild(t);
    r.cap.hidden = true;
  } else {
    const ratio = p.width && p.height ? Math.max(0.8, Math.min(1.91, p.width / p.height)) : 1;
    r.shot.style.aspectRatio = String(ratio);
    r.shot.appendChild(mediaEl(p, true));
  }
  r.shot.insertAdjacentHTML('beforeend', `<svg class="pop" viewBox="0 0 24 24"><path d="${HEART_PATH}"/></svg>`);
  r.cap.textContent = p.caption || '';

  let last = 0;
  r.shot.addEventListener('click', () => {
    if (p.kind === 'video') return;
    const t = Date.now();
    if (t - last < 320) { burst(r); if (!liked(p.id)) toggleLike(p.id); last = 0; } else last = t;
  });
  r.like.onclick = () => { if (!liked(p.id)) burst(r); toggleLike(p.id); };
  for (const e of REACTS) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'pe'; b.textContent = e; b.dataset.e = e;
    b.onclick = () => { toggleLike(p.id, e); r.pk.hidden = true; r.rb.setAttribute('aria-expanded', 'false'); };
    r.pk.appendChild(b);
  }
  r.rb.onclick = () => { r.pk.hidden = !r.pk.hidden; r.rb.setAttribute('aria-expanded', String(!r.pk.hidden)); };
  q('.cb').onclick = () => r.inp.focus();
  r.inp.oninput = () => { r.send.disabled = !r.inp.value.trim(); };
  r.form.onsubmit = async e => {
    e.preventDefault();
    const body = r.inp.value.trim();
    if (!body) return;
    r.inp.value = ''; r.send.disabled = true;
    try { apply('comments', 'INSERT', await api.addComment(p.id, body)); }
    catch (err) { r.inp.value = body; r.send.disabled = false; flash(errText(err, '댓글을 남기지 못했어요.')); }
  };
  r.more.hidden = p.author !== meId();
  r.more.onclick = () => { r.menu.hidden = !r.menu.hidden; if (!r.menu.hidden) menuMain(r, p); };
  return r;
}

function menuMain(r, p) {
  r.menu.innerHTML = '<button class="danger">게시물 삭제</button><button>닫기</button>';
  const [del, close] = r.menu.querySelectorAll('button');
  close.onclick = () => { r.menu.hidden = true; };
  del.onclick = () => {
    r.menu.innerHTML = '<p>정말 지울까요? 되돌릴 수 없어요.</p><button class="danger">삭제</button><button>취소</button>';
    const [yes, no] = r.menu.querySelectorAll('button');
    no.onclick = () => { r.menu.hidden = true; };
    yes.onclick = async () => {
      yes.disabled = true;
      try { await api.deletePost(p); apply('posts', 'DELETE', { id: p.id }); }
      catch (err) { r.menu.hidden = true; flash(errText(err, '삭제하지 못했어요.')); }
    };
  };
}
document.addEventListener('click', e => {
  // composedPath: 메뉴 내용이 클릭 중에 바뀌어도(삭제 확인) 바깥 클릭으로 오해하지 않게
  const path = e.composedPath();
  for (const r of views.values()) {
    if (!r.menu.hidden && !path.includes(r.el.querySelector('.ph'))) r.menu.hidden = true;
    if (!r.pk.hidden && !path.includes(r.pk) && !path.includes(r.rb)) { r.pk.hidden = true; r.rb.setAttribute('aria-expanded', 'false'); }
  }
});

function burst(r) {
  const s = r.shot.querySelector('.pop');
  s.classList.remove('go'); void s.getBoundingClientRect(); s.classList.add('go');
}

const liked = (pid, e = HEARTE) => likes.some(l => l.post_id === pid && l.user_id === meId() && emo(l) === e);
const pendingLike = new Set();
async function toggleLike(pid, e = HEARTE) {
  const key = pid + e;
  if (pendingLike.has(key)) return;
  pendingLike.add(key);
  const was = liked(pid, e);
  const row = { post_id: pid, user_id: meId(), emoji: e, created_at: new Date().toISOString() };
  apply('likes', was ? 'DELETE' : 'INSERT', row); // 먼저 화면에 반영
  try { was ? await api.unlike(pid, e) : await api.like(pid, e); }
  catch (err) {
    apply('likes', was ? 'INSERT' : 'DELETE', row);
    flash(/likes_emoji|column "emoji"|emoji/.test((err && err.message) || '') && e !== HEARTE
      ? '이모지 반응을 쓰려면 Supabase에서 업데이트 SQL을 먼저 실행해야 해요.'
      : errText(err, '반응을 남기지 못했어요.'));
  }
  pendingLike.delete(key);
}

/* ---------- 데이터 반영 ---------- */
function apply(table, ev, row) {
  if (!row) return;
  if (table === 'profiles') { if (row.id) { names[row.id] = row.name || ''; render(); } return; }
  if (table === 'likes') {
    const k = likeKey(row);
    likes = likes.filter(l => likeKey(l) !== k);
    if (ev !== 'DELETE') likes.push(row);
  } else if (table === 'posts') {
    posts = posts.filter(x => x.id !== row.id);
    if (ev === 'DELETE') {
      comments = comments.filter(c => c.post_id !== row.id);
      likes = likes.filter(l => l.post_id !== row.id);
    } else {
      posts.push(row);
      posts.sort((a, b) => ts(b) - ts(a));
    }
  } else if (table === 'comments') {
    comments = comments.filter(x => x.id !== row.id);
    if (ev !== 'DELETE') { comments.push(row); comments.sort((a, b) => ts(a) - ts(b)); }
  }
  if (row.author && !(row.author in names) || row.user_id && !(row.user_id in names)) refreshNames();
  render();
}

let namesBusy = false;
async function refreshNames() {
  if (namesBusy) return;
  namesBusy = true;
  try { names = { ...names, ...(await api.profiles()) }; render(); } catch (e) { /* 이름은 다음에 */ }
  namesBusy = false;
}

/* ---------- 날짜·사람별 보기 ---------- */
const WD = ['일', '월', '화', '수', '목', '금', '토'];
const pad = n => String(n).padStart(2, '0');
const dayKey = t => { const d = new Date(t); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };
const todayKey = () => dayKey(Date.now());
function dayLabel(k, short) {
  const [y, m, d] = k.split('-').map(Number);
  if (k === todayKey()) return '오늘';
  if (k === dayKey(Date.now() - 864e5)) return '어제';
  const w = WD[new Date(y, m - 1, d).getDay()];
  const yr = y !== new Date().getFullYear() ? y + '년 ' : '';
  return short ? yr + m + '월 ' + d + '일' : yr + m + '월 ' + d + '일 ' + w + '요일';
}
const filter = { who: null, day: null };
const visible = () => posts.filter(p => (!filter.who || p.author === filter.who) && (!filter.day || dayKey(ts(p)) === filter.day));

function renderFilters() {
  const ids = [...new Set([meId(), ...Object.keys(names), ...posts.map(p => p.author)].filter(Boolean))];
  const box = $('#f-who');
  const want = [null, ...ids];
  const sig = want.map(id => id + ':' + (id ? nm(id) : '')).join('|') + '#' + filter.who;
  if (box.dataset.sig !== sig) {
    box.dataset.sig = sig;
    box.textContent = '';
    for (const id of want) {
      const b = document.createElement('button');
      b.className = 'chip';
      b.type = 'button';
      b.textContent = id ? nm(id) : '전체';
      b.setAttribute('aria-pressed', String(filter.who === id));
      b.onclick = () => { filter.who = id; render(); window.scrollTo(0, 0); };
      box.appendChild(b);
    }
  }
  const has = !!filter.day;
  $('#f-day-txt').textContent = has ? dayLabel(filter.day, true) : '날짜';
  $('#f-day-lab').classList.toggle('on', has);
  $('#f-day-x').hidden = !has;
  $('#f-date').max = todayKey();
  if ($('#f-date').value !== (filter.day || '')) $('#f-date').value = filter.day || '';
}
$('#f-date').addEventListener('change', e => { filter.day = e.target.value || null; render(); window.scrollTo(0, 0); });
$('#f-date').addEventListener('click', e => { try { e.target.showPicker(); } catch (_) {} });
$('#f-day-x').onclick = () => { filter.day = null; render(); };

// 목록 노드를 순서대로 맞추되, 이미 제자리인 노드는 건드리지 않는다(입력 중인 댓글 칸 보호)
function place(box, nodes) {
  let cur = box.firstChild;
  for (const n of nodes) { if (n === cur) cur = cur.nextSibling; else box.insertBefore(n, cur); }
  while (cur) { const nx = cur.nextSibling; cur.remove(); cur = nx; }
}
const dividers = new Map();
function divider(k) {
  let el = dividers.get(k);
  if (!el) {
    el = document.createElement('button');
    el.className = 'day';
    el.type = 'button';
    el.onclick = () => { filter.day = filter.day === k ? null : k; render(); window.scrollTo(0, 0); };
    dividers.set(k, el);
  }
  el.textContent = dayLabel(k);
  el.setAttribute('aria-label', dayLabel(k) + (filter.day === k ? ' 보기 해제' : '만 보기'));
  return el;
}

/* ---------- 그리기 ---------- */
function render() {
  if (!started) return;
  renderFilters();
  const list = visible();
  $('#empty').hidden = posts.length > 0 || $('#feed').hidden;
  $('#nomatch').hidden = !(posts.length > 0 && list.length === 0);
  const live = new Set(posts.map(p => p.id));
  const nodes = [];
  let lastDay = '';
  for (const p of list) {
    const k = dayKey(ts(p));
    if (k !== lastDay) { nodes.push(divider(k)); lastDay = k; }
    let r = views.get(p.id);
    if (!r) { r = makePost(p); views.set(p.id, r); }
    nodes.push(r.el);
  }
  place($('#feed'), nodes);
  for (const p of list) {
    const r = views.get(p.id);

    const n = nm(p.author);
    r.av.textContent = n.slice(0, 1);
    r.av.classList.toggle('me', p.author === meId());
    r.nm.textContent = n;
    r.tm.textContent = ago(ts(p));
    r.tm.dateTime = p.created_at;

    const all = likes.filter(l => l.post_id === p.id);
    const pl = all.filter(l => emo(l) === HEARTE);
    const mine = pl.some(l => l.user_id === meId());
    r.like.setAttribute('aria-pressed', String(mine));
    r.like.setAttribute('aria-label', mine ? '좋아요 취소' : '좋아요');
    const who = [...new Set(pl.map(l => l.user_id))];
    r.lc.textContent = who.length === 0 ? '' : who.length >= 2 ? '둘 다 좋아해요' : mine ? '내가 좋아해요' : nm(who[0]) + '님이 좋아해요';
    renderPills(r, p, all);

    const pc = comments.filter(c => c.post_id === p.id);
    const keep = new Set(pc.map(c => c.id));
    for (const li of [...r.cm.children]) if (!keep.has(li.dataset.id)) li.remove();
    let lp = null;
    for (const c of pc) {
      let li = r.cm.querySelector(`li[data-id="${CSS.escape(c.id)}"]`);
      if (!li) {
        li = document.createElement('li');
        li.dataset.id = c.id;
        li.innerHTML = '<b></b><span></span><time></time>';
        if (c.author === meId()) {
          const x = document.createElement('button');
          x.className = 'x'; x.textContent = '×'; x.setAttribute('aria-label', '댓글 삭제');
          x.onclick = async () => {
            try { await api.deleteComment(c.id); apply('comments', 'DELETE', { id: c.id }); }
            catch (err) { flash(errText(err, '댓글을 지우지 못했어요.')); }
          };
          li.appendChild(x);
        }
      }
      li.children[0].textContent = nm(c.author);
      li.children[1].textContent = c.body;
      li.children[2].textContent = ago(ts(c));
      const w = lp ? lp.nextSibling : r.cm.firstChild;
      if (w !== li) r.cm.insertBefore(li, w);
      lp = li;
    }
  }
  for (const [id, r] of views) if (!live.has(id)) { r.el.remove(); views.delete(id); }
  renderGrid();
  const me = nm(meId());
  $('#me-btn').textContent = me.slice(0, 1);
}

function renderPills(r, p, all) {
  const used = REACTS.filter(e => all.some(l => emo(l) === e));
  const sig = used.map(e => e + all.filter(l => emo(l) === e).map(l => l.user_id).sort().join(',')).join('|') + names[meId()];
  if (r.pills.dataset.sig === sig) return;
  r.pills.dataset.sig = sig;
  r.pills.textContent = '';
  for (const e of used) {
    const who = [...new Set(all.filter(l => emo(l) === e).map(l => l.user_id))];
    const mine = who.includes(meId());
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'pill';
    b.setAttribute('aria-pressed', String(mine));
    b.title = who.map(nm).join(', ');
    b.setAttribute('aria-label', e + ' ' + who.map(nm).join(', ') + (mine ? ' (누르면 취소)' : ' (나도 누르기)'));
    const em = document.createElement('span'); em.textContent = e;
    const n = document.createElement('b'); n.textContent = String(who.length);
    b.append(em, n);
    b.onclick = () => toggleLike(p.id, e);
    r.pills.appendChild(b);
  }
  for (const b of r.pk.children) b.setAttribute('aria-pressed', String(liked(p.id, b.dataset.e)));
}

let gridSig = '';
const cells = new Map();
function cell(p) {
  let b = cells.get(p.id);
  if (b) return b;
  b = document.createElement('button');
  b.className = 'cell';
  b.setAttribute('aria-label', (p.caption || (p.kind === 'video' ? '영상' : '사진')) + ' 보기');
  if (p.kind === 'text') {
    b.classList.add('txt');
    const t = document.createElement('span');
    t.textContent = p.caption || '';
    b.appendChild(t);
  } else b.appendChild(mediaEl(p, false));
  if (p.kind === 'video') b.insertAdjacentHTML('beforeend', '<i>영상</i>');
  b.onclick = () => { tab('feed'); views.get(p.id)?.el.scrollIntoView({ block: 'start' }); };
  cells.set(p.id, b);
  return b;
}
function renderGrid() {
  const list = visible();
  const sig = list.map(p => p.id).join(',') + '#' + todayKey();
  if (sig !== gridSig) {
    gridSig = sig;
    const live = new Set(posts.map(p => p.id));
    for (const id of [...cells.keys()]) if (!live.has(id)) cells.delete(id);
    const g = $('#grid');
    g.textContent = '';
    let box = null, lastDay = '';
    for (const p of list) {
      const k = dayKey(ts(p));
      if (k !== lastDay) {
        lastDay = k;
        const h = document.createElement('h3');
        h.className = 'gday';
        h.textContent = dayLabel(k);
        box = document.createElement('div');
        box.className = 'grid';
        g.append(h, box);
      }
      box.appendChild(cell(p));
    }
  }
  const pids = new Set(list.map(p => p.id));
  const first = list.length ? ts(list[list.length - 1]) : null;
  const days = new Set(list.map(p => dayKey(ts(p)))).size;
  const st = [[list.length, '게시물'], [comments.filter(c => pids.has(c.post_id)).length, '댓글'], [likes.filter(l => pids.has(l.post_id)).length, '반응'], [days, '올린 날']];
  $('#stats').innerHTML = st.map(([n, l]) => `<div><b>${Number(n)}</b><span>${l}</span></div>`).join('');
}

function tab(v) {
  $('#t-feed').setAttribute('aria-selected', String(v === 'feed'));
  $('#t-grid').setAttribute('aria-selected', String(v === 'grid'));
  $('#feed').hidden = v !== 'feed';
  $('#gridv').hidden = v !== 'grid';
  render();
  window.scrollTo(0, 0);
}
$('#t-feed').onclick = () => tab('feed');
$('#t-grid').onclick = () => tab('grid');

/* ---------- 올리기 ---------- */
let picked = null, pvUrl = null;
function openSheet() { $('#ov').hidden = false; $('#uerr').textContent = ''; syncSend(); }
const syncSend = () => { $('#usend').disabled = !(picked || $('#cap').value.trim()); };
$('#cap').addEventListener('input', syncSend);
function closeSheet() {
  $('#ov').hidden = true; picked = null;
  $('#file').value = ''; $('#cap').value = '';
  $('#pv').hidden = true; $('#pv').textContent = ''; $('#pick').hidden = false;
  $('#usend').disabled = true; $('#usend').textContent = '올리기';
  if (pvUrl) URL.revokeObjectURL(pvUrl);
  pvUrl = null;
}
$('#add').onclick = openSheet;
$('#add2').onclick = openSheet;
$('#ucancel').onclick = closeSheet;
$('#ov').addEventListener('click', e => { if (e.target.id === 'ov') closeSheet(); });
document.addEventListener('keydown', e => {
  if (e.key !== 'Escape') return;
  if (!$('#ov').hidden) closeSheet();
  if (!$('#ov-me').hidden) $('#ov-me').hidden = true;
});
$('#file').onchange = () => {
  const f = $('#file').files[0];
  if (!f) return;
  picked = f;
  if (pvUrl) URL.revokeObjectURL(pvUrl);
  pvUrl = URL.createObjectURL(f);
  const pv = $('#pv');
  pv.textContent = '';
  const m = f.type.startsWith('video')
    ? Object.assign(document.createElement('video'), { src: pvUrl, controls: true, playsInline: true })
    : Object.assign(document.createElement('img'), { src: pvUrl, alt: '미리보기' });
  m.className = 'prev';
  pv.appendChild(m);
  const again = Object.assign(document.createElement('button'), { type: 'button', className: 'btn ghost', textContent: '다른 파일 고르기' });
  again.style.marginTop = '8px';
  again.onclick = () => $('#file').click();
  pv.appendChild(again);
  const drop = Object.assign(document.createElement('button'), { type: 'button', className: 'btn ghost', textContent: '빼고 글만 올리기' });
  drop.style.margin = '8px 0 0 8px';
  drop.onclick = () => { picked = null; $('#file').value = ''; pv.hidden = true; pv.textContent = ''; $('#pick').hidden = false; if (pvUrl) URL.revokeObjectURL(pvUrl); pvUrl = null; syncSend(); };
  pv.appendChild(drop);
  pv.hidden = false; $('#pick').hidden = true;
  $('#uerr').textContent = ''; syncSend();
  if (f.type.startsWith('video') && f.size > VIDEO_MAX) $('#uerr').textContent = tooBig(f);
};

const VIDEO_MAX = 50 * 1024 * 1024;
const tooBig = f => `영상이 너무 커요 (${Math.round(f.size / 1048576)}MB). 50MB까지 올릴 수 있어요. 짧게 자르거나, 카메라 설정에서 화질을 1080p로 낮춰 찍어 주세요.`;
async function prepare(f) {
  if (f.type.startsWith('video')) {
    if (f.size > VIDEO_MAX) throw new Error(tooBig(f));
    const [w, h] = await new Promise(res => {
      const v = document.createElement('video');
      v.preload = 'metadata';
      v.onloadedmetadata = () => res([v.videoWidth, v.videoHeight]);
      v.onerror = () => res([0, 0]);
      v.src = pvUrl;
    });
    const ext = (f.name.split('.').pop() || 'mp4').toLowerCase().replace(/[^a-z0-9]/g, '') || 'mp4';
    return { blob: f, kind: 'video', w, h, ext };
  }
  let bmp;
  try { bmp = await createImageBitmap(f, { imageOrientation: 'from-image' }); }
  catch (e) { throw new Error('이 사진 형식은 열 수 없어요. JPG나 PNG로 올려 주세요.'); }
  if (f.type === 'image/gif' && f.size < 8 * 1024 * 1024) return { blob: f, kind: 'image', w: bmp.width, h: bmp.height, ext: 'gif' };
  const k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close && bmp.close();
  const blob = await new Promise(res => c.toBlob(res, 'image/jpeg', 0.86));
  if (!blob) throw new Error('사진을 준비하지 못했어요.');
  return { blob, kind: 'image', w: c.width, h: c.height, ext: 'jpg' };
}

$('#up').onsubmit = async e => {
  e.preventDefault();
  const caption = $('#cap').value.trim();
  if (!picked && !caption) return;
  const btn = $('#usend');
  btn.disabled = true; btn.textContent = '올리는 중…'; $('#uerr').textContent = '';
  try {
    let row;
    if (!picked) row = await api.createPost({ path: null, kind: 'text', width: null, height: null, caption });
    else {
      const m = await prepare(picked);
      const path = await api.upload(m.blob, m.ext);
      row = await api.createPost({ path, kind: m.kind, width: m.w || null, height: m.h || null, caption });
    }
    apply('posts', 'INSERT', row);
    closeSheet(); tab('feed');
  } catch (err) {
    const m = (err && err.message) || '';
    $('#uerr').textContent = /posts_kind_check|posts_content_check|null value in column "path"/.test(m)
      ? '글만 올리려면 Supabase에서 업데이트 SQL을 먼저 실행해야 해요.'
      : /exceeded the maximum allowed size|Payload too large|413/i.test(m) ? '파일이 너무 커요. 50MB까지 올릴 수 있어요.'
      : err && err.code ? errText(err, '올리지 못했어요.') : m || '올리지 못했어요.';
    btn.textContent = '올리기'; syncSend();
  }
};

/* ---------- 내 정보 ---------- */
$('#me-btn').onclick = () => {
  $('#me-email').textContent = api.demo ? '데모 모드' : api.me.email;
  $('#me-name').value = names[meId()] || '';
  $('#me-err').textContent = '';
  $('#install-hint').textContent = isStandalone() ? '' : /iPhone|iPad/.test(navigator.userAgent)
    ? '홈 화면에 설치: Safari 아래쪽 공유 버튼 → "홈 화면에 추가"'
    : '홈 화면에 설치: 브라우저 메뉴 → "앱 설치" 또는 "홈 화면에 추가"';
  $('#ov-me').hidden = false;
};
$('#me-close').onclick = () => { $('#ov-me').hidden = true; };
$('#ov-me').addEventListener('click', e => { if (e.target.id === 'ov-me') $('#ov-me').hidden = true; });
$('#me-out').onclick = async () => { await api.signOut(); location.reload(); };
$('#me-form').onsubmit = async e => {
  e.preventDefault();
  const name = $('#me-name').value.trim();
  if (!name) return;
  try { await api.saveName(name); names[meId()] = name; render(); $('#ov-me').hidden = true; }
  catch (err) { $('#me-err').textContent = errText(err, '저장하지 못했어요.'); }
};
const isStandalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

/* ---------- 로그인 ---------- */
let signUpMode = false;
$('#a-mode').onclick = () => {
  signUpMode = !signUpMode;
  $('#a-go').textContent = signUpMode ? '계정 만들기' : '로그인';
  $('#a-mode').textContent = signUpMode ? '이미 계정이 있어요 · 로그인' : '처음이에요 · 계정 만들기';
  $('#a-pw').autocomplete = signUpMode ? 'new-password' : 'current-password';
  $('#a-err').textContent = '';
};
$('#g-auth').onsubmit = async e => {
  e.preventDefault();
  const email = $('#a-email').value.trim(), pw = $('#a-pw').value;
  const btn = $('#a-go');
  btn.disabled = true; $('#a-err').textContent = '';
  try {
    if (signUpMode) {
      const r = await api.signUp(email, pw);
      if (r.needsConfirm) { $('#a-mode').click(); $('#a-err').textContent = '메일함의 인증 링크를 누른 뒤 여기서 로그인해 주세요.'; }
      else await enter();
    } else {
      await api.signIn(email, pw);
      await enter();
    }
  } catch (err) { $('#a-err').textContent = errText(err, '로그인하지 못했어요.'); }
  btn.disabled = false;
};
$('#denied-out').onclick = async () => { await api.signOut(); show('g-auth'); };
$('#g-name').onsubmit = async e => {
  e.preventDefault();
  const name = $('#n-name').value.trim();
  if (!name) return;
  try { await api.saveName(name); names[meId()] = name; await openApp(); }
  catch (err) { $('#n-err').textContent = errText(err, '저장하지 못했어요.'); }
};

/* ---------- 시작 ---------- */
async function enter() {
  show('g-loading');
  let member = false;
  try { member = await api.isMember(); }
  catch (err) { show('g-auth'); $('#a-err').textContent = errText(err, '서버에 연결하지 못했어요.'); return; }
  if (!member) { $('#denied-email').textContent = api.me.email; show('g-denied'); return; }
  try { names = await api.profiles(); } catch (e) { names = {}; }
  if (!names[meId()]) { show('g-name'); $('#n-name').focus(); return; }
  await openApp();
}

async function load() {
  try {
    const [d, ps] = await Promise.all([api.loadAll(), api.profiles().catch(() => ({}))]);
    posts = d.posts; comments = d.comments; likes = d.likes;
    names = { ...names, ...ps };
    status('');
    render();
  } catch (err) { status(errText(err, '불러오지 못했어요.')); }
}

async function openApp() {
  $('#gate').hidden = true;
  $('#app').hidden = false;
  started = true;
  status('불러오는 중…');
  let wasDown = false;
  api.subscribe(apply, s => {
    if (s === 'SUBSCRIBED') { if (wasDown) load(); wasDown = false; }
    else if (s === 'CHANNEL_ERROR' || s === 'TIMED_OUT' || s === 'CLOSED') wasDown = true;
  });
  await load();
  setInterval(() => { for (const [id, r] of views) { const p = posts.find(x => x.id === id); if (p) r.tm.textContent = ago(ts(p)); } }, 60000);
  // 앱을 다시 열었을 때(백그라운드에서 돌아옴) 놓친 것 채우기
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') load(); });
}

async function boot() {
  show('g-loading');
  const cfg = window.DUO_CONFIG || {};
  const wantDemo = new URLSearchParams(location.search).has('demo');
  if (wantDemo || !cfg.supabaseUrl || !cfg.supabaseAnonKey) {
    if (!wantDemo) { show('g-setup'); $('#demo-go').onclick = () => { location.search = '?demo'; }; return; }
    api = (await import('./api-demo.js')).createApi();
    await openApp();
    return;
  }
  try { api = (await import('./api-supabase.js')).createApi(cfg); }
  catch (err) { show('g-auth'); $('#a-err').textContent = '앱을 불러오지 못했어요. 인터넷 연결을 확인해 주세요.'; return; }
  const me = await api.session().catch(() => null);
  if (me) await enter(); else show('g-auth');
}

boot();

if ('serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
