import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { DEMO, supabase } from './supabase';
import { PROJECTS } from '@/project';

const Ctx = createContext(null);
export const useAuth = () => useContext(Ctx);

/* vai trò → quyền (khớp RLS trong cms-supabase) */
export const CAN = {
  content: ['owner', 'editor'],
  publish: ['owner', 'editor'],
  head: ['owner'],
  leadSettings: ['owner'],
  leads: ['owner', 'sales'],
  members: ['owner'],
  audit: ['owner'],
  dashboard: ['owner', 'editor', 'sales', 'viewer'],
};

/**
 * Đăng nhập Google qua Supabase, rồi lấy các dự án email này là thành viên (cms_members — RLS chỉ trả dự án của mình).
 * state: loading | anon | denied (không có dự án nào) | error | ok
 * roles: { [projectId]: role }
 */
export function AuthProvider({ children }) {
  const [session, setSession] = useState(undefined);
  const [roles, setRoles] = useState({});
  const [state, setState] = useState('loading');
  const [accessError, setAccessError] = useState('');

  useEffect(() => {
    if (DEMO) {
      setSession({ user: { email: 'demo@localhost' } });
      return undefined;
    }
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  const email = session?.user?.email?.toLowerCase();
  useEffect(() => {
    if (session === undefined) return undefined;
    if (!session) {
      setAccessError('');
      setRoles({});
      setState('anon');
      return undefined;
    }
    if (DEMO) {
      setRoles(Object.fromEntries(PROJECTS.map((p) => [p.id, 'owner'])));
      setState('ok');
      return undefined;
    }
    let alive = true;
    setState('loading');
    supabase.from('cms_members').select('project_id, role').eq('email', email)
      .then(({ data, error }) => {
        if (!alive) return;
        if (error) { setAccessError(error.message); setRoles({}); setState('error'); return; }
        const next = Object.fromEntries((data || []).map((r) => [r.project_id, r.role]));
        setAccessError('');
        setRoles(next);
        setState(Object.keys(next).length ? 'ok' : 'denied');
      })
      .catch((error) => {
        if (!alive) return;
        setAccessError(error instanceof Error ? error.message : String(error));
        setState('error');
      });
    return () => { alive = false; };
  }, [email, session === undefined]); // eslint-disable-line react-hooks/exhaustive-deps

  const value = {
    state,
    accessError,
    roles,
    role: null,
    email,
    user: session?.user,
    can: () => false,
    signIn: () => supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: `${window.location.origin}/`, queryParams: { prompt: 'select_account' } },
    }),
    signOut: () => supabase.auth.signOut(),
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/** Quyền trong một dự án: bọc cây giao diện của dự án để useAuth().role / can() theo đúng dự án đang mở */
export function ProjectRoleProvider({ projectId, children }) {
  const auth = useAuth();
  const role = auth.roles[projectId] || null;
  const value = useMemo(() => ({ ...auth, role, can: (perm) => Boolean(role && CAN[perm]?.includes(role)) }), [auth, role]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
