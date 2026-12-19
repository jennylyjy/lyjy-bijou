import { create } from "zustand";

export interface CartItem {
  id: number | string;
  name: string;
  price: number;
  quantity: number;
  image: string;
  stock?: number;
  weight?: number;
  options?: {
    formule?: string;
    finition?: string;
    categories?: string[];
    variant?: string;
    giftCard?: boolean;
    amount?: number;
    deliveryType?: "virtual" | "physical";
    recipientName?: string;
    recipientEmail?: string;
    senderName?: string;
    message?: string;
    shippingAddress?: { street?: string; complement?: string; postalCode?: string; city?: string; country?: string };
    [key: string]: unknown;
  };
}

interface CartState {
  items: CartItem[];
  addItem: (item: CartItem) => void;
  syncCart: () => void;
  clearCart: () => void;
  resetCart: () => void;
  removeItem: (id: number | string, options?: CartItem["options"]) => void;
  updateQuantity: (id: number | string, quantity: number, options?: CartItem["options"]) => void;
}

const getStorageKey = () => {
  if (typeof window === "undefined") return "lyjy_cart_guest";

  const userJson = localStorage.getItem("lyjy_current_user");

  if (userJson) {
    try {
      const user = JSON.parse(userJson);

      return user?.email
        ? `lyjy_cart_${user.email}`
        : "lyjy_cart_guest";
    } catch {
      return "lyjy_cart_guest";
    }
  }

  return "lyjy_cart_guest";
};

export const useCartStore = create<CartState>()((set, get) => ({
  items: [],

  syncCart: () => {
    const key = getStorageKey();
    const data = localStorage.getItem(key);
    try {
      const parsed: unknown = JSON.parse(data || "[]");
      const items = Array.isArray(parsed) ? parsed.filter(item =>
        item && (typeof item.id === "string" || typeof item.id === "number") &&
        Number.isFinite(item.price) && item.price >= 0 &&
        Number.isSafeInteger(item.quantity) && item.quantity > 0) : [];
      set({ items });
    } catch { set({ items: [] }); }
  },

  addItem: (item) => {
    const key = getStorageKey();
    const current = get().items;

    // Comparaison prenant en compte l'ID et la présence/contenu des options
    const existingIndex = current.findIndex((i) => {
      const sameId = i.id === item.id;
      const sameOptions = JSON.stringify(i.options || {}) === JSON.stringify(item.options || {});
      return sameId && sameOptions;
    });

    const limit = item.stock ?? 99;
    if (!Number.isSafeInteger(item.quantity) || item.quantity < 1 || limit <= 0) return;
    let updated: CartItem[];

    if (existingIndex > -1) {
      updated = current.map((i, idx) =>
        idx === existingIndex
          ? {
              ...i,
              quantity: Math.min(limit, i.quantity + item.quantity),
            }
          : i,
      );
    } else {
      updated = [...current, { ...item, quantity: Math.min(limit, item.quantity) }];
    }

    localStorage.setItem(
      key,
      JSON.stringify(updated),
    );

    set({ items: updated });
  },

  removeItem: (id, options) => {
    const key = getStorageKey();
    const current = get().items;

    const updated = current.filter((item) => {
      if (item.id !== id) return true;
      return JSON.stringify(item.options || {}) !== JSON.stringify(options || {});
    });

    localStorage.setItem(
      key,
      JSON.stringify(updated),
    );

    set({ items: updated });
  },

  updateQuantity: (id, quantity, options) => {
    const key = getStorageKey();
    if (!Number.isFinite(quantity)) return;
    const updated = get().items.map(item => item.id === id && JSON.stringify(item.options || {}) === JSON.stringify(options || {}) ? { ...item, quantity: Math.min(Math.max(1, Math.floor(quantity)), item.stock || 99) } : item);
    localStorage.setItem(key, JSON.stringify(updated));
    set({ items: updated });
  },

  clearCart: () => {
    const key = getStorageKey();

    localStorage.removeItem(key);

    set({ items: [] });
  },

  resetCart: () => {
    set({ items: [] });
  },
}));
