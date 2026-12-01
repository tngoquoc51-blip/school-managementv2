'use client';
import { useEffect, useMemo, useState } from 'react';
import { cApi, errMsg } from './api';
import { useBc } from './ctx';
import { LEVEL, FLAG_LEVEL, num, money } from './format';
import { Avatar, Badge, Bar, Empty, Icon, Seg, useUI } from './ui';
import type { ClassRow } from './types';

type Sort = 'name' | 'score' | 'att' | 'avg' | 'disc' | 'size' | 'risk';

const levelTone = (l: string) => (l === 'bad' ? 'bad' : l === 'warn' ? 'warn' : 'ok');

export default function ClassListTab() {
    const { classes, scope, preset, openClass, openCreate, meta } = useBc();
    const { toast } = useUI();
    const [q, setQ] = useState('');
    const [grade, setGrade] = useState('');
    const [level, setLevel] = useState('');
    const [view, setView] = useState<'cards' | 'table'>('cards');
    const [sort, setSort] = useState<Sort>('name');
    const [flagged, setFlagged] = useState(false);
    const [noHr, setNoHr] = useState(false);

    useEffect(() => { if (preset) { setLevel(String(preset.filters.level || '')); setGrade(String(preset.filters.grade || '')); setFlagged(!!preset.filters.flagged); setNoHr(!!preset.filters.no_homeroom); } }, [preset]);

    const rows = useMemo(() => {
        const k = q.trim().toLowerCase();
        const list = classes.filter((c) => {
            if (k && !`${c.name} ${c.hr_name || ''} ${c.room || ''}`.toLowerCase().includes(k)) return false;
            if (grade && String(c.grade) !== grade) return false;
            if (level && c.level !== level) return false;
            if (flagged && !c.flag) return false;
            if (noHr && c.homeroom_teacher_id) return false;
            return true;
        });
        const key: Record<Sort, (c: ClassRow) => number | string> = {
            name: (c) => `${c.grade}${c.name}`, score: (c) => -(c.score ?? -1), att: (c) => c.att.rate ?? 999, avg: (c) => c.avg ?? 999,
            disc: (c) => -c.disc.points, size: (c) => -c.size, risk: (c) => -c.risk,
        };
        return [...list].sort((a, b) => (key[sort](a) > key[sort](b) ? 1 : key[sort](a) < key[sort](b) ? -1 : 0));
    }, [classes, q, grade, level, flagged, noHr, sort]);

    const counts = useMemo(() => ({ all: classes.length, ok: classes.filter((c) => c.level === 'ok').length, warn: classes.filter((c) => c.level === 'warn').length, bad: classes.filter((c) => c.level === 'bad').length }), [classes]);

    return (
        <div>
            <div className="bc-bar2">
                <div className="bc-search"><Icon n="search" /><input className="bc-input" placeholder="Tìm lớp, giáo viên chủ nhiệm, phòng…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Tìm lớp" /></div>
                <Seg value={grade} label="Khối" onChange={setGrade} options={[{ v: '', label: 'Mọi khối' }, { v: '10', label: '10' }, { v: '11', label: '11' }, { v: '12', label: '12' }]} />
                <Seg value={level} label="Mức cảnh báo" onChange={setLevel} options={[{ v: '', label: 'Tất cả', count: counts.all }, { v: 'bad', label: 'Báo động', count: counts.bad }, { v: 'warn', label: 'Cần lưu ý', count: counts.warn }, { v: 'ok', label: 'Ổn định', count: counts.ok }]} />
                <span style={{ flex: 1 }} />
                <select className="bc-sel" value={sort} onChange={(e) => setSort(e.target.value as Sort)} aria-label="Sắp xếp">
                    <option value="name">Sắp xếp: tên lớp</option><option value="risk">Cần chú ý nhất</option><option value="score">Điểm tổng hợp cao</option><option value="att">Chuyên cần thấp</option><option value="avg">Điểm TB thấp</option><option value="disc">Vi phạm nhiều</option><option value="size">Sĩ số lớn</option>
                </select>
                <Seg value={view} label="Kiểu xem" onChange={(v) => setView(v as 'cards' | 'table')} options={[{ v: 'cards', label: 'Thẻ' }, { v: 'table', label: 'Bảng' }]} />
                <button className="bc-btn" onClick={() => cApi.exportCsv('classes', scope).catch((e) => toast('error', 'Chưa xuất được file', errMsg(e)))}><Icon n="download" /> Xuất Excel</button>
                <button className="bc-btn pri" onClick={openCreate}><Icon n="plus" /> Thêm lớp</button>
            </div>
            <div className="bc-chips">
                <button className={`bc-chipbtn${flagged ? ' on' : ''}`} onClick={() => setFlagged((v) => !v)}>Đang theo dõi đặc biệt</button>
                <button className={`bc-chipbtn${noHr ? ' on' : ''}`} onClick={() => setNoHr((v) => !v)}>Chưa có GVCN</button>
            </div>

            {rows.length === 0 ? <div className="bc-card"><Empty icon="layers" title="Không có lớp nào phù hợp" hint="Thử bỏ bớt bộ lọc hoặc thêm lớp mới." action={<button className="bc-btn" onClick={() => { setQ(''); setGrade(''); setLevel(''); setFlagged(false); setNoHr(false); }}>Xóa bộ lọc</button>} /></div>
                : view === 'cards' ? (
                    <div className="bc-clsgrid">
                        {rows.map((c) => (
                            <article key={c.id} className={`bc-card bc-cls lv-${c.level}`} onClick={() => openClass(c.id)} tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && openClass(c.id)} aria-label={`Lớp ${c.name}`}>
                                <header>
                                    <div><h3>{c.name} {c.status === 'closed' && <span className="bc-chip expired">Đã đóng</span>}</h3><span className="bc-sub">Khối {c.grade}{c.room ? ` · ${c.room}` : ''}</span></div>
                                    <div style={{ display: 'grid', gap: 4, justifyItems: 'end' }}><Badge kind={levelTone(c.level)}>{LEVEL[c.level]}</Badge>{c.flag && <Badge kind={`flag${c.flag.level}`}>{FLAG_LEVEL[c.flag.level]}</Badge>}</div>
                                </header>
                                <div className="bc-tchcard"><Avatar name={c.hr_name || '?'} /><div><b>{c.hr_name || 'Chưa có giáo viên chủ nhiệm'}</b><div className="bc-sub">Giáo viên chủ nhiệm</div></div></div>
                                <div><div className="bc-sub" style={{ marginBottom: 4 }}>Sĩ số {c.size}/{c.capacity} · Nam {c.male} · Nữ {c.female}</div><Bar value={c.fill} tone={c.fill > 100 ? 'bad' : 'pri'} /></div>
                                <div className="mini">
                                    <div><span>Chuyên cần</span><b>{c.att.rate !== null ? `${c.att.rate}%` : '—'}</b></div>
                                    <div><span>Điểm TB</span><b>{num(c.avg, 2)}</b></div>
                                    <div><span>Vi phạm</span><b>{c.disc.points} đ</b></div>
                                    <div><span>Xếp hạng</span><b>{num(c.score, 1)}</b></div>
                                </div>
                                {c.alerts.length > 0 && <div className="bc-alerts">{c.alerts.slice(0, 3).map((a) => <span key={a.code} className={a.level}>{a.text}</span>)}{c.alerts.length > 3 && <span className="info">+{c.alerts.length - 3}</span>}</div>}
                            </article>
                        ))}
                    </div>
                ) : (
                    <div className="bc-card flush"><div className="bc-tablewrap"><table className="bc-table">
                        <thead><tr><th>Lớp</th><th>Giáo viên chủ nhiệm</th><th>Phòng</th><th className="bc-num">Sĩ số</th><th className="bc-num">Chuyên cần</th><th className="bc-num">Điểm TB</th><th className="bc-num">Vi phạm</th><th className="bc-num">Nợ phí</th><th className="bc-num">Xếp hạng</th><th>Mức</th></tr></thead>
                        <tbody>{rows.map((c) => (
                            <tr key={c.id} className="click" onClick={() => openClass(c.id)}>
                                <td><b>{c.name}</b> {c.flag && <span className="bc-chip expiring">Theo dõi</span>}</td>
                                <td>{c.hr_name || <span className="bc-chip miss">Chưa có</span>}</td><td>{c.room || '—'}</td>
                                <td className="bc-num">{c.size}/{c.capacity}</td><td className="bc-num">{c.att.rate !== null ? `${c.att.rate}%` : '—'}</td><td className="bc-num">{num(c.avg, 2)}</td>
                                <td className="bc-num">{c.disc.points}</td><td className="bc-num" title={money(c.debt.amount)}>{c.debt.students} HS</td><td className="bc-num"><b>{num(c.score, 1)}</b></td>
                                <td><Badge kind={levelTone(c.level)}>{LEVEL[c.level]}</Badge></td>
                            </tr>
                        ))}</tbody>
                    </table></div></div>
                )}
            <p className="bc-sub" style={{ marginTop: 10 }}>Ngưỡng cảnh báo: chuyên cần dưới {meta.settings.att_warn}% · điểm TB dưới {meta.settings.avg_warn} · vi phạm trên {meta.settings.disc_warn} điểm (đổi trong tab Cấu hình).</p>
        </div>
    );
}