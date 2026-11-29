export type IngredientRole = 'default' | 'extra' | 'excluded';

export type OrderStatus =
  | 'new'
  | 'accepted'
  | 'preparing'
  | 'ready'
  | 'delivered'
  | 'rejected'
  | 'cancelled';

export type OfferType = 'percentage' | 'fixed' | 'buy_x_get_y' | 'bundle';

export type AvailabilityMode =
  | 'available'
  | 'force_open'
  | 'temp_closed'
  | 'manual_closed';

export interface RestaurantSettings {
  id: number;
  name: string;
  tagline: string;
  logoUrl: string;
  openTime: string;
  closeTime: string;
  availabilityMode: AvailabilityMode;
  tempUnavailableUntil: string | null;
  closedMessage: string;
  deliveryInfo: string;
  currency: string;
  soundNotifications: boolean;
  updatedAt: string;
}

export interface RestaurantStatus {
  isOpen: boolean;
  withinOpeningHours: boolean;
  mode: AvailabilityMode;
  openTime: string;
  closeTime: string;
  tempUnavailableUntil: string | null;
  reopenTimeText: string | null;
  remainingSeconds: number | null;
  reason: string;
}

export interface Ingredient {
  id: number;
  name: string;
  extraPrice: number;
  isActive: boolean;
  isCore: boolean;
  defaultChecked?: boolean;
  sortOrder: number;
}

export interface ProductIngredientConfig {
  ingredientId: number;
  name: string;
  role: IngredientRole;
  extraPrice: number;
  isActive: boolean;
  isCore: boolean;
  defaultChecked?: boolean;
  sortOrder: number;
}

export interface Product {
  id: number;
  name: string;
  description: string;
  price: number;
  imageUrl: string;
  isActive: boolean;
  sortOrder: number;
  defaultIngredients: ProductIngredientConfig[];
  extraIngredients: ProductIngredientConfig[];
  allLinks: ProductIngredientConfig[];
  unavailableCoreIngredients: string[];
}

export interface OfferProductItem {
  productId: number;
  productName?: string;
  requiredQty: number;
}

export interface Offer {
  id: number;
  title: string;
  description: string;
  imageUrl: string | null;
  offerType: OfferType;
  discountValue: number;
  buyQty: number | null;
  getQty: number | null;
  startDate: string;
  endDate: string;
  isActive: boolean;
  allowStacking: boolean;
  products: OfferProductItem[];
  createdAt: string;
  updatedAt: string;
}

export interface CustomerInfo {
  name: string;
  roomNumber: string;
  phone: string;
}

export interface CartItemInput {
  id: string;
  productId: number;
  quantity: number;
  removedIngredientIds: number[];
  addedIngredientIds: number[];
}

export interface ResolvedCartLine {
  signature: string;
  productId: number;
  productName: string;
  imageUrl: string;
  basePrice: number;
  extrasPrice: number;
  unitPrice: number;
  quantity: number;
  lineSubtotal: number;
  keptIngredients: { id: number; name: string }[];
  removedIngredients: { id: number; name: string }[];
  addedIngredients: { id: number; name: string; price: number }[];
  removedIngredientIds: number[];
  addedIngredientIds: number[];
}

export interface AppliedOfferSummary {
  offerId: number;
  title: string;
  offerType: OfferType;
  discountAmount: number;
  description: string;
}

export interface PricedCart {
  lines: ResolvedCartLine[];
  subtotal: number;
  discountTotal: number;
  total: number;
  appliedOffers: AppliedOfferSummary[];
  totalItemsCount: number;
}

export interface OrderItemCustomizationRecord {
  id: number;
  ingredientId: number | null;
  ingredientName: string;
  action: 'kept' | 'removed' | 'added';
  extraPrice: number;
}

export interface OrderItemRecord {
  id: number;
  productId: number | null;
  productName: string;
  basePrice: number;
  unitPrice: number;
  quantity: number;
  lineTotal: number;
  configSignature: string;
  customizations: OrderItemCustomizationRecord[];
}

export interface OrderReviewRecord {
  id: number;
  orderId: number;
  orderNumber: string;
  rating: number;
  comment: string;
  createdAt: string;
}

export interface OrderRecord {
  id: number;
  orderNumber: string;
  customerId: number | null;
  customerSessionId: string | null;
  customerName: string;
  roomNumber: string;
  phone: string | null;
  notes: string | null;
  status: OrderStatus;
  subtotal: number;
  discountTotal: number;
  total: number;
  appliedOffers: AppliedOfferSummary[];
  paymentMethod: string;
  createdAt: string;
  updatedAt: string;
  items: OrderItemRecord[];
  review: OrderReviewRecord | null;
}

export interface AdminStats {
  todayOrdersCount: number;
  todayRevenue: number;
  pendingCount: number;
  acceptedCount: number;
  preparingCount: number;
  readyCount: number;
  deliveredCount: number;
  rejectedCount: number;
  cancelledCount: number;
  hourlySales: { hour: string; revenue: number; orders: number }[];
  topProducts: { name: string; quantity: number; revenue: number }[];
}
