import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatCurrency(amount: number | string, lang: 'AR' | 'FR' = 'FR'): string {
  const num = Number(amount ?? 0);
  const locale = lang === 'AR' ? 'ar-TN' : 'fr-TN';
  return `${new Intl.NumberFormat(locale, {
    minimumFractionDigits: 3,
    maximumFractionDigits: 3,
  }).format(num)} TND`;
}

export function formatDate(date: string | Date, lang: 'AR' | 'FR' = 'FR'): string {
  const d = typeof date === 'string' ? new Date(date) : date;
  const locale = lang === 'AR' ? 'ar-TN' : 'fr-TN';
  return new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).format(d);
}
