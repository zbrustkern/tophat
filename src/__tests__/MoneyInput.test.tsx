import { useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { annualMoney, MoneyInput, moneyFormatter, moneyText } from '@/components/MoneyInput';

it('formats idle and blurred money without committing rounded values', () => {
  const commit = vi.fn();
  function Fixture() {
    const [value, setValue] = useState(100000 / 12);
    return <MoneyInput aria-label="Money" value={value} onChange={e => { commit(e.target.valueAsNumber); setValue(e.target.valueAsNumber); }} />;
  }
  render(<Fixture />);
  const field = screen.getByLabelText('Money');
  expect(field).toHaveValue(8333.33);
  fireEvent.focus(field);
  fireEvent.blur(field);
  expect(commit).not.toHaveBeenCalled();
  fireEvent.focus(field);
  fireEvent.change(field, { target: { value: '1234567.123456' } });
  expect(field).toHaveValue(1234567.123456);
  fireEvent.blur(field);
  expect(field).toHaveValue(1234567.12);
  expect(commit).toHaveBeenLastCalledWith(1234567.123456);
});

it('keeps blank, zero, negative, unavailable and sub-cent values distinct', () => {
  expect(moneyText('')).toBe('');
  expect(moneyText(0)).toBe('0');
  expect(moneyText(-15.125)).toBe('-15.13');
  expect(moneyText(NaN)).toBe('');
  expect(moneyText(Infinity)).toBe('');
  expect(moneyText(-0.001)).toBe('0');
  expect(moneyFormatter.format(NaN)).toBe('Unavailable');
  expect(moneyFormatter.format(-0.001)).toBe('$0');
  expect(annualMoney('8333.33')).toBe('99999.96');
  expect(annualMoney('0.123456789012345')).toBe('1.481481468148140');
  expect(annualMoney('')).toBe('');
});
