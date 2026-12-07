'use client';

import { useState } from 'react';
import s from '../bgh.module.css';
import { bghApi, errorMessage } from '../api';
import PrintReport from '../components/PrintReport';
import type { ReportData } from '../components/PrintReport';
import { SnapshotDialog } from '../components/Dialogs';
import { ExportBtn, Loading, useLoad } from '../components/common';
import { useBgh } from '../ctx';
import { ACTION_LABEL, fmtDT, SEM_LABEL } from '../format';
import { Card, Chip, Empty, Icon, useAsync, useToast } from '../ui';

const EXPORTS = [
    ['classes', 'Kết quả các lớp', 'Hạng, ĐTB, học lực, hạnh kiểm, học phí từng lớp'], ['students', 'Danh sách học sinh', 'ĐTB, học lực, hạnh kiểm, công nợ từng em'],
    ['teachers', 'Giáo viên bộ môn', 'ĐTB môn dạy, tỷ lệ giỏi/yếu, tiết/tuần'], ['conduct', 'Hạnh kiểm theo lớp', 'Tốt / Khá / Đạt / Chưa đạt từng lớp'],
    ['finance', 'Học sinh còn nợ', 'Phải thu, đã thu, còn nợ, quá hạn'], ['alerts', 'Danh sách cảnh báo', 'Cảnh báo học lực, hạnh kiểm, học phí'],
] as const;

export default function ReportsTab() {
    const c = useBgh(); const toast = useToast(); const [dlg, setDlg] = useState(false); const [view, setView] = useState<{ title: string; data: ReportData; year: string; sem: number } | null>(null);
    const snaps = useLoad(() => bghApi.snapshots(), []); const logs = useLoad(() => bghApi.logs(), []);
    const prep = useAsync<true>(); const year = c.lk.years.find((y) => y.id === c.yearId)?.label ?? '';
    const live = async () => {
        await prep.run(async () => {
            const [overview, classes, teachers, finance, conduct] = await Promise.all([bghApi.overview(c.scope), bghApi.classes(c.scope), bghApi.teachers(c.scope), bghApi.finance(c.scope), bghApi.conduct(c.scope)]);
            setView({ title: 'Báo cáo tổng hợp tình hình nhà trường', data: { overview, classes, teachers, finance, conduct }, year, sem: c.semester });
            return true as const;
        });
    };
    const open = async (id: number) => {
        try { const r = await bghApi.snapshot(id); setView({ title: r.title, data: r.payload, year: r.year, sem: r.semester }); } catch (e) { toast('err', errorMessage(e)); }
    };
    const del = async (id: number) => { if (!window.confirm('Xoá báo cáo đã chốt này?')) return; try { const r = await bghApi.delSnapshot(id); toast('ok', r.message); snaps.load(); logs.load(); } catch (e) { toast('err', errorMessage(e)); } };
    return (
        <div className={s.stack}>
            <Card title="Báo cáo hiện tại" sub={`${SEM_LABEL[c.semester]} · năm học ${year} — lấy trực tiếp từ dữ liệu đang có`} right={<>
                <button className={s.btn} onClick={live} disabled={prep.loading}><Icon name="print" size={16} />{prep.loading ? 'Đang tạo…' : 'Xem & in báo cáo'}</button>
                {c.me.can_admin && <button className={`${s.btn} ${s.primary}`} onClick={() => setDlg(true)}><Icon name="file" size={16} />Chốt báo cáo</button>}</>}>
                {prep.error && <div className={s.errLine}><Icon name="alert" size={16} />{prep.error}</div>}
                <div className={s.printGrid}>{EXPORTS.map(([t, h, d]) => <div className={s.printCard} key={t}><span className={s.printIcon}><Icon name="download" /></span><h3>{h}</h3><p>{d}</p><ExportBtn type={t} label="Tải CSV" /></div>)}</div>
            </Card>
            <Card title="Báo cáo đã chốt" sub="Ảnh chụp số liệu tại thời điểm chốt — không đổi dù dữ liệu sau này thay đổi" flush>
                <Loading a={snaps} h={120}>
                    {!snaps.data?.length ? <Empty icon="file" title="Chưa có báo cáo nào được chốt" hint="Bấm “Chốt báo cáo” để lưu số liệu hiện tại (ví dụ cuối học kỳ)." /> : snaps.data.map((x) => (
                        <div key={x.id} className={s.snapRow}>
                            <div><b>{x.title}</b><span className={s.sub}>{x.year} · {SEM_LABEL[x.semester]} · {fmtDT(x.created_at)} · {x.created_by}{x.note ? ` · ${x.note}` : ''}</span></div>
                            <div className={s.btnRow}><button className={s.btnSm} onClick={() => open(x.id)}><Icon name="eye" size={12} /> Xem / in</button>{c.me.can_admin && <button className={`${s.btnSm} ${s.btnDanger}`} onClick={() => del(x.id)}>Xoá</button>}</div>
                        </div>))}
                </Loading>
            </Card>
            <Card title="Nhật ký thao tác" sub="Theo dõi, thông báo, chốt báo cáo" flush>
                <Loading a={logs} h={120}>
                    <div className={s.tableWrap} style={{ border: 0 }}><table className={s.table}><thead><tr><th>Thời gian</th><th>Người thực hiện</th><th>Thao tác</th><th>Chi tiết</th></tr></thead><tbody>
                    {logs.data?.map((l) => <tr key={l.id}><td>{fmtDT(l.created_at)}</td><td>{l.actor}</td><td><Chip tone="info">{ACTION_LABEL[l.action] ?? l.action}</Chip></td><td>{l.detail}</td></tr>)}
                    {!logs.data?.length && <tr><td colSpan={4} className={s.muted}>Chưa có thao tác nào.</td></tr>}</tbody></table></div>
                </Loading>
            </Card>
            {dlg && <SnapshotDialog onClose={() => setDlg(false)} onDone={() => { snaps.load(); logs.load(); }} />}
            {view && <PrintReport title={view.title} data={view.data} yearLabel={view.year} semester={view.sem} onClose={() => setView(null)} />}
        </div>
    );
}