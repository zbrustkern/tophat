"use client";

import { useState, useMemo, useEffect } from 'react';
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { DEFAULT_POINT_VALUES, EMPTY_CARD_SELECTION, EMPTY_SPEND, SPEND_CATEGORIES, useWalletCalculations } from '@/hooks/useWalletCalculations';
import { MonthlySpend, Valuations, CreditCard, SpendCategory, CARD_DATABASE } from '@/types/optimization';

import { useWalletProfile } from '@/hooks/useWalletProfile';

export default function WalletPage() {
  const { isAccount, profile, isSaving, feedback, saveProfile } = useWalletProfile();
  const [hydrated, setHydrated] = useState(false);

  const [spend, setSpend] = useState<MonthlySpend>(EMPTY_SPEND);
  const [valuations, setValuations] = useState<Valuations>(DEFAULT_POINT_VALUES);

  const [customCards, setCustomCards] = useState<CreditCard[]>([]);
  const ALL_CARDS = useMemo(() => [...CARD_DATABASE, ...customCards], [customCards]);

  const [currentWalletIds, setCurrentWalletIds] = useState<Record<SpendCategory, string>>(EMPTY_CARD_SELECTION);

  const [newCard, setNewCard] = useState<Omit<CreditCard, 'id'>>({
    name: '',
    annualFee: 0,
    currency: 'CashBack',
    multipliers: { groceries: 1, gas: 1, dining: 1, travel: 1, wholesale: 1, other: 1 },
    statusRules: { type: 'NONE' }
  });

  const handleAddCustomCard = () => {
    const name = newCard.name.trim();
    if (!name || customCards.length >= 100) return;
    setCustomCards(cards => [...cards, { ...newCard, name, id: `custom-${crypto.randomUUID()}` }]);
    setNewCard({ ...newCard, name: '' });
  };

  useEffect(() => {
    if (!profile) return;
    if (profile.spend) setSpend({ ...EMPTY_SPEND, ...profile.spend });
    if (profile.valuations) setValuations({ ...DEFAULT_POINT_VALUES, ...profile.valuations });
    if (profile.currentWalletIds) setCurrentWalletIds({ ...EMPTY_CARD_SELECTION, ...profile.currentWalletIds });
    if (profile.customCards) setCustomCards(profile.customCards);
    setHydrated(true);
  }, [profile]);

  const { calculateWallet } = useWalletCalculations(
    spend,
    valuations,
    currentWalletIds,
    customCards
  );

  const results = calculateWallet();

  const formatCurrency = (val: number) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 0, maximumFractionDigits: 2 }).format(val);

  return (
    <div className="container mx-auto p-4 sm:p-6 lg:p-8 space-y-8 mt-16 max-w-6xl">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-foreground">My Wallet</h1>
          <p className="mt-2 text-lg text-muted-foreground">Compare annual rewards and fees across your credit cards.</p>
        </div>
        {isAccount && (
          <Button
            onClick={() => saveProfile({ spend, valuations, currentWalletIds, customCards })}
            disabled={isSaving || !profile || !hydrated}
            className="shrink-0"
          >
            {isSaving ? "Saving..." : "Save Wallet Profile"}
          </Button>
        )}
      </div>

      {feedback && (
        <p role={feedback.failed ? 'alert' : 'status'} className={feedback.failed ? 'text-sm text-error' : 'text-sm text-muted-foreground'}>
          {feedback.message}
        </p>
      )}

      <div className="grid lg:grid-cols-12 gap-8">

        {/* INPUTS COLUMN */}
        <fieldset disabled={isAccount && !hydrated && !feedback?.failed} className="min-w-0 lg:col-span-5 space-y-6">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle>1. Monthly Spend</CardTitle>
              <p className="text-sm text-muted-foreground">What do you spend in a typical month?</p>
              <p id="wallet-spend-unit" className="text-sm text-muted-foreground">US dollars per month.</p>
            </CardHeader>
            <CardContent className="space-y-4 pt-4">
              <div className="grid grid-cols-2 gap-3">
                {SPEND_CATEGORIES.map(cat => (
                  <div key={`edit-${cat}`} className="min-w-0 space-y-2">
                      <Label htmlFor={`wallet-spend-${cat}`} className="w-20 capitalize">{cat}</Label>
                      <Input id={`wallet-spend-${cat}`} type="number" inputMode="decimal" min={0} step="any" aria-describedby="wallet-spend-unit" className="min-h-11 text-base" value={spend[cat]} onChange={e => setSpend({...spend, [cat]: Math.max(0, Number(e.target.value))})} />
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle>2. My Cards</CardTitle>
              <p className="text-sm text-muted-foreground">Assign the best card for each category.</p>
            </CardHeader>
            <CardContent className="space-y-4 pt-4">
              {SPEND_CATEGORIES.map(cat => (
                <div key={cat} className="space-y-1">
                  <div className="flex justify-between">
                    <Label htmlFor={`wallet-card-${cat}`} className="capitalize text-sm font-semibold">{cat} Card</Label>
                  </div>
                  <select
                    id={`wallet-card-${cat}`}
                    className="flex min-h-11 w-full min-w-0 rounded border border-input bg-secondary px-3 py-2 text-base text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                    value={currentWalletIds[cat] || ''}
                    onChange={e => setCurrentWalletIds({...currentWalletIds, [cat]: e.target.value})}
                  >
                    <option value="">No card assigned</option>
                    {ALL_CARDS.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                </div>
              ))}
              <details className="space-y-3 border-t pt-3">
                <summary className="min-h-11 cursor-pointer py-2 text-sm font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">Add a custom card</summary>
                <div className="space-y-2">
                  <Label htmlFor="wallet-custom-name">Custom card name</Label>
                  <Input id="wallet-custom-name" maxLength={100} value={newCard.name} onChange={e => setNewCard({ ...newCard, name: e.target.value })} />
                  <Label htmlFor="wallet-custom-fee">Annual fee ($)</Label>
                  <Input id="wallet-custom-fee" type="number" inputMode="decimal" min={0} step="0.01" value={newCard.annualFee} onChange={e => setNewCard({ ...newCard, annualFee: Math.max(0, Number(e.target.value)) })} />
                  <Label htmlFor="wallet-custom-currency">Reward currency</Label>
                  <select id="wallet-custom-currency" className="block min-h-11 w-full min-w-0 rounded border border-input bg-secondary p-2 text-base text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary" value={newCard.currency} onChange={e => setNewCard({ ...newCard, currency: e.target.value as CreditCard['currency'] })}>
                    <option value="CashBack">Cash back</option>
                    <option value="United Miles">United miles</option>
                    <option value="AA Miles">American miles</option>
                    <option value="UR">Chase Ultimate Rewards</option>
                    <option value="MR">Amex Membership Rewards</option>
                  </select>
                </div>
                <fieldset className="grid grid-cols-2 gap-2">
                  <legend className="mb-2 text-sm">{newCard.currency === 'CashBack' ? 'Cash back (%)' : 'Points per dollar'}</legend>
                  {SPEND_CATEGORIES.map(category => (
                    <div key={category}>
                      <Label htmlFor={`wallet-custom-${category}`} className="capitalize">{category} rewards</Label>
                      <Input id={`wallet-custom-${category}`} type="number" inputMode="decimal" min={0} step="0.01" value={newCard.multipliers[category]} onChange={e => setNewCard({ ...newCard, multipliers: { ...newCard.multipliers, [category]: Math.max(0, Number(e.target.value)) } })} />
                    </div>
                  ))}
                </fieldset>
                <Button type="button" variant="outline" disabled={!newCard.name.trim() || customCards.length >= 100} onClick={handleAddCustomCard}>Add Card</Button>
                {customCards.length >= 100 && <p className="text-sm">This wallet has reached the 100 custom card limit.</p>}
              </details>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle>3. Valuations</CardTitle>
              <p id="wallet-valuation-unit" className="text-sm text-muted-foreground">Cents per point or mile.</p>
            </CardHeader>
            <CardContent className="pt-4 grid grid-cols-1 sm:grid-cols-3 gap-4">
              {([['mileValue', 'Airline Miles'], ['urValue', 'Chase UR'], ['mrValue', 'Amex MR']] as const).map(([field, label]) => (
                <div className="space-y-1" key={field}>
                  <Label htmlFor={`wallet-${field}`} className="text-sm">{label}</Label>
                  <Input id={`wallet-${field}`} type="number" inputMode="decimal" min={0} step="any" aria-describedby="wallet-valuation-unit" className="min-h-11 text-base" value={Number((valuations[field] * 100).toFixed(6))} onChange={e => setValuations({ ...valuations, [field]: Math.max(0, Number(e.target.value)) / 100 })} />
                </div>
              ))}
            </CardContent>
          </Card>
        </fieldset>

        {/* RESULTS COLUMN */}
        <div className="min-w-0 lg:col-span-7 space-y-6">
          <Card>
            <CardHeader className="bg-secondary border-b pb-4">
              <CardTitle className="text-xl">Wallet Optimization Results</CardTitle>
              <p className="text-sm text-muted-foreground">Your total annual yield based on your spend and card assignments.</p>
            </CardHeader>
            <CardContent className="p-4 sm:p-6 space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="p-4 bg-secondary rounded-md text-center">
                  <p className="text-sm text-foreground font-medium mb-1">Gross Annual Rewards</p>
                  <p className="text-2xl sm:text-3xl font-semibold tabular-nums text-foreground">{formatCurrency(results.totalYield)}</p>
                </div>
                <div className="p-4 bg-secondary rounded-md text-center">
                  <p className="text-sm text-muted-foreground font-medium mb-1">Total Annual Fees</p>
                  <p className="text-2xl sm:text-3xl font-semibold tabular-nums text-foreground">{formatCurrency(results.totalFees)}</p>
                </div>
              </div>

              <div className="p-4 sm:p-6 bg-background rounded-md text-center border border-border">
                <p className="text-sm text-muted-foreground font-medium mb-2">Net Value</p>
                <p className="text-sm text-muted-foreground mb-2">Estimated annual rewards after card fees</p>
                <p className="text-2xl sm:text-4xl font-semibold tabular-nums text-foreground">
                  {formatCurrency(results.netValue)}
                </p>
              </div>

              <div>
                <h4 className="font-semibold text-foreground mb-4 border-b pb-2">Yield by Category</h4>
                <div className="space-y-3">
                  {SPEND_CATEGORIES.every(cat => spend[cat] === 0) && <p className="text-sm text-muted-foreground">Enter monthly spending and assign cards to see category rewards.</p>}
                  {(Object.keys(results.categoryBreakdown) as SpendCategory[]).map(cat => {
                    const data = results.categoryBreakdown[cat];
                    if (data.spend === 0) return null;
                    return (
                      <div key={`res-${cat}`} className="flex flex-wrap justify-between items-center gap-3 text-sm p-3 bg-secondary rounded border">
                        <div className="min-w-0">
                          <p className="font-medium capitalize text-foreground">{cat}</p>
                          <p className="text-sm text-muted-foreground break-words">{data.name}</p>
                        </div>
                        <div className="text-right">
                          <p className="font-bold text-foreground">{formatCurrency(data.yield)}/yr</p>
                          <p className="text-sm text-muted-foreground">on {formatCurrency(data.spend)} annual spend</p>
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>

            </CardContent>
          </Card>
        </div>

      </div>
    </div>
  );
}
