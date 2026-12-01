'use client';

import { useCallback, useEffect, useState } from 'react';
import '../../admin/settings/settings.css';
import '../../admin/reports/reports.css';
import './grades.css';
import { Btn, ConfirmProvider, Icon, Skeleton, ToastProvider, useToast } from '../../admin/settings/ui';
import { Ctx, errMsg, gcApi, semLabel } from './api';
import Overview from './Overview';
import ClassBook from './ClassBook';
import SubjectEntry from './SubjectEntry';
import Students from './Students';
import Ranking from './Ranking';
import Progress from './Progress';
import Windows from './Windows';
import Quality from './Quality';
import History from './History';

const TABS = [
    { id: 'overview', label: 'Tổng quan', icon: 'dashboard', desc: 'Toàn trường: tiến độ nhập điểm, học lực, cảnh báo cần xử lý' },
    { id: 'book', label: 'Bảng điểm lớp', icon: 'clipboard', desc: 'Ma trận học sinh × môn của từng lớp, xếp loại và xuất file' },
    { id: 'entry', label: 'Nhập điểm', icon: 'edit', desc: 'Nhập / sửa điểm TX, GK, CK theo môn — TBM tự tính, có lịch sử' },
    { id: 'students', label: 'Hồ sơ học lực', icon: 'user', desc: 'Tra cứu từng học sinh: điểm các kỳ, xu hướng, so sánh với lớp' },
    { id: 'ranking', label: 'Xếp hạng & học lực', icon: 'award', desc: 'Xếp hạng theo lớp / khối / trường, danh sách cần hỗ trợ' },
    { id: 'progress', label: 'Tiến độ nhập điểm', icon: 'send', desc: 'Giáo viên nào còn thiếu điểm, gửi nhắc nhập điểm' },
    { id: 'windows', label: 'Khóa / mở điểm', icon: 'lock', desc: 'Mở cổng nhập điểm, đặt hạn, cấp ngoại lệ theo lớp' },
    { id: 'quality', label: 'Kiểm tra dữ liệu', icon: 'shield', desc: 'Phát hiện điểm sai, thiếu, trùng bảng điểm giữa các học sinh' },
    { id: 'history', label: 'Nhật ký & yêu cầu', icon: 'file', desc: 'Lịch sử sửa điểm, yêu cầu sửa điểm chờ duyệt, cài đặt xếp loại' },
] as const;

