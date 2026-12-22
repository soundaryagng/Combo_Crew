import { DIETARY_LABELS } from '../data/mockData';

export function DietaryIcon({ type = 'veg', size = 'sm' }) {
  const boxSize = size === 'md' ? 'w-4 h-4' : 'w-3.5 h-3.5';
  const dotSize = size === 'md' ? 'w-2 h-2' : 'w-1.5 h-1.5';

  if (type === 'veg') {
    return (
      <span
        className={`inline-flex items-center justify-center ${boxSize} rounded-[3px] border-[1.5px] border-[#0F8A65] bg-white shrink-0`}
        title="Vegetarian"
      >
        <span className={`${dotSize} rounded-full bg-[#0F8A65]`} />
      </span>
    );
  }

  if (type === 'non-veg') {
    return (
      <span
        className={`inline-flex items-center justify-center ${boxSize} rounded-[3px] border-[1.5px] border-[#D9381E] bg-white shrink-0`}
        title="Non-Vegetarian"
      >
        <span
          className="w-0 h-0 border-l-[4px] border-l-transparent border-r-[4px] border-r-transparent border-b-[6px] border-b-[#D9381E]"
        />
      </span>
    );
  }

  return (
    <span
      className={`inline-flex items-center justify-center ${boxSize} rounded-[3px] border-[1.5px] border-[#6D28D9] bg-white shrink-0`}
      title="Flexible (Veg or Non-Veg)"
    >
      <span className={`${dotSize} rounded-full bg-[#6D28D9]`} />
    </span>
  );
}

export default function DietaryBadge({ type = 'veg', short = false, className = '' }) {
  const info = DIETARY_LABELS[type] || DIETARY_LABELS.veg;

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold border ${info.colorClass} ${className}`}
    >
      <DietaryIcon type={type} />
      <span>{short ? info.short : info.label}</span>
    </span>
  );
}
