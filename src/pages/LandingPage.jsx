import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Heart,
  Store,
  Users,
  UtensilsCrossed,
} from 'lucide-react';
import {
  BurgerSticker,
  DrinkSticker,
  FriesSticker,
  HeroBackdropShapes,
  PizzaSticker,
  SparkleIcon,
} from '../components/HeroFoodStickers';

const FEATURE_STRIP = [
  {
    icon: Store,
    title: 'One Restaurant',
    description: 'One Order',
  },
  {
    icon: Users,
    title: 'Everyone Gets',
    description: 'What They Love',
  },
  {
    icon: Heart,
    title: 'Respects Preferences',
    description: '& Budgets',
  },
  {
    icon: UtensilsCrossed,
    title: 'Smart Combos',
    description: 'Save More',
  },
];

export default function LandingPage() {
  return (
    <div className="bg-[#FFFBF5] overflow-x-clip">
      {/* Main Hero Section */}
      <section className="relative pt-10 sm:pt-14 lg:pt-20 pb-10 sm:pb-14 lg:pb-16">
        {/* Soft warm ambient background glow */}
        <div
          className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 w-[900px] h-[420px] rounded-full bg-[#FFE9D4]/45 blur-3xl"
          aria-hidden="true"
        />

        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-10 xl:gap-14 items-center">
            {/* Left Column: Headline, Subtitle & Primary CTA */}
            <div className="lg:col-span-5 space-y-6 sm:space-y-7 text-center lg:text-left">
              <h1 className="font-display font-extrabold text-[36px] sm:text-5xl lg:text-[42px] xl:text-[48px] leading-[1.1] tracking-tight text-[#1C1C1E]">
                <span className="block">Different Tastes.</span>
                <span className="block text-[#FC8019] mt-1 lg:whitespace-nowrap">
                  One Smart Combo.
                </span>
              </h1>

              <p className="text-base sm:text-lg text-[#4B5563] leading-relaxed max-w-md mx-auto lg:mx-0">
                Bring everyone&apos;s tastes, dietary needs, and budgets together
                into one effortless restaurant order.
              </p>

              <div className="pt-1 flex justify-center lg:justify-start">
                <Link
                  to="/setup"
                  className="group inline-flex items-center gap-2.5 px-8 py-4 rounded-full bg-[#FC8019] hover:bg-[#E86F0A] text-white font-display font-bold text-base shadow-[0_12px_28px_-6px_rgba(252,128,25,0.5)] hover:shadow-[0_16px_32px_-6px_rgba(232,111,10,0.55)] hover:-translate-y-0.5 active:translate-y-0 transition-all duration-200"
                >
                  <span>Create Your Group</span>
                  <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-1" />
                </Link>
              </div>
            </div>

            {/* Right Column: Overhead Feast Photo + Decorative Food Stickers */}
            <div className="lg:col-span-7 flex justify-center lg:justify-end">
              <div className="relative w-full max-w-[660px] px-4 py-6 sm:px-7 sm:py-8 lg:px-8">
                {/* Organic curved orange shapes behind image */}
                <HeroBackdropShapes />

                {/* Main 16:10 overhead photograph */}
                <div className="relative z-10 animate-hero-enter rounded-[24px] sm:rounded-[30px] overflow-hidden border-[5px] sm:border-[6px] border-white shadow-[0_24px_55px_-16px_rgba(28,28,30,0.22)] bg-[#FFF3E8] aspect-[16/10]">
                  <img
                    src="/images/hero-feast.jpg"
                    alt="Friends sharing Indian dishes including biryani, naan, paneer curry, snacks, and drinks around a dining table"
                    className="w-full h-full object-cover"
                  />
                </div>

                {/* Burger Sticker — left-middle edge */}
                <div className="absolute z-20 left-0 sm:left-1 top-1/2 -translate-y-1/2 pointer-events-none select-none">
                  <BurgerSticker
                    className="w-12 sm:w-[70px] lg:w-[78px] animate-sticker-a"
                    style={{ '--sticker-rot': '-11deg' }}
                  />
                </div>

                {/* Cold Drink Illustration — top edge */}
                <DrinkSticker
                  className="absolute z-20 right-10 sm:right-16 lg:right-20 -top-1 sm:-top-1 w-11 sm:w-[60px] lg:w-[68px] animate-sticker-b pointer-events-none select-none"
                  style={{ '--sticker-rot': '10deg' }}
                />

                {/* Fries Sticker — top-left corner */}
                <FriesSticker
                  className="absolute z-20 left-8 sm:left-12 -top-0.5 sm:top-0 w-10 sm:w-[54px] lg:w-[60px] animate-sticker-c pointer-events-none select-none"
                  style={{ '--sticker-rot': '-13deg' }}
                />

                {/* Pizza Slice Sticker — bottom-right corner */}
                <PizzaSticker
                  className="absolute z-20 right-0 sm:right-1 bottom-0 sm:bottom-1 w-12 sm:w-[72px] lg:w-[80px] animate-sticker-d pointer-events-none select-none"
                  style={{ '--sticker-rot': '12deg' }}
                />

                {/* Subtle hand-drawn sparkles */}
                <SparkleIcon
                  className="absolute z-20 top-7 left-1 sm:top-10 sm:left-4 w-4 sm:w-5 animate-sparkle pointer-events-none"
                  color="#FC8019"
                />
                <SparkleIcon
                  className="absolute z-20 top-12 right-1 sm:top-16 sm:right-2 w-3.5 sm:w-4 animate-sparkle-delayed pointer-events-none"
                  color="#FF9F4A"
                />
                <SparkleIcon
                  className="absolute z-20 bottom-2 left-10 sm:bottom-3 sm:left-14 w-3.5 sm:w-5 animate-sparkle-delayed pointer-events-none"
                  color="#FC8019"
                />
                <SparkleIcon
                  className="hidden sm:block absolute z-20 -bottom-1 right-24 w-3.5 animate-sparkle pointer-events-none"
                  color="#FFB066"
                />
              </div>
            </div>
          </div>

          {/* Horizontal Feature Strip Below Hero */}
          <div className="mt-14 sm:mt-16 lg:mt-20 pt-9 sm:pt-10 border-t border-[#F0E4D7]">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-x-6 gap-y-8">
              {FEATURE_STRIP.map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.title}
                    className="flex flex-col sm:flex-row items-center sm:items-center text-center sm:text-left gap-3 sm:gap-3.5"
                  >
                    <div className="w-11 h-11 rounded-2xl bg-[#FFF1E2] text-[#FC8019] flex items-center justify-center shrink-0">
                      <Icon className="w-5 h-5" strokeWidth={2} />
                    </div>
                    <div className="leading-snug">
                      <h2 className="font-display font-bold text-sm sm:text-[15px] text-[#1C1C1E]">
                        {item.title}
                      </h2>
                      <p className="text-xs sm:text-[13px] text-[#6B7280] mt-0.5">
                        {item.description}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
