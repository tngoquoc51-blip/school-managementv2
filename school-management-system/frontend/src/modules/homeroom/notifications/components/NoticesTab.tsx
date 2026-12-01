'use client';

import { useEffect, useRef, useState } from 'react';
import s from '../notices.module.css';
import { errText, nApi } from '../api';
import { ago, CATS, dtvn, pct, PRIOS, STATUS, STATUS_FILTERS, dvn } from '../format';
import { useNotify } from '../../students/notify';
import { Badge, Empty, Icon, Spinner } from '../../students/ui';
import type { Cat, ListQuery, ListResponse, Notice, Prio } from '../types';

interface Props {
    status: string;
    onStatus: (s: string) => void;
    rev: number;
    onOpen: (id: number) => void;
    onChanged: () => void;
    onCompose: () => void;
    onEdit: (id: number) => void;
}

export default function NoticesTab({ status, onStatus, rev, onOpen, onChanged, onCompose, onEdit }: Props) {
    const nt = useNotify();
    const [q, setQ] = useState('');
    const [cat, setCat] = useState('');
    const [prio, setPrio] = useState('');
    const [page, setPage] = useState(1);
    const [kw, setKw] = useState('');
    const [data, setData] = useState<ListResponse | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [local, setLocal] = useState(0);
    const seq = useRef(0);

    useEffect(() => {
        const t = window.setTimeout(() => { setKw(q.trim()); setPage(1); }, 300);
        return () => window.clearTimeout(t);
    }, [q]);

    useEffect(() => {
        const my = ++seq.current;
        setLoading(true);
        const query: ListQuery = { q: kw, status, category: cat, priority: prio, page, per_page: 12 };
        nApi.list(query)
            .then((r) => { if (my === seq.current) { setData(r); setError(''); } })
            .catch((e) => { if (my === seq.current) setError(errText(e)); })
            .finally(() => { if (my === seq.current) setLoading(false); });
    }, [kw, status, cat, prio, page, rev, local]);

    const reload = () => { setLocal((v) => v + 1); onChanged(); };
    const pickStatus = (k: string) => { onStatus(k); setPage(1); };

    const act = async (fn: () => Promise<{ message: string }>, quiet = false) => {
        try {
            const r = await fn();
            if (!quiet) nt.success(r.message);
            reload();
        } catch (e) { nt.error(errText(e)); }
    };

    const remove = async (n: Notice) => {
        const ok = await nt.confirm({ title: 'Xóa thông báo?', text: `“${n.title}” sẽ bị xóa vĩnh viễn và không thể khôi phục.`, confirmLabel: 'Xóa thông báo', danger: true });
        if (ok) act(() => nApi.remove(n.id));
    };

    const dup = async (n: Notice) => {
        try {
            const r = await nApi.duplicate(n.id);
            nt.success(r.message);
            reload();
            onEdit(r.id);
        } catch (e) { nt.error(errText(e)); }
    };

    const dirty = !!(q || cat || prio || status);
    const reset = () => { setQ(''); setCat(''); setPrio(''); onStatus(''); setPage(1); };

    if (error && !data) {
        return (
            <div className={s.errBox}>
                <Icon name="alert" size={26} />
                <b>Không tải được danh sách thông báo</b>
                <p>{error}</p>
                <button type="button" className={s.btnPrimary} onClick={() => setLocal((v) => v + 1)}>Thử lại</button>
            </div>
        );
    }

    const meta = data?.meta;

    return (
        <div className={s.panel}>
            <section className={s.toolbar}>
                <div className={s.toolRow}>
                    <label className={s.search}>
                        <Icon name="search" size={17} />
                        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm theo tiêu đề hoặc nội dung thông báo…" aria-label="Tìm thông báo" />
                    </label>
                    <select className={s.select} value={cat} onChange={(e) => { setCat(e.target.value); setPage(1); }} aria-label="Loại thông báo">
                        <option value="">Mọi loại</option>
                        {(Object.keys(CATS) as Cat[]).map((k) => <option key={k} value={k}>{CATS[k].label}</option>)}
                    </select>
                    <select className={s.select} value={prio} onChange={(e) => { setPrio(e.target.value); setPage(1); }} aria-label="Mức độ">
                        <option value="">Mọi mức độ</option>
                        {(Object.keys(PRIOS) as Prio[]).map((k) => <option key={k} value={k}>{PRIOS[k].label}</option>)}
                    </select>
                    <button type="button" className={s.btnGhost} onClick={() => setLocal((v) => v + 1)} disabled={loading} title="Tải lại"><Icon name="refresh" size={16} /></button>
                </div>
                <div className={s.chipRow}>
                    {STATUS_FILTERS.map((f) => (
                        <button key={f.key || 'all'} type="button" className={`${s.chip} ${status === f.key ? s.chipOn : ''}`} onClick={() => pickStatus(f.key)} aria-pressed={status === f.key}>
                            {f.label}{data ? <em>{data.counts[f.count]}</em> : null}
                        </button>
                    ))}
                    {dirty && <button type="button" className={s.chipReset} onClick={reset}><Icon name="close" size={13} />Xóa bộ lọc</button>}
                </div>
            </section>

            <section className={`${s.listBox} ${loading && data ? s.dimmed : ''}`} aria-busy={loading}>
                {!data ? <Spinner label="Đang tải thông báo…" /> : data.data.length === 0 ? (
                    <Empty
                        icon="megaphone"
                        title={dirty ? 'Không có thông báo phù hợp' : 'Bạn chưa soạn thông báo nào'}
                        text={dirty ? 'Thử bỏ bớt bộ lọc hoặc đổi từ khóa tìm kiếm.' : 'Soạn thông báo đầu tiên để gửi tới cả lớp, hoặc dùng mẫu có sẵn cho nhanh.'}
                        action={dirty ? <button type="button" className={s.btnPrimary} onClick={reset}>Xóa bộ lọc</button> : <button type="button" className={s.btnPrimary} onClick={onCompose}><Icon name="plus" size={16} />Soạn thông báo</button>}
                    />
                ) : (
                    <ul className={s.rows}>
                        {data.data.map((n) => {
                            const st = STATUS[n.status];
                            const sent = n.status === 'sent';
                            const readPct = pct(n.stats.read, n.stats.total);
                            const ackPct = pct(n.stats.acked, n.stats.total);
                            const late = sent && n.require_ack && n.deadline && n.stats.pending_ack > 0 && n.deadline < new Date().toISOString().slice(0, 10);
                            return (
                                <li key={n.id} className={`${s.row} ${s['p_' + n.priority]} ${n.pinned ? s.rowPinned : ''}`}>
                                    <button type="button" className={s.rowMain} onClick={() => onOpen(n.id)}>
                                        <span className={s.rowIcon}><Icon name={CATS[n.category].icon} size={20} /></span>
                                        <span className={s.rowText}>
                                            <span className={s.rowHead}>
                                                {n.pinned && <span className={s.pinTag}><Icon name="pin" size={13} /></span>}
                                                <b>{n.title}</b>
                                            </span>
                                            <span className={s.excerpt}>{n.body}</span>
                                            <span className={s.badges}>
                                                <Badge tone={st.tone}>{st.label}</Badge>
                                                <Badge tone={CATS[n.category].tone}>{CATS[n.category].label}</Badge>
                                                {n.priority !== 'normal' && <Badge tone={PRIOS[n.priority].tone} icon="alert">{PRIOS[n.priority].label}</Badge>}
                                                {n.require_ack && <Badge tone={late ? 'bad' : 'violet'} icon="check">{late ? 'Quá hạn xác nhận' : 'Cần xác nhận'}</Badge>}
                                                {n.archived && <Badge tone="mut" icon="archive">Đã lưu trữ</Badge>}
                                            </span>
                                        </span>
                                    </button>

                                    <div className={s.rowSide}>
                                        <small className={s.when}>
                                            {sent ? `Gửi ${ago(n.sent_at)}` : n.status === 'scheduled' ? `Gửi lúc ${dtvn(n.scheduled_at)}` : `Soạn ${ago(n.updated_at || n.created_at)}`}
                                        </small>
                                        {sent ? (
                                            <div className={s.meters}>
                                                <div title={`${n.stats.read}/${n.stats.total} đã đọc`}>
                                                    <span>Đã đọc <b>{n.stats.read}/{n.stats.total}</b></span>
                                                    <i className={s.track}><u className={s.fillSky} style={{ width: `${readPct}%` }} /></i>
                                                </div>
                                                {n.require_ack && (
                                                    <div title={`${n.stats.acked}/${n.stats.total} đã xác nhận`}>
                                                        <span>Xác nhận <b>{n.stats.acked}/{n.stats.total}</b></span>
                                                        <i className={s.track}><u className={s.fillViolet} style={{ width: `${ackPct}%` }} /></i>
                                                    </div>
                                                )}
                                            </div>
                                        ) : (
                                            <small className={s.when}>{n.stats.total} học sinh nhận{n.deadline ? ` · hạn ${dvn(n.deadline)}` : ''}</small>
                                        )}
                                    </div>

                                    <div className={s.rowActs}>
                                        <button type="button" className={s.iconBtnSm} title="Xem chi tiết" aria-label="Xem chi tiết" onClick={() => onOpen(n.id)}><Icon name="eye" size={15} /></button>
                                        {(n.status === 'draft' || n.status === 'scheduled' || n.status === 'cancelled') && (
                                            <button type="button" className={s.iconBtnSm} title="Sửa" aria-label="Sửa" onClick={() => onEdit(n.id)}><Icon name="edit" size={15} /></button>
                                        )}
                                        <button type="button" className={s.iconBtnSm} title="Nhân bản" aria-label="Nhân bản" onClick={() => dup(n)}><Icon name="copy" size={15} /></button>
                                        <button type="button" className={`${s.iconBtnSm} ${n.pinned ? s.iconOn : ''}`} title={n.pinned ? 'Bỏ ghim' : 'Ghim lên đầu'} aria-label="Ghim" onClick={() => act(() => nApi.update(n.id, { pinned: !n.pinned }), true)}><Icon name="pin" size={15} /></button>
                                        <button type="button" className={s.iconBtnSm} title={n.archived ? 'Bỏ lưu trữ' : 'Lưu trữ'} aria-label="Lưu trữ" onClick={() => act(() => nApi.update(n.id, { archived: !n.archived }), true)}><Icon name="archive" size={15} /></button>
                                        {n.status !== 'sent' && <button type="button" className={s.iconBtnSm} title="Xóa" aria-label="Xóa" onClick={() => remove(n)}><Icon name="trash" size={15} /></button>}
                                    </div>
                                </li>
                            );
                        })}
                    </ul>
                )}

                {meta && meta.total > 0 && (
                    <footer className={s.pager}>
                        <span>{meta.total} thông báo</span>
                        <div className={s.pagerBtns}>
                            <button type="button" className={s.btnGhost} disabled={meta.page <= 1} onClick={() => setPage(meta.page - 1)}><Icon name="chevL" size={16} />Trước</button>
                            <b>{meta.page} / {meta.pages}</b>
                            <button type="button" className={s.btnGhost} disabled={meta.page >= meta.pages} onClick={() => setPage(meta.page + 1)}>Sau<Icon name="chevR" size={16} /></button>
                        </div>
                    </footer>
                )}
            </section>
        </div>
    );
}