import { Link, useLocation } from 'react-router-dom';
import { FlaskConical, UtensilsCrossed } from 'lucide-react';

const CURRENT_YEAR = new Date().getFullYear();

export default function Footer() {
  const { pathname } = useLocation();

  if (pathname === '/') {
    return (
      <footer className="bg-[#1C1C1E] text-gray-300">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-8 pb-8 border-b border-white/10">
            <div className="space-y-2.5">
              <Link to="/" className="inline-flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-[#FC8019] flex items-center justify-center">
                  <UtensilsCrossed className="w-5 h-5 text-white" />
                </div>
                <span className="font-display font-extrabold text-xl text-white">
                  Combo<span className="text-[#FC8019]">Crew</span>
                </span>
              </Link>
              <p className="text-sm text-gray-400">
                Different Tastes. One Smart Combo.
              </p>
            </div>

            <nav className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-gray-400">
              <Link to="/setup" className="hover:text-[#FC8019] transition-colors">
                Group Setup
              </Link>
              <Link to="/combos" className="hover:text-[#FC8019] transition-colors">
                Smart Combos
              </Link>
              <Link to="/customize" className="hover:text-[#FC8019] transition-colors">
                Customize
              </Link>
            </nav>
          </div>

          <div className="pt-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-gray-500">
            <p>© {CURRENT_YEAR} ComboCrew. All rights reserved.</p>
            <p>Different Tastes. One Smart Combo.</p>
          </div>
        </div>
      </footer>
    );
  }

  if (
    pathname === '/setup' ||
    pathname === '/combos' ||
    pathname === '/customize' ||
    pathname === '/order-confirmed'
  ) {
    return (
      <footer className="border-t border-[#EFE6DC] bg-white/70 mt-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-gray-500">
          <p className="font-semibold text-[#1C1C1E]">
            Combo<span className="text-[#FC8019]">Crew</span>
          </p>
          <p>Different Tastes. One Smart Combo.</p>
          <p>© {CURRENT_YEAR} ComboCrew</p>
        </div>
      </footer>
    );
  }

  return (
    <footer className="bg-[#1C1C1E] text-gray-300 mt-20">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-8 pb-10 border-b border-white/10">
          <div className="md:col-span-2 space-y-3">
            <Link to="/" className="inline-flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-[#FC8019] flex items-center justify-center">
                <UtensilsCrossed className="w-5 h-5 text-white" />
              </div>
              <span className="font-display font-extrabold text-xl text-white">
                Combo<span className="text-[#FC8019]">Crew</span>
              </span>
            </Link>
            <p className="text-sm text-gray-400 max-w-md leading-relaxed">
              Different Tastes. One Smart Combo. Built for college squads who want
              individual dietary freedom inside one unified, budget-friendly restaurant order.
            </p>
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white/5 border border-white/10 text-xs text-amber-300">
              <FlaskConical className="w-3.5 h-3.5 shrink-0" />
              <span>
                Stage 1 Frontend Prototype — Sample restaurant data &amp; mock AI suggestions only.
              </span>
            </div>
          </div>

          <div>
            <h4 className="font-display font-bold text-white text-sm mb-3">
              Product Flow
            </h4>
            <ul className="space-y-2 text-sm text-gray-400">
              <li>
                <Link to="/" className="hover:text-[#FC8019] transition-colors">
                  Landing Page
                </Link>
              </li>
              <li>
                <Link to="/setup" className="hover:text-[#FC8019] transition-colors">
                  Group Setup
                </Link>
              </li>
              <li>
                <Link to="/combos" className="hover:text-[#FC8019] transition-colors">
                  Smart Combos
                </Link>
              </li>
              <li>
                <Link to="/customize" className="hover:text-[#FC8019] transition-colors">
                  Combo Customization
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h4 className="font-display font-bold text-white text-sm mb-3">
              Prototype Scope
            </h4>
            <ul className="space-y-2 text-xs text-gray-400 leading-relaxed">
              <li>• Independent prototype (no Swiggy API)</li>
              <li>• Simulated AI Smart Combo tags</li>
              <li>• Local React state &amp; sample menus</li>
              <li>• No real checkout or payments</li>
            </ul>
          </div>
        </div>

        <div className="pt-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-gray-500">
          <p>© {CURRENT_YEAR} ComboCrew Prototype. Built with React, Vite &amp; Tailwind CSS.</p>
          <p>Different Tastes. One Smart Combo.</p>
        </div>
      </div>
    </footer>
  );
}
