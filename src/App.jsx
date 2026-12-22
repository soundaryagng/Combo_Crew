import { useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { ComboProvider } from './context/ComboContext';
import Navbar from './components/Navbar';
import DemoBanner from './components/DemoBanner';
import StepProgress from './components/StepProgress';
import Footer from './components/Footer';
import LandingPage from './pages/LandingPage';
import GroupSetupPage from './pages/GroupSetupPage';
import ComboDiscoveryPage from './pages/ComboDiscoveryPage';
import ComboCustomizationPage from './pages/ComboCustomizationPage';
import OrderConfirmedPage from './pages/OrderConfirmedPage';

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

export default function App() {
  return (
    <ComboProvider>
      <BrowserRouter>
        <ScrollToTop />
        <div className="min-h-screen flex flex-col bg-[#FFFBF7] text-[#1C1C1E]">
          <Navbar />
          <DemoBanner />
          <StepProgress />
          <main className="flex-1">
            <Routes>
              <Route path="/" element={<LandingPage />} />
              <Route path="/setup" element={<GroupSetupPage />} />
              <Route path="/preferences" element={<Navigate to="/combos" replace />} />
              <Route path="/combos" element={<ComboDiscoveryPage />} />
              <Route path="/customize" element={<ComboCustomizationPage />} />
              <Route path="/order-confirmed" element={<OrderConfirmedPage />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </main>
          <Footer />
        </div>
      </BrowserRouter>
    </ComboProvider>
  );
}
