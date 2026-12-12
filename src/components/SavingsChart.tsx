"use client"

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
            label: "Balance",
            color: "#2563eb",
        },
        totalSaved: {
            label: "Saved",
            color: "#60a5fa",
        },
        projectedIncome: {
            label: "Annual After-Tax Retirement Income",
            color: "#ffc658",
        },
        secondaryBalance: {
            label: "What-If Balance",
            color: "#d4af37",
        },
        targetBalance: {
            label: "Target",
            color: "#94a3b8",
        },
    } satisfies ChartConfig

    // For thumbnails, we'll use a subset of the data
    const comparisonByYear = new Map(secondaryChartData?.map(point => [point.year, point]));
    const mergedData = chartData.map(point => ({ ...point, secondaryBalance: comparisonByYear.get(point.year)?.balance }));
    const thumbnailData = isThumbnail ? mergedData.filter((_, index) => index % 5 === 0 || index === mergedData.length - 1) : mergedData;

    return (
        <ChartContainer config={chartConfig} className={isThumbnail ? "h-[100px] w-full" : "h-[250px] w-full sm:h-[340px]"}>
            <LineChart
              data={thumbnailData}
              margin={{
                top: 5,
                right: 30,
                left: 20,
                bottom: 5,
              }}
            >
              <CartesianGrid vertical={false} strokeDasharray="3 3" />
              <XAxis dataKey="year" hide={isThumbnail} />
              <YAxis 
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
              <Line
                type="monotone"
                dataKey="balance"
                stroke={chartConfig.balance.color}
                activeDot={{ r: 8 }}
                yAxisId="left" 
              />
              {secondaryChartData && <Line
                type="monotone"
                dataKey="secondaryBalance"
                stroke={chartConfig.secondaryBalance.color}
                strokeDasharray="5 5"
                yAxisId="left"
              />}
              <Line
                type="monotone"
                dataKey="totalSaved"
                stroke={chartConfig.totalSaved.color}
                yAxisId="left" 
              />
              {chartData[0]?.age !== undefined && <Line
                type="monotone"
                dataKey="projectedIncome"
                stroke={chartConfig.projectedIncome.color}
                yAxisId="left"
              />}
              <Line
                type="monotone"
                dataKey="targetBalance"
                stroke={chartConfig.targetBalance.color}
                strokeDasharray="5 5"
                yAxisId="left" 
              />
            </LineChart>
        </ChartContainer>
    );
}