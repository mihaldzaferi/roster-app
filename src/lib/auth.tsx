import type { Session } from '@supabase/supabase-js';
import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { Platform } from 'react-native';
import { APP_URL, BACKEND, supabase } from './supabase';

/*
 * Who is signed in, and to which workspace. Without a backend (the offline demo build) there's
 * no sign-in at all and the app runs on its example data.
 */

export type Role = 'admin' | 'manager' | 'publisher' | 'writer';
export type Membership = { workspaceId: string; name: string; isDemo: boolean; role: Role; writerId: string | null };
export type Account = Membership & { userId: string; email: string; memberships: Membership[] };
/** What an opened invite link is for. Only an account with the hinted email can use it. */
export type InviteInfo = { workspace: string; invitee: string; role: Role; emailHint: string };

type State =
  | { status: 'local' }
  | { status: 'loading' }
  | { status: 'signed-out' }
  | { status: 'no-workspace'; email: string }
  | { status: 'ready'; account: Account };

type Auth = {
  state: State;
  /** A message to show on the next screen, e.g. why an invite couldn't be used. */
  notice: string | null;
  /** An invite link was opened and is waiting for a sign-in to accept it. */
  invited: boolean;
  /** Who that link is for, once looked up. */
  invite: InviteInfo | null;
  signIn: (email: string, password: string) => Promise<string | null>;
  signUp: (email: string, password: string) => Promise<string | null>;
  signOut: () => Promise<void>;
  /** Emails a link for choosing a new password. Returns a problem, or null once sent. */
  sendPasswordReset: (email: string) => Promise<string | null>;
  /** Opened from a password-reset email: the person is signed in and should choose a new password. */
  recovering: boolean;
  setNewPassword: (password: string) => Promise<string | null>;
  /** Checks the signed-in account's password, before something that can't be undone. */
  checkPassword: (password: string) => Promise<boolean>;
  createWorkspace: (name: string) => Promise<string | null>;
  switchWorkspace: (workspaceId: string) => void;
};

/** The shared demo logins. Their password comes from .env; without one the demo isn't offered. */
export const DEMO = { manager: 'manager@example.com', writer: 'brage@example.com', password: process.env.EXPO_PUBLIC_DEMO_PASSWORD ?? '' };

const INVITE_KEY = 'roster:invite';
const WORKSPACE_KEY = 'roster:workspace';
const store = {
  get: (k: string) => {
    try {
      return localStorage.getItem(k);
    } catch {
      return null;
    }
  },
  set: (k: string, v: string | null) => {
    try {
      if (v === null) localStorage.removeItem(k);
      else localStorage.setItem(k, v);
    } catch {
      // storage blocked: the choice just isn't remembered
    }
  },
};

// An invite link looks like https://…/?invite=<token>. Keep the token until someone signs in.
if (BACKEND && Platform.OS === 'web' && typeof window !== 'undefined') {
  const token = new URLSearchParams(window.location.search).get('invite');
  if (token) {
    store.set(INVITE_KEY, token);
    window.history.replaceState(null, '', window.location.pathname);
  }
}

// A password-reset link that has expired or was already used comes back with the reason in the address.
let linkError: string | null = null;
if (BACKEND && Platform.OS === 'web' && typeof window !== 'undefined' && window.location.hash.includes('error_description=')) {
  const reason = new URLSearchParams(window.location.hash.slice(1)).get('error_description');
  if (reason) linkError = `${reason}. Ask for a new link with Forgot password.`;
  window.history.replaceState(null, '', window.location.pathname);
}

const Ctx = createContext<Auth | null>(null);

