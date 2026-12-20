import React, { useState, useEffect, useCallback, useRef, Suspense, lazy } from 'react';
import { LayoutDashboard, Send, Database, Sparkles, Layers, AlertCircle, Loader2, PieChart, Inbox } from 'lucide-react';
import { api } from './api';
import { toast } from 'sonner';
import { SidebarProvider, SidebarInset } from '@/components/ui/sidebar';
import { Skeleton } from '@/components/ui/skeleton';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Toaster } from '@/components/ui/sonner';
import { useTheme } from './theme';
import { todayISO } from './engine/matchingEngine';
import TopNav from './components/TopNav';
// Charts and the spreadsheet reader load only when their screen opens, so
// founders and the first page never download them.
const Overview = lazy(() => import('./components/Overview'));
import AppSidebar from './components/AppSidebar';
import Login from './components/Login';
import FounderPortal from './components/FounderPortal';
import InternalConsole from './components/InternalConsole';
import ObertTracker from './components/ObertTracker';
const DataLab = lazy(() => import('./components/DataLab'));
import NetworkInsights from './components/NetworkInsights';
import ArchitectureTab from './components/ArchitectureTab';

const ACTION_TOASTS = {
  submitOutreach: (out) => (out?.item?.status === 'Awaiting approval' ? `Sent to ${out.item.relationshipOwner} for approval` : 'Intro approved and queued for Obert'),
  approve: () => 'Intro approved and queued for Obert',
  reject: () => 'Intro rejected',
  obertStatus: (_o, p) => `Marked as ${p.status}`,
  addNote: () => 'Note added. Matches and holds recalculated.',
  updateRequest: () => 'Request updated',
  replaceDataset: () => 'Spreadsheet loaded',
  reset: () => 'Demo data reset'
};

