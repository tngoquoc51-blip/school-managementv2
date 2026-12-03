'use client';

import { useCallback, useEffect, useState } from 'react';
import { securityService } from '@/services/securityService';
import { ROLE_LABELS } from '@/lib/auth';

type Tab = 'locked' | 'attempts' | 'suspicious';

const REASON: Record<string, string> = {
    success: 'Thành công',
    bad_password: 'Sai mật khẩu',
    unknown_user: 'Tên đăng nhập không tồn tại',
    locked: 'Bị chặn (đang khóa)',
    ip_blocked: 'Bị chặn theo IP',
    no_role: 'Chưa có vai trò',
    not_active: 'Chưa kích hoạt',
    cleared: 'Đã gỡ chặn',
};

const fmt = (s?: string | null) => (s ? new Date(s).toLocaleString('vi-VN') : '—');

const th: React.CSSProperties = { textAlign: 'left', padding: '10px 12px', fontSize: 12, color: '#64748b', borderBottom: '1px solid #e2e8f0' };
const td: React.CSSProperties = { padding: '10px 12px', fontSize: 13, borderBottom: '1px solid #f1f5f9' };
const btn: React.CSSProperties = { padding: '6px 12px', borderRadius: 8, border: 0, cursor: 'pointer', background: '#0f4c81', color: '#fff', fontSize: 12 };

