'use client';

import { useState } from 'react';
import s from '../bgh.module.css';
import { bghApi } from '../api';
import { ExportBtn, Loading, useLoad } from '../components/common';
import { useBgh } from '../ctx';
import { Card, Chip, Icon } from '../ui';

const KINDS: Record<string, string> = { hoc_luc: 'Học lực', hanh_kiem: 'Hạnh kiểm', hoc_phi: 'Học phí', lop: 'Lớp học' };

export default function AlertsTab() {
    const c = useBgh(); const [kind, setKind] = useState(''); const [lv, setLv] = useState('');
    const a = useLoad(() => bghApi.alerts(c.scope), []);
    const all = a.data ?? []; const list = all.filter((x) => (!kind || x.kind === kind) && (!lv || x.level === lv));
    const count = (k: string) => all.filter((x) => x.kind === k).length;
    return (
        <div className={s.stack}>
            <div className={s.statusTabs}>
                <button className={`${s.chipBtn} ${!kind ? s.chipBtnOn : ''}`} onClick={() => setKind('')}>Tất cả ({all.length})</button>
                {Object.entries(KINDS).map(([k, l]) => <button key={k} className={`${s.chipBtn} ${kind === k ? s.chipBtnOn : ''}`} onClick={() => setKind(k)}>{l} ({count(k)})</button>)}
                <span className={s.grow} />
                <select className={s.input} style={{ width: 'auto' }} value={lv} onChange={(e) => setLv(e.target.value)} aria-label="Mức độ"><option value="">Mọi mức độ</option><option value="high">Mức cao</option><option value="mid">Trung bình</option></select>
                <ExportBtn type="alerts" />
            </div>
            <Loading a={a} h={380}>
                <Card title={`${list.length} cảnh báo`} sub="Tự động tính từ điểm, hạnh kiểm và học phí hiện tại. Bấm một dòng để xem chi tiết." flush>
                    {list.length === 0 ? <div style={{ padding: 18 }} className={s.muted}>Không có cảnh báo nào.</div> : (
                        <ul className={s.alerts} style={{ padding: '12px 14px' }}>{list.slice(0, 200).map((x, i) => (
                            <li key={i}><div className={`${s.alert} ${x.level === 'high' ? s.lvHigh : s.lvMid}`}>
                                <span className={`${s.alertIcon} ${x.level === 'high' ? s.al_danger : s.al_warn}`}><Icon name="alert" size={16} /></span>
                                <button className={s.nameCell} style={{ flex: 1 }} onClick={() => (x.student_id ? c.openStudent(x.student_id) : x.class_id && c.openClass(x.class_id))}>{x.title}<small>{x.detail}</small></button>
                                <Chip tone={x.level === 'high' ? 'danger' : 'warn'}>{KINDS[x.kind] ?? x.kind}</Chip>
                                {c.me.can_admin && x.student_id && <button className={s.btnSm} onClick={() => c.openWatch(x.student_id!, x.kind)}><Icon name="eye" size={12} /> Theo dõi</button>}
                                {c.me.can_admin && x.class_id && <button className={s.btnSm} onClick={() => c.openNotify(x.class_id!, { title: 'Cảnh báo từ Ban Giám hiệu', message: `${x.title}. ${x.detail}.` })}><Icon name="send" size={12} /> Nhắn GVCN</button>}
                            </div></li>))}</ul>
                    )}
                    {list.length > 200 && <div style={{ padding: '0 18px 14px' }} className={s.muted}>Hiển thị 200 / {list.length} cảnh báo — hãy lọc hoặc xuất CSV để xem đầy đủ.</div>}
                </Card>
            </Loading>
        </div>
    );
}