export default function App() {
  const [theme, toggleTheme] = useTheme();
  const [user, setUser] = useState(undefined); // undefined = loading, null = signed out
  const [asOf, setAsOf] = useState(todayISO());
  const [compareTo, setCompareTo] = useState(null); // optional To date for the Overview comparison
  const [internal, setInternal] = useState(null); // { state, signalStatus, storageMode, aiConfigured }
  const [founderView, setFounderView] = useState(null);
  const [error, setError] = useState('');
  const [internalTab, setInternalTab] = useState('overview');
  const [focusRequestId, setFocusRequestId] = useState(null);
  const [tokenStats, setTokenStats] = useState({ calls: 0, totalTokens: 0, estimatedPaidUsd: 0, lastModel: '' });

  useEffect(() => {
    api.session().then((d) => setUser(d.user)).catch(() => setUser(null));
  }, []);

  const refresh = useCallback(async () => {
    if (!user) return;
    try {
      if (user.role === 'internal') setInternal(await api.internalState());
      else setFounderView((await api.founderView(asOf)).view);
      setError('');
    } catch (err) {
      if (err.status === 401) setUser(null);
      setError(err.message);
    }
  }, [user, asOf]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  // The page loads straight away with cached or rule-based note signals. If
  // the AI note reader is on and some notes are still unread, read them in the
  // background and reload once they are done.
  const [readingNotes, setReadingNotes] = useState(false);
  const lastPending = useRef(null);
  const status = internal?.signalStatus;
  useEffect(() => {
    if (!internal?.aiConfigured || !status || !status.pending || status.error || readingNotes) return;
    if (lastPending.current === status.pending) return; // no progress last time: stop
    lastPending.current = status.pending;
    setReadingNotes(true);
    api
      .internalAction('refreshSignals')
      .then(() => refresh())
      .catch(() => {})
      .finally(() => setReadingNotes(false));
  }, [internal?.aiConfigured, status, readingNotes, refresh]);

  // Run an internal mutation, then reload server state. Errors surface to the caller.
  const act = useCallback(
    async (action, payload) => {
      const out = await api.internalAction(action, { asOf, ...payload });
      await refresh();
      const msg = ACTION_TOASTS[action]?.(out, payload);
      if (msg) toast.success(msg);
      return out;
    },
    [asOf, refresh]
  );

  function handleTokenUsage(usage) {
    if (!usage) return;
    setTokenStats((prev) => ({
      calls: prev.calls + 1,
      totalTokens: prev.totalTokens + (usage.totalTokens || 0),
      estimatedPaidUsd: prev.estimatedPaidUsd + (usage.estimatedPaidUsd || 0),
      lastModel: usage.modelUsed || prev.lastModel
    }));
  }

  async function handleSignOut() {
    await api.logout();
    lastPending.current = null;
    setInternal(null);
    setFounderView(null);
    setUser(null);
  }

  if (user === undefined) return null;
  if (!user) return <Login onSignedIn={setUser} theme={theme} onToggleTheme={toggleTheme} />;

  const state = internal?.state;
  const isInternal = user.role === 'internal';
  const awaiting = (state?.obertQueue || []).filter((q) => q.status === 'Awaiting approval' && (user.partner === 'Admin' || q.relationshipOwner === user.partner)).length;
  const SECTIONS = [
    { id: 'overview', group: 'Workspace', label: 'Overview', icon: PieChart, purpose: 'Where every founder request stands, who we can introduce, and why people are held back.' },
    { id: 'triage', group: 'Workspace', label: 'Requests & matching', icon: Inbox, purpose: 'Pick a founder request, see who in the network we can introduce, and draft the outreach.' },
    { id: 'obert', group: 'Workspace', label: 'Outreach queue', icon: Send, count: awaiting || undefined, alert: awaiting > 0, purpose: 'Intros waiting for the relationship owner to approve, and the replies coming back from Obert.' },
    { id: 'insights', group: 'Workspace', label: 'Catch-ups & signals', icon: Sparkles, purpose: 'Executives we promised to follow up with, intros to chase, and needs no portfolio company covers yet.' },
    { id: 'datalab', group: 'Tools', label: 'Data lab', icon: Database, purpose: 'Add a meeting note or upload the spreadsheet and watch the matches and holds update.' },
    { id: 'architecture', group: 'Tools', label: 'How it works', icon: Layers, purpose: 'How the AI and rules work together, who can see what, and what each AI call costs.' }
  ];
  const section = SECTIONS.find((t) => t.id === internalTab) || SECTIONS[0];
  const openRequest = (id) => {
    setFocusRequestId(id);
    setInternalTab('triage');
    if (typeof window !== 'undefined') window.scrollTo({ top: 0 });
  };

  const topNav = (
    <TopNav
      theme={theme}
      onToggleTheme={toggleTheme}
      user={user}
      asOf={asOf}
      setAsOf={setAsOf}
      compareTo={compareTo}
      setCompareTo={isInternal ? (d) => { setCompareTo(d); if (d) setInternalTab('overview'); } : null}
      tokenStats={tokenStats}
      onSignOut={handleSignOut}
      onResetData={user.partner === 'Admin' ? async () => { await act('reset'); } : null}
      title={isInternal ? section.label : founderView?.company?.Name || 'Founder portal'}
      storageMode={internal?.storageMode}
      aiConfigured={internal?.aiConfigured}
      withSidebar={isInternal}
    />
  );

  const body = (
    <main className={`${isInternal ? 'max-w-[1400px]' : 'max-w-7xl mx-auto'} w-full px-4 sm:px-8 py-5 sm:py-7 flex-1 space-y-6`}>
      {readingNotes && (
        <Alert>
          <Loader2 className="animate-spin" />
          <AlertDescription>
            AI is reading {status?.pending} meeting notes in the background. Results use the rule-based reader until it finishes.
          </AlertDescription>
        </Alert>
      )}
      {!error && ((user.role === 'founder' && !founderView) || (isInternal && !state)) && (
        <div aria-busy="true" aria-label="Loading portfolio data" className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            {[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-[74px] rounded-xl" />)}
          </div>
          <div className="grid md:grid-cols-3 gap-4">
            {[0, 1, 2].map((i) => <Skeleton key={i} className="h-72 rounded-xl" />)}
          </div>
        </div>
      )}
      {error && (
        <Alert variant="destructive">
          <AlertCircle />
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      {user.role === 'founder' ? (
        founderView && (
          <FounderPortal
            projectedView={founderView}
            onSubmitNewRequest={async (payload) => {
              const out = await api.founderAction('submitRequest', payload);
              await refresh();
              return out.request;
            }}
            onIntakeReview={(payload) => api.founderAction('intakeReview', payload)}
            onAddDetail={async (payload) => {
              await api.founderAction('addDetail', payload);
              await refresh();
              toast.success('Thanks. The Glilot team has your details.');
            }}
            onTokenUsage={handleTokenUsage}
          />
        )
      ) : (
        state && (
          <>
            <div className="space-y-1">
              <h1 className="text-lg sm:text-xl font-semibold tracking-tight">{section.label}</h1>
              <p className="text-sm text-muted-foreground max-w-3xl">{section.purpose}</p>
            </div>

            <Suspense fallback={<Skeleton className="h-72 rounded-xl" />}>
            {internalTab === 'overview' && (
              <Overview state={state} user={user} asOf={asOf} compareTo={compareTo} onGo={setInternalTab} onOpenRequest={openRequest} />
            )}
            {internalTab === 'triage' && (
              <InternalConsole
                state={state}
                user={user}
                asOf={asOf}
                focusRequestId={focusRequestId}
                onUpdateRequest={(requestId, patch) => act('updateRequest', { requestId, patch })}
                onSubmitOutreach={async (payload) => {
                  const out = await act('submitOutreach', payload);
                  setInternalTab('obert');
                  return out;
                }}
                onTokenUsage={handleTokenUsage}
              />
            )}
            {internalTab === 'obert' && (
              <ObertTracker
                obertQueue={state.obertQueue}
                user={user}
                onDecide={(obertId, decision) => act(decision, { obertId })}
                onUpdateObertStatus={(obertId, status) => act('obertStatus', { obertId, status })}
                onGoToTriage={() => setInternalTab('triage')}
                canReplace={user.partner === 'Admin'}
              />
            )}
            {internalTab === 'datalab' && (
              <DataLab
                state={state}
                signalStatus={internal.signalStatus}
                aiConfigured={internal.aiConfigured}
                onAddMeetingNote={(note) => act('addNote', note)}
                onReplaceDataset={(dataset) => act('replaceDataset', { dataset })}
                onGoToTriage={() => setInternalTab('triage')}
                canReplace={user.partner === 'Admin'}
              />
            )}
            {internalTab === 'insights' && <NetworkInsights state={state} asOf={asOf} />}
            {internalTab === 'architecture' && (
              <ArchitectureTab tokenStats={tokenStats} storageMode={internal.storageMode} aiConfigured={internal.aiConfigured} aiPaidTier={internal.aiPaidTier} />
            )}
            </Suspense>
          </>
        )
      )}
    </main>
  );

  const footer = (
    <footer className="border-t border-border py-3 px-6 pb-[max(0.75rem,env(safe-area-inset-bottom))] text-center text-[11px] text-muted-foreground">
      Glilot+ Portfolio Success Platform prototype · Simulated Obert export (no real outreach is sent)
    </footer>
  );

  if (!isInternal) {
    return (
      <div className="min-h-screen flex flex-col bg-background">
        {topNav}
        {body}
        <Toaster theme={theme} position="bottom-right" richColors closeButton />
        {footer}
      </div>
    );
  }

  return (
    <SidebarProvider>
      <AppSidebar sections={SECTIONS} active={internalTab} onSelect={setInternalTab} user={user} onSignOut={handleSignOut} />
      <SidebarInset className="bg-background min-w-0 md:border md:border-sidebar-border md:shadow-none">
        {topNav}
        {body}
        {footer}
      </SidebarInset>
      <Toaster theme={theme} position="bottom-right" richColors closeButton />
    </SidebarProvider>
  );
}
