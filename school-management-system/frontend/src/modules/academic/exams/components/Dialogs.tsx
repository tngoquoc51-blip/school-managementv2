'use client';

import { useMemo, useState } from 'react';
import s from '../ex.module.css';
import { errorMessage, exApi } from '../api';
import { dmy } from '../format';
import { Field, Icon, Modal } from '../ui';
import type { AllocSummary, Candidate, Lookups, Period, Room, RoomBoardRow, Sched } from '../types';
import { Checks, GradeTag } from './bits';

function useSubmit(onDone: (r: unknown) => void) {
    const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
    const run = async (fn: () => Promise<unknown>) => { setBusy(true); setErr(''); try { const r = await fn(); onDone(r); } catch (e) { setErr(errorMessage(e)); } finally { setBusy(false); } };
    return { busy, err, run, setErr };
}
const ErrLine = ({ msg }: { msg: string }) => (msg ? <div className={s.errLine}><Icon name="alert" size={16} />{msg}</div> : null);

/* ------------------------------------------------------------ kỳ thi */
export function PeriodDialog({ lk, yearId, period, onClose, onSaved }: { lk: Lookups; yearId: number; period?: Period | null; onClose: () => void; onSaved: (id: number, msg: string) => void }) {
    const [f, setF] = useState({
        name: period?.name ?? '', code: period?.code ?? '', semester: String(period?.semester ?? 1), school_year_id: String(period?.school_year_id ?? yearId),
        start_date: period?.start_date ?? '', end_date: period?.end_date ?? '', note: period?.note ?? '',
    });
    const set = (k: keyof typeof f, v: string) => setF((o) => ({ ...o, [k]: v }));
    const sub = useSubmit(() => {});
    const submit = () => sub.run(async () => {
        const r = await exApi.savePeriod(period?.id ?? null, { ...f, school_year_id: Number(f.school_year_id), semester: Number(f.semester), grade: period?.grade ?? 10 });
        onSaved(r.data.id, r.message);
    });
    const presets = [['GK1', 'Kiểm tra giữa học kỳ 1', 1], ['CK1', 'Kiểm tra cuối học kỳ 1', 1], ['GK2', 'Kiểm tra giữa học kỳ 2', 2], ['CK2', 'Kiểm tra cuối học kỳ 2', 2]] as const;
    return (
        <Modal title={period ? 'Sửa kỳ thi' : 'Tạo kỳ thi mới'} sub={period ? undefined : 'Kỳ thi mới ở trạng thái bản nháp, bạn thêm lịch rồi công bố sau.'} onClose={onClose}
               foot={<><button className={s.btn} onClick={onClose}>Hủy bỏ</button><button className={`${s.btn} ${s.primary}`} disabled={sub.busy} onClick={submit}>{sub.busy ? 'Đang lưu…' : period ? 'Lưu thay đổi' : 'Tạo kỳ thi'}</button></>}>
            {!period && <div className={s.quick}>{presets.map(([c, n, sm]) => <button key={c} type="button" className={s.btnSm} onClick={() => setF((o) => ({ ...o, code: c, name: n, semester: String(sm) }))}>{c} · {n}</button>)}</div>}
            <Field label="Tên kỳ thi"><input className={s.input} value={f.name} onChange={(e) => set('name', e.target.value)} maxLength={60} autoFocus /></Field>
            <div className={s.formGrid}>
                <Field label="Mã kỳ thi" hint="2–6 ký tự, ví dụ GK1, CK2"><input className={s.input} value={f.code} onChange={(e) => set('code', e.target.value.toUpperCase())} maxLength={6} /></Field>
                <Field label="Học kỳ"><select className={s.input} value={f.semester} onChange={(e) => set('semester', e.target.value)}><option value="1">Học kỳ 1</option><option value="2">Học kỳ 2</option></select></Field>
                <Field label="Năm học"><select className={s.input} value={f.school_year_id} onChange={(e) => set('school_year_id', e.target.value)}>{lk.years.map((y) => <option key={y.id} value={y.id}>{y.label}{y.is_current ? ' (hiện tại)' : ''}</option>)}</select></Field>
                <span />
                <Field label="Ngày bắt đầu"><input className={s.input} type="date" value={f.start_date} onChange={(e) => set('start_date', e.target.value)} /></Field>
                <Field label="Ngày kết thúc"><input className={s.input} type="date" value={f.end_date} min={f.start_date} onChange={(e) => set('end_date', e.target.value)} /></Field>
            </div>
            <Field label="Ghi chú (không bắt buộc)"><textarea className={s.input} rows={2} value={f.note} onChange={(e) => set('note', e.target.value)} maxLength={255} /></Field>
            <ErrLine msg={sub.err} />
        </Modal>
    );
}

