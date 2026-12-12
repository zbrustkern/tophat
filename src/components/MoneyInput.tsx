'use client';

import { useEffect, useRef, useState, type ComponentProps } from 'react';
import { Input } from '@/components/ui/input';

const usd = new Intl.NumberFormat('en-US', {
  style: 'currency', currency: 'USD', minimumFractionDigits: 0, maximumFractionDigits: 2,
});
export const moneyFormatter = {
  format(value: number) {
    if (!Number.isFinite(value)) return 'Unavailable';
    const text = usd.format(value);
    return text === '-$0' ? '$0' : text;
  },
};
const editableMoney = new Intl.NumberFormat('en-US', {
  useGrouping: false, maximumFractionDigits: 2,
});
export function moneyText(value: number | string | undefined) {
  if (value === '' || value === undefined || !Number.isFinite(Number(value))) return '';
  const rounded = editableMoney.format(Number(value));
  return rounded === '-0' ? '0' : rounded;
}

/** Multiply typed decimal money without introducing a binary rounding tail. */
export function annualMoney(text: string) {
  if (!text.trim()) return '';
  const match = /^(-?)(\d+)(?:\.(\d*))?$/.exec(text);
  if (!match) return String(Number(text) * 12);
  const fraction = match[3] ?? '';
  const digits = (BigInt(match[2] + fraction) * BigInt(12)).toString().padStart(fraction.length + 1, '0');
  return match[1] + (fraction.length ? digits.slice(0, -fraction.length) + '.' + digits.slice(-fraction.length) : digits);
}

/** Formatting never commits a value. Only a keyboard edit reaches the model. */
export function MoneyInput({ value, onChange, onFocus, onBlur, ...props }: Omit<ComponentProps<typeof Input>, 'value'> & {
  value: number | string | undefined;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const focused = useRef(false);
  const edited = useRef<number | null>(null);
  useEffect(() => {
    const sameEdit = edited.current !== null && (Object.is(edited.current, Number(value)) ||
      Math.abs(edited.current - Number(value)) <= Number.EPSILON * Math.max(1, Math.abs(Number(value))) * 4);
    if (!focused.current || (edited.current !== null && !sameEdit)) setDraft(null);
  }, [value]);
  return <Input {...props} type="number" inputMode="decimal" step="any"
    value={draft ?? moneyText(value)}
    onFocus={event => { focused.current = true; edited.current = null; setDraft(event.target.value); onFocus?.(event); }}
    onChange={event => { edited.current = event.target.valueAsNumber; setDraft(event.target.value); onChange?.(event); }}
    onBlur={event => { focused.current = false; setDraft(null); onBlur?.(event); }} />;
}
