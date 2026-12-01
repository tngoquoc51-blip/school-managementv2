'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import s from './notices.module.css';
import { errStatus, errText, nApi } from './api';
import { draftFromNotice, emptyDraft } from './format';
import { NotifyProvider, useNotify } from '../students/notify';
import { Icon } from '../students/ui';
import type { AlertRow, Draft, Overview, TabKey, Template } from './types';
import StatCards from './components/StatCards';
import NoticesTab from './components/NoticesTab';
import AlertsTab from './components/AlertsTab';
import InboxTab from './components/InboxTab';
import TemplatesTab from './components/TemplatesTab';
import NoticeDrawer from './components/NoticeDrawer';
import Composer from './components/Composer';

export default function NoticesApp() {
    return (
        <NotifyProvider>
            <Screen />
        </NotifyProvider>
    );
}

function Screen() {
    const nt = useNotify();
    const [tab, setTab] = useState<TabKey>('notices');
    const [status, setStatus] = useState('');
    const [ov, setOv] = useState<Overview | null>(null);
    const [error, setError] = useState<{ text: string; status?: number } | null>(null);
    const [rev, setRev] = useState(0);
    const [alertCount, setAlertCount] = useState<number | null>(null);
    const [tpls, setTpls] = useState<Template[] | null>(null);
    const [tplErr, setTplErr] = useState('');
    const [compose, setCompose] = useState<Draft | null>(null);
    const [openId, setOpenId] = useState<number | null>(null);

    const bump = useCallback(() => setRev((v) => v + 1), []);

    useEffect(() => {
        let live = true;
        nApi.overview()
            .then((r) => { if (live) { setOv(r); setError(null); } })
            .catch((e) => { if (live) setError({ text: errText(e), status: errStatus(e) }); });
        nApi.alerts().then((r) => { if (live) setAlertCount(r.data.length); }).catch(() => undefined);
        return () => { live = false; };
    }, [rev]);

    const loadTpls = useCallback(() => {
        nApi.templates().then((r) => { setTpls(r.data); setTplErr(''); }).catch((e) => setTplErr(errText(e)));
    }, []);
    useEffect(() => { loadTpls(); }, [loadTpls]);

    const cls = ov?.class.name ?? '';
    const teacher = ov?.teacher ?? '';

    const newDraft = () => setCompose(emptyDraft());

    const fromTemplate = (t: Template) => setCompose({ ...emptyDraft(), title: t.title, body: t.body, category: t.category, priority: t.priority, require_ack: t.require_ack });

    const fromAlert = (a: AlertRow) => {
        if (!a.compose) return;
        const t = tpls?.find((x) => x.name === a.compose?.template);
        const base: Draft = t
            ? { ...emptyDraft(), title: t.title, body: t.body, category: t.category, priority: t.priority, require_ack: t.require_ack }
            : emptyDraft();
        setCompose({ ...base, audience: a.compose.audience, student_ids: a.compose.audience === 'selected' ? a.compose.student_ids : [] });
    };

    const editNotice = async (id: number) => {
        try {
            const r = await nApi.show(id);
            setOpenId(null);
            setCompose(draftFromNotice(r.notice, r.recipients.map((x) => x.student_id)));
        } catch (e) { nt.error(errText(e)); }
    };

    const pick = (k: 'sent' | 'read' | 'ack' | 'draft' | 'inbox') => {
        if (k === 'inbox') return setTab('inbox');
        setTab('notices');
        setStatus(k === 'ack' ? 'ack' : k === 'draft' ? 'draft' : 'sent');
    };

    const done = (message: string, id: number | null) => {
        setCompose(null);
        nt.success(message);
        bump();
        setTab('notices');
        if (id) setOpenId(id);
    };

    /* ===== Lỗi tải lần đầu ===== */
    if (error && !ov) {
        const noClass = error.status === 404;
        const noTable = error.status === 503;
        return (
            <div className={s.root}>
                <div className={s.errPage}>
                    <span className={s.errIcon}><Icon name={noClass ? 'users' : 'alert'} size={30} /></span>
                    <h2>{noClass ? 'Bạn chưa chủ nhiệm lớp nào' : noTable ? 'Chưa cài đặt bảng dữ liệu' : 'Không tải được trang thông báo'}</h2>
                    <p>{error.text}</p>
                    {noTable && <p className={s.dim}>Chạy file <code>backend/database/sql/07_homeroom_notifications.sql</code> trong HeidiSQL rồi bấm Thử lại.</p>}
                    <div className={s.rowBtns}>
                        <button type="button" className={s.btnPrimary} onClick={bump}><Icon name="refresh" size={16} />Thử lại</button>
                        <Link href="/homeroom/dashboard" className={s.btnGhost}>Về Dashboard</Link>
                    </div>
                </div>
            </div>
        );
    }

    const TABS: { key: TabKey; label: string; icon: 'send' | 'bell' | 'mail' | 'layers'; badge: number | null; warn?: boolean }[] = [
        { key: 'notices', label: 'Thông báo của lớp', icon: 'send', badge: null },
        { key: 'alerts', label: 'Cần xử lý', icon: 'bell', badge: alertCount && alertCount > 0 ? alertCount : null, warn: true },
        { key: 'inbox', label: 'Hộp thư nhà trường', icon: 'mail', badge: ov && ov.summary.inbox_unread > 0 ? ov.summary.inbox_unread : null },
        { key: 'templates', label: 'Mẫu thông báo', icon: 'layers', badge: null },
    ];

    return (
        <div className={s.root}>
            <header className={s.hero}>
                <div>
                    <p className={s.eyebrow}>Trung tâm thông báo</p>
                    <h1>Thông báo {ov ? `lớp ${ov.class.name}` : ''}</h1>
                    <p className={s.heroSub}>
                        {ov ? `Khối ${ov.class.grade} · Năm học ${ov.year} · GVCN: ${ov.teacher || '—'}` : 'Đang tải thông tin lớp…'}
                    </p>
                </div>
                <div className={s.heroActs}>
                    <Link href="/homeroom/students" className={s.heroBtn}><Icon name="users" size={16} />Danh sách học sinh</Link>
                    <button type="button" className={s.heroMain} onClick={newDraft} disabled={!ov}><Icon name="plus" size={17} />Soạn thông báo</button>
                </div>
            </header>

            <StatCards summary={ov?.summary ?? null} onPick={pick} />

            <nav className={s.tabs} role="tablist" aria-label="Mục thông báo">
                {TABS.map((t) => (
                    <button key={t.key} type="button" role="tab" aria-selected={tab === t.key} className={`${s.tab} ${tab === t.key ? s.tabOn : ''}`} onClick={() => setTab(t.key)}>
                        <Icon name={t.icon} size={17} />{t.label}
                        {t.badge !== null && <em className={t.warn ? s.tabWarn : ''}>{t.badge}</em>}
                    </button>
                ))}
            </nav>

            {tab === 'notices' && (
                <NoticesTab status={status} onStatus={setStatus} rev={rev} onOpen={setOpenId} onChanged={bump} onCompose={newDraft} onEdit={editNotice} />
            )}
            {tab === 'alerts' && <AlertsTab rev={rev} onCompose={fromAlert} onOpenNotice={setOpenId} onCount={setAlertCount} />}
            {tab === 'inbox' && <InboxTab rev={rev} onChanged={bump} />}
            {tab === 'templates' && <TemplatesTab templates={tpls} error={tplErr} onReload={loadTpls} onUse={fromTemplate} />}

            {openId !== null && (
                <NoticeDrawer
                    id={openId}
                    onClose={() => setOpenId(null)}
                    onChanged={bump}
                    onEdit={(d) => { setOpenId(null); setCompose(d); }}
                    onOpenOther={(id) => setOpenId(id)}
                />
            )}

            {compose && (
                <Composer
                    key={compose.id ?? 'new'}
                    init={compose}
                    templates={tpls}
                    cls={cls}
                    teacher={teacher}
                    onClose={() => setCompose(null)}
                    onDone={done}
                    onTplSaved={loadTpls}
                />
            )}
        </div>
    );
}