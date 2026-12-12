"use client";

import React, { useEffect, useState } from 'react';
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import { collection, query, orderBy, getDocs } from '@/lib/firebase/firestore';
import { db } from '@/lib/firebase/firestore';
import { useFinanceScope } from '@/contexts/FinanceScope';
import { portfolioHistorySeries, type PortfolioHistoryPoint } from '@/lib/portfolioMarketData';
import type { RebalanceDetails } from '@/types/chart';

interface HistoryTrackerProps {
  planId: string;
  revision?: number;
}

export function HistoryTracker({ planId, revision = 0 }: HistoryTrackerProps) {
  const { scope, isCurrentScope } = useFinanceScope();
  const canRead = scope.kind === 'account' && !!db && !!planId && planId !== 'new';
  const [result, setResult] = useState<{
    scope: typeof scope;
    planId: string;
    data: PortfolioHistoryPoint[];
    error: boolean;
  } | null>(null);
  const current = result?.scope === scope && result.planId === planId ? result : null;

  useEffect(() => {
    if (scope.kind !== 'account' || !db || !canRead || !isCurrentScope()) return;
    const database = db;
    const uid = scope.uid;
    let cancelled = false;
    async function fetchHistory() {
      try {
        const historyRef = collection(database, 'users', uid, 'plans', planId, 'history');
        const q = query(historyRef, orderBy('timestamp', 'asc'));
        const snapshot = await getDocs(q);
        if (cancelled || !isCurrentScope()) return;
        const data = portfolioHistorySeries(snapshot.docs.map(doc => ({
          id: doc.id,
          details: doc.data().details as RebalanceDetails | undefined,
          historySource: doc.data().historySource,
        })));
        setResult({ scope, planId, data, error: false });
      } catch (error) {
        if (cancelled || !isCurrentScope()) return;
        console.error('Failed to fetch history:', error);
        setResult({ scope, planId, data: [], error: true });
      }
    }

    void fetchHistory();
    return () => {
      cancelled = true;
    };
  }, [scope, planId, revision, canRead, isCurrentScope]);

  if (scope.kind === 'demo') return null;

  if (canRead && !current) {
    return (
      <Card className="bg-card/60 backdrop-blur-md border border-deco-gold/20 p-6 animate-pulse">
        <div className="h-6 w-48 bg-slate-800 rounded mb-4"></div>
        <div className="h-64 bg-slate-800/50 rounded"></div>
      </Card>
    );
  }

  const data = current?.data ?? [];
  if (!data.length) {
    return (
      <Card className="bg-card/60 backdrop-blur-md border border-deco-gold/20 p-6">
        <h3 className="text-xs font-display uppercase tracking-widest text-deco-gold mb-1">Portfolio History & Performance Tracking</h3>
        <p className="text-xs text-muted-foreground">
          {current?.error ? 'Could not load your portfolio history.' : 'Save a snapshot or reconstruct an estimate to start your portfolio history.'}
        </p>
      </Card>
    );
  }

  const formatCurrency = (value: number) => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      maximumFractionDigits: 0,
    }).format(value);
  };

  return (
    <Card className="bg-card/60 backdrop-blur-md border border-deco-gold/20 shadow-2xl rounded-sm">
      <CardHeader className="flex flex-col sm:flex-row justify-between sm:items-center gap-2 border-b border-white/10 pb-4">
        <div>
          <CardTitle className="text-xl font-display font-semibold uppercase tracking-widest text-deco-gold">
            Portfolio Value History
          </CardTitle>
        </div>
      </CardHeader>
      <CardContent className="pt-6">
        {data.some(point => point.reconstructed !== undefined) && (
          <p className="mb-3 text-sm text-muted-foreground">Reconstructed estimates apply historical prices to today’s holdings and cash.</p>
        )}
        <div className="h-[400px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart
              data={data}
              margin={{ top: 20, right: 30, left: 20, bottom: 20 }}
            >
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(255, 255, 255, 0.1)" />
              <XAxis 
                dataKey="date" 
                axisLine={false}
                tickLine={false}
                tick={{ fill: '#94A3B8', fontSize: 12 }}
                dy={10}
              />
              <YAxis 
                tickFormatter={(val) => `$${(val / 1000)}k`}
                axisLine={false}
                tickLine={false}
                tick={{ fill: '#94A3B8', fontSize: 12 }}
                width={80}
              />
              <Tooltip 
                formatter={(value: number) => [formatCurrency(value), undefined]}
                labelStyle={{ color: '#C5A059', fontWeight: 'bold', marginBottom: '4px' }}
                contentStyle={{ backgroundColor: '#0F172A', borderRadius: '4px', border: '1px solid rgba(255, 255, 255, 0.2)', color: '#FFFFFF' }}
              />
              <Legend 
                verticalAlign="top" 
                height={36}
                wrapperStyle={{ color: '#FFFFFF' }}
              />
              {data.some(point => point.observed !== undefined) && (
                <Line dataKey="observed" name="Observed snapshot" stroke="#C5A059" strokeWidth={3} connectNulls dot={{ r: 4 }} />
              )}
              {data.some(point => point.reconstructed !== undefined) && (
                <Line dataKey="reconstructed" name="Reconstructed estimate" stroke="#38BDF8" strokeWidth={2} strokeDasharray="5 5" connectNulls dot={{ r: 4 }} />
              )}
              {data.some(point => point.unspecified !== undefined) && (
                <Line dataKey="unspecified" name="Snapshot · source unspecified" stroke="#a78bfa" strokeWidth={2} connectNulls dot={{ r: 4 }} />
              )}
            </LineChart>
          </ResponsiveContainer>
        </div>
      </CardContent>
    </Card>
  );
}
