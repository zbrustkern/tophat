"use client"

import { ChartValues } from '@/components/ChartValues';

import { Bar, CartesianGrid, XAxis, YAxis, Line, ComposedChart } from "recharts"
import { IncomeChartData } from '@/types/chart';

import {
    ChartConfig,
    ChartContainer,
    ChartTooltip,
    ChartTooltipContent,
    ChartLegend,
    ChartLegendContent,
 } from "@/components/ui/chart"

interface IncomeChartProps {
  chartData: IncomeChartData[];
  secondaryChartData?: IncomeChartData[];
  isThumbnail?: boolean;
}

export function IncomeChart({ chartData, secondaryChartData, isThumbnail = false }: IncomeChartProps) {
    const chartConfig = {
      balance: {
        label: secondaryChartData ? "Starting balance (dashed)" : "Balance",
        color: "hsl(var(--chart-baseline))",
      },
      conservativeIncome: {
        label: "Annual gross income",
        color: "hsl(var(--success))",
      },
      secondaryBalance: {
        label: "What if (solid)",
        color: "hsl(var(--chart-scenario))",
      },
      secondaryConservativeIncome: {
        label: "What-if annual gross income",
        color: "hsl(var(--warning))",
      },
    } satisfies ChartConfig

    const comparisonByYear = new Map(secondaryChartData?.map(point => [point.year, point]));
    const mergedData = chartData.map(primaryPoint => {
      const secondaryPoint = comparisonByYear.get(primaryPoint.year);
      return {
        ...primaryPoint,
        secondaryBalance: secondaryPoint?.balance,
        secondaryConservativeIncome: secondaryPoint?.conservativeIncome
      };
    });

    // For thumbnails, we'll use a subset of the data
    const thumbnailData = isThumbnail ? mergedData.filter((_, index) => index % 5 === 0 || index === mergedData.length - 1) : mergedData;

    const columns = (Object.keys(chartConfig) as (keyof typeof chartConfig)[])
      .filter(key => mergedData.some(point => point[key] != null))
      .map(key => ({ key, label: chartConfig[key].label }));

    return (
      <>
        <ChartContainer config={chartConfig} role="img" aria-label={`Income projection by year in dollars${secondaryChartData ? ', starting point dashed and what if solid' : ''}`} className={isThumbnail ? "h-[100px] w-full" : "h-[250px] w-full sm:h-[340px]"}>
            <ComposedChart data={thumbnailData}>
              <CartesianGrid vertical={false} strokeDasharray="3 3" />
              <XAxis
                dataKey="year"
                tickLine={false}
                tickMargin={10}
                axisLine={false}
                hide={isThumbnail}
              />
              <YAxis width={48}
                yAxisId="left"
                tickFormatter={value => '$' + Number(value).toLocaleString('en-US', { notation: 'compact' })}
                hide={isThumbnail}
              />
              <YAxis width={48}
                yAxisId="right"
                orientation="right"
                tickFormatter={value => '$' + Number(value).toLocaleString('en-US', { notation: 'compact' })}
                hide={isThumbnail}
              />
              {!isThumbnail && (
                <>
                  <ChartTooltip content={<ChartTooltipContent />} />
                  <ChartLegend content={<ChartLegendContent className="flex-wrap gap-x-3 gap-y-1" />} />
                </>
              )}
              <Line isAnimationActive={false}
                type="monotone"
                dataKey="balance"
                strokeDasharray={secondaryChartData ? "6 4" : undefined}
                stroke="var(--color-balance)"
                strokeWidth={2}
                yAxisId="left"
                dot={false}
              />
              {secondaryChartData && (
                <Line isAnimationActive={false}
                  type="monotone"
                  dataKey="secondaryBalance"
                  stroke="var(--color-secondaryBalance)"
                  strokeWidth={3}
                  yAxisId="left"
                  dot={false}
                />
              )}
              {secondaryChartData && (
                <Bar isAnimationActive={false}
                  dataKey="secondaryConservativeIncome"
                  fill="var(--color-secondaryConservativeIncome)"
                  radius={4}
                  yAxisId="right"
                  fillOpacity={0.6}
                />
              )}
              <Bar isAnimationActive={false}
                dataKey="conservativeIncome"
                fill="var(--color-conservativeIncome)"
                radius={4}
                yAxisId="right"
              />
            </ComposedChart>
        </ChartContainer>
        {!isThumbnail && <ChartValues rows={mergedData} columns={columns} period={p => p.year} periodLabel="Year" />}
      </>
    )
}
