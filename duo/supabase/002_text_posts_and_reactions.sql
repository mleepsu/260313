-- 업데이트 1: 글만 올리기 + 이모지 반응
-- Supabase → SQL Editor 에 붙여 넣고 Run. 여러 번 실행해도 안전해요. 기존 사진·글·하트는 그대로 남아요.

-- 글만 있는 게시물 허용
alter table public.posts alter column path drop not null;
alter table public.posts drop constraint if exists posts_kind_check;
alter table public.posts add constraint posts_kind_check check (kind in ('image', 'video', 'text'));
alter table public.posts drop constraint if exists posts_content_check;
alter table public.posts add constraint posts_content_check check (
  (kind = 'text' and path is null and char_length(btrim(caption)) > 0)
  or (kind <> 'text' and path is not null)
);

-- 하트 외에 이모지 반응 (한 사람이 한 게시물에 여러 이모지 가능, 같은 이모지는 한 번)
alter table public.likes add column if not exists emoji text not null default '❤️';
alter table public.likes drop constraint if exists likes_emoji_check;
alter table public.likes add constraint likes_emoji_check check (emoji in ('❤️', '😂', '😍', '😮', '😢', '👏', '🔥'));
alter table public.likes drop constraint if exists likes_pkey;
alter table public.likes add constraint likes_pkey primary key (post_id, user_id, emoji);
