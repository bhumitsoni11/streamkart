import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';

const defaultData = [
  { name: 'Feb', value: 0 },
  { name: 'Mar', value: 0 },
  { name: 'Apr', value: 0 },
  { name: 'May', value: 0 },
  { name: 'Jun', value: 0 },
  { name: 'Jul', value: 0 },
];

const CustomTooltip = ({ active, payload, label }) => {
  if (active && payload && payload.length) {
    return (
      <div className="bg-[#1F1F26] border border-white/12 px-3.5 py-2.5 rounded-[8px] shadow-lg text-xs">
        <p className="text-[#A1A1AA] mb-0.5">{label}</p>
        <p className="text-[#F4F4F5] font-mono sk-tabular font-semibold text-sm">
          ₹{Number(payload[0].value).toLocaleString('en-IN')}
        </p>
      </div>
    );
  }
  return null;
};

const RevenueChart = ({ data = defaultData }) => {
  const chartData = data && data.length > 0 ? data : defaultData;

  return (
    <div className="w-full bg-[#16161A] rounded-[12px] border border-white/[0.08] p-5 sm:p-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
        <div>
          <h2 className="text-base font-semibold text-[#F4F4F5]">Gross revenue</h2>
          <p className="text-xs text-[#71717A] mt-0.5">Verified paid volume across the last 6 months</p>
        </div>

        <div className="flex items-center gap-2 text-xs text-[#A1A1AA] bg-[#1F1F26] border border-white/[0.08] px-3 py-1.5 rounded-[8px] self-start sm:self-auto">
          <span className="w-2 h-2 rounded-full bg-[#8B5CF6]" />
          <span>Monthly INR</span>
        </div>
      </div>

      <div className="h-[300px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={chartData} margin={{ top: 8, right: 12, left: 0, bottom: 4 }}>
            <defs>
              <linearGradient id="skRevenueFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#8B5CF6" stopOpacity={0.28} />
                <stop offset="95%" stopColor="#8B5CF6" stopOpacity={0.0} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--sk-border)" />
            <XAxis
              dataKey="name"
              axisLine={false}
              tickLine={false}
              tick={{ fill: 'var(--sk-muted)', fontSize: 12 }}
              dy={8}
            />
            <YAxis
              axisLine={false}
              tickLine={false}
              tick={{ fill: 'var(--sk-muted)', fontSize: 12 }}
              dx={-6}
              tickFormatter={(value) =>
                value >= 1000 ? `₹${(value / 1000).toFixed(value % 1000 === 0 ? 0 : 1)}k` : `₹${value}`
              }
              width={64}
            />
            <Tooltip
              content={<CustomTooltip />}
              cursor={{ stroke: 'rgba(139, 92, 246, 0.5)', strokeWidth: 1, strokeDasharray: '3 3' }}
            />
            <Area
              type="monotone"
              dataKey="value"
              stroke="#8B5CF6"
              strokeWidth={2}
              fillOpacity={1}
              fill="url(#skRevenueFill)"
              dot={{ r: 3, fill: 'var(--sk-card)', stroke: '#8B5CF6', strokeWidth: 2 }}
              activeDot={{ r: 5, fill: '#8B5CF6', stroke: 'var(--sk-text)', strokeWidth: 2 }}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
};

export default RevenueChart;
