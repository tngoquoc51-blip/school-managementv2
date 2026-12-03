'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import api from '@/services/api';
import { canAccessPath, getSession, homeForRoles, isProtectedPath, loginPathFor } from '@/lib/auth';

/** Cổng Giáo vụ / Ban giám hiệu lưu phiên riêng (gv_token + gv_user), không dùng khóa "token" của Sanctum. */
const isAcademicPath = (p: string) => p === '/academic' || p.startsWith('/academic/');
function hasGvSession(): boolean {
    try {
        return !!localStorage.getItem('gv_token') && !!JSON.parse(localStorage.getItem('gv_user') || 'null');
    } catch {
        return false;
    }
}

/**
 * Cổng kiểm soát giao diện:
 *  - Chỉ áp dụng cho các khu vực của từng vai trò (/admin, /teacher, /student...).
 *    Trang công khai của trường (kể cả /he-thong) không bị ảnh hưởng.
 *  - Chưa đăng nhập -> về ĐÚNG trang đăng nhập của khu vực đó (vd /student/... -> /login/student).
 *  - Vào khu vực của vai trò khác -> đẩy về trang của chính mình.
 * Quyền thật vẫn do máy chủ kiểm tra ở mọi API.
 */
export default function AuthGate({ children }: { children: ReactNode }) {
    const pathname = usePathname();
    const router = useRouter();
    const [verified, setVerified] = useState(false);
    const [roles, setRoles] = useState<string[]>([]);

    const guarded = isProtectedPath(pathname);
    const allowed = !guarded || (verified && canAccessPath(pathname, roles));

    useEffect(() => {
        if (!guarded) {
            setVerified(false);
            setRoles([]);
            return;
        }

        // Cổng Giáo vụ có phiên riêng (gv_token): layout /academic tự xác thực với máy chủ, ở đây chỉ cho qua.
        if (isAcademicPath(pathname) && hasGvSession()) {
            setRoles(['academic']);
            setVerified(true);
            return;
        }

        const session = getSession();
        if (!session.token) {
            const to = loginPathFor(pathname);
            // Về trang chọn cổng thì không cần tham số next
            router.replace(to === '/he-thong' ? to : `${to}?next=${encodeURIComponent(pathname)}`);
            return;
        }

        if (!verified) {
            // Giáo viên / học sinh dùng token riêng (không phải Sanctum): tin vai trò đã lưu lúc đăng nhập
            if (localStorage.getItem('auth_kind') !== 'sanctum') {
                setRoles(session.roles);
                setVerified(true);
                return;
            }

            api
                .get('/auth/me', { timeout: 6000 })
                .then((res) => {
                    const fromServer: string[] = res.data.roles ?? [];
                    const r: string[] = fromServer.length ? fromServer : session.roles;
                    localStorage.setItem('roles', JSON.stringify(r));
                    setRoles(r);
                    setVerified(true);
                })
                .catch((err) => {
                    const status = err?.response?.status;
                    if (status === 401 || status === 423) return; // api.ts đã xử lý
                    setRoles(session.roles); // lỗi khác (404, mất mạng...): dùng vai trò đã lưu
                    setVerified(true);
                });
            return;
        }

        if (!canAccessPath(pathname, roles)) {
            router.replace(homeForRoles(roles, session.currentRole) ?? '/he-thong');
        }
    }, [pathname, verified, guarded]); // eslint-disable-line react-hooks/exhaustive-deps

    if (allowed) return <>{children}</>;

    return (
        <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: 'sans-serif', color: '#64748b' }}>
            Đang kiểm tra phiên đăng nhập...
        </div>
    );
}