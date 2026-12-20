import React from 'react';
import ThemeToggle from './ThemeToggle';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { ShieldCheck, Building2, Cpu, RotateCcw, Sparkles, LogOut, CalendarDays } from 'lucide-react';

export default function TopNav({ theme, onToggleTheme, user, asOf, setAsOf, tokenStats, onSignOut, onResetData, dataSourceLabel, storageMode, aiConfigured }) {
  const isFounder = user.role === 'founder';
  return (
    <header className="bg-glilot-navy text-white border-b border-slate-800 sticky top-0 z-30 shadow-md pt-[env(safe-area-inset-top)]">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 py-2 sm:py-2.5 flex flex-wrap lg:flex-nowrap items-center justify-between gap-x-4 gap-y-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="size-8 sm:size-9 shrink-0 rounded-lg bg-linear-to-br from-emerald-500 to-teal-700 flex items-center justify-center shadow-sm">
            <Sparkles className="w-5 h-5 text-white" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-bold tracking-tight text-sm sm:text-base truncate">Glilot+ Portfolio Success</span>
              <span className="hidden sm:inline text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 font-semibold">
                {isFounder ? 'Founder portal' : 'Value Creation console'}
              </span>
            </div>
            <p className="text-xs text-slate-400 truncate">
              {isFounder ? 'Your company only' : <>Dataset: <span className="text-slate-200">{dataSourceLabel}</span></>}
              {storageMode === 'memory' && <span title="Edits reset on redeploy" className="ml-2 text-amber-300">Demo storage off</span>}
            </p>
          </div>
        </div>

        <div className="flex w-full sm:w-auto flex-wrap lg:flex-nowrap items-center gap-2">
          <label
            aria-label="Rules evaluated as of this date"
            title="Every hold, follow-up and stale-intro rule is evaluated as of this date"
            className="flex items-center gap-1.5 bg-slate-800/90 border border-slate-700 px-2.5 py-1.5 rounded-lg text-xs"
          >
            <CalendarDays className="w-3.5 h-3.5 text-emerald-400" />
            <span className="hidden sm:inline">As of</span>
            <input
              type="date"
              value={asOf}
              onChange={(e) => e.target.value && setAsOf(e.target.value)}
              className="bg-transparent text-slate-100 focus:outline-hidden scheme-dark"
            />
          </label>

          <div className="flex items-center gap-1.5 bg-slate-800/90 border border-slate-700 px-2.5 py-1.5 rounded-lg text-xs">
            {isFounder ? <Building2 className="w-3.5 h-3.5 text-sky-400" /> : <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />}
            <span className="text-slate-100 font-medium max-w-[9rem] truncate">{user.name}</span>
            <span className="text-slate-400 hidden 2xl:inline">{user.email}</span>
          </div>

          {!isFounder && (
            <div
              title="AI calls made in this browser session and their estimated paid-tier cost"
              className="hidden xl:flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-800/70 border border-slate-700 text-[11px] text-slate-300"
            >
              <Cpu className="w-3.5 h-3.5 text-emerald-400" />
              <span>
                {aiConfigured === undefined
                  ? 'Loading…'
                  : !aiConfigured
                  ? 'AI off: rule-based fallback'
                  : tokenStats.calls > 0
                    ? `${tokenStats.totalTokens.toLocaleString()} tok · ~$${tokenStats.estimatedPaidUsd.toFixed(4)} (${tokenStats.lastModel})`
                    : 'AI ready'}
              </span>
            </div>
          )}

          <ThemeToggle theme={theme} onToggle={onToggleTheme} className="bg-slate-800/90 hover:bg-slate-700 border-slate-700 text-slate-200 hover:text-white" />

          {onResetData && (
            <Tooltip>
              <TooltipTrigger asChild>
                <Button type="button" variant="outline" size="icon-sm" onClick={onResetData} aria-label="Reset demo data" className="bg-slate-800/90 hover:bg-slate-700 border-slate-700 text-slate-200 hover:text-white">
                  <RotateCcw />
                </Button>
              </TooltipTrigger>
              <TooltipContent>Reset all demo edits, requests and the outreach queue to the original spreadsheet</TooltipContent>
            </Tooltip>
          )}
          <Button type="button" variant="outline" size="sm" onClick={onSignOut} className="bg-slate-800/90 hover:bg-slate-700 border-slate-700 text-slate-200 hover:text-white">
            <LogOut /> <span className="hidden sm:inline">Switch account</span><span className="sr-only sm:hidden">Switch account</span>
          </Button>
        </div>
      </div>
    </header>
  );
}
