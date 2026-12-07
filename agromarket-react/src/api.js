export const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000/api';
 
// Обёртка над fetch: добавляет токен, разбирает JSON и превращает ошибки API в исключения
export async function apiFetch(path, options = {}) {
  const token = localStorage.getItem('token');
 
  const headers = { 'Content-Type': 'application/json', ...options.headers };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
 
  let res;
  try {
    res = await fetch(`${API_URL}${path}`, { ...options, headers });
  } catch (error) {
    throw new Error(
      'Сервер API недоступен. Запустите backend или проверьте VITE_API_URL.',
      { cause: error },
    );
  }
  const data = res.status === 204 ? null : await res.json();
 
  // Токен был, но сервер его не принял (истёк / подделан) — выходим из аккаунта
  if (res.status === 401 && token) {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    window.location.reload();
  }
 
  if (!res.ok) {
    const error = new Error(data?.error || `Ошибка ${res.status}`);
    error.details = data?.details || [];
    throw error;
  }
  return data;
}