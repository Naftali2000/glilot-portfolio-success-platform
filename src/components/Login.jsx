import ThemeToggle from './ThemeToggle';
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
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
      <div className="w-full max-w-3xl space-y-5">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-linear-to-br from-emerald-500 to-teal-700 flex items-center justify-center">
            <Sparkles className="w-5 h-5 text-white" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-900">Glilot+ Portfolio Success</h1>
            <p className="text-xs text-slate-500">Prototype. Fictional data. No real outreach is sent.</p>
          </div>
          {onToggleTheme && (
            <ThemeToggle theme={theme} onToggle={onToggleTheme} className="ml-auto bg-white border-slate-200 text-slate-600 hover:bg-slate-50" />
          )}
        </div>

        <form onSubmit={signIn} className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs grid sm:grid-cols-[1fr_1fr_auto] gap-3 items-end">
          <label className="text-xs font-semibold text-slate-600">
            Email
            <input value={email} onChange={(e) => setEmail(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" placeholder="partner.a@glilot.demo" />
          </label>
          <label className="text-xs font-semibold text-slate-600">
            Password
            <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          </label>
          <button type="submit" disabled={busy} className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-glilot-navy text-white text-sm font-semibold">
            <LogIn className="w-4 h-4" /> Sign in
          </button>
        </form>
        {error && <p className="text-sm text-rose-700">{error}</p>}

        {hint && (
          <div className="grid md:grid-cols-2 gap-4">
            <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs">
              <div className="flex items-center gap-1.5 text-sm font-semibold text-slate-800 mb-2">
                <Briefcase className="w-4 h-4 text-emerald-600" /> Glilot team
              </div>
              <div className="space-y-1.5">
                {internal.map((a) => (
                  <button key={a.email} type="button" disabled={busy} onClick={(e) => signIn(e, a.email)} className="w-full text-left px-3 py-2 rounded-lg border border-slate-200 hover:bg-emerald-50 text-xs">
                    <span className="font-semibold text-slate-800">{a.name}</span> <span className="text-slate-500">{a.email}</span>
                  </button>
                ))}
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs">
              <div className="flex items-center gap-1.5 text-sm font-semibold text-slate-800 mb-2">
                <Building2 className="w-4 h-4 text-sky-600" /> Portfolio founders
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {founders.map((a) => (
                  <button key={a.email} type="button" disabled={busy} onClick={(e) => signIn(e, a.email)} className="text-left px-3 py-2 rounded-lg border border-slate-200 hover:bg-sky-50 text-xs font-medium text-slate-800">
                    {a.company}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
        {hint && (
          <p className="text-xs text-slate-500">
            Demo password for every account: <code className="bg-slate-100 px-1.5 py-0.5 rounded-sm">{hint}</code>. The buttons above sign in with it. Each account only receives the data its role is allowed to see; the server checks every request.
          </p>
        )}
      </div>
    </div>
  );
}
