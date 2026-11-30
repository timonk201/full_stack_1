import { useContext } from 'react';
import { CartContext } from '../context/CartContext.jsx';

function ProductCard({ product, featured, onAdd }) {
  const cart = useContext(CartContext);
  const items = cart?.items ?? [];
  const add = cart?.add ?? onAdd;
  const inCart = items.find((item) => item.productId === product.id)?.quantity ?? 0;
  const stock = product.stock === undefined ? null : Number(product.stock);
  const limitReached = product.stock !== undefined && inCart >= stock;

  return (
    <article className={featured ? 'card card--featured' : 'card'} data-testid="product-card">
      {featured && <span className="badge">Товар недели</span>}

      <img src={product.image} alt={product.name} />
      <h3>{product.name}</h3>
      <p>{product.price} тг</p>
      {stock === 0 ? (
        <button type="button" disabled>Нет в наличии</button>
      ) : (
        <button type="button" onClick={() => add(product)} disabled={limitReached}>
          В корзину
        </button>
      )}
      {inCart > 0 && <span> В корзине: {inCart}</span>}
    </article>
  );
}

export default ProductCard;