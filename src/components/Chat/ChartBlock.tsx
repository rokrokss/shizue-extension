import { VALUES } from '@/config/values';
import { useThemeValue } from '@/hooks/layout';
import type { ChartSpec } from '@/lib/chartSpec';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

// One series is mint. Several need telling apart: the categorical slots in their fixed order, each
// stepped for its surface.
const SERIES_COLORS = {
  light: ['#2a78d6', '#eb6834', '#1baf7a', '#eda100', '#e87ba4', '#008300'],
  dark: ['#3987e5', '#d95926', '#199e70', '#c98500', '#d55181', '#008300'],
};

const compact = new Intl.NumberFormat(undefined, { notation: 'compact', maximumFractionDigits: 1 });
const full = new Intl.NumberFormat();

// A ```chart block from the model as a chart, with its numbers one click away as a table.
// Light-mode slots below 3:1 contrast on white get the legend and the table as their relief.
const ChartBlock = ({ spec }: { spec: ChartSpec }) => {
  const { t } = useTranslation();
  const theme = useThemeValue() === 'dark' ? 'dark' : 'light';
  const values = VALUES[theme];
  const colors = spec.series.length > 1 ? SERIES_COLORS[theme] : [values.mint];
  const [asTable, setAsTable] = useState(false);

  const axes = [
    <CartesianGrid key="grid" vertical={false} stroke={values.line} strokeWidth={1} />,
    <XAxis
      key="x"
      dataKey={spec.x}
      axisLine={{ stroke: values.line }}
      tickLine={false}
      tick={{ fontSize: 11, fill: values.muted }}
      interval="preserveStartEnd"
      minTickGap={8}
    />,
    <YAxis
      key="y"
      axisLine={false}
      tickLine={false}
      width={40}
      tick={{ fontSize: 11, fill: values.muted }}
      tickFormatter={(value: number) => compact.format(value)}
    />,
    <Tooltip
      key="tooltip"
      isAnimationActive={false}
      cursor={spec.type === 'bar' ? { fill: values.paper } : { stroke: values.muted, strokeWidth: 1 }}
      content={({ active, label, payload }) =>
        active && payload?.length ? (
          <div
            className="sz:px-[10px] sz:py-[6px] sz:rounded-[8px] sz:border sz:border-edge sz:bg-surface sz:text-ink sz:text-[12px] sz:leading-[16px]"
          >
            <div className="sz:mb-[4px] sz:text-muted">{label}</div>
            {payload.map((item, index) => (
              <div key={String(item.dataKey)} className="sz:flex sz:items-center sz:gap-[6px]">
                <span
                  className="sz:inline-block sz:w-[8px] sz:h-[8px]"
                  style={{ background: colors[spec.series.findIndex((s) => s.key === item.dataKey)] ?? colors[index] }}
                />
                <span>{item.name}</span>
                <span className="sz:ml-auto sz:pl-3 sz:tabular-nums">
                  {full.format(Number(item.value))}
                </span>
              </div>
            ))}
          </div>
        ) : null
      }
    />,
  ];

  const margin = { top: 8, right: 8, left: 0, bottom: 0 };
  const chart =
    spec.type === 'bar' ? (
      <BarChart data={spec.data} margin={margin} barGap={2} barCategoryGap="20%">
        {axes}
        {spec.series.map((series, index) => (
          <Bar
            key={series.key}
            dataKey={series.key}
            name={series.name}
            fill={colors[index]}
            maxBarSize={36}
            isAnimationActive={false}
          />
        ))}
      </BarChart>
    ) : spec.type === 'line' ? (
      <LineChart data={spec.data} margin={margin}>
        {axes}
        {spec.series.map((series, index) => (
          <Line
            key={series.key}
            dataKey={series.key}
            name={series.name}
            type="monotone"
            stroke={colors[index]}
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
            dot={false}
            activeDot={{ r: 4, fill: colors[index], stroke: values.surface, strokeWidth: 2 }}
            isAnimationActive={false}
          />
        ))}
      </LineChart>
    ) : (
      <AreaChart data={spec.data} margin={margin}>
        {axes}
        {spec.series.map((series, index) => (
          <Area
            key={series.key}
            dataKey={series.key}
            name={series.name}
            type="monotone"
            stroke={colors[index]}
            strokeWidth={2}
            fill={colors[index]}
            fillOpacity={0.1}
            activeDot={{ r: 4, fill: colors[index], stroke: values.surface, strokeWidth: 2 }}
            isAnimationActive={false}
          />
        ))}
      </AreaChart>
    );

  return (
    <figure className="sz-chart sz-card sz:my-[8px] sz:mx-0 sz:px-[16px] sz:py-[12px] sz:w-full">
      <div className="sz:flex sz:items-center sz:justify-between sz:gap-[8px]">
        <figcaption className="sz-small">{spec.title ?? (spec.series.length === 1 ? spec.series[0].name : '')}</figcaption>
        <button type="button" className="sz-quiet" onClick={() => setAsTable((value) => !value)}>
          {asTable ? t('chat.showChart') : t('chat.showTable')}
        </button>
      </div>
      {spec.series.length > 1 ? (
        <div className="sz:flex sz:flex-wrap sz:gap-x-[12px] sz:gap-y-[4px] sz:mt-[4px] sz:text-[12px] sz:leading-[16px]">
          {spec.series.map((series, index) => (
            <span key={series.key} className="sz:flex sz:items-center sz:gap-[6px]">
              <span className="sz:inline-block sz:w-[8px] sz:h-[8px]" style={{ background: colors[index] }} />
              {series.name}
            </span>
          ))}
        </div>
      ) : null}
      {asTable ? (
        <div className="sz-chart-table sz:overflow-x-auto sz:mt-[8px]">
          <table className="sz:w-full">
            <thead>
              <tr>
                <th>{spec.x}</th>
                {spec.series.map((series) => (
                  <th key={series.key} className="sz:text-right">
                    {series.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {spec.data.map((row, index) => (
                <tr key={index}>
                  <td>{row[spec.x]}</td>
                  {spec.series.map((series) => (
                    <td key={series.key} className="sz:text-right sz:tabular-nums">
                      {full.format(Number(row[series.key]))}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="sz:h-[208px] sz:mt-[8px]">
          <ResponsiveContainer width="100%" height="100%">
            {chart}
          </ResponsiveContainer>
        </div>
      )}
    </figure>
  );
};

export default ChartBlock;
