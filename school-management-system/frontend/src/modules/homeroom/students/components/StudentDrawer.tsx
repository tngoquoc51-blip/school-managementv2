'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import s from '../students.module.css';
import { ageOf, avgTone, genderLabel, LEVEL_META, RANK_META, rateTone } from '../format';
import { errText, hrApi } from '../api';
import { useNotify } from '../notify';
import type { NoteRow, StudentDetail, TabKey } from '../types';
import { Avatar, Badge, Icon, Spinner, type IconName } from '../ui';
import { ContactLogDialog, FlagDialog, NoteDialog } from './dialogs';
import OverviewTab from '../tabs/OverviewTab';
import AttendanceTab from '../tabs/AttendanceTab';
import GradesTab from '../tabs/GradesTab';
import ContactTab from '../tabs/ContactTab';
import LeavesTab from '../tabs/LeavesTab';
import NotesTab from '../tabs/NotesTab';

interface Props {
    id: number;
    initialTab: TabKey;
    ids: number[];
    onClose: () => void;
    onNavigate: (id: number) => void;
    onChanged: () => void;
}

type Dlg = { type: 'flag' } | { type: 'note'; note: NoteRow | null } | { type: 'contact'; topic: string } | null;

const TABS: { key: TabKey; label: string; icon: IconName }[] = [
    { key: 'overview', label: 'Tổng quan', icon: 'grid' },
    { key: 'attendance', label: 'Chuyên cần', icon: 'calendar' },
    { key: 'grades', label: 'Học lực & hạnh kiểm', icon: 'book' },
    { key: 'contact', label: 'Phụ huynh', icon: 'phone' },
    { key: 'leaves', label: 'Đơn xin nghỉ', icon: 'leave' },
    { key: 'notes', label: 'Ghi chú', icon: 'note' },
];

