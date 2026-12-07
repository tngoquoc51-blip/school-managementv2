'use client';

import { useState } from 'react';
import s from '../bgh.module.css';
import { bghApi, errorMessage } from '../api';
import { ExportBtn, Loading, useLoad } from '../components/common';
import { useBgh } from '../ctx';
import { CAT_TONE, fmtDT } from '../format';
import { Card, Chip, Empty, Icon, useToast } from '../ui';

export default function WatchTab() {
    const c = useBgh(); const toast = useToast(); const [st, setSt] = useState('open'); const [busy, setBusy] = useState(0);
    const a = useLoad(() => bghApi.watch(c.yearId, st), [st]);
    const act = async (id: number, fn: () => Promise<{ message: string }>) => { setBusy(id); try { const r = await fn(); toast('ok', r.message); c.reload(); } catch (e) { toast('err', errorMessage(e)); } finally { setBusy(0); } };
    return (
        <div className={s.stack}>
            <div className={s.statusTabs}>
                {[['open', 'Đang theo dõi'], ['resolved', 'Đã xử lý'], ['', 'Tất cả']].map(([k, l]) => <button key={k} className={`${s.chipBtn} ${st === k ? s.chipBtnOn : ''}`} onClick={() => setSt(k)}>{l}</button>)}
                <span className={s.grow} /><ExportBtn type="watch" label="Xuất danh sách theo dõi" />
            </div>
            <Loading a={a} h={300}>
                <Card title={`${a.data?.length ?? 0} học sinh`} sub="Danh sách Ban Giám hiệu chủ động theo dõi — thêm từ hồ sơ học sinh, tab Học lực, Hạnh kiểm, Tài chính hoặc Cảnh báo">
                    {!a.data?.length ? <Empty icon="eye" title="Chưa có học sinh nào" hint="Mở hồ sơ một học sinh và bấm “Theo dõi” để thêm." /> : (
                        <div className={s.stack}>{a.data.map((w) => (
                            <div key={w.id} className={`${s.watchItem} ${w.status === 'resolved' ? s.watchDone : ''}`}>
                                <div className={s.rowBar}>
                                    <button className={s.nameCell} onClick={() => c.openStudent(w.student_id)}>{w.name}<small>{w.code} · lớp {w.class_name ?? '—'} · GVCN {w.homeroom ?? '—'}</small></button>
                                    <Chip tone={CAT_TONE[w.category] ?? 'mute'}>{c.lk.categories[w.category] ?? w.category}</Chip>
                                    <Chip tone={w.status === 'open' ? 'danger' : 'ok'}>{w.status === 'open' ? 'Đang theo dõi' : 'Đã xử lý'}</Chip>
                                    <span className={s.grow} /><span className={s.muted}>{fmtDT(w.created_at)} · {w.created_by}</span>
                                </div>
                                <div>{w.note || <i className={s.muted}>Không có ghi chú</i>}</div>
                                {w.resolved_note && <div className={s.muted}>Kết quả xử lý: {w.resolved_note} ({fmtDT(w.resolved_at)})</div>}
                                <div className={s.btnRow}>
                                    {w.class_id && c.me.can_admin && <button className={s.btnSm} onClick={() => c.openNotify(w.class_id!, { title: `Theo dõi học sinh ${w.name}`, message: w.note })}><Icon name="send" size={12} /> Nhắn GVCN</button>}
                                    {c.me.can_admin && (w.status === 'open'
                                        ? <button className={s.btnSm} disabled={busy === w.id} onClick={() => act(w.id, () => bghApi.setWatch(w.id, 'resolved', 'Đã xử lý'))}>Đánh dấu đã xử lý</button>
                                        : <button className={s.btnSm} disabled={busy === w.id} onClick={() => act(w.id, () => bghApi.setWatch(w.id, 'open'))}>Mở lại</button>)}
                                    {c.me.can_admin && <button className={`${s.btnSm} ${s.btnDanger}`} disabled={busy === w.id} onClick={() => { if (window.confirm('Xoá học sinh này khỏi danh sách theo dõi?')) act(w.id, () => bghApi.delWatch(w.id)); }}>Xoá</button>}
                                </div>
                            </div>))}</div>
                    )}
                </Card>
            </Loading>
        </div>
    );
}