'use client';

import { FormEvent, useEffect, useRef, useState } from 'react';
import s from '../portal.module.css';
import { api, errorMessage } from '../api';
import { useLoad } from '../hooks';
import { fmtDateTime, initials } from '../format';
import { Card, Empty, ErrorBox, Ico, Skeleton, useFb } from '../ui';

export default function MessagesView({ childId, refreshKey, onChanged }: { childId: number; refreshKey: number; onChanged: () => void }) {
    const fb = useFb();
    const { data: d, err, reload } = useLoad(() => api.messages(childId), [childId, refreshKey]);
    const [text, setText] = useState('');
    const [busy, setBusy] = useState(false);
    const end = useRef<HTMLDivElement>(null);
    useEffect(() => { end.current?.scrollIntoView({ block: 'end' }); }, [d?.items.length]);
    useEffect(() => { if (d) onChanged(); /* tin đã được đánh dấu đã đọc ở máy chủ */ // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [d?.teacher?.id]);

    if (err) return <ErrorBox message={err} onRetry={reload} />;
    if (!d) return <Skeleton rows={6} />;
    if (!d.teacher) return <Card title="Nhắn tin với GVCN" icon="chat"><Empty text="Lớp của con chưa có giáo viên chủ nhiệm." icon="chat" /></Card>;

    const send = async (e: FormEvent) => {
        e.preventDefault();
        if (!text.trim()) return;
        setBusy(true);
        try { await api.sendMessage(childId, text.trim()); setText(''); reload(); } catch (x) { fb.error('Không gửi được tin nhắn', errorMessage(x)); } finally { setBusy(false); }
    };

    return (
        <div className={s.chat}>
            <header className={s.chatHead}>
                <span className={s.avatar}>{initials(d.teacher.name)}</span>
                <div><b>{d.teacher.gender === 'Nữ' ? 'Cô' : 'Thầy'} {d.teacher.name}</b><small>Giáo viên chủ nhiệm{d.teacher.subject ? ` · Giáo viên ${d.teacher.subject}` : ''}</small></div>
            </header>
            <div className={s.chatBody}>
                {d.items.length === 0 && <Empty text="Chưa có tin nhắn. Hãy gửi lời chào đến GVCN của con." icon="chat" />}
                {d.items.map((m) => (
                    <div key={m.id} className={`${s.bubble} ${m.sender === 'parent' ? s.me : s.them}`}>
                        <p>{m.body}</p><small>{fmtDateTime(m.created_at)}</small>
                    </div>
                ))}
                <div ref={end} />
            </div>
            <form className={s.chatForm} onSubmit={send}>
        <textarea value={text} onChange={(e) => setText(e.target.value)} rows={2} maxLength={2000} placeholder="Nhập nội dung trao đổi với GVCN…"
                  onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void send(e as unknown as FormEvent); } }} />
                <button className={s.btnPrimary} disabled={busy || !text.trim()}><Ico name="send" size={16} /> Gửi</button>
            </form>
        </div>
    );
}