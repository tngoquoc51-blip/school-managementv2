'use client';

import { useEffect, useState } from 'react';
import { adminAttendance } from '@/services/adminAttendance';
import { useToast } from '@/modules/admin/components/ui/Toast';
import { Empty, Field, Spinner } from '@/modules/admin/exams/ui';
import { dmy, errMsg } from '@/modules/admin/exams/lib';
import type { AtCtx } from './types';

const KIND: Record<string, string> = { mark: 'Điểm danh', clear: 'Xóa điểm danh', leave: 'Đơn nghỉ', case: 'Hồ sơ', settings: 'Cài đặt', reopen: 'Mở khóa', remind: 'Nhắc nhở' };

export default function SettingsTab({ ctx }: { ctx: AtCtx }) {
    const toast = useToast();
    const [s, setS] = useState<any>(null);
    const [h, setH] = useState<any>(null);
    const [page, setPage] = useState(1);
    const [busy, setBusy] = useState(false);

    useEffect(() => { adminAttendance.settings().then((r) => setS(r.data)).catch((e) => toast.error('Không tải được cài đặt', errMsg(e))); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);
    useEffect(() => {
        setH(null);
        adminAttendance.history(page).then(setH).catch(() => setH({ data: [], meta: { pages: 1, total: 0 } }));
    }, [page, ctx.tick]);

    const save = async () => {
        setBusy(true);
        try { await adminAttendance.saveSettings({ ...s, late_counts_present: s.late_counts_present === '1' || s.late_counts_present === true }); toast.success('Đã lưu cài đặt chuyên cần', 'Áp dụng cho toàn bộ cổng BGH, GVCN và giáo viên.'); ctx.bump(); }
        catch (e) { toast.error('Không lưu được', errMsg(e)); }
        setBusy(false);
    };
    const set = (k: string, v: any) => setS((x: any) => ({ ...x, [k]: v }));
    const num = (k: string, label: string, hint?: string) => <Field label={label} hint={hint}><input type="number" className="ex-in" value={s[k] ?? ''} onChange={(e) => set(k, e.target.value)} /></Field>;

    return (
        <div className="ex-fadein ex-cols" style={{ alignItems: 'start' }}>
            <div className="ex-card">
                <div className="ex-card-h"><h3>Quy tắc chuyên cần & cảnh báo</h3></div>
                {!s ? <Spinner /> : (
                    <div className="ex-form">
                        <div className="at-set">
                            {num('alert_absent', 'Cảnh báo khi vắng từ (buổi)', 'Trong khoảng 30 ngày')}
                            {num('alert_streak', 'Hoặc vắng liên tiếp từ (buổi)')}
                            {num('alert_late', 'Hoặc đi muộn từ (lần)')}
                            {num('good_rate', 'Ngưỡng chuyên cần tốt (%)', 'Hiển thị màu xanh')}
                            {num('warn_rate', 'Ngưỡng cần lưu ý (%)', 'Dưới mức này hiển thị màu đỏ')}
                            {num('lock_days', 'Khóa chỉnh sửa sau (ngày)', '0 = không khóa')}
                        </div>
                        <label className="ex-check"><input type="checkbox" checked={s.late_counts_present === '1' || s.late_counts_present === true} onChange={(e) => set('late_counts_present', e.target.checked ? '1' : '0')} />Đi muộn vẫn tính là có mặt khi tính tỉ lệ chuyên cần</label>
                        <div><button className="ex-btn pri" onClick={save} disabled={busy}>{busy ? 'Đang lưu…' : 'Lưu cài đặt'}</button></div>
                    </div>
                )}
            </div>
            <div className="ex-card">
                <div className="ex-card-h"><h3>Nhật ký thao tác</h3><small>{h?.meta?.total ?? 0} bản ghi</small></div>
                {!h ? <Spinner /> : h.data.length === 0 ? <Empty icon="history" title="Chưa có thao tác nào" /> : (
                    <>
                        {h.data.map((x: any) => (
                            <div key={x.id} className="ex-log"><div className="ex-log-i">{(KIND[x.kind] || x.kind).slice(0, 1)}</div><div><b>{x.summary}</b><small>{KIND[x.kind] || x.kind} · {x.actor_name} · {new Date(String(x.created_at).replace(' ', 'T')).toLocaleString('vi-VN')}{x.att_date ? ` · ngày ${dmy(x.att_date)}` : ''}</small></div></div>
                        ))}
                        <div className="at-pager"><span>Trang {h.meta.page}/{h.meta.pages}</span><button className="ex-btn sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>Trước</button><button className="ex-btn sm" disabled={page >= h.meta.pages} onClick={() => setPage(page + 1)}>Sau</button></div>
                    </>
                )}
            </div>
        </div>
    );
}