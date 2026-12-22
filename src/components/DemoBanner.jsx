import { Link } from 'react-router-dom';
import { LogOut, Sparkles } from 'lucide-react';
import { useCombo } from '../context/ComboContext';

export default function DemoBanner() {
  const { isDemoMode, hasSavedUserBackup, exitInteractiveDemo, groupCode } =
    useCombo();

  if (!isDemoMode) return null;

  return (
    <div className="bg-gradient-to-r from-[#1C1C1E] to-[#2C2C32] text-white border-b border-white/10">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#FC8019] text-white font-bold text-[11px]">
            <Sparkles className="w-3 h-3" />
            DEMO MODE
          </span>
          <span className="text-gray-200">
            Exploring clearly labelled sample group ({groupCode || 'Sample'}) &amp;
            restaurant menus.{' '}
            {hasSavedUserBackup
              ? 'Your previous saved group is safely preserved.'
              : 'No real Swiggy order or payment is placed.'}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <Link
            to="/combos"
            className="px-3 py-1 rounded-full bg-white/10 hover:bg-white/20 text-white font-semibold transition-colors"
          >
            Smart Combos
          </Link>
          <Link
            to="/customize"
            className="px-3 py-1 rounded-full bg-white/10 hover:bg-white/20 text-white font-semibold transition-colors"
          >
            Customize Dishes
          </Link>
          <button
            type="button"
            onClick={exitInteractiveDemo}
            className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-white text-[#1C1C1E] hover:bg-[#FFF3E8] font-bold transition-colors cursor-pointer"
          >
            <LogOut className="w-3 h-3" />
            <span>{hasSavedUserBackup ? 'Exit Demo & Restore Group' : 'Exit Demo'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
