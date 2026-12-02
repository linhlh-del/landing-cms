import { useState } from 'react';
import { useContent } from '@/lib/content';
import { PROJECT } from '@/project';
import { Badge, Card, Field, PageHeader } from '@/components/ui';

/*
 * THẺ HEAD & TRACKING — theo phạm vi:
 *   head[k]               áp dụng MỌI domain của dự án
 *   head.sites[host][k]   chỉ domain đó — mã ID ghi đè mã của "Tất cả domain"; mã tuỳ chỉnh được NỐI THÊM sau mã chung
 * Website gộp lúc build từng domain (scripts/cms-head.mjs → resolveHead). Thứ tự ưu tiên mã ID:
 *   domain (CMS) → tất cả domain (CMS) → biến môi trường của domain (sites/<domain>/site.env, nếu website có)
 */

/* Định dạng mã — kiểm tra ngay khi nhập để tránh chèn sai (website cũng kiểm tra lại lúc build) */
const RULES = {
  gtmId: [/^GTM-[A-Z0-9]{4,10}$/, 'GTM-XXXXXXX'],
  ga4Id: [/^G-[A-Z0-9]{4,12}$/, 'G-XXXXXXXXXX'],
  googleAdsId: [/^AW-\d{6,12}$/, 'AW-1234567890'],
  fbPixelId: [/^\d{10,20}$/, 'Chỉ gồm số, 15–16 chữ số'],
  tiktokPixelId: [/^[A-Z0-9]{15,25}$/, 'Mã pixel TikTok (chữ in hoa + số)'],
  googleVerification: [/^[\w-]{20,80}$/, 'Phần content của thẻ google-site-verification'],
  facebookVerification: [/^[a-z0-9]{20,40}$/, 'Phần content của thẻ facebook-domain-verification'],
  zaloVerification: [/^[\w-]{6,80}$/, 'Phần content của thẻ zalo-platform-site-verification'],
  bingVerification: [/^[A-F0-9]{20,40}$/i, 'Phần content của thẻ msvalidate.01'],
};
const LABELS = {
  gtmId: 'GTM', ga4Id: 'GA4', googleAdsId: 'Google Ads', fbPixelId: 'Meta Pixel', tiktokPixelId: 'TikTok',
  googleVerification: 'Search Console', facebookVerification: 'FB verify', zaloVerification: 'Zalo verify', bingVerification: 'Bing',
};
const ALL = '*';

function Id({ k, label, hint, value, inherited, onChange }) {
  const [re, example] = RULES[k];
  const bad = value && !re.test(value.trim());
  return (
    <div>
      <Field label={label} value={value} placeholder={inherited ? inherited[0] : example} mono
        hint={inherited ? `Để trống = dùng ${inherited[0]} (${inherited[1]}).` : hint} onChange={onChange} />
      {bad && <p className="mt-1 text-xs text-red-600">Sai định dạng — ví dụ đúng: {example}. Website sẽ bỏ qua mã này.</p>}
    </div>
  );
}

/** Danh sách domain: website khai báo trong schema.domains; website cũ → chỉ domain chính */
function domainsOf(schema) {
  const list = Array.isArray(schema?.domains) && schema.domains.length
    ? schema.domains
    : [{ host: new URL(PROJECT.siteUrl).host }];
  return list.map((d) => (typeof d === 'string' ? { host: d } : d));
}

/** Mã ID đang có hiệu lực cho 1 domain + nguồn của nó */
function effective(head, domain, k) {
  const own = head?.sites?.[domain.host]?.[k];
  if (own) return [own, 'domain'];
  if (head?.[k]) return [head[k], 'all'];
  if (domain.env?.[k]) return [domain.env[k], 'env'];
  return ['', ''];
}

