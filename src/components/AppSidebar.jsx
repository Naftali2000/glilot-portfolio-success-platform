import React from 'react';
import { LogOut, ShieldCheck } from 'lucide-react';
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
  useSidebar
} from '@/components/ui/sidebar';
import { BrandMark } from './TopNav';

// Left navigation for the internal console. Collapses to icons on desktop and
// becomes a slide-in sheet on phones.
export default function AppSidebar({ sections, active, onSelect, user, onSignOut }) {
  const { isMobile, setOpenMobile } = useSidebar();
  const go = (id) => {
    onSelect(id);
    if (isMobile) setOpenMobile(false);
  };
  const groups = [...new Set(sections.map((s) => s.group))];

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton size="lg" onClick={() => go('overview')} tooltip="Glilot+ Value Creation">
              <BrandMark className="size-8" />
              <div className="grid flex-1 text-left leading-tight">
                <span className="truncate text-sm font-semibold">Glilot+</span>
                <span className="truncate text-[11px] text-sidebar-foreground/60">Value Creation console</span>
              </div>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>

      <SidebarContent>
        {groups.map((g) => (
          <SidebarGroup key={g}>
            <SidebarGroupLabel className="text-sidebar-foreground/50">{g}</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {sections
                  .filter((s) => s.group === g)
                  .map((s) => {
                    const Icon = s.icon;
                    return (
                      <SidebarMenuItem key={s.id}>
                        <SidebarMenuButton
                          isActive={active === s.id}
                          onClick={() => go(s.id)}
                          tooltip={s.label}
                          className="h-9 data-[active=true]:text-white data-[active=true]:[&>svg]:text-emerald-400"
                        >
                          <Icon />
                          <span>{s.label}</span>
                        </SidebarMenuButton>
                        {s.count !== undefined && (
                          <SidebarMenuBadge className={s.alert ? 'bg-amber-500/90 text-white' : 'text-sidebar-foreground/70'}>
                            {s.count}
                          </SidebarMenuBadge>
                        )}
                      </SidebarMenuItem>
                    );
                  })}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        ))}
      </SidebarContent>

      <SidebarFooter>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton size="lg" onClick={onSignOut} tooltip="Switch account">
              <div className="size-8 shrink-0 rounded-lg bg-sidebar-accent flex items-center justify-center">
                <ShieldCheck className="size-4 text-emerald-400" aria-hidden="true" />
              </div>
              <div className="grid flex-1 text-left leading-tight">
                <span className="truncate text-sm font-medium">{user.name}</span>
                <span className="truncate text-[11px] text-sidebar-foreground/60">
                  {user.partner === 'Admin' ? 'Sees everything' : `${user.partner} · own relationships`}
                </span>
              </div>
              <LogOut className="ml-auto text-sidebar-foreground/60" />
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}
