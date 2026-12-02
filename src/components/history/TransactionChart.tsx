import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { 
  LineChart, 
  Line, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer,
  ReferenceLine 
} from 'recharts';
import { ChevronLeft, ChevronRight, Calendar } from 'lucide-react';
import { format, subDays, startOfDay, endOfDay, startOfMonth } from 'date-fns';
import { NormalizedTransaction } from '@/lib/horizon-utils';
import { balancesBefore, toPlaces } from '@/lib/valuation';
import { AtLeast } from '@/components/AtLeast';

// SVG text attributes cannot read CSS variables, so the stack is spelled out (same as --font-mono).
const MONO_FONT = "'Victor Mono Variable', ui-monospace, SFMono-Regular, monospace";
const WHITE = 'hsl(var(--foreground))';
const MUTED = 'hsl(var(--muted-foreground))';
const LINE = 'hsl(var(--line))';

interface TransactionChartProps {
  transactions: NormalizedTransaction[];
  /** Signed change a transaction made to the charted balance: 0 when it did not touch it, null when unknown. */
  getDelta: (tx: NormalizedTransaction) => number | null;
  onRequestMoreData?: () => void;
  /** null while unknown. */
  currentBalance: number | null;
  /** The curve leaves out holdings: every balance on it is that or more. */
  atLeast?: boolean;
  assetSymbol?: string;
  fiatMode?: boolean;
  fiatSymbol?: string;
}

type TimeRange = '7d' | '30d' | '90d' | '1y' | 'all';

interface ChartDataPoint {
  date: string;
  /** null where it is unknown: a gap in the curve, never a point at zero. */
  balance: number | null;
  timestamp: number;
}

