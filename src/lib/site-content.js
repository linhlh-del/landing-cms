/* ============================================================
   NỘI DUNG RIÊNG TỪNG DOMAIN — gộp lớp ghi đè content.sites["<domain>"] lên nội dung chung.
   File này GIỐNG HỆT NHAU giữa các landing (norton-park, sensa-park-new…) và khớp với landing-cms
   (landing-cms/src/lib/site-content.js). Sửa một nơi → chép sang các nơi còn lại.

   Nội dung đã đăng:
     { texts, images, lists, seo, settings, layout, head, lead,
       sites: { "<domain>": { texts?, images?, lists?, seo?, settings?, layout? } } }

   Quy tắc gộp khi build domain X (riêng X → chung → mặc định trong code):
     texts     theo khoá; giá trị đa ngôn ngữ { vi, en } gộp theo từng ngôn ngữ
     images    theo khoá (ảnh riêng thay cả { src, alt, width, height })
     lists     theo khoá danh sách (danh sách riêng thay CẢ danh sách chung)
     seo       theo trang; trong mỗi trang gộp theo trường (title / description / ogImage, từng ngôn ngữ)
     settings  theo khoá
     layout    theo trường (order / hidden / variants thay nguyên trường)
   head / lead KHÔNG nằm trong sites (thẻ head riêng domain đã có ở head.sites, chỉ owner sửa).
   Nhóm lạ trong sites bị bỏ qua.
   ============================================================ */

export const SITE_GROUPS = ['texts', 'images', 'lists', 'seo', 'settings', 'layout'];

const isObj = (v) => v != null && typeof v === 'object' && !Array.isArray(v);

/** "https://www.A.vn/" | "A.vn" → "a.vn" */
export function siteHost(urlOrHost) {
  const s = String(urlOrHost || '').trim();
  if (!s) return '';
  try {
    return new URL(/^https?:\/\//.test(s) ? s : `https://${s}`).host.toLowerCase().replace(/^www\./, '');
  } catch {
    return '';
  }
}

/* giá trị chữ: chuỗi hoặc { vi, en } — hai object thì gộp theo ngôn ngữ, còn lại bản riêng thắng */
const mergeText = (base, over) => (isObj(base) && isObj(over) ? { ...base, ...over } : over);

function mergeSeoPage(base, over) {
  if (!isObj(base) || !isObj(over)) return over;
  const out = { ...base };
  for (const [k, v] of Object.entries(over)) {
    /* khoá ngôn ngữ (vi / en) là object con { title, description } → gộp; ogImage { src } → thay */
    out[k] = k !== 'ogImage' && isObj(v) && isObj(base[k]) ? { ...base[k], ...v } : v;
  }
  return out;
}

const MERGE = {
  texts: (b, o) => {
    const out = { ...(b || {}) };
    for (const [k, v] of Object.entries(o)) out[k] = mergeText(out[k], v);
    return out;
  },
  images: (b, o) => ({ ...(b || {}), ...o }),
  lists: (b, o) => ({ ...(b || {}), ...o }),
  settings: (b, o) => ({ ...(b || {}), ...o }),
  layout: (b, o) => ({ ...(b || {}), ...o }),
  seo: (b, o) => {
    const out = { ...(b || {}) };
    for (const [path, v] of Object.entries(o)) out[path] = mergeSeoPage(out[path], v);
    return out;
  },
};

/** Lớp ghi đè của một domain (không có → null) */
export function siteOverride(content, host) {
  const sites = content?.sites;
  if (!isObj(sites)) return null;
  const h = siteHost(host);
  const o = sites[h] ?? sites[`www.${h}`];
  return isObj(o) ? o : null;
}

/** Nội dung có hiệu lực cho một domain (bỏ khoá `sites`). Không có lớp riêng → nội dung chung. */
export function resolveSiteContent(content, host) {
  const { sites, ...base } = isObj(content) ? content : {};
  const over = siteOverride({ sites }, host);
  if (!over) return base;
  const out = { ...base };
  for (const g of SITE_GROUPS) {
    if (isObj(over[g]) && Object.keys(over[g]).length) out[g] = MERGE[g](base[g], over[g]);
  }
  return out;
}
