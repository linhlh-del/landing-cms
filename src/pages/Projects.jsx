import { Link, Navigate } from 'react-router-dom';
import { useAuth } from '@/lib/auth';
import { PROJECTS } from '@/project';

/** Màn chọn dự án: chỉ hiện dự án tài khoản là thành viên. Chỉ có 1 dự án → vào thẳng. */
export default function Projects() {
  const { roles, email, signOut } = useAuth();
  const mine = PROJECTS.filter((p) => roles[p.id]);
  if (mine.length === 1) return <Navigate to={`/${mine[0].id}`} replace />;
  return (
    <div className="min-h-screen bg-stone-50 px-6 py-12 text-stone-800">
      <div className="mx-auto max-w-3xl">
        <p className="text-[11px] font-semibold uppercase tracking-widest text-stone-400">CMS landing page</p>
        <h1 className="mt-1 text-2xl font-semibold text-stone-900">Chọn dự án</h1>
        <p className="mt-1 text-sm text-stone-500">Nội dung, ảnh, SEO, thẻ Google và lead của từng dự án được tách riêng.</p>
        <ul className="mt-8 grid gap-3 sm:grid-cols-2">
          {mine.map((p) => (
            <li key={p.id}>
              <Link to={`/${p.id}`} className="flex items-center gap-4 rounded-xl border border-stone-200 bg-white p-4 hover:border-stone-400">
                <span className="h-10 w-10 shrink-0 rounded-lg" style={{ background: `linear-gradient(135deg, ${p.navy} 50%, ${p.accent} 50%)` }} />
                <span className="min-w-0">
                  <span className="block font-medium text-stone-900">{p.name}</span>
                  <span className="block truncate text-xs text-stone-500">{p.siteUrl.replace(/^https?:\/\//, '')} · {roles[p.id]}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
        <p className="mt-10 text-xs text-stone-500">{email} · <button type="button" onClick={signOut} className="hover:underline">Đăng xuất</button></p>
      </div>
    </div>
  );
}
