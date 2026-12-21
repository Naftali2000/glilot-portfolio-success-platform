import React from 'react';
import ThemeToggle from './ThemeToggle';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { RotateCcw, LogOut, CalendarDays } from 'lucide-react';
import { GlilotMark } from './GlilotLogo';

export function BrandMark({ className = 'size-8' }) {
  return (
    <div className={`${className} shrink-0 rounded-lg bg-[#0000B7] flex items-center justify-center shadow-sm`} title="Glilot Capital">
      <GlilotMark className="w-[60%] h-auto text-white" />
    </div>
  );
}

const initials = (name = '') => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase();

// Floating toolbar of screens, grouped like the sidebar groups it replaces.
// Icons only, with the active screen lit and its name shown on wide screens.
function SectionToolbar({ sections, active, onSelect, className = '' }) {
  const groups = [...new Set(sections.map((s) => s.group))];
  return (
    <nav aria-label="Screens" className={`flex items-center gap-1.5 ${className}`}>
      {groups.map((g) => (
        <div key={g} role="group" aria-label={g} className="toolbar-group flex items-center gap-0.5 rounded-full border border-border bg-card p-1 shadow-xs">
          {sections
            .filter((s) => s.group === g)
            .map((s) => {
              const Icon = s.icon;
              const on = active === s.id;
              return (
                <Tooltip key={s.id}>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      onClick={() => onSelect(s.id)}
                      aria-label={s.label}
                      aria-current={on ? 'page' : undefined}
                      data-active={on || undefined}
                      className={`toolbar-btn relative inline-flex h-8 items-center gap-1.5 rounded-full px-2.5 text-sm transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                        on ? 'bg-accent text-foreground font-medium' : 'text-muted-foreground hover:text-foreground hover:bg-muted'
                      }`}
                    >
                      <Icon className="size-4 shrink-0" aria-hidden="true" />
                      {on && <span className="hidden 2xl:inline whitespace-nowrap">{s.label}</span>}
                      {s.count !== undefined && (
                        <span className={`absolute -top-1 -right-1 min-w-4 h-4 px-1 rounded-full text-[10px] font-semibold leading-4 text-center ${s.alert ? 'bg-brand text-brand-foreground' : 'bg-muted text-muted-foreground'}`}>
                          {s.count}
                        </span>
                      )}
                    </button>
                  </TooltipTrigger>
                  <TooltipContent>{s.label}</TooltipContent>
                </Tooltip>
              );
            })}
        </div>
      ))}
    </nav>
  );
}

export default function TopNav({ theme, onToggleTheme, user, asOf, setAsOf, tokenStats, onSignOut, onResetData, title, storageMode, aiConfigured, sections, activeSection, onSelectSection }) {
  const isFounder = user.role === 'founder';
  const withToolbar = !isFounder && sections;
  return (
    <header className="sticky top-0 z-30 border-b border-border bg-background/90 backdrop-blur supports-[backdrop-filter]:bg-background/75 pt-[env(safe-area-inset-top)]">
      <div className={`${withToolbar ? 'max-w-[1600px]' : 'max-w-7xl'} mx-auto h-14 px-3 sm:px-5 flex items-center gap-2 sm:gap-3`}>
        <BrandMark />
        <div className="min-w-0 flex-1 lg:flex-none lg:w-56">
          {withToolbar ? (
            <>
              <div className="text-sm font-semibold truncate">Glilot+</div>
              <div className="text-[11px] text-muted-foreground truncate">Value Creation console</div>
            </>
          ) : (
            <>
              <div className="text-sm font-semibold truncate">{title}</div>
              {isFounder && <div className="text-[11px] text-muted-foreground truncate">Glilot+ founder portal · {user.name}</div>}
            </>
          )}
          {storageMode === 'memory' && <div className="text-[11px] text-amber-700 truncate">Demo storage off: edits reset on redeploy</div>}
        </div>

        {withToolbar && (
          <div className="hidden md:flex flex-1 justify-center min-w-0">
            <SectionToolbar sections={sections} active={activeSection} onSelect={onSelectSection} />
          </div>
        )}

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

        {!isFounder && (
          <div
            title="AI calls made in this browser session and their estimated paid-tier cost"
            className="hidden 2xl:flex items-center gap-1.5 px-1.5 h-8 text-xs text-muted-foreground"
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
        {withToolbar ? (
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                onClick={onSignOut}
                aria-label="Switch account"
                className="account-chip flex items-center gap-2 rounded-full border border-border bg-card pl-1 pr-1 xl:pr-3 h-9 shadow-xs hover:bg-muted transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <span className="size-7 shrink-0 rounded-full bg-accent flex items-center justify-center text-[11px] font-medium" aria-hidden="true">
                  {initials(user.name)}
                </span>
                <span className="hidden xl:grid text-left leading-tight min-w-0">
                  <span className="truncate text-xs font-medium max-w-32">{user.name}</span>
                  <span className="truncate text-[10px] text-muted-foreground max-w-32">
                    {user.partner === 'Admin' ? 'Sees everything' : `${user.partner} · own relationships`}
                  </span>
                </span>
                <LogOut className="hidden xl:block size-3.5 text-muted-foreground" aria-hidden="true" />
              </button>
            </TooltipTrigger>
            <TooltipContent>Switch account: sign in as someone else</TooltipContent>
          </Tooltip>
        ) : (
          <Tooltip>
            <TooltipTrigger asChild>
              <Button type="button" variant="outline" size="sm" onClick={onSignOut} aria-label="Switch account">
                <LogOut />
                <span className="hidden lg:inline">Switch account</span>
              </Button>
            </TooltipTrigger>
            <TooltipContent>Sign in as someone else</TooltipContent>
          </Tooltip>
        )}
      </div>
      {withToolbar && (
        <div className="md:hidden px-3 pb-2 overflow-x-auto scrollbar-thin">
          <SectionToolbar sections={sections} active={activeSection} onSelect={onSelectSection} className="w-max mx-auto" />
        </div>
      )}
    </header>
  );
}
