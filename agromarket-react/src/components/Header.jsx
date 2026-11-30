import { useCart } from '../context/CartContext.jsx';

function Header({ onCart }) {
  const { count } = useCart();
  return (
    <header className="site-header">
      <a href="#" className="logo">🌾 АгроМаркет</a>

      <nav aria-label="Основная навигация">
        <ul className="nav-links">
          <li><a href="#catalog">Каталог</a></li>
          <li><a href="#delivery">Доставка</a></li>
          <li><a href="#contact">Контакты</a></li>
        </ul>
      </nav>

      <button type="button" className="cart" onClick={onCart}>🛒 Корзина: {count}</button>
    </header>
  );
}

export default Header;
