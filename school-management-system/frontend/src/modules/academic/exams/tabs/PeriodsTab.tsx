'use client';

import { useEffect, useState } from 'react';
import s from '../ex.module.css';
import { errorMessage, exApi } from '../api';
import { CloneDialog, PeriodDialog, ShiftDialog } from '../components/Dialogs';
import { Confirm, Steps } from '../components/bits';
import { useEx } from '../ctx';
import { daysTo, dmy, fmtDT, pctOf } from '../format';
import type { Conflict, Period } from '../types';
import { Bar, Card, Chip, Empty, Field, Icon, Modal, useAsync, useToast } from '../ui';

type Dlg = null | { kind: 'edit' | 'new' | 'clone' | 'shift' | 'delete' | 'status' | 'notify'; p?: Period; to?: string };

export default function PeriodsTab() {
    const ex = useEx(); const toast = useToast(); const [dlg, setDlg] = useState<Dlg>(null); const [filter, setFilter] = useState('');
    const cf = useAsync<{ period: Period; conflicts: Conflict[] }>();
    useEffect(() => { if (ex.period) cf.run(() => exApi.period(ex.period!.id)); else cf.setData(null); }, [ex.period?.id, ex.tick]); // eslint-disable-line react-hooks/exhaustive-deps

    const list = ex.periods.filter((p) => !filter || p.status === filter);
    const done = (msg: string, id?: number) => { toast('ok', msg); setDlg(null); if (id) ex.setPeriodId(id); ex.reload(); };
    const count = (st: string) => ex.periods.filter((p) => p.status === st).length;

    return (
        <div className={s.stack}>
            <div className={s.rowBar}>
                <div className={s.statusTabs}>
                    <button className={filter === '' ? s.stOn : ''} onClick={() => setFilter('')}><b>{ex.periods.length}</b><small>Tất cả</small></button>
                    <button className={filter === 'draft' ? s.stOn : ''} onClick={() => setFilter('draft')}><b>{count('draft')}</b><small>Bản nháp</small></button>
                    <button className={filter === 'published' ? s.stOn : ''} onClick={() => setFilter('published')}><b>{count('published')}</b><small>Đã công bố</small></button>
                    <button className={filter === 'closed' ? s.stOn : ''} onClick={() => setFilter('closed')}><b>{count('closed')}</b><small>Đã kết thúc</small></button>
                </div>
                <button className={`${s.btn} ${s.primary}`} onClick={() => setDlg({ kind: 'new' })}><Icon name="plus" size={16} />Tạo kỳ thi</button>
            </div>

            {list.length === 0 ? <Card><Empty icon="flag" title="Chưa có kỳ thi nào" hint="Nhấn “Tạo kỳ thi” để bắt đầu, hoặc nhân bản một kỳ thi cũ." /></Card> : (
                <div className={s.periodGrid}>
                    {list.map((p) => {
                        const on = ex.period?.id === p.id; const left = daysTo(p.start_date, ex.lk.today);
                        return (
                            <article key={p.id} className={`${s.periodCard} ${on ? s.periodOn : ''}`}>
                                <header>
                                    <div><span className={s.pcCode}>{p.code} · HK{p.semester}</span><h3>{p.name}</h3></div>
                                    <Chip tone={p.status === 'draft' ? 'mute' : p.status === 'closed' ? 'info' : 'ok'}>{p.status_label}</Chip>
                                </header>
                                <p className={s.pcDates}><Icon name="calendar" size={15} />{dmy(p.start_date)} – {dmy(p.end_date)} <span className={s.muted}>({p.days} ngày{p.status !== 'draft' && left > 0 ? ` · còn ${left} ngày` : ''})</span></p>
                                <div className={s.pcStats}>
                                    <span><b>{p.stats.sessions}</b>buổi thi</span><span><b>{p.stats.candidates}</b>thí sinh</span><span><b>{p.stats.rooms}</b>phòng</span><span><b>{pctOf(p.stats.sup_done, p.stats.sup_need)}%</b>giám thị</span>
                                </div>
                                <Bar value={p.stats.sessions ? pctOf(p.stats.done, p.stats.sessions) : 0} tone="info" />
                                <small className={s.muted}>{p.stats.done}/{p.stats.sessions} buổi đã thi{p.published_at ? ` · công bố ${fmtDT(p.published_at)}` : ''}</small>
                                {p.note && <small className={s.pcNote}>{p.note}</small>}
                                <footer>
                                    <button className={`${s.btnSm} ${on ? '' : ''}`} onClick={() => { ex.setPeriodId(p.id); ex.goTab('schedule'); }}>Mở lịch thi</button>
                                    {p.status !== 'closed' && <button className={s.btnSm} onClick={() => setDlg({ kind: 'edit', p })}>Sửa</button>}
                                    <button className={s.btnSm} onClick={() => setDlg({ kind: 'clone', p })}>Nhân bản</button>
                                    {p.status !== 'closed' && <button className={s.btnSm} onClick={() => setDlg({ kind: 'shift', p })}>Dời lịch</button>}
                                    {p.status === 'draft' && <button className={`${s.btnSm} ${s.btnOk}`} onClick={() => setDlg({ kind: 'status', p, to: 'published' })}>Công bố</button>}
                                    {p.status === 'published' && <button className={s.btnSm} onClick={() => setDlg({ kind: 'notify', p })}>Gửi thông báo</button>}
                                    {p.status === 'published' && <button className={s.btnSm} onClick={() => setDlg({ kind: 'status', p, to: 'closed' })}>Kết thúc</button>}
                                    {p.status === 'published' && <button className={s.btnSm} onClick={() => setDlg({ kind: 'status', p, to: 'draft' })}>Về nháp</button>}
                                    {p.status === 'closed' && <button className={s.btnSm} onClick={() => setDlg({ kind: 'status', p, to: 'published' })}>Mở lại</button>}
                                    {p.status === 'draft' && <button className={`${s.btnSm} ${s.btnDanger}`} onClick={() => setDlg({ kind: 'delete', p })}>Xóa</button>}
                                </footer>
                            </article>
                        );
                    })}
                </div>
            )}

            {ex.period && (
                <Card title={`Kiểm tra trước khi công bố — ${ex.period.name}`} sub="Hệ thống tự đối chiếu lịch, phòng, thí sinh và giám thị">
                    <Steps p={ex.period} onGo={ex.goTab} />
                    {cf.loading && !cf.data ? <small className={s.muted}>Đang kiểm tra…</small> : (cf.data?.conflicts.length ?? 0) === 0
                        ? <div className={s.okLine}><Icon name="check" size={16} />Không phát hiện xung đột. Kỳ thi sẵn sàng.</div>
                        : <ul className={s.alerts}>{cf.data!.conflicts.map((c, i) => <li key={i} className={`${s.alert} ${s['al_' + (c.level === 'error' ? 'danger' : 'warn')]}`} style={{ cursor: 'default' }}><span className={s.alertIcon}><Icon name={c.level === 'error' ? 'alert' : 'clock'} size={16} /></span><span><b>{c.text}</b></span></li>)}</ul>}
                </Card>
            )}

            {dlg?.kind === 'new' && <PeriodDialog lk={ex.lk} yearId={ex.yearId} onClose={() => setDlg(null)} onSaved={(id, m) => done(m, id)} />}
            {dlg?.kind === 'edit' && dlg.p && <PeriodDialog lk={ex.lk} yearId={ex.yearId} period={dlg.p} onClose={() => setDlg(null)} onSaved={(id, m) => done(m, id)} />}
            {dlg?.kind === 'clone' && dlg.p && <CloneDialog period={dlg.p} onClose={() => setDlg(null)} onSaved={(id, m) => done(m, id)} />}
            {dlg?.kind === 'shift' && dlg.p && <ShiftDialog period={dlg.p} onClose={() => setDlg(null)} onSaved={(m) => done(m)} />}
            {dlg?.kind === 'delete' && dlg.p && <Confirm danger title="Xóa kỳ thi" cta="Xóa kỳ thi" text={<>Xóa kỳ thi <b>{dlg.p.name}</b> cùng toàn bộ lịch thi, thí sinh và phân công giám thị? Thao tác này không thể hoàn tác.</>} onClose={() => setDlg(null)} onYes={async () => { const r = await exApi.deletePeriod(dlg.p!.id); done(r.message); }} />}
            {dlg?.kind === 'status' && dlg.p && <StatusDialog p={dlg.p} to={dlg.to!} onClose={() => setDlg(null)} onDone={(m) => done(m)} />}
            {dlg?.kind === 'notify' && dlg.p && <NotifyDialog p={dlg.p} onClose={() => setDlg(null)} onDone={(m) => done(m)} />}
        </div>
    );
}

