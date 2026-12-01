'use client';
import { fmtDateTime, LOG_LABEL, Plan, useGet } from '../_lib/bd';

export default function LogTab({ plan, tick }: { plan: Plan | null; tick: number }) {
    const { data, loading } = useGet<any[]>(plan ? `plan/${plan.id}/log` : null, tick);
    if (!plan) return <div className="bd-card bd-empty">Chưa có bản dự toán nên chưa có nhật ký.</div>;
    return (
        <section className="bd-card"><h3>Nhật ký thao tác</h3><p>Mọi thay đổi dự toán, phiếu chi và phê duyệt đều được ghi lại (100 dòng gần nhất).</p>
            {loading && !data ? <div className="bd-empty">Đang tải…</div> : !data?.length ? <div className="bd-empty">Chưa có thao tác nào.</div> :
                <div className="bd-tl">{data.map((l: any) => <div key={l.id}><b>{LOG_LABEL[l.action] ?? l.action}</b>{l.detail ? ` — ${l.detail}` : ''}<small>{fmtDateTime(String(l.created_at).replace(' ', 'T'))}{l.staff_name ? ` · ${l.staff_name}` : ''}</small></div>)}</div>}
        </section>
    );
}