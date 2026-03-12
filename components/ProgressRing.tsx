interface Props {
  current: number;
  target: number;
  size?: number;
  color?: string;
}

export default function ProgressRing({ current, target, size = 44, color = '#000' }: Props) {
  const strokeWidth = 4;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const pct = target > 0 ? Math.min(current / target, 1) : 0;
  const complete = pct >= 1;
  const offset = circumference * (1 - pct);
  const cx = size / 2;
  const cy = size / 2;

  return (
    <div className="relative flex-shrink-0" style={{ width: size, height: size }}>
      <svg
        width={size}
        height={size}
        style={{ transform: 'rotate(-90deg)' }}
      >
        {/* Track */}
        <circle
          cx={cx} cy={cy} r={radius}
          fill="none"
          stroke="#e5e7eb"
          strokeWidth={strokeWidth}
        />
        {/* Fill */}
        <circle
          cx={cx} cy={cy} r={radius}
          fill="none"
          stroke={complete ? '#22c55e' : color}
          strokeWidth={strokeWidth}
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          strokeLinecap="round"
        />
      </svg>
      {/* Centre label */}
      <div className="absolute inset-0 flex items-center justify-center">
        {complete ? (
          <span className="text-green-500 font-bold" style={{ fontSize: size * 0.32 }}>✓</span>
        ) : (
          <span className="text-gray-700 font-semibold tabular-nums" style={{ fontSize: size * 0.26 }}>
            {current}/{target}
          </span>
        )}
      </div>
    </div>
  );
}
