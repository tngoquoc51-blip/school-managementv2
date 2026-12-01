'use client';
import React, { useEffect, useMemo, useState } from 'react';
import { hcGet, hcSend, useHc, ago, dmy, hm, errText } from '@/lib/hr-contact';
import { useHc2 } from '../_ctx';
import { Card, Chip, Drawer, Empty, ErrorBox, Field, PageLoading, Tabs } from '../_components/ui';

const AUD: Record<string, string> = { class: 'Cả lớp', students: 'Học sinh chọn', risk: 'Học sinh có dấu hiệu rủi ro', no_contact: 'Chưa liên hệ 30 ngày' };

export default function Messages() {
    const { q, toast, bump, version } = useHc2(); const [tab, setTab] = useState<'new' | 'sent'>('new');
    const meta = useHc<any>('meta', q).data; const stu = useHc<any>('parents', { ...q, v: version }).data;
    const list = useHc<any>('messages', { ...q, v: version });
    const [f, setF] = useState<any>({ audience: 'class', student_ids: [] as number[], title: '', body: '', priority: 'normal', template_code: '' }); const [pv, setPv] = useState<any>(null); const [busy, setBusy] = useState(false);
    const [detail, setDetail] = useState<number | null>(null); const [filter, setFilter] = useState('');
    const set = (k: string, v: any) => setF((o: any) => ({ ...o, [k]: v }));
    const pick = (code: string) => { const t = meta.templates.find((x: any) => x.code === code); setF((o: any) => ({ ...o, template_code: code, title: t?.title || '', body: t?.body || '' })); };
    useEffect(() => { if (meta && !f.title && meta.templates[0]) pick('general'); }, [meta]); // eslint-disable-line
    useEffect(() => { const t = setTimeout(() => { hcSend('POST', '/messages/preview', { audience: f.audience, student_ids: f.student_ids, title: f.title, body: f.body }, q).then((r) => setPv(r.data)).catch(() => setPv(null)); }, 350); return () => clearTimeout(t); }, [f.audience, f.student_ids, f.title, f.body, q.class_id]); // eslint-disable-line
    const students = useMemo(() => (stu?.items || []).filter((s: any) => !filter || (s.name + s.code).toLowerCase().includes(filter.toLowerCase())), [stu, filter]);
    if (!meta || !stu) return <PageLoading />;
    const can = f.title.trim().length >= 3 && f.body.trim().length >= 10 && pv && pv.recipients > 0 && !busy;
    const send = async () => {
        if (!confirm(`Gửi thông báo này tới ${pv.recipients} học sinh/phụ huynh?`)) return;
        setBusy(true);
        try { const r = await hcSend('POST', '/messages', f, q); toast(r.message || 'Đã gửi'); bump(); setTab('sent'); }
        catch (e) { toast(errText(e), 'err'); } finally { setBusy(false); }
    };
    const saveTpl = async () => {
        const name = prompt('Đặt tên cho mẫu tin nhắn mới:'); if (!name) return;
        try { await hcSend('POST', '/templates', { name, title: f.title, body: f.body }, q); toast('Đã lưu mẫu tin nhắn'); bump(); } catch (e) { toast(errText(e), 'err'); }
    };
    return (
        <>
            <div className="hc-filters"><Tabs value={tab} onChange={setTab} items={[{ id: 'new', label: 'Soạn thông báo' }, { id: 'sent', label: 'Đã gửi', badge: list.data?.length || undefined }]} /></div>
            {tab === 'new' ? (
                <div className="hc-two">
                    <Card title="Soạn thông báo gửi phụ huynh" sub="Tin hiện trong cổng học sinh / phụ huynh. Biến tự thay theo từng học sinh: {ten_hoc_sinh} {lop} {ten_gv} {ngay}">
                        <div className="hc-form">
                            <Field label="Gửi tới"><select className="hc-in" value={f.audience} onChange={(e) => set('audience', e.target.value)}>{Object.entries(AUD).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
                            <Field label="Mẫu tin nhắn"><select className="hc-in" value={f.template_code} onChange={(e) => pick(e.target.value)}><option value="">— Tự soạn —</option>{meta.templates.map((t: any) => <option key={t.code} value={t.code}>{t.name}</option>)}</select></Field>
                            <Field label="Tiêu đề" full><input className="hc-in" value={f.title} onChange={(e) => set('title', e.target.value)} maxLength={200} /></Field>
                            <Field label="Nội dung" full><textarea className="hc-in" rows={7} value={f.body} onChange={(e) => set('body', e.target.value)} maxLength={4000} /></Field>
                            <Field label="Mức độ"><select className="hc-in" value={f.priority} onChange={(e) => set('priority', e.target.value)}><option value="normal">Bình thường</option><option value="high">Quan trọng</option></select></Field>
                        </div>
                        {f.audience === 'students' && (
                            <div className="hc-pick"><div className="top"><input className="hc-in" placeholder="Tìm học sinh…" value={filter} onChange={(e) => setFilter(e.target.value)} /><button className="hc-btn ghost sm" onClick={() => set('student_ids', students.map((s: any) => s.id))}>Chọn tất cả</button><button className="hc-btn ghost sm" onClick={() => set('student_ids', [])}>Bỏ chọn</button></div>
                                <div className="grid">{students.map((s: any) => <label key={s.id}><input type="checkbox" checked={f.student_ids.includes(s.id)} onChange={() => set('student_ids', f.student_ids.includes(s.id) ? f.student_ids.filter((x: number) => x !== s.id) : [...f.student_ids, s.id])} /> {s.name}</label>)}</div></div>)}
                        <div className="hc-send"><button className="hc-btn ghost" onClick={saveTpl} disabled={f.body.trim().length < 10}>Lưu thành mẫu</button><button className="hc-btn" disabled={!can} onClick={send}>{busy ? 'Đang gửi…' : `Gửi${pv ? ` cho ${pv.recipients} người` : ''}`}</button></div>
                    </Card>
                    <div className="hc-stack">
                        <Card title="Xem trước" sub="Đúng như phụ huynh nhận được">{pv && pv.recipients > 0 ? <div className="hc-preview"><Chip tone="teal">Mẫu cho {pv.sample_title ? 'học sinh đầu danh sách' : ''}</Chip><b>{pv.sample_title}</b><p>{pv.sample_body}</p></div> : <Empty>Chưa có người nhận. Hãy chọn nhóm người nhận.</Empty>}</Card>
                        <Card title="Người nhận"><dl className="hc-kv"><dt>Số người nhận</dt><dd>{pv?.recipients ?? 0}</dd><dt>Đã có tài khoản cổng</dt><dd>{pv?.with_account ?? 0}</dd><dt>Chưa có tài khoản</dt><dd>{(pv?.recipients ?? 0) - (pv?.with_account ?? 0)}</dd></dl><p className="hc-hint">Học sinh chưa có tài khoản sẽ không nhận được thông báo; nên gọi điện trực tiếp.</p></Card>
                    </div>
                </div>
            ) : (
                <Card flush>
                    {list.error ? <ErrorBox msg={list.error} retry={list.reload} /> : !list.data ? <PageLoading /> : list.data.length === 0 ? <Empty>Chưa gửi thông báo nào.</Empty> : (
                        <div className="hc-tw"><table className="hc-table"><thead><tr><th>Thông báo</th><th>Gửi tới</th><th>Đã nhận</th><th>Đã đọc</th><th>Thời gian</th></tr></thead>
                            <tbody>{list.data.map((m: any) => { const dl = Number(m.delivered || 0), rd = Number(m.read_n || 0); return (
                                <tr key={m.id} className="click" onClick={() => setDetail(m.id)}><td><b>{m.title}</b>{m.priority === 'high' && <Chip tone="bad">Quan trọng</Chip>}<small className="blk">{m.sender_name}</small></td><td>{AUD[m.audience]}<small className="blk">{m.recipients} người</small></td>
                                    <td>{dl}/{m.recipients}</td><td><div className="hc-meter"><span style={{ width: `${dl ? (rd / dl) * 100 : 0}%` }} /></div><small>{rd}/{dl} ({dl ? Math.round((rd / dl) * 100) : 0}%)</small></td><td>{ago(m.created_at)}</td></tr>); })}</tbody></table></div>)}
                </Card>
            )}
            {detail !== null && <Drawer title="Chi tiết thông báo" onClose={() => setDetail(null)}><Detail id={detail} q={q} /></Drawer>}
        </>
    );
}

function Detail({ id, q }: { id: number; q: any }) {
    const { data, error, loading, reload } = useHc<any>(`messages/${id}`, q);
    if (loading && !data) return <PageLoading />; if (error || !data) return <ErrorBox msg={error || ''} retry={reload} />;
    const m = data.message;
    return (
        <div><div className="hc-preview"><b>{m.title}</b><p>{m.body}</p><small>Gửi bởi {m.sender_name} · {dmy(m.created_at)} {hm(m.created_at)}</small></div>
            <h4 className="hc-h4">Người nhận ({data.recipients.length})</h4>
            <ul className="hc-list">{data.recipients.map((r: any) => <li key={r.student_id}><div><b>{r.full_name}</b><small>{r.code}</small></div>{!r.delivered ? <Chip tone="bad">Chưa có tài khoản</Chip> : r.is_read ? <Chip tone="ok">Đã đọc {r.read_at ? ago(r.read_at) : ''}</Chip> : <Chip tone="warn">Chưa đọc</Chip>}</li>)}</ul></div>
    );
}