'use client';
import { useCallback, useEffect, useState } from 'react';
import { cApi, errMsg } from './api';
import { DetailTab, useBc } from './ctx';
import { BHYT_PART, FLAG_LEVEL, LEVEL, fmtDate, money, num } from './format';
import { Avatar, Badge, Bar, Empty, Icon, Skeleton, StackBar, useUI } from './ui';
import { ClassFormModal, FlagModal, HomeroomModal, NoteModal } from './Modals';
import ClassStudents from './ClassStudents';
import ClassTeaching from './ClassTeaching';
import { AcademicPanel, ConductPanel } from './ClassAcademic';
import ClassNotes from './ClassNotes';
import type { Profile } from './types';

const TABS: { id: DetailTab; label: string; icon: string }[] = [
    { id: 'overview', label: 'Tổng quan', icon: 'grid' }, { id: 'students', label: 'Học sinh', icon: 'users' }, { id: 'teaching', label: 'Giảng dạy & TKB', icon: 'book' },
    { id: 'academic', label: 'Học tập & chuyên cần', icon: 'chart' }, { id: 'conduct', label: 'Nề nếp & khen thưởng', icon: 'star' }, { id: 'notes', label: 'Chỉ đạo & lịch sử', icon: 'clipboard' },
];

export default function ClassDetail({ id, initialTab, onClose, onTabChange }: { id: number; initialTab?: DetailTab; onClose: () => void; onTabChange?: (t: DetailTab) => void }) {
    const { scope, tick, refresh, isPrincipal } = useBc();
    const { toast, confirm } = useUI();
    const [tab, setTab] = useState<DetailTab>(initialTab || 'overview');
    const [p, setP] = useState<Profile | null>(null);
    const [edit, setEdit] = useState(false);
    const [hr, setHr] = useState(false);
    const [flag, setFlag] = useState(false);
    const [note, setNote] = useState(false);

    useEffect(() => { onTabChange?.(tab); }, [tab]); // eslint-disable-line react-hooks/exhaustive-deps

    const load = useCallback(async () => {
        try { setP(await cApi.profile(id, scope)); } catch (e) { toast('error', 'Không tải được hồ sơ lớp', errMsg(e)); onClose(); }
    }, [id, scope, toast, onClose]);
    useEffect(() => { load(); }, [load, tick]);

    useEffect(() => {
        const k = (e: KeyboardEvent) => { if (e.key === 'Escape' && !edit && !hr && !flag && !note && !document.querySelector('.bc-modal,.bc-drawer')) onClose(); };
        window.addEventListener('keydown', k);
        const prev = document.body.style.overflow; document.body.style.overflow = 'hidden';
        return () => { window.removeEventListener('keydown', k); document.body.style.overflow = prev; };
    }, [edit, hr, flag, note, onClose]);

    const changed = () => { refresh(); };

    if (!p) return <div className="bc-full"><div className="bc-fullbody"><div className="bc-card"><Skeleton rows={10} /></div></div></div>;
    const c = p.class;

    const toggleStatus = async () => {
        const closing = c.status === 'active';
        const ok = await confirm({ title: closing ? `Đóng lớp ${c.name}` : `Mở lại lớp ${c.name}`, message: closing ? 'Lớp đã đóng không nhận thêm học sinh. Chỉ đóng được khi lớp không còn học sinh.' : 'Lớp sẽ hoạt động trở lại.', okText: closing ? 'Đóng lớp' : 'Mở lại', danger: closing });
        if (!ok.ok) return;
        try { await cApi.setStatus(c.id, closing ? 'closed' : 'active'); toast('success', closing ? 'Đã đóng lớp' : 'Đã mở lại lớp', c.name); changed(); }
        catch (e) { toast('error', 'Chưa đổi được trạng thái', errMsg(e)); }
    };
    const del = async () => {
        const ok = await confirm({ title: `Xóa lớp ${c.name}`, message: 'Chỉ xóa được lớp chưa có học sinh, điểm, điểm danh hay thời khóa biểu. Thao tác không thể hoàn tác.', okText: 'Xóa lớp', danger: true });
        if (!ok.ok) return;
        try { await cApi.deleteClass(c.id); toast('success', 'Đã xóa lớp', c.name); refresh(); onClose(); }
        catch (e) { toast('error', 'Chưa xóa được lớp', errMsg(e)); }
    };
    const clearFlag = async () => { try { await cApi.clearFlag(c.id); toast('success', 'Đã gỡ cờ theo dõi'); changed(); } catch (e) { toast('error', 'Chưa gỡ được', errMsg(e)); } };

    return (
        <div className="bc-full" role="dialog" aria-modal="true" aria-label={`Hồ sơ lớp ${c.name}`}>
            <div className="bc-fullhead">
                <div className="row">
                    <button className="bc-btn" onClick={onClose}><Icon n="left" /> Danh sách lớp</button>
                    <div style={{ flex: 1, minWidth: 220 }}>
                        <h2>Lớp {c.name} <Badge kind={c.level === 'bad' ? 'bad' : c.level === 'warn' ? 'warn' : 'ok'}>{LEVEL[c.level]}</Badge> {c.status === 'closed' && <Badge kind="mute">Đã đóng</Badge>}</h2>
                        <div className="sub">Khối {c.grade} · {c.room || 'chưa xếp phòng'} · {c.size}/{c.capacity} học sinh · GVCN {c.hr_name || 'chưa có'} · Học kỳ {p.context.semester}</div>
                    </div>
                    <button className="bc-btn" onClick={() => setHr(true)}><Icon n="user" /> Chủ nhiệm</button>
                    <button className="bc-btn" onClick={() => setNote(true)}><Icon n="clipboard" /> Giao chỉ đạo</button>
                    <button className="bc-btn" onClick={() => setFlag(true)}><Icon n="flag" /> {c.flag ? 'Sửa cờ' : 'Theo dõi'}</button>
                    <button className="bc-btn" onClick={() => setEdit(true)}><Icon n="edit" /> Sửa lớp</button>
                    <button className="bc-btn" onClick={toggleStatus}>{c.status === 'active' ? 'Đóng lớp' : 'Mở lại'}</button>
                    {isPrincipal && <button className="bc-btn bad" onClick={del}><Icon n="trash" /> Xóa</button>}
                </div>
                <nav className="bc-subtabs" role="tablist" aria-label="Nội dung hồ sơ lớp">
                    {TABS.map((t) => <button key={t.id} role="tab" aria-selected={tab === t.id} className="bc-subtab" onClick={() => setTab(t.id)}><Icon n={t.icon} />{t.label}{t.id === 'notes' && c.notes_open > 0 && <span className="bc-pill">{c.notes_open}</span>}</button>)}
                </nav>
            </div>
            <div className="bc-fullbody"><div className="bc-wide">
                {tab === 'overview' && <OverviewPanel p={p} onFlagClear={clearFlag} onFlag={() => setFlag(true)} goto={setTab} />}
                {tab === 'students' && <ClassStudents cls={c} onChanged={changed} />}
                {tab === 'teaching' && <ClassTeaching p={p} onChanged={changed} />}
                {tab === 'academic' && <AcademicPanel p={p} />}
                {tab === 'conduct' && <ConductPanel p={p} />}
                {tab === 'notes' && <ClassNotes p={p} onChanged={changed} onAdd={() => setNote(true)} />}
            </div></div>

            {edit && <ClassFormModal cls={c} onClose={() => setEdit(false)} onDone={changed} />}
            {hr && <HomeroomModal cls={c} onClose={() => setHr(false)} onDone={changed} />}
            {flag && <FlagModal cls={c} onClose={() => setFlag(false)} onDone={changed} />}
            {note && <NoteModal cls={c} onClose={() => setNote(false)} onDone={() => { changed(); setTab('notes'); }} />}
        </div>
    );
}

