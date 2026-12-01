'use client';

import { useState } from 'react';
import { adminTimetable } from '@/services/adminTimetable';
import { Icon } from '@/modules/admin/components/ui/Icons';
import { ConfirmDialog } from '@/modules/admin/components/ui/Modal';
import { useToast } from '@/modules/admin/components/ui/Toast';
import { Badge, Field, Kpi } from '@/modules/admin/exams/ui';
import { errMsg } from '@/modules/admin/exams/lib';
import type { TtCtx } from './types';

export default function GenerateTab({ ctx }: { ctx: TtCtx }) {
    const toast = useToast();
    const [f, setF] = useState<any>({ scope: 'all', class_id: '', grade: 10, mode: 'fill' });
    const [r, setR] = useState<any>(null);
    const [busy, setBusy] = useState(false);
    const [confirm, setConfirm] = useState(false);

    const body = (dry: boolean) => ({ scope: f.scope, class_id: f.scope === 'class' ? Number(f.class_id) || undefined : undefined, grade: f.scope === 'grade' ? Number(f.grade) : undefined, mode: f.mode, dry_run: dry });
    const run = async (dry: boolean) => {
        setBusy(true);
        try {
            const x = await adminTimetable.generate(body(dry));
            setR(x);
            if (dry) toast.info('Đã xếp thử (chưa lưu)', `${x.placed} tiết cho ${x.classes} lớp.`);
            else { toast.success('Đã xếp thời khóa biểu', `${x.placed} tiết cho ${x.classes} lớp.`); ctx.bump(); }
        } catch (e) { toast.error('Không xếp được', errMsg(e)); }
        setBusy(false); setConfirm(false);
    };
    const set = (k: string, v: any) => setF((x: any) => ({ ...x, [k]: v }));
    const invalid = f.scope === 'class' && !f.class_id;

    return (
        <div className="ex-fadein ex-cols" style={{ alignItems: 'start' }}>
            <div className="ex-card">
                <div className="ex-card-h"><h3>Xếp thời khóa biểu tự động</h3></div>
                <div className="ex-form">
                    <div className="ex-grid2">
                        <Field label="Phạm vi"><select className="ex-sel" value={f.scope} onChange={(e) => set('scope', e.target.value)}><option value="all">Toàn trường</option><option value="grade">Một khối</option><option value="class">Một lớp</option></select></Field>
                        {f.scope === 'grade' && <Field label="Khối"><select className="ex-sel" value={f.grade} onChange={(e) => set('grade', e.target.value)}>{[10, 11, 12].map((g) => <option key={g} value={g}>Khối {g}</option>)}</select></Field>}
                        {f.scope === 'class' && <Field label="Lớp"><select className="ex-sel" value={f.class_id} onChange={(e) => set('class_id', e.target.value)}><option value="">— Chọn lớp —</option>{ctx.meta.classes.map((c: any) => <option key={c.id} value={c.id}>Lớp {c.name}</option>)}</select></Field>}
                    </div>
                    <Field label="Chế độ">
                        <select className="ex-sel" value={f.mode} onChange={(e) => set('mode', e.target.value)}>
                            <option value="fill">Chỉ điền các ô còn trống (giữ nguyên tiết đã xếp)</option>
                            <option value="rebuild">Xếp lại từ đầu (xóa thời khóa biểu cũ của phạm vi này)</option>
                        </select>
                    </Field>
                    <div className="ex-note"><Icon name="info" size={18} /><span>Hệ thống đảm bảo giáo viên không dạy hai lớp cùng lúc, đủ số tiết/tuần theo từng môn, dàn đều các ngày và hạn chế một môn quá 2 tiết/ngày. Nên bấm “Xếp thử” trước để xem kết quả.</span></div>
                    <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                        <button className="ex-btn" disabled={busy || invalid} onClick={() => run(true)}><Icon name="search" size={15} />Xếp thử (không lưu)</button>
                        <button className="ex-btn pri" disabled={busy || invalid} onClick={() => (f.mode === 'rebuild' ? setConfirm(true) : run(false))}><Icon name="swap" size={15} />{busy ? 'Đang xếp…' : 'Áp dụng & lưu'}</button>
                    </div>
                </div>
            </div>
            <div className="ex-card">
                <div className="ex-card-h"><h3>Kết quả</h3>{r && <Badge tone={r.dry_run ? 'amber' : 'green'}>{r.dry_run ? 'Xếp thử – chưa lưu' : 'Đã lưu'}</Badge>}</div>
                {!r ? <p style={{ color: 'var(--ex-mut)' }}>Chưa có kết quả. Chọn phạm vi rồi bấm “Xếp thử”.</p> : (
                    <div className="ex-form">
                        <div className="ex-kpis" style={{ gridTemplateColumns: '1fr 1fr' }}>
                            <Kpi tone="green" icon="check" label="Tiết đã xếp" value={r.placed} hint={`${r.classes} lớp`} />
                            <Kpi tone={r.unplaced.length ? 'red' : 'green'} icon="alert" label="Không xếp được" value={r.unplaced.reduce((s: number, x: any) => s + x.missing, 0)} hint={`${r.unplaced.length} môn`} />
                        </div>
                        {r.unplaced.length > 0 && <div className="ex-alerts">{r.unplaced.slice(0, 12).map((u: any, i: number) => <div key={i} className="ex-alert warn"><Icon name="alert" size={17} /><span>Lớp {u.class_name} – {u.subject}: thiếu {u.missing} tiết (giáo viên bị trùng giờ hoặc hết ô trống).</span></div>)}</div>}
                        <div className="ex-tw"><table className="ex-t" style={{ minWidth: 0 }}><thead><tr><th>Lớp</th><th>Đã xếp</th><th>Còn thiếu</th></tr></thead><tbody>{r.by_class.map((c: any) => <tr key={c.class_id}><td><b>{c.name}</b></td><td>{c.placed}</td><td>{c.missing ? <Badge tone="red">{c.missing}</Badge> : '—'}</td></tr>)}</tbody></table></div>
                    </div>
                )}
            </div>
            <ConfirmDialog open={confirm} danger loading={busy} title="Xếp lại từ đầu?" confirmText="Xóa & xếp lại" message={<>Thời khóa biểu hiện tại của phạm vi đã chọn sẽ bị <b>xóa hoàn toàn</b> và thay bằng kết quả mới. Giáo viên và học sinh sẽ thấy lịch mới ngay.</>} onConfirm={() => run(false)} onClose={() => setConfirm(false)} />
        </div>
    );
}