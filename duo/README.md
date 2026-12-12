# 곰돌이 주인님

둘이서만 쓰는 비공개 사진 피드 웹앱(PWA)입니다. 휴대폰 홈 화면에 설치하면 앱처럼 열립니다.

- 사진·영상 올리기 (큰 사진은 자동으로 줄여서 올림)
- 하트 (더블탭도 됨), 댓글, 내 게시물·댓글 지우기
- 친구가 올리면 새로고침 없이 바로 뜸 (실시간)
- 모아보기: 격자 보기 + 사진·댓글·하트 수
- 명단(`members`)에 있는 두 이메일만 쓸 수 있음. 사진도 비공개 저장소에 보관

설정 전에도 `?demo` 를 붙여 열면 데모로 둘러볼 수 있어요 (데이터는 저장 안 됨).

## 설치 순서 (약 15분)

### 1. Supabase 프로젝트 만들기
1. https://supabase.com 에 가입하고 **New project** 를 만듭니다 (무료 요금제로 충분해요).
2. 왼쪽 **SQL Editor** → `supabase/schema.sql` 내용을 통째로 붙여 넣습니다.
3. 맨 아래 `me@example.com`, `friend@example.com` 을 **본인과 친구의 실제 이메일**로 바꾸고 **Run**.
4. **Authentication → Sign In / Providers → Email** 에서 **Confirm email** 을 끕니다.
   (켜 두면 가입 때 인증 메일을 눌러야 하고, 그 링크가 앱 주소로 돌아오게 **URL Configuration → Site URL** 도 설정해야 해요.)

### 2. 키 넣기
**Project Settings → API** 에서 두 값을 복사해 `config.js` 에 넣습니다.

```js
window.DUO_CONFIG = {
  supabaseUrl: 'https://xxxx.supabase.co',
  supabaseAnonKey: 'eyJ...',   // anon / public 키
};
```

anon 키는 공개돼도 괜찮은 키예요(데이터는 RLS 규칙이 지킵니다). **service_role 키는 절대 넣지 마세요.**

### 3. 배포 (Netlify)
1. Netlify → **Add new site → Import from Git** → 이 저장소 선택.
2. **Base directory** 를 `duo` 로 지정 (Publish directory 는 비워 두거나 `duo`). 빌드 명령은 없음.
3. 배포가 끝나면 나오는 `https://….netlify.app` 주소를 친구에게 보내요.

### 4. 가입하고 설치하기
1. 둘 다 앱 주소를 열고 **"처음이에요 · 계정 만들기"** 로 명단에 넣은 이메일로 가입 → 이름 정하기.
2. 둘 다 가입하면 Supabase **Authentication → Sign In / Providers** 에서 **Allow new user signups** 를 꺼 두면 더 안전해요.
3. 홈 화면에 설치
   - 아이폰: Safari 로 열기 → 공유 버튼 → **홈 화면에 추가**
   - 안드로이드: Chrome 메뉴 → **앱 설치** (또는 홈 화면에 추가)

## 파일

| 파일 | 하는 일 |
|---|---|
| `index.html`, `style.css` | 화면 |
| `js/app.js` | 동작 (피드, 올리기, 하트, 댓글, 로그인) |
| `js/api-supabase.js` | Supabase 와 주고받기 |
| `js/api-demo.js` | 설정 전 데모용 가짜 데이터 |
| `config.js` | Supabase 주소와 키 |
| `supabase/schema.sql` | 표, 권한(RLS), 사진 저장소 설정 |
| `sw.js`, `manifest.webmanifest`, `icons/` | 홈 화면 설치(PWA) |

화면 파일을 고친 뒤에는 `sw.js` 의 `CACHE = 'duo-v1'` 숫자를 올려야 설치된 앱이 새 버전을 확실히 받아요.
