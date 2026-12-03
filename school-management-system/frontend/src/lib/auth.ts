import api from '@/services/api';

/* ===================== Nhãn & trang chủ theo vai trò ===================== */

export const ROLE_LABELS: Record<string, string> = {
    super_admin: 'Quản trị hệ thống',
    principal: 'Hiệu trưởng',
    vice_principal: 'Phó Hiệu trưởng',
    teacher: 'Giáo viên bộ môn',
    homeroom_teacher: 'Giáo viên Chủ nhiệm',
    department_head: 'Tổ trưởng chuyên môn',
    academic: 'Giáo vụ',
    giao_vu: 'Giáo vụ',
    accountant: 'Kế toán',
    librarian: 'Thư viện',
    medical: 'Y tế',
    supervisor: 'Giám thị',
    staff: 'Nhân viên',
    student: 'Học sinh',
    parent: 'Phụ huynh',
};

export const ROLE_HOME: Record<string, string> = {
    super_admin: '/admin/dashboard',
    principal: '/bgh/dashboard',
    vice_principal: '/bgh/dashboard',
    teacher: '/teacher/dashboard',
    homeroom_teacher: '/homeroom/dashboard',
    department_head: '/department/dashboard',
    academic: '/academic/dashboard',
    giao_vu: '/academic/dashboard',
    accountant: '/accountant/dashboard',
    librarian: '/staff/dashboard',
    medical: '/staff/dashboard',
    supervisor: '/staff/dashboard',
    staff: '/staff/dashboard',
    student: '/student/dashboard',
    parent: '/parent/dashboard',
};

/**
 * Khu vực (URL) nào chỉ dành cho vai trò nào.
 * Chỉ các đường dẫn nằm dưới những khu vực này mới yêu cầu đăng nhập;
 * trang công khai của trường (tin tức, tuyển sinh, liên hệ, /he-thong...) không bị đụng tới.
 * loginPath: trang đăng nhập riêng của khu vực đó.
 */
export const PORTAL_RULES: { prefix: string; roles: string[]; loginPath: string }[] = [
    { prefix: '/admin', roles: ['super_admin'], loginPath: '/login/admin' },
    { prefix: '/bgh', roles: ['principal', 'vice_principal'], loginPath: '/login/bgh' },
    { prefix: '/teacher', roles: ['teacher', 'homeroom_teacher', 'department_head'], loginPath: '/login/teacher' },
    { prefix: '/homeroom', roles: ['homeroom_teacher'], loginPath: '/login/teacher' },
    { prefix: '/department', roles: ['department_head'], loginPath: '/login/teacher' },
    { prefix: '/academic', roles: ['academic', 'giao_vu'], loginPath: '/login/academic' },
    { prefix: '/accountant', roles: ['accountant'], loginPath: '/login/accountant' },
    { prefix: '/staff', roles: ['librarian', 'medical', 'supervisor', 'staff'], loginPath: '/he-thong' },
    { prefix: '/student', roles: ['student'], loginPath: '/login/student' },
    { prefix: '/parent', roles: ['parent'], loginPath: '/login/parent' },
];

function ruleFor(pathname: string) {
    return PORTAL_RULES.find((r) => pathname === r.prefix || pathname.startsWith(r.prefix + '/'));
}

/** Đường dẫn có yêu cầu đăng nhập không */
export function isProtectedPath(pathname: string): boolean {
    return pathname === '/select-role' || !!ruleFor(pathname);
}

/** Trang đăng nhập đúng với khu vực đang vào (không có thì về trang chọn cổng /he-thong) */
export function loginPathFor(pathname: string): string {
    return ruleFor(pathname)?.loginPath ?? '/he-thong';
}

/** true nếu một trong các vai trò được vào đường dẫn này */
export function canAccessPath(pathname: string, roles: string[]): boolean {
    const rule = ruleFor(pathname);
    if (!rule) return true;
    return roles.some((r) => rule.roles.includes(r));
}

export function homeForRoles(roles: string[], currentRole?: string | null): string | null {
    if (currentRole && roles.includes(currentRole) && ROLE_HOME[currentRole]) return ROLE_HOME[currentRole];
    const first = roles.find((r) => ROLE_HOME[r]);
    return first ? ROLE_HOME[first] : null;
}

/* ============================== Phiên đăng nhập ============================== */