const STATUS_TEXT: Record<string, { title: string; cta: string; text: string }> = {
    published: { title: 'Công bố kỳ thi', cta: 'Công bố', text: 'Lịch thi sẽ được công bố chính thức. Hệ thống kiểm tra xung đột trước khi công bố.' },
    closed: { title: 'Kết thúc kỳ thi', cta: 'Kết thúc kỳ thi', text: 'Kỳ thi chuyển sang “Đã kết thúc” và bị khóa không cho sửa lịch, phòng, giám thị. Có thể mở lại khi cần.' },
    draft: { title: 'Chuyển về bản nháp', cta: 'Chuyển về nháp', text: 'Kỳ thi trở lại trạng thái nháp để chỉnh sửa; sau đó cần công bố lại.' },
};
function StatusDialog({ p, to, onClose, onDone }: { p: Period; to: string; onClose: () => void; onDone: (m: string) => void }) {
    const [notify, setNotify] = useState(true); const [busy, setBusy] = useState(false); const [err, setErr] = useState(''); const t = STATUS_TEXT[to];
    const go = async () => { setBusy(true); setErr(''); try { const r = await exApi.setStatus(p.id, to, notify); onDone(`${r.message}${r.data.notified ? ' và đã gửi thông báo' : ''}`); } catch (e) { setErr(errorMessage(e)); setBusy(false); } };
    return (
        <Modal title={`${t.title}: ${p.name}`} onClose={onClose} foot={<><button className={s.btn} onClick={onClose}>Hủy bỏ</button><button className={`${s.btn} ${s.primary}`} disabled={busy} onClick={go}>{busy ? 'Đang xử lý…' : t.cta}</button></>}>
            <p style={{ margin: 0 }}>{t.text}</p>
            {to === 'published' && <label className={s.inlineCheck}><input type="checkbox" checked={notify} onChange={(e) => setNotify(e.target.checked)} /> Gửi thông báo hệ thống cho nhân sự nhà trường</label>}
            {err && <div className={s.errLine}><Icon name="alert" size={16} />{err}</div>}
        </Modal>
    );
}
function NotifyDialog({ p, onClose, onDone }: { p: Period; onClose: () => void; onDone: (m: string) => void }) {
    const [msg, setMsg] = useState(''); const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
    const go = async () => { setBusy(true); setErr(''); try { const r = await exApi.notify(p.id, msg); onDone(r.message); } catch (e) { setErr(errorMessage(e)); setBusy(false); } };
    return (
        <Modal title="Gửi thông báo lịch thi" sub={p.name} onClose={onClose} foot={<><button className={s.btn} onClick={onClose}>Hủy bỏ</button><button className={`${s.btn} ${s.primary}`} disabled={busy} onClick={go}><Icon name="send" size={16} />{busy ? 'Đang gửi…' : 'Gửi thông báo'}</button></>}>
            <Field label="Nội dung (để trống = dùng nội dung mặc định có ngày thi và số buổi thi)"><textarea className={s.input} rows={4} value={msg} onChange={(e) => setMsg(e.target.value)} maxLength={1000} /></Field>
            {err && <div className={s.errLine}><Icon name="alert" size={16} />{err}</div>}
        </Modal>
    );
}