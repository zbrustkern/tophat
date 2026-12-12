import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LiveOptionsScanner } from '@/components/LiveOptionsScanner';

const { fetchOptions, callable } = vi.hoisted(() => ({ fetchOptions: vi.fn(), callable: vi.fn() }));
vi.mock('firebase/functions', () => ({ getFunctions: () => ({}), httpsCallable: callable }));

const quote = (overrides: Record<string, unknown> = {}) => ({
  contractSymbol: 'SPY270115P00090000', strike: 90, bid: 1.25, lastPrice: 80,
  inTheMoney: false, ...overrides,
});
const chain = (puts: unknown[] = [quote()], overrides: Record<string, unknown> = {}) => ({ data: {
  success: true, currentPrice: 100,
  expirations: [{ expiration: '2027-01-15', puts }], ...overrides,
} });
const scan = () => fireEvent.click(screen.getByRole('button', { name: 'Scan options' }));
const changeBudget = (value: string) => fireEvent.change(screen.getByLabelText('Hypothetical budget ($)'), { target: { value } });
const changeTicker = (value: string) => fireEvent.change(screen.getByLabelText('Target ticker'), { target: { value } });
function deferred() {
  let resolve!: (value: unknown) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-12T18:00:00Z'));
  fetchOptions.mockReset();
  callable.mockReset().mockReturnValue(fetchOptions);
});
afterEach(() => { cleanup(); vi.useRealTimers(); });