export function CloneDialog({ period, onClose, onSaved }: { period: Period; onClose: () => void; onSaved: (id: number, msg: string) => void }) {
    const [name, setName] = useState(period.name + ' (bản sao)'); const [start, setStart] = useState(''); const sub = useSubmit(() => {});
    return (
        <Modal title="Nhân bản kỳ thi" sub={`Sao chép toàn bộ lịch thi của "${period.name}" sang kỳ mới (không chép thí sinh và giám thị).`} onClose={onClose}
               foot={<><button className={s.btn} onClick={onClose}>Hủy bỏ</button><button className={`${s.btn} ${s.primary}`} disabled={sub.busy || !start} onClick={() => sub.run(async () => { const r = await exApi.clonePeriod(period.id, { name, start_date: start, code: period.code }); onSaved(r.data.id, r.message); })}>{sub.busy ? 'Đang sao chép…' : 'Nhân bản'}</button></>}>
            <Field label="Tên kỳ thi mới"><input className={s.input} value={name} onChange={(e) => setName(e.target.value)} maxLength={60} /></Field>
            <Field label="Ngày bắt đầu kỳ mới" hint={`Kỳ gốc bắt đầu ${dmy(period.start_date)}; mọi buổi thi sẽ được dời theo.`}><input className={s.input} type="date" value={start} onChange={(e) => setStart(e.target.value)} /></Field>
            <ErrLine msg={sub.err} />
        </Modal>
    );
}

export function ShiftDialog({ period, onClose, onSaved }: { period: Period; onClose: () => void; onSaved: (msg: string) => void }) {
    const [days, setDays] = useState('7'); const sub = useSubmit(() => {});
    return (
        <Modal title="Dời lịch cả kỳ thi" sub="Dời ngày bắt đầu, kết thúc và mọi buổi thi cùng một số ngày." onClose={onClose}
               foot={<><button className={s.btn} onClick={onClose}>Hủy bỏ</button><button className={`${s.btn} ${s.primary}`} disabled={sub.busy} onClick={() => sub.run(async () => { const r = await exApi.shift(period.id, Number(days)); onSaved(r.message); })}>{sub.busy ? 'Đang dời…' : 'Dời lịch'}</button></>}>
            <div className={s.quick}>{[-7, -1, 1, 7, 14].map((d) => <button key={d} type="button" className={s.btnSm} onClick={() => setDays(String(d))}>{d > 0 ? '+' : ''}{d} ngày</button>)}</div>
            <Field label="Số ngày (âm = dời sớm lên)" hint={`Hiện tại: ${dmy(period.start_date)} – ${dmy(period.end_date)}`}><input className={s.input} type="number" value={days} onChange={(e) => setDays(e.target.value)} /></Field>
            <ErrLine msg={sub.err} />
        </Modal>
    );
}