export function getSession() {
    if (typeof window === 'undefined') return { token: null, roles: [] as string[], currentRole: null as string | null };
    // Đăng nhập KHÔNG tick "Ghi nhớ" lưu roles/current_role vào sessionStorage, nên đọc cả hai nơi (localStorage trước)
    const read = (k: string): string | null => {
        try {
            return localStorage.getItem(k) ?? sessionStorage.getItem(k);
        } catch {
            return null;
        }
    };
    let roles: string[] = [];
    try {
        roles = JSON.parse(read('roles') || '[]');
    } catch {
        roles = [];
    }
    return {
        token: read('token'),
        roles,
        currentRole: read('current_role'),
    };
}

const SESSION_KEY = /token|^user$|^roles$|^current_role$|_user$|^auth_kind$|^must_change_password$/i;

/** Xóa mọi khóa đăng nhập (token, gv_token, hs_token, bgh_token, user, roles...) nhưng GIỮ cổng đăng nhập lần trước */
export function clearSession() {
    [localStorage, sessionStorage].forEach((store) => {
        Object.keys(store)
            .filter((k) => SESSION_KEY.test(k))
            .forEach((k) => store.removeItem(k));
    });
}

const LOGIN_TABS = ['admin', 'bgh', 'teacher', 'academic', 'accountant', 'student', 'parent'];

const TAB_BY_ROLE: Record<string, string> = {
    super_admin: 'admin',
    principal: 'bgh',
    vice_principal: 'bgh',
    teacher: 'teacher',
    homeroom_teacher: 'teacher',
    department_head: 'teacher',
    academic: 'academic',
    giao_vu: 'academic',
    accountant: 'accountant',
    student: 'student',
    parent: 'parent',
};

function readCookie(name: string): string | null {
    const m = document.cookie.match(new RegExp('(?:^|; )' + name + '=([^;]+)'));
    return m ? decodeURIComponent(m[1]) : null;
}

/** Trang đến sau khi đăng xuất: trang chọn cổng người dùng của trường */
export const AFTER_LOGOUT = '/he-thong';

/**
 * Đăng xuất dùng chung cho MỌI cổng: thu hồi token (nếu là phiên Sanctum), xóa phiên,
 * rồi quay về trang chọn cổng (/he-thong). Vẫn nhớ vai trò vừa dùng ở last_login_role.
 * Gắn vào nút "Đăng xuất":  onClick={() => logout()}
 */
export async function logout(): Promise<void> {
    const cur = localStorage.getItem('current_role');
    const tab =
        (cur && (LOGIN_TABS.includes(cur) ? cur : TAB_BY_ROLE[cur])) ||
        localStorage.getItem('last_login_role') ||
        readCookie('last_login_role') ||
        '';

    if (localStorage.getItem('auth_kind') === 'sanctum') {
        try {
            await api.post('/auth/logout', null, { timeout: 4000 });
        } catch {
            /* token đã hết hạn hoặc mất mạng vẫn tiếp tục đăng xuất phía giao diện */
        }
    }

    if (tab) {
        localStorage.setItem('last_login_role', tab);
        document.cookie = `last_login_role=${tab}; path=/; max-age=${60 * 60 * 24 * 90}; samesite=lax`;
    }
    clearSession();
    window.location.href = AFTER_LOGOUT;
}

/* ================================== Đăng nhập ================================== */

export type LoginOutcome =
    | { ok: true; roles: string[]; next: string }
    | {
    ok: false;
    code: string;
    message: string;
    retryAfter?: number;
    remaining?: number;
    permanent?: boolean;
};

export async function loginRequest(identifier: string, password: string, nextUrl?: string | null): Promise<LoginOutcome> {
    try {
        const res = await api.post('/auth/login', { identifier, password });
        const { token, user, roles } = res.data as { token: string; user: unknown; roles: string[] };

        clearSession();
        localStorage.setItem('token', token);
        localStorage.setItem('auth_kind', 'sanctum');
        localStorage.setItem('user', JSON.stringify(user));
        localStorage.setItem('roles', JSON.stringify(roles));

        if (roles.length > 1) return { ok: true, roles, next: '/select-role' };

        localStorage.setItem('current_role', roles[0]);
        const home = homeForRoles(roles, roles[0]) ?? '/';
        const safeNext = nextUrl && nextUrl.startsWith('/') && canAccessPath(nextUrl, roles) ? nextUrl : home;
        return { ok: true, roles, next: safeNext };
    } catch (err: any) {
        const d = err?.response?.data;
        if (!err?.response) {
            return { ok: false, code: 'network', message: 'Không kết nối được máy chủ. Vui lòng thử lại.' };
        }
        return {
            ok: false,
            code: d?.code ?? 'error',
            message: d?.message ?? 'Đăng nhập thất bại',
            retryAfter: d?.retry_after,
            remaining: d?.remaining_attempts,
            permanent: d?.permanent,
        };
    }
}