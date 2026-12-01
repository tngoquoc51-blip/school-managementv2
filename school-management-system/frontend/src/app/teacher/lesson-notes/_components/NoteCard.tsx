'use client';

import { NoteRow } from '../_lib/types';
import { cx, fmtDate, ago, Icon, Ring, StatusBadge, subjHue } from './ui';

interface Props {
    n: NoteRow; onOpen: () => void; view?: 'grid' | 'table'; selected?: boolean;
    onStar?: () => void; onClone?: () => void; onDelete?: () => void; onRestore?: () => void; onForce?: () => void; showOwner?: boolean;
}

export default function NoteCard({ n, onOpen, view = 'grid', onStar, onClone, onDelete, onRestore, onForce, showOwner }: Props) {
    const hue = subjHue(n.subject);
    const tools = (
        <span className="gn-card-tools" onClick={(e) => e.stopPropagation()}>
            {onStar && <button className={cx('gn-ic-btn', n.is_starred && 'star')} onClick={onStar} title={n.is_starred ? 'Bỏ gắn sao' : 'Gắn sao'}><Icon n="star" s={16} fill={n.is_starred} /></button>}
            {onClone && <button className="gn-ic-btn" onClick={onClone} title="Nhân bản"><Icon n="copy" s={16} /></button>}
            {onDelete && <button className="gn-ic-btn del" onClick={onDelete} title="Chuyển vào thùng rác"><Icon n="trash" s={16} /></button>}
            {onRestore && <button className="gn-ic-btn" onClick={onRestore} title="Khôi phục"><Icon n="undo" s={16} /></button>}
            {onForce && <button className="gn-ic-btn del" onClick={onForce} title="Xóa vĩnh viễn"><Icon n="trash" s={16} /></button>}
        </span>
    );
    if (view === 'table') {
        return (
            <tr className="gn-tr" onClick={onOpen} tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && onOpen()}>
                <td><span className="gn-chip" style={{ ['--h' as string]: hue }}>{n.subject}</span></td>
                <td className="t"><b>{n.title}</b>{n.unit_name && <em>{n.unit_name}</em>}{showOwner && n.owner_name && <em>GV: {n.owner_name}</em>}</td>
                <td>K{n.grade}</td><td>Tuần {n.week_no}</td><td><StatusBadge s={n.status} /></td>
                <td><Ring value={n.completeness} size={34} stroke={4} label={false} /> {n.completeness}%</td>
                <td>{ago(n.updated_at)}</td><td>{tools}</td>
            </tr>
        );
    }
    return (
        <article className={cx('gn-card', n.deleted_at && 'trashed')} onClick={onOpen} tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && onOpen()} style={{ ['--h' as string]: hue }}>
            <div className="gn-card-top">
                <span className="gn-chip">{n.subject} · K{n.grade}</span>
                <StatusBadge s={n.status} />
            </div>
            <h4>{n.title}</h4>
            <p className="gn-card-sub">{n.unit_name || `Tuần ${n.week_no} · Học kỳ ${n.semester}`}{showOwner && n.owner_name ? ` · ${n.owner_name}` : ''}</p>
            <div className="gn-card-meta">
                <span><Icon n="calendar" s={14} />Tuần {n.week_no}</span>
                <span><Icon n="list" s={14} />{n.act_count} hoạt động</span>
                {n.file_count > 0 && <span><Icon n="file" s={14} />{n.file_count}</span>}
                {n.class_count > 0 && <span><Icon n="school" s={14} />{n.class_count} lớp</span>}
            </div>
            {n.status === 'returned' && n.review_note && <p className="gn-card-warn"><Icon n="alert" s={14} />{n.review_note}</p>}
            <div className="gn-card-foot">
                <Ring value={n.completeness} size={38} stroke={4} />
                <span className="gn-mu">{n.is_taught ? `Đã dạy ${fmtDate(n.taught_at)}` : n.planned_date ? `Dự kiến ${fmtDate(n.planned_date)}` : `Sửa ${ago(n.updated_at)}`}</span>
                {tools}
            </div>
        </article>
    );
}