/**
 * Playful die-cut SVG food stickers & organic orange backdrop shapes
 * used exclusively around the Home Page hero image.
 */

export function BurgerSticker({ className = '', style }) {
  return (
    <svg
      viewBox="0 0 96 86"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      style={style}
      aria-hidden="true"
    >
      {/* Die-cut white sticker backing */}
      <g filter="url(#cc-burger-shadow)">
        <path
          d="M12 46C12 24 27 10 48 10C69 10 84 24 84 46C86 50 86 57 82 61C82 69 75 76 66 76H30C21 76 14 69 14 61C10 57 10 50 12 46Z"
          fill="#FFFFFF"
          stroke="#FFFFFF"
          strokeWidth="6"
          strokeLinejoin="round"
        />
      </g>
      {/* Top bun */}
      <path
        d="M18 42C18 25 31 15 48 15C65 15 78 25 78 42C78 44.2 76.2 46 74 46H22C19.8 46 18 44.2 18 42Z"
        fill="#F4A236"
        stroke="#5B2C06"
        strokeWidth="2.4"
        strokeLinejoin="round"
      />
      {/* Bun highlight */}
      <path
        d="M27 32C30 24 37 20 45 20"
        stroke="#FFD584"
        strokeWidth="3"
        strokeLinecap="round"
      />
      {/* Sesame seeds */}
      <ellipse cx="38" cy="26" rx="2.4" ry="1.4" transform="rotate(-18 38 26)" fill="#FFF4D6" />
      <ellipse cx="52" cy="24" rx="2.4" ry="1.4" transform="rotate(14 52 24)" fill="#FFF4D6" />
      <ellipse cx="64" cy="31" rx="2.4" ry="1.4" transform="rotate(24 64 31)" fill="#FFF4D6" />
      <ellipse cx="47" cy="33" rx="2.2" ry="1.3" transform="rotate(-8 47 33)" fill="#FFF4D6" />
      {/* Lettuce wave */}
      <path
        d="M14 48C17 44 22 44 25 48C28 52 33 52 36 48C39 44 44 44 48 48C52 52 57 52 60 48C63 44 68 44 71 48C74 52 79 52 82 48"
        stroke="#36A44B"
        strokeWidth="5.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Tomato peeking out */}
      <rect x="20" y="49" width="56" height="5" rx="2.5" fill="#E64A2E" />
      {/* Melted cheese */}
      <path
        d="M17 52H79V56H66L58 63L51 56H17V52Z"
        fill="#FFC938"
        stroke="#5B2C06"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      {/* Patty */}
      <rect
        x="16"
        y="55"
        width="64"
        height="9"
        rx="4.5"
        fill="#6E3317"
        stroke="#461D0B"
        strokeWidth="2"
      />
      {/* Bottom bun */}
      <path
        d="M19 64H77C77 69 72 72 65 72H31C24 72 19 69 19 64Z"
        fill="#F4A236"
        stroke="#5B2C06"
        strokeWidth="2.4"
        strokeLinejoin="round"
      />
      <defs>
        <filter id="cc-burger-shadow" x="0" y="0" width="96" height="86" filterUnits="userSpaceOnUse">
          <feDropShadow dx="0" dy="4" stdDeviation="3.5" floodColor="#1C1C1E" floodOpacity="0.16" />
        </filter>
      </defs>
    </svg>
  );
}

