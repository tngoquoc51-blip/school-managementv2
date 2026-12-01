'use client';

import { useEffect, useState } from 'react';
import { adminTimetable } from '@/services/adminTimetable';
import { Icon } from '@/modules/admin/components/ui/Icons';
import { useToast } from '@/modules/admin/components/ui/Toast';
import { Empty, Field, Spinner } from '@/modules/admin/exams/ui';
import { downloadCsv, errMsg, hm } from '@/modules/admin/exams/lib';
import { DAY } from './lib';
import type { TtCtx } from './types';

export default function SettingsTab({ ctx }: { ctx: TtCtx }) {
    const toast = useToast();
    const [per, setPer] = useState<{ start_time: string; end_time: string }[]>(ctx.meta.periods.map((p: any) => ({ start_time: p.start_time, end_time: p.end_time })));
    const [ex, setEx] = useState({ class_id: '', teacher_id: '' });
    const [msg, setMsg] = useState('');
    const [log, setLog] = useState<any[] | null>(null);
    const [busy, setBusy] = useState(false);

    useEffect(() => { adminTimetable.activity().then(setLog).catch(() => setLog([])); }, [ctx.tick]);
    const setP = (i: number, k: 'start_time' | 'end_time', v: string) => setPer((p) => p.map((x, n) => (n === i ? { ...x, [k]: v } : x)));

    const savePeriods = async () => {
        setBusy(true);
        try { await adminTimetable.savePeriods(per); toast.success('Đã lưu khung giờ tiết học', `${per.length} tiết/ngày – áp dụng cho mọi cổng.`); ctx.bump(); }
        catch (e) { toast.error('Không lưu được khung giờ', errMsg(e)); }
        setBusy(false);
    };
    const doExport = async () => {
        try {
            const rows = await adminTimetable.exportRows({ class_id: Number(ex.class_id) || undefined, teacher_id: Number(ex.teacher_id) || undefined });
            downloadCsv('thoi-khoa-bieu.csv', [['Khối', 'Lớp', 'Phòng', 'Thứ', 'Tiết', 'Bắt đầu', 'Kết thúc', 'Môn', 'Giáo viên'], ...rows.map((x: any) => [x.grade, x.class_name, x.room, DAY[Number(x.weekday)], x.period, hm(x.start_time), hm(x.end_time), x.subject, x.teacher])]);
            toast.success('Đã xuất file Excel (CSV)', `${rows.length} tiết`);
        } catch (e) { toast.error('Không xuất được file', errMsg(e)); }
    };
    const notify = async () => {
        try { await adminTimetable.notify(msg || undefined); toast.success('Đã gửi thông báo', 'Giáo viên nhận trong trung tâm thông báo.'); setMsg(''); ctx.bump(); }
        catch (e) { toast.error('Không gửi được', errMsg(e)); }
    };

    return (
        <div className="ex-fadein ex-cols" style={{ alignItems: 'start' }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
                <div className="ex-card">
                    <div className="ex-card-h"><h3>Khung giờ tiết học</h3><small>{per.length} tiết/ngày</small></div>
                    {per.map((p, i) => (
                        <div key={i} className="tt-pr"><b>Tiết {i + 1}</b>
                            <input type="time" className="ex-in" value={p.start_time} onChange={(e) => setP(i, 'start_time', e.target.value)} />
                            <input type="time" className="ex-in" value={p.end_time} onChange={(e) => setP(i, 'end_time', e.target.value)} />
                            {i === per.length - 1 && per.length > 1 ? <button className="ex-ibtn dng" title="Xóa tiết cuối" onClick={() => setPer(per.slice(0, -1))}><Icon name="trash" size={16} /></button> : <span />}
                        </div>
                    ))}
                    <div style={{ display: 'flex', gap: 10, marginTop: 12, flexWrap: 'wrap' }}>
                        <button className="ex-btn" disabled={per.length >= 10} onClick={() => setPer([...per, { start_time: per[per.length - 1]?.end_time || '07:00', end_time: per[per.length - 1]?.end_time || '07:45' }])}><Icon name="plus" size={15} />Thêm tiết</button>
                        <button className="ex-btn pri" disabled={busy} onClick={savePeriods}>{busy ? 'Đang lưu…' : 'Lưu khung giờ'}</button>
                    </div>
                </div>
                <div className="ex-card">
                    <div className="ex-card-h"><h3>Xuất thời khóa biểu</h3></div>
                    <div className="ex-form">
                        <div className="ex-grid2">
                            <Field label="Lớp"><select className="ex-sel" value={ex.class_id} onChange={(e) => setEx({ ...ex, class_id: e.target.value })}><option value="">Tất cả lớp</option>{ctx.meta.classes.map((c: any) => <option key={c.id} value={c.id}>Lớp {c.name}</option>)}</select></Field>
                            <Field label="Giáo viên"><select className="ex-sel" value={ex.teacher_id} onChange={(e) => setEx({ ...ex, teacher_id: e.target.value })}><option value="">Tất cả giáo viên</option>{ctx.meta.teachers.map((t: any) => <option key={t.id} value={t.id}>{t.full_name}</option>)}</select></Field>
                        </div>
                        <div><button className="ex-btn" onClick={doExport}><Icon name="download" size={15} />Xuất Excel (CSV)</button></div>
                    </div>
                </div>
                <div className="ex-card">
                    <div className="ex-card-h"><h3>Thông báo cập nhật thời khóa biểu</h3></div>
                    <div className="ex-form">
                        <Field label="Nội dung (bỏ trống để dùng nội dung mặc định)"><textarea className="ex-in" maxLength={500} value={msg} onChange={(e) => setMsg(e.target.value)} /></Field>
                        <div><button className="ex-btn pri" onClick={notify}><Icon name="info" size={15} />Gửi cho giáo viên</button></div>
                    </div>
                </div>
            </div>
            <div className="ex-card">
                <div className="ex-card-h"><h3>Nhật ký thao tác</h3></div>
                {!log ? <Spinner /> : log.length === 0 ? <Empty icon="history" title="Chưa có thao tác nào" text="Mọi thay đổi thời khóa biểu sẽ được ghi lại tại đây." /> : log.map((r) => (
                    <div key={r.id} className="ex-log"><div className="ex-log-i"><Icon name="calendar" size={16} /></div><div><b>{r.description}</b><small>{r.actor} · {new Date(String(r.created_at).replace(' ', 'T')).toLocaleString('vi-VN')}</small></div></div>
                ))}
            </div>
        </div>
    );
}