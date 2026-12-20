import React from 'react';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

// shadcn Badge in one calm style: neutral outline and text, with a small
// colored dot carrying the meaning. Color marks the state; it never fills.
const DOTS = {
  success: 'bg-emerald-500',
  warning: 'bg-amber-500',
  info: 'bg-brand',
  danger: 'bg-rose-500',
  neutral: 'bg-slate-400'
};

export default function StatusBadge({ tone = 'neutral', className, children, ...props }) {
  return (
    <Badge variant="outline" className={cn('gap-1.5 border-border bg-card font-normal text-foreground/80', className)} {...props}>
      <span className={cn('size-1.5 shrink-0 rounded-full', DOTS[tone] || DOTS.neutral)} aria-hidden="true" />
      {children}
    </Badge>
  );
}

export function requestStatusTone(status) {
  if (status === 'Needs clarification') return 'warning';
  if (status === 'New') return 'info';
  if (status === 'Matched' || status === 'Completed') return 'success';
  return 'neutral';
}