/* ------------------------------------------------------------ buổi thi */
export function ScheduleDialog({ lk, period, sched, grade, onClose, onSaved }: { lk: Lookups; period: Period; sched?: Sched | null; grade?: number; onClose: () => void; onSaved: (msg: string) => void }) {
    const [f, setF] = useState({
        grade: String(sched?.grade ?? grade ?? lk.grades[0]), subject_id: String(sched?.subject_id ?? lk.subjects[0]?.id ?? ''), date: sched?.date ?? period.start_date,
        start: sched?.start ?? '07:30', duration: String(sched?.duration ?? 45), format: sched?.format ?? 'Trắc nghiệm', note: sched?.note ?? '',
    });
    const set = (k: keyof typeof f, v: string) => setF((o) => ({ ...o, [k]: v }));
    const sub = useSubmit(() => {});
    const end = useMemo(() => { const m = /^(\d{1,2}):(\d{2})/.exec(f.start); const d = Number(f.duration); if (!m || !d) return ''; const t = Number(m[1]) * 60 + Number(m[2]) + d; return `${String(Math.floor(t / 60) % 24).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`; }, [f.start, f.duration]);
    const submit = () => sub.run(async () => { const r = await exApi.saveSchedule(period.id, sched?.id ?? null, { ...f, grade: Number(f.grade), subject_id: Number(f.subject_id), duration: Number(f.duration) }); onSaved(r.message); });
    return (
        <Modal title={sched ? 'Sửa buổi thi' : 'Thêm buổi thi'} sub={`${period.name} · ${dmy(period.start_date)} – ${dmy(period.end_date)}`} onClose={onClose}
               foot={<><button className={s.btn} onClick={onClose}>Hủy bỏ</button><button className={`${s.btn} ${s.primary}`} disabled={sub.busy} onClick={submit}>{sub.busy ? 'Đang lưu…' : sched ? 'Lưu thay đổi' : 'Thêm buổi thi'}</button></>}>
            <div className={s.formGrid}>
                <Field label="Khối"><select className={s.input} value={f.grade} onChange={(e) => set('grade', e.target.value)}>{lk.grades.map((g) => <option key={g} value={g}>Khối {g}</option>)}</select></Field>
                <Field label="Môn thi"><select className={s.input} value={f.subject_id} onChange={(e) => set('subject_id', e.target.value)}>{lk.subjects.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></Field>
                <Field label="Ngày thi"><input className={s.input} type="date" value={f.date} min={period.start_date} max={period.end_date} onChange={(e) => set('date', e.target.value)} /></Field>
                <Field label="Giờ bắt đầu" hint={end ? `Kết thúc dự kiến ${end}` : undefined}><input className={s.input} type="time" value={f.start} onChange={(e) => set('start', e.target.value)} /></Field>
                <Field label="Thời lượng (phút)"><input className={s.input} type="number" min={15} max={240} step={5} value={f.duration} onChange={(e) => set('duration', e.target.value)} /></Field>
                <Field label="Hình thức"><select className={s.input} value={f.format} onChange={(e) => set('format', e.target.value)}>{lk.formats.map((x) => <option key={x}>{x}</option>)}</select></Field>
            </div>
            <div className={s.quick}>{[45, 60, 90, 120].map((d) => <button key={d} type="button" className={s.btnSm} onClick={() => set('duration', String(d))}>{d} phút</button>)}</div>
            <Field label="Ghi chú (không bắt buộc)"><input className={s.input} value={f.note} onChange={(e) => set('note', e.target.value)} maxLength={255} /></Field>
            <ErrLine msg={sub.err} />
        </Modal>
    );
}

const CORE = ['TOAN', 'VAN', 'ANH', 'LY', 'HOA', 'SINH', 'SU', 'DIA'];
export function AutoScheduleDialog({ lk, period, onClose, onSaved }: { lk: Lookups; period: Period; onClose: () => void; onSaved: (msg: string) => void }) {
    const [grades, setGrades] = useState<number[]>(period.stats.grades.length ? period.stats.grades : lk.grades);
    const [subs, setSubs] = useState<number[]>(lk.subjects.filter((x) => CORE.includes(x.code)).map((x) => x.id));
    const [slots, setSlots] = useState<string[]>(['07:30', '09:45']); const [custom, setCustom] = useState('');
    const [replace, setReplace] = useState(false); const [start, setStart] = useState(period.start_date);
    const sub = useSubmit(() => {});
    const need = Math.ceil(subs.length / Math.max(1, slots.length));
    const submit = () => sub.run(async () => { const r = await exApi.autoSchedule(period.id, { grades, subject_ids: subs, slots, replace, start_date: start }); onSaved(`Đã tạo ${r.data.created} buổi thi trong ${r.data.days} ngày${r.data.skipped ? `, bỏ qua ${r.data.skipped} buổi đã có` : ''}`); });
    return (
        <Modal wide title="Tự xếp lịch thi" sub="Mỗi ca thi một môn cho tất cả khối đã chọn, bỏ qua Chủ nhật. Toán, Văn: 90 phút tự luận; Anh: 60 phút; môn còn lại: 45 phút trắc nghiệm." onClose={onClose}
               foot={<><button className={s.btn} onClick={onClose}>Hủy bỏ</button><button className={`${s.btn} ${s.primary}`} disabled={sub.busy || !grades.length || !subs.length} onClick={submit}><Icon name="wand" size={16} />{sub.busy ? 'Đang xếp…' : 'Xếp lịch'}</button></>}>
            <Field label="Khối thi"><Checks options={lk.grades.map((g) => ({ value: g, label: `Khối ${g}` }))} value={grades} onChange={setGrades} /></Field>
            <Field label="Môn thi (theo thứ tự thi)"><Checks options={lk.subjects.map((x) => ({ value: x.id, label: x.name }))} value={subs} onChange={setSubs} /></Field>
            <div className={s.formGrid}>
                <Field label="Ngày bắt đầu xếp"><input className={s.input} type="date" value={start} min={period.start_date} max={period.end_date} onChange={(e) => setStart(e.target.value)} /></Field>
                <Field label="Ca thi mỗi ngày" hint="Chọn giờ bắt đầu từng ca">
                    <div className={s.checks}>
                        {['07:30', '09:45', '13:30', '15:15'].map((t) => <button key={t} type="button" className={`${s.check} ${slots.includes(t) ? s.checkOn : ''}`} onClick={() => setSlots((o) => (o.includes(t) ? o.filter((x) => x !== t) : [...o, t].sort()))}>{t}</button>)}
                        {slots.filter((t) => !['07:30', '09:45', '13:30', '15:15'].includes(t)).map((t) => <button key={t} type="button" className={`${s.check} ${s.checkOn}`} onClick={() => setSlots((o) => o.filter((x) => x !== t))}>{t} ✕</button>)}
                        <input className={s.input} type="time" value={custom} onChange={(e) => { const v = e.target.value; setCustom(''); if (v && !slots.includes(v)) setSlots((o) => [...o, v].sort()); }} style={{ width: 120 }} aria-label="Thêm giờ khác" />
                    </div>
                </Field>
            </div>
            <label className={s.inlineCheck}><input type="checkbox" checked={replace} onChange={(e) => setReplace(e.target.checked)} /> Xóa lịch thi hiện có của các khối đã chọn trước khi xếp</label>
            <div className={s.infoLine}><Icon name="info" size={16} />{subs.length} môn × {slots.length} ca/ngày ≈ {need} ngày thi. Kỳ thi có {period.days} ngày ({dmy(period.start_date)} – {dmy(period.end_date)}).</div>
            <ErrLine msg={sub.err} />
        </Modal>
    );
}

/* ------------------------------------------------------------ phòng thi */
export function RoomDialog({ room, onClose, onSaved }: { room?: Room | null; onClose: () => void; onSaved: (msg: string) => void }) {
    const [f, setF] = useState({ code: room?.code ?? '', name: room?.name ?? '', building: room?.building ?? '', capacity: String(room?.capacity ?? 40), active: room ? room.active : true });
    const sub = useSubmit(() => {});
    return (
        <Modal title={room ? `Sửa phòng ${room.code}` : 'Thêm phòng thi'} onClose={onClose}
               foot={<><button className={s.btn} onClick={onClose}>Hủy bỏ</button><button className={`${s.btn} ${s.primary}`} disabled={sub.busy} onClick={() => sub.run(async () => { const r = await exApi.saveRoom(room?.id ?? null, { ...f, capacity: Number(f.capacity) }); onSaved(r.message); })}>{sub.busy ? 'Đang lưu…' : 'Lưu phòng'}</button></>}>
            <div className={s.formGrid}>
                <Field label="Mã phòng" hint="Ví dụ P101"><input className={s.input} value={f.code} onChange={(e) => setF({ ...f, code: e.target.value.toUpperCase() })} maxLength={20} autoFocus /></Field>
                <Field label="Tên phòng"><input className={s.input} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} maxLength={80} /></Field>
                <Field label="Nhà / tầng"><input className={s.input} value={f.building} onChange={(e) => setF({ ...f, building: e.target.value })} maxLength={60} /></Field>
                <Field label="Sức chứa (chỗ ngồi)"><input className={s.input} type="number" min={10} max={100} value={f.capacity} onChange={(e) => setF({ ...f, capacity: e.target.value })} /></Field>
            </div>
            <label className={s.inlineCheck}><input type="checkbox" checked={f.active} onChange={(e) => setF({ ...f, active: e.target.checked })} /> Đang sử dụng (bỏ chọn nếu phòng đang sửa chữa / không dùng thi)</label>
            <ErrLine msg={sub.err} />
        </Modal>
    );
}

