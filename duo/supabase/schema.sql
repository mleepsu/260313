-- '우리 둘만' 데이터베이스 설정
-- Supabase 대시보드 → SQL Editor 에 통째로 붙여 넣고 Run 하세요.
-- 맨 아래 members 의 이메일 두 개를 먼저 본인과 친구 이메일로 바꾸세요.

-- 1) 쓸 수 있는 사람 명단 ------------------------------------------------
create table if not exists public.members (
  email text primary key
);
alter table public.members enable row level security;

-- 로그인한 사람이 명단에 있는지 확인 (RLS 안에서 쓰는 함수)
create or replace function public.is_member()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.members
    where lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  );
$$;

drop policy if exists "members: 내 줄만 보기" on public.members;
create policy "members: 내 줄만 보기" on public.members
  for select to authenticated
  using (lower(email) = lower(coalesce(auth.jwt() ->> 'email', '')));

-- 2) 프로필 ---------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  name text not null default '' check (char_length(name) <= 30),
  created_at timestamptz not null default now()
);
alter table public.profiles enable row level security;

drop policy if exists "profiles: 멤버는 읽기" on public.profiles;
create policy "profiles: 멤버는 읽기" on public.profiles
  for select to authenticated using (public.is_member());
drop policy if exists "profiles: 내 것 만들기" on public.profiles;
create policy "profiles: 내 것 만들기" on public.profiles
  for insert to authenticated with check (public.is_member() and id = auth.uid());
drop policy if exists "profiles: 내 것 고치기" on public.profiles;
create policy "profiles: 내 것 고치기" on public.profiles
  for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

-- 3) 게시물 / 댓글 / 하트 --------------------------------------------------
create table if not exists public.posts (
  id uuid primary key default gen_random_uuid(),
  author uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  path text not null,
  kind text not null default 'image' check (kind in ('image', 'video')),
  width int,
  height int,
  caption text not null default '' check (char_length(caption) <= 500),
  created_at timestamptz not null default now()
);

create table if not exists public.comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts (id) on delete cascade,
  author uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  body text not null check (char_length(body) between 1 and 300),
  created_at timestamptz not null default now()
);

create table if not exists public.likes (
  post_id uuid not null references public.posts (id) on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);

create index if not exists posts_created_idx on public.posts (created_at desc);
create index if not exists comments_post_idx on public.comments (post_id, created_at);

alter table public.posts enable row level security;
alter table public.comments enable row level security;
alter table public.likes enable row level security;

drop policy if exists "posts: 멤버는 읽기" on public.posts;
create policy "posts: 멤버는 읽기" on public.posts
  for select to authenticated using (public.is_member());
drop policy if exists "posts: 내 이름으로 쓰기" on public.posts;
create policy "posts: 내 이름으로 쓰기" on public.posts
  for insert to authenticated with check (public.is_member() and author = auth.uid());
drop policy if exists "posts: 내 것 지우기" on public.posts;
create policy "posts: 내 것 지우기" on public.posts
  for delete to authenticated using (author = auth.uid());

drop policy if exists "comments: 멤버는 읽기" on public.comments;
create policy "comments: 멤버는 읽기" on public.comments
  for select to authenticated using (public.is_member());
drop policy if exists "comments: 내 이름으로 쓰기" on public.comments;
create policy "comments: 내 이름으로 쓰기" on public.comments
  for insert to authenticated with check (public.is_member() and author = auth.uid());
drop policy if exists "comments: 내 것 지우기" on public.comments;
create policy "comments: 내 것 지우기" on public.comments
  for delete to authenticated using (author = auth.uid());

drop policy if exists "likes: 멤버는 읽기" on public.likes;
create policy "likes: 멤버는 읽기" on public.likes
  for select to authenticated using (public.is_member());
drop policy if exists "likes: 내 하트 누르기" on public.likes;
create policy "likes: 내 하트 누르기" on public.likes
  for insert to authenticated with check (public.is_member() and user_id = auth.uid());
drop policy if exists "likes: 내 하트 빼기" on public.likes;
create policy "likes: 내 하트 빼기" on public.likes
  for delete to authenticated using (user_id = auth.uid());

-- API 접근 권한 (프로젝트 만들 때 "Grant API access to new tables automatically" 를
-- 끈 경우에도 동작하도록 직접 허용. 로그인한 사람만, 실제로 누가 무엇을 하는지는 위 RLS 가 정함)
grant usage on schema public to authenticated;
grant select on public.members to authenticated;
grant select, insert, update on public.profiles to authenticated;
grant select, insert, delete on public.posts, public.comments, public.likes to authenticated;
grant execute on function public.is_member() to authenticated;

-- 실시간 반영 (친구가 올리면 바로 뜨게)
do $$
begin
  begin alter publication supabase_realtime add table public.posts;    exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.comments; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.likes;    exception when duplicate_object then null; end;
end $$;

-- 4) 사진 저장소 (비공개 버킷) ---------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit)
values ('photos', 'photos', false, 52428800)
on conflict (id) do update set public = false, file_size_limit = 52428800;

drop policy if exists "photos: 멤버는 보기" on storage.objects;
create policy "photos: 멤버는 보기" on storage.objects
  for select to authenticated
  using (bucket_id = 'photos' and public.is_member());
drop policy if exists "photos: 내 폴더에 올리기" on storage.objects;
create policy "photos: 내 폴더에 올리기" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'photos' and public.is_member()
              and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "photos: 내 것 지우기" on storage.objects;
create policy "photos: 내 것 지우기" on storage.objects
  for delete to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[1] = auth.uid()::text);

-- 5) 업데이트: 글만 올리기 + 이모지 반응 (002_text_posts_and_reactions.sql 과 같은 내용)
alter table public.posts alter column path drop not null;
alter table public.posts drop constraint if exists posts_kind_check;
alter table public.posts add constraint posts_kind_check check (kind in ('image', 'video', 'text'));
alter table public.posts drop constraint if exists posts_content_check;
alter table public.posts add constraint posts_content_check check (
  (kind = 'text' and path is null and char_length(btrim(caption)) > 0)
  or (kind <> 'text' and path is not null)
);
alter table public.likes add column if not exists emoji text not null default '❤️';
alter table public.likes drop constraint if exists likes_emoji_check;
alter table public.likes add constraint likes_emoji_check check (emoji in ('❤️', '😂', '😍', '😮', '😢', '👏', '🔥'));
alter table public.likes drop constraint if exists likes_pkey;
alter table public.likes add constraint likes_pkey primary key (post_id, user_id, emoji);

-- 6) 두 사람 이메일 (꼭 바꾸세요!) ------------------------------------------
insert into public.members (email) values
  ('me@example.com'),
  ('friend@example.com')
on conflict do nothing;
