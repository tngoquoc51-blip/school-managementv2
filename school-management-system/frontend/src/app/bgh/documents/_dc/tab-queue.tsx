'use client';
// Tab "Cần xử lý": hàng đợi công việc theo vai trò – ký duyệt, phát hành, phân công, quá hạn, chốt hoàn thành, bản nháp, việc của tôi.
import React from 'react';
import { Btn, Card, Empty, ErrorBox, Ico, Loading, dc, useDc, useLoad, type Doc } from './lib';
import { DocRow } from './drawer';

type Q = { sign: boolean; approve: Doc[]; issue: Doc[]; assign: Doc[]; overdue: Doc[]; finish: Doc[]; drafts: Doc[]; mine: Doc[] };
export function TabQueue() {
    const { tick, openDoc } = useDc();
    const L = useLoad<Q>(() => dc<Q>('queue'), [tick]); const q = L.data;
    if (L.err && !q) return <ErrorBox msg={L.err} retry={() => L.reload()} />;
    if (!q) return <Loading rows={6} />;
    const G = ({ t, icon, list, hint, bad }: { t: string; icon: string; list: Doc[]; hint: string; bad?: boolean }) => (
        <Card pad={false} className="dc-qgroup"><div style={{ padding: '14px 16px 6px' }}><h4 style={{ display: 'flex', gap: 8, alignItems: 'center', color: '#0a2e57', fontSize: 14 }}><Ico n={icon} s={17} />{t}{list.length > 0 && <em style={{ background: bad ? '#ffe4e6' : '#e0f2fe', color: bad ? '#be123c' : '#0369a1', borderRadius: 99, padding: '1px 9px', fontSize: 11.5, fontStyle: 'normal' }}>{list.length}</em>}</h4><small>{hint}</small></div>
            {list.length ? <div className="dc-list">{list.map((d) => <DocRow key={d.id} d={d} onOpen={openDoc} extra={d.as_instruction ? <div className="m"><span>Chỉ đạo: {d.as_instruction}</span></div> : null} />)}</div> : <Empty icon="check" title="Không có việc" />}</Card>
    );
    const total = q.approve.length + q.issue.length + q.assign.length + q.overdue.length + q.finish.length + q.drafts.length + q.mine.length;
    return (
        <div className="dc-stack-y">
            <div className="dc-note" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}><span><b>{total}</b> việc đang chờ · {q.sign ? 'Bạn có quyền ký duyệt văn bản.' : 'Bạn không có quyền ký duyệt.'}</span><Btn icon="refresh" onClick={() => L.reload()}>Tải lại</Btn></div>
            {q.sign && <G t="Chờ ký duyệt" icon="stamp" list={q.approve} hint="Văn bản đi / nội bộ đã trình, đang chờ Hiệu trưởng hoặc Phó hiệu trưởng ký." />}
            <G t="Chờ phát hành" icon="send" list={q.issue} hint="Đã được duyệt – cấp số, đóng dấu và gửi đi." />
            <G t="Văn bản đến chờ phân công" icon="inbox" list={q.assign} hint="Chưa giao cho ai xử lý. Ưu tiên hỏa tốc / khẩn." />
            <G t="Quá hạn xử lý" icon="warn" list={q.overdue} bad hint="Văn bản đến đã quá hạn mà chưa hoàn thành." />
            <G t="Chờ xác nhận hoàn thành" icon="check" list={q.finish} hint="Mọi người được giao đã xong – chỉ còn chốt hoàn thành văn bản." />
            <G t="Bản nháp / bị trả lại của tôi" icon="edit" list={q.drafts} hint="Cần chỉnh sửa rồi trình ký." />
            <G t="Việc được giao cho tôi" icon="user" list={q.mine} hint="Phân công xử lý văn bản đến dành riêng cho bạn." />
        </div>
    );
}