export const TransactionChart = ({
  transactions,
  getDelta,
  onRequestMoreData,
  currentBalance,
  atLeast = false,
  assetSymbol = 'XLM',
  fiatMode = false,
  fiatSymbol = '$'
}: TransactionChartProps) => {
  const [selectedRange, setSelectedRange] = useState<TimeRange>('all');
  const [currentOffset, setCurrentOffset] = useState(0);

  // Balance changes in time order, leaving out transactions that don't touch the balance
  const moves = useMemo(() => transactions
    .map(tx => ({ timestamp: new Date(tx.createdAt).getTime(), delta: getDelta(tx) }))
    .filter(move => move.timestamp > 0 && move.delta !== 0) // also drops invalid dates (NaN)
    .sort((a, b) => a.timestamp - b.timestamp),
  [transactions, getDelta]);

  const dateRange = useMemo(
    () => getDateRange(selectedRange, currentOffset, moves[0]?.timestamp),
    [selectedRange, currentOffset, moves],
  );

  const chartData = useMemo(() => {
    const points = buildBalancePoints(moves, dateRange, selectedRange, currentBalance);
    // "At least nothing" says nothing: with holdings left out, such a point is unknown
    return atLeast ? points.map((p) => (p.balance === 0 ? { ...p, balance: null } : p)) : points;
  }, [moves, dateRange, selectedRange, currentBalance, atLeast]);

  // Aggregate data for better visualization on longer time ranges
  const aggregatedData = useMemo((): ChartDataPoint[] => {
    // Define max data points per range for optimal readability
    const maxDataPoints = {
      '7d': 14,    // 12-hour intervals
      '30d': 15,   // 2-day intervals  
      '90d': 13,   // 1-week intervals
      '1y': 12,    // 1-month intervals
      'all': 12    // 1-month intervals
    };
    
    if (chartData.length <= maxDataPoints[selectedRange]) {
      return chartData;
    }

    // Group by time buckets for longer ranges. Points are in time order, so the
    // last one written to a bucket is its end-of-period balance.
    const buckets = new Map<number, ChartDataPoint>();
    for (const point of chartData) {
      buckets.set(getBucketStart(point.timestamp, selectedRange), point);
    }

    return Array.from(buckets.entries()).map(([bucketStart, point]) => ({
      ...point,
      date: format(bucketStart, getDateFormat(selectedRange)),
    }));
  }, [chartData, selectedRange]);

  const handleRangeChange = (range: TimeRange) => {
    setSelectedRange(range);
    setCurrentOffset(0);
  };

  const handleNavigation = (direction: 'prev' | 'next') => {
    const newOffset = direction === 'prev' ? currentOffset + 1 : Math.max(0, currentOffset - 1);
    setCurrentOffset(newOffset);

    // Request more data if navigating to older periods
    if (direction === 'prev' && onRequestMoreData) {
      onRequestMoreData();
    }
  };

  const canNavigateNext = currentOffset > 0;
  const canNavigatePrev = selectedRange !== 'all';

  return (
    <section aria-labelledby="balance-trend" className="well p-4">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <h3 id="balance-trend" className="sub">Balance Trend</h3>
          {atLeast && aggregatedData.some((point) => point.balance !== null) && <AtLeast className="text-muted-foreground" />}
        </div>

        <div className="flex items-center gap-2">
          {/* Navigation Controls */}
          {selectedRange !== 'all' && (
            <>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => handleNavigation('prev')}
                disabled={!canNavigatePrev}
                aria-label="Earlier period"
                className="disabled:border-transparent disabled:bg-transparent"
              >
                <ChevronLeft />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => handleNavigation('next')}
                disabled={!canNavigateNext}
                aria-label="Later period"
                className="disabled:border-transparent disabled:bg-transparent"
              >
                <ChevronRight />
              </Button>
            </>
          )}

          {/* Time Range Selector */}
          <Select value={selectedRange} onValueChange={handleRangeChange}>
            <SelectTrigger className="w-24" aria-label="Time range">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="7d">7D</SelectItem>
              <SelectItem value="30d">30D</SelectItem>
              <SelectItem value="90d">90D</SelectItem>
              <SelectItem value="1y">1Y</SelectItem>
              <SelectItem value="all">All</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Date Range Display */}
      <div className="mt-2 flex flex-wrap items-center gap-2 text-[13px] text-muted-foreground">
        <Calendar className="h-4 w-4" aria-hidden="true" />
        <span>
          {format(dateRange.start, 'MMM dd, yyyy')} - {format(dateRange.end, 'MMM dd, yyyy')}
        </span>
        <span>•</span>
        <span>{aggregatedData.filter((point) => point.balance !== null).length} data points</span>
      </div>

      <div className="mt-4 h-64 w-full font-amount tabular-nums">
        {aggregatedData.length > 0 && aggregatedData.every((point) => point.balance === null) ? (
          <div className="flex h-full items-center justify-center text-muted-foreground">N/A</div>
        ) : aggregatedData.length > 0 ? (
          <ResponsiveContainer width="100%" height={256} debounce={100}>
            <LineChart data={aggregatedData} margin={{ top: 8, right: 8, bottom: 0, left: -8 }}>
              <CartesianGrid stroke={LINE} />
              <XAxis
                dataKey="date"
                tick={{ fontSize: 10, fontFamily: MONO_FONT, fill: MUTED }}
                stroke={LINE}
                tickLine={{ stroke: LINE }}
                tickFormatter={(value, index) => {
                  // Smart tick formatting to avoid overlap and show meaningful dates
                  const totalTicks = aggregatedData.length;
                  const maxTicks = {
                    '7d': 7,    // Show up to 7 ticks for weekly view
                    '30d': 6,   // Show up to 6 ticks for monthly view
                    '90d': 5,   // Show up to 5 ticks for quarterly view
                    '1y': 4,    // Show up to 4 ticks for yearly view
                    'all': 4    // Show up to 4 ticks for full history
                  };

                  const maxTicksForRange = maxTicks[selectedRange] || 5;
                  const tickInterval = Math.max(1, Math.ceil(totalTicks / maxTicksForRange));

                  // Always show first and last tick
                  if (index === 0 || index === totalTicks - 1) {
                    return value;
                  }

                  // Show every nth tick based on data density
                  if (index % tickInterval === 0) {
                    return value;
                  }

                  return '';
                }}
              />
              <YAxis
                tick={{ fontSize: 10, fontFamily: MONO_FONT, fill: MUTED }}
                stroke={LINE}
                tickLine={{ stroke: LINE }}
                // Ticks under 0.1 keep the places they need: rounded to one they would all read 0.0
                tickFormatter={(value) => {
                  const tick = Number(value);
                  return tick > 0 && tick < 0.1 ? tick.toFixed(7).replace(/0+$/, '') : tick.toFixed(1);
                }}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: 'hsl(var(--ink-2))',
                  border: '1px solid hsl(var(--line-2))',
                  borderRadius: 0,
                  fontSize: '12px',
                  color: WHITE,
                }}
                itemStyle={{ color: WHITE }}
                labelStyle={{ color: MUTED }}
                cursor={{ stroke: 'hsl(var(--line-2))' }}
                wrapperStyle={{ fontFamily: MONO_FONT }}
                formatter={(value: number | string) => {
                  const balance = fiatMode ? `${toPlaces(Number(value), 2)} ${fiatSymbol}` : `${toPlaces(Number(value), 7)} ${assetSymbol}`;
                  if (!atLeast) return [balance, 'Balance'];
                  return [balance.startsWith('<') ? 'N/A' : <><AtLeast /> {balance}</>, 'Balance'];
                }}
                labelFormatter={(label, payload) => {
                  const timestamp = payload?.[0]?.payload?.timestamp;
                  return `Date: ${timestamp ? format(timestamp, 'MMM dd, yyyy') : label}`;
                }}
              />

              {/* Zero line reference */}
              <ReferenceLine y={0} stroke="hsl(var(--line-2))" />

              <Line
                type="linear"
                dataKey="balance"
                stroke={WHITE}
                strokeWidth={2}
                isAnimationActive={false}
                dot={SquareDot}
                activeDot={{ r: 4, stroke: WHITE, fill: WHITE }}
              />
            </LineChart>
          </ResponsiveContainer>
        ) : (
          <div className="flex h-full items-center justify-center text-center text-muted-foreground">
            <div>
              <p>No data for selected period</p>
              <p className="mt-1 text-[13px]">Try a different time range</p>
            </div>
          </div>
        )}
      </div>
    </section>
  );
};

