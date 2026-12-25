import { X } from 'lucide-react';
import { AppProvider, useApp } from './context/AppContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Navbar } from './components/Navbar';
import { Footer } from './components/Footer';
import { HomeView } from './components/HomeView';
import { ShopView } from './components/ShopView';
import { SubscriptionsView } from './components/SubscriptionsView';
import { CheckoutView } from './components/CheckoutView';
import { AboutView } from './components/AboutView';
import { ContactView } from './components/ContactView';
import { CustomerDashboard } from './components/CustomerDashboard';
import { AdminDashboard } from './components/AdminDashboard';
import { DeliveryDashboard } from './components/DeliveryDashboard';
import { CartDrawer } from './components/CartDrawer';
import { ProductDetailModal } from './components/ProductDetailModal';
import { WhatsAppFloat } from './components/WhatsAppFloat';

function AppShell() {
  const { view, mapsQuotaExceeded, toasts, dismissToast } = useApp();

  return (
    <div className="min-h-screen flex flex-col bg-[#101010] text-white">
      {mapsQuotaExceeded && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm no-print">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}

      <Navbar />

      <main className="flex-1">
        {view === 'home' && <HomeView />}
        {view === 'shop' && <ShopView />}
        {view === 'water' && <ShopView forcedCategory="water" />}
        {view === 'honey' && <ShopView forcedCategory="honey" />}
        {view === 'microgreens' && <ShopView forcedCategory="microgreens" />}
        {view === 'subscriptions' && <SubscriptionsView />}
        {view === 'checkout' && <CheckoutView />}
        {view === 'about' && <AboutView />}
        {view === 'contact' && <ContactView />}
        {view === 'account' && <CustomerDashboard />}
        {view === 'admin' && <AdminDashboard />}
        {view === 'delivery' && <DeliveryDashboard />}
      </main>

      <Footer />
      <CartDrawer />
      <ProductDetailModal />
      <WhatsAppFloat />

      {/* Toast Notifications */}
      <div className="fixed top-20 right-4 z-50 space-y-2 no-print max-w-sm">
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className={`px-4 py-3 text-xs border shadow-lg flex items-center justify-between gap-3 ${
              toast.tone === 'success'
                ? 'bg-[#13261a] border-[#285C36] text-white'
                : toast.tone === 'error'
                  ? 'bg-[#2a1414] border-red-500/50 text-red-100'
                  : 'bg-[#1c1c1c] border-white/15 text-white'
            }`}
          >
            <span>{toast.message}</span>
            <button
              onClick={() => dismissToast(toast.id)}
              className="text-white/60 hover:text-white cursor-pointer"
              aria-label="Dismiss"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppProvider>
        <AppShell />
      </AppProvider>
    </ErrorBoundary>
  );
}
