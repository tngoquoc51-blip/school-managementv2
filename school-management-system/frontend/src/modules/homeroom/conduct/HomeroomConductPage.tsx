'use client';

import { useEffect, useState } from 'react';
import '../../admin/settings/settings.css';
import '../../admin/reports/reports.css';
import './conduct.css';
import { Badge, Btn, ConfirmProvider, Icon, Skeleton, ToastProvider, useToast } from '../../admin/settings/ui';
import { errMsg, hcApi, STATUS, Ctx } from './api';
import Overview from './Overview';
import Evaluate from './Evaluate';
import Notes from './Notes';
import Rewards from './Rewards';
import Templates from './Templates';
import Approval from './Approval';

const TABS = [
    { id: 'overview', label: 'Tổng quan', icon: 'dashboard', desc: 'Tình hình hạnh kiểm của lớp, học sinh cần quan tâm' },
    { id: 'evaluate', label: 'Đánh giá hạnh kiểm', icon: 'award', desc: 'Xếp loại và nhận xét từng học sinh, có gợi ý tự động từ dữ liệu thật' },
    { id: 'notes', label: 'Sổ theo dõi', icon: 'clipboard', desc: 'Ghi nhận hằng ngày: khen ngợi, nhắc nhở, vi phạm, liên hệ phụ huynh' },
    { id: 'rewards', label: 'Khen thưởng & kỷ luật', icon: 'star', desc: 'Đề xuất khen thưởng, nhắc nhở, kỷ luật gửi Ban giám hiệu' },
    { id: 'templates', label: 'Mẫu nhận xét', icon: 'file', desc: 'Thư viện câu nhận xét dùng nhanh' },
    { id: 'approval', label: 'Chốt & duyệt', icon: 'send', desc: 'Nộp kết quả học kỳ, Ban giám hiệu duyệt và ghi vào sổ hạnh kiểm' },
] as const;

