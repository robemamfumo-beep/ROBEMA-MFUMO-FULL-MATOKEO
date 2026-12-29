import React from 'react';
import { GradeLetter } from '../types/school';

interface GradeBadgeProps {
  grade: GradeLetter | '';
  size?: 'sm' | 'md';
}

const GRADE_STYLES: Record<GradeLetter, string> = {
  A: 'bg-emerald-700 text-white',
  B: 'bg-emerald-500 text-white',
  C: 'bg-amber-400 text-slate-950',
  D: 'bg-orange-500 text-white',
  E: 'bg-red-600 text-white',
  F: 'bg-rose-900 text-white',
};

export const GradeBadge: React.FC<GradeBadgeProps> = ({ grade, size = 'sm' }) => {
  if (!grade) return null;
  const dims = size === 'md' ? 'min-w-[26px] h-6 px-1.5 text-xs' : 'min-w-[22px] h-5 px-1 text-[11px]';
  return (
    <span
      className={`inline-flex items-center justify-center font-mono font-bold rounded print:border print:border-slate-700/50 ${dims} ${GRADE_STYLES[grade]} tabular-nums`}
      aria-label={`Daraja ${grade}`}
    >
      {grade}
    </span>
  );
};
