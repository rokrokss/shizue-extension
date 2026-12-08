import { Waiting } from '@/components/Parts/Beat';
import Mark from '@/components/Parts/Mark';
import { SERIES_COLORS } from '@/config/seriesColors';
import { VALUES } from '@/config/values';
import { useThemeValue } from '@/hooks/layout';
import { formatModelName } from '@/lib/modelRegistry';
import { type DailyUsage, fetchUsageData } from '@/services/usageService';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis } from 'recharts';

const DAYS = 7;

// The tokens each model used on each of the last seven days.
const TokenUsageSettings = () => {
  const theme = useThemeValue();
  const values = VALUES[theme];
  const { t } = useTranslation();
  const [usage, setUsage] = useState<DailyUsage[]>();
  const [failed, setFailed] = useState(false);

  const read = useCallback(async () => {
    setFailed(false);
    try {
      setUsage(await fetchUsageData(DAYS));
    } catch (error) {
      console.error('Token usage fetch error:', error);
      setFailed(true);
    }
  }, []);

  useEffect(() => void read(), [read]);

  if (failed)
    return (
      <div role="alert" className="sz-card sz-card-in">
        {t('usage.fetchError')}
        <div className="sz-ends">
          <button type="button" className="sz-filled" onClick={read}>
            {t('usage.retry')}
          </button>
        </div>
      </div>
    );
  if (!usage) return <Waiting />;

  const models = [...new Set(usage.flatMap((day) => day.modelUsage.map(({ model }) => formatModelName(model))))];
  const again = <Mark label={t('usage.retry')} icon="again" iconSize={18} className="sz:-my-[8px] sz:-mr-[8px]" onClick={read} />;
  if (!models.length)
    return (
      <p className="sz-small sz:flex sz:items-center sz:gap-[12px]">
        <span className="sz:flex-1">{t('usage.noData')}</span>
        {again}
      </p>
    );

  // Past the slots, models share the color of an edge; the list over a bar still names them.
  const colorOf = (name: string) =>
    models.length > 1 ? (SERIES_COLORS[theme][models.indexOf(name)] ?? values.edge) : values.mint;
  const days = usage.map((day) => {
    const tokens: Record<string, number> = {};
    for (const { model, totalTokens } of day.modelUsage) {
      const name = formatModelName(model);
      tokens[name] = (tokens[name] ?? 0) + totalTokens;
    }
    const date = new Date(day.date).toLocaleDateString('ko-KR', { month: '2-digit', day: '2-digit' });
    return { date, tokens };
  });

  return (
    <div className="sz-card sz-card-in">
      <div className="sz:flex sz:items-start sz:gap-[12px]">
        <div className="sz:flex-1 sz:min-w-0 sz:flex sz:flex-wrap sz:gap-x-[12px] sz:gap-y-[4px] sz:text-[12px] sz:leading-[16px]">
          {models.map((name) => (
            <span key={name} className="sz:flex sz:items-center sz:gap-[6px]">
              <span aria-hidden className="sz:w-[8px] sz:h-[8px]" style={{ background: colorOf(name) }} />
              {name}
            </span>
          ))}
        </div>
        {again}
      </div>
      <div className="sz:h-[260px]">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={days} margin={{ top: 8, right: 0, left: 0, bottom: 0 }} barCategoryGap="20%" accessibilityLayer>
            <CartesianGrid vertical={false} stroke={values.line} />
            <XAxis
              dataKey="date"
              axisLine={{ stroke: values.line }}
              tickLine={false}
              tick={{ fontSize: 11, fill: values.muted }}
            />
            <Tooltip
              isAnimationActive={false}
              cursor={{ fill: values.paper }}
              content={({ active, payload, label }) => {
                const used = (payload ?? []).filter(({ value }) => Number(value) > 0);
                if (!active || !used.length) return null;
                const total = used.reduce((sum, { value }) => sum + Number(value), 0);
                return (
                  <div className="sz:px-[10px] sz:py-[6px] sz:rounded-[8px] sz:border sz:border-edge sz:bg-surface sz:text-[12px] sz:leading-[18px]">
                    <div className="sz:text-muted">{label}</div>
                    {used.map(({ name, value }) => (
                      <div key={name} className="sz:flex sz:items-center sz:gap-[6px]">
                        <span className="sz:w-[8px] sz:h-[8px]" style={{ background: colorOf(String(name)) }} />
                        {name}
                        <span className="sz:ml-auto sz:pl-[12px] sz:tabular-nums">{Number(value).toLocaleString()}</span>
                      </div>
                    ))}
                    <div className="sz:flex sz:mt-[4px] sz:pt-[4px] sz:border-t sz:border-line sz:font-semibold">
                      {t('usage.total')}
                      <span className="sz:ml-auto sz:pl-[12px] sz:tabular-nums">{total.toLocaleString()}</span>
                    </div>
                  </div>
                );
              }}
            />
            {models.map((name) => (
              <Bar
                key={name}
                dataKey={(day: (typeof days)[number]) => day.tokens[name] ?? 0}
                name={name}
                stackId="tokens"
                fill={colorOf(name)}
                stroke={values.surface}
                strokeWidth={1}
                maxBarSize={36}
                isAnimationActive={false}
              />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
};

export default TokenUsageSettings;