describe('independent options research', () => {
  it('accepts no props, preserves the callable contract and lists every eligible quote in provider order', async () => {
    fetchOptions.mockResolvedValue(chain([], { expirations: [
      { expiration: '2027-01-15', puts: [quote({ contractSymbol: 'LOWER', strike: 80, bid: 0.01 }), quote(), quote({ contractSymbol: 'OVER-BUDGET', strike: 95 })] },
      { expiration: '2027-02-19', puts: [quote({ contractSymbol: 'LATER', strike: 85, ask: 1.5 })] },
    ] }));
    const { container } = render(<LiveOptionsScanner />);
    changeTicker(' spy ');
    changeBudget('9000');
    scan();
    expect(callable).toHaveBeenCalledWith({}, 'fetch_option_chain');
    expect(fetchOptions).toHaveBeenCalledWith({ symbol: 'SPY' });
    const table = await screen.findByRole('table');
    expect(within(table).getAllByRole('rowheader').map(cell => cell.textContent))
      .toEqual(['LOWER', 'SPY270115P00090000', 'LATER']);
    expect(within(table).getAllByText('$1.25')).toHaveLength(2);
    expect(within(table).getByText('$9,000.00')).toBeInTheDocument();
    expect(within(within(table).getAllByRole('row')[2]).getAllByRole('cell')[2]).toHaveTextContent('$1.25');
    expect(screen.getByRole('status')).toHaveTextContent('3 eligible put quotes for SPY');
    expect(container).not.toHaveTextContent(/annualized|recommended trade|sell to open|instantly collect|in reserve/i);
    expect(screen.getByText(/market timestamps and execution prices are unverified/)).toBeInTheDocument();
    expect(screen.getByText(/never replaced by last prices/)).toBeInTheDocument();
  });

  it.each([
    ['missing bid', { bid: undefined }], ['null bid', { bid: null }], ['zero bid', { bid: 0 }],
    ['negative bid', { bid: -1 }], ['NaN bid', { bid: NaN }], ['infinite bid', { bid: Infinity }],
    ['string bid', { bid: '2' }], ['bid exceeding strike', { bid: 91 }],
    ['missing strike', { strike: undefined }], ['zero strike', { strike: 0 }], ['negative strike', { strike: -1 }],
    ['infinite strike', { strike: Infinity }], ['NaN strike', { strike: NaN }], ['string strike', { strike: '90' }],
    ['at-the-money strike with false flag', { strike: 100 }], ['in-the-money strike with false flag', { strike: 101 }],
    ['inconsistent moneyness flag', { inTheMoney: true }], ['missing moneyness flag', { inTheMoney: undefined }],
    ['string moneyness flag', { inTheMoney: 'false' }], ['missing contract', { contractSymbol: undefined }],
    ['empty contract', { contractSymbol: ' ' }], ['crossed quote', { ask: 1 }],
    ['invalid ask', { ask: NaN }], ['null ask', { ask: null }], ['zero ask', { ask: 0 }],
    ['nonstandard size', { contractSize: 'MINI' }],
  ])('excludes %s without substituting last price', async (_name, invalid) => {
    fetchOptions.mockResolvedValue(chain([quote(invalid)]));
    render(<LiveOptionsScanner />);
    scan();
    expect(await screen.findByText(/No eligible put quotes/)).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  it.each([undefined, null, 0, -1, NaN, Infinity, '100'])('requires a finite positive underlying price (%s)', async currentPrice => {
    fetchOptions.mockResolvedValue(chain(undefined, { currentPrice }));
    render(<LiveOptionsScanner />);
    scan();
    expect(await screen.findByRole('alert')).toHaveTextContent('Underlying price unavailable');
    expect(screen.queryByText(/Quoted price for/)).not.toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  it('excludes invalid, expired, current-day and rolled-over dates, malformed rows and groups', async () => {
    const expirations = [null, {}, { expiration: '2027-01-15', puts: {} },
      ...[undefined, 'invalid', '2026-12-11', '2026-12-12', '2027-02-30', '2027-13-01', '2027-1-15', '2027-01-15T12:00:00Z']
        .map(expiration => ({ expiration, puts: [quote()] })),
      { expiration: '2027-01-15', puts: [null, false, 'bad', {}, quote({ contractSymbol: 'VALID' })] },
    ];
    fetchOptions.mockResolvedValue(chain([], { expirations }));
    render(<LiveOptionsScanner />);
    scan();
    expect(within(await screen.findByRole('table')).getAllByRole('rowheader').map(cell => cell.textContent)).toEqual(['VALID']);
  });

  it('excludes ambiguous duplicate contracts and overflowing collateral', async () => {
    fetchOptions.mockResolvedValue(chain([
      quote(), quote({ bid: 2 }), quote({ contractSymbol: 'OVERFLOW', strike: 1e307 }),
    ], { currentPrice: 1e308 }));
    render(<LiveOptionsScanner />);
    changeBudget('1e308');
    scan();
    expect(await screen.findByText(/No eligible put quotes/)).toBeInTheDocument();
  });

  it.each(['', '0', '-1', '1e309'])('disables requests for invalid budget %s and associates help with the field', value => {
    render(<LiveOptionsScanner />);
    changeBudget(value);
    const field = screen.getByLabelText('Hypothetical budget ($)');
    expect(field).toHaveAttribute('aria-invalid', 'true');
    expect(field).toHaveAccessibleDescription('Enter a finite budget greater than $0.');
    expect(screen.getByRole('button', { name: 'Scan options' })).toBeDisabled();
    scan();
    expect(fetchOptions).not.toHaveBeenCalled();
  });

  it.each(['', ' ', 'SP Y', '$SPY'])('disables requests for invalid ticker %s', value => {
    render(<LiveOptionsScanner />);
    changeTicker(value);
    expect(screen.getByLabelText('Target ticker')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByRole('button', { name: 'Scan options' })).toBeDisabled();
    expect(fetchOptions).not.toHaveBeenCalled();
  });

  it('clears results on budget edits and prevents them returning after a round-trip ticker edit', async () => {
    fetchOptions.mockResolvedValue(chain());
    render(<LiveOptionsScanner />);
    scan();
    await screen.findByRole('table');
    changeBudget('8999.99');
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    scan();
    expect(await screen.findByText(/No eligible put quotes/)).toBeInTheDocument();
    changeBudget('9000');
    scan();
    await screen.findByRole('table');
    changeTicker('QQQ');
    changeTicker('SPY');
    expect(screen.queryByText(/Quoted price for/)).not.toBeInTheDocument();
  });

  it.each([
    null, { success: false, message: 'Provider unavailable' }, { success: true },
    { success: 'true', expirations: [] }, { success: true, expirations: {} },
    { success: true, currentPrice: 100, expirations: [], symbol: 'QQQ' },
  ])('clears a previous success when a response is invalid (%j)', async data => {
    fetchOptions.mockResolvedValueOnce(chain()).mockResolvedValueOnce({ data });
    render(<LiveOptionsScanner />);
    scan();
    await screen.findByRole('table');
    scan();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(screen.queryByText(/Quoted price for/)).not.toBeInTheDocument();
  });

  it('clears failures on edits and supports a retry with unchanged inputs', async () => {
    fetchOptions.mockRejectedValueOnce(new Error('Offline')).mockResolvedValueOnce(chain());
    render(<LiveOptionsScanner />);
    scan();
    expect(await screen.findByRole('alert')).toHaveTextContent('Offline');
    changeBudget('9000');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    scan();
    expect(await screen.findByRole('table')).toBeInTheDocument();
    expect(screen.getByLabelText('Hypothetical budget ($)')).toHaveValue(9000);
  });

  it.each(['ticker', 'budget'])('ignores an old response after a %s edit, even when the input is restored', async field => {
    const old = deferred();
    fetchOptions.mockReturnValueOnce(old.promise);
    render(<LiveOptionsScanner />);
    scan();
    expect(screen.getByRole('button', { name: 'Scanning…' })).toBeDisabled();
    if (field === 'ticker') { changeTicker('QQQ'); changeTicker('SPY'); }
    else { changeBudget('8000'); changeBudget('10000'); }
    await act(async () => old.resolve(chain()));
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Scan options' })).toBeEnabled();
  });

  it.each(['resolve', 'reject'] as const)('keeps a newer request pending when an obsolete request settles (%s)', async settle => {
    const old = deferred();
    const current = deferred();
    fetchOptions.mockReturnValueOnce(old.promise).mockReturnValueOnce(current.promise);
    render(<LiveOptionsScanner />);
    scan();
    changeTicker('QQQ');
    scan();
    await act(async () => settle === 'resolve' ? old.resolve(chain()) : old.reject(new Error('Old failure')));
    expect(screen.getByRole('button', { name: 'Scanning…' })).toBeDisabled();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    await act(async () => current.resolve(chain([quote({ contractSymbol: 'QQQ-QUOTE' })])));
    expect(screen.getByText(/Quoted price for QQQ/)).toBeInTheDocument();
    expect(screen.getByRole('rowheader', { name: 'QQQ-QUOTE' })).toBeInTheDocument();
  });

  it('does not overwrite newer successful results with an older response', async () => {
    const old = deferred();
    fetchOptions.mockReturnValueOnce(old.promise).mockResolvedValueOnce(chain([quote({ contractSymbol: 'NEW' })]));
    render(<LiveOptionsScanner />);
    scan();
    changeBudget('9000');
    scan();
    await screen.findByRole('table');
    await act(async () => old.resolve(chain()));
    expect(screen.getByRole('rowheader', { name: 'NEW' })).toBeInTheDocument();
    expect(screen.queryByText('SPY270115P00090000')).not.toBeInTheDocument();
  });

  it('invalidates a pending scan when unmounted', async () => {
    const pending = deferred();
    fetchOptions.mockReturnValueOnce(pending.promise);
    const view = render(<LiveOptionsScanner />);
    scan();
    view.unmount();
    await act(async () => pending.resolve(chain()));
    render(<LiveOptionsScanner />);
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Scan options' })).toBeEnabled();
  });
});