function Inner() {
    const toast = useToast();
    const [tab, setTab] = useState<string>('overview');
    const [focus, setFocus] = useState<any>(null);
    const [ctx, setCtx] = useState<Ctx>({ semester: -1 });
    const [meta, setMeta] = useState<any>(null);
    const [err, setErr] = useState<string | null>(null);
    const [tick, setTick] = useState(0);

    const load = useCallback((c: Ctx) => gcApi.meta(c.semester < 0 ? { ...c, semester: undefined as any } : c).then((m) => {
        setMeta(m); setErr(null);
        setCtx((p) => ({ ...p, year_id: m.ctx.year_id, semester: p.semester < 0 ? m.ctx.sem : p.semester }));
    }).catch((e) => setErr(errMsg(e))), []);

    useEffect(() => {
        const read = () => { const h = window.location.hash.replace('#', ''); if (TABS.some((t) => t.id === h)) setTab(h); };
        read(); window.addEventListener('hashchange', read);
        load(ctx);
        return () => window.removeEventListener('hashchange', read);
    }, []); // eslint-disable-line

    const go = (id: string, extra?: any) => {
        if (extra?.class_id) setCtx((p) => ({ ...p, class_id: extra.class_id }));
        setFocus(extra ? { ...extra, n: Date.now() } : null); setTab(id); history.replaceState(null, '', `#${id}`); window.scrollTo({ top: 0, behavior: 'smooth' });
    };
    const refresh = () => { setTick((x) => x + 1); load(ctx); };
    const changeYear = (y: number) => { const c = { ...ctx, year_id: y, class_id: undefined }; setCtx(c); load(c); setTick((x) => x + 1); };
    const changeSem = (s: number) => { const c = { ...ctx, semester: s }; setCtx(c); load(c); setTick((x) => x + 1); };
    const cur = TABS.find((t) => t.id === tab) || TABS[0];
    const ready = meta && ctx.semester >= 0;
    const p = { meta, ctx, tick, refresh, go, focus, toast };
    const activeClasses = (meta?.classes || []).filter((c: any) => c.students > 0);
    const classesByGrade = activeClasses.reduce((a: any, c: any) => { (a[c.grade] ||= []).push(c); return a; }, {});

    return (
        <div className="st-root gc-root">
            {err && <div className="st-alert bad"><Icon name="alert" /><div><b>Không tải được dữ liệu.</b> {err}<br />Kiểm tra: đã chạy file SQL <code>grade_center_module.sql</code>; đã thêm route <code>v1/academic/grade-center</code> vào <code>routes/api.php</code>; chạy <code>php artisan optimize:clear</code>.</div></div>}
            {!ready && !err && <Skeleton rows={3} />}

            {ready && (
                <>
                    <div className="gc-hero rp-noprint">
                        <div className="grow">
                            <h2>Quản lý điểm toàn trường</h2>
                            <p>{activeClasses.length} lớp · {meta.classes.reduce((a: number, c: any) => a + c.students, 0)} học sinh · năm học {meta.ctx.year}. {cur.desc}.</p>
                        </div>
                        <div className="act">
                            <Btn icon="refresh" onClick={() => { refresh(); toast('ok', 'Đã làm mới dữ liệu'); }}>Làm mới</Btn>
                            <Btn icon="download" onClick={() => gcApi.download(ctx, { type: 'ranking' }, `xep-hang-${semLabel(ctx.semester)}.csv`).catch((e) => toast('err', 'Không xuất được', errMsg(e)))}>Xuất xếp hạng</Btn>
                        </div>
                    </div>

                    <div className="gc-ctx rp-noprint">
                        <label>Năm học<select className="st-in" value={ctx.year_id} onChange={(e) => changeYear(+e.target.value)}>{meta.years.map((y: any) => <option key={y.id} value={y.id}>{y.label}{y.current ? ' (hiện tại)' : ''}</option>)}</select></label>
                        <label>Học kỳ<select className="st-in" value={ctx.semester} onChange={(e) => changeSem(+e.target.value)}><option value={1}>Học kỳ 1</option><option value={2}>Học kỳ 2</option><option value={0}>Cả năm</option></select></label>
                        <label>Lớp<select className="st-in" value={ctx.class_id || ''} onChange={(e) => setCtx({ ...ctx, class_id: e.target.value ? +e.target.value : undefined })}>
                            <option value="">— Chọn lớp —</option>
                            {Object.keys(classesByGrade).map((g) => <optgroup key={g} label={`Khối ${g}`}>{classesByGrade[g].map((c: any) => <option key={c.id} value={c.id}>{c.name} · {c.students} HS{c.homeroom ? ` · ${c.homeroom}` : ''}</option>)}</optgroup>)}
                        </select></label>
                        <span className="sp" />
                        {ctx.semester > 0 && <span className={`gc-lock ${meta.window.open ? 'open' : 'closed'}`}><Icon name={meta.window.open ? 'check' : 'lock'} size={14} />{meta.window.open ? `Cổng nhập điểm HK${ctx.semester} đang mở` : `Cổng nhập điểm HK${ctx.semester} đang khóa`}</span>}
                    </div>

                    <div className="st-tabs" role="tablist">
                        {TABS.map((x) => <button key={x.id} role="tab" className={`st-tab ${tab === x.id ? 'on' : ''}`} onClick={() => go(x.id)}><span className="ic"><Icon name={x.icon} size={14} /></span>{x.label}</button>)}
                    </div>

                    <main className="st-main"><div className="st-body">
                        {(() => {
                            const k = `${tick}-${ctx.year_id}-${ctx.semester}`;
                            switch (tab) {
                                case 'book': return <ClassBook key={`b${k}-${ctx.class_id}`} {...p} />;
                                case 'entry': return <SubjectEntry key={`e${k}-${ctx.class_id}`} {...p} />;
                                case 'students': return <Students key={`s${k}`} {...p} />;
                                case 'ranking': return <Ranking key={`r${k}`} {...p} />;
                                case 'progress': return <Progress key={`p${k}`} {...p} />;
                                case 'windows': return <Windows key={`w${k}`} {...p} />;
                                case 'quality': return <Quality key={`q${k}`} {...p} />;
                                case 'history': return <History key={`h${k}`} {...p} />;
                                default: return <Overview key={`o${k}`} {...p} />;
                            }
                        })()}
                    </div></main>
                </>
            )}
        </div>
    );
}

export default function GradesPage() {
    return <ToastProvider><ConfirmProvider><Inner /></ConfirmProvider></ToastProvider>;
}