function OverviewPanel({ p, onFlag, onFlagClear, goto }: { p: Profile; onFlag: () => void; onFlagClear: () => void; goto: (t: DetailTab) => void }) {
    const c = p.class;
    const s = useBc().meta.settings;
    const bh = c.bhyt;
    return (
        <div className="bc-stack">
            {c.flag && (
                <div className={`bc-flagbar l${c.flag.level}`}>
                    <Icon n="flag" /><span><b>{FLAG_LEVEL[c.flag.level]}:</b> {c.flag.reason}{c.flag.review_date ? ` · xem xét lại ${fmtDate(c.flag.review_date)}` : ''}{c.flag.set_by ? ` · đặt bởi ${c.flag.set_by}` : ''}</span>
                    <span style={{ flex: 1 }} /><button className="bc-btn sm" onClick={onFlag}>Sửa</button><button className="bc-btn sm" onClick={onFlagClear}>Gỡ cờ</button>
                </div>
            )}
            <div className="bc-grid bc-g4">
                <div className="bc-card bc-kpi"><span className="ic c-pri"><Icon n="users" size={22} /></span><div><div className="v">{c.size}<small style={{ fontSize: 14, color: 'var(--muted)' }}>/{c.capacity}</small></div><div className="l">Sĩ số · Nam {c.male} · Nữ {c.female}</div></div></div>
                <div className="bc-card bc-kpi"><span className={`ic ${c.att.rate !== null && c.att.rate < s.att_warn ? 'c-bad' : 'c-ok'}`}><Icon n="check" size={22} /></span><div><div className="v">{c.att.rate !== null ? `${c.att.rate}%` : '—'}</div><div className="l">Chuyên cần{c.att.last_date ? ` · đến ${fmtDate(c.att.last_date)}` : ''}</div></div></div>
                <div className="bc-card bc-kpi"><span className={`ic ${c.avg !== null && c.avg < s.avg_warn ? 'c-warn' : 'c-info'}`}><Icon n="grad" size={22} /></span><div><div className="v">{num(c.avg, 2)}</div><div className="l">Điểm trung bình HK{p.context.semester}</div></div></div>
                <div className="bc-card bc-kpi"><span className={`ic ${c.disc.points > s.disc_warn ? 'c-bad' : 'c-grey'}`}><Icon n="alert" size={22} /></span><div><div className="v">{c.disc.points} đ</div><div className="l">Vi phạm · {c.commendations} khen thưởng</div></div></div>
            </div>

            <div className="bc-grid bc-g32">
                <section className="bc-card">
                    <h3>Cảnh báo & việc cần làm</h3>
                    {c.alerts.length === 0 ? <div className="bc-callout ok"><Icon n="check" /><div>Lớp đang ổn định, không có cảnh báo nào.</div></div>
                        : <div className="bc-todo">{c.alerts.map((a) => <div key={a.code} className="bc-callout" style={{ margin: 0, background: a.level === 'bad' ? 'var(--bad-l)' : a.level === 'warn' ? 'var(--warn-l)' : 'var(--grey-l)' }}><Icon n="alert" /><div>{a.text}</div></div>)}</div>}
                    <div className="bc-sec">Ban cán sự</div>
                    {p.officers.length === 0 ? <p className="bc-sub">Chưa có ban cán sự.</p> : <div className="bc-grid bc-g4" style={{ gap: 10 }}>{p.officers.map((o) => <div key={o.role} className="bc-tchcard"><Avatar name={o.full_name} /><div><b>{o.full_name}</b><div className="bc-sub">{o.role_label}</div></div></div>)}</div>}
                    <div className="bc-sec">Các tổ</div>
                    {p.groups.length === 0 ? <p className="bc-sub">Chưa chia tổ.</p> : <div className="bc-grid bc-g4" style={{ gap: 10 }}>{p.groups.map((g) => <div key={g.id} className="bc-tchcard"><span className="bc-av" style={{ background: g.color || undefined }}>{g.number}</span><div><b>{g.name}</b><div className="bc-sub">Tổ trưởng {g.leader || '—'} · {g.members} HS</div></div></div>)}</div>}
                </section>
                <section className="bc-stack">
                    <div className="bc-card">
                        <h3>Thông tin lớp</h3>
                        <div className="bc-rows" style={{ gap: 8 }}>
                            <div className="bc-rowbar" style={{ gridTemplateColumns: '130px 1fr' }}><span className="bc-sub">Giáo viên chủ nhiệm</span><b>{c.hr_name || '—'}</b></div>
                            <div className="bc-rowbar" style={{ gridTemplateColumns: '130px 1fr' }}><span className="bc-sub">Liên hệ</span><b>{c.hr_phone || '—'}</b></div>
                            <div className="bc-rowbar" style={{ gridTemplateColumns: '130px 1fr' }}><span className="bc-sub">Phòng học</span><b>{c.room || 'Chưa xếp'}</b></div>
                            <div className="bc-rowbar" style={{ gridTemplateColumns: '130px 1fr' }}><span className="bc-sub">Sơ đồ chỗ ngồi</span><b>{p.seating ? `${p.seating.name} (${p.seating.status})` : 'Chưa có'}</b></div>
                            <div className="bc-rowbar" style={{ gridTemplateColumns: '130px 1fr' }}><span className="bc-sub">Điểm xếp hạng</span><b>{num(c.score, 1)}</b></div>
                        </div>
                        {c.note && <p className="bc-sub" style={{ marginBottom: 0 }}>{c.note}</p>}
                    </div>
                    <div className="bc-card">
                        <div className="hd"><h3>Tài chính & BHYT</h3></div>
                        <div className="bc-sub" style={{ marginBottom: 4 }}>{c.debt.students} học sinh còn nợ ({c.debt.pct}%) · {money(c.debt.amount)}</div>
                        <Bar value={c.debt.pct} tone={c.debt.pct > s.debt_warn_pct ? 'warn' : 'pri'} />
                        {bh ? (
                            <>
                                <div className="bc-sec">Bảo hiểm y tế</div>
                                <div className="bc-legend" style={{ marginTop: 0 }}>{(['school', 'other', 'declined', 'pending'] as const).map((k) => <span key={k}>{BHYT_PART[k]} <b>{bh[k]}</b></span>)}</div>
                                <div className="bc-sub" style={{ marginTop: 6 }}>{bh.cards} học sinh đã nhận thẻ từ BHXH.</div>
                            </>
                        ) : <p className="bc-sub" style={{ marginBottom: 0 }}>Chưa có dữ liệu bảo hiểm y tế cho năm học này.</p>}
                    </div>
                    <div className="bc-card">
                        <h3>Đi nhanh tới</h3>
                        <div className="bc-seg-inline">
                            <button className="bc-btn sm" onClick={() => goto('students')}>Danh sách học sinh</button>
                            <button className="bc-btn sm" onClick={() => goto('teaching')}>Giáo viên & TKB</button>
                            <button className="bc-btn sm" onClick={() => goto('notes')}>Chỉ đạo ({c.notes_open})</button>
                            <a className="bc-btn sm" href="/bgh/attendance/lop">Điểm danh lớp</a>
                            <a className="bc-btn sm" href="/bgh/discipline">Kỷ luật</a>
                            <a className="bc-btn sm" href="/bgh/timetable">Thời khóa biểu</a>
                        </div>
                    </div>
                </section>
            </div>
            <div className="bc-card"><h3>Học lực của lớp (theo điểm trung bình từng học sinh)</h3>
                {c.dist ? <StackBar parts={[{ label: 'Giỏi', value: c.dist.gioi, tone: 'ok' }, { label: 'Khá', value: c.dist.kha, tone: 'sky' }, { label: 'Trung bình', value: c.dist.tb, tone: 'warn' }, { label: 'Yếu', value: c.dist.yeu, tone: 'bad' }, { label: 'Kém', value: c.dist.kem, tone: 'mute' }]} /> : <Empty icon="chart" title="Chưa có điểm học kỳ này" />}
            </div>
        </div>
    );
}