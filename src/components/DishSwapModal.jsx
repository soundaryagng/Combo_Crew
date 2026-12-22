import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Ban,
  Check,
  Loader2,
  Lock,
  ShieldAlert,
  X,
} from 'lucide-react';
import DietaryBadge, { DietaryIcon } from './DietaryBadge';

function toIconType(dietaryType) {
  if (dietaryType === 'Non-Veg') return 'non-veg';
  if (dietaryType === 'Vegan' || dietaryType === 'Veg') return 'veg';
  return 'flexible';
}

function checkLocalSafetyPreview(member, item) {
  if (item.available !== true) {
    return { eligible: false, reason: 'Currently unavailable' };
  }
  if (member.dietary === 'veg' && item.dietaryType === 'Non-Veg') {
    return { eligible: false, reason: 'Veg Guardrail: Non-Veg blocked' };
  }

  const terms = [
    ...(item.allergens || []),
    ...(item.ingredients || []),
  ].map((t) => String(t).toLowerCase());

  for (const allergy of member.allergies || []) {
    const clean = allergy.trim().toLowerCase();
    if (clean && terms.some((t) => t.includes(clean) || clean.includes(t))) {
      return { eligible: false, reason: `Contains allergen: ${allergy}` };
    }
  }

  for (const excluded of member.excludedIngredients || []) {
    const clean = excluded.trim().toLowerCase();
    if (clean && terms.some((t) => t.includes(clean) || clean.includes(t))) {
      return { eligible: false, reason: `Excluded ingredient: ${excluded}` };
    }
  }

  const missingAllergenInfo =
    (member.allergies || []).length > 0 &&
    (!item.allergens || item.allergens.length === 0);

  return {
    eligible: true,
    missingAllergenInfo,
  };
}

