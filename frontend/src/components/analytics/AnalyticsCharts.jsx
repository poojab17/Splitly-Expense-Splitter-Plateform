import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatPaise, getFirstName } from '../../utils/formatters.js';
import { getCategoryMeta } from '../expenses/expenseConstants.js';
import {
  formatCompactRupees,
  getCategoryChartColor,
  getGroupChartColor,
} from './analyticsColors.js';

function PastelTooltip({ active, payload, label, valueFormatter = formatPaise }) {
  if (!active || !payload || payload.length === 0) return null;

  return (
    <div className="analytics-tooltip">
      {label ? <p className="analytics-tooltip__title">{label}</p> : null}
      {payload.map((entry, idx) => (
        <div key={`${entry.name || entry.dataKey}-${idx}`} className="analytics-tooltip__row">
          <span>
            <span
              className="analytics-tooltip__dot"
              style={{ background: entry.color || entry.payload?.fill || '#8ec5ff' }}
            />
            {entry.name}
          </span>
          <span>{valueFormatter(entry.value)}</span>
        </div>
      ))}
    </div>
  );
}

export function MonthlyTrendsChart({ data }) {
  if (!data || data.length === 0) {
    return (
      <div className="analytics-empty-inline">
        <span>No monthly spending data for the selected filters.</span>
      </div>
    );
  }

  return (
    <div className="analytics-chart-wrap">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 12, right: 16, left: 0, bottom: 4 }}>
          <defs>
            <linearGradient id="splitlyMonthlyFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#8ec5ff" stopOpacity={0.55} />
              <stop offset="95%" stopColor="#e3f0ff" stopOpacity={0.08} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="4 4" stroke="#ebe6dd" vertical={false} />
          <XAxis
            dataKey="label"
            tick={{ fill: '#767682', fontSize: 12, fontWeight: 700 }}
            axisLine={{ stroke: '#e6e1d8' }}
            tickLine={false}
          />
          <YAxis
            tickFormatter={formatCompactRupees}
            tick={{ fill: '#767682', fontSize: 12, fontWeight: 700 }}
            axisLine={false}
            tickLine={false}
            width={58}
          />
          <Tooltip
            content={({ active, payload }) => {
              if (!active || !payload?.length) return null;
              const point = payload[0].payload;
              return (
                <div className="analytics-tooltip">
                  <p className="analytics-tooltip__title">{point.label}</p>
                  <div className="analytics-tooltip__row">
                    <span>
                      <span
                        className="analytics-tooltip__dot"
                        style={{ background: '#8ec5ff' }}
                      />
                      Spent
                    </span>
                    <span>{formatPaise(point.totalSpending)}</span>
                  </div>
                  <div className="analytics-tooltip__row">
                    <span>Expenses</span>
                    <span>{point.expenseCount}</span>
                  </div>
                </div>
              );
            }}
          />
          <Area
            type="monotone"
            dataKey="totalSpending"
            name="Spending"
            stroke="#5ea8f5"
            strokeWidth={3}
            fill="url(#splitlyMonthlyFill)"
            dot={{ r: 5, fill: '#ffffff', stroke: '#5ea8f5', strokeWidth: 2.5 }}
            activeDot={{ r: 7, fill: '#5ea8f5', stroke: '#ffffff', strokeWidth: 2.5 }}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

export function CategoryDonutChart({ data, totalSpending }) {
  if (!data || data.length === 0) {
    return (
      <div className="analytics-empty-inline">
        <span>No category expenses found for this period.</span>
      </div>
    );
  }

  const chartData = data.map((item) => {
    const meta = getCategoryMeta(item.category);
    return {
      ...item,
      label: meta.label,
      emoji: meta.emoji,
      fill: getCategoryChartColor(item.category),
    };
  });

  return (
    <>
      <div className="analytics-donut-wrap">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={chartData}
              dataKey="totalSpending"
              nameKey="label"
              cx="50%"
              cy="50%"
              innerRadius={62}
              outerRadius={94}
              paddingAngle={3}
              stroke="#ffffff"
              strokeWidth={2}
            >
              {chartData.map((entry) => (
                <Cell key={entry.category} fill={entry.fill} />
              ))}
            </Pie>
            <Tooltip
              content={({ active, payload }) => {
                if (!active || !payload?.length) return null;
                const item = payload[0].payload;
                return (
                  <div className="analytics-tooltip">
                    <p className="analytics-tooltip__title">
                      {item.emoji} {item.label}
                    </p>
                    <div className="analytics-tooltip__row">
                      <span>Amount</span>
                      <span>{formatPaise(item.totalSpending)}</span>
                    </div>
                    <div className="analytics-tooltip__row">
                      <span>Share</span>
                      <span>{item.percentage.toFixed(1)}%</span>
                    </div>
                    <div className="analytics-tooltip__row">
                      <span>Expenses</span>
                      <span>{item.expenseCount}</span>
                    </div>
                  </div>
                );
              }}
            />
          </PieChart>
        </ResponsiveContainer>
        <div className="analytics-donut-center">
          <span className="analytics-donut-center__label">Total</span>
          <span className="analytics-donut-center__value">
            {formatCompactRupees(totalSpending)}
          </span>
        </div>
      </div>

      <div className="analytics-legend">
        {chartData.map((item) => (
          <div key={item.category} className="analytics-legend-item">
            <span className="analytics-legend-item__left">
              <span
                className="analytics-legend-item__dot"
                style={{ background: item.fill }}
              />
              <span className="analytics-legend-item__name" title={item.label}>
                {item.emoji} {item.label}
              </span>
            </span>
            <span className="analytics-legend-item__val">
              {item.percentage.toFixed(0)}%
            </span>
          </div>
        ))}
      </div>
    </>
  );
}

