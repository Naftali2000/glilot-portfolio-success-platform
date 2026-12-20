import ThemeToggle from './ThemeToggle';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Alert, AlertDescription } from '@/components/ui/alert';
import React, { useEffect, useState } from 'react';
import { Sparkles, Briefcase, Building2, LogIn } from 'lucide-react';
import { api } from '../api';

export default function Login({ onSignedIn, theme, onToggleTheme }) {
  const [accounts, setAccounts] = useState([]);
  const [hint, setHint] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [showForm, setShowForm] = useState(false);

  useEffect(() => {
    api.session().then((d) => {
      setAccounts(d.demoAccounts || []);
      setHint(d.demoPasswordHint || '');
    });
  }, []);

  async function signIn(e, account) {
    e?.preventDefault();
    setBusy(true);
    setError('');
    try {
      const { user } = await api.login(account || email, account ? hint : password);
      onSignedIn(user);
    } catch (err) {
      setError(err.message);
    }
    setBusy(false);
  }

  const internal = accounts.filter((a) => a.role === 'internal');
  const founders = accounts.filter((a) => a.role === 'founder');

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-6">
      <div className="w-full max-w-3xl space-y-6">
        <div className="flex items-center gap-3">
          <div className="size-10 rounded-lg bg-linear-to-br from-emerald-500 to-teal-700 flex items-center justify-center">
            <Sparkles className="size-5 text-white" aria-hidden="true" />
          </div>
          <div>
            <h1 className="text-xl font-semibold tracking-tight">Glilot+ Portfolio Success</h1>
            <p className="text-sm text-muted-foreground">Choose who you want to try it as.</p>
          </div>
          {onToggleTheme && <ThemeToggle theme={theme} onToggle={onToggleTheme} className="ml-auto" />}
        </div>

        <div className="grid md:grid-cols-2 gap-4">
          <Card className="gap-3">
            <CardHeader>
              <CardTitle className="flex items-center gap-1.5"><Briefcase className="size-4 text-emerald-600" aria-hidden="true" /> Glilot team</CardTitle>
              <CardDescription>Triage founder requests, approve intros and track follow-ups.</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-1.5">
              {internal.map((a) => (
                <Button key={a.email} type="button" variant="outline" disabled={busy} onClick={(e) => signIn(e, a.email)} className="justify-between">
                  <span className="font-medium">{a.name}</span>
                  <span className="text-xs text-muted-foreground font-normal">{a.partner === 'Admin' ? 'Sees everything' : 'Own relationships'}</span>
                </Button>
              ))}
            </CardContent>
          </Card>
          <Card className="gap-3">
            <CardHeader>
              <CardTitle className="flex items-center gap-1.5"><Building2 className="size-4 text-sky-600" aria-hidden="true" /> Portfolio founder</CardTitle>
              <CardDescription>Ask Glilot for help and follow your requests.</CardDescription>
            </CardHeader>
            <CardContent className="grid grid-cols-2 gap-1.5">
              {founders.map((a) => (
                <Button key={a.email} type="button" variant="outline" disabled={busy} onClick={(e) => signIn(e, a.email)} className="justify-start">
                  {a.company}
                </Button>
              ))}
            </CardContent>
          </Card>
        </div>

        {error && (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
          <span>Demo data only. No real emails are sent.</span>
          <Button type="button" variant="link" size="sm" className="px-0" onClick={() => setShowForm((v) => !v)} aria-expanded={showForm}>
            {showForm ? 'Hide email sign-in' : 'Sign in with email'}
          </Button>
        </div>

        {showForm && (
          <Card>
            <CardContent>
              <form onSubmit={signIn} className="grid sm:grid-cols-[1fr_1fr_auto] gap-3 items-end">
                <div className="grid gap-1.5">
                  <Label htmlFor="login-email">Email</Label>
                  <Input id="login-email" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="partner.a@glilot.demo" />
                </div>
                <div className="grid gap-1.5">
                  <Label htmlFor="login-password">Password</Label>
                  <Input id="login-password" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder={hint ? `Demo password: ${hint}` : ''} />
                </div>
                <Button type="submit" disabled={busy}>
                  <LogIn /> {busy ? 'Signing in…' : 'Sign in'}
                </Button>
              </form>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
