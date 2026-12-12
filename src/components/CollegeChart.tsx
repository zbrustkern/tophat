"use client";

import { CartesianGrid, ComposedChart, Line, ReferenceDot, XAxis, YAxis, Tooltip } from 'recharts';
import { ChartValues } from '@/components/ChartValues';
import { ChartContainer } from '@/components/ui/chart';
import type { CollegeChartData } from '@/types/chart';

const dollars = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 0, maximumFractionDigits: 2 });
const compact = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', notation: 'compact', maximumFractionDigits: 1 });
const gold = 'hsl(var(--chart-scenario))';
const blue = 'hsl(var(--chart-baseline))';

export function CollegeChart({ chartData, startingData, isThumbnail = false }: {
  chartData: CollegeChartData[];
  startingData?: CollegeChartData[];
  isThumbnail?: boolean;
}) {
  if (!chartData.length) return null;
  const data = chartData.map((row, i) => ({ ...row, startingBalance: startingData?.[i]?.balance }));
  const end = data[data.length - 1];
  return (
    <figure className="w-full min-w-0">
      <ChartContainer config={{ balance: { label: 'Balance at enrollment', color: gold } }}
        role="img" aria-label={`Projected education savings from age ${data[0].age} to age ${end.age}. Enrollment balance ${dollars.format(end.balance)}.`}
        className={isThumbnail ? 'h-[90px] w-full' : 'h-[235px] w-full sm:h-[265px]'}>
        <ComposedChart data={data} margin={{ left: 0, right: 12, top: 12, bottom: 0 }}>
          {!isThumbnail && <CartesianGrid vertical={false} stroke="hsl(var(--border))" strokeDasharray="3 5" />}
          <XAxis dataKey="age" hide={isThumbnail} axisLine={false} tickLine={false} minTickGap={20}
            tickFormatter={v => `Age ${Number(Number(v).toFixed(2))}`} tickMargin={8} />
          <YAxis hide={isThumbnail} width={58} axisLine={false} tickLine={false} tickFormatter={v => compact.format(v)} />
          {!isThumbnail && <Tooltip labelFormatter={v => `Age ${v}`} formatter={v => dollars.format(Number(v))}
            contentStyle={{ background: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', color: 'hsl(var(--foreground))' }} />}
          {startingData && <Line dataKey="startingBalance" name="Starting point" stroke={blue} strokeWidth={2}
            strokeDasharray="6 4" dot={false} isAnimationActive={false} />}
          <Line dataKey="balance" name={startingData ? 'What if' : 'Balance'} stroke={gold} strokeWidth={3}
            dot={false} isAnimationActive={false} />
          <ReferenceDot x={end.age} y={end.balance} r={isThumbnail ? 3 : 5} fill={gold} stroke="hsl(var(--background))" />
        </ComposedChart>
      </ChartContainer>
      {!isThumbnail && startingData && <figcaption className="flex flex-wrap justify-center gap-5 text-xs text-muted-foreground">
        <span className="flex items-center gap-2"><i className="w-6 border-t-2 border-dashed" style={{ borderColor: blue }} />Starting point</span>
        <span className="flex items-center gap-2"><i className="w-6 border-t-2" style={{ borderColor: gold }} />What if</span>
      </figcaption>}
      {!isThumbnail && <ChartValues rows={data} period={p => p.date ?? p.age} periodLabel="Date"
        columns={startingData ? [{ key: 'startingBalance', label: 'Starting point' }, { key: 'balance', label: 'What if' }]
          : [{ key: 'balance', label: 'Balance' }]} />}
    </figure>
  );
}
