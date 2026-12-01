import axios from 'axios';

/**
 * Địa chỉ API:
 * - Nếu có NEXT_PUBLIC_API_URL thì dùng giá trị đó.
 * - Chạy trên máy cá nhân (localhost) thì dùng http://localhost:8000/api/v1.
 * - Chạy trên server của trường thì dùng /api/v1 cùng tên miền.
 */
function resolveBaseURL(): string {
  const env = process.env.NEXT_PUBLIC_API_URL;
  if (env) return env.replace(/\/+$/, '');
  if (typeof window !== 'undefined') {
    const h = window.location.hostname;
    if (h === 'localhost' || h === '127.0.0.1') return 'http://localhost:8000/api/v1';
    return '/api/v1';
  }
  return 'http://localhost:8000/api/v1';
}

const api = axios.create({
  baseURL: resolveBaseURL(),
});

api.interceptors.request.use((config) => {
  if (typeof window !== 'undefined') {
    // Đọc token từ các khoá lưu phổ biến: token, bgh_token, gv_token, staff_token
    const token =
      localStorage.getItem('token') ||
      sessionStorage.getItem('token') ||
      localStorage.getItem('bgh_token') ||
      localStorage.getItem('gv_token') ||
      localStorage.getItem('staff_token');
    if (token && !config.headers?.Authorization) {
      config.headers = config.headers || {};
      config.headers.Authorization = `Bearer ${token}`;
    }
  }
  return config;
});

export default api;
// Hết phiên / token sai → về trang đăng nhập
api.interceptors.response.use(
    (res) => res,
    (err) => {
      if (typeof window !== 'undefined' && err?.response?.status === 401 && !window.location.pathname.startsWith('/login')) {
        const anyToken =
          localStorage.getItem('token') ||
          localStorage.getItem('gv_token') ||
          localStorage.getItem('bgh_token') ||
          localStorage.getItem('staff_token') ||
          sessionStorage.getItem('token');
        // Chỉ đăng xuất khi thực sự không còn token nào
        if (!anyToken) {
          const isBgh = window.location.pathname.startsWith('/bgh');
          window.location.href = isBgh ? '/login/bgh' : '/login';
        }
      }
      return Promise.reject(err);
    },
);