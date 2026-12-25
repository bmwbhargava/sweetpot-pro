import { useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Download, Plus, Printer, Trash2 } from 'lucide-react';
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import { useApp } from '../context/AppContext';
import { db, formatTimestamp, generateDocId, handleFirestoreError } from '../lib/firebase';
import { isSupabaseConfigured } from '../lib/supabase';
import {
  CATEGORY_ACCENTS,
  DEMO_COUPONS,
  DEMO_DELIVERY_AREAS,
  DEMO_PRODUCTS,
} from '../lib/seedData';
import {
  CategoryId,
  DeliveryArea,
  DeliveryStaff,
  Enquiry,
  MonthlyBill,
  OperationType,
  Order,
  Product,
  Subscription,
  UserProfile,
} from '../types';
import { AdminBookingsPanel } from './AdminBookingsPanel';

function exportToCsv(filename: string, rows: Record<string, string | number>[]) {
  if (rows.length === 0) return;
  const headers = Object.keys(rows[0]);
  const lines = [
    headers.join(','),
    ...rows.map((r) =>
      headers
        .map((h) => `"${String(r[h] ?? '').replace(/"/g, '""')}"`)
        .join(',')
    ),
  ];
  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function AdminDashboard() {
  const {
    user,
    role,
    loginWithGoogle,
    products,
    reloadCatalog,
    deliveryAreas,
    reloadDeliveryAreas,
    storeSettings,
    reloadSettings,
    serverConfig,
    notify,
  } = useApp();

  const [tab, setTab] = useState<'overview' | 'products' | 'orders' | 'customers' | 'delivery' | 'reports' | 'settings'>('orders');
  const [orders, setOrders] = useState<Order[]>([]);
  const [customers, setCustomers] = useState<UserProfile[]>([]);
  const [subs, setSubs] = useState<Subscription[]>([]);
  const [bills, setBills] = useState<MonthlyBill[]>([]);
  const [staff, setStaff] = useState<DeliveryStaff[]>([]);
  const [enquiries, setEnquiries] = useState<Enquiry[]>([]);
  const [seeding, setSeeding] = useState(false);

  // Product Form State
  const [editingProduct, setEditingProduct] = useState<Partial<Product> | null>(null);

  // Delivery Area Form
  const [newArea, setNewArea] = useState({ name: '', pinCode: '', city: 'Bengaluru', deliveryCharge: 40, freeAbove: 500, distanceKm: 5 });

  // Staff Form
  const [newStaff, setNewStaff] = useState({ uid: '', name: '', phone: '', email: '', zone: 'Sunkadakatte' });

  // Monthly Bill Form
  const [newBill, setNewBill] = useState({ userId: '', customerName: '', monthLabel: 'December 2026', cansDelivered: 15, amount: 450, paidAmount: 0 });

  // Settings Form
  const [settingsForm, setSettingsForm] = useState(storeSettings);

  useEffect(() => {
    setSettingsForm(storeSettings);
  }, [storeSettings]);

  const loadAdminData = async () => {
    if (!user || role !== 'admin') return;
    try {
      const [oS, cS, sS, bS, stS, eS] = await Promise.all([
        getDocs(query(collection(db, 'orders'), limit(100))),
        getDocs(query(collection(db, 'users'), limit(100))),
        getDocs(query(collection(db, 'subscriptions'), limit(100))),
        getDocs(query(collection(db, 'monthlyBills'), limit(100))),
        getDocs(query(collection(db, 'deliveryStaff'), limit(50))),
        getDocs(query(collection(db, 'enquiries'), limit(50))),
      ]);
      setOrders(oS.docs.map((d) => ({ ...(d.data() as Order), id: d.id })));
      setCustomers(cS.docs.map((d) => d.data() as UserProfile));
      setSubs(sS.docs.map((d) => ({ ...(d.data() as Subscription), id: d.id })));
      setBills(bS.docs.map((d) => ({ ...(d.data() as MonthlyBill), id: d.id })));
      setStaff(stS.docs.map((d) => d.data() as DeliveryStaff));
      setEnquiries(eS.docs.map((d) => ({ ...(d.data() as Enquiry), id: d.id })));
    } catch (err) {
      console.error('Admin load error:', err);
    }
  };

  useEffect(() => {
    void loadAdminData();
  }, [user, role]);

  const metrics = useMemo(() => {
    const validOrders = orders.filter((o) => o.status !== 'cancelled');
    const totalSales = validOrders.reduce((s, o) => s + (o.total || 0), 0);
    const pendingBookings = orders.filter((o) => o.status === 'pending' || o.status === 'confirmed').length;
    const deliveredOrders = orders.filter((o) => o.status === 'delivered').length;
    const pendingPayments = validOrders
      .filter((o) => o.paymentStatus !== 'paid')
      .reduce((s, o) => s + (o.total || 0), 0);
    const lowStock = products.filter((p) => p.stock < 15).length;
    return {
      totalSales,
      pendingBookings,
      deliveredOrders,
      pendingPayments,
      lowStock,
      totalCustomers: customers.length,
    };
  }, [orders, products, customers]);

  const chartData = useMemo(() => {
    const map: Record<string, number> = { water: 0, honey: 0, microgreens: 0 };
    orders
      .filter((o) => o.status !== 'cancelled')
      .forEach((o) => {
        o.items.forEach((i) => {
          map[i.category] = (map[i.category] || 0) + i.price * i.quantity;
        });
      });
    return [
      { category: 'Water', sales: map.water },
      { category: 'Honey', sales: map.honey },
      { category: 'Microgreens', sales: map.microgreens },
    ];
  }, [orders]);

  if (!user) {
    return (
      <div className="max-w-md mx-auto px-6 py-24 text-center">
        <p className="text-xs uppercase tracking-[0.2em] text-[#D4AF37] mb-3">Admin Access</p>
        <h1 className="font-display text-4xl font-semibold text-white mb-4">Owner Sign In</h1>
        <p className="text-sm text-white/65 mb-8">Sign in with your verified administrator Google account to manage Sweetpot Products.</p>
        <button onClick={loginWithGoogle} className="px-7 py-3 bg-[#D4AF37] text-[#101010] text-sm font-semibold cursor-pointer">
          Sign In with Google
        </button>
      </div>
    );
  }

  if (role !== 'admin') {
    return (
      <div className="max-w-lg mx-auto px-6 py-24 text-center">
        <h1 className="font-display text-3xl font-semibold text-white mb-3">Administrator Only</h1>
        <p className="text-sm text-white/65">
          This area is restricted to authorized administrators of Sweetpot Products.
        </p>
      </div>
    );
  }

  const seedInitialData = async () => {
    setSeeding(true);
    try {
      for (const p of DEMO_PRODUCTS) {
        await setDoc(doc(db, 'products', p.id), { ...p, updatedAt: serverTimestamp() });
      }
      for (const a of DEMO_DELIVERY_AREAS) {
        await setDoc(doc(db, 'deliveryAreas', a.id), { ...a, updatedAt: serverTimestamp() });
      }
      for (const c of DEMO_COUPONS) {
        await setDoc(doc(db, 'coupons', c.id), {
          code: c.code,
          discountType: c.discountType,
          value: c.value,
          minOrder: c.minOrder,
          active: c.active,
          updatedAt: serverTimestamp(),
        });
      }
      await reloadCatalog();
      await reloadDeliveryAreas();
      notify('Published initial catalog, delivery areas, and coupons to Firestore.', 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'products');
      notify('Could not seed database.', 'error');
    } finally {
      setSeeding(false);
    }
  };

  const saveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingProduct?.name) return;
    const id = editingProduct.id || generateDocId('prod');
    const payload = {
      id,
      name: editingProduct.name.trim(),
      nameKn: editingProduct.nameKn || '',
      category: (editingProduct.category || 'microgreens') as CategoryId,
      description: editingProduct.description || '',
      descriptionKn: editingProduct.descriptionKn || '',
      price: Number(editingProduct.price) || 0,
      unitLabel: editingProduct.unitLabel || '100g Container',
      depositAmount: Number(editingProduct.depositAmount) || 0,
      stock: Number(editingProduct.stock) || 0,
      inStock: editingProduct.inStock ?? true,
      bestSeller: editingProduct.bestSeller ?? false,
      imageUrl: editingProduct.imageUrl || CATEGORY_ACCENTS[(editingProduct.category || 'microgreens') as CategoryId].image,
      harvestDate: editingProduct.harvestDate || '',
      packingDate: editingProduct.packingDate || '',
      storageInstructions: editingProduct.storageInstructions || '',
      fssaiNumber: editingProduct.fssaiNumber || '',
      manufacturer: editingProduct.manufacturer || '',
      packer: editingProduct.packer || '',
      netQuantity: editingProduct.netQuantity || '',
      batchNumber: editingProduct.batchNumber || '',
      bestBefore: editingProduct.bestBefore || '',
      ingredients: editingProduct.ingredients || '',
      nutritionInfo: editingProduct.nutritionInfo || '',
      customerCare: editingProduct.customerCare || '',
      isDemo: false,
      updatedAt: serverTimestamp(),
    };
    try {
      await setDoc(doc(db, 'products', id), payload);
      setEditingProduct(null);
      await reloadCatalog();
      notify('Product saved.', 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `products/${id}`);
    }
  };

  const deleteProduct = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'products', id));
      await reloadCatalog();
      notify('Product deleted.', 'info');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `products/${id}`);
    }
  };

  const addDeliveryArea = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^[0-9]{6}$/.test(newArea.pinCode)) {
      notify('Enter a valid 6-digit PIN code.', 'error');
      return;
    }
    const id = generateDocId('area');
    const payload: DeliveryArea = {
      id,
      name: newArea.name.trim(),
      pinCode: newArea.pinCode.trim(),
      city: newArea.city.trim() || 'Bengaluru',
      deliveryCharge: Number(newArea.deliveryCharge) || 0,
      freeAbove: Number(newArea.freeAbove) || 0,
      distanceKm: Number(newArea.distanceKm) || 0,
      active: true,
      updatedAt: serverTimestamp(),
    };
    try {
      await setDoc(doc(db, 'deliveryAreas', id), payload);
      setNewArea({ name: '', pinCode: '', city: 'Bengaluru', deliveryCharge: 40, freeAbove: 500, distanceKm: 5 });
      await reloadDeliveryAreas();
      notify('Delivery area added.', 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `deliveryAreas/${id}`);
    }
  };

  const addStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newStaff.uid.trim() || !newStaff.name.trim()) return;
    try {
      await setDoc(doc(db, 'deliveryStaff', newStaff.uid.trim()), {
        uid: newStaff.uid.trim(),
        name: newStaff.name.trim(),
        phone: newStaff.phone.trim(),
        email: newStaff.email.trim(),
        zone: newStaff.zone.trim(),
        active: true,
        createdAt: serverTimestamp(),
      });
      setNewStaff({ uid: '', name: '', phone: '', email: '', zone: 'Sunkadakatte' });
      await loadAdminData();
      notify('Delivery staff account added.', 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `deliveryStaff/${newStaff.uid}`);
    }
  };

  const createBill = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newBill.userId.trim()) return;
    const id = generateDocId('bill');
    const amount = Number(newBill.amount) || 0;
    const paidAmount = Number(newBill.paidAmount) || 0;
    const outstanding = Math.max(0, amount - paidAmount);
    const status = outstanding === 0 ? 'paid' : paidAmount > 0 ? 'partial' : 'unpaid';
    try {
      await setDoc(doc(db, 'monthlyBills', id), {
        userId: newBill.userId.trim(),
        customerName: newBill.customerName.trim() || 'Customer',
        monthLabel: newBill.monthLabel.trim(),
        cansDelivered: Number(newBill.cansDelivered) || 0,
        amount,
        paidAmount,
        outstanding,
        status,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await loadAdminData();
      notify('Monthly bill created.', 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `monthlyBills/${id}`);
    }
  };

  const saveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await setDoc(doc(db, 'settings', 'store'), {
        businessName: settingsForm.businessName,
        tagline: settingsForm.tagline || 'Pure Nature. Pure Goodness.',
        businessHours: settingsForm.businessHours || '',
        waterCanDeposit: Number(settingsForm.waterCanDeposit) || 0,
        gstPercent: Number(settingsForm.gstPercent) || 0,
        freeDeliveryThreshold: Number(settingsForm.freeDeliveryThreshold) || 0,
        defaultDeliveryCharge: Number(settingsForm.defaultDeliveryCharge) || 0,
        whatsappNumber: settingsForm.whatsappNumber || '9008271889',
        fssaiNumber: settingsForm.fssaiNumber || '',
        customerCareEmail: settingsForm.customerCareEmail || '',
        updatedAt: serverTimestamp(),
      });
      await reloadSettings();
      notify('Store settings updated.', 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'settings/store');
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-6 py-12 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-white/10">
        <div>
          <p className="text-xs uppercase tracking-[0.2em] text-[#D4AF37] mb-1">Operations Console</p>
          <h1 className="font-display text-4xl font-semibold text-white">Sweetpot Admin Dashboard</h1>
        </div>
        <button
          onClick={seedInitialData}
          disabled={seeding}
          className="px-4 py-2 border border-[#D4AF37] text-[#D4AF37] text-xs font-medium hover:bg-[#D4AF37] hover:text-[#101010] transition-colors cursor-pointer"
        >
          {seeding ? 'Publishing...' : 'Publish Demo Catalog to Database'}
        </button>
      </div>

      <div className="flex flex-wrap gap-2">
        {[
          { id: 'orders', label: 'Bookings' },
          { id: 'overview', label: 'Overview' },
          { id: 'products', label: 'Products & Legal' },
          { id: 'customers', label: 'Customers & Billing' },
          { id: 'delivery', label: 'Areas & Staff' },
          { id: 'reports', label: 'Reports' },
          { id: 'settings', label: 'Settings' },
        ].map((item) => (
          <button
            key={item.id}
            onClick={() => setTab(item.id as typeof tab)}
            className={`px-4 py-2 text-xs font-medium border cursor-pointer ${
              tab === item.id
                ? 'bg-[#D4AF37] text-[#101010] border-[#D4AF37]'
                : 'bg-[#171717] text-white/75 border-white/15 hover:border-white/35'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {tab === 'overview' && (
        <div className="space-y-8">
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
            {[
              ['Total Sales', `₹${metrics.totalSales}`],
              ['Total Orders', orders.length],
              ['Pending', metrics.pendingBookings],
              ['Delivered', metrics.deliveredOrders],
              ['Pending Payment', `₹${metrics.pendingPayments}`],
              ['Low Stock (<15)', metrics.lowStock],
            ].map(([label, val]) => (
              <div key={label as string} className="bg-[#171717] border border-white/10 p-4">
                <p className="text-[11px] text-white/55 mb-1">{label}</p>
                <p className="text-xl font-semibold text-white tabular-nums">{val}</p>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 bg-[#171717] border border-white/10 p-6">
              <h2 className="text-sm font-semibold text-white mb-4">Sales by Category (₹)</h2>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.08)" />
                    <XAxis dataKey="category" stroke="#a3a3a3" fontSize={12} />
                    <YAxis stroke="#a3a3a3" fontSize={12} />
                    <Tooltip
                      contentStyle={{ backgroundColor: '#141414', border: '1px solid rgba(255,255,255,0.15)', color: '#fff' }}
                    />
                    <Bar dataKey="sales" fill="#D4AF37" />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="bg-[#171717] border border-white/10 p-6 space-y-3 text-xs">
              <h2 className="text-sm font-semibold text-white mb-2">Integration Status</h2>
              <div className="flex justify-between py-2 border-b border-white/10">
                <span className="text-white/60">Firebase Firestore</span>
                <span className="text-[#65c07d]">Connected</span>
              </div>
              <div className="flex justify-between py-2 border-b border-white/10">
                <span className="text-white/60">Supabase Database</span>
                <span className={isSupabaseConfigured ? 'text-[#65c07d]' : 'text-[#D4AF37]'}>
                  {isSupabaseConfigured ? 'Connected' : 'Not Configured'}
                </span>
              </div>
              <div className="flex justify-between py-2 border-b border-white/10">
                <span className="text-white/60">Supabase Admin API</span>
                <span className={serverConfig.supabaseAdminConfigured ? 'text-[#65c07d]' : 'text-[#D4AF37]'}>
                  {serverConfig.supabaseAdminConfigured ? 'Connected' : 'Add Service Key'}
                </span>
              </div>
              <div className="flex justify-between py-2 border-b border-white/10">
                <span className="text-white/60">Razorpay Keys</span>
                <span className={serverConfig.razorpayConfigured ? 'text-[#65c07d]' : 'text-[#D4AF37]'}>
                  {serverConfig.razorpayConfigured ? 'Configured' : 'Set Env Secrets'}
                </span>
              </div>
              <div className="flex justify-between py-2 border-b border-white/10">
                <span className="text-white/60">WhatsApp Cloud API</span>
                <span className={serverConfig.whatsappApiConfigured ? 'text-[#65c07d]' : 'text-white/65'}>
                  {serverConfig.whatsappApiConfigured ? 'Configured' : 'wa.me Fallback'}
                </span>
              </div>
              <div className="flex justify-between py-2">
                <span className="text-white/60">Google Maps</span>
                <span className={serverConfig.mapsConfigured ? 'text-[#65c07d]' : 'text-[#D4AF37]'}>
                  {serverConfig.mapsConfigured ? 'Active' : 'Link Fallback'}
                </span>
              </div>
              <div className="pt-4">
                <h3 className="text-white font-semibold mb-2">Recent Enquiries ({enquiries.length})</h3>
                {enquiries.slice(0, 3).map((enq) => (
                  <div key={enq.id} className="py-2 border-t border-white/10">
                    <p className="text-white">{enq.name} · {enq.phone}</p>
                    <p className="text-white/55 truncate">{enq.message}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === 'products' && (
        <div className="space-y-6">
          <div className="flex justify-between items-center">
            <p className="text-sm text-white/65">{products.length} products in catalog</p>
            <button
              onClick={() =>
                setEditingProduct({
                  category: 'microgreens',
                  price: 150,
                  stock: 25,
                  inStock: true,
                  unitLabel: '100g Container',
                })
              }
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#D4AF37] text-[#101010] text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Add Product</span>
            </button>
          </div>

          {editingProduct && (
            <form onSubmit={saveProduct} className="bg-[#171717] border border-[#D4AF37]/50 p-6 space-y-4">
              <h2 className="font-semibold text-white">{editingProduct.id ? 'Edit Product' : 'New Product'}</h2>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <input required placeholder="Product Name" value={editingProduct.name || ''} onChange={(e) => setEditingProduct({ ...editingProduct, name: e.target.value })} className="px-3 py-2 bg-[#101010] border border-white/15 text-white" />
                <input placeholder="Kannada Name (optional)" value={editingProduct.nameKn || ''} onChange={(e) => setEditingProduct({ ...editingProduct, nameKn: e.target.value })} className="px-3 py-2 bg-[#101010] border border-white/15 text-white" />
                <select value={editingProduct.category || 'microgreens'} onChange={(e) => setEditingProduct({ ...editingProduct, category: e.target.value as CategoryId })} className="px-3 py-2 bg-[#101010] border border-white/15 text-white">
                  <option value="water">Drinking Water</option>
                  <option value="honey">Agumbe Honey</option>
                  <option value="microgreens">Microgreens</option>
                </select>
                <input required type="number" placeholder="Price (₹)" value={editingProduct.price ?? ''} onChange={(e) => setEditingProduct({ ...editingProduct, price: Number(e.target.value) })} className="px-3 py-2 bg-[#101010] border border-white/15 text-white tabular-nums" />
                <input required placeholder="Unit Label (e.g. 100g Container)" value={editingProduct.unitLabel || ''} onChange={(e) => setEditingProduct({ ...editingProduct, unitLabel: e.target.value })} className="px-3 py-2 bg-[#101010] border border-white/15 text-white" />
                <input required type="number" placeholder="Stock Qty" value={editingProduct.stock ?? ''} onChange={(e) => setEditingProduct({ ...editingProduct, stock: Number(e.target.value) })} className="px-3 py-2 bg-[#101010] border border-white/15 text-white tabular-nums" />
                <input placeholder="Harvest Date" value={editingProduct.harvestDate || ''} onChange={(e) => setEditingProduct({ ...editingProduct, harvestDate: e.target.value })} className="px-3 py-2 bg-[#101010] border border-white/15 text-white" />
                <input placeholder="Packing Date" value={editingProduct.packingDate || ''} onChange={(e) => setEditingProduct({ ...editingProduct, packingDate: e.target.value })} className="px-3 py-2 bg-[#101010] border border-white/15 text-white" />
                <input placeholder="FSSAI Licence Number" value={editingProduct.fssaiNumber || ''} onChange={(e) => setEditingProduct({ ...editingProduct, fssaiNumber: e.target.value })} className="px-3 py-2 bg-[#101010] border border-white/15 text-white" />
                <input placeholder="Batch Number" value={editingProduct.batchNumber || ''} onChange={(e) => setEditingProduct({ ...editingProduct, batchNumber: e.target.value })} className="px-3 py-2 bg-[#101010] border border-white/15 text-white" />
                <input placeholder="Manufacturer / Marketer" value={editingProduct.manufacturer || ''} onChange={(e) => setEditingProduct({ ...editingProduct, manufacturer: e.target.value })} className="px-3 py-2 bg-[#101010] border border-white/15 text-white" />
                <input placeholder="Best Before" value={editingProduct.bestBefore || ''} onChange={(e) => setEditingProduct({ ...editingProduct, bestBefore: e.target.value })} className="px-3 py-2 bg-[#101010] border border-white/15 text-white" />
                <input placeholder="Image URL" value={editingProduct.imageUrl || ''} onChange={(e) => setEditingProduct({ ...editingProduct, imageUrl: e.target.value })} className="sm:col-span-3 px-3 py-2 bg-[#101010] border border-white/15 text-white" />
                <textarea placeholder="Description" rows={2} value={editingProduct.description || ''} onChange={(e) => setEditingProduct({ ...editingProduct, description: e.target.value })} className="sm:col-span-3 px-3 py-2 bg-[#101010] border border-white/15 text-white" />
                <input placeholder="Ingredients" value={editingProduct.ingredients || ''} onChange={(e) => setEditingProduct({ ...editingProduct, ingredients: e.target.value })} className="px-3 py-2 bg-[#101010] border border-white/15 text-white" />
                <input placeholder="Nutritional Information" value={editingProduct.nutritionInfo || ''} onChange={(e) => setEditingProduct({ ...editingProduct, nutritionInfo: e.target.value })} className="px-3 py-2 bg-[#101010] border border-white/15 text-white" />
                <input placeholder="Storage Instructions" value={editingProduct.storageInstructions || ''} onChange={(e) => setEditingProduct({ ...editingProduct, storageInstructions: e.target.value })} className="px-3 py-2 bg-[#101010] border border-white/15 text-white" />
              </div>
              <div className="flex gap-3">
                <button type="submit" className="px-5 py-2 bg-[#D4AF37] text-[#101010] text-xs font-semibold cursor-pointer">Save Product</button>
                <button type="button" onClick={() => setEditingProduct(null)} className="px-5 py-2 border border-white/20 text-xs text-white cursor-pointer">Cancel</button>
              </div>
            </form>
          )}

          <div className="bg-[#171717] border border-white/10 overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="border-b border-white/10 text-white/55">
                <tr>
                  <th className="p-3.5">Product</th>
                  <th className="p-3.5">Category</th>
                  <th className="p-3.5 text-right">Price</th>
                  <th className="p-3.5 text-right">Stock</th>
                  <th className="p-3.5">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10">
                {products.map((p) => (
                  <tr key={p.id}>
                    <td className="p-3.5 font-medium text-white">{p.name}</td>
                    <td className="p-3.5 capitalize text-white/70">{p.category}</td>
                    <td className="p-3.5 text-right tabular-nums">₹{p.price}</td>
                    <td className="p-3.5 text-right tabular-nums">{p.stock}</td>
                    <td className="p-3.5 flex gap-3">
                      <button onClick={() => setEditingProduct(p)} className="text-[#D4AF37] hover:underline cursor-pointer">Edit</button>
                      <button onClick={() => deleteProduct(p.id)} className="text-red-400 hover:underline cursor-pointer">Delete</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'orders' && (
        <AdminBookingsPanel
          user={user}
          firestoreOrders={orders}
          staff={staff}
          storeSettings={storeSettings}
          onFirestoreChanged={loadAdminData}
          notify={notify}
        />
      )}

      {tab === 'customers' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          <div className="bg-[#171717] border border-white/10 p-6 space-y-4">
            <h2 className="font-semibold text-white">Registered Customers ({customers.length})</h2>
            <div className="divide-y divide-white/10 text-xs max-h-96 overflow-y-auto">
              {customers.map((c) => (
                <div key={c.uid} className="py-3 flex justify-between gap-4">
                  <div>
                    <p className="text-white font-medium">{c.displayName}</p>
                    <p className="text-white/50">{c.email} · {c.phone || 'No phone'}</p>
                    <p className="text-[11px] font-mono text-white/35">{c.uid}</p>
                  </div>
                  <button
                    onClick={() => setNewBill((b) => ({ ...b, userId: c.uid, customerName: c.displayName }))}
                    className="text-[#D4AF37] hover:underline shrink-0 cursor-pointer"
                  >
                    Create Bill
                  </button>
                </div>
              ))}
            </div>
            <h3 className="font-semibold text-white pt-4 border-t border-white/10">Active Subscriptions ({subs.length})</h3>
            <div className="space-y-2 text-xs max-h-56 overflow-y-auto">
              {subs.map((s) => (
                <div key={s.id} className="py-2 border-b border-white/10 flex justify-between">
                  <span>{s.customerName} · {s.type} ({s.frequency})</span>
                  <span className="text-[#D4AF37] uppercase">{s.status}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-6">
            <form onSubmit={createBill} className="bg-[#171717] border border-white/10 p-6 space-y-3 text-xs">
              <h2 className="font-semibold text-white text-sm">Issue Monthly Water Bill</h2>
              <input required placeholder="Customer UID" value={newBill.userId} onChange={(e) => setNewBill({ ...newBill, userId: e.target.value })} className="w-full px-3 py-2 bg-[#101010] border border-white/15 text-white" />
              <div className="grid grid-cols-2 gap-3">
                <input required placeholder="Customer Name" value={newBill.customerName} onChange={(e) => setNewBill({ ...newBill, customerName: e.target.value })} className="px-3 py-2 bg-[#101010] border border-white/15 text-white" />
                <input required placeholder="Month (e.g. Dec 2026)" value={newBill.monthLabel} onChange={(e) => setNewBill({ ...newBill, monthLabel: e.target.value })} className="px-3 py-2 bg-[#101010] border border-white/15 text-white" />
                <input required type="number" placeholder="Cans Delivered" value={newBill.cansDelivered} onChange={(e) => setNewBill({ ...newBill, cansDelivered: Number(e.target.value) })} className="px-3 py-2 bg-[#101010] border border-white/15 text-white" />
                <input required type="number" placeholder="Bill Amount (₹)" value={newBill.amount} onChange={(e) => setNewBill({ ...newBill, amount: Number(e.target.value) })} className="px-3 py-2 bg-[#101010] border border-white/15 text-white" />
              </div>
              <input type="number" placeholder="Paid Amount (₹)" value={newBill.paidAmount} onChange={(e) => setNewBill({ ...newBill, paidAmount: Number(e.target.value) })} className="w-full px-3 py-2 bg-[#101010] border border-white/15 text-white" />
              <button type="submit" className="px-5 py-2 bg-[#D4AF37] text-[#101010] font-semibold cursor-pointer">Save Monthly Bill</button>
            </form>

            <div className="bg-[#171717] border border-white/10 p-6">
              <h3 className="font-semibold text-white text-sm mb-3">Issued Bills ({bills.length})</h3>
              <div className="space-y-2 text-xs">
                {bills.map((b) => (
                  <div key={b.id} className="flex justify-between py-2 border-b border-white/10">
                    <span>{b.customerName} · {b.monthLabel}</span>
                    <span className="tabular-nums text-[#D4AF37]">Due ₹{b.outstanding} / ₹{b.amount}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === 'delivery' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          <div className="bg-[#171717] border border-white/10 p-6 space-y-5">
            <h2 className="font-semibold text-white">Karnataka Delivery Areas & PIN Codes</h2>
            <div className="divide-y divide-white/10 text-xs">
              {deliveryAreas.map((area) => (
                <div key={area.id} className="py-2.5 flex justify-between items-center">
                  <div>
                    <span className="text-white font-medium">{area.name}</span>
                    <span className="text-white/50 ml-2">{area.city} · {area.pinCode}</span>
                  </div>
                  <div className="flex items-center gap-3 tabular-nums">
                    <span className="text-white/70">₹{area.deliveryCharge}</span>
                    <button
                      onClick={async () => {
                        await deleteDoc(doc(db, 'deliveryAreas', area.id));
                        await reloadDeliveryAreas();
                      }}
                      className="text-white/40 hover:text-red-400 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
            <form onSubmit={addDeliveryArea} className="grid grid-cols-2 gap-2.5 pt-4 border-t border-white/10 text-xs">
              <input required placeholder="Area Name" value={newArea.name} onChange={(e) => setNewArea({ ...newArea, name: e.target.value })} className="px-3 py-2 bg-[#101010] border border-white/15 text-white" />
              <input required maxLength={6} placeholder="PIN Code" value={newArea.pinCode} onChange={(e) => setNewArea({ ...newArea, pinCode: e.target.value.replace(/[^0-9]/g, '') })} className="px-3 py-2 bg-[#101010] border border-white/15 text-white tabular-nums" />
              <input placeholder="City (Bengaluru/Mysuru...)" value={newArea.city} onChange={(e) => setNewArea({ ...newArea, city: e.target.value })} className="px-3 py-2 bg-[#101010] border border-white/15 text-white" />
              <input type="number" placeholder="Delivery Fee (₹)" value={newArea.deliveryCharge} onChange={(e) => setNewArea({ ...newArea, deliveryCharge: Number(e.target.value) })} className="px-3 py-2 bg-[#101010] border border-white/15 text-white tabular-nums" />
              <button type="submit" className="col-span-2 py-2 bg-[#D4AF37] text-[#101010] font-semibold cursor-pointer">Add Karnataka Delivery Area</button>
            </form>
          </div>

          <div className="bg-[#171717] border border-white/10 p-6 space-y-5">
            <h2 className="font-semibold text-white">Delivery Staff Accounts</h2>
            <div className="divide-y divide-white/10 text-xs">
              {staff.map((st) => (
                <div key={st.uid} className="py-2.5 flex justify-between">
                  <div>
                    <p className="text-white font-medium">{st.name}</p>
                    <p className="text-white/50">{st.phone} · {st.zone}</p>
                  </div>
                  <span className="font-mono text-[11px] text-white/35">{st.uid.slice(0, 10)}...</span>
                </div>
              ))}
            </div>
            <form onSubmit={addStaff} className="space-y-2.5 pt-4 border-t border-white/10 text-xs">
              <input required placeholder="Firebase User UID" value={newStaff.uid} onChange={(e) => setNewStaff({ ...newStaff, uid: e.target.value })} className="w-full px-3 py-2 bg-[#101010] border border-white/15 text-white" />
              <div className="grid grid-cols-2 gap-2.5">
                <input required placeholder="Driver Name" value={newStaff.name} onChange={(e) => setNewStaff({ ...newStaff, name: e.target.value })} className="px-3 py-2 bg-[#101010] border border-white/15 text-white" />
                <input required placeholder="Phone" value={newStaff.phone} onChange={(e) => setNewStaff({ ...newStaff, phone: e.target.value })} className="px-3 py-2 bg-[#101010] border border-white/15 text-white" />
              </div>
              <input placeholder="Zone (e.g. Sunkadakatte / Peenya)" value={newStaff.zone} onChange={(e) => setNewStaff({ ...newStaff, zone: e.target.value })} className="w-full px-3 py-2 bg-[#101010] border border-white/15 text-white" />
              <button type="submit" className="w-full py-2 bg-[#1478C8] text-white font-semibold cursor-pointer">Authorize Delivery Staff</button>
            </form>
          </div>
        </div>
      )}

      {tab === 'reports' && (
        <div className="bg-[#171717] border border-white/10 p-6 space-y-6">
          <h2 className="font-semibold text-white">Sales & Outstanding Reports</h2>
          <div className="flex flex-wrap gap-3">
            <button
              onClick={() =>
                exportToCsv(
                  'sweetpot-orders-report.csv',
                  orders.map((o) => ({
                    OrderNumber: o.orderNumber,
                    Date: formatTimestamp(o.createdAt),
                    Customer: o.customerName,
                    Phone: o.customerPhone,
                    Area: o.areaName || '',
                    Status: o.status,
                    Payment: o.paymentStatus,
                    TotalINR: o.total,
                  }))
                )
              }
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#D4AF37] text-[#101010] text-xs font-semibold cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>Export Orders (Excel / CSV)</span>
            </button>
            <button
              onClick={() =>
                exportToCsv(
                  'sweetpot-outstanding-bills.csv',
                  bills.map((b) => ({
                    Customer: b.customerName,
                    Month: b.monthLabel,
                    CansDelivered: b.cansDelivered,
                    AmountINR: b.amount,
                    PaidINR: b.paidAmount,
                    OutstandingINR: b.outstanding,
                    Status: b.status,
                  }))
                )
              }
              className="inline-flex items-center gap-2 px-5 py-2.5 border border-white/20 text-xs text-white cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>Export Monthly Bills CSV</span>
            </button>
            <button
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 px-5 py-2.5 border border-white/20 text-xs text-white cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>Print / Save PDF Report</span>
            </button>
          </div>
        </div>
      )}

      {tab === 'settings' && (
        <form onSubmit={saveSettings} className="bg-[#171717] border border-white/10 p-6 sm:p-8 max-w-2xl space-y-4 text-xs">
          <h2 className="font-semibold text-white text-base">Store Configuration</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-white/60 mb-1">Water Can Deposit (₹)</label>
              <input type="number" value={settingsForm.waterCanDeposit} onChange={(e) => setSettingsForm({ ...settingsForm, waterCanDeposit: Number(e.target.value) })} className="w-full px-3 py-2 bg-[#101010] border border-white/15 text-white tabular-nums" />
            </div>
            <div>
              <label className="block text-white/60 mb-1">GST Tax (%)</label>
              <input type="number" value={settingsForm.gstPercent} onChange={(e) => setSettingsForm({ ...settingsForm, gstPercent: Number(e.target.value) })} className="w-full px-3 py-2 bg-[#101010] border border-white/15 text-white tabular-nums" />
            </div>
            <div>
              <label className="block text-white/60 mb-1">Free Delivery Threshold (₹)</label>
              <input type="number" value={settingsForm.freeDeliveryThreshold} onChange={(e) => setSettingsForm({ ...settingsForm, freeDeliveryThreshold: Number(e.target.value) })} className="w-full px-3 py-2 bg-[#101010] border border-white/15 text-white tabular-nums" />
            </div>
            <div>
              <label className="block text-white/60 mb-1">WhatsApp Business Number</label>
              <input value={settingsForm.whatsappNumber} onChange={(e) => setSettingsForm({ ...settingsForm, whatsappNumber: e.target.value })} className="w-full px-3 py-2 bg-[#101010] border border-white/15 text-white tabular-nums" />
            </div>
          </div>
          <div>
            <label className="block text-white/60 mb-1">Business Hours</label>
            <input value={settingsForm.businessHours || ''} onChange={(e) => setSettingsForm({ ...settingsForm, businessHours: e.target.value })} className="w-full px-3 py-2 bg-[#101010] border border-white/15 text-white" />
          </div>
          <div>
            <label className="block text-white/60 mb-1">FSSAI Licence Number (Leave blank until verified)</label>
            <input value={settingsForm.fssaiNumber || ''} onChange={(e) => setSettingsForm({ ...settingsForm, fssaiNumber: e.target.value })} className="w-full px-3 py-2 bg-[#101010] border border-white/15 text-white" />
          </div>
          <button type="submit" className="px-6 py-2.5 bg-[#D4AF37] text-[#101010] font-semibold cursor-pointer">
            Save Store Settings
          </button>
        </form>
      )}

    </div>
  );
}
