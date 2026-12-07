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

const PAGE_SIZE = 12;

function AppContent() {
  const [products, setProducts] = useState([]);
  const [productsLoading, setProductsLoading] = useState(true);
  const [productsError, setProductsError] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [categories, setCategories] = useState([]);
  const [categoriesLoading, setCategoriesLoading] = useState(true);
  const [categoriesError, setCategoriesError] = useState(false);
  const [category, setCategory] = useState('');
  const [appliedCategory, setAppliedCategory] = useState('');
  const [sort, setSort] = useState('id_asc');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [productsRevision, setProductsRevision] = useState(0);
  const [cartOpen, setCartOpen] = useState(false);
  
  useEffect(() => {
    const controller = new AbortController();

    async function loadCategories() {
      setCategoriesLoading(true);
      setCategoriesError(false);
      try {
        const response = await fetch(`${API_URL}/products/categories`, {
          signal: controller.signal,
        });
        if (!response.ok) throw new Error(`Ошибка ${response.status}`);
        const data = await response.json();
        if (!Array.isArray(data) || !data.every((item) => typeof item === 'string')) {
          throw new Error('Некорректный ответ списка категорий');
        }
        if (!controller.signal.aborted) setCategories(data);
      } catch (error) {
        if (controller.signal.aborted) return;
        console.error('Ошибка при загрузке категорий:', error);
        setCategoriesError(true);
      } finally {
        if (!controller.signal.aborted) setCategoriesLoading(false);
      }
    }

    loadCategories();
    return () => controller.abort();
  }, [productsRevision]);

  useEffect(() => {
    const controller = new AbortController();

    async function loadProducts() {
      setProductsLoading(true);
      setProductsError(false);
      const params = new URLSearchParams({
        page: String(page),
        limit: String(PAGE_SIZE),
        sort,
      });
      if (appliedSearch) params.set('q', appliedSearch);
      if (appliedCategory) params.set('category', appliedCategory);

      try {
        const response = await fetch(`${API_URL}/products?${params}`, {
          signal: controller.signal,
        });
        if (controller.signal.aborted) return;
        if (!response.ok) throw new Error(`Ошибка ${response.status}`);
        const data = await response.json();
        if (!Array.isArray(data)) throw new Error('Некорректный ответ каталога');
        setProducts(data);
        const total = Number(response.headers?.get?.('X-Total-Count'));
        const pageCount = Number(response.headers?.get?.('X-Total-Pages'));
        const fallbackTotal = Number.isInteger(total) && total >= 0 ? total : data.length;
        setTotalPages(
          Number.isInteger(pageCount) && pageCount > 0
            ? pageCount
            : Math.max(1, Math.ceil(fallbackTotal / PAGE_SIZE)),
        );
      } catch (error) {
        if (controller.signal.aborted) return;
        console.error('Ошибка при загрузке товаров:', error);
        setProductsError(true);
      } finally {
        if (!controller.signal.aborted) setProductsLoading(false);
      }
    }

    loadProducts();
    return () => controller.abort();
  }, [appliedCategory, appliedSearch, page, productsRevision, sort]);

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

  const featuredProductId = page === 1 && !appliedSearch && !appliedCategory && sort === 'id_asc'
    ? products[0]?.id ?? 1
    : null;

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
            <AddProductForm
              onAdded={() => {
                setSearchTerm('');
                setAppliedSearch('');
                setCategory('');
                setAppliedCategory('');
                setSort('newest');
                setPage(1);
                setProductsRevision((revision) => revision + 1);
              }}
            />
          )}
          <section id="catalog" className="catalog">
            <div className="catalog-toolbar">
              <h2>Каталог</h2>
              <form
                className="catalog-controls"
                onSubmit={(event) => {
                  event.preventDefault();
                  setPage(1);
                  setAppliedSearch(searchTerm.trim());
                }}
              >
                <label htmlFor="catalog-search">Поиск товара</label>
                <input
                  id="catalog-search"
                  type="search"
                  placeholder="Например, мёд"
                  value={searchTerm}
                  onChange={(event) => setSearchTerm(event.target.value)}
                />
                <button type="submit">Найти</button>
                <label htmlFor="catalog-category">Категория</label>
                <select
                  id="catalog-category"
                  value={category}
                  disabled={categoriesLoading || categoriesError || categories.length === 0}
                  onChange={(event) => {
                    const nextCategory = event.target.value;
                    setPage(1);
                    setCategory(nextCategory);
                    setAppliedCategory(nextCategory);
                  }}
                >
                  <option value="">Все категории</option>
                  {categories.map((item) => (
                    <option key={item} value={item}>{item}</option>
                  ))}
                </select>
                <label htmlFor="catalog-sort">Сортировка</label>
                <select
                  id="catalog-sort"
                  value={sort}
                  onChange={(event) => {
                    setPage(1);
                    setSort(event.target.value);
                  }}
                >
                  <option value="id_asc">По умолчанию</option>
                  <option value="name_asc">По названию</option>
                  <option value="price_asc">Сначала дешевле</option>
                  <option value="price_desc">Сначала дороже</option>
                  <option value="newest">Сначала новые</option>
                </select>
                {categoriesError && (
                  <span className="catalog-filter-error" role="status">
                    Не удалось загрузить категории.
                  </span>
                )}
                {!categoriesLoading && !categoriesError && categories.length === 0 && (
                  <span className="catalog-filter-empty" role="status">
                    Категории пока не заданы.
                  </span>
                )}
              </form>
            </div>

            <div className="product-grid">
              {productsLoading ? (
                <p role="status">Загрузка товаров...</p>
              ) : productsError ? (
                <p role="alert">Не удалось загрузить товары.</p>
              ) : products.length > 0 ? (
                products.map((product) => (
                  <ProductCard
                    key={product.id}
                    product={product}
                    featured={product.id === featuredProductId}
                  />
                ))
              ) : (
                <p>{appliedSearch ? 'Ничего не найдено.' : 'Товаров пока нет.'}</p>
              )}
            </div>
            {!productsLoading && !productsError && (
              <nav className="catalog-pagination" aria-label="Страницы каталога">
                <button
                  type="button"
                  onClick={() => setPage((currentPage) => currentPage - 1)}
                  disabled={page <= 1}
                >
                  Предыдущая
                </button>
                <span aria-live="polite">Страница {page} из {totalPages}</span>
                <button
                  type="button"
                  onClick={() => setPage((currentPage) => currentPage + 1)}
                  disabled={page >= totalPages}
                >
                  Следующая
                </button>
              </nav>
            )}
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