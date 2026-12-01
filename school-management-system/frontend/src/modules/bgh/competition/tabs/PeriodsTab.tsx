'use client';

import { useState } from 'react';
import s from '../../logs/logs.module.css';
import c from '../competition.module.css';
import { Confirm, Empty, useToast } from '../../logs/components/ui';
import { cpApi } from '../api';
import { Ic, Tone, errText } from '../components/bits';
import { useCp } from '../ctx';
import { KIND, P_STATUS, fmtDT, num, range } from '../format';
import type { Period } from '../types';

type Act = 'open' | 'close' | 'reopen' | 'publish' | 'unpublish' | 'sync';
const TEXT: Record<Act, { title: string; body: string; ok: string; danger?: boolean }> = {
    open: { title: 'Mở kỳ thi đua?', body: 'Sau khi mở, có thể ghi nhận và duyệt điểm cho các lớp.', ok: 'Mở kỳ' },
    close: { title: 'Chốt kỳ thi đua?', body: 'Điểm sẽ được khoá, không ghi nhận hay duyệt thêm được nữa. Có thể mở lại nếu chưa công bố.', ok: 'Chốt kỳ' },
    reopen: { title: 'Mở lại kỳ đã chốt?', body: 'Kỳ trở về trạng thái đang ghi nhận để chỉnh sửa điểm.', ok: 'Mở lại' },
    publish: { title: 'Công bố kết quả?', body: 'Hệ thống tạo danh hiệu Top 3, nhất khối và lớp tiến bộ nhất dựa trên điểm đã chốt.', ok: 'Công bố' },
    unpublish: { title: 'Thu hồi công bố?', body: 'Các danh hiệu do hệ thống tạo sẽ bị xoá; khen thưởng trao thủ công vẫn giữ lại.', ok: 'Thu hồi', danger: true },
    sync: { title: 'Đồng bộ điểm tự động?', body: 'Tính lại điểm Chuyên cần (từ điểm danh) và Học tập (từ sổ điểm) cho tất cả lớp. Các dòng tự động cũ của kỳ sẽ được thay thế.', ok: 'Đồng bộ' },
};

