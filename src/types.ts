export type CategoryId = 'water' | 'honey' | 'microgreens';
export type UserRole = 'customer' | 'delivery' | 'admin';
export type Language = 'en' | 'kn';
export type OrderStatus =
  | 'pending'
  | 'confirmed'
  | 'packed'
  | 'out_for_delivery'
  | 'delivered'
  | 'cancelled';
export type PaymentMethod = 'cod' | 'razorpay' | 'whatsapp';
export type PaymentStatus =
  | 'pending'
  | 'cod'
  | 'verification_pending'
  | 'paid'
  | 'refunded'
  | 'failed';
export type SubscriptionFrequency = 'daily' | 'alternate_day' | 'weekly';
export type SubscriptionStatus = 'active' | 'paused' | 'cancelled';

export type AppView =
  | 'home'
  | 'shop'
  | 'water'
  | 'honey'
  | 'microgreens'
  | 'subscriptions'
  | 'checkout'
  | 'about'
  | 'contact'
  | 'account'
  | 'admin'
  | 'delivery';

export interface ProductVariant {
  label: string;
  price: number;
  weightGrams?: number;
}

export interface Product {
  id: string;
  name: string;
  nameKn?: string;
  category: CategoryId;
  description?: string;
  descriptionKn?: string;
  price: number;
  unitLabel: string;
  depositAmount?: number;
  stock: number;
  inStock: boolean;
  bestSeller?: boolean;
  imageUrl?: string;
  variants?: ProductVariant[];
  harvestDate?: string;
  packingDate?: string;
  storageInstructions?: string;
  fssaiNumber?: string;
  manufacturer?: string;
  packer?: string;
  netQuantity?: string;
  batchNumber?: string;
  bestBefore?: string;
  ingredients?: string;
  nutritionInfo?: string;
  customerCare?: string;
  isDemo?: boolean;
  updatedAt?: unknown;
}

export interface SavedAddress {
  id: string;
  label: string;
  line: string;
  pinCode: string;
  areaName?: string;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  phone?: string;
  addresses?: SavedAddress[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface DeliveryArea {
  id: string;
  name: string;
  nameKn?: string;
  pinCode: string;
  city: string;
  deliveryCharge: number;
  freeAbove?: number;
  distanceKm?: number;
  active: boolean;
  updatedAt?: unknown;
}

export interface DeliveryStaff {
  uid: string;
  name: string;
  phone: string;
  email?: string;
  zone?: string;
  active: boolean;
  createdAt?: unknown;
}

export interface CartItem {
  productId: string;
  name: string;
  category: CategoryId;
  variantLabel: string;
  price: number;
  depositAmount?: number;
  quantity: number;
  imageUrl?: string;
}

export interface OrderItem {
  productId: string;
  name: string;
  category: CategoryId;
  variantLabel: string;
  price: number;
  depositAmount?: number;
  quantity: number;
}

export interface Order {
  id: string;
  orderNumber: string;
  userId: string;
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  address: string;
  pinCode: string;
  areaName?: string;
  deliveryDate?: string;
  timeSlot?: string;
  items: OrderItem[];
  subtotal: number;
  deliveryCharge?: number;
  depositTotal?: number;
  taxAmount?: number;
  discount?: number;
  couponCode?: string;
  total: number;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  razorpayOrderId?: string;
  razorpayPaymentId?: string;
  status: OrderStatus;
  assignedTo?: string;
  assignedName?: string;
  cashCollected?: number;
  notes?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Subscription {
  id: string;
  userId: string;
  customerName: string;
  customerPhone?: string;
  type: 'water' | 'microgreens';
  frequency: SubscriptionFrequency;
  quantity: number;
  varieties?: string[];
  sizeLabel?: string;
  deliveryDay?: string;
  startDate: string;
  address: string;
  pinCode?: string;
  estimatedMonthlyBill: number;
  extraCansRequested?: number;
  status: SubscriptionStatus;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface MonthlyBill {
  id: string;
  userId: string;
  customerName: string;
  monthLabel: string;
  cansDelivered: number;
  amount: number;
  paidAmount: number;
  outstanding: number;
  status: 'unpaid' | 'partial' | 'paid';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Coupon {
  id: string;
  code: string;
  discountType: 'percent' | 'fixed';
  value: number;
  minOrder: number;
  active: boolean;
  updatedAt?: unknown;
}

export interface Review {
  id: string;
  productId: string;
  userId: string;
  userName: string;
  rating: number;
  comment: string;
  createdAt?: unknown;
}

export interface Enquiry {
  id: string;
  name: string;
  phone: string;
  email?: string;
  message: string;
  status: 'new' | 'contacted' | 'resolved';
  createdAt?: unknown;
}

export interface StoreSettings {
  businessName: string;
  tagline?: string;
  businessHours?: string;
  waterCanDeposit: number;
  gstPercent: number;
  freeDeliveryThreshold: number;
  defaultDeliveryCharge?: number;
  whatsappNumber: string;
  fssaiNumber?: string;
  customerCareEmail?: string;
  updatedAt?: unknown;
}

export interface PublicServerConfig {
  razorpayConfigured: boolean;
  razorpayKeyId: string | null;
  whatsappApiConfigured: boolean;
  mapsConfigured: boolean;
  whatsappNumber: string;
  supabaseAdminConfigured?: boolean;
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}
