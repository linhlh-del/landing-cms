/* ============================================================
   MÁY CHỦ DEMO (chỉ `npm run dev` + VITE_CMS_DEMO=1) — chạy thử CMS và build website KHÔNG cần Supabase thật.
   Dữ liệu lưu ở landing-cms/.demo/ (đã gitignore):
     .demo/<project>.json                  { draft, published, versions[] … } — giống hàng cms_content
     .demo/media/<project>/<yyyy-mm>/…     ảnh tải lên
   Giả lập đúng các đường dẫn Supabase mà website dùng lúc build, nên website build được với:
     CMS_SUPABASE_URL=http://localhost:5190/__demo  CMS_SUPABASE_ANON_KEY=demo
   (scripts/fetch-cms.mjs của website chỉ chấp nhận http:// khi host là localhost / 127.0.0.1).
   Schema / trạng thái: đọc cms-schema.json, cms-status.json trong thư mục build của website (dist-sites/<domain>/ hoặc dist/).
   Đổi đường dẫn bằng DEMO_SITE_DIR_<ID> (vd. DEMO_SITE_DIR_QTOPIA=../qtopia-landing/dist-sites/canho-qtopia.vn).
   ============================================================ */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url));
const DATA = join(root, '.demo');
const MEDIA = join(DATA, 'media');

/* thư mục website theo dự án (tương đối với landing-cms/) + domain chính trong dist-sites/ */
const SITES = {
  'norton-park': ['../norton-park', 'canho-nortonpark.vn'],
  'sensa-park': ['../sensa-park-new', 'canhoimperiasensa.vn'],
  qtopia: ['../qtopia-landing', 'canho-qtopia.vn'],
  'palm-river-mkt': ['../palm-river-mkt', ''],
  'palm-river-no-rever': ['../palm-river-no-rever', ''],
};
const PROJECT_RE = /^[a-z0-9-]{2,40}$/;
const TYPES = { '.webp': 'image/webp', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.avif': 'image/avif', '.svg': 'image/svg+xml', '.gif': 'image/gif' };

const fileOf = (p) => join(DATA, `${p}.json`);
function readRow(p) {
  try { return JSON.parse(readFileSync(fileOf(p), 'utf8')); } catch { return { draft: {}, published: {}, versions: [] }; }
}
function writeRow(p, row) {
  mkdirSync(DATA, { recursive: true });
  writeFileSync(fileOf(p), JSON.stringify(row, null, 2));
}

/** File trong thư mục build mới nhất của website (dist-sites/<domain chính> ưu tiên, rồi dist/) */
function siteFile(p, name) {
  const envKey = `DEMO_SITE_DIR_${p.toUpperCase().replace(/-/g, '_')}`;
  const [dir, domain] = SITES[p] || [];
  const candidates = [
    process.env[envKey] && join(resolve(root, process.env[envKey]), name),
    dir && domain && join(resolve(root, dir), 'dist-sites', domain, name),
    dir && join(resolve(root, dir), 'dist', name),
  ].filter(Boolean);
  const found = candidates.filter(existsSync).sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs)[0];
  return found || null;
}

const readBody = (req) => new Promise((ok, fail) => {
  const chunks = [];
  req.on('data', (c) => chunks.push(c));
  req.on('end', () => ok(Buffer.concat(chunks)));
  req.on('error', fail);
});
const send = (res, code, body, type = 'application/json') => {
  res.statusCode = code;
  res.setHeader('Content-Type', type);
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Cache-Control', 'no-store');
  res.end(type === 'application/json' && !Buffer.isBuffer(body) ? JSON.stringify(body) : body);
};

const slug = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd')
  .toLowerCase().replace(/[^a-z0-9.]+/g, '-').replace(/^-|-$/g, '').slice(0, 80) || 'anh';

