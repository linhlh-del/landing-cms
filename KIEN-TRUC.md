# CMS landing page bất động sản — Kiến trúc tổng thể & chức năng

> Phạm vi: CMS chung `landing-cms/` + backend Supabase dùng chung `cms-supabase/` + các landing page
> `norton-park`, `sensa-park-new` (Imperia Sensa Park), `qtopia-landing` (và `palm-river-*` dùng chung backend).
> Cập nhật: 17/11/2026.

---

## 1. Tóm tắt

- **Một CMS cho mọi dự án.** Người dùng đăng nhập Google, chọn dự án, sửa nội dung, rồi bấm **Đăng**.
- **Website là HTML tĩnh.** Mỗi landing page là React + Vite, được prerender thành HTML tĩnh để giữ SEO. Website **không gọi CMS khi khách xem trang**: nội dung CMS được lấy **lúc build** và đóng vào HTML. Ảnh CMS được tải về domain của website rồi tối ưu sang AVIF/WebP.
- **Mỗi dự án chạy nhiều domain**, mỗi domain có một bản build riêng (canonical, sitemap và thẻ Google riêng). Thẻ Google **và nội dung (chữ, ảnh, danh sách, SEO, bố cục, thông tin chung)** đặt được cho **tất cả domain** hoặc **riêng từng domain** (mục 5.6).
- **Đăng là build lại website.** Bấm Đăng sẽ gọi Edge Function `cms-admin`, rồi tới deploy hook trên VPS, rồi chạy `npm run build:release`. Lệnh này build từng domain vào một thư mục release mới và đổi symlink `current`, nên website không gián đoạn. Domain nào build lỗi thì giữ nguyên bản đang chạy.

---

## 2. Sơ đồ thành phần

```mermaid
flowchart LR
  subgraph Browser["Trình duyệt biên tập viên"]
    CMS["landing-cms<br/>(Vite + React, Vercel)"]
  end

  subgraph Supabase["Supabase (dùng chung, project ocbsfqgqukhaixskzwdz)"]
    AUTH["Auth (Google)"]
    DB[("Postgres + RLS<br/>cms_projects · cms_members<br/>cms_content · cms_versions<br/>cms_leads · cms_events · cms_audit_log")]
    ST[("Storage<br/>bucket cms-media")]
    FA["Edge Function<br/>cms-admin<br/>(publish · rollback · deploy_status)"]
    FC["Edge Function<br/>collect (analytics)"]
    RPC["RPC cms_get_published_content(p)"]
  end

  subgraph VPS["VPS (Cloudflare Tunnel → nginx)"]
    HOOK["deploy hook<br/>127.0.0.1:8790 ← /cms-deploy"]
    subgraph SRC["/var/www/&lt;dự án&gt;/src (git clone)"]
      REL["npm run build:release<br/>fetch-cms → build từng domain → prerender"]
    end
    SITES["/var/www/&lt;dự án&gt;/sites/&lt;domain&gt;/current<br/>(HTML tĩnh, nginx root)"]
  end

  Visitor["Khách truy cập"] -->|HTTPS| SITES
  CMS -->|đăng nhập| AUTH
  CMS -->|đọc / lưu nháp (RLS)| DB
  CMS -->|tải ảnh WebP| ST
  CMS -->|Đăng / Khôi phục| FA
  CMS -->|đọc cms-schema.json · cms-status.json| SITES
  FA -->|POST Bearer token| HOOK
  HOOK --> REL
  REL -->|anon key| RPC
  RPC --> DB
  REL -->|tải ảnh| ST
  REL -->|đổi symlink| SITES
  SITES -.->|tracker| FC --> DB
```

---

## 3. Thành phần & trách nhiệm

