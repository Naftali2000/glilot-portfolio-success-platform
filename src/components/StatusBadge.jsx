import React from 'react';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

// shadcn Badge with the four semantic tones the app uses everywhere.
const TONES = {
  success: 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300',
  warning: 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300',
  info: 'border-sky-200 bg-sky-50 text-sky-800 dark:border-sky-500/30 dark:bg-sky-500/10 dark:text-sky-300',
  danger: 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300',
  neutral: ''
};

export default function StatusBadge({ tone = 'neutral', className, children, ...props }) {
  return (
    <Badge variant={tone === 'neutral' ? 'secondary' : 'outline'} className={cn(TONES[tone], className)} {...props}>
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
