import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { SaleCostIllustration } from '@/components/SaleCostIllustration';

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

function open() {
  const summary = screen.getByText('Hypothetical sale costs');
  fireEvent.click(summary);
  return summary.closest('details')!;
}
function enter(label: RegExp, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}
function complete(holding = 'short') {
  enter(/Holding classification/, holding);
  enter(/Hypothetical sale amount/, '500');
  enter(/Cost basis/, '300');
  enter(/tax rate/, '20');
  enter(/Assumed sale fees/, '5');
}
function amount(label: string, expected: string) {
  const row = screen.getByText(label).parentElement!;
  expect(within(row).getByRole('definition')).toHaveTextContent(expected);
}

it('starts collapsed with blank assumptions and unknown costs, then calculates from dollars', () => {
  render(<SaleCostIllustration taxType="taxable" invested={1000}/>);
  expect(screen.getByText('Hypothetical sale costs').closest('details')).not.toHaveAttribute('open');
  expect(open()).toHaveAttribute('open');
  expect(screen.getByRole('status')).toHaveTextContent('Sale costs unknown');
  expect(screen.getByLabelText(/tax rate/)).toBeDisabled();
  expect(screen.getByRole('combobox')).toHaveValue('');
  for (const input of screen.getAllByRole('textbox')) expect(input).toHaveValue('');
  complete();
  expect(screen.getByRole('status')).toHaveTextContent('Estimated sale costs · $45.00');
  amount('Gain / loss before fees', '$200.00');
  amount('Estimated tax', '$40.00');
  amount('Assumed fees', '$5.00');
  amount('Sale proceeds after estimated costs', '$455.00');
});

it.each(['preTax', 'postTax', 'crypto', '529', undefined] as const)('withholds the illustration for %s accounts', taxType => {
  render(<SaleCostIllustration taxType={taxType} invested={1000}/>);
  open();
  expect(screen.getByText(/available only for an account marked taxable/)).toBeVisible();
  expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  expect(screen.queryByText(/Estimated sale costs ·/)).not.toBeInTheDocument();
});

it.each([/Hypothetical sale amount/, /Cost basis/, /tax rate/, /Assumed sale fees/])('requires explicit entry for %s, including zero', label => {
  render(<SaleCostIllustration taxType="taxable" invested={1000}/>);
  open(); complete(); enter(label, '');
  expect(screen.getByRole('status')).toHaveTextContent('Sale costs unknown');
  expect(screen.getByLabelText(label)).toHaveAttribute('aria-invalid', 'true');
});

it('requires a corresponding rate after every classification change', () => {
  render(<SaleCostIllustration taxType="taxable" invested={1000}/>);
  open(); complete();
  enter(/Holding classification/, 'long');
  expect(screen.getByLabelText('Assumed long-term tax rate (%)')).toHaveValue('');
  expect(screen.getByRole('status')).toHaveTextContent('Sale costs unknown');
  enter(/tax rate/, '10');
  expect(screen.getByRole('status')).toHaveTextContent('Estimated sale costs · $25.00');
  enter(/Holding classification/, '');
  expect(screen.getByRole('status')).toHaveTextContent('Sale costs unknown');
});

it.each([
  [/Hypothetical sale amount/, '1000.01'], [/Hypothetical sale amount/, '-1'],
  [/Cost basis/, '-1'], [/Cost basis/, 'Infinity'], [/Cost basis/, '1e309'],
  [/Cost basis/, '9007199254740992'], [/Cost basis/, '0x10'],
  [/tax rate/, '-1'], [/tax rate/, '100.01'],
  [/Assumed sale fees/, '-1'], [/Assumed sale fees/, '500.01'],
  [/Hypothetical sale amount/, '.'], [/Cost basis/, ' '],
] as const)('withholds stale results for invalid %s = %s and preserves the draft', (label, value) => {
  render(<SaleCostIllustration taxType="taxable" invested={1000}/>);
  open(); complete(); enter(label, value);
  const input = screen.getByLabelText(label);
  expect(input).toHaveValue(value);
  expect(input).toHaveAttribute('aria-invalid', 'true');
  expect(input).toHaveAccessibleDescription();
  expect(screen.getByRole('status')).toHaveTextContent('Sale costs unknown');
  expect(screen.queryByText('Estimated tax')).not.toBeInTheDocument();
});

it('accepts boundary values and never infers benefits from losses or fees', () => {
  render(<SaleCostIllustration taxType="taxable" invested={500}/>);
  open(); complete('long');
  enter(/Cost basis/, '800');
  amount('Gain / loss before fees', '-$300.00');
  amount('Estimated tax', '$0.00');
  expect(screen.getByRole('status')).toHaveTextContent('Estimated sale costs · $5.00');
  enter(/Cost basis/, '0'); enter(/tax rate/, '100'); enter(/Assumed sale fees/, '500');
  amount('Estimated tax', '$500.00');
  amount('Sale proceeds after estimated costs', '-$500.00');
  enter(/Hypothetical sale amount/, '0'); enter(/Assumed sale fees/, '0'); enter(/tax rate/, '0');
  expect(screen.getByRole('status')).toHaveTextContent('Estimated sale costs · $0.00');
  expect(screen.getByRole('status')).not.toHaveTextContent('-$0.00');
});

it.each([NaN, Infinity, -1, 499])('withholds results when invested dollars change to %s', invested => {
  const view = render(<SaleCostIllustration taxType="taxable" invested={1000}/>);
  open(); complete();
  view.rerender(<SaleCostIllustration taxType="taxable" invested={invested}/>);
  expect(screen.getByRole('status')).toHaveTextContent('Sale costs unknown');
});

it('keeps edits local, resets, and discards them on unmount or account tax-type change', () => {
  const storage = vi.spyOn(Storage.prototype, 'setItem');
  const fetch = vi.spyOn(globalThis, 'fetch');
  const view = render(<SaleCostIllustration taxType="taxable" invested={1000}/>);
  open(); complete();
  fireEvent.click(screen.getByRole('button', { name: 'Reset illustration' }));
  expect(screen.getByRole('status')).toHaveTextContent('Sale costs unknown');
  for (const input of screen.getAllByRole('textbox')) expect(input).toHaveValue('');
  complete();
  view.rerender(<SaleCostIllustration taxType="preTax" invested={1000}/>);
  expect(screen.queryByText(/Estimated sale costs ·/)).not.toBeInTheDocument();
  view.rerender(<SaleCostIllustration taxType="taxable" invested={1000}/>);
  open();
  expect(screen.getByLabelText(/Hypothetical sale amount/)).toHaveValue('');
  complete(); view.unmount();
  render(<SaleCostIllustration taxType="taxable" invested={1000}/>);
  open();
  expect(screen.getByRole('status')).toHaveTextContent('Sale costs unknown');
  expect(storage).not.toHaveBeenCalled();
  expect(fetch).not.toHaveBeenCalled();
});