| Thành phần | Vị trí | Vai trò |
|---|---|---|
| **CMS chung** | `landing-cms/` | Giao diện biên tập cho mọi dự án: chọn dự án, nội dung & ảnh, danh sách ảnh, bố cục, SEO, thông tin chung, thẻ head theo domain, lead, đăng & lịch sử, thành viên, nhật ký. Thay cho `norton-park-cms`, `sensa-park-cms`, `qtopia-cms`, `palm-river-*-cms` (4 bản sao gần như y hệt). |
| **Backend** | `cms-supabase/` | Migration (bảng, RLS, bucket), Edge Function `cms-admin` và `collect`, deploy hook VPS (`vps-deploy-hook/server.mjs`). |
| **Landing page** | `norton-park/`, `sensa-park-new/`, `qtopia-landing/` | Mỗi repo git riêng (nhánh `main`). Tự mô tả phần sửa được (`cms-schema.json`), lấy bản đã đăng lúc build, áp lên dữ liệu mặc định trong code, ghi `cms-status.json`. |
| **Deploy hook** | VPS `/opt/qtopia-deploy-hook/server.mjs` (bản gốc: `cms-supabase/vps-deploy-hook/server.mjs`) | Nhận lệnh build có Bearer token riêng theo dự án. Thư mục và lệnh build cố định trong code; request không truyền được lệnh. Gộp các lần Đăng liên tiếp thành một lần build. |

### Dự án đang quản lý

| project id | Landing (repo) | Domain (thư mục `sites/`) | Thư mục VPS |
|---|---|---|---|
| `norton-park` | `norton-park` (linhlh-del/norton-park) | canho-nortonpark.vn (chính), nortonpark-binhduong.vn, nortonparkhome.vn, nortonparkliving.vn, nortonparkresidences.com | `/var/www/nortonpark` |
| `sensa-park` | `sensa-park-new` (linhlh-del/imperia-sensa-park) | sensaparkmik.vn (chính), canhoimperiasensa.vn, sensapark-residences.vn | `/var/www/sensa` |
| `qtopia` | `qtopia-landing` (linhlh-del/qtopia) | canho-qtopia.vn (chính), qtopialiving.com, qtopialiving.vn, qtopiaresidence.vn, qtopiaresortcity.vn, qtopiaseaside.vn | `/var/www/qtopia` |
| `palm-river-mkt`, `palm-river-no-rever` | `palm-river-mkt`, `palm-river-no-rever` | canho-palmriver.vn, canho-palmriver.com.vn | `/var/www/html/...` |

Danh mục dự án trong CMS nằm ở `landing-cms/src/project.js` (`PROJECTS`). Trong đó, domain chính là nơi CMS đọc `cms-schema.json` và `cms-status.json`.

---

## 4. Luồng dữ liệu

### 4.1 Sửa & đăng

```mermaid
sequenceDiagram
  actor E as Biên tập viên
  participant C as landing-cms
  participant S as Supabase
  participant H as Deploy hook (VPS)
  participant B as build:release
  participant W as Website

  E->>C: Đăng nhập Google, chọn dự án
  C->>S: cms_members (dự án mình là thành viên + vai trò)
  C->>W: GET /cms-schema.json (section, trường, danh sách, domain)
  C->>S: đọc cms_content.draft
  E->>C: sửa chữ / ảnh / danh sách / thẻ head
  C->>S: tải ảnh → Storage cms-media/<project>/<yyyy-mm>/…webp
  E->>C: Lưu nháp
  C->>S: update cms_content.draft (chống ghi đè: so draft_updated_at)
  E->>C: Đăng
  C->>S: cms-admin publish → published = draft, thêm cms_versions
  S->>H: POST /cms-deploy {project} + Bearer token
  H->>B: npm run build:release (thư mục cố định)
  B->>S: RPC cms_get_published_content(p) + tải ảnh
  B->>W: build từng domain → đổi symlink current
  C->>W: hỏi /cms-status.json mỗi 20 giây → so mã băm nội dung
  C-->>E: "Website đang chạy đúng bản đã đăng"
```

### 4.2 Bên trong một lần build website