async function handle(req, res) {
  const url = new URL(req.url, 'http://localhost');
  const parts = url.pathname.replace(/^\/__demo\/?/, '').split('/').filter(Boolean).map(decodeURIComponent);
  const origin = `http://${req.headers.host}`;

  if (req.method === 'OPTIONS') {
    res.setHeader('Access-Control-Allow-Headers', '*');
    return send(res, 204, '');
  }

  /* ---- giả lập Supabase cho website lúc build ---- */
  if (parts.join('/') === 'rest/v1/rpc/cms_get_published_content' && req.method === 'POST') {
    const { p } = JSON.parse((await readBody(req)).toString() || '{}');
    if (!PROJECT_RE.test(p || '')) return send(res, 400, { error: 'project' });
    return send(res, 200, readRow(p).published || {});
  }
  if (parts.slice(0, 5).join('/') === 'storage/v1/object/public/cms-media') {
    const rel = parts.slice(5);
    if (rel.some((s) => s === '..')) return send(res, 400, { error: 'path' });
    const file = join(MEDIA, ...rel);
    if (!existsSync(file)) return send(res, 404, { error: 'not found' });
    return send(res, 200, readFileSync(file), TYPES[extname(file).toLowerCase()] || 'application/octet-stream');
  }

  const [kind, p, ...rest] = parts;
  if (!PROJECT_RE.test(p || '')) return send(res, 400, { error: 'project' });

  /* ---- schema / trạng thái website ---- */
  if (kind === 'schema' || kind === 'status') {
    const file = siteFile(p, kind === 'schema' ? 'cms-schema.json' : 'cms-status.json');
    if (!file) return send(res, 404, { error: `Chưa có bản build website của ${p} (chạy npm run build:sites trong thư mục website).` });
    return send(res, 200, readFileSync(file));
  }

  /* ---- nội dung: đọc / lưu nháp ---- */
  if (kind === 'content') {
    const row = readRow(p);
    if (req.method === 'GET') {
      const { versions, ...rest2 } = row;
      return send(res, 200, rest2);
    }
    if (req.method === 'PUT') {
      const body = JSON.parse((await readBody(req)).toString());
      if ((row.draft_updated_at || null) !== (body.expected_updated_at || null)) return send(res, 409, { error: 'conflict' });
      Object.assign(row, { draft: body.draft || {}, draft_updated_at: new Date().toISOString(), draft_updated_by: body.by || 'demo' });
      writeRow(p, row);
      return send(res, 200, { draft_updated_at: row.draft_updated_at });
    }
  }

  /* ---- thao tác giống Edge Function cms-admin ---- */
  if (kind === 'admin' && req.method === 'POST') {
    const body = JSON.parse((await readBody(req)).toString() || '{}');
    const row = readRow(p);
    row.versions ||= [];
    const now = new Date().toISOString();
    if (body.action === 'publish' || body.action === 'rollback') {
      let content = row.draft || {};
      if (body.action === 'rollback') {
        const v = row.versions.find((x) => x.id === body.version_id);
        if (!v) return send(res, 404, { error: 'Không tìm thấy phiên bản.' });
        content = v.content;
        row.draft = content;
      }
      const id = (row.versions[0]?.id || 0) + 1;
      row.versions.unshift({ id, note: body.note || (body.action === 'rollback' ? `Khôi phục #${body.version_id}` : ''), created_by: 'demo@localhost', created_at: now, content });
      Object.assign(row, { published: content, published_at: now, published_by: 'demo@localhost' });
      writeRow(p, row);
      return send(res, 200, { ok: true, version_id: id, published_at: now, deploy: { triggered: false, reason: 'chế độ demo — chạy build website thủ công (npm run build:sites)' } });
    }
    if (body.action === 'versions') return send(res, 200, row.versions.map(({ content, ...v }) => v));
    if (body.action === 'deploy_status') return send(res, 200, { configured: false });
    return send(res, 400, { error: `Demo chưa hỗ trợ "${body.action}".` });
  }

  /* ---- ảnh: tải lên / thư viện ---- */
  if (kind === 'upload' && req.method === 'POST') {
    const month = new Date().toISOString().slice(0, 7);
    const name = slug(rest.join('-') || 'anh.webp');
    const dir = join(MEDIA, p, month);
    mkdirSync(dir, { recursive: true });
    const buf = await readBody(req);
    const hash = createHash('sha1').update(buf).digest('hex').slice(0, 6);
    const file = name.replace(/(\.[a-z0-9]+)?$/, `-${hash}$1`);
    writeFileSync(join(dir, file), buf);
    const path = `${p}/${month}/${file}`;
    return send(res, 200, { path, src: `${origin}/__demo/storage/v1/object/public/cms-media/${path}` });
  }
  if (kind === 'media') {
    const base = join(MEDIA, p);
    const out = [];
    if (existsSync(base)) {
      for (const m of readdirSync(base).sort().reverse()) {
        for (const f of readdirSync(join(base, m))) {
          const st = statSync(join(base, m, f));
          out.push({ path: `${p}/${m}/${f}`, src: `${origin}/__demo/storage/v1/object/public/cms-media/${p}/${m}/${f}`, name: f, size: st.size, created: st.mtime });
        }
      }
    }
    out.sort((a, b) => new Date(b.created) - new Date(a.created));
    return send(res, 200, out);
  }
  return send(res, 404, { error: 'not found' });
}

/** Plugin Vite: gắn máy chủ demo vào dev server */
export function demoServer() {
  return {
    name: 'cms-demo-server',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__demo', (req, res) => {
        req.url = `/__demo${req.url}`;
        handle(req, res).catch((e) => send(res, 500, { error: e.message }));
      });
    },
  };
}