function Inner() {
    const toast = useToast();
    const [tab, setTab] = useState('overview');
    const [focus, setFocus] = useState<any>(null);
    const [meta, setMeta] = useState<any>(null);
    const [err, setErr] = useState<string | null>(null);
    const [ctx, setCtx] = useState<Ctx>({});
    const [tick, setTick] = useState(0);
    const [theme, setTheme] = useState<'light' | 'dark'>('light');

    const load = (p: any = {}) => hcApi.meta(p).then((m) => {
        setMeta(m); setErr(null);
        setCtx((c) => {
            const keep = c.class_id && m.classes.some((x: any) => String(x.id) === c.class_id);
            const first = (m.classes.find((x: any) => m.my_class_ids.includes(x.id)) || m.classes[0])?.id;
            return { year: String(m.year), semester: String(m.semester), class_id: keep ? c.class_id : first ? String(first) : '' };
        });
    }).catch((e) => setErr(errMsg(e)));

    useEffect(() => {
        const read = () => { const h = window.location.hash.replace('#', ''); if (TABS.some((t) => t.id === h)) setTab(h); };
        read(); window.addEventListener('hashchange', read);
        try { if (localStorage.getItem('st-theme') === 'dark') setTheme('dark'); } catch {}
        load();
        return () => window.removeEventListener('hashchange', read);
    }, []); // eslint-disable-line

    const go = (id: string, extra?: any) => { if (extra?.class_id) setCtx((c) => ({ ...c, class_id: String(extra.class_id) })); setFocus(extra ? { ...extra, n: Date.now() } : null); setTab(id); history.replaceState(null, '', `#${id}`); window.scrollTo({ top: 0, behavior: 'smooth' }); };
    const refresh = () => { setTick((x) => x + 1); load({ year: ctx.year, semester: ctx.semester }); };
    const cur = TABS.find((t) => t.id === tab) || TABS[0];
    const cls = meta?.classes.find((c: any) => String(c.id) === ctx.class_id);
    const pct = cls && cls.students ? Math.round((cls.reviewed / cls.students) * 100) : 0;
    const st = cls ? STATUS[cls.status] || STATUS.open : STATUS.open;

    return (
        <div className="st-root" data-theme={theme}>
            <div className="st-top">
                <div className="st-head" style={{ padding: 0 }}><div><div className="st-crumb">Chủ nhiệm › Nhận xét & hạnh kiểm</div><h1>Nhận xét & hạnh kiểm</h1><p>{cur.desc}</p></div></div>
                <button className="st-btn rp-noprint" onClick={() => { const t = theme === 'dark' ? 'light' : 'dark'; setTheme(t); try { localStorage.setItem('st-theme', t); } catch {} }}>
                    <Icon name={theme === 'dark' ? 'sun' : 'moon'} size={16} />{theme === 'dark' ? 'Sáng' : 'Tối'}</button>
            </div>

            {err && <div className="st-alert bad"><Icon name="alert" /><div><b>Không tải được dữ liệu.</b> {err}<br />Chạy <code>php artisan optimize:clear</code> rồi <code>php artisan route:list --path=homeroom/conduct</code> để kiểm tra route; kiểm tra đã chạy file SQL <code>homeroom_conduct_module.sql</code>.</div></div>}
            {!meta && !err && <Skeleton rows={3} />}

            {meta && (
                <>
                    <div className="hc-hero rp-noprint">
                        <div className="grow">
                            <h2>{cls ? `Lớp ${cls.name}` : 'Chưa có lớp chủ nhiệm'} {cls && <Badge kind={st[1] as any}>{st[0]}</Badge>}</h2>
                            <p>{cls ? `GVCN: ${cls.homeroom || '—'} · ${cls.students} học sinh · đã xếp loại ${cls.reviewed}/${cls.students}` : 'Tài khoản chưa được phân công chủ nhiệm lớp nào trong năm học này.'}</p>
                            {cls && <div className="hc-prog"><i style={{ width: `${pct}%` }} /></div>}
                        </div>
                        {meta.classes.length > 1 && (
                            <select value={ctx.class_id || ''} onChange={(e) => setCtx((c) => ({ ...c, class_id: e.target.value }))}>
                                {meta.classes.map((c: any) => <option key={c.id} value={c.id}>Lớp {c.name}{c.homeroom ? ` — ${c.homeroom}` : ''}</option>)}
                            </select>
                        )}
                        <select value={ctx.year || ''} onChange={(e) => { const y = e.target.value; setCtx((c) => ({ ...c, year: y })); load({ year: y, semester: ctx.semester }); }}>
                            {meta.years.map((y: any) => <option key={y.id} value={y.id}>{y.label}{y.is_current ? ' (hiện hành)' : ''}</option>)}
                        </select>
                        <select value={ctx.semester || '1'} onChange={(e) => { const s = e.target.value; setCtx((c) => ({ ...c, semester: s })); load({ year: ctx.year, semester: s }); }}><option value="1">Học kỳ 1</option><option value="2">Học kỳ 2</option></select>
                        <Btn icon="refresh" onClick={() => { refresh(); toast('ok', 'Đã làm mới dữ liệu'); }}>Làm mới</Btn>
                        {cls && <Btn icon="download" onClick={() => hcApi.download(ctx, `hanh-kiem-${cls.name}-hk${ctx.semester}.csv`).catch((e) => toast('err', 'Không xuất được', errMsg(e)))}>Xuất CSV</Btn>}
                    </div>

                    <div className="st-tabs" role="tablist">
                        {TABS.map((x) => <button key={x.id} role="tab" className={`st-tab ${tab === x.id ? 'on' : ''}`} onClick={() => go(x.id)}><span className="ic"><Icon name={x.icon} size={14} /></span>{x.label}</button>)}
                    </div>

                    <main className="st-main"><div className="st-body">
                        {!cls && tab !== 'templates' ? <div className="st-alert bad"><Icon name="alert" /> Không có lớp để hiển thị. Nhờ giáo vụ phân công giáo viên chủ nhiệm trong mục Lớp học.</div> : (() => {
                            const p = { ctx, meta, cls, tick, refresh, go, focus };
                            switch (tab) {
                                case 'evaluate': return <Evaluate key={`e${ctx.class_id}${ctx.semester}${ctx.year}`} {...p} />;
                                case 'notes': return <Notes key={`n${ctx.class_id}${ctx.year}`} {...p} />;
                                case 'rewards': return <Rewards key={`r${ctx.class_id}${ctx.year}${ctx.semester}`} {...p} />;
                                case 'templates': return <Templates {...p} />;
                                case 'approval': return <Approval key={`a${ctx.class_id}${ctx.semester}${ctx.year}`} {...p} />;
                                default: return <Overview key={`o${ctx.class_id}${ctx.semester}${ctx.year}`} {...p} />;
                            }
                        })()}
                    </div></main>
                </>
            )}
        </div>
    );
}

export default function HomeroomConductPage() {
    return <ToastProvider><ConfirmProvider><Inner /></ConfirmProvider></ToastProvider>;
}