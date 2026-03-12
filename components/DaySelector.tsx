const DAYS = [
  { label: 'M', value: 'monday' },
  { label: 'T', value: 'tuesday' },
  { label: 'W', value: 'wednesday' },
  { label: 'T', value: 'thursday' },
  { label: 'F', value: 'friday' },
  { label: 'S', value: 'saturday' },
  { label: 'S', value: 'sunday' },
];

interface Props {
  selected: string[];
  onChange: (days: string[]) => void;
  activeColor?: string;
}

export default function DaySelector({ selected, onChange, activeColor = '#000' }: Props) {
  const toggle = (value: string) => {
    if (selected.includes(value)) {
      onChange(selected.filter((d) => d !== value));
    } else {
      onChange([...selected, value]);
    }
  };

  return (
    <div className="flex gap-1">
      {DAYS.map((day, i) => {
        const isActive = selected.includes(day.value);
        return (
          <button
            key={`${day.value}-${i}`}
            onClick={() => toggle(day.value)}
            className="w-6 h-6 rounded-full text-xs font-medium transition-colors"
            style={
              isActive
                ? { backgroundColor: activeColor, color: '#fff' }
                : { backgroundColor: '#f3f4f6', color: '#9ca3af' }
            }
          >
            {day.label}
          </button>
        );
      })}
    </div>
  );
}