export function AllocateDialog({ lk, period, onClose, onSaved }: { lk: Lookups; period: Period; onClose: () => void; onSaved: (msg: string) => void }) {
    const gs = period.stats.grades.length ? period.stats.grades : lk.grades;
    const [grades, setGrades] = useState<number[]>(gs); const [per, setPer] = useState('40'); const [order, setOrder] = useState<'alpha' | 'class'>('alpha');
    const [res, setRes] = useState<AllocSummary[] | null>(null); const sub = useSubmit(() => {});
    const had = period.stats.candidates > 0;
    if (res) {
        return (
            <Modal title="Đã xếp phòng thi" sub="Danh sách thí sinh, số báo danh và phòng đã được lưu." onClose={() => onSaved('Đã xếp phòng thi')}
                   foot={<button className={`${s.btn} ${s.primary}`} onClick={() => onSaved('Đã xếp phòng thi')}>Xong</button>}>
                <div className={s.tableWrap}><table className={s.table}><thead><tr><th>Khối</th><th className={s.r}>Học sinh</th><th className={s.r}>Phòng</th><th>Số báo danh</th></tr></thead><tbody>
                {res.map((x) => <tr key={x.grade}><td><GradeTag grade={x.grade} /></td><td className={s.r}>{x.students}</td><td className={s.r}>{x.rooms}</td><td>{x.sbd_from ? `${x.sbd_from} → ${x.sbd_to}` : x.warning}</td></tr>)}
                </tbody></table></div>
            </Modal>
        );
    }
    return (
        <Modal title="Lập danh sách & xếp phòng thi" sub="Lấy học sinh thật của năm học (theo lớp đang học), cấp số báo danh, chia đều vào các phòng." onClose={onClose}
               foot={<><button className={s.btn} onClick={onClose}>Hủy bỏ</button><button className={`${s.btn} ${s.primary}`} disabled={sub.busy || !grades.length} onClick={() => sub.run(async () => { const r = await exApi.allocate(period.id, { grades, per_room: Number(per), order }); setRes(r.data); })}><Icon name="wand" size={16} />{sub.busy ? 'Đang xếp…' : 'Xếp phòng'}</button></>}>
            <Field label="Khối cần xếp"><Checks options={gs.map((g) => ({ value: g, label: `Khối ${g}` }))} value={grades} onChange={setGrades} /></Field>
            <div className={s.formGrid}>
                <Field label="Số thí sinh tối đa mỗi phòng" hint="Hệ thống chia đều giữa các phòng, không vượt sức chứa của phòng"><input className={s.input} type="number" min={10} max={100} value={per} onChange={(e) => setPer(e.target.value)} /></Field>
                <Field label="Cách sắp xếp số báo danh">
                    <select className={s.input} value={order} onChange={(e) => setOrder(e.target.value as 'alpha' | 'class')}><option value="alpha">A–Z toàn khối (trộn các lớp, hạn chế gian lận)</option><option value="class">Theo lớp (cùng lớp ngồi cùng phòng)</option></select>
                </Field>
            </div>
            {had && <div className={s.warnLine}><Icon name="alert" size={16} />Kỳ thi đã có danh sách. Xếp lại sẽ tạo mới số báo danh và xóa phân công giám thị của các khối đã chọn.</div>}
            <ErrLine msg={sub.err} />
        </Modal>
    );
}

