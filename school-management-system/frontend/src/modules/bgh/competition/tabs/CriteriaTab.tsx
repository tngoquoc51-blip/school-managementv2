'use client';

import { useState } from 'react';
import s from '../../logs/logs.module.css';
import c from '../competition.module.css';
import { Confirm, Empty, useToast } from '../../logs/components/ui';
import { cpApi } from '../api';
import { Ic, PtsChip, Tone, errText } from '../components/bits';
import { useCp } from '../ctx';
import { GROUP, GROUP_KEYS, pts } from '../format';
import type { Criterion } from '../types';

export default function CriteriaTab() {
    const cp = useCp(); const toast = useToast();
    const [del, setDel] = useState<Criterion | null>(null);
    const [busy, setBusy] = useState(false);
    const [show, setShow] = useState('all');
    const list = cp.lk.criteria.filter((k) => show === 'all' || (show === 'on' ? k.active : !k.active));

    const run = async (fn: () => Promise<{ message: string }>) => {
        setBusy(true);
        try { const r = await fn(); toast('ok', r.message); await cp.reloadAll(); } catch (e) { toast('err', errText(e)); } finally { setBusy(false); }
    };

    return (
        <div className={s.stack}>
            <div className={c.toolbar}>
                <div className={c.chipPick}>
                    {[['all', 'Tất cả'], ['on', 'Đang áp dụng'], ['off', 'Đã ẩn']].map(([k, l]) => <button key={k} className={`${c.chipBtn} ${show === k ? c.on : ''}`} onClick={() => setShow(k)}>{l}</button>)}
                </div>
                <div className={c.right} />
                <button className={`${s.btn} ${s.primary}`} onClick={() => cp.editCriterion()}><Ic name="plus" size={15} /> Thêm tiêu chí</button>
            </div>
            <div className={c.note}>Tiêu chí chia theo 6 nhóm. Tiêu chí <b>tự động</b> lấy dữ liệu từ Điểm danh và Sổ điểm khi bấm “Đồng bộ tự động” ở kỳ đang mở. Tiêu chí đã có điểm chỉ ẩn được, không xoá.</div>

            {GROUP_KEYS.map((g) => {
                const items = list.filter((k) => k.group_key === g);
                if (!items.length) return null;
                return (
                    <section key={g}>
                        <div className={c.grpHead} style={{ borderLeft: `4px solid ${GROUP[g].color}` }}>{GROUP[g].label}<span className={`${s.small} ${s.muted}`} style={{ fontWeight: 500 }}>{items.length} tiêu chí</span></div>
                        {items.map((k) => (
                            <div key={k.id} className={`${c.critRow} ${k.active ? '' : c.off}`}>
                                <span className={c.critCode}>{k.code}</span>
                                <div>
                                    <div className={c.tdMain}>{k.name} {k.auto_source !== 'none' && <Tone tone="info">Tự động · {k.auto_source === 'attendance' ? 'điểm danh' : 'sổ điểm'}</Tone>} {k.is_system ? <Tone tone="muted">Hệ thống</Tone> : null}</div>
                                    <div className={c.tdSub}>{k.description || '—'} · đã dùng {k.used} lần</div>
                                </div>
                                <div style={{ textAlign: 'right' }}>
                                    {k.auto_source === 'none' ? <PtsChip v={k.default_points} text={pts(k.default_points)} /> : <Tone tone="muted">tính theo công thức</Tone>}
                                    <div className={c.tdSub}>tối đa ±{k.max_points}</div>
                                </div>
                                <div className={c.rowActions}>
                                    <button className={s.iconBtn} title="Sửa" onClick={() => cp.editCriterion(k)}><Ic name="edit" size={15} /></button>
                                    <button className={`${s.btn} ${s.sm}`} disabled={busy} onClick={() => run(() => cpApi.toggleCriterion(k.id) as Promise<{ message: string }>)}>{k.active ? 'Ẩn' : 'Bật'}</button>
                                    {!k.is_system && !k.used && <button className={s.iconBtn} title="Xoá" onClick={() => setDel(k)}><Ic name="trash" size={15} /></button>}
                                </div>
                            </div>
                        ))}
                    </section>
                );
            })}
            {list.length === 0 && <div className={s.card}><Empty icon="list" title="Không có tiêu chí" /></div>}
            {del && <Confirm title="Xoá tiêu chí?" body={`${del.code} – ${del.name}`} danger confirmText="Xoá" onCancel={() => setDel(null)} onOk={() => { const k = del; setDel(null); run(() => cpApi.deleteCriterion(k.id) as Promise<{ message: string }>); }} />}
        </div>
    );
}