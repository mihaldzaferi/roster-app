import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInputProps, View } from 'react-native';
import { DEMO, useAuth } from '../lib/auth';
import { useColors } from '../lib/theme';
import { Input, Label } from './Form';
import { hoverOf, popInStyle, transition } from './motion';
import { Logo } from './Shell';
import { Btn, Segmented, T } from './ui';

/*
 * What you see before the app: signing in, creating an account, and naming a new workspace.
 * Shown over the app by the root layout until the account and its workspace are ready.
 */

function Frame({ children }: { children: React.ReactNode }) {
  const c = useColors();
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: c.bg }]}>
      <ScrollView contentContainerStyle={{ flexGrow: 1, alignItems: 'center', justifyContent: 'center', padding: 20 }} keyboardShouldPersistTaps="handled">
        <View style={[{ width: '100%', maxWidth: 420, gap: 22 }, popInStyle()]}>
          <View style={{ alignItems: 'center', gap: 12 }}>
            <Logo />
            <Text style={{ fontSize: 30, fontWeight: '800', color: c.ink, letterSpacing: -0.8 }}>Roster</Text>
          </View>
          {children}
        </View>
      </ScrollView>
    </View>
  );
}

export function Splash() {
  const c = useColors();
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: c.bg, alignItems: 'center', justifyContent: 'center', gap: 18 }]}>
      <Logo />
      <ActivityIndicator color={c.acc} />
    </View>
  );
}

function Panel({ children }: { children: React.ReactNode }) {
  const c = useColors();
  return (
    <View style={{ backgroundColor: c.panel, borderRadius: 18, borderWidth: StyleSheet.hairlineWidth, borderColor: c.line, padding: 20, gap: 14 }}>
      {children}
    </View>
  );
}

/** A password field with an eye button to show what you typed, so you can check it. */
function PasswordInput({ shown, onToggle, ...props }: TextInputProps & { shown: boolean; onToggle: () => void }) {
  const c = useColors();
  return (
    <View>
      <Input {...props} secureTextEntry={!shown} autoCapitalize="none" style={{ paddingRight: 44 }} />
      <Pressable
        onPress={onToggle}
        hitSlop={8}
        accessibilityRole="button"
        accessibilityLabel={shown ? 'Hide password' : 'Show password'}
        style={{ position: 'absolute', right: 12, top: 0, bottom: 0, justifyContent: 'center' }}
      >
        <Ionicons name={shown ? 'eye-off-outline' : 'eye-outline'} size={19} color={c.mute} />
      </Pressable>
    </View>
  );
}

/** Asks for a link to choose a new password. */
function ForgotPassword({ initialEmail, onBack }: { initialEmail: string; onBack: () => void }) {
  const c = useColors();
  const { sendPasswordReset, notice } = useAuth();
  const [email, setEmail] = useState(initialEmail);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const send = async () => {
    if (!email.trim()) return setError('Enter the email you signed up with.');
    setBusy(true);
    setError(null);
    const problem = await sendPasswordReset(email);
    setBusy(false);
    if (problem) setError(problem);
    else setSent(true);
  };
  return (
    <Frame>
      <Panel>
        <T bold size={18}>Reset your password</T>
        {sent ? (
          <T mute size={14}>
            If there’s an account for {email.trim()}, a link to choose a new password is on its way. Open it on this device. Check your spam folder if it doesn’t arrive within a few minutes.
          </T>
        ) : (
          <>
            <T mute size={14}>We’ll email you a link to choose a new password.</T>
            <View>
              <Label>Email</Label>
              <Input value={email} onChangeText={setEmail} placeholder="you@example.com" keyboardType="email-address" autoCapitalize="none" autoComplete="email" onSubmitEditing={send} accessibilityLabel="Email" />
            </View>
            {(error || notice) && <T size={13} style={{ color: c.bad }}>{error || notice}</T>}
            <Btn primary large label={busy ? 'Sending…' : 'Send reset link'} onPress={send} />
          </>
        )}
      </Panel>
      <Pressable onPress={onBack} accessibilityRole="button" style={{ alignSelf: 'center' }}>
        <T bold size={14} style={{ color: c.acc }}>Back to sign in</T>
      </Pressable>
    </Frame>
  );
}

