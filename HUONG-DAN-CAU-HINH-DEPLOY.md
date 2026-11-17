# Hướng dẫn cấu hình & deploy — CMS chung landing page

> Đọc kèm: `KIEN-TRUC.md` (kiến trúc, chức năng), `README.md` (hợp đồng dữ liệu `lists` / `head.sites`).
> Các bước dưới đây làm **một lần** khi chuyển từ các CMS riêng sang CMS chung. Phần vận hành hằng ngày ở mục 8.

## Mục lục

0. [Chuẩn bị](#0-chuẩn-bị)
1. [Đưa code landing page lên VPS](#1-đưa-code-landing-page-lên-vps)
2. [Deploy hook trên VPS](#2-deploy-hook-trên-vps)
3. [Supabase: secrets, Auth, thành viên](#3-supabase-secrets-auth-thành-viên)
4. [Deploy landing-cms lên Vercel](#4-deploy-landing-cms-lên-vercel)
5. [Kiểm tra sau triển khai](#5-kiểm-tra-sau-triển-khai)
6. [Chạy & kiểm thử ở máy (demo)](#6-chạy--kiểm-thử-ở-máy-demo)
7. [Thêm dự án / domain / danh sách mới](#7-thêm-dự-án--domain--danh-sách-mới)
8. [Vận hành hằng ngày](#8-vận-hành-hằng-ngày)
9. [Xử lý sự cố](#9-xử-lý-sự-cố)
10. [Ngừng các CMS cũ](#10-ngừng-các-cms-cũ)

---

## 0. Chuẩn bị

| Cần có | Giá trị / nơi lấy |
|---|---|
| Supabase project | `ocbsfqgqukhaixskzwdz` (đã chạy đủ migration trong `cms-supabase/supabase/migrations/`) |
| Anon key | Supabase → Project Settings → API → `anon public` (KHÔNG dùng service role key ở frontend / VPS build) |
| Supabase CLI | `npx supabase login` rồi `npx supabase link --project-ref ocbsfqgqukhaixskzwdz` (trong `cms-supabase/`) |
| Quyền root VPS | VPS chung (Cloudflare Tunnel `qtopia-vps`), có Node qua nvm (`/root/.nvm/versions/node/v24.14.1`) |
| Tài khoản Vercel + GitHub | để deploy `landing-cms` |

Thư mục trên VPS:

| Dự án | Mã nguồn | Bản chạy (nginx root) |
|---|---|---|
| norton-park | `/var/www/nortonpark/src` | `/var/www/nortonpark/sites/<domain>/current` |
| sensa-park | `/var/www/sensa/src` | `/var/www/sensa/sites/<domain>/current` |
| qtopia | `/var/www/qtopia/src` | `/var/www/qtopia/sites/<domain>/current` |

---

## 1. Đưa code landing page lên VPS

Code CMS chung đã có trong commit trên `main` của 3 repo, nhưng **chưa push**:

| Repo | Commit |
|---|---|
| norton-park | `22ef2d8` |
| sensa-park-new (imperia-sensa-park) | `e24d926` |
| qtopia-landing (qtopia) | `c6e1e2d` |

### 1.1 Push (máy dev)

```bash
cd norton-park && git push origin main
```

```bash
cd sensa-park-new && git push origin main
```

```bash
cd qtopia-landing && git push origin main
```

### 1.2 Kiểm tra `.env.production` trên VPS (mỗi dự án)

File: `/var/www/<dự án>/src/.env.production`, quyền `chmod 600` (hoặc `640` nếu service build chạy bằng `www-data`).

```ini
CMS_SUPABASE_URL=https://ocbsfqgqukhaixskzwdz.supabase.co
CMS_SUPABASE_ANON_KEY=<anon key>
# CMS_PROJECT_ID mặc định đúng theo từng repo (norton-park / sensa-park / qtopia) — không cần đặt
```

**Không** đặt `VITE_SITE_URL` ở đây. Domain của mỗi bản build lấy từ `sites/<domain>/site.env`.

### 1.3 Build lại trên VPS (root)

```bash
cd /var/www/nortonpark/src && git pull --ff-only && npm ci && npm run build:release
```

```bash
cd /var/www/sensa/src && git pull --ff-only && npm ci && npm run build:release
```

```bash
cd /var/www/qtopia/src && git pull --ff-only && npm ci && npm run build:release
```

Kết quả mong đợi: log kết thúc bằng `xong <id>: N thành công`, và mỗi `sites/<domain>/current` trỏ tới release mới.

Website **không đổi giao diện** cho tới khi Đăng nội dung mới. Lý do: cấu trúc nội dung cũ vẫn được đọc như trước, và khi CMS để trống thì GTM/GA4 vẫn lấy từ `site.env` như trước.

### 1.4 Kiểm tra schema mới

```bash
curl -s https://canho-nortonpark.vn/cms-schema.json | grep -c '"lists"'
```

```bash
curl -s https://sensaparkmik.vn/cms-schema.json | grep -o '"host": "[^"]*"'
```

```bash
curl -sI https://canho-qtopia.vn/cms-schema.json | grep -i access-control-allow-origin
```

Cần thấy: `lists` > 0, danh sách `host` của các domain, và header `Access-Control-Allow-Origin: *`. Cấu hình nginx của cả 3 dự án đã có sẵn header này cho `cms-schema.json` và `cms-status.json`.

---

## 2. Deploy hook trên VPS

Service đang chạy là `qtopia-deploy-hook` (systemd), đọc env từ `/etc/qtopia-deploy-hook.env`, nghe `127.0.0.1:8790`. nginx đã proxy `https://canho-qtopia.vn/cms-deploy` vào service này.

Bản `cms-supabase/vps-deploy-hook/server.mjs` đã thêm **norton-park** (trước đây Đăng ở Norton không tự build trên VPS) và có sẵn **sensa-park**.

### 2.1 Cập nhật server.mjs

Chép từ máy dev lên VPS:

```bash
scp cms-supabase/vps-deploy-hook/server.mjs root@<vps>:/opt/qtopia-deploy-hook/server.mjs
```

### 2.2 Thêm token & thư mục

Tạo một token cho mỗi dự án chưa có token (chạy 1 lần cho mỗi token):

```bash
openssl rand -hex 32
```

Sửa `/etc/qtopia-deploy-hook.env` (giữ các dòng đang có):

```ini
DEPLOY_HOOK_TOKEN_QTOPIA=<token qtopia — giữ nguyên>
QTOPIA_DIR=/var/www/qtopia/src
DEPLOY_HOOK_TOKEN_SENSA_PARK=<token sensa>
SENSA_DIR=/var/www/sensa/src
DEPLOY_HOOK_TOKEN_NORTON_PARK=<token norton>
NORTON_DIR=/var/www/nortonpark/src
```

Dự án nào **không có token** thì hook bỏ qua dự án đó. Token phải dài ít nhất 32 ký tự, nếu không service sẽ không khởi động.

### 2.3 Khởi động lại & kiểm tra

```bash
systemctl restart qtopia-deploy-hook && journalctl -u qtopia-deploy-hook -n 5 --no-pager
```

Log phải có dòng `CMS deploy hook listening on http://127.0.0.1:8790 (projects: qtopia, sensa-park, norton-park)`.

Thử trạng thái (thay token):

```bash
curl -s -H "Authorization: Bearer <token norton>" "https://canho-qtopia.vn/cms-deploy?project=norton-park"
```

Kết quả mong đợi: JSON `{"state":"IDLE",…}`. Nếu nhận `401` là token sai; `404` / `400` là dự án chưa được bật.

> Service chạy bằng root (Node qua nvm), nên không cần `ReadWritePaths`. Nếu sau này chuyển sang user `www-data`, phải thêm `/var/www/nortonpark` và `/var/www/sensa` vào `ReadWritePaths`.

---

## 3. Supabase: secrets, Auth, thành viên

### 3.1 Secrets cho Edge Function

Tên secret theo dự án = `<TÊN>_` + id viết hoa, `-` đổi thành `_`.

```bash
cd cms-supabase
npx supabase secrets set \
  DEPLOY_HOOK_NORTON_PARK=https://canho-qtopia.vn/cms-deploy \
  DEPLOY_HOOK_TOKEN_NORTON_PARK=<token norton> \
  DEPLOY_HOOK_SENSA_PARK=https://canho-qtopia.vn/cms-deploy \
  DEPLOY_HOOK_TOKEN_SENSA_PARK=<token sensa> \
  DEPLOY_HOOK_QTOPIA=https://canho-qtopia.vn/cms-deploy \
  DEPLOY_HOOK_TOKEN_QTOPIA=<token qtopia>
```

- Một URL `/cms-deploy` dùng chung cho cả 3 dự án; hook phân biệt dự án theo `project` trong body và theo token.
- `DEPLOY_HOOK_NORTON_PARK` và `DEPLOY_HOOK_SENSA_PARK` trước đây trỏ tới **Vercel Deploy Hook**. Phải đổi sang URL VPS như trên. Nếu không, Đăng chỉ build lại bản Vercel cũ.
- Token phải **trùng** với giá trị trong `/etc/qtopia-deploy-hook.env`.

### 3.2 Cho phép origin của CMS chung

Giả sử CMS chung chạy tại `https://cms-landing.vercel.app` (hoặc domain riêng, ví dụ `https://cms.<domain>`; xem mục 4).

1. **Secret CORS** của `cms-admin` (giữ các origin CMS cũ cho tới khi ngừng chúng, cách nhau bằng dấu phẩy, không có `/` cuối):
   ```bash
   npx supabase secrets set CMS_ORIGINS=https://cms-landing.vercel.app,https://<origin CMS cũ 1>,https://<origin CMS cũ 2>
   ```
2. **Supabase → Authentication → URL Configuration → Redirect URLs:** thêm `https://cms-landing.vercel.app/**` (khi chạy ở máy thì thêm `http://localhost:5190/**`). CMS gửi `redirectTo = <origin>/`.
3. Edge Function **không đổi code**. Không cần deploy lại `cms-admin` / `collect` (secret mới có hiệu lực ngay). Nếu Đăng báo lỗi CORS thì deploy lại:
   ```bash
   npx supabase functions deploy cms-admin --no-verify-jwt
   ```

### 3.3 Thành viên

Mỗi người cần có dòng trong `cms_members` cho **từng dự án** muốn thấy. Owner tự thêm ở trang **Thành viên** của CMS. Owner đầu tiên thêm qua SQL Editor:

```sql
insert into public.cms_members (project_id, email, role) values
  ('norton-park', 'ten@congty.vn', 'owner'),
  ('sensa-park',  'ten@congty.vn', 'editor'),
  ('qtopia',      'ten@congty.vn', 'owner')
on conflict do nothing;
```

### 3.4 Domain chính của dự án (đã có migration)

`cms_projects.site_url` / `site_origins` đã được đặt bởi các migration `*_multi_domain.sql`. Các giá trị này cho phép analytics (`collect`) nhận sự kiện từ mọi domain. Thêm domain mới thì cập nhật `site_origins` (mục 7.2).

---

## 4. Deploy landing-cms lên Vercel

### 4.1 Tạo repo git cho landing-cms (một lần)

`landing-cms/` chưa là repo git. Tạo repo riêng giống các CMS cũ:

```bash
cd landing-cms
git init -b main
git add .
git commit -m "CMS chung cho landing page bất động sản"
```

```bash
gh repo create linhlh-del/landing-cms --private --source . --push
```

`.gitignore` đã loại `node_modules`, `dist`, `.demo`, `.env.local`.

### 4.2 Tạo project Vercel

1. Vercel → **Add New → Project** → import `linhlh-del/landing-cms`.
2. Framework: **Vite**. Build command `npm run build`, output `dist` (có sẵn trong `vercel.json`, kèm rewrite SPA và các header bảo mật / noindex).
3. **Environment Variables** (Production + Preview):

| Biến | Giá trị |
|---|---|
| `VITE_SUPABASE_URL` | `https://ocbsfqgqukhaixskzwdz.supabase.co` |
| `VITE_SUPABASE_ANON_KEY` | anon key |
| `VITE_SITE_URL_<ID>` (tuỳ chọn) | Đổi domain chính của 1 dự án mà không sửa code, ví dụ `VITE_SITE_URL_QTOPIA=https://canho-qtopia.vn` |
| `VITE_SCHEMA_URL_<ID>` / `VITE_STATUS_URL_<ID>` (tuỳ chọn) | URL schema / trạng thái riêng |

**Không** đặt `VITE_CMS_DEMO` trên Vercel. Chế độ demo chỉ chạy với `npm run dev`; bản build bỏ qua biến này.

4. Deploy. Nếu dùng domain riêng: Settings → Domains → thêm `cms.<domain>`. Sau đó cập nhật **lại** mục 3.2 (`CMS_ORIGINS` + Redirect URLs) theo đúng origin cuối cùng.

Domain chính mặc định của từng dự án nằm ở `src/project.js`: norton `canho-nortonpark.vn`, sensa `sensaparkmik.vn`, qtopia `canho-qtopia.vn`, palm-river `canho-palmriver.vn` / `canho-palmriver.com.vn`.

---

## 5. Kiểm tra sau triển khai

Làm lần lượt cho từng dự án:

- [ ] Mở CMS → đăng nhập Google → thấy đúng danh sách dự án được cấp quyền.
- [ ] **Nội dung & ảnh:** các section hiện đủ, mục có danh sách hiện khung "· N ảnh / mục" kèm nút **+ Thêm**.
- [ ] **Thẻ head & tracking:** có tab **Tất cả domain** và tab từng domain. Bảng tổng hợp hiện GTM đang lấy từ `site.env` (qtopia).
- [ ] Sửa thử 1 chữ → **Lưu nháp** → **Đăng & lịch sử** → **Đăng lên website**.
- [ ] Thẻ **Build website** chuyển `Đang chờ build` → `Đang build` → `Đã lên website` (vài phút). Xem log nếu `Build lỗi`.
- [ ] Thẻ **Nội dung trên website** báo **"Website đang chạy đúng bản đã đăng"**.
- [ ] Kiểm tra HTML thật:
  ```bash
  curl -s https://nortonparkhome.vn/ | grep -o 'GTM-[A-Z0-9]*\|google-site-verification" content="[^"]*"' | sort -u
  ```
  So với bảng tổng hợp trong CMS: mã riêng chỉ xuất hiện ở đúng domain, mã chung xuất hiện ở mọi domain.
- [ ] Hoàn tác bản thử: **Khôi phục** phiên bản trước (tạo phiên bản mới và build lại).

---

## 6. Chạy & kiểm thử ở máy (demo)

```bash
cd landing-cms && npm install
```

Có Supabase thật: tạo `.env.local` gồm `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, rồi `npm run dev` → http://localhost:5190.
Lưu ý: Đăng ở đây sẽ kích hoạt build **production** trên VPS.

Muốn thử mà không đụng Supabase / VPS, đặt `.env.local` chỉ một dòng `VITE_CMS_DEMO=1`, rồi:

```bash
cd norton-park && npm run build:sites -- canho-nortonpark.vn
```

```bash
cd landing-cms && npm run dev
```

1. Bước đầu build website để có `dist-sites/<domain chính>/cms-schema.json`; CMS demo đọc schema từ đây.
2. Sửa và Đăng trong CMS demo (dữ liệu nằm ở `landing-cms/.demo/`).
3. Build website với nội dung đã đăng, rồi mở `dist-sites/<domain>/index.html` để kiểm tra:
   ```bash
   cd norton-park && CMS_SUPABASE_URL=http://localhost:5190/__demo CMS_SUPABASE_ANON_KEY=demo npm run build:sites -- canho-nortonpark.vn nortonparkhome.vn
   ```
4. Sau khi thử xong, đưa file sinh ra về trạng thái trống để lần chạy dev sau không mang nội dung thử:
   ```bash
   printf '{}\n' > src/generated/cms-content.json
   ```
   Ảnh thử trong `public/images/cms/` (norton) hoặc `public/assets/cms/` (sensa, qtopia) xoá được, vì các thư mục này không commit.

---

## 7. Thêm dự án / domain / danh sách mới

### 7.1 Thêm dự án mới

1. **Supabase:**
   - Migration đăng ký project (`insert into cms_projects (id, name, site_url, site_origins …)`) + owner (xem `20261106000000_qtopia_project.sql`, `…_owner.sql`).
   - Thêm id vào `PROJECTS` trong `cms-supabase/supabase/functions/_shared/util.ts` → `npx supabase functions deploy cms-admin --no-verify-jwt` và `collect --no-verify-jwt`.
2. **Website:**
   - Chép từ `norton-park` 3 file giống hệt nhau giữa các dự án: `scripts/cms-head.mjs`, `scripts/fetch-cms.mjs` (đổi `CMS_PROJECT_ID` mặc định và thư mục ảnh), `src/cms/lists-core.js`.
   - Viết `src/cms/schema.js` + `src/cms/lists.js` + `src/cms/content.js`, và ghi `cms-schema.json` (có `domains: cmsDomains(root)`) cùng `cms-status.json` lúc build.
   - nginx: header `Access-Control-Allow-Origin: *` và `Cache-Control: no-store` cho `/cms-(schema|status).json`.
3. **Deploy hook:** thêm mục vào `ALL_PROJECTS` trong `vps-deploy-hook/server.mjs` (thư mục, `script: 'build:release'`, `DEPLOY_HOOK_TOKEN_<ID>`) → làm lại mục 2 và 3.1.
4. **CMS:** thêm 1 dòng vào `PROJECTS` trong `landing-cms/src/project.js` → commit, push (Vercel tự deploy).

### 7.2 Thêm domain cho dự án

1. Website: tạo `sites/<domain>/site.env` (`VITE_SITE_URL=https://<domain>`, tuỳ chọn `VITE_GTM_ID`…), cấu hình nginx / Cloudflare theo `deploy/DEPLOY*.md` của dự án → push → `npm run build:release` trên VPS.
2. Supabase: thêm `https://<domain>` vào `cms_projects.site_origins` (để analytics nhận sự kiện).
3. CMS: domain tự xuất hiện trong tab **Thẻ head & tracking** sau lần build đó (đọc từ `schema.domains`).

### 7.3 Thêm danh sách thêm/bớt được

1. Khai báo trong `src/cms/lists.js` của website:
   ```js
   { section: 'lifestyle', key: 'site.lifestyle', label: 'Carousel tiện ích', itemLabel: 'Tiện ích', min: 1, max: 20,
     fields: [['title', 'Tiêu đề'], ['body', 'Mô tả', 'textarea']],
     images: [{ key: 'image', label: 'Ảnh', ratio: '4/3', altKey: 'imageLabel', clear: ['srcSet'], size: ['w', 'h'] }],
     blank: ['span'] }
   ```
   - `section` = id section trong `schema.js`.
   - `key` = đường dẫn mảng (norton / sensa: `site.<đường dẫn trong data>`; sensa gallery: `gallery.<nhóm>.items`; qtopia: `<tên object registerCms>.<đường dẫn>`).
   - `scalar: true` dùng cho mảng chuỗi.
   - `clear` = các khoá ảnh đáp ứng cần bỏ khi ảnh bị thay; `size` = các khoá nhận kích thước của ảnh mới.
   - `blank` = các khoá không chép sang phần tử mới.
2. Nếu component import thẳng file dữ liệu (không qua `site` / `registerCms`), cho nó đọc bản đã áp CMS (ví dụ sensa: `cmsGallery`, `cmsAmenityItems` trong `src/cms/content.js`).
3. Build thử (mục 6) → commit → push → `build:release`. Không phải sửa CMS.

---

## 8. Vận hành hằng ngày

| Việc | Cách làm |
|---|---|
| Sửa chữ / ảnh | CMS → Nội dung & ảnh → chọn section → sửa → **Lưu nháp** → Đăng & lịch sử → **Đăng** |
| Thêm / bớt / đổi thứ tự ảnh gallery | Trong section, khung danh sách: **+ Thêm**, **Xoá**, ↑ ↓, bấm "Sửa" để thay ảnh / chú thích. Mục mới **phải có ảnh** (thiếu ảnh → website bỏ qua, CMS gắn nhãn đỏ) |
| Bỏ hết thay đổi một danh sách | Nút **Dùng danh sách mặc định** |
| Gắn thẻ Google cho **mọi domain** | Thẻ head & tracking → tab **Tất cả domain** → nhập mã → Lưu nháp → Đăng |
| Gắn thẻ cho **một domain** | Tab của domain đó → nhập mã (ô trống = kế thừa mã chung, placeholder cho biết mã đang dùng) → Lưu nháp → Đăng |
| Xác minh Search Console | Nên nhập ở **tab từng domain** (mỗi domain một mã) |
| Kiểm tra mã có hiệu lực | Bảng tổng hợp cuối trang Thẻ head (riêng / chung / site.env) |
| Hoàn tác | Đăng & lịch sử → **Khôi phục** phiên bản cũ (website build lại) |
| Phát hành code mới | `cd /var/www/<dự án>/src && git pull --ff-only && npm ci && npm run build:release` |
| Rollback 1 domain (không qua CMS) | `cd /var/www/<dự án>/sites/<domain> && ls releases && ln -sfn releases/<id> current.tmp && mv -T current.tmp current` |

Thời gian từ khi Đăng tới khi website cập nhật: khoảng 2–6 phút, tuỳ số domain. Các lần Đăng liên tiếp trong lúc đang build được gộp thành một lần build kế tiếp.

---

## 9. Xử lý sự cố

| Triệu chứng | Nguyên nhân thường gặp | Cách xử lý |
|---|---|---|
| Đăng nhập xong quay về trang lỗi / không vào được | Origin CMS chưa có trong Redirect URLs | Mục 3.2 bước 2 |
| "Tài khoản … chưa được cấp quyền cho dự án nào" | Chưa có dòng `cms_members` | Mục 3.3 |
| Đăng báo lỗi mạng / CORS | Origin chưa có trong `CMS_ORIGINS` | Mục 3.2 bước 1 |
| "Không tải được schema từ …/cms-schema.json" | Website chưa build bản mới, hoặc thiếu header CORS | Mục 1.3, 1.4 |
| Đăng xong báo "chưa build lại website: Chưa cấu hình DEPLOY_HOOK" | Thiếu secret `DEPLOY_HOOK_<ID>` | Mục 3.1 |
| Build website: "VPS deploy hook HTTP 401" | Token Supabase ≠ token VPS | Đặt lại cho trùng (mục 2.2, 3.1) |
| Build website: "HTTP 400 / project" | Dự án chưa bật trên hook (thiếu token trong env) | Mục 2.2–2.3 |
| Website "đang chạy bản cũ" mãi | Build lỗi (xem log trong CMS) hoặc `fetch-cms` không lấy được nội dung | `journalctl -u qtopia-deploy-hook`, chạy tay `npm run build:release` để xem lỗi |
| "Website build KHÔNG lấy được nội dung CMS" (configured=false) | `.env.production` thiếu `CMS_SUPABASE_URL` / `CMS_SUPABASE_ANON_KEY` | Mục 1.2 |
| Thẻ GTM không đổi dù đã đăng | Ô mã sai định dạng (bị bỏ qua) | CMS hiện chữ đỏ "Sai định dạng"; xem cảnh báo `[cms] Bỏ qua …` trong log build |
| Ảnh mới trong gallery không hiện | Mục mới chưa có ảnh, hoặc tải ảnh lỗi khi build | Thêm ảnh; build lỗi tải ảnh sẽ dừng hẳn (website giữ bản cũ) |
| Danh sách trên website vẫn như cũ | Website chạy code trước commit CMS chung | `git pull` + `build:release` (mục 1.3) |

---

## 10. Ngừng các CMS cũ

Làm sau khi CMS chung chạy ổn ít nhất một chu kỳ Đăng cho mỗi dự án:

1. Thông báo cho biên tập viên địa chỉ CMS mới. Quyền giữ nguyên vì dùng chung bảng `cms_members`.
2. Gỡ (hoặc đặt "pause") các project Vercel `norton-park-cms`, `sensa-park-cms`, `qtopia-cms`, `palm-river-*-cms`.
3. Xoá origin cũ khỏi `CMS_ORIGINS` và khỏi Redirect URLs.
4. Xoá các secret không dùng nữa: `VERCEL_PROJECT_ID_*`, `VERCEL_TOKEN`, nếu website đã chạy hết trên VPS.

> Hai CMS cũ và CMS mới có thể chạy **song song** an toàn trong giai đoạn chuyển đổi, vì cùng đọc và ghi một bảng. Ngoại lệ: một danh sách đã sửa bằng CMS mới (`lists`) thì CMS cũ không hiển thị được, nên tránh sửa danh sách bằng CMS cũ.