1. **`scripts/fetch-cms.mjs`** (chạy một lần cho mọi domain):
   - Gọi RPC bằng anon key. Anon key chỉ đọc được bản đã đăng, không đọc được bản nháp.
   - Tải mọi ảnh CMS về `public/images/cms/` (norton) hoặc `public/assets/cms/` (sensa, qtopia). Phạm vi tải gồm `images`, `seo[*].ogImage` và ảnh trong `lists`.
   - Ghi `src/generated/cms-content.json` và `public/cms-status.json`. File trạng thái chứa mã băm sha256 (16 ký tự) của bản đã đăng, số chữ, ảnh và danh sách.
   - Đã cấu hình env CMS mà Supabase lỗi thì **dừng build** (exit 1), mọi domain giữ bản đang chạy. Chưa cấu hình env CMS thì build bằng nội dung mặc định trong code.
2. **Build từng domain** (`scripts/sites.mjs` → `buildSite`):
   - `sites/<domain>/site.env` được gán vào môi trường. Trong đó có `VITE_SITE_URL` và các mã GTM/GA4 dự phòng.
   - `vite.config.js` gộp thẻ head cho đúng domain đó (mục 5.4), rồi chạy `vite build`.
3. **Prerender** (norton: React SSR; sensa: Puppeteer; qtopia: SSR) ra HTML tĩnh cho từng route, kèm sitemap, robots và `cms-schema.json` (có `domains`).
4. **`scripts/release.mjs`** build vào `sites/<domain>/releases/<id>`, đổi symlink `current` bằng một lệnh rename, và giữ 5 bản gần nhất để rollback.

---

## 5. Chức năng CMS

### 5.1 Chọn dự án & phân quyền

- Màn hình `/` liệt kê các dự án mà email đăng nhập có trong `cms_members`. Nếu chỉ có một dự án thì vào thẳng dự án đó.
- Mọi trang nằm dưới `/<project>/…`. Nút **Đổi dự án** sẽ hỏi lại trước nếu còn thay đổi chưa lưu.
- Quyền được kiểm tra ở **database (RLS)** và trong `cms-admin`, không chỉ ẩn nút trên giao diện:

| Vai trò | Quyền |
|---|---|
| owner | Toàn quyền, kể cả **thẻ head & tracking**, endpoint lead, thành viên, nhật ký |
| editor | Chữ, ảnh, danh sách, bố cục, SEO, thông tin chung; được Đăng |
| sales | Xem / cập nhật lead, xuất CSV |
| viewer | Chỉ xem dashboard |

### 5.2 Nội dung & ảnh theo section

- Website tự khai báo các section trong `cms-schema.json`, sinh từ `src/cms/schema.js` lúc build. Thêm hoặc bớt trường **chỉ cần sửa website**, không phải sửa CMS.
- **Trường chữ:** `text` / `textarea`, có bộ đếm ký tự. Nếu website có nhiều ngôn ngữ (norton: vi/en) thì sửa theo tab ngôn ngữ. Ô để trống nghĩa là website dùng giá trị mặc định (hiện ở dạng chữ mờ).
- **Ảnh đơn:**
  - Tải ảnh mới: trình duyệt tự nén sang WebP, cạnh dài tối đa 2400px.
  - Hoặc chọn ảnh từ thư viện của dự án.
  - Có ô alt cho từng ảnh và nút "Dùng ảnh mặc định".

### 5.3 Danh sách ảnh / danh sách thêm-bớt được

Áp dụng cho gallery, carousel tiện ích, tin, FAQ, số liệu…

- **Thao tác:** thêm mục, xoá mục, đổi thứ tự (↑ ↓), thay ảnh và alt của từng mục, sửa chữ từng mục, và "Dùng danh sách mặc định".
- **Cách lưu:** `content.lists[key]` là một mảng. Mỗi phần tử có dạng `{ _id, _from, <trường>…, <ảnh>: { src, width, height } }`.
  - `_from` là chỉ số của phần tử mặc định gốc. Website giữ lại các khoá kỹ thuật của phần tử gốc (id, kích thước ô…), và trường nào để trống thì dùng giá trị mặc định.
  - `_from = null` nghĩa là phần tử mới, dựng theo khuôn của phần tử đầu tiên. Phần tử mới thiếu ảnh bị website bỏ qua; CMS gắn nhãn đỏ để báo trước.
  - Khi ảnh bị thay, website bỏ `srcSet` cũ và gán kích thước của ảnh mới.
