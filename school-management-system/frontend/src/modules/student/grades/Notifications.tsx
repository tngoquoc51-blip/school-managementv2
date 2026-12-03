'use client';
import React from 'react';
import { get, post } from './api';
import { Empty, ErrorBox, Skeleton, dt, useLoad, useToast } from './ui';

export default function Notifications({ ctx }: { ctx: any }) {
    const toast = useToast();
    const { data, loading, error, reload } = useLoad(() => get('/notifications'), []);
    const list: any[] = data?.data || [];
    const unread = list.filter((x) => !x.read).length;
    const readAll = async () => { try { await post('/notifications/read', { all: true }); toast('Đã đánh dấu tất cả là đã đọc', 'ok'); reload(); ctx.reloadMeta(); } catch (e: any) { toast(e.message, 'err'); } };
    const click = async (n: any) => {
        if (!n.read) { try { await post('/notifications/read', { keys: [n.key] }); reload(); ctx.reloadMeta(); } catch { /* bỏ qua */ } }
        if (n.type === 'inquiry') ctx.go('inquiries'); else if (n.subject_id) ctx.openSubject(n.subject_id, n.semester || 1, n.year_id);
    };
    return (
        <div className="sg-card" style={{ padding: 0 }}>
            <div className="sg-row" style={{ justifyContent: 'space-between', padding: '18px 22px', borderBottom: '1px solid #e4ebf4' }}>
                <h3 style={{ margin: 0 }}>🔔 Thông báo điểm <small>{unread} chưa đọc</small></h3>
                <button className="sg-btn sm" disabled={!unread} onClick={readAll}>Đánh dấu đã đọc tất cả</button>
            </div>
            {loading ? <div style={{ padding: 18 }}><Skeleton h={200} /></div> : error ? <div style={{ padding: 18 }}><ErrorBox msg={error} onRetry={reload} /></div> : !list.length ? <Empty icon="🔕" title="Chưa có thông báo" text="Khi giáo viên nhập hoặc sửa điểm của bạn, thông báo sẽ hiện ở đây." /> :
                list.map((n) => (
                    <div key={n.key} className={'sg-notif' + (n.read ? '' : ' unread')} onClick={() => click(n)}>
                        <div className="ic">{n.type === 'new' ? '🆕' : n.type === 'change' ? '✏️' : '💬'}</div>
                        <div style={{ flex: 1 }}><b>{n.title}</b><div>{n.text}</div><div className="sg-muted" style={{ fontSize: 12.5 }}>{dt(n.at)}</div></div>
                        {!n.read ? <span className="u" /> : null}
                    </div>
                ))}
        </div>
    );
}