export default function SecurityPage() {
    const [tab, setTab] = useState<Tab>('locked');
    const [locked, setLocked] = useState<any[]>([]);
    const [attempts, setAttempts] = useState<{ items: any[]; total: number; page: number; last_page: number } | null>(null);
    const [page, setPage] = useState(1);
    const [onlyFail, setOnlyFail] = useState(true);
    const [sus, setSus] = useState<{ ips: any[]; fake_accounts: any[] } | null>(null);
    const [msg, setMsg] = useState('');

    const load = useCallback(async () => {
        try {
            if (tab === 'locked') setLocked(await securityService.lockedAccounts());
            if (tab === 'attempts') setAttempts(await securityService.attempts({ page, success: onlyFail ? false : undefined }));
            if (tab === 'suspicious') setSus(await securityService.suspicious());
        } catch {
            setMsg('Không tải được dữ liệu.');
        }
    }, [tab, page, onlyFail]);

    useEffect(() => {
        load();
    }, [load]);

    const run = async (fn: () => Promise<any>, ok: string) => {
        try {
            await fn();
            setMsg(ok);
            load();
        } catch (e: any) {
            setMsg(e?.response?.data?.message || 'Thao tác thất bại.');
        }
    };

    const tabBtn = (t: Tab, label: string) => (
        <button
            onClick={() => { setTab(t); setMsg(''); }}
            style={{ ...btn, background: tab === t ? '#0f4c81' : '#e2e8f0', color: tab === t ? '#fff' : '#334155', marginRight: 8 }}
        >
            {label}
        </button>
    );

    return (
        <div style={{ padding: 24 }}>
            <h2 style={{ margin: '0 0 4px' }}>Bảo mật đăng nhập</h2>
            <p style={{ margin: '0 0 16px', color: '#64748b', fontSize: 13 }}>
                Tài khoản bị khóa do nhập sai, nhật ký đăng nhập và các nguồn tấn công đáng ngờ.
            </p>

            <div style={{ marginBottom: 16 }}>
                {tabBtn('locked', 'Tài khoản bị khóa')}
                {tabBtn('attempts', 'Nhật ký đăng nhập')}
                {tabBtn('suspicious', 'Nguồn đáng ngờ')}
            </div>

            {msg && <div style={{ background: '#eff6ff', color: '#1d4ed8', padding: 10, borderRadius: 8, marginBottom: 12, fontSize: 13 }}>{msg}</div>}

            {tab === 'locked' && (
                <table style={{ width: '100%', borderCollapse: 'collapse', background: '#fff' }}>
                    <thead>
                    <tr><th style={th}>Họ tên</th><th style={th}>Tên đăng nhập</th><th style={th}>Vai trò</th><th style={th}>Kiểu khóa</th><th style={th}>Lý do</th><th style={th}></th></tr>
                    </thead>
                    <tbody>
                    {locked.length === 0 && <tr><td style={td} colSpan={6}>Không có tài khoản nào đang bị khóa.</td></tr>}
                    {locked.map((u) => (
                        <tr key={u.id}>
                            <td style={td}>{u.name}</td>
                            <td style={td}>{u.username || u.email}</td>
                            <td style={td}>{(u.roles || []).map((r: string) => ROLE_LABELS[r] ?? r).join(', ') || '—'}</td>
                            <td style={td}>{u.permanent ? 'Khóa hẳn (chờ admin)' : `Khóa tạm đến ${fmt(u.locked_until)}`}</td>
                            <td style={td}>{u.lock_reason || '—'}</td>
                            <td style={td}>
                                <button style={btn} onClick={() => run(() => securityService.unlock(u.id), `Đã mở khóa ${u.name}.`)}>Mở khóa</button>
                            </td>
                        </tr>
                    ))}
                    </tbody>
                </table>
            )}

            {tab === 'attempts' && (
                <>
                    <label style={{ fontSize: 13, display: 'block', marginBottom: 8 }}>
                        <input type="checkbox" checked={onlyFail} onChange={(e) => { setOnlyFail(e.target.checked); setPage(1); }} /> Chỉ hiện lần thất bại
                    </label>
                    <table style={{ width: '100%', borderCollapse: 'collapse', background: '#fff' }}>
                        <thead>
                        <tr><th style={th}>Thời gian</th><th style={th}>Tên nhập vào</th><th style={th}>IP</th><th style={th}>Kết quả</th></tr>
                        </thead>
                        <tbody>
                        {(attempts?.items ?? []).map((a) => (
                            <tr key={a.id}>
                                <td style={td}>{fmt(a.created_at)}</td>
                                <td style={td}>{a.identifier}</td>
                                <td style={td}>{a.ip}</td>
                                <td style={td}>{REASON[a.reason] ?? a.reason}</td>
                            </tr>
                        ))}
                        </tbody>
                    </table>
                    <div style={{ marginTop: 12, fontSize: 13 }}>
                        <button style={btn} disabled={page <= 1} onClick={() => setPage(page - 1)}>‹</button>
                        <span style={{ margin: '0 10px' }}>Trang {attempts?.page ?? 1} / {attempts?.last_page ?? 1}</span>
                        <button style={btn} disabled={page >= (attempts?.last_page ?? 1)} onClick={() => setPage(page + 1)}>›</button>
                    </div>
                </>
            )}

            {tab === 'suspicious' && (
                <>
                    <h3 style={{ fontSize: 15 }}>IP có nhiều lần đăng nhập sai (24 giờ qua)</h3>
                    <table style={{ width: '100%', borderCollapse: 'collapse', background: '#fff', marginBottom: 24 }}>
                        <thead><tr><th style={th}>IP</th><th style={th}>Số lần sai</th><th style={th}>Số tên đã thử</th><th style={th}>Gần nhất</th><th style={th}></th></tr></thead>
                        <tbody>
                        {(sus?.ips ?? []).length === 0 && <tr><td style={td} colSpan={5}>Không có.</td></tr>}
                        {(sus?.ips ?? []).map((i) => (
                            <tr key={i.ip}>
                                <td style={td}>{i.ip}</td><td style={td}>{i.failures}</td><td style={td}>{i.identifiers}</td><td style={td}>{fmt(i.last_at)}</td>
                                <td style={td}><button style={btn} onClick={() => run(() => securityService.unblockIp(i.ip), `Đã gỡ chặn ${i.ip}.`)}>Gỡ chặn</button></td>
                            </tr>
                        ))}
                        </tbody>
                    </table>

                    <h3 style={{ fontSize: 15 }}>Tài khoản giả (không tồn tại) đã bị hệ thống khóa</h3>
                    <table style={{ width: '100%', borderCollapse: 'collapse', background: '#fff' }}>
                        <thead><tr><th style={th}>Tên đã thử</th><th style={th}>IP gần nhất</th><th style={th}>Trạng thái</th><th style={th}>Lần cuối</th><th style={th}></th></tr></thead>
                        <tbody>
                        {(sus?.fake_accounts ?? []).length === 0 && <tr><td style={td} colSpan={5}>Không có.</td></tr>}
                        {(sus?.fake_accounts ?? []).map((g) => (
                            <tr key={g.id}>
                                <td style={td}>{g.key}</td><td style={td}>{g.last_ip}</td>
                                <td style={td}>{g.is_permanent ? 'Khóa hẳn' : g.locked_until ? 'Khóa tạm' : 'Đang theo dõi'}</td>
                                <td style={td}>{fmt(g.last_attempt_at)}</td>
                                <td style={td}><button style={btn} onClick={() => run(() => securityService.clearFakeAccount(g.id), 'Đã xóa.')}>Xóa</button></td>
                            </tr>
                        ))}
                        </tbody>
                    </table>
                </>
            )}
        </div>
    );
}