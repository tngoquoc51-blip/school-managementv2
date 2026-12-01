'use client';

import { A } from '../_lib/api';
import { useFeedback } from '../_lib/feedback';
import type { Notice } from '../_lib/types';
import { useHub } from './context';

type N = Pick<Notice, 'id' | 'code' | 'title' | 'status' | 'pinned'>;

/** Các thao tác trên một thông báo (gửi ngay, thu hồi, nhắc lại, ghim, nhân bản, xóa…) – có xác nhận và thông báo kết quả. */
export function useNoticeActions() {
    const { toast, ask } = useFeedback();
    const { bump, compose } = useHub();

    const fail = (e: unknown) => toast({ tone: 'error', title: 'Chưa thực hiện được', text: (e as Error).message });

    const run = async (n: N, action: string, after?: (r?: Notice) => void) => {
        let note: string | undefined;
        if (action === 'send_now') {
            const ok = await ask({ title: 'Gửi ngay thông báo này?', text: `“${n.title}” sẽ hiển thị ngay cho người nhận trên các cổng.`, ok: 'Gửi ngay' });
            if (ok === null) return;
        } else if (action === 'archive') {
            const v = await ask({ title: 'Thu hồi thông báo?', text: 'Thông báo sẽ ẩn khỏi các cổng giáo viên, học sinh và phụ huynh. Có thể khôi phục lại sau.', tone: 'danger', ok: 'Thu hồi', reason: { label: 'Lý do thu hồi (không bắt buộc)', placeholder: 'VD: Gửi nhầm đối tượng' } });
            if (v === null) return;
            note = v || undefined;
        } else if (action === 'remind') {
            const v = await ask({ title: 'Nhắc lại những người chưa đọc?', text: 'Thông báo được đẩy lên đầu danh sách của những người chưa đọc.', ok: 'Nhắc lại', reason: { label: 'Lời nhắc kèm theo (không bắt buộc)', placeholder: 'VD: Đề nghị đọc và xác nhận trước 17h hôm nay' } });
            if (v === null) return;
            note = v || undefined;
        } else if (action === 'unschedule') {
            const ok = await ask({ title: 'Hủy hẹn giờ?', text: 'Thông báo trở về bản nháp, không còn tự động gửi.', ok: 'Hủy hẹn giờ' });
            if (ok === null) return;
        }
        try {
            const r = await A.act(n.id, action, note);
            toast({ tone: 'success', title: r.message || 'Đã thực hiện' });
            bump();
            if (action === 'duplicate' && r.data?.id) compose(undefined, r.data.id);
            after?.(r.data);
        } catch (e) { fail(e); }
    };

    const remove = async (n: N, after?: () => void) => {
        const ok = await ask({ title: 'Xóa thông báo?', text: `“${n.title}” (${n.code}) và toàn bộ lịch sử, lượt đọc sẽ bị xóa vĩnh viễn.`, tone: 'danger', ok: 'Xóa' });
        if (ok === null) return;
        try { const r = await A.remove(n.id); toast({ tone: 'success', title: r.message || 'Đã xóa' }); bump(); after?.(); } catch (e) { fail(e); }
    };

    return { run, remove };
}