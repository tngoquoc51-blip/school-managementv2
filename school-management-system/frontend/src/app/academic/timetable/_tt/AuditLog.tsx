'use client';

import { useCallback, useEffect, useState } from 'react';
import { ApiError } from '../../_lib/api';
import { Btn, Empty, Icon, Skeleton, ago, fmtDateTime } from '@/app/teacher/lesson-notes/_components/ui';
import { useFeedback } from '@/app/teacher/lesson-notes/_components/feedback';
import { ACTION_TEXT, AuditRow, T, WD } from './lib';

export default function AuditLog({ rk, onPublished }: { rk: number; onPublished: () => void }) {
    const { toast, confirm } = useFeedback();
    const [rows, setRows] = useState<AuditRow[] | null>(null);
    const [pending, setPending] = useState(0);
    const [total, setTotal] = useState(0);
    const [page, setPage] = useState(1);
    const [err, setErr] = useState('');
    const [busy, setBusy] = useState(false);
    const load = useCallback(() => { setErr(''); T.audit(page).then((r) => { setRows(r.rows); setPending(r.pending_publish); setTotal(r.total); }).catch((e) => { setRows([]); setErr(e instanceof ApiError ? e.message : 'Không tải được.'); }); }, [page]);
    useEffect(() => { load(); }, [load, rk]);

    const publish = async () => {
        const c = await confirm({ title: 'Công bố thay đổi cho giáo viên?', text: `Mỗi giáo viên bị ảnh hưởng sẽ nhận một thông báo tổng hợp (${pending} thay đổi chưa công bố). Lịch dạy trong Cổng giáo viên đã cập nhật ngay khi bạn chỉnh sửa, thông báo chỉ để mọi người biết.`, confirmLabel: 'Gửi thông báo', tone: 'primary' });
        if (!c.ok) return;
        setBusy(true);
        try { const r = await T.publish(); toast({ tone: 'success', title: `Đã thông báo cho ${r.teachers} giáo viên`, text: `${r.changes} thay đổi được công bố.` }); load(); onPublished(); }
        catch (e) { toast({ tone: 'error', title: 'Chưa gửi được', text: e instanceof ApiError ? e.message : 'Vui lòng thử lại.' }); } finally { setBusy(false); }
    };

    return (
        <div className="tt-audit">
            <div className="tt-publish">
                <Icon n="send" s={22} />
                <div><b>{pending > 0 ? `${pending} thay đổi chưa thông báo cho giáo viên` : 'Mọi thay đổi đã được thông báo'}</b><p>Chỉnh sửa được lưu và hiển thị ngay cho giáo viên. Bấm công bố để gửi thông báo tổng hợp, mỗi giáo viên một thông báo.</p></div>
                <Btn kind="primary" icon="send" busy={busy} disabled={pending === 0} onClick={publish}>Công bố thay đổi</Btn>
            </div>
            {err ? <Empty icon="alert" title="Không tải được nhật ký" text={err} /> : !rows ? <Skeleton rows={4} h={56} /> : rows.length === 0 ? <Empty icon="history" title="Chưa có thay đổi nào" text="Mọi chỉnh sửa thời khóa biểu sẽ được ghi lại tại đây." /> : (
                <ol className="gn-tl">
                    {rows.map((r) => (
                        <li key={r.id} className={r.action === 'review' ? 'ac-submitted' : r.action === 'clear' ? 'ac-returned' : r.action === 'publish' ? 'ac-approved' : 'ac-created'}>
                            <i />
                            <div>
                                <p><b>{r.staff_name}</b> {ACTION_TEXT[r.action] ?? r.action}{r.class_name ? ` · lớp ${r.class_name}` : ''}{r.weekday ? ` · ${WD[r.weekday]} tiết ${r.period}` : ''}</p>
                                {(r.old_label || r.new_label) && <blockquote>{r.old_label ? `${r.old_label} → ` : ''}{r.new_label ?? ''}</blockquote>}
                                <time>{ago(r.created_at)} · {fmtDateTime(r.created_at)}{r.notified ? '' : ' · chưa công bố'}</time>
                            </div>
                        </li>
                    ))}
                </ol>
            )}
            {total > 30 && <div className="gn-pager"><Btn size="sm" icon="chevL" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Trước</Btn><span>Trang {page}</span><Btn size="sm" disabled={page * 30 >= total} onClick={() => setPage((p) => p + 1)}>Sau<Icon n="chevR" s={15} /></Btn></div>}
        </div>
    );
}