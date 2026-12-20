// Smoke test: every screen renders with real data (catches runtime errors in JSX).
import { describe, it, expect } from 'vitest';
import React from 'react';
import { renderToString as renderHtml } from 'react-dom/server';
import seed from '../server/seed.js';
import { makeContext, projectFounderView } from '../src/engine/matchingEngine.js';
import InternalConsole from '../src/components/InternalConsole.jsx';
import ObertTracker from '../src/components/ObertTracker.jsx';
import DataLab from '../src/components/DataLab.jsx';
import NetworkInsights from '../src/components/NetworkInsights.jsx';
import ArchitectureTab from '../src/components/ArchitectureTab.jsx';
import FounderPortal from '../src/components/FounderPortal.jsx';
import TopNav from '../src/components/TopNav.jsx';
import Overview from '../src/components/Overview.jsx';
import AppSidebar from '../src/components/AppSidebar.jsx';
import { SidebarProvider } from '../src/components/ui/sidebar';
import { TooltipProvider } from '../src/components/ui/tooltip';

const renderToString = (el) => renderHtml(<TooltipProvider>{el}</TooltipProvider>);

const state = { ...JSON.parse(JSON.stringify(seed)), obertQueue: [
  { id: 'OB-1', idempotencyKey: 'obert_P01_E01_R01', status: 'Awaiting approval', requestId: 'R01', portfolioId: 'P01', portfolioName: 'AccessPilot', executiveId: 'E01', executiveName: 'Michael Reed', executiveRole: 'CISO', executiveCompany: 'Northbridge Bank', relationshipOwner: 'Partner A', subject: 's', body: 'b', webhookPayload: {}, updatedAt: '2026-12-20T00:00:00Z' },
  { id: 'OB-2', idempotencyKey: 'obert_P05_E19_R14', status: 'Meeting Booked', engagementId: 'I26', requestId: 'R14', portfolioId: 'P05', portfolioName: 'CodeBeacon', executiveId: 'E19', executiveName: 'Grace Lin', executiveRole: 'VP', executiveCompany: 'Ironwood', relationshipOwner: 'Partner B', subject: 's', body: 'b', webhookPayload: {}, approvedBy: 'partner.b@glilot.demo', updatedAt: '2026-12-20T00:00:00Z' }
] };
const user = { name: 'Partner A', email: 'partner.a@glilot.demo', role: 'internal', partner: 'Partner A' };
const noop = async () => ({});

describe('screens render', () => {
  it('internal screens', () => {
    expect(renderToString(<InternalConsole state={state} user={user} asOf="2026-12-20" onUpdateRequest={noop} onSubmitOutreach={noop} />)).toContain('R01');
    expect(renderToString(<ObertTracker obertQueue={state.obertQueue} user={user} onDecide={noop} onUpdateObertStatus={noop} />)).toContain('Approve');
    expect(renderToString(<DataLab state={state} signalStatus={{ ai: 0, total: 80, pending: 80 }} aiConfigured={false} onAddMeetingNote={noop} onReplaceDataset={noop} />)).toContain('rule-based');
    expect(renderToString(<NetworkInsights state={state} asOf="2026-12-20" />)).toContain('Pending intros to chase');
    expect(renderToString(<ArchitectureTab tokenStats={{ calls: 0, totalTokens: 0, estimatedPaidUsd: 0 }} storageMode="memory" />)).toContain('Upstash');
    expect(renderToString(<TopNav user={user} asOf="2026-12-20" setAsOf={() => {}} tokenStats={{ calls: 0 }} onSignOut={noop} title="Overview" />)).toContain('Overview');
    expect(renderToString(<Overview state={state} user={user} asOf="2026-12-20" onGo={() => {}} onOpenRequest={() => {}} />)).toContain('All requests');
    const sections = [{ id: 'overview', group: 'Workspace', label: 'Overview', icon: () => null }];
    expect(renderToString(<SidebarProvider><AppSidebar sections={sections} active="overview" onSelect={() => {}} user={user} onSignOut={noop} /></SidebarProvider>)).toContain('Partner A');
  });
  it('founder portal', () => {
    const view = projectFounderView(state, 'P01', makeContext(state, '2026-12-20'));
    expect(renderToString(<FounderPortal projectedView={view} onSubmitNewRequest={noop} onIntakeReview={noop} />)).toContain('AccessPilot');
    expect(renderToString(<FounderPortal projectedView={view} onSubmitNewRequest={noop} onIntakeReview={noop} />)).toContain('Request sent');
  });
});
