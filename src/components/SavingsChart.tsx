"use client"

import { ChartValues } from '@/components/ChartValues';

import { LineChart, Line, XAxis, YAxis, CartesianGrid } from 'recharts';

import {
    ChartConfig,
    ChartContainer,
    ChartTooltip,
    ChartTooltipContent,
    ChartLegend,
    ChartLegendContent,
 } from "@/components/ui/chart"

interface SavingsPoint {
    year: number;
    age?: number;
    balance: number;
    targetBalance?: number;
    totalSaved: number;
    projectedIncome: number;
}

interface SavingsChartProps {
  chartData: SavingsPoint[];
  secondaryChartData?: SavingsPoint[];
  isThumbnail?: boolean;
}

export function SavingsChart({ chartData, secondaryChartData, isThumbnail = false }: SavingsChartProps) {
    const chartConfig = {
        balance: {
            label: secondaryChartData ? "Starting balance (dashed)" : "Balance",
            color: "hsl(var(--chart-baseline))",
        },
        totalSaved: {
            label: "Saved",
            color: "hsl(var(--success))",
        },
        projectedIncome: {
            label: "Annual after-tax income",
            color: "hsl(var(--warning))",
        },
        secondaryBalance: {
            label: "What if (solid)",
            color: "hsl(var(--chart-scenario))",
        },
        targetBalance: {
            label: "Target",
            color: "hsl(var(--muted-foreground))",
        },
    } satisfies ChartConfig

    // For thumbnails, we'll use a subset of the data
    const comparisonByYear = new Map(secondaryChartData?.map(point => [point.year, point]));
    const mergedData = chartData.map(point => ({ ...point, secondaryBalance: comparisonByYear.get(point.year)?.balance }));
    const thumbnailData = isThumbnail ? mergedData.filter((_, index) => index % 5 === 0 || index === mergedData.length - 1) : mergedData;

    const columns = (Object.keys(chartConfig) as (keyof typeof chartConfig)[])
      .filter(key => mergedData.some(point => point[key] != null))
      .map(key => ({ key, label: chartConfig[key].label }));

    return (
      <>
        <ChartContainer config={chartConfig} role="img" aria-label={`Savings projection by year in dollars${secondaryChartData ? ', starting point dashed and what if solid' : ''}`} className={isThumbnail ? "h-[100px] w-full" : "h-[250px] w-full sm:h-[340px]"}>
            <LineChart
              data={thumbnailData}
              margin={{
                top: 5,
                right: 8,
                left: 0,
                bottom: 5,
              }}
            >
              <CartesianGrid vertical={false} strokeDasharray="3 3" />
              <XAxis dataKey="year" hide={isThumbnail} />
              <YAxis width={48}
                yAxisId="left"
                tickFormatter={value => '$' + Number(value).toLocaleString('en-US', { notation: 'compact' })}
                hide={isThumbnail}
              />
              {!isThumbnail && (
                <>
                  <ChartTooltip content={<ChartTooltipContent />} />
                  <ChartLegend content={<ChartLegendContent className="flex-wrap gap-x-3 gap-y-1" />} />
                </>
              )}
              <Line dot={false} isAnimationActive={false}
                type="monotone"
                dataKey="balance"
                strokeDasharray={secondaryChartData ? "6 4" : undefined}
                stroke={chartConfig.balance.color}
                strokeWidth={2}
                yAxisId="left"
              />
              {secondaryChartData && <Line dot={false} isAnimationActive={false}
                type="monotone"
                dataKey="secondaryBalance"
                stroke={chartConfig.secondaryBalance.color}
                strokeWidth={3}
                yAxisId="left"
              />}
              <Line dot={false} isAnimationActive={false}
                type="monotone"
                dataKey="totalSaved"
                stroke={chartConfig.totalSaved.color}
                yAxisId="left"
              />
              {chartData[0]?.age !== undefined && <Line dot={false} isAnimationActive={false}
                type="monotone"
                dataKey="projectedIncome"
                stroke={chartConfig.projectedIncome.color}
                yAxisId="left"
              />}
              <Line dot={false} isAnimationActive={false}
                type="monotone"
                dataKey="targetBalance"
                stroke={chartConfig.targetBalance.color}
                strokeDasharray="2 4"
                yAxisId="left"
              />
            </LineChart>
        </ChartContainer>
        {!isThumbnail && <ChartValues rows={mergedData} columns={columns} period={p => p.year} periodLabel="Year" />}
      </>
    );
}