// A data point: a small white square, like a pixel of the curve
const SquareDot = ({ cx, cy, index }: { cx?: number; cy?: number; index?: number }) =>
  cx == null || cy == null
    ? <g key={index} />
    : <rect key={index} x={cx - 2.5} y={cy - 2.5} width={5} height={5} fill={WHITE} />;

// Helper functions
const RANGE_DAYS: Record<Exclude<TimeRange, 'all'>, number> = { '7d': 7, '30d': 30, '90d': 90, '1y': 365 };

// Window shown for a range, `offset` windows back from today. 'All' spans from
// the oldest loaded balance change to now.
function getDateRange(range: TimeRange, offset: number, oldest?: number) {
  const now = new Date();
  if (range === 'all') {
    return { start: oldest !== undefined ? new Date(oldest) : subDays(now, 30), end: now };
  }
  const days = RANGE_DAYS[range];
  return {
    start: startOfDay(subDays(now, days * (offset + 1))),
    end: endOfDay(subDays(now, days * offset)),
  };
}

// Rebuild the balance over a window from today's balance and the time-ordered moves.
function buildBalancePoints(
  moves: Array<{ timestamp: number; delta: number | null }>,
  window: { start: Date; end: Date },
  range: TimeRange,
  currentBalance: number | null,
): ChartDataPoint[] {
  const start = window.start.getTime();
  const end = window.end.getTime();
  // balances[i] is the balance before the i-th move since the window opened, the last one today's
  const since = moves.filter(move => move.timestamp >= start);
  const balances = balancesBefore(currentBalance, since.map(move => move.delta));
  const point = (timestamp: number, balance: number | null): ChartDataPoint => ({
    date: format(timestamp, getDateFormat(range)),
    balance,
    timestamp,
  });

  const inWindow = since.filter(move => move.timestamp <= end);
  return [
    point(start, balances[0]),
    ...inWindow.map((move, i) => point(move.timestamp, balances[i + 1])),
    point(end, balances[inWindow.length]),
  ];
}

function getDateFormat(range: TimeRange): string {
  switch (range) {
    case '7d': return 'MMM dd'; // Show day and month for weekly view
    case '30d': return 'MMM dd'; // Show day and month for monthly view
    case '90d': return 'MMM dd'; // Weekly buckets for quarterly view
    case '1y': return 'MMM yyyy'; // Show month and year for yearly view
    case 'all': return 'MMM yyyy'; // Show month and year for full history
    default: return 'MMM yyyy'; // Default to month and year
  }
}

// Start of the bucket a point is aggregated into: calendar months for the long
// ranges, fixed windows (12 hours, 2 days, 1 week) for the others.
function getBucketStart(timestamp: number, range: TimeRange): number {
  if (range === '1y' || range === 'all') return startOfMonth(timestamp).getTime();
  const hours = range === '7d' ? 12 : range === '30d' ? 48 : 7 * 24;
  const interval = hours * 60 * 60 * 1000;
  return Math.floor(timestamp / interval) * interval;
}