const message = (e: unknown) => (e instanceof Error ? e.message : typeof e === 'object' && e && 'message' in e ? String(e.message) : String(e));

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<State>(BACKEND ? { status: 'loading' } : { status: 'local' });
  const [notice, setNotice] = useState<string | null>(linkError);
  const [invited, setInvited] = useState(() => !!store.get(INVITE_KEY));
  const [invite, setInvite] = useState<InviteInfo | null>(null);
  const [recovering, setRecovering] = useState(false);
  const [email, setEmail] = useState('');

  const resolve = useCallback(async (session: Session | null) => {
    if (!supabase) return;
    if (!session) {
      setState({ status: 'signed-out' });
      return;
    }
    let joined: string | null = null;
    const token = store.get(INVITE_KEY);
    if (token) {
      const { data, error } = await supabase.rpc('claim_invite', { invite_token: token });
      // Signed in with another email than the invite's: keep the link for the right account.
      if (error?.hint === 'wrong_email') {
        await supabase.auth.signOut();
        setNotice(error.message);
        return;
      }
      store.set(INVITE_KEY, null);
      setInvited(false);
      setInvite(null);
      if (error) setNotice(error.message);
      else joined = data as string;
    }
    const { data, error } = await supabase
      .from('members')
      .select('workspace_id, role, writer_id, created_at, workspaces(name, is_demo)')
      .eq('user_id', session.user.id)
      .order('created_at');
    if (error) {
      setNotice(error.message);
      setState({ status: 'signed-out' });
      return;
    }
    const memberships: Membership[] = (data ?? []).map((m) => {
      const ws = (Array.isArray(m.workspaces) ? m.workspaces[0] : m.workspaces) as { name: string; is_demo: boolean } | null;
      return { workspaceId: m.workspace_id, name: ws?.name ?? 'Workspace', isDemo: !!ws?.is_demo, role: m.role as Role, writerId: m.writer_id };
    });
    if (!memberships.length) {
      setState({ status: 'no-workspace', email: session.user.email ?? '' });
      return;
    }
    const pick = memberships.find((m) => m.workspaceId === joined) ?? memberships.find((m) => m.workspaceId === store.get(WORKSPACE_KEY)) ?? memberships[0];
    setState({ status: 'ready', account: { ...pick, userId: session.user.id, email: session.user.email ?? '', memberships } });
  }, []);

  const refresh = useCallback(async () => {
    const { data } = (await supabase?.auth.getSession()) ?? { data: { session: null } };
    await resolve(data.session);
  }, [resolve]);

  useEffect(() => {
    if (!supabase) return;
    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      setEmail(session?.user.email ?? '');
      if (event === 'PASSWORD_RECOVERY') setRecovering(true);
      // A token refresh doesn't change who's signed in.
      if (event === 'TOKEN_REFRESHED') return;
      // Supabase asks not to call it from inside this callback, so look things up just after.
      setTimeout(() => void resolve(session), 0);
    });
    return () => sub.subscription.unsubscribe();
  }, [resolve]);

  // Look up who an opened invite is for, so the sign-in screen can say which email to use. A link
  // that was used or withdrawn is dropped here, before anyone makes an account for nothing.
  useEffect(() => {
    const token = store.get(INVITE_KEY);
    if (!supabase || !invited || !token) return;
    let live = true;
    void supabase.rpc('invite_info', { invite_token: token }).then(({ data, error }) => {
      if (!live || error) return;
      const row = (data as { workspace: string; invitee: string; role: Role; email_hint: string }[] | null)?.[0];
      if (row) {
        setInvite({ workspace: row.workspace, invitee: row.invitee, role: row.role, emailHint: row.email_hint });
        return;
      }
      store.set(INVITE_KEY, null);
      setInvited(false);
      setNotice('This invite link has been used or withdrawn. Ask for a new one.');
    });
    return () => {
      live = false;
    };
  }, [invited]);

  const signIn = useCallback(async (email: string, password: string) => {
    if (!supabase) return null;
    setNotice(null);
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    return error ? (error.message === 'Invalid login credentials' ? 'That email and password don’t match an account.' : error.message) : null;
  }, []);

  const signUp = useCallback(async (email: string, password: string) => {
    if (!supabase) return null;
    setNotice(null);
    const { data, error } = await supabase.auth.signUp({ email: email.trim(), password });
    if (error) return error.message;
    return data.session ? null : 'Check your email to confirm your account, then sign in.';
  }, []);

  const signOut = useCallback(async () => {
    setRecovering(false);
    await supabase?.auth.signOut();
  }, []);

  const sendPasswordReset = useCallback(async (address: string) => {
    if (!supabase) return null;
    const origin = APP_URL || (Platform.OS === 'web' && typeof window !== 'undefined' ? window.location.origin : undefined);
    const { error } = await supabase.auth.resetPasswordForEmail(address.trim(), { redirectTo: origin });
    return error ? error.message : null;
  }, []);

  const setNewPassword = useCallback(async (password: string) => {
    if (!supabase) return null;
    const { error } = await supabase.auth.updateUser({ password });
    if (error) return error.message;
    setRecovering(false);
    return null;
  }, []);

  const checkPassword = useCallback(
    async (password: string) => {
      if (!supabase || !email) return false;
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      return !error;
    },
    [email],
  );

  const createWorkspace = useCallback(
    async (name: string) => {
      if (!supabase) return null;
      const { data, error } = await supabase.rpc('create_workspace', { ws_name: name });
      if (error) return message(error);
      store.set(WORKSPACE_KEY, data as string);
      await refresh();
      return null;
    },
    [refresh],
  );

  const switchWorkspace = useCallback(
    (workspaceId: string) => {
      store.set(WORKSPACE_KEY, workspaceId);
      void refresh();
    },
    [refresh],
  );

  return (
    <Ctx.Provider
      value={{ state, notice, invited, invite, signIn, signUp, signOut, sendPasswordReset, recovering, setNewPassword, checkPassword, createWorkspace, switchWorkspace }}
    >
      {children}
    </Ctx.Provider>
  );
}

export function useAuth() {
  const a = useContext(Ctx);
  if (!a) throw new Error('useAuth must be used inside AuthProvider');
  return a;
}

/** The signed-in account, or null in the offline demo. */
export function useAccount() {
  const { state } = useAuth();
  return state.status === 'ready' ? state.account : null;
}
