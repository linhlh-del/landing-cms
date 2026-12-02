import { useState } from 'react';
import { useContent, textOf, withLang } from '@/lib/content';
import ImagePicker from '@/components/ImagePicker';
import { siteImage } from '@/lib/image';
import { Badge, Button, Field } from '@/components/ui';

/*
 * DANH SÁCH THÊM / BỚT ĐƯỢC (gallery, tiện ích, mặt bằng, tin tức, FAQ…)
 * Schema (website khai báo trong section.lists[]):
 *   { key: "site.lifestyle", label, itemLabel, hint?, min?, max?,
 *     fields: [{ key: "title", label, type?, rows?, maxLength? }],
 *     images: [{ key: "image", label, ratio?, altKey? }],         // altKey = tên trường chữ chứa alt của ảnh
 *     items:  [{ title: "…" | { vi, en }, image: "/images/a.webp", … }] }   // danh sách mặc định trong code
 * Nội dung (draft.lists[key]) — khi có thì website THAY CẢ DANH SÁCH:
 *   [{ _id, _from: <chỉ số phần tử mặc định gốc> | null (phần tử mới), title: "…" | { vi, en }, image: { src, width, height, alt? } }]
 *   Trường để trống của phần tử gốc → website dùng giá trị mặc định của phần tử đó.
 * Khoá phẳng cũ (texts["site.lifestyle.0.title"], images["site.lifestyle.0.image"]) được gộp vào danh sách
 * ở lần sửa đầu tiên rồi xoá, để website không áp hai lần.
 * Sửa RIÊNG một domain (sites[host].lists[key]): danh sách bắt đầu từ bản chung; sửa bất kỳ mục nào → domain giữ
 * bản riêng của CẢ danh sách (website thay cả mảng). "Dùng danh sách chung" xoá bản riêng.
 */

const uid = () => Math.random().toString(36).slice(2, 10);
const prefixOf = (spec) => `${spec.key}.`;

/** Danh sách hiện hành: bản đã lưu, hoặc dựng từ mặc định + khoá phẳng cũ */
export function currentItems(spec, draft) {
  const saved = draft?.lists?.[spec.key];
  if (Array.isArray(saved)) return saved;
  const texts = draft?.texts || {};
  const images = draft?.images || {};
  const textKeys = [...(spec.fields || []).map((f) => f.key), ...(spec.images || []).map((i) => i.altKey).filter(Boolean)];
  return (spec.items || []).map((_, i) => {
    const item = { _id: `d${i}`, _from: i };
    for (const k of textKeys) {
      const v = texts[`${spec.key}.${i}.${k}`];
      if (v != null) item[k] = v;
    }
    for (const img of spec.images || []) {
      const v = images[`${spec.key}.${i}.${img.key}`];
      if (v?.src) item[img.key] = v;
    }
    return item;
  });
}

/** Số khoá phẳng cũ còn trong nháp thuộc danh sách này */
export function flatEdits(spec, draft) {
  const pre = prefixOf(spec);
  return ['texts', 'images'].reduce((n, g) => n + Object.keys(draft?.[g] || {}).filter((k) => k.startsWith(pre)).length, 0);
}

