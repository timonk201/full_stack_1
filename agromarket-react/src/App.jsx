import { useState, useEffect } from 'react';
import Header from './components/Header';
import Footer from './components/Footer';
import ProductCard from './components/ProductCard';
import ContactForm from './components/ContactForm';
import LoginForm from './components/LoginForm.jsx';
import AddProductForm from './components/AddProductForm.jsx';
import { API_URL, apiFetch } from './api.js';
import CartPanel from './components/CartPanel.jsx';
import { CartProvider } from './context/CartContext.jsx';

function AppContent() {
  const [products, setProducts] = useState([]);
  const [productsLoading, setProductsLoading] = useState(true);
  const [productsError, setProductsError] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [cartOpen, setCartOpen] = useState(false);
  
  useEffect(() => {
    async function loadProducts() {
      try {
        const response = await fetch(`${API_URL}/products`);
        if (!response.ok) throw new Error(`Ошибка ${response.status}`);
        const data = await response.json();
        setProducts(data);
      } catch (error) {
        console.error('Ошибка при загрузке товаров:', error);
        setProductsError(true);
      } finally {
        setProductsLoading(false);
      }
    }
    loadProducts();
  }, []);

  const [user, setUser] = useState(
    () => JSON.parse(localStorage.getItem('user') || 'null')
  );

  useEffect(() => {
    if (!localStorage.getItem('token')) return;

    apiFetch('/auth/me').then(setUser).catch(() => {});
  }, []);
  
  function handleLogin(user, token) {
    localStorage.setItem('token', token);
    localStorage.setItem('user', JSON.stringify(user));
    setUser(user);
  }
  
  function handleLogout() {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    setUser(null);
  }

  const featuredProductId = products[0]?.id ?? 1;

  const filteredProducts = products.filter((product) =>
    product.name.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <>
      <Header onCart={() => setCartOpen(true)} />
      <CartPanel open={cartOpen} onClose={() => setCartOpen(false)} user={user} />
      <div className="auth-bar">
        <div className="auth-content">
          {user ? (
            <div className="auth-user">
              <span>Вы вошли как <b>{user.name}</b> ({user.role})</span>
              <button onClick={handleLogout}>Выйти</button>
            </div>
          ) : (
            <LoginForm onLogin={handleLogin} />
          )}
        </div>
      </div>

      <main className="page">
        <div className="catalog-stack">
          {user?.role === 'admin' && (
            <AddProductForm onAdded={(p) => setProducts([...products, p])} />
          )}
          <section id="catalog" className="catalog">
            <div className="catalog-toolbar">
              <h2>Каталог</h2>

              <input
                type="search"
                placeholder="Поиск товара..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>

            <div className="product-grid">
              {productsLoading ? (
                <p role="status">Загрузка товаров...</p>
              ) : productsError ? (
                <p role="alert">Не удалось загрузить товары.</p>
              ) : filteredProducts.length > 0 ? (
                filteredProducts.map((product) => (
                  <ProductCard
                    key={product.id}
                    product={product}
                    featured={product.id === featuredProductId}
                  />
                ))
              ) : (
                <p>{products.length ? 'Ничего не найдено.' : 'Товаров пока нет.'}</p>
              )}
            </div>
          </section>
        </div>

        <aside id="delivery" className="sidebar">
          <h3>Доставка</h3>
          <ul>
            <li>Астана — на следующий день</li>
            <li>Акмолинская область — 2–3 дня</li>
            <li>Бесплатно от 20 000 тг</li>
          </ul>
        </aside>

        <ContactForm />
      </main>

      <Footer />
    </>
  );
}

export default function App() {
  return (
    <CartProvider>
      <AppContent />
    </CartProvider>
  );
}