export function PizzaSticker({ className = '', style }) {
  return (
    <svg
      viewBox="0 0 92 94"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      style={style}
      aria-hidden="true"
    >
      <g filter="url(#cc-pizza-shadow)">
        <path
          d="M18 22C34 11 58 11 74 22C78 25 79 30 77 35L49 82C47.5 84.5 44.5 84.5 43 82L15 35C13 30 14 25 18 22Z"
          fill="#FFFFFF"
          stroke="#FFFFFF"
          strokeWidth="7"
          strokeLinejoin="round"
        />
      </g>
      {/* Crust */}
      <path
        d="M17 26C33 14 59 14 75 26C77.5 28 77.5 32 74.5 34C59 25 33 25 17.5 34C14.5 32 14.5 28 17 26Z"
        fill="#E98E34"
        stroke="#5B2C06"
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
      {/* Melted cheese triangle */}
      <path
        d="M18.5 33C33 24 59 24 73.5 33L46 79.5L18.5 33Z"
        fill="#FFD14B"
        stroke="#5B2C06"
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
      {/* Tomato sauce rim */}
      <path
        d="M22.5 34.5C35 27.5 57 27.5 69.5 34.5"
        stroke="#E64A2E"
        strokeWidth="3.2"
        strokeLinecap="round"
      />
      {/* Pepperoni slices */}
      <circle cx="38" cy="44" r="5.5" fill="#D9381E" stroke="#7A1C0E" strokeWidth="1.5" />
      <circle cx="55" cy="43" r="5" fill="#D9381E" stroke="#7A1C0E" strokeWidth="1.5" />
      <circle cx="46" cy="59" r="5.2" fill="#D9381E" stroke="#7A1C0E" strokeWidth="1.5" />
      {/* Tiny basil leaf */}
      <path
        d="M47 41C50 37 54 37 55 40C52 43 48 43 47 41Z"
        fill="#36A44B"
        stroke="#1E662C"
        strokeWidth="1.2"
      />
      <circle cx="35" cy="36" r="1.4" fill="#FFF7D6" />
      <circle cx="62" cy="37" r="1.2" fill="#FFF7D6" />
      <defs>
        <filter id="cc-pizza-shadow" x="0" y="0" width="92" height="94" filterUnits="userSpaceOnUse">
          <feDropShadow dx="0" dy="4" stdDeviation="3.5" floodColor="#1C1C1E" floodOpacity="0.16" />
        </filter>
      </defs>
    </svg>
  );
}

export function DrinkSticker({ className = '', style }) {
  return (
    <svg
      viewBox="0 0 80 100"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      style={style}
      aria-hidden="true"
    >
      <g filter="url(#cc-drink-shadow)">
        <path
          d="M48 8L43 26H62C65 26 67 28.5 66 31.5L59 86C58.5 89 56 91 53 91H27C24 91 21.5 89 21 86L14 31.5C13 28.5 15 26 18 26H35L41 7C42 4 49 5 48 8Z"
          fill="#FFFFFF"
          stroke="#FFFFFF"
          strokeWidth="7"
          strokeLinejoin="round"
        />
      </g>
      {/* Straw */}
      <path
        d="M40 31L46 10L57 12"
        stroke="#FC8019"
        strokeWidth="4.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Cup body */}
      <path
        d="M20 35H60L54 85C53.7 86.7 52.2 88 50.5 88H29.5C27.8 88 26.3 86.7 26 85L20 35Z"
        fill="#FFF5E6"
        stroke="#5B2C06"
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
      {/* Drink fill */}
      <path
        d="M22.5 44H57.5L53 84C52.8 85 51.9 85.8 50.8 85.8H29.2C28.1 85.8 27.2 85 27 84L22.5 44Z"
        fill="#FC8019"
      />
      {/* Ice cubes */}
      <rect x="29" y="48" width="9" height="9" rx="2" transform="rotate(-12 29 48)" fill="#FFE7C7" opacity="0.88" />
      <rect x="42" y="55" width="9" height="9" rx="2" transform="rotate(14 42 55)" fill="#FFE7C7" opacity="0.82" />
      {/* Lime slice */}
      <circle cx="57" cy="36" r="7" fill="#36A44B" stroke="#1E662C" strokeWidth="1.6" />
      <circle cx="57" cy="36" r="4.5" fill="#C4F299" />
      {/* Dome lid */}
      <path
        d="M17 34C17 28 24 25 40 25C56 25 63 28 63 34Z"
        fill="#FFFFFF"
        stroke="#5B2C06"
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
      <rect x="17" y="32" width="46" height="5" rx="2.5" fill="#FFFFFF" stroke="#5B2C06" strokeWidth="2" />
      {/* Fizz bubbles */}
      <circle cx="34" cy="70" r="2" fill="#FFF3E0" />
      <circle cx="44" cy="76" r="1.5" fill="#FFF3E0" />
      <circle cx="38" cy="64" r="1.3" fill="#FFF3E0" />
      <defs>
        <filter id="cc-drink-shadow" x="0" y="0" width="80" height="100" filterUnits="userSpaceOnUse">
          <feDropShadow dx="0" dy="4" stdDeviation="3.5" floodColor="#1C1C1E" floodOpacity="0.16" />
        </filter>
      </defs>
    </svg>
  );
}