- **Tương thích ngược:** trước đây danh sách được lưu theo khoá phẳng (`texts["site.lifestyle.0.title"]`). Ở lần sửa đầu tiên, CMS gộp các khoá này vào danh sách rồi xoá chúng; website bỏ qua khoá phẳng thuộc một danh sách đã có.
- **Danh sách đã khai báo:**

| Dự án | Section → danh sách |
|---|---|
| Norton Park | 3 trạm (ảnh), Số liệu, Carousel tiện ích (ảnh), Tin trang chủ (ảnh), Bài trang Tin tức (ảnh), FAQ |
| Imperia Sensa Park | Gallery Ngoại cảnh / Tiện ích / Căn hộ mẫu (ảnh), Carousel tiện ích nổi bật — Cảnh quan / Tiện ích (ảnh), Số liệu hero, Ý chính, Số liệu tổng quan, Khoảng cách |
| QTOPIA | Ảnh từng nhóm Tiện ích nổi bật, Gạch đầu dòng màn câu chuyện, Số liệu, Thời gian di chuyển, Địa điểm xung quanh (từng nhóm), FAQ |

- **Khai báo:** mỗi landing có `src/cms/lists.js` (danh sách nào, trường nào, ảnh nào). Lõi xử lý là `src/cms/lists-core.js`, giống hệt nhau ở 3 repo.

### 5.4 Thẻ head & tracking theo domain

Trang **Thẻ head & tracking** (chỉ owner) có một tab **Tất cả domain** và một tab cho mỗi domain. Danh sách domain lấy từ `schema.domains`, sinh từ `sites/*/site.env`.

| Mục | Lưu ở |
|---|---|
| GTM, GA4, Google Ads (AW-), Meta Pixel, TikTok Pixel | `head.<mã>` (tất cả) / `head.sites["<domain>"].<mã>` (riêng) |
| Xác minh: Google Search Console, Facebook, Zalo, Bing | như trên |
| Mã tuỳ chỉnh cuối `<head>` / đầu `<body>` | `customHead`, `customBodyStart` (tất cả + riêng) |

Khi build domain X, `scripts/cms-head.mjs` → `resolveHead()` gộp như sau:

- **Mã ID:** dùng mã riêng của X nếu có; nếu không thì mã của "Tất cả domain"; nếu không nữa thì mã trong `site.env` của X (`VITE_GTM_ID`, `VITE_GA4_ID`, `VITE_GSC_VERIFICATION`).
- **Mã tuỳ chỉnh:** mã chung trước, rồi **nối thêm** mã riêng của X.
- Mọi mã ID được kiểm tra định dạng cả trong CMS lẫn lúc build. Mã sai bị bỏ qua và có cảnh báo, không bao giờ được ghép vào script.

Cách chèn khác nhau giữa các website:

- **norton:** GTM tải sau khi trang tải xong (`src/lib/analytics.js`). Mã Search Console đi qua `src/seo/head.js`. Script inline có `nonce` cho CSP.
- **sensa:** snippet GTM chuẩn chèn vào `<head>`.
- **qtopia:** snippet GTM chèn ngay sau `<meta viewport>`. GA4 lấy từ `site.env` bị bỏ khi đã có GTM, để tránh đếm trùng.

Cuối trang có **bảng tổng hợp** cho biết mã nào đang có hiệu lực ở từng domain và nguồn của nó (riêng / chung / site.env).

### 5.5 Các trang khác