export default function ListEditor({ spec, lang, langs }) {
  const { draft, view, set, siteMode } = useContent();
  const own = view?.lists?.[spec.key];
  const overridden = Array.isArray(own);
  const items = siteMode && overridden ? own : currentItems(spec, draft);
  const [open, setOpen] = useState(() => new Set());
  const max = spec.max ?? 60;
  const min = spec.min ?? 0;
  const itemLabel = spec.itemLabel || 'Mục';

  /* ghi cả danh sách; xoá khoá phẳng cũ cùng tiền tố (đã gộp vào danh sách) */
  const commit = (next) => {
    if (siteMode) { set(['lists', spec.key], next); return; } // set đang trỏ vào sites[host] — không đụng khoá phẳng chung
    const pre = prefixOf(spec);
    for (const g of ['texts', 'images']) {
      const bucket = draft?.[g] || {};
      if (Object.keys(bucket).some((k) => k.startsWith(pre))) {
        const kept = Object.fromEntries(Object.entries(bucket).filter(([k]) => !k.startsWith(pre)));
        set([g], Object.keys(kept).length ? kept : undefined);
      }
    }
    set(['lists', spec.key], next);
  };
  const reset = () => {
    if (siteMode) {
      if (window.confirm(`Bỏ danh sách riêng của domain này và dùng danh sách chung "${spec.label}"?`)) set(['lists', spec.key], undefined);
      return;
    }
    if (!window.confirm(`Bỏ mọi thay đổi của "${spec.label}" và dùng danh sách mặc định của website?`)) return;
    const pre = prefixOf(spec);
    for (const g of ['texts', 'images']) {
      const bucket = draft?.[g] || {};
      const kept = Object.fromEntries(Object.entries(bucket).filter(([k]) => !k.startsWith(pre)));
      set([g], Object.keys(kept).length ? kept : undefined);
    }
    set(['lists', spec.key], undefined);
  };

  const update = (i, patch) => commit(items.map((it, j) => (j === i ? clean({ ...it, ...patch }) : it)));
  const move = (i, d) => {
    const j = i + d;
    if (j < 0 || j >= items.length) return;
    const next = [...items];
    [next[i], next[j]] = [next[j], next[i]];
    commit(next);
  };
  const remove = (i) => {
    if (items.length <= min) return;
    if (!window.confirm(`Xoá ${itemLabel.toLowerCase()} ${i + 1} khỏi website?`)) return;
    commit(items.filter((_, j) => j !== i));
  };
  const add = () => {
    const it = { _id: uid(), _from: null };
    commit([...items, it]);
    setOpen((o) => new Set(o).add(it._id));
  };
  const toggle = (id) => setOpen((o) => { const n = new Set(o); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  const defaults = (it) => (it._from != null ? spec.items?.[it._from] || {} : {});
  const defText = (it, k) => {
    const v = defaults(it)[k];
    return v && typeof v === 'object' ? v[lang] ?? '' : v ?? '';
  };
  /* trường làm tiêu đề dòng: ưu tiên tiêu đề / chú thích / câu hỏi */
  const keys = (spec.fields || []).map((f) => f.key);
  const firstField = ['title', 'name', 'label', 'caption', 'q', 'value'].find((k) => keys.includes(k)) || keys[0];
  const firstImage = spec.images?.[0]?.key;

  return (
    <section className="rounded-xl border border-stone-200 bg-white">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-100 px-5 py-3.5">
        <div>
          <h2 className="text-sm font-semibold text-stone-800">
            {spec.label} <span className="font-normal text-stone-400">· {items.length} {itemLabel.toLowerCase()}</span>
            {overridden && <span className="ml-2"><Badge tone="amber">{siteMode ? 'Riêng domain' : 'Đã tuỳ chỉnh'}</Badge></span>}
            {siteMode && !overridden && <span className="ml-2"><Badge>Theo bản chung</Badge></span>}
          </h2>
          {spec.hint && <p className="mt-0.5 text-xs text-stone-400">{spec.hint}</p>}
        </div>
        <div className="flex gap-2">
          {overridden && <Button size="sm" variant="ghost" onClick={reset}>{siteMode ? 'Dùng danh sách chung' : 'Dùng danh sách mặc định'}</Button>}
          <Button size="sm" onClick={add} disabled={items.length >= max}>+ Thêm {itemLabel.toLowerCase()}</Button>
        </div>
      </header>
      <ol className="divide-y divide-stone-100">
        {items.map((it, i) => {
          const isOpen = open.has(it._id);
          const thumb = firstImage && (it[firstImage]?.src || siteImage(defaults(it)[firstImage]));
          const title = firstField && (textOf(it[firstField], lang, langs) || defText(it, firstField));
          const missingImage = it._from == null && (spec.images || []).some((img) => !it[img.key]?.src);
          return (
            <li key={it._id} className="px-5 py-3">
              <div className="flex items-center gap-3">
                <button type="button" onClick={() => toggle(it._id)} className="flex min-w-0 flex-1 items-center gap-3 text-left" aria-expanded={isOpen}>
                  <span className="w-6 shrink-0 text-xs font-medium text-stone-400">{i + 1}</span>
                  {firstImage && (
                    <span className="h-12 w-16 shrink-0 overflow-hidden rounded-md border border-stone-200 bg-stone-100">
                      {thumb && <img src={thumb} alt="" loading="lazy" className="h-full w-full object-cover" />}
                    </span>
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm text-stone-800">{title || <em className="text-stone-400">{itemLabel} mới</em>}</span>
                    <span className="flex gap-1.5">
                      {it._from == null && <Badge tone="blue">Mới</Badge>}
                      {missingImage && <Badge tone="red">Chưa có ảnh — website bỏ qua mục này</Badge>}
                    </span>
                  </span>
                  <span className="text-xs text-stone-400">{isOpen ? 'Thu gọn' : 'Sửa'}</span>
                </button>
                <div className="flex shrink-0 gap-1">
                  <Button size="sm" variant="ghost" onClick={() => move(i, -1)} disabled={i === 0} aria-label="Lên">↑</Button>
                  <Button size="sm" variant="ghost" onClick={() => move(i, 1)} disabled={i === items.length - 1} aria-label="Xuống">↓</Button>
                  <Button size="sm" variant="ghost" onClick={() => remove(i)} disabled={items.length <= min} className="text-red-600" aria-label="Xoá">Xoá</Button>
                </div>
              </div>
              {isOpen && (
                <div className="mt-4 grid gap-4 pl-9">
                  {(spec.fields || []).map((f) => (
                    <Field key={f.key} label={f.label} multiline={f.type === 'textarea'} rows={f.rows || 3} max={f.maxLength}
                      placeholder={defText(it, f.key)} value={textOf(it[f.key], lang, langs)}
                      onChange={(v) => update(i, { [f.key]: withLang(it[f.key], lang, langs, v) })} />
                  ))}
                  {(spec.images || []).map((img) => (
                    <ImagePicker key={img.key} spec={{ ...img, default: defaults(it)[img.key] }} value={it[img.key]}
                      altDefault={img.altKey ? defText(it, img.altKey) : undefined}
                      onChange={(v) => update(i, { [img.key]: v })}
                      {...(img.altKey ? {
                        alt: textOf(it[img.altKey], lang, langs),
                        onAlt: (v) => update(i, { [img.altKey]: withLang(it[img.altKey], lang, langs, v) }),
                      } : {})} />
                  ))}
                </div>
              )}
            </li>
          );
        })}
      </ol>
      {!items.length && <p className="px-5 py-6 text-center text-sm text-stone-500">Danh sách trống — website sẽ ẩn khối này hoặc hiện trống.</p>}
    </section>
  );
}

/* bỏ trường rỗng (giữ _id/_from) để nội dung gọn và "để trống = mặc định" */
function clean(it) {
  return Object.fromEntries(Object.entries(it).filter(([k, v]) => k.startsWith('_') || (v !== undefined && v !== '' && v !== null)));
}
