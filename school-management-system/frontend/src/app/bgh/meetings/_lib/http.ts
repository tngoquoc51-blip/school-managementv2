import { adm, CANDIDATES, getBase, getPrefix, PlError, setConn } from '../../plans/_lib/http';

/**
 * Gọi API /meetings dùng chung cơ chế kết nối + token của trang Kế hoạch (plans/_lib/http).
 * Nếu gặp 404 (sai địa chỉ / tiền tố) thì tự dò: /api, /api/v1 × /gv, /bgh rồi ghi nhớ cấu hình chạy được.
 */
let tried = false;
type Opts = { method?: 'GET' | 'POST' | 'PUT' | 'DELETE'; body?: unknown; query?: Record<string, string | number | boolean | null | undefined> };

export async function api<T = any>(path: string, opts: Opts = {}) {
    try {
        return await adm<T>(`meetings/${path}`.replace(/\/$/, ''), opts);
    } catch (e) {
        if (!(e instanceof PlError) || e.status !== 404 || tried) throw e;
        tried = true;
        const base0 = getBase(), prefix0 = getPrefix();
        const prefixes = Array.from(new Set([prefix0, '/gv', '/bgh']));
        for (const base of CANDIDATES) {
            for (const pf of prefixes) {
                setConn(base, pf);
                try {
                    return await adm<T>(`meetings/${path}`.replace(/\/$/, ''), opts);
                } catch (e2) {
                    if (e2 instanceof PlError && e2.status !== 404 && e2.status !== 0) throw e2;   // route tồn tại (401/403/422…) → giữ cấu hình này
                }
            }
        }
        setConn(base0, prefix0);
        throw e;
    }
}
export { PlError };