export default function Head() {
  const { schema, get, set } = useContent();
  const domains = domainsOf(schema);
  const [scope, setScope] = useState(PROJECT.host);
  const head = get(['head']) || {};
  const domain = domains.find((d) => d.host === scope);
  const base = scope === ALL ? ['head'] : ['head', 'sites', scope];

  /* ghi 1 giá trị; dọn object domain rỗng để nội dung gọn */
  const write = (k, v) => {
    set([...base, k], v);
    if (scope !== ALL && !v) {
      const rest = { ...(head.sites?.[scope] || {}) };
      delete rest[k];
      if (!Object.keys(rest).length) {
        const sites = { ...(head.sites || {}) };
        delete sites[scope];
        set(['head', 'sites'], Object.keys(sites).length ? sites : undefined);
      }
    }
  };

  /* props chung cho ô mã ID (component Id định nghĩa ngoài để ô nhập không bị mount lại mỗi lần gõ) */
  const idProps = (k) => {
    const inherited = !domain ? null : head[k] ? [head[k], 'tất cả domain'] : domain.env?.[k] ? [domain.env[k], 'site.env của domain'] : null;
    return { k, value: get([...base, k]) || '', inherited, onChange: (v) => write(k, v.trim() || undefined) };
  };

  const overrides = (host) => Object.keys(head.sites?.[host] || {}).length;

  return (
    <>
      <PageHeader
        title="Thẻ head & tracking"
        description="Chèn thẻ Google (GTM, GA4, Google Ads, Search Console…) vào <head> / đầu <body> của mọi trang khi website build lại. Chọn phạm vi: tất cả domain của dự án, hoặc riêng một domain. Chỉ owner được sửa."
      />

      <div className="mb-6 flex flex-wrap gap-2" role="tablist" aria-label="Phạm vi áp dụng">
        {[{ host: ALL }, ...domains].map((d) => (
          <button key={d.host} type="button" role="tab" aria-selected={scope === d.host} onClick={() => setScope(d.host)}
            className={`flex h-9 items-center gap-2 rounded-lg border px-3 text-sm ${scope === d.host ? 'border-stone-800 bg-stone-800 text-white' : 'border-stone-300 bg-white text-stone-700 hover:bg-stone-50'}`}>
            {d.host === ALL ? 'Tất cả domain' : d.host}
            {d.host !== ALL && overrides(d.host) > 0 && <span className={`rounded-full px-1.5 text-[10px] font-semibold ${scope === d.host ? 'bg-white/20' : 'bg-amber-100 text-amber-800'}`}>{overrides(d.host)}</span>}
          </button>
        ))}
      </div>

      <div className="grid gap-6">
        <p className="rounded-lg bg-stone-100 p-3 text-xs leading-relaxed text-stone-600">
          {scope === ALL
            ? <>Đang sửa mã cho <strong>tất cả {domains.length} domain</strong>. Domain nào có mã riêng (tab bên cạnh) thì mã riêng được dùng thay cho mã ở đây.</>
            : <>Đang sửa mã <strong>chỉ cho {scope}</strong>. Ô để trống = dùng mã của &quot;Tất cả domain&quot;. Mã tuỳ chỉnh ở đây được chèn <strong>thêm</strong> sau mã tuỳ chỉnh chung.</>}
          {' '}Khuyến nghị: cấu hình GA4, Google Ads, Meta Pixel bên trong GTM — chỉ nhập GTM để tránh đếm trùng.
        </p>

        <Card title="Google & quảng cáo">
          <div className="grid gap-4 md:grid-cols-2">
            <Id {...idProps('gtmId')} label="Google Tag Manager — Container ID" hint="Khuyến nghị dùng." />
            <Id {...idProps('ga4Id')} label="Google Analytics 4 — Measurement ID" hint="Chỉ điền nếu KHÔNG cấu hình GA4 trong GTM." />
            <Id {...idProps('googleAdsId')} label="Google Ads — Conversion ID" hint="Chỉ điền nếu KHÔNG cấu hình Ads trong GTM." />
            <Id {...idProps('fbPixelId')} label="Meta (Facebook) Pixel ID" hint="Chỉ điền nếu KHÔNG cấu hình Pixel trong GTM." />
            <Id {...idProps('tiktokPixelId')} label="TikTok Pixel ID" />
          </div>
        </Card>

        <Card title="Xác minh quyền sở hữu website">
          <div className="grid gap-4 md:grid-cols-2">
            <Id {...idProps('googleVerification')} label="Google Search Console" hint={scope === ALL ? 'Mã xác minh thường khác nhau giữa các domain — nên nhập ở tab của từng domain.' : undefined} />
            <Id {...idProps('facebookVerification')} label="Facebook domain verification" />
            <Id {...idProps('zaloVerification')} label="Zalo OA / Zalo platform" />
            <Id {...idProps('bingVerification')} label="Bing Webmaster" />
          </div>
        </Card>

        <Card title="Mã tuỳ chỉnh (nâng cao)">
          <div className="mb-4 rounded-lg bg-amber-50 p-3 text-xs leading-relaxed text-amber-900">
            Mã ở đây chạy trên mọi trang {scope === ALL ? 'của mọi domain' : `của ${scope}`} với toàn quyền — chỉ dán mã từ nguồn tin cậy.
            Mã sai có thể làm hỏng website hoặc làm chậm tốc độ tải. Mỗi lần đăng đều được lưu phiên bản để khôi phục.
          </div>
          <div className="grid gap-4">
            <Field label="Chèn cuối <head>" multiline rows={6} mono value={get([...base, 'customHead'])}
              placeholder="<!-- vd. thẻ meta, <script async src=...></script> -->"
              onChange={(v) => write('customHead', v || undefined)} />
            <Field label="Chèn ngay sau <body> mở" multiline rows={4} mono value={get([...base, 'customBodyStart'])}
              placeholder="<!-- vd. <noscript> của pixel -->"
              onChange={(v) => write('customBodyStart', v || undefined)} />
          </div>
        </Card>

        <Card title="Tổng hợp: mã có hiệu lực ở từng domain (sau khi đăng & build)">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="text-stone-500">
                <tr><th className="py-2 pr-4 font-medium">Domain</th>{Object.keys(RULES).map((k) => <th key={k} className="py-2 pr-4 font-medium">{LABELS[k]}</th>)}<th className="py-2 font-medium">Mã tuỳ chỉnh</th></tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {domains.map((d) => (
                  <tr key={d.host}>
                    <td className="py-2 pr-4 font-medium text-stone-800">{d.host}</td>
                    {Object.keys(RULES).map((k) => {
                      const [v, src] = effective(head, d, k);
                      return (
                        <td key={k} className="py-2 pr-4 font-mono">
                          {v ? <>{v} <Badge tone={src === 'domain' ? 'amber' : src === 'env' ? 'stone' : 'blue'}>{src === 'domain' ? 'riêng' : src === 'env' ? 'site.env' : 'chung'}</Badge></> : <span className="text-stone-300">—</span>}
                        </td>
                      );
                    })}
                    <td className="py-2">
                      {[head.customHead || head.customBodyStart ? 'chung' : '', head.sites?.[d.host]?.customHead || head.sites?.[d.host]?.customBodyStart ? 'riêng' : ''].filter(Boolean).join(' + ') || <span className="text-stone-300">—</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      </div>
    </>
  );
}
