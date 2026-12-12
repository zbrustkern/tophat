"use client";

import { useState, useMemo, useEffect } from 'react';
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { DEFAULT_POINT_VALUES, EMPTY_CARD_SELECTION, EMPTY_SPEND, SPEND_CATEGORIES, useWalletCalculations } from '@/hooks/useWalletCalculations';
import { useAirlineOptimization } from '@/hooks/useAirlineOptimization';
import { MonthlySpend, CreditCard, CARD_DATABASE, AIRLINE_TIERS } from '@/types/optimization';

import { useWalletProfile } from '@/hooks/useWalletProfile';
import Link from 'next/link';

export default function AirlineStatusPage() {
  const { isAccount, profile, isSaving, feedback, saveProfile } = useWalletProfile();
  const [hydrated, setHydrated] = useState(false);
  
  const [manualSpend, setManualSpend] = useState<MonthlySpend>(EMPTY_SPEND);
  const [spendSource, setSpendSource] = useState<'manual' | 'wallet' | null>(null);
  const hasSavedWallet = !!profile?.spend;
  const source = hasSavedWallet && spendSource !== 'manual' ? 'wallet' : 'manual';
  const spend = source === 'wallet' ? { ...EMPTY_SPEND, ...profile?.spend } : manualSpend;
  const valuations = source === 'wallet' ? { ...DEFAULT_POINT_VALUES, ...profile?.valuations } : DEFAULT_POINT_VALUES;
  const currentWalletIds = source === 'wallet' ? { ...EMPTY_CARD_SELECTION, ...profile?.currentWalletIds } : EMPTY_CARD_SELECTION;
  const customCards: CreditCard[] = useMemo(() => profile?.customCards ?? [], [profile]);
  const ALL_CARDS = useMemo(() => [...CARD_DATABASE, ...customCards], [customCards]);

  // Airline Status Specific State
  const [targetAirline, setTargetAirline] = useState<'united' | 'american'>('united');
  const [targetCardId, setTargetCardId] = useState<string>('united-club-infinite');
  const [targetTierReq, setTargetTierReq] = useState<number>(8000); // Default to United Gold
  const [organicStatus, setOrganicStatus] = useState({ united: 0, american: 0 });

  useEffect(() => {
    if (!profile) return;
    if (profile.airlineManualSpend) setManualSpend({ ...EMPTY_SPEND, ...profile.airlineManualSpend });
    if (profile.airlineSpendSource === 'manual' || profile.airlineSpendSource === 'wallet') setSpendSource(profile.airlineSpendSource);
    const airline = profile.targetAirline === 'american' ? 'american' : 'united';
    const tier = Number(profile.targetTierReq);
    setTargetAirline(airline);
    setTargetTierReq(AIRLINE_TIERS[airline].some(option => option.req === tier) ? tier : AIRLINE_TIERS[airline][1].req);
    const savedCard = ALL_CARDS.find(card => card.id === profile.targetCardId && card.statusRules.airline === airline);
    setTargetCardId(savedCard?.id ?? (airline === 'united' ? 'united-club-infinite' : 'citi-aa-exec'));
    if (profile.organicStatus) setOrganicStatus({ united: profile.organicStatus.united ?? 0, american: profile.organicStatus.american ?? 0 });
    setHydrated(true);
  }, [profile, ALL_CARDS]);

  const { calculateWallet } = useWalletCalculations(spend, valuations, currentWalletIds, customCards);
  const walletResult = calculateWallet();

  const { calculateAirline } = useAirlineOptimization(
    spend,
    valuations,
    organicStatus,
    targetAirline,
    targetTierReq,
    walletResult,
    targetCardId,
    customCards
  );

  const results = calculateAirline();
  const pointUnit = targetAirline === 'united' ? 'PQP' : 'LP';
  const annualCost = results.opportunityCost + results.additionalAnnualFee;
  const formatCurrency = (val: number) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(val);

  return (
    <div className="container mx-auto p-4 sm:p-6 lg:p-8 space-y-8 mt-16 max-w-7xl">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-foreground">Airline Status Optimizer</h1>
          <p className="mt-2 text-lg text-muted-foreground">See which tiers your spending can reach and what changing cards would cost.</p>
        </div>
        {isAccount && (
          <Button
            onClick={() => saveProfile({ targetCardId, targetTierReq, targetAirline, organicStatus, airlineSpendSource: source, airlineManualSpend: manualSpend })}
            disabled={isSaving || !profile || !hydrated}
            className="bg-slate-900 text-white shrink-0"
          >
            {isSaving ? "Saving..." : "Save Airline Targets"}
          </Button>
        )}
      </div>

      {feedback && (
        <p role={feedback.failed ? 'alert' : 'status'} className={feedback.failed ? 'text-sm text-rose-300' : 'text-sm text-muted-foreground'}>
          {feedback.message}
        </p>
      )}

      <div className="grid lg:grid-cols-12 gap-8">
        
        {/* INPUTS COLUMN */}
        <fieldset disabled={isAccount && !hydrated && !feedback?.failed} className="min-w-0 lg:col-span-4 space-y-6">
          <Card className="border-t-4 border-t-purple-500">
            <CardHeader className="pb-2">
              <CardTitle>The Goal</CardTitle>
              <p className="text-xs text-slate-500">What airline status are you trying to hit?</p>
            </CardHeader>
            <CardContent className="space-y-4 pt-4">
              <div className="space-y-2">
                <Label>Target Airline</Label>
                <div className="flex gap-2">
                  <Button 
                    variant={targetAirline === 'united' ? 'default' : 'outline'}
                    onClick={() => {
                      setTargetAirline('united');
                      setTargetCardId('united-club-infinite');
                      setTargetTierReq(8000);
                    }}
                    className="flex-1"
                  >United</Button>
                  <Button 
                    variant={targetAirline === 'american' ? 'default' : 'outline'}
                    onClick={() => {
                      setTargetAirline('american');
                      setTargetCardId('citi-aa-exec');
                      setTargetTierReq(75000);
                    }}
                    className="flex-1"
                  >American</Button>
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="airline-target-tier">Target Tier</Label>
                <select 
                  id="airline-target-tier"
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
                  value={targetTierReq}
                  onChange={e => setTargetTierReq(Number(e.target.value))}
                >
                  {AIRLINE_TIERS[targetAirline].map(t => (
                    <option key={t.name} value={t.req}>{t.name} ({targetAirline === 'united' ? t.req + ' PQP' : t.req.toLocaleString() + ' LP'})</option>
                  ))}
                </select>
              </div>

              <div className="space-y-2">
                <div className="flex justify-between items-center">
                  <Label htmlFor="airline-flying-points">Expected {pointUnit} from flying</Label>
                  <span className="text-xs text-slate-400">Exclude card spend</span>
                </div>
                <Input 
                  id="airline-flying-points"
                  type="number" 
                  min={0}
                  value={organicStatus[targetAirline]} 
                  onChange={e => setOrganicStatus({...organicStatus, [targetAirline]: Math.max(0, Number(e.target.value))})}
                />
              </div>

              <div className="space-y-2 pt-4 border-t">
                <Label htmlFor="airline-target-card">Co-Branded Card to Evaluate</Label>
                <select 
                  id="airline-target-card"
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
                  value={targetCardId}
                  onChange={e => setTargetCardId(e.target.value)}
                >
                  {ALL_CARDS.filter(c => c.statusRules.airline === targetAirline).map(c => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </div>
            </CardContent>
          </Card>
          
          <Card className="border-t-4 border-t-slate-500 bg-slate-50">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm text-slate-900">Monthly Spend</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-slate-900">
              {hasSavedWallet && (
                <div className="space-y-1">
                  <Label htmlFor="airline-spend-source">Spend source</Label>
                  <select id="airline-spend-source" className="block w-full rounded-md border bg-white p-2 text-sm" value={source} onChange={e => setSpendSource(e.target.value as 'manual' | 'wallet')}>
                    <option value="wallet">Saved Wallet</option>
                    <option value="manual">Manual estimate</option>
                  </select>
                </div>
              )}
              {source === 'wallet' ? (
                <Link href="/wallet" className="text-sm text-blue-700 hover:underline">Edit Wallet Profile</Link>
              ) : (
                <>
                  <p className="text-xs text-slate-600">Enter your own spend. This estimate starts with no existing cards and values miles at {DEFAULT_POINT_VALUES.mileValue * 100}¢ each.</p>
                  <div className="grid grid-cols-2 gap-2">
                    {SPEND_CATEGORIES.map(category => (
                      <div key={category}>
                        <Label htmlFor={`airline-spend-${category}`} className="capitalize">{category}</Label>
                        <Input id={`airline-spend-${category}`} type="number" min={0} className="bg-white" value={manualSpend[category]} onChange={e => {
                          setSpendSource('manual');
                          setManualSpend({ ...manualSpend, [category]: Math.max(0, Number(e.target.value)) });
                        }} />
                      </div>
                    ))}
                  </div>
                </>
              )}
            </CardContent>
          </Card>
        </fieldset>

        {/* RESULTS COLUMN */}
        <div className="lg:col-span-8 space-y-6">
          <Card className="border-2 shadow-md">
            <CardHeader className="bg-slate-50 border-b pb-4">
              <CardTitle className="text-xl text-slate-900">Opportunity Cost Analysis</CardTitle>
              <p className="text-sm text-slate-600">Compares whole-category spending shifts using your flying points and the card’s spend-based earning rate and cap.</p>
            </CardHeader>
            <CardContent className="p-6 space-y-8">
              
              {/* Top Level Summary */}
              <div className="grid md:grid-cols-2 gap-6">
                <div className="p-6 bg-slate-50 rounded-xl border">
                  <h3 className="text-sm font-bold text-slate-500 uppercase tracking-wider mb-4">Current Trajectory</h3>
                  <div className="space-y-4">
                    <div>
                      <p className="text-2xl font-bold text-slate-900">{results.baselineTier || 'No Status'}</p>
                      <p className="text-sm text-slate-500">{results.baselinePoints.toLocaleString()} {targetAirline === 'united' ? 'PQP' : 'LP'}</p>
                    </div>
                    <div>
                      <p className="text-xl font-bold text-green-700">{formatCurrency(results.baselineYield)}</p>
                      <p className="text-sm text-slate-600">Current Annual Rewards</p>
                    </div>
                  </div>
                </div>

                <div className="p-6 bg-purple-50 rounded-xl border border-purple-100">
                  <h3 className="text-sm font-bold text-purple-700 uppercase tracking-wider mb-4">Modeled Status</h3>
                  <div className="space-y-4">
                    <div>
                      <p className="text-2xl font-bold text-purple-900">{results.newTier || 'No Status'}</p>
                      <p className="text-sm text-purple-600">{results.newPoints.toLocaleString()} {targetAirline === 'united' ? 'PQP' : 'LP'}</p>
                    </div>
                    <div>
                      <p className="text-xl font-bold text-slate-700">{formatCurrency(results.newYield)}</p>
                      <p className="text-sm text-purple-600">Annual Rewards After Shifts</p>
                    </div>
                  </div>
                </div>
              </div>

              <p role="status" className="text-sm font-medium">
                {results.statusGap > 0
                  ? `Target is out of reach with these inputs. The best modeled result is ${results.statusGap.toLocaleString('en-US')} ${pointUnit} short.`
                  : results.shifts.length > 0 ? 'The modeled shifts reach your target.' : 'You already meet the target with your current inputs.'}
              </p>

              <div className="p-6 rounded-xl text-center border-2 border-red-100 bg-red-50/50 shadow-inner">
                <p className="text-sm text-red-800 font-bold tracking-wide uppercase mb-2">{annualCost < 0 ? 'Annual Value Gain' : 'Annual Opportunity Cost'}</p>
                <div className="flex flex-col items-center justify-center">
                  <p className="text-5xl font-black text-red-600">
                    {formatCurrency(Math.abs(annualCost))}
                  </p>
                  <p className="text-sm text-red-800 mt-2 max-w-md">
                    Annual rewards change {formatCurrency(results.newYield - results.baselineYield)} · Additional card fee {formatCurrency(results.additionalAnnualFee)}
                  </p>
                </div>
              </div>

              {/* Action Plan */}
              {results.shifts.length > 0 && (
                <div>
                  <h4 className="font-semibold mb-4 border-b pb-2">{results.statusGap > 0 ? 'Shifts for the Best Modeled Result' : 'Spend Shifts That Reach the Target'}</h4>
                  <div className="space-y-3">
                    {results.shifts.map(shift => (
                      <div key={shift.category} className="flex justify-between items-center text-sm p-3 bg-slate-50 rounded border">
                        <div>
                          <p className="font-medium capitalize text-slate-900">Shift {shift.category} Spend</p>
                        </div>
                        <div className="text-right">
                          <p className="font-bold text-purple-700">{formatCurrency(shift.amountShifted)}</p>
                          <p className="text-xs text-slate-500">to Co-Branded Card</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

            </CardContent>
          </Card>
        </div>

      </div>
    </div>
  );
}