| Trang | Chức năng |
|---|---|
| Dashboard | Analytics realtime (`cms_events` qua Edge Function `collect`) |
| Bố cục section | Ẩn/hiện, đổi thứ tự, chọn biến thể section trang chủ (section khoá: hero, form luôn giữ chỗ) |
| SEO từng trang | Title (≤ 60), description (150–160), og:image, xem trước kết quả Google |
| Thông tin chung | Hotline, Zalo, địa chỉ… (`settings`) |
| Lead / Gửi lead (Worker) | Danh sách lead realtime, xuất CSV; endpoint Worker nhận lead (owner) |
| Đăng & lịch sử | Danh sách thay đổi so với bản đang chạy, Đăng, trạng thái build từ VPS + log, **trạng thái website** (so mã băm `cms-status.json`), khôi phục phiên bản cũ |
| Thành viên / Nhật ký | Owner thêm thành viên + vai trò; nhật ký thao tác |

### 5.6 Nội dung riêng từng domain

Trên các trang **Nội dung & ảnh**, **Bố cục section**, **SEO từng trang**, **Thông tin chung** có thanh **Phạm vi sửa**
(chỉ hiện khi dự án có hơn một domain):

- **Tất cả domain**: sửa nội dung chung, như trước.
- **Riêng `<domain đang mở>`**: sửa lớp ghi đè `content.sites["<domain>"]`. Ô để trống = dùng nội dung chung (hiện chữ mờ / ảnh chung,
  nhãn "Theo bản chung"). Nút "Dùng ảnh chung" / "Dùng danh sách chung" / "Dùng bố cục chung" xoá phần riêng.
- Số trên nút "Riêng …" = số mục domain đó đang đặt riêng. Trang Đăng liệt kê thay đổi riêng domain dạng `<domain> · seo./`.

Quy tắc gộp lúc build domain X (`src/cms/site-content.js` → `resolveSiteContent`, chép giống hệt ở mỗi landing và ở `landing-cms/src/lib/site-content.js`):

| Nhóm | Gộp |
|---|---|
| `texts` | theo khoá; `{ vi, en }` gộp theo từng ngôn ngữ |
| `images`, `settings` | theo khoá |
| `lists` | theo danh sách — danh sách riêng thay **cả** danh sách chung (bắt đầu sửa từ bản chung) |
| `seo` | theo trang, rồi theo trường (title / description / ogImage, từng ngôn ngữ) |
| `layout` | theo trường `order` / `hidden` / `variants` |

`head` / `lead` không nằm trong `sites` (thẻ head riêng domain ở `head.sites`, chỉ owner). `cms-admin` từ chối đăng nếu `sites[*]`
chứa nhóm khác 6 nhóm trên; website cũng bỏ qua nhóm lạ. `fetch-cms.mjs` tải cả ảnh trong `sites[*]` về domain website.

Gợi ý SEO: các domain vệ tinh nên có ít nhất title, description, H1/hero và đoạn giới thiệu riêng để không bị coi là trùng lặp nội dung.

---

## 6. Hợp đồng dữ liệu

### 6.1 Nội dung đã đăng (`cms_content.published`)

```jsonc
{
  "texts":    { "<khoá>": "chuỗi" | { "vi": "…", "en": "…" } },
  "images":   { "<khoá>": { "src", "alt"?, "width"?, "height"? } },
  "lists":    { "<khoá danh sách>": [ { "_id", "_from", "<trường>": "…", "<ảnh>": { "src" } } ] },
  "layout":   { "order": [], "hidden": [], "variants": {} },
  "seo":      { "<path>": { "title", "description", "ogImage": { "src" } } },
  "settings": { "<khoá>": "chuỗi" },
  "head":     { "gtmId", "ga4Id", "googleAdsId", "fbPixelId", "tiktokPixelId",
                "googleVerification", "facebookVerification", "zaloVerification", "bingVerification",
                "customHead", "customBodyStart",
                "sites": { "<domain>": { /* cùng các khoá trên */ } } },
  "lead":     { "endpoint" },
  "sites":    { "<domain>": { "texts"?, "images"?, "lists"?, "seo"?, "settings"?, "layout"? } }  // ghi đè riêng domain (5.6)
}
```

