import { describe, expect, it } from 'vitest';
import request from 'supertest';
import app from '../app.js';

describe('Каталог: публичный доступ', () => {
  it('возвращает непустой список товаров', async () => {
    const response = await request(app).get('/api/products');
    expect(response.status).toBe(200);
    expect(Array.isArray(response.body)).toBe(true);
    expect(response.body.length).toBeGreaterThan(0);
  });

  it('у товара есть id, name и price', async () => {
    const response = await request(app).get('/api/products');
    expect(response.body[0]).toHaveProperty('id');
    expect(response.body[0]).toHaveProperty('name');
    expect(response.body[0]).toHaveProperty('price');
  });

  it('возвращает непустые уникальные категории каталога', async () => {
    const response = await request(app).get('/api/products/categories');

    expect(response.status).toBe(200);
    expect(response.body).toEqual(expect.arrayContaining([
      'Мёд',
      'Молочная продукция',
      'Овощи',
    ]));
    expect(new Set(response.body).size).toBe(response.body.length);
  });

  it('сочетает фильтр категории с поиском и пагинацией', async () => {
    const response = await request(app)
      .get('/api/products')
      .query({
        q: 'мол',
        category: 'молочная продукция',
        page: 1,
        limit: 5,
      });

    expect(response.status).toBe(200);
    expect(response.body).toHaveLength(1);
    expect(response.body[0].name).toContain('Молоко');
    expect(response.headers['x-total-count']).toBe('1');
    expect(response.headers['x-total-pages']).toBe('1');
  });

  it('несуществующий товар — 404', async () => {
    const response = await request(app).get('/api/products/999999');
    expect(response.status).toBe(404);
  });

  it('по id возвращается тот же товар, что и в списке', async () => {
    const listResponse = await request(app).get('/api/products');
    const firstProduct = listResponse.body[0];
    const productResponse = await request(app).get(`/api/products/${firstProduct.id}`);
    expect(productResponse.status).toBe(200);
    expect(productResponse.body.name).toBe(firstProduct.name);
  });

  it('фильтрует каталог без учёта регистра и сохраняет legacy-параметр search', async () => {
    const allProducts = await request(app).get('/api/products');
    const searchTerm = allProducts.body[0].name.slice(0, 3).toUpperCase();
    const matchingProducts = await request(app)
      .get('/api/products')
      .query({ search: searchTerm });
    const paginatedResponse = await request(app)
      .get('/api/products')
      .query({ q: searchTerm, page: 1, limit: 1, sort: 'price_desc' });

    expect(matchingProducts.status).toBe(200);
    expect(paginatedResponse.status).toBe(200);
    expect(paginatedResponse.body).toHaveLength(1);
    expect(paginatedResponse.body[0].name.toLowerCase()).toContain(searchTerm.toLowerCase());
    expect(paginatedResponse.headers['x-total-count']).toBe(String(matchingProducts.body.length));
    expect(paginatedResponse.headers['x-page']).toBe('1');
    expect(paginatedResponse.headers['x-limit']).toBe('1');
    expect(paginatedResponse.headers['x-total-pages']).toBe(String(matchingProducts.body.length));
    expect(paginatedResponse.body[0].id).toBe(
      [...matchingProducts.body]
        .sort((left, right) => right.price - left.price || right.id - left.id)[0].id,
    );
  });

  it.each([
    'page=0',
    'limit=51',
    'sort=price%20DESC',
    'category=',
    `category=${'x'.repeat(51)}`,
    `q=${'x'.repeat(101)}`,
  ])('отклоняет невалидные параметры каталога: %s', async (query) => {
    const response = await request(app).get(`/api/products?${query}`);

    expect(response.status).toBe(400);
    expect(response.body.details).toEqual(expect.arrayContaining([
      expect.objectContaining({ field: expect.any(String) }),
    ]));
  });
});