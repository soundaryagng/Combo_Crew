import { FlaskConical } from 'lucide-react';
import { PROTOTYPE_NOTICE } from '../data/mockData';

export default function PrototypeBanner({ compact = false, className = '' }) {
  if (compact) {
    return (
      <div
        className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FFF3E8] border border-[#FC8019]/25 text-[#C85600] text-xs font-medium ${className}`}
      >
        <FlaskConical className="w-3.5 h-3.5 shrink-0" />
        <span>Sample Restaurant &amp; Menu Data (Demo)</span>
      </div>
    );
  }

  return (
    <div
      className={`flex items-center gap-2.5 px-4 py-2.5 rounded-2xl bg-[#FFF3E8] border border-[#FC8019]/25 text-[#9A4200] text-xs sm:text-sm ${className}`}
    >
      <FlaskConical className="w-4 h-4 text-[#FC8019] shrink-0" />
      <p className="leading-snug">{PROTOTYPE_NOTICE}</p>
    </div>
  );
}