export default function StudentDrawer({ id, initialTab, ids, onClose, onNavigate, onChanged }: Props) {
    const nt = useNotify();
    const [d, setD] = useState<StudentDetail | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [tab, setTab] = useState<TabKey>(initialTab);
    const [wide, setWide] = useState(false);
    const [dlg, setDlg] = useState<Dlg>(null);
    const seq = useRef(0);

    const load = useCallback(async (silent = false) => {
        const my = ++seq.current;
        if (!silent) setLoading(true);
        setError('');
        try {
            const r = await hrApi.show(id);
            if (my === seq.current) setD(r);
        } catch (e) {
            if (my === seq.current) setError(errText(e));
        } finally {
            if (my === seq.current) setLoading(false);
        }
    }, [id]);

    useEffect(() => { load(); }, [load]);

    /* Sau khi lưu: tải lại hồ sơ (không nháy) và báo danh sách bên ngoài cập nhật theo */
    const changed = useCallback(() => { load(true); onChanged(); }, [load, onChanged]);

    useEffect(() => {
        const prevOverflow = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        return () => { document.body.style.overflow = prevOverflow; };
    }, []);

    const pos = ids.indexOf(id);
    const prevId = pos > 0 ? ids[pos - 1] : null;
    const nextId = pos >= 0 && pos < ids.length - 1 ? ids[pos + 1] : null;

    useEffect(() => {
        const k = (e: KeyboardEvent) => {
            if (e.key === 'Escape') onClose();
            if (e.altKey && e.key === 'ArrowLeft' && prevId) onNavigate(prevId);
            if (e.altKey && e.key === 'ArrowRight' && nextId) onNavigate(nextId);
        };
        window.addEventListener('keydown', k);
        return () => window.removeEventListener('keydown', k);
    }, [onClose, onNavigate, prevId, nextId]);

    const clearFlag = async () => {
        if (!d) return;
        const ok = await nt.confirm({ title: 'Gỡ cờ theo dõi?', text: `${d.student.full_name} sẽ không còn được đánh dấu theo dõi trong danh sách lớp.`, confirmLabel: 'Gỡ cờ' });
        if (!ok) return;
        try {
            const r = await hrApi.clearFlag(id);
            nt.success(r.message || 'Đã gỡ cờ theo dõi.');
            changed();
        } catch (e) { nt.error(errText(e)); }
    };

    const item = d?.item;
    const badge = (key: TabKey): number | null => {
        if (!d) return null;
        if (key === 'contact') return d.logs.length || null;
        if (key === 'notes') return d.notes.length || null;
        if (key === 'leaves') return d.leaves.filter((l) => l.status === 'pending').length || null;
        return null;
    };

    const topicHint = d && d.item.reasons.length ? d.item.reasons[0] : '';

    return (
        <>
            <div className={s.overlay} onClick={onClose} />
            <aside className={`${s.drawer} ${wide ? s.drawerWide : ''}`} role="dialog" aria-modal="true" aria-label="Hồ sơ học sinh">
                <header className={s.dHero}>
                    <div className={s.dTop}>
                        <div className={s.dNav}>
                            <button type="button" className={s.dBtn} disabled={!prevId} onClick={() => prevId && onNavigate(prevId)} title="Học sinh trước (Alt + ←)"><Icon name="chevL" size={18} /></button>
                            <span>{pos >= 0 ? `${pos + 1} / ${ids.length}` : ''}</span>
                            <button type="button" className={s.dBtn} disabled={!nextId} onClick={() => nextId && onNavigate(nextId)} title="Học sinh sau (Alt + →)"><Icon name="chevR" size={18} /></button>
                        </div>
                        <div className={s.dNav}>
                            <button type="button" className={s.dBtn} onClick={() => setWide((w) => !w)} title={wide ? 'Thu nhỏ' : 'Phóng to toàn màn hình'}><Icon name={wide ? 'shrink' : 'expand'} size={17} /></button>
                            <button type="button" className={s.dBtn} onClick={onClose} aria-label="Đóng" title="Đóng (Esc)"><Icon name="close" size={18} /></button>
                        </div>
                    </div>

                    {d && item ? (
                        <div className={s.dId}>
                            <Avatar name={d.student.full_name} gender={d.student.gender} size={64} />
                            <div className={s.dIdText}>
                                <h2>{d.student.full_name}</h2>
                                <p>
                                    {d.student.code} · Lớp {d.class.name} · {genderLabel(d.student.gender)}
                                    {d.student.birth_date ? ` · ${ageOf(d.student.birth_date)} tuổi` : ''}
                                </p>
                                <div className={s.dChips}>
                                    {item.rank && <Badge tone={RANK_META[item.rank].tone}>Học lực {RANK_META[item.rank].label.toLowerCase()}</Badge>}
                                    <Badge tone={rateTone(item.att.rate)} icon="calendar">Chuyên cần {item.att.rate === null ? '—' : `${item.att.rate}%`}</Badge>
                                    {item.avg !== null && <Badge tone={avgTone(item.avg)} icon="star">ĐTB {item.avg}</Badge>}
                                    {d.flag && <Badge tone={LEVEL_META[d.flag.level].tone} icon="flag">{LEVEL_META[d.flag.level].label}</Badge>}
                                </div>
                            </div>
                            <div className={s.dActs}>
                                <button type="button" className={s.dAct} onClick={() => setDlg({ type: 'flag' })}><Icon name="flag" size={16} />{d.flag ? 'Sửa theo dõi' : 'Gắn cờ'}</button>
                                <button type="button" className={s.dAct} onClick={() => setDlg({ type: 'note', note: null })}><Icon name="note" size={16} />Ghi chú</button>
                                <button type="button" className={s.dAct} onClick={() => setDlg({ type: 'contact', topic: topicHint })}><Icon name="phone" size={16} />Liên hệ</button>
                            </div>
                        </div>
                    ) : (
                        <div className={s.dId}><div className={s.dSkel} /></div>
                    )}

                    <nav className={s.dTabs} role="tablist" aria-label="Mục hồ sơ">
                        {TABS.map((t) => {
                            const n = badge(t.key);
                            return (
                                <button key={t.key} type="button" role="tab" aria-selected={tab === t.key} className={`${s.dTab} ${tab === t.key ? s.dTabOn : ''}`} onClick={() => setTab(t.key)}>
                                    <Icon name={t.icon} size={15} />{t.label}
                                    {n !== null && <em className={t.key === 'leaves' ? s.dotWarn : ''}>{n}</em>}
                                </button>
                            );
                        })}
                    </nav>
                </header>

                <div className={s.dBody}>
                    {error && !d ? (
                        <div className={s.errBox}>
                            <Icon name="alert" size={26} />
                            <b>Không tải được hồ sơ học sinh</b>
                            <p>{error}</p>
                            <button type="button" className={s.btnPrimary} onClick={() => load()}>Thử lại</button>
                        </div>
                    ) : !d ? (
                        <Spinner label="Đang tải hồ sơ…" />
                    ) : (
                        <div className={loading ? s.dimmed : ''}>
                            {tab === 'overview' && (
                                <OverviewTab d={d} goTab={setTab} onFlag={() => setDlg({ type: 'flag' })} onClearFlag={clearFlag}
                                             onNote={() => setDlg({ type: 'note', note: null })} onContact={() => setDlg({ type: 'contact', topic: topicHint })} />
                            )}
                            {tab === 'attendance' && <AttendanceTab d={d} onContact={(topic) => setDlg({ type: 'contact', topic })} />}
                            {tab === 'grades' && <GradesTab d={d} />}
                            {tab === 'contact' && <ContactTab d={d} onLog={() => setDlg({ type: 'contact', topic: topicHint })} onChanged={changed} />}
                            {tab === 'leaves' && <LeavesTab d={d} onChanged={changed} />}
                            {tab === 'notes' && <NotesTab d={d} onAdd={() => setDlg({ type: 'note', note: null })} onEdit={(n) => setDlg({ type: 'note', note: n })} onChanged={changed} />}
                        </div>
                    )}
                </div>
            </aside>

            {d && dlg?.type === 'flag' && (
                <FlagDialog studentId={id} studentName={d.student.full_name} flag={d.flag} hints={d.item.reasons} onClose={() => setDlg(null)} onSaved={changed} />
            )}
            {d && dlg?.type === 'note' && (
                <NoteDialog studentId={id} studentName={d.student.full_name} note={dlg.note} onClose={() => setDlg(null)} onSaved={changed} />
            )}
            {d && dlg?.type === 'contact' && (
                <ContactLogDialog studentId={id} studentName={d.student.full_name} contacts={d.contacts} topicHint={dlg.topic} onClose={() => setDlg(null)} onSaved={changed} />
            )}
        </>
    );
}