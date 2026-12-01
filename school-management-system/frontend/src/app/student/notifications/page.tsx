'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import api from '@/services/api';
import './notifications.css';

type Category = 'general' | 'study' | 'attendance' | 'exam' | 'event' | 'fee' | 'discipline' | 'health';
type NotiType = 'exam' | 'fee' | 'conduct' | 'study' | 'message';
type FilterKey = 'all' | 'unread' | 'ack' | NotiType;

interface Notice {
    id: number;
    title: string;
    body: string;
    category: Category;
    priority: 'normal' | 'important' | 'urgent';
    require_ack: boolean;
    deadline: string | null;
    sent_at: string | null;
    read_at: string | null;
    ack_at: string | null;
    ack_by: string | null;
    ack_note: string | null;
    reminded_at: string | null;
    teacher: string | null;
    class_name: string | null;
}

const TYPE_META: Record<NotiType, { label: string; icon: string; tone: string }> = {
    study: { label: 'Học tập', icon: '📚', tone: 'blue' },
    exam: { label: 'Thi cử', icon: '📝', tone: 'violet' },
    fee: { label: 'Học phí', icon: '💳', tone: 'amber' },
    conduct: { label: 'Nề nếp', icon: '☑', tone: 'green' },
    message: { label: 'Tin từ GVCN', icon: '💬', tone: 'rose' },
};

const typeOf = (c: Category): NotiType => {
    if (c === 'exam') return 'exam';
    if (c === 'fee') return 'fee';
    if (c === 'attendance' || c === 'discipline') return 'conduct';
    if (c === 'study') return 'study';
    return 'message';
};

const fmtTime = (s: string | null) => {
    if (!s) return '';
    const d = new Date(s.replace(' ', 'T'));
    if (isNaN(d.getTime())) return s;
    const hm = d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
    const day = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const diff = Math.round((today - day) / 86400000);
    if (diff === 0) return `Hôm nay · ${hm}`;
    if (diff === 1) return `Hôm qua · ${hm}`;
    if (diff > 1 && diff < 7) return `${diff} ngày trước · ${hm}`;
    return `${d.toLocaleDateString('vi-VN')} · ${hm}`;
};

const fmtDate = (s: string | null) => {
    if (!s) return '';
    const d = new Date(s.replace(' ', 'T'));
    return isNaN(d.getTime()) ? s : d.toLocaleDateString('vi-VN');
};

const errMsg = (e: unknown, fallback: string) => {
    const x = e as { response?: { data?: { message?: string } }; message?: string };
    return x?.response?.data?.message || x?.message || fallback;
};

const FILTERS: { key: FilterKey; label: string }[] = [
    { key: 'all', label: 'Tất cả' },
    { key: 'unread', label: 'Chưa đọc' },
    { key: 'ack', label: 'Cần xác nhận' },
    { key: 'study', label: 'Học tập' },
    { key: 'exam', label: 'Thi cử' },
    { key: 'fee', label: 'Học phí' },
    { key: 'conduct', label: 'Nề nếp' },
    { key: 'message', label: 'Tin từ GVCN' },
];

