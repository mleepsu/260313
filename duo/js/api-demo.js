// 설정 전에 둘러보는 데모. 데이터는 이 브라우저 메모리에만 있고 새로고침하면 사라진다.
const ME = 'demo-me', FRIEND = 'demo-friend';

function sample(w, h, a, b, shape) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, a); grad.addColorStop(1, b);
  g.fillStyle = grad; g.fillRect(0, 0, w, h);
  g.fillStyle = 'rgba(255,255,255,.85)';
  g.beginPath(); g.arc(w * 0.72, h * 0.28, Math.min(w, h) * 0.11, 0, Math.PI * 2); g.fill();
  g.fillStyle = shape;
  g.beginPath(); g.moveTo(0, h);
  g.lineTo(0, h * 0.7); g.lineTo(w * 0.3, h * 0.48); g.lineTo(w * 0.55, h * 0.66);
  g.lineTo(w * 0.8, h * 0.52); g.lineTo(w, h * 0.68); g.lineTo(w, h); g.fill();
  return c.toDataURL('image/jpeg', 0.85);
}

export function createApi() {
  const now = Date.now(), H = 3600e3;
  const names = { [ME]: '나', [FRIEND]: '지우' };
  const media = new Map();
  let listener = () => {};
  let n = 0;
  const id = () => 'd' + (++n) + Math.random().toString(36).slice(2, 6);

  const mk = (author, ago, w, h, cols, caption) => {
    const path = 'demo/' + id();
    media.set(path, sample(w, h, ...cols));
    return { id: id(), author, path, kind: 'image', width: w, height: h, caption, created_at: new Date(now - ago).toISOString() };
  };
  const posts = [
    mk(FRIEND, 0.4 * H, 1080, 1350, ['#ffb199', '#ff5f6d', '#7a1f3d'], '오늘 노을 미쳤다 🌅'),
    mk(ME, 26 * H, 1080, 1080, ['#a1c4fd', '#c2e9fb', '#3b6d8f'], '바다 보고 싶어서 결국 왔음'),
    mk(FRIEND, 3 * 24 * H, 1350, 1012, ['#fbc2eb', '#a6c1ee', '#5b4b8a'], '이 카페 다음에 같이 가자'),
  ];
  posts.splice(1, 0, { id: id(), author: ME, path: null, kind: 'text', width: null, height: null,
    caption: '내일 시험 끝나면 떡볶이 먹으러 가자!!', created_at: new Date(now - 5 * H).toISOString() });
  const comments = [
    { id: id(), post_id: posts[0].id, author: ME, body: '와 어디야??', created_at: new Date(now - 0.3 * H).toISOString() },
    { id: id(), post_id: posts[0].id, author: FRIEND, body: '학교 옥상 ㅎㅎ', created_at: new Date(now - 0.2 * H).toISOString() },
    { id: id(), post_id: posts[2].id, author: ME, body: '콜 이번 주말?', created_at: new Date(now - 60 * H).toISOString() },
  ];
  const likes = [
    { post_id: posts[0].id, user_id: ME, created_at: posts[0].created_at },
    { post_id: posts[1].id, user_id: FRIEND, created_at: posts[1].created_at },
    { post_id: posts[2].id, user_id: ME, created_at: posts[2].created_at },
    { post_id: posts[2].id, user_id: FRIEND, created_at: posts[2].created_at },
    { post_id: posts[0].id, user_id: ME, emoji: '😍', created_at: posts[0].created_at },
    { post_id: posts[0].id, user_id: FRIEND, emoji: '🔥', created_at: posts[0].created_at },
    { post_id: posts[0].id, user_id: ME, emoji: '🔥', created_at: posts[0].created_at },
    { post_id: posts[2].id, user_id: FRIEND, emoji: '😂', created_at: posts[2].created_at },
  ];
  const emit = (t, e, r) => setTimeout(() => listener(t, e, r), 60);
  const iso = () => new Date().toISOString();

  return {
    demo: true,
    me: { id: ME, email: 'demo@example.com' },
    async session() { return this.me; },
    onAuthChange() {},
    async signIn() { return this.me; },
    async signUp() { return { needsConfirm: false }; },
    async signOut() { location.reload(); },
    async isMember() { return true; },
    async profiles() { return { ...names }; },
    async saveName(name) { names[ME] = name; emit('profiles', 'UPDATE', { id: ME, name }); },
    async loadAll() {
      return { posts: posts.slice(), comments: comments.slice(), likes: likes.slice() };
    },
    subscribe(cb, onStatus) { listener = cb; onStatus && onStatus('SUBSCRIBED'); },
    async upload(blob) {
      const path = 'demo/' + id();
      media.set(path, URL.createObjectURL(blob));
      return path;
    },
    async mediaUrl(path) { return media.get(path) || ''; },
    async createPost(p) {
      const row = { id: id(), author: ME, created_at: iso(), ...p };
      emit('posts', 'INSERT', row);
      return row;
    },
    async deletePost(post) { emit('posts', 'DELETE', { id: post.id }); },
    async addComment(post_id, body) {
      const row = { id: id(), post_id, author: ME, body, created_at: iso() };
      emit('comments', 'INSERT', row);
      return row;
    },
    async deleteComment(cid) { emit('comments', 'DELETE', { id: cid }); },
    async like(post_id, emoji = '❤️') { emit('likes', 'INSERT', { post_id, user_id: ME, emoji, created_at: iso() }); },
    async unlike(post_id, emoji = '❤️') { emit('likes', 'DELETE', { post_id, user_id: ME, emoji }); },
  };
}
