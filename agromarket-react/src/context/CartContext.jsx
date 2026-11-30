import { createContext, useContext, useEffect, useState } from 'react';

export const CartContext = createContext(null);
const STORAGE_KEY = 'cart';

function loadCart() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    return Array.isArray(saved) ? saved : [];
  } catch {
    return [];
  }
}

export function CartProvider({ children }) {
  const [items, setItems] = useState(loadCart);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  }, [items]);

  function add(product) {
    setItems((previous) => {
      const found = previous.find((item) => item.productId === product.id);
      if (found) {
        return previous.map((item) =>
          item.productId === product.id
            ? { ...item, quantity: item.quantity + 1 }
            : item
        );
      }
      return [...previous, {
        productId: product.id,
        name: product.name,
        price: product.price,
        quantity: 1,
      }];
    });
  }

  function setQuantity(productId, quantity) {
    setItems((previous) => quantity <= 0
      ? previous.filter((item) => item.productId !== productId)
      : previous.map((item) => item.productId === productId ? { ...item, quantity } : item));
  }

  const clear = () => setItems([]);
  const total = items.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const count = items.reduce((sum, item) => sum + item.quantity, 0);

  return (
    <CartContext.Provider value={{ items, add, setQuantity, clear, total, count }}>
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const context = useContext(CartContext);
  if (!context) throw new Error('useCart() вызван вне <CartProvider>');
  return context;
}