export default function StudentNotificationsPage() {
    const [items, setItems] = useState<Notice[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [filter, setFilter] = useState<FilterKey>('all');
    const [q, setQ] = useState('');
    const [openId, setOpenId] = useState<number | null>(null);
    const [busy, setBusy] = useState<number | 'all' | null>(null);
    const [flash, setFlash] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

    const say = (kind: 'ok' | 'err', text: string) => {
        setFlash({ kind, text });
        setTimeout(() => setFlash(null), 3500);
    };

    const load = useCallback(async () => {
        setLoading(true);
        setError('');
        try {
            const res = await api.get('/student/hr-notices');
            setItems(Array.isArray(res.data?.data) ? res.data.data : []);
        } catch (e) {
            setError(errMsg(e, 'Không tải được thông báo.'));
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        load();
    }, [load]);

    const unreadCount = useMemo(() => items.filter((n) => !n.read_at).length, [items]);
    const pendingAck = useMemo(() => items.filter((n) => n.require_ack && !n.ack_at).length, [items]);

    const list = useMemo(() => {
        const s = q.trim().toLowerCase();
        return items.filter((n) => {
            if (filter === 'unread' && n.read_at) return false;
            if (filter === 'ack' && !(n.require_ack && !n.ack_at)) return false;
            if (filter !== 'all' && filter !== 'unread' && filter !== 'ack' && typeOf(n.category) !== filter) return false;
            if (s && !`${n.title} ${n.body} ${n.teacher ?? ''}`.toLowerCase().includes(s)) return false;
            return true;
        });
    }, [items, filter, q]);

    const markRead = async (id: number) => {
        const now = new Date().toISOString();
        setItems((prev) => prev.map((n) => (n.id === id && !n.read_at ? { ...n, read_at: now } : n)));
        try {
            await api.post(`/student/hr-notices/${id}/read`);
        } catch {
            /* im lặng: lần mở sau sẽ ghi nhận lại */
        }
    };

    const markAllRead = async () => {
        setBusy('all');
        try {
            await api.post('/student/hr-notices/read-all');
            const now = new Date().toISOString();
            setItems((prev) => prev.map((n) => (n.read_at ? n : { ...n, read_at: now })));
            say('ok', 'Đã đánh dấu đọc tất cả.');
        } catch (e) {
            say('err', errMsg(e, 'Không thể đánh dấu đã đọc.'));
        } finally {
            setBusy(null);
        }
    };

    const ack = async (id: number) => {
        setBusy(id);
        try {
            await api.post(`/student/hr-notices/${id}/ack`, {});
            const now = new Date().toISOString();
            setItems((prev) =>
                prev.map((n) => (n.id === id ? { ...n, read_at: n.read_at ?? now, ack_at: now, ack_by: 'student' } : n))
            );
            say('ok', 'Đã xác nhận. Giáo viên chủ nhiệm sẽ thấy xác nhận của bạn.');
        } catch (e) {
            say('err', errMsg(e, 'Không thể xác nhận.'));
        } finally {
            setBusy(null);
        }
    };

    const toggleOpen = (n: Notice) => {
        setOpenId((cur) => (cur === n.id ? null : n.id));
        if (!n.read_at) markRead(n.id);
    };

    return (
        <div className="nt-page">
            <header className="nt-hero">
                <div className="nt-hero-text">
                    <p className="nt-kicker">Cổng học sinh</p>
                    <h1>Thông báo</h1>
                    <p className="nt-sub">Tin từ giáo viên chủ nhiệm và nhà trường — đọc, xác nhận và theo dõi tại một nơi.</p>
                </div>
                <div className="nt-hero-stats">
                    <div className="nt-stat">
                        <strong>{items.length}</strong>
                        <span>Tổng thông báo</span>
                    </div>
                    <div className="nt-stat warn">
                        <strong>{unreadCount}</strong>
                        <span>Chưa đọc</span>
                    </div>
                    <div className="nt-stat warn">
                        <strong>{pendingAck}</strong>
                        <span>Cần xác nhận</span>
                    </div>
                </div>
            </header>

            {flash && <div className={`nt-flash ${flash.kind}`}>{flash.text}</div>}

            <div className="nt-toolbar">
                <div className="nt-search">
                    <span className="nt-search-ico">⌕</span>
                    <input
                        type="search"
                        placeholder="Tìm theo tiêu đề, nội dung, giáo viên…"
                        value={q}
                        onChange={(e) => setQ(e.target.value)}
                    />
                </div>
                <button type="button" className="nt-btn-ghost" onClick={load} disabled={loading}>
                    Làm mới
                </button>
                <button type="button" className="nt-btn-ghost" onClick={markAllRead} disabled={unreadCount === 0 || busy === 'all'}>
                    {busy === 'all' ? 'Đang xử lý…' : 'Đánh dấu đã đọc hết'}
                </button>
            </div>

            <div className="nt-filters" role="tablist">
                {FILTERS.map((f) => {
                    const badge = f.key === 'unread' ? unreadCount : f.key === 'ack' ? pendingAck : 0;
                    return (
                        <button
                            key={f.key}
                            type="button"
                            role="tab"
                            className={`nt-chip ${filter === f.key ? 'on' : ''}`}
                            onClick={() => setFilter(f.key)}
                        >
                            {f.label}
                            {badge > 0 && <em>{badge}</em>}
                        </button>
                    );
                })}
            </div>

            <div className="nt-grid">
                <section className="nt-list" aria-label="Danh sách thông báo">
                    {loading && (
                        <div className="nt-empty">
                            <div className="nt-spin" />
                            <p>Đang tải thông báo…</p>
                        </div>
                    )}

                    {!loading && error && (
                        <div className="nt-empty">
                            <div className="nt-empty-ico">⚠️</div>
                            <h3>Không tải được thông báo</h3>
                            <p>{error}</p>
                            <button type="button" className="nt-btn-primary nt-retry" onClick={load}>
                                Thử lại
                            </button>
                        </div>
                    )}

                    {!loading && !error && list.length === 0 && (
                        <div className="nt-empty">
                            <div className="nt-empty-ico">🔔</div>
                            <h3>{items.length === 0 ? 'Chưa có thông báo nào' : 'Không có thông báo phù hợp'}</h3>
                            <p>
                                {items.length === 0
                                    ? 'Khi giáo viên chủ nhiệm gửi thông báo, bạn sẽ thấy ở đây.'
                                    : 'Thử đổi bộ lọc hoặc xóa từ khóa tìm kiếm.'}
                            </p>
                        </div>
                    )}

                    {!loading &&
                        !error &&
                        list.map((n) => {
                            const meta = TYPE_META[typeOf(n.category)];
                            const open = openId === n.id;
                            const read = !!n.read_at;
                            const needAck = n.require_ack && !n.ack_at;
                            return (
                                <article key={n.id} className={`nt-card ${read ? 'read' : 'unread'} ${open ? 'open' : ''}`}>
                                    <button type="button" className="nt-card-main" onClick={() => toggleOpen(n)}>
                                        <div className={`nt-ico tone-${meta.tone}`}>{meta.icon}</div>
                                        <div className="nt-body">
                                            <div className="nt-top">
                                                <span className="nt-type">{meta.label}</span>
                                                {n.priority !== 'normal' && (
                                                    <span className="nt-badge">{n.priority === 'urgent' ? 'Khẩn' : 'Quan trọng'}</span>
                                                )}
                                                {needAck && <span className="nt-pill warn">Cần xác nhận</span>}
                                                {n.require_ack && n.ack_at && <span className="nt-pill ok">Đã xác nhận</span>}
                                                {!read && <span className="nt-dot" title="Chưa đọc" />}
                                            </div>
                                            <h3>{n.title}</h3>
                                            <p className={open ? '' : 'clamp'}>{n.body}</p>
                                            <time>
                                                {fmtTime(n.sent_at)}
                                                {n.teacher ? ` · GV ${n.teacher}` : ''}
                                                {n.class_name ? ` · Lớp ${n.class_name}` : ''}
                                            </time>
                                        </div>
                                        <span className={`nt-chevron ${open ? 'up' : ''}`}>▾</span>
                                    </button>

                                    {open && (
                                        <div className="nt-detail">
                                            <p className="nt-pre">{n.body}</p>

                                            {n.deadline && (
                                                <p className="nt-meta">
                                                    ⏰ Hạn xác nhận: <b>{fmtDate(n.deadline)}</b>
                                                </p>
                                            )}
                                            {needAck && n.reminded_at && (
                                                <p className="nt-meta warn">🔔 GVCN đã nhắc bạn xác nhận lúc {fmtTime(n.reminded_at)}.</p>
                                            )}
                                            {n.ack_at && (
                                                <p className="nt-meta ok">
                                                    ✅ Đã xác nhận lúc {fmtTime(n.ack_at)}
                                                    {n.ack_by === 'parent' ? ' (phụ huynh)' : n.ack_by === 'teacher' ? ' (GVCN ghi nhận)' : ''}.
                                                </p>
                                            )}

                                            <div className="nt-detail-actions">
                                                {needAck && (
                                                    <button
                                                        type="button"
                                                        className="nt-btn-primary"
                                                        onClick={() => ack(n.id)}
                                                        disabled={busy === n.id}
                                                    >
                                                        {busy === n.id ? 'Đang gửi…' : 'Tôi đã đọc và xác nhận'}
                                                    </button>
                                                )}
                                            </div>
                                        </div>
                                    )}
                                </article>
                            );
                        })}
                </section>

                <aside className="nt-side">
                    <div className="nt-side-card">
                        <h3>Phân loại nhanh</h3>
                        <ul className="nt-side-list">
                            {(Object.keys(TYPE_META) as NotiType[]).map((t) => {
                                const c = items.filter((n) => typeOf(n.category) === t).length;
                                const u = items.filter((n) => typeOf(n.category) === t && !n.read_at).length;
                                return (
                                    <li key={t}>
                                        <button type="button" onClick={() => setFilter(t)}>
                                            <span>
                                                {TYPE_META[t].icon} {TYPE_META[t].label}
                                            </span>
                                            <span className="nt-side-count">
                                                {u > 0 ? <em>{u} mới</em> : null}
                                                <b>{c}</b>
                                            </span>
                                        </button>
                                    </li>
                                );
                            })}
                        </ul>
                    </div>

                    <div className="nt-side-card tip">
                        <h3>Gợi ý</h3>
                        <ul>
                            <li>Mở một thông báo là hệ thống tự ghi nhận bạn đã đọc.</li>
                            <li>
                                Thông báo có nhãn <b>Cần xác nhận</b> hãy bấm nút xác nhận trước hạn để GVCN biết bạn đã nhận.
                            </li>
                            <li>Thông báo khẩn / quan trọng được gắn nhãn đỏ.</li>
                        </ul>
                    </div>

                    <div className="nt-side-card links">
                        <h3>Liên kết nhanh</h3>
                        <Link href="/student/grades">Bảng điểm</Link>
                        <Link href="/student/schedule">Thời khóa biểu</Link>
                        <Link href="/student/schedule/exams">Lịch thi</Link>
                        <Link href="/student/fees">Học phí</Link>
                    </div>
                </aside>
            </div>
        </div>
    );
}