/** After opening a reset link: the person is signed in and picks a new password. */
function NewPassword() {
  const c = useColors();
  const { setNewPassword, signOut } = useAuth();
  const [password, setPassword] = useState('');
  const [again, setAgain] = useState('');
  const [shown, setShown] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const save = async () => {
    if (password.length < 6) return setError('Use at least 6 characters.');
    if (password !== again) return setError('The two passwords don’t match.');
    setBusy(true);
    const problem = await setNewPassword(password);
    setBusy(false);
    if (problem) setError(problem);
  };
  return (
    <Frame>
      <Panel>
        <T bold size={18}>Choose a new password</T>
        <View>
          <Label>New password</Label>
          <PasswordInput value={password} onChangeText={setPassword} shown={shown} onToggle={() => setShown((v) => !v)} autoComplete="new-password" autoFocus accessibilityLabel="New password" />
        </View>
        <View>
          <Label>Type it again</Label>
          <PasswordInput value={again} onChangeText={setAgain} shown={shown} onToggle={() => setShown((v) => !v)} autoComplete="new-password" onSubmitEditing={save} accessibilityLabel="Confirm new password" />
        </View>
        {error && <T size={13} style={{ color: c.bad }}>{error}</T>}
        <Btn primary large label={busy ? 'Saving…' : 'Save password'} onPress={save} />
      </Panel>
      <Pressable onPress={() => void signOut()} accessibilityRole="button" style={{ alignSelf: 'center' }}>
        <T bold size={13} style={{ color: c.acc }}>Cancel and sign out</T>
      </Pressable>
    </Frame>
  );
}

/** Whether an address could be the one an invite's masked hint ("na•••@example.com") stands for. */
function fitsHint(address: string, hint: string) {
  const [start = '', end = ''] = hint.split('•••');
  const a = address.trim().toLowerCase();
  return !hint || (a.length >= start.length + end.length && a.startsWith(start) && a.endsWith(end));
}

const AS_ROLE: Record<string, string> = { admin: 'an Admin', manager: 'a Manager', publisher: 'a Publisher' };

