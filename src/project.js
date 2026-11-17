/* ============================================================
   DANH MỤC DỰ ÁN — một CMS quản lý nhiều landing page (mỗi dự án = một project_id trong Supabase dùng chung).
   Thêm dự án: thêm một dòng vào PROJECTS + đăng ký project / owner trong cms-supabase (migration) + PROJECTS
   trong supabase/functions/_shared/util.ts.

   Ghi đè URL theo dự án bằng biến môi trường (id viết hoa, '-' → '_'):
     VITE_SITE_URL_<ID>     domain chính (đọc cms-schema.json, cms-status.json, xem trước ảnh mặc định)
     VITE_SCHEMA_URL_<ID>   URL schema riêng (vd. website chạy local)
     VITE_STATUS_URL_<ID>   URL trạng thái build riêng
   Chế độ demo (npm run dev + VITE_CMS_DEMO=1): schema / trạng thái đọc qua máy chủ demo trong vite.config.js.
   ============================================================ */
const env = import.meta.env;
export const DEMO_MODE = Boolean(env.DEV && env.VITE_CMS_DEMO === '1');
const envKey = (id) => id.toUpperCase().replace(/-/g, '_');
const pick = (name, id) => env[`${name}_${envKey(id)}`] || '';

export const PROJECTS = [
  { id: 'norton-park', name: 'Norton Park', siteUrl: 'https://canho-nortonpark.vn', accent: '#8a6a4f', navy: '#2b2118' },
  { id: 'sensa-park', name: 'Imperia Sensa Park', siteUrl: 'https://sensaparkmik.vn', accent: '#68734b', navy: '#1f2416' },
  { id: 'qtopia', name: 'QTOPIA', siteUrl: 'https://canho-qtopia.vn', accent: '#aaec0e', navy: '#050a2e' },
  { id: 'palm-river-mkt', name: 'Palm River MKT', siteUrl: 'https://canho-palmriver.vn', accent: '#8b7552', navy: '#2a2318' },
  { id: 'palm-river-no-rever', name: 'Palm River', siteUrl: 'https://canho-palmriver.com.vn', accent: '#8b7552', navy: '#2a2318' },
].map((p) => {
  const siteUrl = (pick('VITE_SITE_URL', p.id) || p.siteUrl).replace(/\/+$/, '');
  return {
    ...p,
    siteUrl,
    schemaUrl: pick('VITE_SCHEMA_URL', p.id) || (DEMO_MODE ? `/__demo/schema/${p.id}` : `${siteUrl}/cms-schema.json`),
    statusUrl: pick('VITE_STATUS_URL', p.id) || (DEMO_MODE ? `/__demo/status/${p.id}` : `${siteUrl}/cms-status.json`),
  };
});

export const projectById = (id) => PROJECTS.find((p) => p.id === id);

/**
 * Dự án đang mở. Object dùng chung (mọi module import PROJECT) — giá trị được thay bằng selectProject()
 * TRƯỚC khi cây giao diện của dự án render; cây đó có key = project id nên mọi effect chạy lại khi đổi dự án.
 */
export const PROJECT = { ...PROJECTS[0] };
/* `let` + gán object MỚI mỗi lần đổi dự án (React đóng băng object style đã render; import ES là live binding) */
export let THEME_VARS = {};

export function selectProject(id) {
  const p = projectById(id);
  if (!p) return false;
  for (const k of Object.keys(PROJECT)) delete PROJECT[k];
  Object.assign(PROJECT, p);
  /* --accent: nền nút, viền focus; --accent-ink: chữ/link đọc được trên nền trắng & chữ trên nút */
  THEME_VARS = { '--accent': p.accent, '--accent-ink': p.navy };
  return true;
}
selectProject(PROJECTS[0].id);
