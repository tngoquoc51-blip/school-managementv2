'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import s from '../notices.module.css';
import { errText, nApi } from '../api';
import { Avatar, Empty, Icon, Spinner, type IconName } from '../../students/ui';
import type { AlertRow, Draft } from '../types';

interface Props {
    rev: number;
    onCompose: (a: AlertRow) => void;
    onOpenNotice: (id: number) => void;
    onCount: (n: number) => void;
}

const ICONS: IconName[] = ['leave', 'calendar', 'trend', 'phone', 'check', 'alert', 'flag'];
const iconOf = (n: string): IconName => (ICONS.includes(n as IconName) ? (n as IconName) : 'bell');

export type { Draft };

export default function AlertsTab({ rev, onCompose, onOpenNotice, onCount }: Props) {
    const [rows, setRows] = useState<AlertRow[] | null>(null);
    const [error, setError] = useState('');
    const [tick, setTick] = useState(0);

    useEffect(() => {
        let live = true;
        nApi.alerts()
            .then((r) => { if (live) { setRows(r.data); setError(''); onCount(r.data.length); } })
            .catch((e) => { if (live) setError(errText(e)); });
        return () => { live = false; };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [rev, tick]);

    if (error && !rows) {
        return (
            <div className={s.errBox}>
                <Icon name="alert" size={26} />
                <b>Không tải được danh sách việc cần xử lý</b>
                <p>{error}</p>
                <button type="button" className={s.btnPrimary} onClick={() => setTick((v) => v + 1)}>Thử lại</button>
            </div>
        );
    }
    if (!rows) return <Spinner label="Đang phân tích dữ liệu lớp…" />;
    if (!rows.length) {
        return (
            <div className={s.listBox}>
                <Empty icon="check" title="Không có việc nào cần xử lý" text="Chuyên cần, học lực, đơn nghỉ và xác nhận thông báo của lớp đều ổn. Hệ thống sẽ tự cảnh báo khi có việc mới." />
            </div>
        );
    }

    return (
        <div className={s.alerts}>
            {rows.map((a) => (
                <article key={a.key} className={`${s.alert} ${s['a_' + a.tone]}`}>
                    <span className={s.alertIcon}><Icon name={iconOf(a.icon)} size={22} /></span>
                    <div className={s.alertBody}>
                        <h4>{a.title}</h4>
                        <p>{a.text}</p>
                        {a.students.length > 0 && (
                            <div className={s.faces}>
                                {a.students.slice(0, 7).map((st) => <span key={st.id} title={st.full_name}><Avatar name={st.full_name} gender={null} size={30} /></span>)}
                                {a.students.length > 7 && <em>+{a.students.length - 7}</em>}
                                <small>{a.students.slice(0, 3).map((x) => x.full_name).join(', ')}{a.students.length > 3 ? '…' : ''}</small>
                            </div>
                        )}
                    </div>
                    <div className={s.alertActs}>
                        {a.compose && <button type="button" className={s.btnPrimary} onClick={() => onCompose(a)}><Icon name="send" size={15} />Soạn thông báo</button>}
                        {a.notice_id && <button type="button" className={s.btnPrimary} onClick={() => onOpenNotice(a.notice_id as number)}><Icon name="eye" size={15} />Xem và nhắc</button>}
                        {a.href && <Link href={a.href} className={s.btnGhost}>{a.href_label || 'Mở'}<Icon name="chevR" size={15} /></Link>}
                    </div>
                </article>
            ))}
        </div>
    );
}