export function FriesSticker({ className = '', style }) {
  return (
    <svg
      viewBox="0 0 80 86"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      style={style}
      aria-hidden="true"
    >
      <g filter="url(#cc-fries-shadow)">
        <path
          d="M19 36L24 14H56L61 36L56 76H24L19 36Z"
          fill="#FFFFFF"
          stroke="#FFFFFF"
          strokeWidth="8"
          strokeLinejoin="round"
        />
      </g>
      {/* Golden fries */}
      <rect x="24" y="18" width="7" height="24" rx="2.5" transform="rotate(-12 24 18)" fill="#FFC83D" stroke="#8C5808" strokeWidth="1.6" />
      <rect x="33" y="12" width="7" height="28" rx="2.5" transform="rotate(-3 33 12)" fill="#FFD65C" stroke="#8C5808" strokeWidth="1.6" />
      <rect x="42" y="14" width="7" height="26" rx="2.5" transform="rotate(5 42 14)" fill="#FFC83D" stroke="#8C5808" strokeWidth="1.6" />
      <rect x="50" y="20" width="7" height="22" rx="2.5" transform="rotate(14 50 20)" fill="#FFD65C" stroke="#8C5808" strokeWidth="1.6" />
      {/* Classic carton */}
      <path
        d="M20 38C28 43 52 43 60 38L54 74C53.6 76 52 77 50 77H30C28 77 26.4 76 26 74L20 38Z"
        fill="#E94E28"
        stroke="#5B2C06"
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
      {/* Carton center stripe */}
      <path d="M35 42L36 76" stroke="#FFC83D" strokeWidth="2.6" strokeLinecap="round" opacity="0.85" />
      <path d="M45 42L44 76" stroke="#FFC83D" strokeWidth="2.6" strokeLinecap="round" opacity="0.85" />
      <circle cx="40" cy="57" r="5" fill="#FFC83D" />
      <defs>
        <filter id="cc-fries-shadow" x="0" y="0" width="80" height="86" filterUnits="userSpaceOnUse">
          <feDropShadow dx="0" dy="4" stdDeviation="3.5" floodColor="#1C1C1E" floodOpacity="0.16" />
        </filter>
      </defs>
    </svg>
  );
}

export function SparkleIcon({ className = '', color = '#FC8019' }) {
  return (
    <svg
      viewBox="0 0 28 28"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <path
        d="M14 2C14.8 9.2 18.8 13.2 26 14C18.8 14.8 14.8 18.8 14 26C13.2 18.8 9.2 14.8 2 14C9.2 13.2 13.2 9.2 14 2Z"
        fill={color}
      />
    </svg>
  );
}

export function HeroBackdropShapes() {
  return (
    <div className="pointer-events-none select-none absolute inset-0 overflow-visible" aria-hidden="true">
      {/* Main soft orange curved blob behind right/top */}
      <svg
        viewBox="0 0 600 460"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="w-[116%] h-[118%] -left-[8%] -top-[9%] absolute"
      >
        <path
          d="M126 52C228 8 424 -8 510 56C596 120 604 282 528 366C452 450 248 456 128 408C8 360 -20 220 28 130C52 84 82 70 126 52Z"
          fill="#FFE8D2"
        />
        <path
          d="M42 296C26 218 52 108 138 72C224 36 392 34 484 76"
          stroke="#FC8019"
          strokeWidth="3.5"
          strokeLinecap="round"
          strokeDasharray="10 12"
          opacity="0.45"
        />
        <path
          d="M558 176C574 264 532 368 446 404C380 432 296 436 220 424"
          stroke="#FC8019"
          strokeWidth="4"
          strokeLinecap="round"
          opacity="0.3"
        />
      </svg>

      {/* Solid bright orange curved accent pill peeking bottom-right behind image */}
      <div className="hidden sm:block absolute -bottom-4 -right-3 w-36 h-20 rounded-[36px] bg-[#FC8019]/90 rotate-[-8deg] shadow-lg shadow-[#FC8019]/20" />
      {/* Warm apricot curved arc peeking top-left behind image */}
      <div className="hidden sm:block absolute -top-4 -left-3 w-28 h-24 rounded-[36px] bg-[#FFBC7D]/60 rotate-[10deg]" />
    </div>
  );
}
