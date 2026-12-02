# landing-cms — CMS chung cho các landing page bất động sản

Một CMS (Vite + React + Supabase dùng chung `cms-supabase/`) thay cho các bản sao `norton-park-cms`, `sensa-park-cms`,
`qtopia-cms`, `palm-river-*-cms`. Đăng nhập Google → chọn dự án (chỉ hiện dự án email là thành viên trong `cms_members`) →
sửa nội dung / ảnh / danh sách / SEO / thẻ Google → Đăng (Edge Function `cms-admin` → deploy hook VPS → `npm run build:release`).

Dữ liệu, quyền (RLS), Edge Function giữ nguyên như các CMS cũ — chỉ đổi giao diện.

## Chạy local

```bash
cd landing-cms
npm install
cp .env.example .env.local   # điền VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY
npm run dev                  # http://localhost:5190
```

Origin CMS phải có trong Supabase Auth → Redirect URLs và secret `CMS_ORIGINS` của `cms-admin` (local: `http://localhost:5190`).

### Chế độ demo (không cần Supabase)

`.env.local` chỉ có `VITE_CMS_DEMO=1` → bỏ đăng nhập (owner mọi dự án). Máy chủ demo trong dev server (`demo-server.mjs`)
lưu nháp / bản đã đăng / ảnh vào `.demo/` và giả lập đúng API Supabase mà website gọi lúc build, nên build thử được:

```bash
# 1. build website một lần để có cms-schema.json (CMS đọc schema từ dist-sites/<domain chính>/ hoặc dist/)
cd ../norton-park && npm run build:sites -- canho-nortonpark.vn
# 2. sửa + Đăng trong CMS demo, rồi build lại với nội dung đã đăng
CMS_SUPABASE_URL=http://localhost:5190/__demo CMS_SUPABASE_ANON_KEY=demo npm run build:sites -- canho-nortonpark.vn nortonparkhome.vn
```

Đăng ở chế độ demo không gọi deploy hook — build website thủ công như trên.

## Thêm dự án

1. `src/project.js` → thêm vào `PROJECTS` (id, tên, domain chính, màu).
2. `cms-supabase`: migration đăng ký project + owner, thêm id vào `PROJECTS` trong `supabase/functions/_shared/util.ts`, deploy lại `cms-admin` và `collect`.
3. Website: `scripts/fetch-cms.mjs`, `scripts/cms-head.mjs`, `src/cms/lists-core.js`, `src/cms/site-content.js` (chép từ norton-park — giống hệt nhau giữa các dự án; `site-content.js` cũng giống `landing-cms/src/lib/site-content.js`), gọi `resolveSiteContent(nội dung, host của VITE_SITE_URL)` trong `src/cms/content.js`, xuất `cms-schema.json` (+ `domains`) và `cms-status.json`.

## Hợp đồng nội dung (bổ sung so với `qtopia-cms/SCHEMA-FORMAT.md`)

### Danh sách thêm / bớt được — `section.lists[]` trong schema, `content.lists` trong nội dung

```jsonc
// schema (website sinh bằng listSchema() trong src/cms/lists-core.js)
{ "key": "site.lifestyle", "label": "Carousel tiện ích", "itemLabel": "Tiện ích", "min": 1, "max": 20,
  "fields": [{ "key": "title", "label": "Tiêu đề", "type": "text" }],
  "images": [{ "key": "image", "label": "Ảnh", "ratio": "4/3", "altKey": "imageLabel" }],
  "items":  [{ "title": "…" | { "vi": "…", "en": "…" }, "image": "/images/a.jpg", "imageLabel": "…" }] }
// nội dung đã đăng
"lists": { "site.lifestyle": [ { "_id": "d1", "_from": 1 },
                               { "_id": "x9", "_from": null, "title": "…", "image": { "src": "https://…/cms-media/…webp" } } ] }
```

- Có `lists[key]` → website thay **cả mảng** (thứ tự, thêm, xoá). `_from` = chỉ số phần tử mặc định gốc (giữ khoá kỹ thuật, trường trống = mặc định); `null` = phần tử mới (khuôn = phần tử đầu, chữ/ảnh để trống). Phần tử mới thiếu ảnh bị website bỏ qua.
- Khoá phẳng cũ (`texts["site.lifestyle.0.title"]`, `images["site.lifestyle.0.image"]`) được CMS gộp vào danh sách ở lần sửa đầu rồi xoá; website bỏ qua khoá phẳng thuộc danh sách đã có.
- `fetch-cms.mjs` tải mọi ảnh `{ src }` trong `lists` về domain website (rồi tối ưu AVIF/WebP như ảnh CMS khác).

Danh sách đang khai báo:

| Dự án | File | Danh sách |
|---|---|---|
| norton-park | `src/cms/lists.js` | trạm (ảnh), số liệu, carousel tiện ích (ảnh), tin trang chủ (ảnh), bài trang Tin tức (ảnh), FAQ |
| sensa-park-new | `src/cms/lists.js` | gallery Ngoại cảnh / Tiện ích / Căn hộ mẫu (ảnh), carousel tiện ích nổi bật 2 nhóm (ảnh), số liệu hero, ý chính, số liệu tổng quan, khoảng cách |
| qtopia-landing | `src/cms/lists.js` | ảnh từng nhóm tiện ích nổi bật, gạch đầu dòng màn câu chuyện, số liệu, thời gian di chuyển, địa điểm xung quanh, FAQ |

### Thẻ Google theo domain — `head` và `head.sites`

```jsonc
"head": {
  "ga4Id": "G-…", "customHead": "<meta …>",              // TẤT CẢ domain của dự án
  "sites": { "nortonparkhome.vn": { "gtmId": "GTM-…", "googleVerification": "…", "customHead": "…" } }  // riêng 1 domain
}
```

Website gộp lúc build từng domain (`resolveHead` trong `scripts/cms-head.mjs`, domain = host của `VITE_SITE_URL`):
mã ID: riêng domain → tất cả domain → biến môi trường của domain (`sites/<domain>/site.env`: `VITE_GTM_ID`, `VITE_GA4_ID`, `VITE_GSC_VERIFICATION`);
`customHead` / `customBodyStart`: mã chung rồi nối thêm mã riêng. Chỉ owner sửa được (`cms-admin` chặn mọi thay đổi `head`).
Schema có `domains: [{ host, env }]` (sinh từ `sites/*/site.env`) để CMS hiện tab từng domain và mã đang kế thừa.

### Nội dung riêng từng domain — `sites`

```jsonc
"sites": { "nortonparkhome.vn": { "seo": { "/": { "vi": { "title": "…" } } }, "texts": { "hero.title1": { "vi": "…" } }, "lists": { "site.faq": [ … ] } } }
```

Thanh **Phạm vi sửa** (Tất cả domain / Riêng domain) trên trang Nội dung, Bố cục, SEO, Thông tin chung. Website gộp lúc build:
riêng domain → chung → mặc định trong code (`resolveSiteContent` trong `src/cms/site-content.js`). Chi tiết: `KIEN-TRUC.md` mục 5.6.
