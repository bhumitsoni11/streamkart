import { create } from 'zustand';
import { persist } from 'zustand/middleware';

const getItemLineKey = (item) => `${item._id}::${item.selectedDuration || 'default'}`;

const useCartStore = create(
  persist(
    (set, get) => ({
      items: [],

      addItem: (product) => {
        const items = get().items;
        const incomingKey = getItemLineKey(product);
        const exists = items.find((item) => getItemLineKey(item) === incomingKey);
        if (!exists) {
          set({ items: [...items, { ...product, quantity: product.quantity || 1 }] });
        }
      },

      removeItem: (productId, selectedDuration) => {
        set({
          items: get().items.filter((item) =>
            selectedDuration !== undefined
              ? !(item._id === productId && (item.selectedDuration || 'default') === (selectedDuration || 'default'))
              : item._id !== productId
          ),
        });
      },

      updateQuantity: (productId, quantity, selectedDuration) => {
        set({
          items: get().items.map((item) => {
            const matches =
              selectedDuration !== undefined
                ? item._id === productId &&
                  (item.selectedDuration || 'default') === (selectedDuration || 'default')
                : item._id === productId;
            return matches ? { ...item, quantity: Math.max(1, quantity) } : item;
          }),
        });
      },

      clearCart: () => set({ items: [] }),

      getTotal: () => {
        return get().items.reduce(
          (total, item) => total + Number(item.price ?? item.bundlePrice ?? 0) * (item.quantity || 1),
          0
        );
      },

      getItemCount: () => get().items.length,
    }),
    {
      name: 'cart-storage',
    }
  )
);

export default useCartStore;
