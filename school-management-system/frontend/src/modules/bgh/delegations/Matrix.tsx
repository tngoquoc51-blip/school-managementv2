'use client';

import { useState } from 'react';
import { Badge, Btn, Card, Empty, Icon, Skeleton } from '../../admin/settings/ui';
import { dgApi, errMsg, fmtD, money, nf, PageProps, ROLE, useData } from './api';

function Check({ meta }: { meta: any }) {
    const [staff, setStaff] = useState(''); const [type, setType] = useState(''); const [amount, setAmount] = useState('');
    const [res, setRes] = useState<any>(null); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
    const run = () => { setBusy(true); setErr(''); setRes(null); dgApi.check({ staff_id: staff, type_code: type, amount }).then(setRes).catch((e) => setErr(errMsg(e))).finally(() => setBusy(false)); };
    return (
        <Card icon="search" title="Kiểm tra quyền duyệt" desc="Chọn một nhân sự và loại hồ sơ để biết hôm nay họ có được duyệt thay hay không">
            <div className="dg-row2" style={{ gridTemplateColumns: '1fr 1fr 160px auto', alignItems: 'end' }}>
                <div><label className="dg-note">Nhân sự</label><select className="st-in" value={staff} onChange={(e) => setStaff(e.target.value)}><option value="">— chọn —</option>{meta.staff.map((s: any) => <option key={s.id} value={s.id}>{s.name} ({ROLE[s.role] || s.role})</option>)}</select></div>
                <div><label className="dg-note">Loại hồ sơ</label><select className="st-in" value={type} onChange={(e) => setType(e.target.value)}><option value="">— chọn —</option>{meta.types.map((t: any) => <option key={t.code} value={t.code}>{t.name}</option>)}</select></div>
                <div><label className="dg-note">Số tiền (nếu có)</label><input type="number" className="st-in" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0" /></div>
                <Btn kind="pri" icon="check" busy={busy} disabled={!staff || !type} onClick={run}>Kiểm tra</Btn>
            </div>
            {err && <div className="st-alert bad" style={{ marginTop: 12 }}><Icon name="alert" /> {err}</div>}
            {res && (
                <div className={`dg-verdict ${res.allowed ? 'yes' : 'no'}`} style={{ marginTop: 12 }}>
                    <span className="ic"><Icon name={res.allowed ? 'check' : 'x'} size={22} /></span>
                    <div><b style={{ fontSize: 15 }}>{res.allowed ? `${res.staff?.full_name} ĐƯỢC duyệt “${res.type?.name}”` : `${res.staff?.full_name} KHÔNG được duyệt “${res.type?.name}”`}</b>
                        <div className="dg-note" style={{ marginTop: 3 }}>{res.allowed ? `Theo ủy quyền ${res.delegation.code} của ${res.delegation.delegator_name}, đến ${fmtD(res.delegation.to_date)}.` : res.reason}</div></div>
                </div>)}
        </Card>
    );
}

export default function Matrix({ meta, tick, go, openDetail }: PageProps) {
    const { data: d, loading, err } = useData(() => dgApi.matrix(), [tick]);
    if (loading && !d) return <Skeleton rows={3} />;
    if (err || !d) return <div className="st-alert bad"><Icon name="alert" /> {err || 'Không tải được dữ liệu'}</div>;
    const covered = d.items.filter((t: any) => t.delegates_now.length).length;
    return (
        <>
            <div className="st-alert info"><Icon name="info" /> Hôm nay có <b>{covered}/{d.items.length}</b> loại hồ sơ đang có người duyệt thay. Mỗi thẻ cho biết cấp duyệt gốc, số hồ sơ đang chờ và những ai đang được ủy quyền.</div>
            <div className="dg-mx" style={{ margin: '16px 0' }}>
                {d.items.map((t: any) => (
                    <div key={t.code} className={`dg-mx-card ${t.locked ? 'locked' : ''}`}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'flex-start' }}>
                            <div><h4>{t.name}</h4><div className="sub">{t.description}</div></div>
                            {t.locked ? <Badge kind="bad">Không ủy quyền</Badge> : !t.is_active ? <Badge>Ngừng dùng</Badge> : null}
                        </div>
                        <div className="dg-mx-line"><Badge kind="pri">Cấp duyệt: {ROLE[t.approver_role] || t.approver_role}</Badge><Badge>SLA {t.sla_hours}h</Badge>{t.pending > 0 && <Badge kind={t.overdue ? 'bad' : 'warn'}>{t.pending} đang chờ{t.overdue ? ` · ${t.overdue} quá hạn` : ''}</Badge>}</div>
                        {t.delegates_now.length === 0 && t.delegates_soon.length === 0 && <div className="dg-note">{t.locked ? 'Quy tắc của trường không cho phép ủy quyền loại này.' : 'Không có ủy quyền, do cấp duyệt gốc trực tiếp xử lý.'}</div>}
                        {t.delegates_now.map((x: any) => <div key={x.id} className="dg-mx-del" role="button" style={{ cursor: 'pointer' }} onClick={() => openDetail(x.id)}><Icon name="shield" size={16} /><div><b>{x.delegate}</b><small>thay {x.delegator} · đến {fmtD(x.to)}{x.limit != null ? ` · hạn mức ${money(x.limit)}` : ''}</small></div></div>)}
                        {t.delegates_soon.map((x: any) => <div key={x.id} className="dg-mx-del soon" role="button" style={{ cursor: 'pointer' }} onClick={() => openDetail(x.id)}><Icon name="calendar" size={16} /><div><b>{x.delegate}</b><small>sắp hiệu lực từ {fmtD(x.from)} · thay {x.delegator}</small></div></div>)}
                    </div>))}
            </div>
            <Check meta={meta} />
        </>
    );
}