function SignIn() {
  const c = useColors();
  const { signIn, signUp, notice, invited, invite } = useAuth();
  const [mode, setMode] = useState<'in' | 'up' | 'forgot'>(invited ? 'up' : 'in');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [again, setAgain] = useState('');
  const [shown, setShown] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const run = async (key: string, action: () => Promise<string | null>) => {
    setBusy(key);
    setError(null);
    const problem = await action();
    setBusy(null);
    if (problem) setError(problem);
  };
  const submit = () => {
    if (!email.trim() || !password) return setError('Enter your email and a password.');
    if (mode === 'up' && password.length < 6) return setError('Use at least 6 characters for the password.');
    if (mode === 'up' && password !== again) return setError('The two passwords don’t match. Type the same password in both fields.');
    if (invite && !fitsHint(email, invite.emailHint)) return setError(`This invite is for ${invite.emailHint}. Use that email, or ask for a new link.`);
    void run('form', () => (mode === 'in' ? signIn(email, password) : signUp(email, password)));
  };

  if (mode === 'forgot') return <ForgotPassword initialEmail={email} onBack={() => setMode('in')} />;

  return (
    <Frame>
      <T mute size={15} style={{ textAlign: 'center' }}>
        {invite
          ? `${invite.role === 'writer' ? `${invite.invitee.split(' ')[0] || 'You'}, you’re` : 'You’re'} invited to ${invite.workspace}${invite.role === 'writer' ? '' : ` as ${AS_ROLE[invite.role] ?? 'a colleague'}`}.`
          : invited
            ? 'You’ve been invited to a workspace. Create an account, or sign in, to join it.'
            : 'Sessions, songs and tasks for your roster.'}
      </T>
      {invite?.emailHint && (
        <T mute size={14} style={{ textAlign: 'center', marginTop: -8 }}>
          Create an account, or sign in, with <T bold size={14}>{invite.emailHint}</T>. Only that email can join.
        </T>
      )}
      <Panel>
        <Segmented
          value={mode}
          onChange={(m) => {
            setMode(m);
            setError(null);
          }}
          options={[
            { key: 'in', label: 'Sign in' },
            { key: 'up', label: 'Create account' },
          ]}
        />
        <View>
          <Label>Email</Label>
          <Input value={email} onChangeText={setEmail} placeholder="you@example.com" keyboardType="email-address" autoCapitalize="none" autoComplete="email" accessibilityLabel="Email" />
        </View>
        <View>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <View style={{ flex: 1 }}>
              <Label>Password</Label>
            </View>
            {mode === 'in' && (
              <Pressable onPress={() => setMode('forgot')} hitSlop={8} accessibilityRole="button" style={{ marginBottom: 6 }}>
                <T bold size={12} style={{ color: c.acc }}>Forgot password?</T>
              </Pressable>
            )}
          </View>
          <PasswordInput
            value={password}
            onChangeText={setPassword}
            shown={shown}
            onToggle={() => setShown((v) => !v)}
            autoComplete={mode === 'in' ? 'current-password' : 'new-password'}
            onSubmitEditing={mode === 'in' ? submit : undefined}
            accessibilityLabel="Password"
          />
        </View>
        {mode === 'up' && (
          <View>
            <Label>Confirm password</Label>
            <PasswordInput
              value={again}
              onChangeText={setAgain}
              shown={shown}
              onToggle={() => setShown((v) => !v)}
              autoComplete="new-password"
              onSubmitEditing={submit}
              accessibilityLabel="Confirm password"
            />
            {!!again && again !== password && <T size={12} style={{ color: c.bad, marginTop: 4 }}>Doesn’t match yet</T>}
          </View>
        )}
        {(error || notice) && <T size={13} style={{ color: c.bad }}>{error || notice}</T>}
        <Btn primary large label={busy === 'form' ? 'One moment…' : mode === 'in' ? 'Sign in' : 'Create account'} onPress={submit} />
        {mode === 'up' && !invited && (
          <T faint size={12}>A new account starts with an empty workspace. To join your manager’s, open the invite link they send you.</T>
        )}
      </Panel>

      {!invited && !!DEMO.password && (
        <View style={{ gap: 10 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <View style={{ flex: 1, height: StyleSheet.hairlineWidth, backgroundColor: c.line }} />
            <T faint size={12} style={{ textTransform: 'uppercase', letterSpacing: 0.8 }}>Or try the demo</T>
            <View style={{ flex: 1, height: StyleSheet.hairlineWidth, backgroundColor: c.line }} />
          </View>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            {[
              { key: 'demo-manager', label: 'As the manager', sub: 'Everything on the roster', email: DEMO.manager },
              { key: 'demo-writer', label: 'As a writer', sub: 'Brage Solberg', email: DEMO.writer },
            ].map((d) => (
              <Pressable
                key={d.key}
                onPress={() => void run(d.key, () => signIn(d.email, DEMO.password))}
                accessibilityRole="button"
                style={(state) => [
                  { flex: 1, backgroundColor: c.panel, borderRadius: 14, borderWidth: StyleSheet.hairlineWidth, borderColor: c.line, padding: 14, gap: 2 },
                  transition(),
                  hoverOf(state) && { borderColor: c.acc, transform: [{ translateY: -2 }] },
                ]}
              >
                <T bold style={{ color: c.acc }}>{busy === d.key ? 'Opening…' : d.label}</T>
                <T mute size={12}>{d.sub}</T>
              </Pressable>
            ))}
          </View>
          <T faint size={12} style={{ textAlign: 'center' }}>The demo is shared with everyone trying it. Its manager can reset it from Profile.</T>
        </View>
      )}
    </Frame>
  );
}

function CreateWorkspace({ email }: { email: string }) {
  const c = useColors();
  const { createWorkspace, signOut, notice } = useAuth();
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const create = async () => {
    setBusy(true);
    const problem = await createWorkspace(name);
    setBusy(false);
    if (problem) setError(problem);
  };
  return (
    <Frame>
      <Panel>
        <T bold size={18}>Name your workspace</T>
        <T mute size={14}>It starts empty. You’ll be its admin: add your writers, then invite them to sign in.</T>
        <View>
          <Label>Workspace name</Label>
          <Input value={name} onChangeText={setName} placeholder="e.g. Northern Lights Publishing" onSubmitEditing={create} accessibilityLabel="Workspace name" />
        </View>
        {(error || notice) && <T size={13} style={{ color: c.bad }}>{error || notice}</T>}
        <Btn primary large label={busy ? 'Creating…' : 'Create workspace'} onPress={create} />
      </Panel>
      <View style={{ alignItems: 'center', gap: 6 }}>
        <T faint size={13}>Signed in as {email}</T>
        <Pressable onPress={() => void signOut()} accessibilityRole="button">
          <T bold size={13} style={{ color: c.acc }}>Sign out</T>
        </Pressable>
      </View>
    </Frame>
  );
}

/** Whichever step comes before the app, or nothing once the workspace is ready. */
export function AuthScreens() {
  const { state, recovering } = useAuth();
  if (recovering) return <NewPassword />;
  if (state.status === 'loading') return <Splash />;
  if (state.status === 'signed-out') return <SignIn />;
  if (state.status === 'no-workspace') return <CreateWorkspace email={state.email} />;
  return null;
}
