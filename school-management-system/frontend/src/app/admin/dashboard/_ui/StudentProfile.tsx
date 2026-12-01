'use client';

import React, { useState } from 'react';
import { dx, useDx, n0, n1, pc, vnd, dmy, ago, FLAG_SHORT, LEVEL_COLOR } from '../_lib/api';
import { useDash } from '../_lib/ctx';
import { Card, ErrorBox, Initials, LevelPill, PageSkeleton, Pill, Tabs, Empty } from './kit';
import { Columns, Bars } from './charts';

type Tab = 'diem' | 'chuyencan' | 'kyluat' | 'hocphi' | 'lichsu' | 'ghichu';
const STATUS: Record<string, [string, 'ok' | 'warn' | 'bad' | 'gray']> = {
    pending: ['Chờ duyệt', 'warn'], approved: ['Đã duyệt', 'bad'], resolved: ['Đã xử lý', 'ok'], rejected: ['Từ chối', 'gray'],
    present: ['Có mặt', 'ok'], late: ['Đi muộn', 'warn'], excused: ['Có phép', 'info' as any], unexcused: ['Không phép', 'bad'],
};

export function StudentProfile({ id }: { id: number }) {
    const { q, toast } = useDash();
    const { data, error, loading, reload, refresh } = useDx<any>(`students/${id}`, q);
    const [tab, setTab] = useState<Tab>('diem');
    const [sem, setSem] = useState<'1' | '2'>('1');
    const [note, setNote] = useState('');
    const [busy, setBusy] = useState(false);

    if (loading && !data) return <PageSkeleton rows={1} />;
    if (error || !data) return <ErrorBox msg={error || 'Không có dữ liệu'} retry={reload} />;
    const s = data.student, rank = data.rank, u = data.uniqueness;
    const scores: any[] = data.scores[sem] || [];
    const act = async (fn: () => Promise<any>, ok: string) => { setBusy(true); try { await fn(); toast(ok); await refresh(false, true); } catch (e: any) { toast(e.message, 'err'); } finally { setBusy(false); } };

    return (
        <div>
            <div className="dx-prof-h">
                <Initials name={s.name} />
                <div><h2>{s.name}</h2><p>{s.code} · Lớp {s.class_name} · {s.gender} · Sinh {dmy(s.dob)}</p>
                    <div className="dx-flags" style={{ marginTop: 6 }}>{s.flags.length ? s.flags.map((f: string) => <Pill key={f} tone="warn">{FLAG_SHORT[f] || f}</Pill>) : <Pill tone="ok">Không có dấu hiệu rủi ro</Pill>}</div></div>
                <div className="dx-prof-k">
                    <div><small>ĐTB học kỳ</small><b>{n1(s.avg, 2)}</b></div>
                    <div><small>Học lực</small><b style={{ color: LEVEL_COLOR[s.level] }}>{s.level || '—'}</b></div>
                    <div><small>Xếp hạng lớp</small><b>{rank.in_class ? `${rank.in_class}/${rank.class_size}` : '—'}</b></div>
                    <div><small>Xếp hạng khối</small><b>{rank.in_grade ? `${rank.in_grade}/${rank.grade_size}` : '—'}</b></div>
                </div>
            </div>
            <div className={`dx-uniq ${u.unique ? '' : 'bad'}`}>
                {u.unique ? <>✔ Dữ liệu học lực của em là <b>duy nhất</b>: đã đối chiếu với {u.compared - 1} học sinh khác, không có bảng điểm trùng. Mã đối chiếu <code>{u.signature}</code></>
                    : <>⚠ Phát hiện bảng điểm trùng với {u.duplicates.length} học sinh khác (mã {u.duplicates.join(', ')}). Cần kiểm tra nhập liệu.</>}
            </div>
            <div style={{ marginBottom: 12 }}>
                <Tabs<Tab> value={tab} onChange={setTab} items={[{ id: 'diem', label: 'Điểm số' }, { id: 'chuyencan', label: 'Chuyên cần' }, { id: 'kyluat', label: 'Kỷ luật · Khen thưởng' }, { id: 'hocphi', label: 'Học phí' }, { id: 'lichsu', label: 'Lịch sử' }, { id: 'ghichu', label: 'Ghi chú', badge: data.notes.length || undefined }]} />
            </div>

            {tab === 'diem' && (
                <Card title="Điểm theo môn" sub="So với trung bình của cả lớp" actions={<Tabs<'1' | '2'> value={sem} onChange={setSem} items={[{ id: '1', label: 'Học kỳ 1' }, { id: '2', label: 'Học kỳ 2' }]} />} flush>
                    {scores.length === 0 ? <Empty>Chưa có điểm học kỳ này.</Empty> : (
                        <div className="dx-tbl-wrap"><table className="dx-tbl"><thead><tr><th>Môn</th><th>Thường xuyên</th><th className="c">GK</th><th className="c">CK</th><th className="c">TBM</th><th className="c">TB lớp</th></tr></thead>
                            <tbody>{scores.map((r) => {
                                const t = Number(r.tbm), low = r.kind === 'score' && r.tbm !== null && t < 5;
                                return (<tr key={r.subject}><td><b>{r.subject}</b></td>
                                    <td>{r.kind === 'score' ? r.tx.map((v: string) => n1(v)).join(' · ') : <span className="dx-muted">Nhận xét</span>}</td>
                                    <td className="c">{r.gk !== null ? n1(r.gk) : '—'}</td><td className="c">{r.ck !== null ? n1(r.ck) : '—'}</td>
                                    <td className="c"><b style={{ color: low ? 'var(--dx-coral)' : undefined }}>{r.kind === 'score' ? n1(r.tbm) : (r.assessment || '—')}</b></td>
                                    <td className="c dx-muted">{r.class_avg !== null ? n1(r.class_avg, 2) : '—'}</td></tr>);
                            })}</tbody></table></div>
                    )}
                </Card>
            )}

            {tab === 'chuyencan' && (
                <div className="dx-grid dx-g-2">
                    <Card title="Điểm danh theo tháng" sub={`Chuyên cần cả năm: ${pc(s.att_rate)}`}>
                        <Columns height={150} items={data.attendance.months.map((m: any) => ({ label: m.m.slice(5) + '/' + m.m.slice(2, 4), value: Number(m.p) + Number(m.l), color: 'var(--dx-teal)' }))} />
                        <dl className="dx-kv" style={{ marginTop: 12 }}><dt>Đi muộn</dt><dd>{s.late}</dd><dt>Vắng có phép</dt><dd>{s.excused}</dd><dt>Vắng không phép</dt><dd style={{ color: s.unexcused >= 8 ? 'var(--dx-coral)' : undefined }}>{s.unexcused}</dd></dl>
                    </Card>
                    <Card title="Các buổi vắng / muộn gần nhất" flush>
                        {data.attendance.recent.length === 0 ? <Empty>Em chưa vắng buổi nào.</Empty> : (
                            <table className="dx-tbl"><tbody>{data.attendance.recent.map((a: any, i: number) => <tr key={i}><td>{dmy(a.att_date)}</td><td><Pill tone={STATUS[a.status]?.[1] as any}>{STATUS[a.status]?.[0] || a.status}</Pill></td><td className="dx-muted">{a.note || ''}</td></tr>)}</tbody></table>
                        )}
                    </Card>
                </div>
            )}

            {tab === 'kyluat' && (
                <div className="dx-grid dx-g-2">
                    <Card title={`Vi phạm (${data.discipline.length})`} flush>
                        {data.discipline.length === 0 ? <Empty>Không có vi phạm.</Empty> : <table className="dx-tbl"><tbody>{data.discipline.map((d: any) => <tr key={d.code}><td>{dmy(d.occurred_at)}</td><td><b>{d.category}</b><br /><small className="dx-muted">{d.description}</small></td><td className="r">−{d.points}</td><td><Pill tone={STATUS[d.status]?.[1]}>{STATUS[d.status]?.[0] || d.status}</Pill></td></tr>)}</tbody></table>}
                    </Card>
                    <Card title={`Khen thưởng (${data.commendations.length})`} flush>
                        {data.commendations.length === 0 ? <Empty>Chưa có khen thưởng.</Empty> : <table className="dx-tbl"><tbody>{data.commendations.map((d: any, i: number) => <tr key={i}><td>{dmy(d.awarded_date)}</td><td><b>{d.title}</b></td><td className="r">+{d.points}</td><td><Pill tone={STATUS[d.status]?.[1]}>{STATUS[d.status]?.[0] || d.status}</Pill></td></tr>)}</tbody></table>}
                    </Card>
                </div>
            )}

            {tab === 'hocphi' && (
                <Card title="Học phí năm học" sub={`Đã nộp ${vnd(s.paid)} / ${vnd(s.billed)} · Còn nợ ${vnd(s.debt)}`} flush>
                    {data.invoices.length === 0 ? <Empty>Chưa có hóa đơn.</Empty> : <table className="dx-tbl"><thead><tr><th>Khoản thu</th><th>Hạn nộp</th><th className="r">Phải nộp</th><th className="r">Đã nộp</th><th>Trạng thái</th></tr></thead>
                        <tbody>{data.invoices.map((i: any) => { const left = Number(i.total) - Number(i.paid); return <tr key={i.code}><td><b>{i.title}</b><br /><small className="dx-muted">{i.code}</small></td><td>{dmy(i.due_date)}</td><td className="r">{vnd(i.total)}</td><td className="r">{vnd(i.paid)}</td><td>{left <= 0 ? <Pill tone="ok">Đã đóng đủ</Pill> : <Pill tone="bad">Còn {vnd(left)}</Pill>}</td></tr>; })}</tbody></table>}
                </Card>
            )}

            {tab === 'lichsu' && (
                <Card title="Quá trình học tập" flush>
                    <table className="dx-tbl"><thead><tr><th>Năm học</th><th>Lớp</th><th className="c">ĐTB HK1</th><th className="c">ĐTB HK2</th><th>Hạnh kiểm HK1</th><th>Hạnh kiểm HK2</th><th>Cả năm</th></tr></thead>
                        <tbody>{data.history.map((h: any) => <tr key={h.year_id}><td><b>{h.label}</b></td><td>{h.class_name}</td><td className="c">{n1(h.hk1_avg, 2)}</td><td className="c">{n1(h.hk2_avg, 2)}</td><td><LevelPill v={h.hk1} conduct /></td><td><LevelPill v={h.hk2} conduct /></td><td><LevelPill v={h.year_result} conduct /></td></tr>)}</tbody></table>
                    {data.comments.length > 0 && <div style={{ padding: '4px 18px 14px' }}><h3 style={{ fontSize: 13, margin: '14px 0 6px' }}>Nhận xét của giáo viên</h3>{data.comments.map((c: any, i: number) => <p key={i} style={{ fontSize: 13, padding: '6px 0', borderTop: '1px solid var(--dx-line)' }}>{c.content}<br /><small className="dx-muted">{c.teacher || 'Giáo viên'}{c.subject ? ` · ${c.subject}` : ''} · {ago(c.created_at)}</small></p>)}</div>}
                </Card>
            )}

            {tab === 'ghichu' && (
                <Card title="Ghi chú của quản trị viên" sub="Chỉ quản trị viên nhìn thấy">
                    <textarea className="dx-in" rows={3} maxLength={1000} placeholder="Ví dụ: đã liên hệ phụ huynh ngày…" value={note} onChange={(e) => setNote(e.target.value)} />
                    <div style={{ margin: '8px 0 14px' }}><button className="dx-btn" disabled={busy || !note.trim()} onClick={() => act(async () => { await dx(`notes/student/${id}`, { method: 'POST', body: { body: note } }); setNote(''); }, 'Đã lưu ghi chú')}>Lưu ghi chú</button></div>
                    {data.notes.length === 0 ? <Empty>Chưa có ghi chú.</Empty> : <ul className="dx-notes">{data.notes.map((n: any) => (
                        <li key={n.id} className={n.pinned ? 'pin' : ''}>{n.body}<small><span>{n.created_by_name} · {ago(n.created_at)}</span>
                            <span><button className="dx-btn ghost sm" onClick={() => act(() => dx(`notes/${n.id}/pin`, { method: 'POST' }), n.pinned ? 'Đã bỏ ghim' : 'Đã ghim')}>{n.pinned ? 'Bỏ ghim' : 'Ghim'}</button> <button className="dx-btn ghost sm" onClick={() => { if (confirm('Xóa ghi chú này?')) act(() => dx(`notes/${n.id}`, { method: 'DELETE' }), 'Đã xóa'); }}>Xóa</button></span></small></li>))}</ul>}
                </Card>
            )}
        </div>
    );
}