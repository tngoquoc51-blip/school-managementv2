'use client';

import s from '../students.module.css';
import { ago, CHANNELS, CONTACT_WITH, dtvn, dvn, OUTCOMES } from '../format';
import { errText, hrApi } from '../api';
import { useNotify } from '../notify';
import type { StudentDetail } from '../types';
import { Badge, Empty, Icon } from '../ui';

interface Props {
    d: StudentDetail;
    onLog: () => void;
    onChanged: () => void;
}

export default function ContactTab({ d, onLog, onChanged }: Props) {
    const nt = useNotify();

    const copy = async (phone: string) => {
        try {
            await navigator.clipboard.writeText(phone);
            nt.success(`Đã sao chép số ${phone}`);
        } catch {
            nt.warn('Trình duyệt không cho phép sao chép tự động. Hãy bôi đen số điện thoại và sao chép thủ công.');
        }
    };

    const remove = async (id: number) => {
        const ok = await nt.confirm({ title: 'Xóa bản ghi liên hệ?', text: 'Bản ghi này sẽ bị xóa vĩnh viễn khỏi nhật ký liên hệ.', confirmLabel: 'Xóa', danger: true });
        if (!ok) return;
        try {
            const r = await hrApi.deleteLog(id);
            nt.success(r.message || 'Đã xóa bản ghi.');
            onChanged();
        } catch (e) { nt.error(errText(e)); }
    };

    return (
        <div className={s.tabGrid}>
            <aside className={`${s.colSide} ${s.colFirst}`}>
                <section className={s.block}>
                    <h4><Icon name="phone" size={16} />Thông tin liên lạc</h4>
                    {d.contacts.length === 0 ? (
                        <p className={s.dim}>Hồ sơ chưa có thông tin liên hệ của phụ huynh. Hãy nhờ giáo vụ cập nhật.</p>
                    ) : (
                        <ul className={s.contacts}>
                            {d.contacts.map((c) => (
                                <li key={c.key}>
                                    <div>
                                        <small>{c.label}</small>
                                        <b>{c.name || '—'}</b>
                                        {c.phone ? <a href={`tel:${c.phone}`}>{c.phone}</a> : <span className={s.dim}>Chưa có số điện thoại</span>}
                                    </div>
                                    {c.phone && (
                                        <div className={s.rowBtns}>
                                            <a className={s.btnGhost} href={`tel:${c.phone}`} title="Gọi"><Icon name="phone" size={15} /></a>
                                            <button type="button" className={s.btnGhost} onClick={() => copy(c.phone as string)} title="Sao chép số"><Icon name="copy" size={15} /></button>
                                        </div>
                                    )}
                                </li>
                            ))}
                        </ul>
                    )}
                </section>
            </aside>

            <div className={s.colMain}>
                <section className={s.block}>
                    <div className={s.blockHead}>
                        <h4><Icon name="chat" size={16} />Nhật ký liên hệ phụ huynh <span className={s.count}>{d.logs.length}</span></h4>
                        <button type="button" className={s.btnPrimary} onClick={onLog}><Icon name="plus" size={15} />Ghi liên hệ mới</button>
                    </div>

                    {d.logs.length === 0 ? (
                        <Empty icon="chat" title="Chưa có lần liên hệ nào" text="Ghi lại mỗi lần gọi điện, nhắn tin hoặc gặp phụ huynh để có căn cứ khi cần báo cáo nhà trường." />
                    ) : (
                        <ol className={s.logs}>
                            {d.logs.map((l) => (
                                <li key={l.id}>
                                    <div className={s.logHead}>
                                        <b>{CONTACT_WITH[l.contact_with] ?? l.contact_with}</b>
                                        <span>· {CHANNELS[l.channel] ?? l.channel}</span>
                                        <Badge tone={OUTCOMES[l.outcome]?.tone ?? 'mut'}>{OUTCOMES[l.outcome]?.label ?? l.outcome}</Badge>
                                        <button type="button" className={s.iconBtnSm} onClick={() => remove(l.id)} aria-label="Xóa bản ghi"><Icon name="trash" size={14} /></button>
                                    </div>
                                    {l.topic && <p className={s.logTopic}>{l.topic}</p>}
                                    {l.content && <p>{l.content}</p>}
                                    <small>
                                        {dtvn(l.created_at)} ({ago(l.created_at)})
                                        {l.follow_up_date && <> · Hẹn liên hệ lại: <b>{dvn(l.follow_up_date)}</b></>}
                                    </small>
                                </li>
                            ))}
                        </ol>
                    )}
                </section>
            </div>
        </div>
    );
}