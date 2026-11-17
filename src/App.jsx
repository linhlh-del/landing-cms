import { BrowserRouter, Navigate, Route, Routes, useParams } from 'react-router-dom';
import { AuthProvider, ProjectRoleProvider, useAuth } from '@/lib/auth';
import { ContentProvider } from '@/lib/content';
import { ToastProvider } from '@/components/ui';
import { PROJECT, PROJECTS, selectProject } from '@/project';
import Shell from '@/components/Shell';
import Login from '@/pages/Login';
import Projects from '@/pages/Projects';
import Dashboard from '@/pages/Dashboard';
import Content from '@/pages/Content';
import Layout from '@/pages/Layout';
import Seo from '@/pages/Seo';
import Settings from '@/pages/Settings';
import Head from '@/pages/Head';
import Leads from '@/pages/Leads';
import LeadSettings from '@/pages/LeadSettings';
import Publish from '@/pages/Publish';
import Members from '@/pages/Members';
import Audit from '@/pages/Audit';

/* route (tương đối trong /:project) → quyền cần có (khớp CAN trong lib/auth.jsx) */
export const ROUTES = [
  ['', Dashboard, 'dashboard'],
  ['noi-dung', Content, 'content'],
  ['layout', Layout, 'content'],
  ['seo', Seo, 'content'],
  ['thong-tin', Settings, 'content'],
  ['the-head', Head, 'head'],
  ['lead', Leads, 'leads'],
  ['cai-dat-lead', LeadSettings, 'leadSettings'],
  ['dang', Publish, 'publish'],
  ['thanh-vien', Members, 'members'],
  ['nhat-ky', Audit, 'audit'],
];

/** Cây giao diện của một dự án: chọn PROJECT trước khi render, key = id để mọi state/effect làm lại khi đổi dự án */
function ProjectScope() {
  const { project } = useParams();
  const { roles } = useAuth();
  if (!PROJECTS.some((p) => p.id === project) || !roles[project]) return <Navigate to="/" replace />;
  selectProject(project);
  return (
    <ProjectRoleProvider projectId={project} key={project}>
      <ContentProvider key={project}>
        <ProjectRoutes />
      </ContentProvider>
    </ProjectRoleProvider>
  );
}

function ProjectRoutes() {
  const { can } = useAuth();
  const base = `/${PROJECT.id}`;
  return (
    <Routes>
      <Route element={<Shell />}>
        {ROUTES.map(([path, Page, perm]) => (
          <Route key={path || 'index'} index={!path} path={path || undefined}
            element={can(perm) ? <Page /> : <Navigate to={can('dashboard') ? base : `${base}/lead`} replace />} />
        ))}
        <Route path="*" element={<Navigate to={base} replace />} />
      </Route>
    </Routes>
  );
}

function Gate() {
  const { state } = useAuth();
  if (state === 'loading') return <div className="grid min-h-screen place-items-center text-sm text-stone-500">Đang tải…</div>;
  if (state !== 'ok') return <Login />;
  return (
    <Routes>
      <Route path="/" element={<Projects />} />
      <Route path="/:project/*" element={<ProjectScope />} />
    </Routes>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <AuthProvider>
          <Gate />
        </AuthProvider>
      </ToastProvider>
    </BrowserRouter>
  );
}
