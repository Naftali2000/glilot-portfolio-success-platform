import React from 'react';
import ThemeToggle from './ThemeToggle';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { SidebarTrigger } from '@/components/ui/sidebar';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { RotateCcw, LogOut, CalendarDays, X } from 'lucide-react';
import { GlilotMark } from './GlilotLogo';

export function BrandMark({ className = 'size-8' }) {
  return (
    <div className={`${className} shrink-0 rounded-lg bg-[#0000B7] flex items-center justify-center shadow-sm`} title="Glilot Capital">
      <GlilotMark className="w-[60%] h-auto text-white" />
    </div>
  );
}

export default function TopNav({ theme, onToggleTheme, user, asOf, setAsOf, compareTo, setCompareTo, tokenStats, onSignOut, onResetData, title, storageMode, aiConfigured, withSidebar }) {
  const isFounder = user.role === 'founder';
  return (
    <header className="sticky top-0 z-30 border-b border-border bg-background/90 backdrop-blur supports-[backdrop-filter]:bg-background/75 pt-[env(safe-area-inset-top)] md:rounded-t-xl">
      <div className={`${withSidebar ? '' : 'max-w-7xl mx-auto'} h-14 px-3 sm:px-5 flex items-center gap-2 sm:gap-3`}>
        {withSidebar ? (
          <>
            <SidebarTrigger className="-ml-1" aria-label="Toggle navigation" />
            <Separator orientation="vertical" className="h-5! hidden sm:block" />
          </>
        ) : (
          <BrandMark />
        )}
        <div className="min-w-0 flex-1">
          <div className="text-sm font-semibold truncate">{title}</div>
          {isFounder && <div className="text-[11px] text-muted-foreground truncate">Glilot+ founder portal · {user.name}</div>}
          {storageMode === 'memory' && <div className="text-[11px] text-amber-700 truncate">Demo storage off: edits reset on redeploy</div>}
        </div>

        {isFounder || !setCompareTo ? (
          <label
            title="Every hold, follow-up and stale-intro rule is evaluated as of this date"
            className={`${isFounder ? 'hidden sm:flex' : 'flex'} items-center gap-1.5 rounded-md border border-input bg-card px-2 h-8 text-xs shadow-xs`}
          >
            <CalendarDays className="size-3.5 text-muted-foreground" aria-hidden="true" />
            <span className="hidden md:inline text-muted-foreground">As of</span>
            <input
              type="date"
              aria-label="Rules evaluated as of this date"
              value={asOf}
              onChange={(e) => e.target.value && setAsOf(e.target.value)}
              className="bg-transparent text-foreground focus:outline-hidden w-[7.6rem] dark:scheme-dark"
            />
          </label>
        ) : (
          // From = the date every rule is judged on. To = optional second date;
          // when set, the Overview shows what changes between the two.
          <div className="flex items-center rounded-md border border-input bg-card h-8 text-xs shadow-xs divide-x divide-input">
            <label className="flex items-center gap-1.5 px-2 h-full" title="Every hold, follow-up and stale-intro rule is evaluated as of this date">
              <CalendarDays className="size-3.5 text-muted-foreground" aria-hidden="true" />
              <span className="hidden md:inline text-muted-foreground">From</span>
              <input
                type="date"
                aria-label="From date: rules evaluated as of this date"
                value={asOf}
                onChange={(e) => e.target.value && setAsOf(e.target.value)}
                className="bg-transparent text-foreground focus:outline-hidden w-[7.6rem] dark:scheme-dark"
              />
            </label>
            <label className="hidden sm:flex items-center gap-1.5 px-2 h-full" title="Optional: pick a second date to see what changes between the two on the Overview">
              <span className="hidden md:inline text-muted-foreground">To</span>
              <input
                type="date"
                aria-label="To date: compare with this date"
                value={compareTo || ''}
                min={asOf}
                onChange={(e) => setCompareTo(e.target.value || null)}
                className={`bg-transparent focus:outline-hidden w-[7.6rem] dark:scheme-dark ${compareTo ? 'text-foreground' : 'text-muted-foreground'}`}
              />
              {compareTo && (
                <button type="button" onClick={() => setCompareTo(null)} aria-label="Clear the To date" className="text-muted-foreground hover:text-foreground">
                  <X className="size-3.5" />
                </button>
              )}
            </label>
          </div>
        )}

        {!isFounder && (
          <div
            title="AI calls made in this browser session and their estimated paid-tier cost"
            className="hidden xl:flex items-center gap-1.5 px-1.5 h-8 text-xs text-muted-foreground"
          >
            <span className={`size-1.5 rounded-full ${aiConfigured ? 'bg-emerald-500' : 'bg-slate-400'}`} aria-hidden="true" />
            {aiConfigured === undefined
              ? 'Loading…'
              : !aiConfigured
              ? 'AI off: rule-based fallback'
              : tokenStats.calls > 0
              ? `${tokenStats.totalTokens.toLocaleString()} tok · ~$${tokenStats.estimatedPaidUsd.toFixed(4)}`
              : 'AI ready'}
          </div>
        )}

        <ThemeToggle theme={theme} onToggle={onToggleTheme} />

        {onResetData && (
          <Tooltip>
            <TooltipTrigger asChild>
              <Button type="button" variant="outline" size="icon-sm" onClick={onResetData} aria-label="Reset demo data" className="hidden sm:inline-flex">
                <RotateCcw />
              </Button>
            </TooltipTrigger>
            <TooltipContent>Reset all demo edits, requests and the outreach queue to the original spreadsheet</TooltipContent>
          </Tooltip>
        )}
        <Tooltip>
          <TooltipTrigger asChild>
            <Button type="button" variant="outline" size="sm" onClick={onSignOut} aria-label="Switch account">
              <LogOut />
              <span className="hidden lg:inline">Switch account</span>
            </Button>
          </TooltipTrigger>
          <TooltipContent>Sign in as someone else</TooltipContent>
        </Tooltip>
      </div>
    </header>
  );
}
