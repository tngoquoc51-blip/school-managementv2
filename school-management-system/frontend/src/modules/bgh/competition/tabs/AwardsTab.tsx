'use client';

import { useEffect, useState } from 'react';
import s from '../../logs/logs.module.css';
import c from '../competition.module.css';
import { Confirm, Empty, ErrorBox, Skeleton, useAsync, useToast } from '../../logs/components/ui';
import { cpApi } from '../api';
import { Ic, Tone, errText } from '../components/bits';
import { useCp } from '../ctx';
import { AWARD_ICON, num } from '../format';
import type { Award, Period } from '../types';

export default function AwardsTab() {
    const cp = useCp(); const toast = useToast();
    const st = useAsync<{ period: Period; items: Award[] }>();
    const [del, setDel] = useState<Award | null>(null);
    const load = () => st.run(() => cpApi.awards(cp.periodId));
    useEffect(() => { if (cp.periodId) load(); }, [cp.periodId, cp.tick]); // eslint-disable-line react-hooks/exhaustive-deps
    const closed = cp.period?.status === 'closed' || cp.period?.status === 'published';

    const remove = async (a: Award) => {
        try { const r = await cpApi.deleteAward(a.id); toast('ok', r.message); cp.reloadAll(); } catch (e) { toast('err', errText(e)); }
    };
    if (!cp.periodId) return <div className={s.card}><Empty icon="trophy" title="Chưa có kỳ thi đua" /></div>;

    return (
        <div className={s.stack}>
            <div className={c.toolbar}>
                <div className={`${s.small} ${s.muted}`}>Khen thưởng kỳ: <b>{cp.period?.name}</b></div>
                <div className={c.right} />
                {closed ? <button className={`${s.btn} ${s.primary}`} onClick={() => cp.newAward()}><Ic name="trophy" size={15} /> Trao khen thưởng</button> : <span className={`${s.small} ${s.muted}`}>Chốt kỳ để trao khen thưởng</span>}
            </div>
            {st.error ? <ErrorBox message={st.error} onRetry={load} /> : !st.data ? <Skeleton h={240} /> : st.data.items.length === 0 ? (
                <div className={s.card}><Empty icon="trophy" title="Chưa có khen thưởng nào" hint={cp.period?.status === 'closed' ? 'Bấm “Công bố” ở mục Kỳ thi đua để hệ thống tạo danh hiệu Top 3, nhất khối, lớp tiến bộ.' : 'Danh hiệu được tạo khi công bố kỳ, hoặc trao thủ công sau khi chốt kỳ.'} /></div>
            ) : (
                <div className={c.cards}>
                    {st.data.items.map((a) => (
                        <div key={a.id} className={c.awardCard}>
                            <div className={c.awardIcon}>{AWARD_ICON[a.award_type] ?? '🏅'}</div>
                            <div className={c.grow}>
                                <div className={c.tdMain}>{a.title}</div>
                                <div><button className={s.linkBtn} onClick={() => cp.openClass(a.class_id)}><b>Lớp {a.class_name}</b></button> <span className={c.tdSub}>· GVCN {a.homeroom ?? '—'}</span></div>
                                <div className={c.tdSub}>{a.total !== null ? `${num(a.total)} điểm` : ''}{a.rank_no ? ` · hạng ${a.rank_no}` : ''}{a.note ? ` · ${a.note}` : ''}</div>
                                <div style={{ marginTop: 6 }}>{a.auto_generated ? <Tone tone="info">Tự động</Tone> : <Tone tone="warn">Thủ công · {a.decided_by ?? '—'}</Tone>}</div>
                            </div>
                            <button className={s.iconBtn} title="Gỡ khen thưởng" onClick={() => setDel(a)}><Ic name="trash" size={15} /></button>
                        </div>
                    ))}
                </div>
            )}
            {del && <Confirm title="Gỡ khen thưởng?" body={`“${del.title}” của lớp ${del.class_name}.`} danger confirmText="Gỡ" onCancel={() => setDel(null)} onOk={() => { const a = del; setDel(null); remove(a); }} />}
        </div>
    );
}