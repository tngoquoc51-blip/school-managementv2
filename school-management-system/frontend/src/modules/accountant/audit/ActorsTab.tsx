'use client';
import { useEffect, useState } from 'react';
import { auditService, errMsg } from './auditService';
import { ago, fmtMoney, RISK_COLOR, RISK_LABEL } from './constants';
import type { ActorRow, TabProps } from './types';
import { Avatar, Badge, Empty, SkelRows, useUI } from './ui';

export default function ActorsTab({ days, tick, goTab }: TabProps) {
    const { toast } = useUI();
    const [rows, setRows] = useState<ActorRow[] | null>(null);
    const [sort, setSort] = useState<keyof ActorRow>('events');
    useEffect(() => { setRows(null); auditService.actors({ days }).then(setRows).catch((e) => toast('error', 'Không tải được danh sách', errMsg(e))); }, [days, tick]);

    const sorted = [...(rows ?? [])].sort((a, b) => Number(b[sort]) - Number(a[sort]));
    const th = (k: keyof ActorRow, l: string, num = true) => <th className={num ? 'num' : ''} style={{ cursor: 'pointer' }} onClick={() => setSort(k)}>{l}{sort === k ? ' ↓' : ''}</th>;

    return (
        <section className="au-card">
            <div className="au-card-h"><h3>Người thực hiện & mức độ rủi ro</h3><span style={{ fontSize: 12, color: 'var(--muted)' }}>Điểm rủi ro = nghiêm trọng × 5 + cảnh báo × 2 + ngoài giờ × 1</span></div>
            {!rows ? <SkelRows /> : !rows.length ? <Empty icon="user" text="Chưa có người thực hiện nào" /> : (
                <div className="au-table-wrap"><table className="au-table">
                    <thead><tr><th>Người dùng</th>{th('events', 'Hoạt động')}{th('confirmed', 'Phiếu xác nhận')}{th('money', 'Số tiền xác nhận')}{th('rejected', 'Từ chối/hủy')}{th('off_hours', 'Ngoài giờ')}{th('active_days', 'Ngày hoạt động')}<th>Gần nhất</th>{th('risk_score', 'Rủi ro', false)}</tr></thead>
                    <tbody>{sorted.map((a) => (
                        <tr key={a.name + a.role} className="row" onClick={() => goTab('events', { actor: a.name })}>
                            <td><div className="au-cell"><Avatar name={a.name} /><div>{a.name}<small>{a.role}</small></div></div></td>
                            <td className="num">{a.events}</td><td className="num">{a.confirmed}</td><td className="num au-money">{a.money ? fmtMoney(a.money) : '—'}</td>
                            <td className="num" style={{ color: a.rejected ? 'var(--bad)' : undefined }}>{a.rejected}</td><td className="num">{a.off_hours}</td><td className="num">{a.active_days}</td>
                            <td style={{ whiteSpace: 'nowrap' }}>{ago(a.last_at)}</td>
                            <td><div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                <div className="au-risk-bar"><i style={{ width: `${Math.min(100, a.risk_score * 3)}%`, background: RISK_COLOR[a.risk] }} /></div>
                                <Badge tone={a.risk === 'high' ? 'bad' : a.risk === 'medium' ? 'warn' : 'ok'}>{RISK_LABEL[a.risk]} · {a.risk_score}</Badge></div></td>
                        </tr>))}</tbody></table></div>)}
        </section>
    );
}