### 6.2 `cms-schema.json` (website → CMS)

`{ version, project, langs, domains: [{ host, env }], sections: [{ id, label, fields[], images[], lists[], variants[], locked, inLayout }], seo[], settings[], lead }`.
Chi tiết trường cũ: `qtopia-cms/SCHEMA-FORMAT.md`; phần `lists` và `domains`: `landing-cms/README.md`.

### 6.3 `cms-status.json` (website → CMS)

`{ project, built_at, commit, configured, content_hash, texts, images, lists, prerender }`. CMS tính sha256 của `published` rồi so với `content_hash` để biết website đã chạy đúng bản đã đăng chưa.

---

## 7. Bảo mật

- Frontend (CMS, website) chỉ dùng **anon key**. Service role key chỉ có trong Edge Function và Cloudflare Worker lead.
- **RLS** theo `cms_members`: ai chỉ thấy và sửa được dự án mình là thành viên. Thay đổi `head` / `lead` chỉ owner được Đăng (kiểm tra trong `cms-admin`).
- **Deploy hook:**
  - Chỉ nghe ở `127.0.0.1`, đi qua nginx HTTPS.
  - Mỗi dự án có token riêng (≥ 32 ký tự), so sánh kiểu constant-time.
  - Thư mục và lệnh build cố định trong code.
- `fetch-cms` chỉ tải ảnh từ host Supabase của CMS (riêng `http://localhost` chỉ chấp nhận cho chế độ demo).
- CORS của `cms-admin` chỉ mở cho các origin trong secret `CMS_ORIGINS` (localhost luôn được phép khi dev).
- Mã tuỳ chỉnh (`customHead`) là HTML chạy toàn quyền trên website. Chỉ owner sửa được, và mỗi lần đăng đều lưu phiên bản để khôi phục.

---

## 8. Chế độ demo (phát triển / kiểm thử)

`landing-cms` chạy với `npm run dev` + `VITE_CMS_DEMO=1`:

- Bỏ đăng nhập; người dùng là owner của mọi dự án.
- `demo-server.mjs` (middleware của dev server) lưu nháp, bản đã đăng, phiên bản và ảnh vào `landing-cms/.demo/`.
- Máy chủ demo giả lập RPC `cms_get_published_content` và Storage tại `http://localhost:5190/__demo`, nên build thật website được mà **không chạm Supabase / VPS**:
  ```bash
  CMS_SUPABASE_URL=http://localhost:5190/__demo CMS_SUPABASE_ANON_KEY=demo npm run build:sites -- <domain>
  ```
- Schema và trạng thái đọc từ `dist-sites/<domain chính>/` (hoặc `dist/`) của website ở máy.

Máy chủ demo không có trong bản build production (chỉ gắn khi `serve` + `VITE_CMS_DEMO=1`).

---

## 9. Mở rộng

- **Thêm danh sách:** khai báo trong `src/cms/lists.js` của website (key = đường dẫn mảng, fields, images, section). Nếu component import thẳng file dữ liệu (như gallery.json của sensa) thì cho nó đọc bản đã áp CMS. Không phải sửa CMS.
- **Thêm dự án:** xem `HUONG-DAN-CAU-HINH-DEPLOY.md`, mục 7.
- **Thêm domain cho dự án:** thêm `sites/<domain>/site.env` → domain tự xuất hiện trong tab thẻ head sau lần build tiếp theo.

## 10. Giới hạn hiện tại

- Mặt bằng căn hộ Norton (`collections[].units[].plans[]`, lồng 3 tầng) chưa là danh sách sửa được.
- Bài tin tức QTOPIA (mỗi bài có route `/tin-tuc/<id>`) chưa thêm/bớt được từ CMS.
- Toàn bộ `cms-content.json` (kể cả thẻ head và nội dung riêng của mọi domain) được nhúng vào JS của website. Dữ liệu này đều công khai, chỉ làm bundle to thêm.
- Đăng sẽ build lại **mọi domain** của dự án (mất vài phút với norton / qtopia).
