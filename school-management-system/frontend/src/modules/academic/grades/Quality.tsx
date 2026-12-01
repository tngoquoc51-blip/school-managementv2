'use client';

import { useState } from 'react';
import { Badge, Btn, Card, Empty, Icon, Skeleton, useConfirm } from '../../admin/settings/ui';
import { errMsg, gcApi, nf, PageProps, sc, useData } from './api';
import { Stat } from './shared';

const ICON: Record<string, string> = { err: 'alert', warn: 'alert', info: 'info', ok: 'check' };

function Items({ c, go }: { c: any; go: PageProps['go'] }) {
    if (c.key === 'duplicate') {
        return <div style={{ display: 'grid', gap: 10 }}>{c.items.map((g: any, i: number) => (
            <div key={i} style={{ border: '1px solid var(--st-line)', borderRadius: 14, padding: 10, background: 'var(--st-soft)' }}>
                <small style={{ color: 'var(--st-muted)' }}>Nhóm #{i + 1} — {g.students.length} học sinh có bảng điểm giống hệt (mã so khớp {g.hash})</small>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 6 }}>{g.students.map((s: any) => <Btn key={s.id} onClick={() => go('students', { student_id: s.id, q: s.name })}>{s.name} · {s.class}</Btn>)}</div>
            </div>))}</div>;
    }
    if (c.key === 'flat') return <div className="st-tw"><table className="st-table gc-tbl"><thead><tr><th>Học sinh</th><th>Mã</th><th className="c">Điểm chung</th><th className="c">Số môn</th></tr></thead><tbody>{c.items.map((x: any, i: number) => <tr key={i}><td>{x.student}</td><td>{x.code}</td><td className="c">{sc(x.value)}</td><td className="c">{x.subjects}</td></tr>)}</tbody></table></div>;
    if (c.key === 'tbm') return <div className="st-tw"><table className="st-table gc-tbl"><thead><tr><th>Học sinh</th><th>Lớp</th><th>Môn</th><th className="c">HK</th><th className="c">Đang lưu</th><th className="c">Theo công thức</th></tr></thead><tbody>{c.items.map((x: any) => <tr key={x.id}><td>{x.student}</td><td>{x.class}</td><td>{x.subject}</td><td className="c">{x.semester}</td><td className="c">{x.stored != null ? sc(x.stored) : '—'}</td><td className="c"><b>{sc(x.calc)}</b></td></tr>)}</tbody></table></div>;
    if (!c.items.length) return c.hint ? <small style={{ color: 'var(--st-muted)' }}>{c.hint}</small> : null;
    return <div className="st-tw"><table className="st-table gc-tbl"><thead><tr><th>Học sinh</th><th>Lớp</th><th>Môn</th><th className="c">HK</th></tr></thead><tbody>{c.items.map((x: any) => <tr key={x.id}><td>{x.student} <small style={{ color: 'var(--st-muted)' }}>{x.code}</small></td><td>{x.class}</td><td>{x.subject}</td><td className="c">{x.semester}</td></tr>)}</tbody></table></div>;
}

export default function Quality({ ctx, go, toast }: PageProps) {
    const confirm = useConfirm();
    const [n, setN] = useState(0);
    const { data: d, loading, err } = useData(() => gcApi.quality(ctx), [ctx.year_id, ctx.semester, n]);
    const [open, setOpen] = useState<string | null>(null);
    const [busy, setBusy] = useState<string | null>(null);
    if (loading) return <Skeleton rows={4} />;
    if (err || !d) return <div className="st-alert bad"><Icon name="alert" /><div>{err}</div></div>;
    const fix = async (c: any) => {
        if (!(await confirm({ title: 'Xử lý tự động?', text: `${nf(c.count)} dòng sẽ được cập nhật và ghi vào nhật ký. ${c.fix === 'clear_tbm' ? 'TBM của các dòng thiếu GK/CK sẽ bị xóa.' : ''}`, okText: 'Xử lý', danger: c.fix === 'clear_tbm' }))) return;
        setBusy(c.key);
        try { const r = await gcApi.fix(ctx, c.fix); toast('ok', 'Hoàn tất', r.message); setN(n + 1); } catch (e) { toast('err', 'Không xử lý được', errMsg(e)); } finally { setBusy(null); }
    };
    const tone = d.score >= 90 ? 'ok' : d.score >= 70 ? 'warn' : 'bad';
    return (
        <>
            <div className="gc-stats">
                <Stat icon="shield" tone={tone} label="Điểm chất lượng dữ liệu" value={`${d.score}/100`} sub={d.issues ? `${d.issues} nhóm lỗi cần xem` : 'Dữ liệu sạch'} />
                <Stat icon="alert" tone="bad" label="Trùng bảng điểm" value={nf(d.checks.find((c: any) => c.key === 'duplicate')?.count || 0)} sub="học sinh trùng hệt người khác" />
                <Stat icon="alert" tone="warn" label="TBM lệch công thức" value={nf(d.checks.find((c: any) => c.key === 'tbm')?.count || 0)} sub="dòng điểm" />
                <Stat icon="refresh" label="Phạm vi kiểm tra" value={ctx.semester ? `HK${ctx.semester}` : 'Cả năm'} sub="đổi ở thanh phía trên" />
            </div>
            <Card icon="shield" title="Kết quả kiểm tra" desc="Quét toàn bộ điểm của năm học đang chọn. Mỗi học sinh phải có dữ liệu học tập riêng, không trùng với em khác."
                  actions={<Btn icon="refresh" onClick={() => setN(n + 1)}>Quét lại</Btn>}>
                <div style={{ display: 'grid', gap: 10 }}>
                    {d.checks.map((c: any) => {
                        const sev = c.count ? c.severity : 'ok'; const isOpen = open === c.key;
                        return (
                            <div key={c.key}>
                                <div className={`gc-chk ${sev}`}>
                                    <span className="ico"><Icon name={ICON[sev]} size={20} /></span>
                                    <div><b>{c.title}</b><small>{c.count ? `${nf(c.count)} trường hợp${c.hint ? ' — ' + c.hint : ''}` : 'Không phát hiện vấn đề'}</small></div>
                                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                                        {c.count > 0 && c.fixable && <Btn kind="pri" busy={busy === c.key} onClick={() => fix(c)}>Tự động sửa</Btn>}
                                        {c.count > 0 && <Btn onClick={() => setOpen(isOpen ? null : c.key)}>{isOpen ? 'Thu gọn' : 'Chi tiết'}</Btn>}
                                        {c.count === 0 && <Badge kind="ok">Đạt</Badge>}
                                    </div>
                                </div>
                                {isOpen && <div style={{ padding: '10px 4px 4px' }}><Items c={c} go={go} />{c.count > (Array.isArray(c.items) ? c.items.length : 0) && c.key !== 'duplicate' && <small style={{ color: 'var(--st-muted)' }}>Hiển thị 30 dòng đầu / {nf(c.count)}.</small>}</div>}
                            </div>);
                    })}
                </div>
            </Card>
        </>
    );
}