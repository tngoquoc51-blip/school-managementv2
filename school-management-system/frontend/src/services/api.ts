import axios from 'axios';

const api = axios.create({
    baseURL: process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api/v1',
});

api.interceptors.request.use((config) => {
    if (typeof window !== 'undefined') {
        const token = localStorage.getItem('token');
        if (token) config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
});

let redirecting = false;

api.interceptors.response.use(
    (res) => res,
    (err: any) => {
        if (typeof window !== 'undefined' && !redirecting) {
            // Chỉ áp dụng cho phiên Sanctum (Quản trị, Kế toán, Giáo vụ/BGH đăng nhập qua /auth/login).
            // Giáo viên, học sinh dùng token riêng (/gv/login, /hs/login) nên KHÔNG bị đá ở đây.
            if (localStorage.getItem('auth_kind') === 'sanctum') {
                const status = err?.response?.status;
                const data = err?.response?.data;
                const url = String(err?.config?.url || '');
                const sent = String(err?.config?.headers?.Authorization ?? '');
                const current = localStorage.getItem('token');

                const sameToken = !!current && sent === `Bearer ${current}`;
                const tokenDead = status === 401 && data?.message === 'Unauthenticated.';
                const locked = status === 423 && data?.code === 'account_locked';

                if (!url.includes('/auth/login') && sameToken && (tokenDead || locked)) {
                    redirecting = true;
                    [localStorage, sessionStorage].forEach((store) =>
                        Object.keys(store)
                            .filter((k) => /token|^user$|^roles$|^current_role$|_user$|^auth_kind$/i.test(k))
                            .forEach((k) => store.removeItem(k))
                    );
                    window.location.href = '/login?reason=' + (locked ? 'locked' : 'expired');
                }
            }
        }
        return Promise.reject(err);
    }
);

export default api;