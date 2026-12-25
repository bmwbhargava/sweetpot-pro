import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import { auth, db, googleProvider, handleFirestoreError, testConnection } from '../lib/firebase';
import {
  BUSINESS_INFO,
  DEFAULT_STORE_SETTINGS,
  DEMO_DELIVERY_AREAS,
  DEMO_PRODUCTS,
} from '../lib/seedData';
import {
  AppView,
  CartItem,
  CategoryId,
  Coupon,
  DeliveryArea,
  Language,
  OperationType,
  Product,
  PublicServerConfig,
  StoreSettings,
  UserProfile,
  UserRole,
} from '../types';

interface Toast {
  id: number;
  message: string;
  tone: 'info' | 'success' | 'error';
}

interface AppContextValue {
  view: AppView;
  navigate: (view: AppView) => void;
  lang: Language;
  setLang: (lang: Language) => void;
  authReady: boolean;
  user: User | null;
  role: UserRole;
  profile: UserProfile | null;
  loginWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  products: Product[];
  productsLoading: boolean;
  usingDemoCatalog: boolean;
  reloadCatalog: () => Promise<void>;
  deliveryAreas: DeliveryArea[];
  reloadDeliveryAreas: () => Promise<void>;
  storeSettings: StoreSettings;
  reloadSettings: () => Promise<void>;
  serverConfig: PublicServerConfig;
  cart: CartItem[];
  cartCount: number;
  cartOpen: boolean;
  setCartOpen: (open: boolean) => void;
  addToCart: (product: Product, variantLabel?: string, price?: number, qty?: number) => void;
  updateCartQty: (productId: string, variantLabel: string, qty: number) => void;
  removeFromCart: (productId: string, variantLabel: string) => void;
  clearCart: () => void;
  appliedCoupon: Coupon | null;
  setAppliedCoupon: (coupon: Coupon | null) => void;
  selectedProduct: Product | null;
  setSelectedProduct: (product: Product | null) => void;
  selectedCategory: CategoryId | 'all';
  setSelectedCategory: (cat: CategoryId | 'all') => void;
  notify: (message: string, tone?: 'info' | 'success' | 'error') => void;
  toasts: Toast[];
  dismissToast: (id: number) => void;
  mapsQuotaExceeded: boolean;
}

const AppContext = createContext<AppContextValue | null>(null);
const CART_STORAGE_KEY = 'sweetpot_cart_v1';
const LANG_STORAGE_KEY = 'sweetpot_lang_v1';

