"use client"
 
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
        label: "Balance",
        color: "#2563eb",
      },
      conservativeIncome: {
        label: "Annual Gross Retirement Income",
        color: "#60a5fa",
      },
      secondaryBalance: {
        label: "Comparison Balance",
        color: "#93c5fd",
      },
      secondaryConservativeIncome: {
        label: "Comparison Annual Gross Income",
        color: "#bfdbfe",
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

    return (
        <ChartContainer config={chartConfig} className={isThumbnail ? "h-[100px] w-full" : "h-[250px] w-full sm:h-[340px]"}>
            <ComposedChart data={thumbnailData}>
              <CartesianGrid vertical={false} strokeDasharray="3 3" />
              <XAxis
                dataKey="year"
                tickLine={false}
                tickMargin={10}
                axisLine={false}
                hide={isThumbnail}
              />
              <YAxis 
                yAxisId="left" 
                tickFormatter={value => '$' + Number(value).toLocaleString('en-US', { notation: 'compact' })}
                hide={isThumbnail}
              />
              <YAxis 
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
              <Line
                type="monotone" 
                dataKey="balance" 
                stroke="var(--color-balance)"
                strokeWidth={2} 
                yAxisId="left" 
                dot={false}
              />
              {secondaryChartData && (
                <Line
                  type="monotone" 
                  dataKey="secondaryBalance" 
                  stroke="var(--color-secondaryBalance)"
                  strokeWidth={2} 
                  strokeDasharray="5 5"
                  yAxisId="left" 
                  dot={false}
                />
              )}
              {secondaryChartData && (
                <Bar 
                  dataKey="secondaryConservativeIncome" 
                  fill="var(--color-secondaryConservativeIncome)" 
                  radius={4} 
                  yAxisId="right" 
                  fillOpacity={0.6}
                />
              )}
              <Bar 
                dataKey="conservativeIncome" 
                fill="var(--color-conservativeIncome)" 
                radius={4} 
                yAxisId="right" 
              />
            </ComposedChart>
        </ChartContainer>
    )
}