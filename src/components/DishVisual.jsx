import { useState } from 'react';
import {
  Coffee,
  Cookie,
  CupSoda,
  Flame,
  IceCreamCone,
  Leaf,
  Salad,
  Soup,
  UtensilsCrossed,
} from 'lucide-react';
import { resolveDishImage } from '../utils/dishImages';

function renderCategoryIcon(itemName = '', category = '', role = '', iconClass = 'w-6 h-6') {
  const text = `${itemName} ${category} ${role}`.toLowerCase();
  if (text.includes('coffee') || text.includes('tea')) return <Coffee className={iconClass} />;
  if (
    text.includes('buttermilk') ||
    text.includes('juice') ||
    text.includes('rose milk') ||
    text.includes('lassi') ||
    text.includes('drink') ||
    text.includes('cooler') ||
    text.includes('beverage')
  ) {
    return <CupSoda className={iconClass} />;
  }
  if (
    text.includes('payasam') ||
    text.includes('jamun') ||
    text.includes('ice cream') ||
    text.includes('dessert') ||
    text.includes('sweet')
  ) {
    return <IceCreamCone className={iconClass} />;
  }
  if (text.includes('appalam') || text.includes('vada') || text.includes('pickle')) {
    return <Cookie className={iconClass} />;
  }
  if (
    text.includes('sambar') ||
    text.includes('rasam') ||
    text.includes('salna') ||
    text.includes('kurma') ||
    text.includes('kootu') ||
    text.includes('gravy') ||
    text.includes('curry') ||
    text.includes('chutney') ||
    text.includes('raita') ||
    text.includes('curd')
  ) {
    return <Soup className={iconClass} />;
  }
  if (text.includes('poriyal') || text.includes('salad')) return <Salad className={iconClass} />;
  if (text.includes('biryani') || text.includes('kothu') || text.includes('spicy')) {
    return <Flame className={iconClass} />;
  }
  if (role === 'Side Dish') return <Soup className={iconClass} />;
  return <UtensilsCrossed className={iconClass} />;
}

/**
 * Displays a verified dish-specific photo when genuinely available.
 * Otherwise renders a clean branded card with the dish name/label and a
 * category-appropriate icon (never a mismatched or generic food photo).
 */
export default function DishVisual({
  item,
  itemName,
  dietaryType,
  category = '',
  role = '',
  className = 'w-full h-40',
  rounded = 'rounded-2xl',
  showLabel = true,
  compact = false,
}) {
  const resolvedName = itemName || item?.itemName || item?.name || 'Dish';
  const resolvedDiet = dietaryType || item?.dietaryType || item?.dietary || 'Veg';
  const isNonVeg = String(resolvedDiet).toLowerCase() === 'non-veg';

  const imgSrc = resolveDishImage(
    item || { itemName: resolvedName, dietaryType: resolvedDiet, category }
  );
  const [failedSrc, setFailedSrc] = useState(null);
  const showImage = Boolean(imgSrc) && failedSrc !== imgSrc;

  if (showImage) {
    return (
      <div className={`relative overflow-hidden bg-[#F7EFE6] ${rounded} ${className}`}>
        <img
          src={imgSrc}
          alt={resolvedName}
          loading="lazy"
          onError={() => setFailedSrc(imgSrc)}
          className="w-full h-full object-cover object-center transition-transform duration-300"
        />
      </div>
    );
  }

  return (
    <div
      className={`relative overflow-hidden flex flex-col items-center justify-center text-center border ${rounded} ${className} ${
        isNonVeg
          ? 'bg-gradient-to-br from-[#FFF4F1] via-[#FDECE7] to-[#FADCD3] border-[#F3CBC0]'
          : 'bg-gradient-to-br from-[#F4FCF8] via-[#E8F7F0] to-[#FFF4E8] border-[#CFE8DC]'
      }`}
      role="img"
      aria-label={resolvedName}
    >
      <div
        className={`flex items-center justify-center rounded-2xl shadow-sm bg-white/90 border ${
          compact ? 'w-9 h-9' : 'w-12 h-12'
        } ${
          isNonVeg ? 'border-[#F3CBC0] text-[#D9381E]' : 'border-[#CBE8DA] text-[#0F8A65]'
        }`}
      >
        {renderCategoryIcon(
          resolvedName,
          category || item?.category,
          role || item?.role,
          compact ? 'w-4 h-4' : 'w-6 h-6'
        )}
      </div>

      {showLabel && (
        <div className={`px-3 ${compact ? 'mt-1' : 'mt-2.5'} max-w-full`}>
          <p
            className={`font-display font-bold text-[#1C1C1E] leading-tight line-clamp-2 ${
              compact ? 'text-[10px]' : 'text-xs'
            }`}
          >
            {resolvedName}
          </p>
          {!compact && (
            <span
              className={`mt-1 inline-flex items-center gap-1 text-[10px] font-semibold ${
                isNonVeg ? 'text-[#D9381E]' : 'text-[#0F8A65]'
              }`}
            >
              {!isNonVeg && <Leaf className="w-2.5 h-2.5" />}
              {role || (isNonVeg ? 'Non-Veg Dish' : 'Veg Dish')}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