export function MoveDialog({ period, cand, board, onClose, onSaved }: { period: Period; cand: Candidate; board: RoomBoardRow[]; onClose: () => void; onSaved: (msg: string) => void }) {
    const opts = board.filter((r) => r.grade === cand.grade && r.id !== cand.room_id);
    const [room, setRoom] = useState(String(opts.find((r) => r.count < r.capacity)?.id ?? '')); const sub = useSubmit(() => {});
    return (
        <Modal title="Chuyển phòng thi" sub={`${cand.full_name} · SBD ${cand.sbd} · hiện ở phòng ${cand.room_code ?? '—'}`} onClose={onClose}
               foot={<><button className={s.btn} onClick={onClose}>Hủy bỏ</button><button className={`${s.btn} ${s.primary}`} disabled={sub.busy || !room} onClick={() => sub.run(async () => { const r = await exApi.moveCandidate(period.id, cand.id, Number(room)); onSaved(r.message); })}>{sub.busy ? 'Đang chuyển…' : 'Chuyển phòng'}</button></>}>
            <Field label="Phòng mới (cùng khối)"><select className={s.input} value={room} onChange={(e) => setRoom(e.target.value)}>
                {opts.map((r) => <option key={r.id} value={r.id} disabled={r.count >= r.capacity}>{r.code} · {r.count}/{r.capacity} chỗ{r.count >= r.capacity ? ' (đã đầy)' : ''}</option>)}
            </select></Field>
            <ErrLine msg={sub.err} />
        </Modal>
    );
}