export default function DishSwapModal({
  isOpen,
  onClose,
  member,
  currentDish,
  restaurant,
  restaurantMenu,
  currentGroupTotal = 0,
  groupBudget = 0,
  isSaving,
  onSelectDish,
}) {
  const [filterMode, setFilterMode] = useState('all'); // 'all' | 'Veg' | 'Non-Veg' | 'Vegan'
  const [modalError, setModalError] = useState('');

  const availableItems = useMemo(
    () => restaurantMenu?.available || [],
    [restaurantMenu]
  );
  const unavailableItems = useMemo(
    () => restaurantMenu?.unavailable || [],
    [restaurantMenu]
  );

  const combinedItems = useMemo(
    () => [
      ...availableItems.map((d) => ({ ...d, available: true })),
      ...unavailableItems.map((d) => ({ ...d, available: false })),
    ],
    [availableItems, unavailableItems]
  );

  const filteredItems = useMemo(() => {
    if (filterMode === 'all') return combinedItems;
    return combinedItems.filter((d) => d.dietaryType === filterMode);
  }, [combinedItems, filterMode]);

  if (!isOpen || !member) return null;

  const handleTryPick = async (dish) => {
    if (isSaving) return;
    setModalError('');

    if (dish.available !== true) {
      setModalError(`"${dish.itemName}" is currently unavailable and cannot be selected.`);
      return;
    }

    const result = await onSelectDish(member.id, dish._id);
    if (!result?.ok) {
      setModalError(result?.reason || 'Dish replacement failed on backend validation.');
      return;
    }
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
      <div className="bg-white w-full max-w-2xl rounded-3xl shadow-2xl border border-[#EFE6DC] overflow-hidden flex flex-col max-h-[88vh]">
        {/* Header */}
        <div className="px-6 py-4 bg-[#FFF7EE] border-b border-[#EFE6DC] flex items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="font-display font-extrabold text-lg text-[#1C1C1E]">
                Swap Dish for {member.name}
              </h3>
              <DietaryBadge type={member.dietary} short />
            </div>
            <p className="text-xs text-gray-600 mt-1">
              From <strong>{restaurant?.restaurantName}</strong> • Individual target:{' '}
              <strong className="tabular-nums">₹{member.budget}</strong>
            </p>
            {(member.allergies?.length > 0 || member.excludedIngredients?.length > 0) && (
              <p className="text-[11px] text-[#9A4200] mt-1">
                {member.allergies?.length > 0 &&
                  `Allergies: ${member.allergies.join(', ')} `}
                {member.excludedIngredients?.length > 0 &&
                  `• Excluded: ${member.excludedIngredients.join(', ')}`}
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-full bg-white border border-[#EFE6DC] text-gray-600 hover:text-[#1C1C1E] cursor-pointer"
            aria-label="Close dish replacement dialog"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Dietary Guardrail Banner */}
        {member.dietary === 'veg' && (
          <div className="px-6 py-2.5 bg-[#E7F7F2] border-b border-[#B6E6D6] flex items-center gap-2 text-xs font-medium text-[#0F8A65]">
            <Lock className="w-4 h-4 shrink-0" />
            <span>
              Vegetarian Guardrail Active: Non-Veg dishes and unavailable items are blocked and
              revalidated on the backend.
            </span>
          </div>
        )}

        {modalError && (
          <div className="px-6 py-2.5 bg-[#FEF2F2] border-b border-[#FECACA] flex items-center gap-2 text-xs font-semibold text-[#B91C1C]">
            <ShieldAlert className="w-4 h-4 shrink-0" />
            <span>{modalError}</span>
          </div>
        )}

        {/* Filter Bar */}
        <div className="px-6 py-3 border-b border-[#F3ECE4] flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-1.5 flex-wrap">
            {['all', 'Veg', 'Non-Veg', 'Vegan'].map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setFilterMode(mode)}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                  filterMode === mode
                    ? 'bg-[#1C1C1E] text-white'
                    : 'bg-[#FFF7EE] text-gray-700 hover:bg-[#FCEAD7]'
                }`}
              >
                {mode === 'all' ? 'All Menu Items' : mode}
              </button>
            ))}
          </div>

          {currentDish && (
            <span className="text-xs text-gray-500">
              Current: <strong className="text-[#1C1C1E]">{currentDish.itemName}</strong> (₹
              {currentDish.unitPrice})
            </span>
          )}
        </div>

        {/* Dish List */}
        <div className="p-6 overflow-y-auto space-y-3">
          {filteredItems.length === 0 ? (
            <p className="text-sm text-gray-500 text-center py-6">
              No menu items match this filter for {restaurant?.restaurantName}.
            </p>
          ) : (
            filteredItems.map((dish) => {
              const isSelected =
                currentDish?.menuItemId &&
                String(currentDish.menuItemId) === String(dish._id);
              const safety = checkLocalSafetyPreview(member, dish);
              const delta = currentDish ? dish.price - currentDish.unitPrice : dish.price;
              const projectedGroupTotal = currentGroupTotal + delta;
              const exceedsGroupBudget =
                groupBudget > 0 && projectedGroupTotal > groupBudget;

              return (
                <div
                  key={dish._id}
                  onClick={() => handleTryPick(dish)}
                  className={`flex items-center justify-between gap-4 p-3.5 rounded-2xl border transition-all ${
                    !dish.available
                      ? 'bg-gray-50 border-gray-200 opacity-55 cursor-not-allowed'
                      : !safety.eligible
                      ? 'bg-red-50/40 border-red-200 opacity-75 cursor-not-allowed'
                      : isSelected
                      ? 'bg-[#FFF3E8] border-[#FC8019] shadow-sm cursor-pointer'
                      : 'bg-white border-[#EFE6DC] hover:border-[#FC8019]/60 hover:shadow-sm cursor-pointer'
                  }`}
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <img
                      src={dish.imageUrl || '/images/combo-biryani.jpg'}
                      alt={dish.itemName}
                      className="w-16 h-16 rounded-xl object-cover shrink-0 border border-[#EFE6DC]"
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <DietaryIcon type={toIconType(dish.dietaryType)} />
                        <h4 className="font-display font-bold text-sm text-[#1C1C1E] truncate">
                          {dish.itemName}
                        </h4>
                        <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-gray-100 text-gray-600">
                          {dish.dietaryType}
                        </span>
                        {!dish.available && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-gray-200 text-gray-700 text-[10px] font-bold">
                            <Ban className="w-2.5 h-2.5" /> Unavailable
                          </span>
                        )}
                        {dish.available && !safety.eligible && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-red-100 text-red-700 text-[10px] font-bold">
                            <Lock className="w-2.5 h-2.5" /> {safety.reason}
                          </span>
                        )}
                        {dish.available && safety.eligible && !isSelected && exceedsGroupBudget && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold">
                            <AlertTriangle className="w-2.5 h-2.5" /> Over group budget (+₹
                            {projectedGroupTotal - groupBudget})
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-gray-500 mt-0.5 line-clamp-2">
                        {dish.description || dish.category}
                      </p>
                      <div className="flex flex-wrap items-center gap-2 mt-1.5 text-[11px] text-gray-500">
                        <span className="px-2 py-0.5 rounded-md bg-[#FFF7EE] text-[#9A4200] font-medium">
                          {dish.category}
                        </span>
                        {dish.allergens?.length > 0 ? (
                          <span>Allergens: {dish.allergens.join(', ')}</span>
                        ) : (
                          member.allergies?.length > 0 && (
                            <span className="inline-flex items-center gap-1 text-amber-700 font-semibold">
                              <AlertTriangle className="w-3 h-3" /> Allergens not listed
                            </span>
                          )
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="text-right shrink-0 space-y-1">
                    <p className="font-display font-extrabold text-base text-[#1C1C1E] tabular-nums">
                      ₹{dish.price}
                    </p>
                    {currentDish && !isSelected && safety.eligible && (
                      <p
                        className={`text-[11px] font-semibold tabular-nums ${
                          delta > 0
                            ? 'text-[#D9381E]'
                            : delta < 0
                            ? 'text-[#0F8A65]'
                            : 'text-gray-500'
                        }`}
                      >
                        {delta > 0
                          ? `+₹${delta}`
                          : delta < 0
                          ? `-₹${Math.abs(delta)}`
                          : 'Same price'}
                      </p>
                    )}

                    {isSelected ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#FC8019] text-white text-xs font-semibold">
                        <Check className="w-3.5 h-3.5" /> Current
                      </span>
                    ) : !dish.available ? (
                      <span className="inline-block text-[11px] font-semibold text-gray-500">
                        Unavailable
                      </span>
                    ) : !safety.eligible ? (
                      <span className="inline-block text-[11px] font-semibold text-red-600">
                        Blocked
                      </span>
                    ) : (
                      <button
                        type="button"
                        disabled={isSaving}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleTryPick(dish);
                        }}
                        className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#1C1C1E] hover:bg-[#FC8019] disabled:opacity-50 text-white text-xs font-semibold transition-colors cursor-pointer"
                      >
                        {isSaving ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          'Select'
                        )}
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
