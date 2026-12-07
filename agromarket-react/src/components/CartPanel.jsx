import { useState } from 'react';
import { apiFetch } from '../api.js';
import { useCart } from '../context/cart-context.js';

export default function CartPanel({ open, onClose, user }) {
  const { items, setQuantity, clear, total } = useCart();
  const [address, setAddress] = useState('');
  const [error, setError] = useState(null);
  const [sending, setSending] = useState(false);

  if (!open) return null;

  async function handleSubmit(event) {
    event.preventDefault();
    setSending(true);
    setError(null);
    try {
      await apiFetch('/orders', {
        method: 'POST',
        body: JSON.stringify({
          address,
          items: items.map(({ productId, quantity }) => ({ productId, quantity })),
        }),
      });
      clear();
      setAddress('');
    } catch (submitError) {
      setError({ message: submitError.message, details: submitError.details });
    } finally {
      setSending(false);
    }
  }

  return (
    <aside className="cart-panel" aria-label="Корзина">
      <button type="button" onClick={onClose}>Закрыть</button>
      <h2>Корзина</h2>
      {items.length === 0 ? (
        <p>Корзина пуста.</p>
      ) : (
        <>
          {items.map((item) => (
            <div key={item.productId}>
              <strong>{item.name}</strong>
              <button type="button" aria-label={`Меньше: ${item.name}`} disabled={item.quantity <= 1}
                onClick={() => setQuantity(item.productId, item.quantity - 1)}>−</button>
              <span>{item.quantity}</span>
              <button type="button" aria-label={`Больше: ${item.name}`}
                onClick={() => setQuantity(item.productId, item.quantity + 1)}>+</button>
              <button type="button" onClick={() => setQuantity(item.productId, 0)}>Удалить</button>
            </div>
          ))}
          <p>Итого: <strong data-testid="cart-total">{total} тг</strong></p>
          {error && (
            <div role="alert">
              <p>{error.message}</p>
              {error.details.map((detail) => (
                <p key={detail.productId}>{detail.name}: осталось {detail.available}</p>
              ))}
            </div>
          )}
          {user ? (
            <form aria-label="Оформление заказа" onSubmit={handleSubmit}>
              <label htmlFor="cart-address">Адрес доставки</label>
              <input id="cart-address" value={address}
                onChange={(event) => setAddress(event.target.value)}
                required minLength={5} />
              <button type="submit" disabled={sending}>
                {sending ? 'Отправляем...' : 'Оформить заказ'}
              </button>
            </form>
          ) : (
            <p>Войдите, чтобы оформить заказ.</p>
          )}
        </>
      )}
    </aside>
  );
}