export function AutoSuperviseDialog({ period, scheduleId, onClose, onSaved }: { period: Period; scheduleId?: number; onClose: () => void; onSaved: (msg: string) => void }) {
    const [reset, setReset] = useState(false); const [avoid, setAvoid] = useState(true); const sub = useSubmit(() => {});
    const submit = () => sub.run(async () => {
        const r = await exApi.autoSupervise(period.id, { reset, avoid_own: avoid, schedule_ids: scheduleId ? [scheduleId] : [] });
        onSaved(`Đã thêm ${r.data.created} lượt giám thị${r.data.unfilled ? `, còn thiếu ${r.data.unfilled} (không đủ giáo viên rảnh)` : ''}`);
    });
    return (
        <Modal title="Tự phân công giám thị" sub={scheduleId ? 'Chỉ áp dụng cho buổi thi đang chọn.' : `Áp dụng cho toàn bộ ${period.stats.sessions} buổi thi của kỳ.`} onClose={onClose}
               foot={<><button className={s.btn} onClick={onClose}>Hủy bỏ</button><button className={`${s.btn} ${s.primary}`} disabled={sub.busy} onClick={submit}><Icon name="wand" size={16} />{sub.busy ? 'Đang phân công…' : 'Phân công'}</button></>}>
            <div className={s.infoLine}><Icon name="info" size={16} />Mỗi phòng 2 giám thị. Hệ thống cân bằng số buổi giữa các giáo viên và không phân công người đang coi thi trùng giờ (kể cả giữa các kỳ thi).</div>
            <label className={s.inlineCheck}><input type="checkbox" checked={avoid} onChange={(e) => setAvoid(e.target.checked)} /> Ưu tiên giáo viên không dạy chính môn đang thi</label>
            <label className={s.inlineCheck}><input type="checkbox" checked={reset} onChange={(e) => setReset(e.target.checked)} /> Xóa phân công hiện có và phân công lại từ đầu</label>
            <ErrLine msg={sub.err} />
        </Modal>
    );
}