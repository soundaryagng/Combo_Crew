import { AlertTriangle, CheckCircle2, IndianRupee } from 'lucide-react';

export default function BudgetBar({ totalPrice, totalBudget, memberCount }) {
  const ratio = totalBudget > 0 ? Math.min((totalPrice / totalBudget) * 100, 100) : 0;
  const diff = totalPrice - totalBudget;
  const isOver = diff > 0;
  const isNearLimit = !isOver && totalBudget > 0 && totalPrice / totalBudget >= 0.9;
  const perPerson =
    memberCount > 0 ? Math.round((totalPrice / memberCount) * 100) / 100 : 0;

  return (
    <div
      className={`rounded-2xl p-4 sm:p-5 border transition-colors ${
        isOver
          ? 'bg-[#FEF2F2] border-[#FECACA]'
          : isNearLimit
          ? 'bg-[#FFFBEB] border-[#FDE68A]'
          : 'bg-white border-[#EFE6DC] shadow-sm'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
        <div>
          <p className="text-xs uppercase tracking-wider font-semibold text-gray-500">
            Group Budget Tracker
          </p>
          <div className="flex items-baseline gap-2 mt-0.5 tabular-nums">
            <span
              className={`text-2xl font-extrabold font-display ${
                isOver ? 'text-[#D9381E]' : 'text-[#1C1C1E]'
              }`}
            >
              ₹{totalPrice.toLocaleString('en-IN')}
            </span>
            <span className="text-sm text-gray-500">
              of ₹{totalBudget.toLocaleString('en-IN')} budget
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="px-3 py-1.5 rounded-xl bg-[#FFFBF7] border border-[#EFE6DC] text-right tabular-nums">
            <p className="text-[11px] text-gray-500 font-medium">Per Student Avg</p>
            <p className="text-sm font-bold text-[#1C1C1E]">₹{perPerson}</p>
          </div>

          {isOver ? (
            <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#FEE2E2] text-[#B91C1C] text-xs font-bold">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>Over by ₹{diff.toLocaleString('en-IN')}</span>
            </div>
          ) : (
            <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#E7F7F2] text-[#0F8A65] text-xs font-bold">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>₹{Math.abs(diff).toLocaleString('en-IN')} left</span>
            </div>
          )}
        </div>
      </div>

      <div className="w-full h-2.5 rounded-full bg-gray-200/80 overflow-hidden">
        <div
          className={`h-full rounded-full transition-all duration-300 ${
            isOver
              ? 'bg-[#D9381E]'
              : isNearLimit
              ? 'bg-[#F59E0B]'
              : 'bg-[#0F8A65]'
          }`}
          style={{ width: `${ratio}%` }}
        />
      </div>

      {isOver ? (
        <div className="mt-3 flex items-start gap-2 text-xs font-medium text-[#B91C1C]">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>
            Budget Warning: Your current customized combo exceeds the group budget by{' '}
            <strong className="tabular-nums">₹{diff.toLocaleString('en-IN')}</strong>. Swap one or
            more items for lower-priced alternatives below to stay within ₹
            {totalBudget.toLocaleString('en-IN')}.
          </span>
        </div>
      ) : (
        <div className="mt-2.5 flex items-center gap-1.5 text-xs text-gray-500">
          <IndianRupee className="w-3.5 h-3.5 text-[#FC8019]" />
          <span>
            Great fit! Your group is comfortably within the ₹
            {totalBudget.toLocaleString('en-IN')} target.
          </span>
        </div>
      )}
    </div>
  );
}