const DEFAULT_SERVER_CONFIG: PublicServerConfig = {
  razorpayConfigured: false,
  razorpayKeyId: null,
  whatsappApiConfigured: false,
  mapsConfigured: Boolean(import.meta.env.VITE_GOOGLE_MAPS_API_KEY),
  whatsappNumber: BUSINESS_INFO.whatsappNumber,
};

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [view, setView] = useState<AppView>(() => {
    const hash = window.location.hash.replace('#', '') as AppView;
    const valid: AppView[] = [
      'home', 'shop', 'water', 'honey', 'microgreens',
      'subscriptions', 'checkout', 'about', 'contact',
      'account', 'admin', 'delivery',
    ];
    return valid.includes(hash) ? hash : 'home';
  });
  const [lang, setLangState] = useState<Language>(() => {
    try {
      const saved = localStorage.getItem(LANG_STORAGE_KEY);
      return saved === 'kn' ? 'kn' : 'en';
    } catch {
      return 'en';
    }
  });
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [role, setRole] = useState<UserRole>('customer');
  const [profile, setProfile] = useState<UserProfile | null>(null);

  const [products, setProducts] = useState<Product[]>(DEMO_PRODUCTS);
  const [productsLoading, setProductsLoading] = useState(true);
  const [usingDemoCatalog, setUsingDemoCatalog] = useState(true);
  const [deliveryAreas, setDeliveryAreas] = useState<DeliveryArea[]>(DEMO_DELIVERY_AREAS);
  const [storeSettings, setStoreSettings] = useState<StoreSettings>(DEFAULT_STORE_SETTINGS);
  const [serverConfig, setServerConfig] = useState<PublicServerConfig>(DEFAULT_SERVER_CONFIG);

  const [cart, setCart] = useState<CartItem[]>(() => {
    try {
      const raw = localStorage.getItem(CART_STORAGE_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });
  const [cartOpen, setCartOpen] = useState(false);
  const [appliedCoupon, setAppliedCoupon] = useState<Coupon | null>(null);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<CategoryId | 'all'>('all');
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);

  const notify = useCallback((message: string, tone: 'info' | 'success' | 'error' = 'info') => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev.slice(-3), { id, message, tone }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 3600);
  }, []);

  const dismissToast = useCallback((id: number) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const setLang = useCallback((next: Language) => {
    setLangState(next);
    try {
      localStorage.setItem(LANG_STORAGE_KEY, next);
    } catch {
      // ignore storage errors
    }
  }, []);

  const navigate = useCallback((next: AppView) => {
    setView(next);
    if (next === 'water' || next === 'honey' || next === 'microgreens') {
      setSelectedCategory(next);
    } else if (next === 'shop') {
      setSelectedCategory('all');
    }
    window.location.hash = next === 'home' ? '' : next;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  useEffect(() => {
    const onHash = () => {
      const hash = window.location.hash.replace('#', '') as AppView;
      if (!hash) {
        setView('home');
        return;
      }
      const valid: AppView[] = [
        'home', 'shop', 'water', 'honey', 'microgreens',
        'subscriptions', 'checkout', 'about', 'contact',
        'account', 'admin', 'delivery',
      ];
      if (valid.includes(hash)) setView(hash);
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  useEffect(() => {
    const onQuota = () => setMapsQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuota);
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    } catch {
      // ignore storage errors
    }
  }, [cart]);

  // Startup Firestore connectivity check + public server config
  useEffect(() => {
    void testConnection();
    fetch('/api/config/public')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data) setServerConfig(data);
      })
      .catch(() => {
        // leave defaults
      });
  }, []);

  const reloadCatalog = useCallback(async () => {
    setProductsLoading(true);
    try {
      const snap = await getDocs(query(collection(db, 'products'), limit(100)));
      if (!snap.empty) {
        const list = snap.docs.map((d) => ({ ...(d.data() as Product), id: d.id }));
        setProducts(list);
        setUsingDemoCatalog(list.every((p) => p.isDemo));
      } else {
        setProducts(DEMO_PRODUCTS);
        setUsingDemoCatalog(true);
      }
    } catch {
      setProducts(DEMO_PRODUCTS);
      setUsingDemoCatalog(true);
    } finally {
      setProductsLoading(false);
    }
  }, []);

  const reloadDeliveryAreas = useCallback(async () => {
    try {
      const snap = await getDocs(query(collection(db, 'deliveryAreas'), limit(100)));
      if (!snap.empty) {
        setDeliveryAreas(snap.docs.map((d) => ({ ...(d.data() as DeliveryArea), id: d.id })));
      } else {
        setDeliveryAreas(DEMO_DELIVERY_AREAS);
      }
    } catch {
      setDeliveryAreas(DEMO_DELIVERY_AREAS);
    }
  }, []);

  const reloadSettings = useCallback(async () => {
    try {
      const snap = await getDoc(doc(db, 'settings', 'store'));
      if (snap.exists()) {
        setStoreSettings({ ...DEFAULT_STORE_SETTINGS, ...(snap.data() as StoreSettings) });
      }
    } catch {
      // keep defaults
    }
  }, []);

  useEffect(() => {
    void reloadCatalog();
    void reloadDeliveryAreas();
    void reloadSettings();
  }, [reloadCatalog, reloadDeliveryAreas, reloadSettings]);

  const loadUserRoleAndProfile = useCallback(async (firebaseUser: User) => {
    try {
      let resolvedRole: UserRole = 'customer';
      if (
        firebaseUser.emailVerified &&
        firebaseUser.email?.toLowerCase() === BUSINESS_INFO.adminEmail.toLowerCase()
      ) {
        resolvedRole = 'admin';
      } else {
        try {
          const adminDoc = await getDoc(doc(db, 'admins', firebaseUser.uid));
          if (adminDoc.exists()) {
            resolvedRole = 'admin';
          } else {
            const staffDoc = await getDoc(doc(db, 'deliveryStaff', firebaseUser.uid));
            if (staffDoc.exists()) resolvedRole = 'delivery';
          }
        } catch {
          resolvedRole = 'customer';
        }
      }
      setRole(resolvedRole);

      const userRef = doc(db, 'users', firebaseUser.uid);
      const userSnap = await getDoc(userRef);
      if (userSnap.exists()) {
        setProfile(userSnap.data() as UserProfile);
      } else {
        const newProfile: UserProfile = {
          uid: firebaseUser.uid,
          displayName: firebaseUser.displayName || firebaseUser.email?.split('@')[0] || 'Customer',
          email: firebaseUser.email || '',
          phone: firebaseUser.phoneNumber || '',
          addresses: [],
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        try {
          await setDoc(userRef, newProfile);
          setProfile({ ...newProfile, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() });
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, `users/${firebaseUser.uid}`);
        }
      }
    } catch (err) {
      console.error('Failed to load user profile:', err);
    }
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      if (nextUser) {
        await loadUserRoleAndProfile(nextUser);
      } else {
        setRole('customer');
        setProfile(null);
      }
      setAuthReady(true);
    });
    return unsub;
  }, [loadUserRoleAndProfile]);

  const refreshProfile = useCallback(async () => {
    if (!auth.currentUser) return;
    await loadUserRoleAndProfile(auth.currentUser);
  }, [loadUserRoleAndProfile]);

  const loginWithGoogle = useCallback(async () => {
    try {
      await signInWithPopup(auth, googleProvider);
      notify('Signed in successfully.', 'success');
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Sign-in cancelled.';
      notify(message, 'error');
    }
  }, [notify]);

  const logout = useCallback(async () => {
    try {
      await signOut(auth);
      notify('Signed out.', 'info');
      if (view === 'admin' || view === 'delivery' || view === 'account') {
        navigate('home');
      }
    } catch (err) {
      console.error(err);
    }
  }, [navigate, notify, view]);

  const addToCart = useCallback(
    (product: Product, variantLabel?: string, price?: number, qty = 1) => {
      if (!product.inStock || product.stock <= 0) {
        notify(`${product.name} is currently out of stock.`, 'error');
        return;
      }
      const chosenLabel = variantLabel || product.unitLabel;
      const chosenPrice = typeof price === 'number' ? price : product.price;
      const needsDeposit =
        product.category === 'water' && chosenLabel.toLowerCase().includes('new can');
      const depositAmt = needsDeposit ? storeSettings.waterCanDeposit : 0;

      setCart((prev) => {
        const idx = prev.findIndex(
          (i) => i.productId === product.id && i.variantLabel === chosenLabel
        );
        if (idx >= 0) {
          const updated = [...prev];
          updated[idx] = { ...updated[idx], quantity: Math.min(50, updated[idx].quantity + qty) };
          return updated;
        }
        return [
          ...prev,
          {
            productId: product.id,
            name: product.name,
            category: product.category,
            variantLabel: chosenLabel,
            price: chosenPrice,
            depositAmount: depositAmt,
            quantity: qty,
            imageUrl: product.imageUrl,
          },
        ];
      });
      notify(`Added ${product.name} to cart.`, 'success');
    },
    [notify, storeSettings.waterCanDeposit]
  );

  const updateCartQty = useCallback((productId: string, variantLabel: string, qty: number) => {
    setCart((prev) =>
      qty <= 0
        ? prev.filter((i) => !(i.productId === productId && i.variantLabel === variantLabel))
        : prev.map((i) =>
            i.productId === productId && i.variantLabel === variantLabel
              ? { ...i, quantity: Math.min(50, qty) }
              : i
          )
    );
  }, []);

  const removeFromCart = useCallback((productId: string, variantLabel: string) => {
    setCart((prev) =>
      prev.filter((i) => !(i.productId === productId && i.variantLabel === variantLabel))
    );
  }, []);

  const clearCart = useCallback(() => {
    setCart([]);
    setAppliedCoupon(null);
  }, []);

  const cartCount = useMemo(
    () => cart.reduce((sum, item) => sum + item.quantity, 0),
    [cart]
  );

  const value = useMemo<AppContextValue>(
    () => ({
      view,
      navigate,
      lang,
      setLang,
      authReady,
      user,
      role,
      profile,
      loginWithGoogle,
      logout,
      refreshProfile,
      products,
      productsLoading,
      usingDemoCatalog,
      reloadCatalog,
      deliveryAreas,
      reloadDeliveryAreas,
      storeSettings,
      reloadSettings,
      serverConfig,
      cart,
      cartCount,
      cartOpen,
      setCartOpen,
      addToCart,
      updateCartQty,
      removeFromCart,
      clearCart,
      appliedCoupon,
      setAppliedCoupon,
      selectedProduct,
      setSelectedProduct,
      selectedCategory,
      setSelectedCategory,
      notify,
      toasts,
      dismissToast,
      mapsQuotaExceeded,
    }),
    [
      view, navigate, lang, setLang, authReady, user, role, profile,
      loginWithGoogle, logout, refreshProfile, products, productsLoading,
      usingDemoCatalog, reloadCatalog, deliveryAreas, reloadDeliveryAreas,
      storeSettings, reloadSettings, serverConfig, cart, cartCount, cartOpen,
      addToCart, updateCartQty, removeFromCart, clearCart, appliedCoupon,
      selectedProduct, selectedCategory, notify, toasts, dismissToast, mapsQuotaExceeded,
    ]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