export default function PeriodsTab() {
    const cp = useCp(); const toast = useToast();
    const [ask, setAsk] = useState<{ p: Period; act: Act } | null>(null);
    const [del, setDel] = useState<Period | null>(null);
    const [busy, setBusy] = useState(false);

    const run = async (fn: () => Promise<{ message: string }>) => {
        setBusy(true);
        try { const r = await fn(); toast('ok', r.message); await cp.reloadAll(); } catch (e) { toast('err', errText(e)); } finally { setBusy(false); }
    };
    const view = (p: Period, tab: string) => { cp.setPeriodId(p.id); cp.goTab(tab); };

    return (
        <div className={s.stack}>
            <div className={c.toolbar}>
                <div className={`${s.small} ${s.muted}`}>Năm học {cp.lk.year.label} · {cp.lk.periods.length} kỳ thi đua</div>
                <div className={c.right} />
                <button className={`${s.btn} ${s.primary}`} onClick={() => cp.editPeriod()}><Ic name="plus" size={15} /> Tạo kỳ mới</button>
            </div>
            <div className={c.note}>Vòng đời một kỳ: <b>Bản nháp</b> → <b>Đang ghi nhận</b> → <b>Đã chốt</b> → <b>Đã công bố</b>. Chỉ khi kỳ đang ghi nhận mới thêm, sửa, duyệt điểm được; công bố kỳ sẽ tự tạo danh hiệu.</div>

            {cp.lk.periods.length === 0 ? <div className={s.card}><Empty icon="trophy" title="Chưa có kỳ thi đua" hint="Bấm “Tạo kỳ mới” để bắt đầu." /></div> : (
                <div className={c.cards}>
                    {cp.lk.periods.map((p) => (
                        <div key={p.id} className={`${c.pCard} ${p.id === cp.periodId ? c.cur : ''}`}>
                            <div className={c.flex} style={{ gap: 8 }}>
                                <Tone tone={P_STATUS[p.status].tone}>{P_STATUS[p.status].label}</Tone>
                                <Tone tone="muted">{KIND[p.kind]}</Tone>
                                {Number(p.is_sample) === 1 && <Tone tone="info">Dữ liệu mẫu</Tone>}
                                {p.id === cp.periodId && <Tone tone="ok">Đang xem</Tone>}
                            </div>
                            <div>
                                <h4>{p.name}</h4>
                                <div className={`${s.small} ${s.muted}`}>{range(p)} · điểm gốc {num(p.base_score)}</div>
                                {p.note && <div className={`${s.small} ${s.muted}`}>{p.note}</div>}
                            </div>
                            <div className={c.pStats}>
                                <div><b>{p.entries}</b><span>bản ghi</span></div>
                                <div><b style={{ color: Number(p.pending) ? 'var(--warn)' : undefined }}>{p.pending}</b><span>chờ duyệt</span></div>
                                <div><b>{p.awards}</b><span>khen thưởng</span></div>
                            </div>
                            {(p.closed_at || p.published_at) && <div className={`${s.small} ${s.muted}`}>{p.closed_at && <>Chốt: {fmtDT(p.closed_at)} </>}{p.published_at && <>· Công bố: {fmtDT(p.published_at)}</>}</div>}
                            <div className={c.flex} style={{ gap: 8 }}>
                                {p.status === 'draft' && <button className={`${s.btn} ${s.sm} ${s.primary}`} disabled={busy} onClick={() => setAsk({ p, act: 'open' })}><Ic name="play" size={14} /> Mở kỳ</button>}
                                {p.status === 'open' && <button className={`${s.btn} ${s.sm}`} disabled={busy} onClick={() => setAsk({ p, act: 'sync' })}><Ic name="sync" size={14} /> Đồng bộ tự động</button>}
                                {p.status === 'open' && <button className={`${s.btn} ${s.sm} ${s.primary}`} disabled={busy} onClick={() => setAsk({ p, act: 'close' })}><Ic name="lock" size={14} /> Chốt kỳ</button>}
                                {p.status === 'closed' && <button className={`${s.btn} ${s.sm} ${s.primary}`} disabled={busy} onClick={() => setAsk({ p, act: 'publish' })}><Ic name="trophy" size={14} /> Công bố</button>}
                                {p.status === 'closed' && <button className={`${s.btn} ${s.sm}`} disabled={busy} onClick={() => setAsk({ p, act: 'reopen' })}><Ic name="unlock" size={14} /> Mở lại</button>}
                                {p.status === 'published' && <button className={`${s.btn} ${s.sm}`} disabled={busy} onClick={() => setAsk({ p, act: 'unpublish' })}>Thu hồi</button>}
                                <button className={`${s.btn} ${s.sm}`} onClick={() => view(p, 'ranking')}>Xếp hạng</button>
                                {(p.status === 'draft' || p.status === 'open') && <button className={s.iconBtn} title="Sửa kỳ" onClick={() => cp.editPeriod(p)}><Ic name="edit" size={15} /></button>}
                                {p.status !== 'published' && <button className={s.iconBtn} title="Xoá kỳ" onClick={() => setDel(p)}><Ic name="trash" size={15} /></button>}
                            </div>
                        </div>
                    ))}
                </div>
            )}

            {ask && <Confirm title={`${TEXT[ask.act].title}`} body={<><b>{ask.p.name}</b><br />{TEXT[ask.act].body}</>} danger={TEXT[ask.act].danger} confirmText={TEXT[ask.act].ok} onCancel={() => setAsk(null)}
                             onOk={() => { const { p, act } = ask; setAsk(null); run(() => cpApi.periodAction(p.id, act)); }} />}
            {del && <Confirm title="Xoá kỳ thi đua?" body={<><b>{del.name}</b><br />Toàn bộ {del.entries} bản ghi điểm và khen thưởng của kỳ sẽ bị xoá vĩnh viễn.</>} danger confirmText="Xoá kỳ" input={{ label: `Gõ đúng tên kỳ để xác nhận`, match: del.name }} onCancel={() => setDel(null)}
                             onOk={() => { const p = del; setDel(null); run(() => cpApi.deletePeriod(p.id) as Promise<{ message: string }>); }} />}
        </div>
    );
}