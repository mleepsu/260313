// Supabase 로 실제 데이터를 주고받는 층. app.js 는 이 모양(api)만 안다.
import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.119.2/+esm';

const BUCKET = 'photos';
const URL_TTL = 60 * 60 * 6; // 서명된 사진 주소 유효 시간(초)

export function createApi({ supabaseUrl, supabaseAnonKey }) {
  const sb = createClient(supabaseUrl, supabaseAnonKey, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
  });
  const urlCache = new Map(); // path -> { url, exp }
  let me = null;
  let channel = null;

  const check = ({ data, error }) => {
    if (error) throw error;
    return data;
  };

  return {
    demo: false,
    get me() { return me; },

    async session() {
      const { data } = await sb.auth.getSession();
      me = data.session ? { id: data.session.user.id, email: data.session.user.email } : null;
      return me;
    },
    onAuthChange(cb) {
      sb.auth.onAuthStateChange((_evt, s) => {
        me = s ? { id: s.user.id, email: s.user.email } : null;
        cb(me);
      });
    },
    async signIn(email, password) {
      check(await sb.auth.signInWithPassword({ email, password }));
      return this.session();
    },
    async signUp(email, password) {
      const data = check(await sb.auth.signUp({ email, password }));
      if (!data.session) return { needsConfirm: true };
      await this.session();
      return { needsConfirm: false };
    },
    async signOut() {
      if (channel) { sb.removeChannel(channel); channel = null; }
      await sb.auth.signOut();
      me = null;
    },

    async isMember() {
      const rows = check(await sb.from('members').select('email').limit(1));
      return rows.length > 0;
    },
    async profiles() {
      const rows = check(await sb.from('profiles').select('id,name'));
      return Object.fromEntries(rows.map(r => [r.id, r.name]));
    },
    async saveName(name) {
      check(await sb.from('profiles').upsert({ id: me.id, name }));
    },

    async loadAll() {
      const [posts, comments, likes] = await Promise.all([
        sb.from('posts').select('*').order('created_at', { ascending: false }).limit(500),
        sb.from('comments').select('*').order('created_at', { ascending: true }).limit(2000),
        sb.from('likes').select('*').limit(2000),
      ]);
      return { posts: check(posts), comments: check(comments), likes: check(likes) };
    },

    // cb(table, 'INSERT'|'UPDATE'|'DELETE', row) ; status(cb) 로 연결 상태
    subscribe(cb, onStatus) {
      if (channel) sb.removeChannel(channel);
      channel = sb.channel('duo-feed');
      for (const table of ['posts', 'comments', 'likes', 'profiles']) {
        channel.on('postgres_changes', { event: '*', schema: 'public', table }, p => {
          cb(table, p.eventType, p.eventType === 'DELETE' ? p.old : p.new);
        });
      }
      channel.subscribe(s => onStatus && onStatus(s));
    },

    async upload(blob, ext) {
      const path = `${me.id}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
      check(await sb.storage.from(BUCKET).upload(path, blob, {
        contentType: blob.type || undefined, cacheControl: '31536000', upsert: false,
      }));
      return path;
    },
    async mediaUrl(path) {
      const hit = urlCache.get(path);
      if (hit && hit.exp > Date.now() + 60_000) return hit.url;
      const data = check(await sb.storage.from(BUCKET).createSignedUrl(path, URL_TTL));
      urlCache.set(path, { url: data.signedUrl, exp: Date.now() + URL_TTL * 1000 });
      return data.signedUrl;
    },

    async createPost(p) {
      return check(await sb.from('posts').insert(p).select().single());
    },
    async deletePost(post) {
      check(await sb.from('posts').delete().eq('id', post.id));
      // 사진 파일은 지워지지 않아도 게시물은 사라졌으니 실패는 무시
      if (post.path) await sb.storage.from(BUCKET).remove([post.path]).catch(() => {});
    },
    async addComment(post_id, body) {
      return check(await sb.from('comments').insert({ post_id, body }).select().single());
    },
    async deleteComment(id) {
      check(await sb.from('comments').delete().eq('id', id));
    },
    async like(post_id, emoji = '❤️') {
      const { error } = await sb.from('likes').insert({ post_id, emoji });
      if (error && error.code !== '23505') throw error; // 이미 누른 하트는 괜찮음
    },
    async unlike(post_id, emoji = '❤️') {
      check(await sb.from('likes').delete().eq('post_id', post_id).eq('user_id', me.id).eq('emoji', emoji));
    },
  };
}