export function ContributionBarChart({ data }) {
  if (!data || data.length === 0) {
    return (
      <div className="analytics-empty-inline">
        <span>No member contributions recorded for this filter.</span>
      </div>
    );
  }

  const chartData = data.slice(0, 8).map((member) => ({
    name: member.isCurrentUser ? 'You' : getFirstName(member.name),
    fullName: member.name,
    totalPaid: member.totalPaid,
    totalShare: member.totalShare,
    netBalance: member.netBalance,
  }));

  return (
    <div className="analytics-chart-wrap analytics-chart-wrap--compact">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={chartData} margin={{ top: 10, right: 12, left: 0, bottom: 4 }}>
          <CartesianGrid strokeDasharray="4 4" stroke="#ebe6dd" vertical={false} />
          <XAxis
            dataKey="name"
            tick={{ fill: '#767682', fontSize: 12, fontWeight: 700 }}
            axisLine={{ stroke: '#e6e1d8' }}
            tickLine={false}
          />
          <YAxis
            tickFormatter={formatCompactRupees}
            tick={{ fill: '#767682', fontSize: 12, fontWeight: 700 }}
            axisLine={false}
            tickLine={false}
            width={56}
          />
          <Tooltip content={<PastelTooltip />} />
          <Legend
            iconType="circle"
            wrapperStyle={{ fontSize: '0.8rem', fontWeight: 700 }}
          />
          <Bar
            dataKey="totalPaid"
            name="Paid"
            fill="#9ee07c"
            radius={[8, 8, 0, 0]}
            maxBarSize={36}
          />
          <Bar
            dataKey="totalShare"
            name="Share"
            fill="#ff9c92"
            radius={[8, 8, 0, 0]}
            maxBarSize={36}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function GroupComparisonChart({ data }) {
  if (!data || data.length === 0) {
    return (
      <div className="analytics-empty-inline">
        <span>Create or join a group to compare spending.</span>
      </div>
    );
  }

  const chartData = data.map((group, idx) => ({
    ...group,
    shortName: group.name.length > 16 ? `${group.name.slice(0, 15)}…` : group.name,
    fill: getGroupChartColor(group.color, idx),
  }));

  const dynamicHeight = Math.max(220, Math.min(360, chartData.length * 52 + 40));

  return (
    <div style={{ width: '100%', height: dynamicHeight, minWidth: 0 }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          data={chartData}
          layout="vertical"
          margin={{ top: 8, right: 20, left: 8, bottom: 8 }}
        >
          <CartesianGrid strokeDasharray="4 4" stroke="#ebe6dd" horizontal={false} />
          <XAxis
            type="number"
            tickFormatter={formatCompactRupees}
            tick={{ fill: '#767682', fontSize: 12, fontWeight: 700 }}
            axisLine={{ stroke: '#e6e1d8' }}
            tickLine={false}
          />
          <YAxis
            type="category"
            dataKey="shortName"
            width={118}
            tick={{ fill: '#4e4e57', fontSize: 12, fontWeight: 700 }}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip
            content={({ active, payload }) => {
              if (!active || !payload?.length) return null;
              const group = payload[0].payload;
              return (
                <div className="analytics-tooltip">
                  <p className="analytics-tooltip__title">{group.name}</p>
                  <div className="analytics-tooltip__row">
                    <span>Total Spent</span>
                    <span>{formatPaise(group.totalSpending)}</span>
                  </div>
                  <div className="analytics-tooltip__row">
                    <span>Share of All</span>
                    <span>{group.percentage.toFixed(1)}%</span>
                  </div>
                  <div className="analytics-tooltip__row">
                    <span>Expenses</span>
                    <span>{group.expenseCount}</span>
                  </div>
                  <div className="analytics-tooltip__row">
                    <span>Members</span>
                    <span>{group.memberCount}</span>
                  </div>
                </div>
              );
            }}
          />
          <Bar dataKey="totalSpending" name="Group Spending" radius={[0, 10, 10, 0]} maxBarSize={28}>
            {chartData.map((entry) => (
              <Cell
                key={entry.groupId}
                fill={entry.fill}
                fillOpacity={entry.isSelected ? 1 : 0.45}
              />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
