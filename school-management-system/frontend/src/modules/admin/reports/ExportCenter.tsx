'use client';

import { useState } from 'react';
import { Badge, Btn, Card, Empty, Icon, Skeleton, useConfirm, useToast } from '../settings/ui';
import { errMsg, fmtDT, nf, reportApi, useData } from './api';
import FilterBar from './FilterBar';
import { TabProps } from './Overview';

const TAB_NAME: Record<string, string> = { overview: 'Tổng quan', students: 'Học sinh', academic: 'Học tập', attendance: 'Chuyên cần', finance: 'Tài chính', teachers: 'Giáo viên' };
const DESC: Record<string, string> = {
    students: 'Mã, họ tên, giới tính, ngày sinh, lớp, khóa nhập học',
    grades: 'Điểm TX, giữa kỳ, cuối kỳ và ĐTB từng môn của học sinh',
    attendance: 'Số buổi có mặt, muộn, vắng có phép, vắng không phép',
    debts: 'Hóa đơn còn nợ: phải thu, đã thu, còn nợ, hạn nộp',
};
const ICON: Record<string, string> = { students: 'school', grades: 'award', attendance: 'calendar', debts: 'database' };

export default function ExportCenter({ f, meta, tick, onFilters, setF, go }: TabProps & { onFilters: (tab: string, p: any) => void; setF: (p: any) => void }) {
    const toast = useToast(); const confirm = useConfirm();
    const [n, setN] = useState(0);
    const [busy, setBusy] = useState('');
    const types = useData(() => reportApi.exportTypes(), [tick]);
    const saved = useData(() => reportApi.saved(), [tick, n]);
    const logs = useData(() => reportApi.exportLogs(), [tick, n]);

    const dl = async (t: string) => {
        setBusy(t);
        try { await reportApi.download(t, f); toast('ok', 'Đã tạo file CSV', 'Mở bằng Excel (hỗ trợ tiếng Việt)'); setN((x) => x + 1); }
        catch (e) { toast('err', 'Không xuất được', errMsg(e)); } finally { setBusy(''); }
    };
    const del = async (s: any) => {
        if (!(await confirm({ title: `Xóa bộ lọc “${s.name}”?`, danger: true, okText: 'Xóa' }))) return;
        try { await reportApi.deleteSaved(s.id); setN((x) => x + 1); toast('ok', 'Đã xóa'); } catch (e) { toast('err', 'Lỗi', errMsg(e)); }
    };

    return (
        <>
            <FilterBar f={f} set={setF} meta={meta} show={['year', 'semester', 'grade', 'class_id', 'from', 'to']} onRefresh={() => setN((x) => x + 1)} />

            <Card icon="download" title="Xuất báo cáo" desc="Mỗi báo cáo áp dụng bộ lọc ở trên. File CSV mở được bằng Excel / Google Sheets.">
                {!types.data ? <Skeleton rows={1} /> : (
                    <div className="rp-grid3">
                        {types.data.map((t: any) => (
                            <div key={t.id} className="st-toggle-row" style={{ alignItems: 'flex-start', flexDirection: 'column', gap: 12 }}>
                                <div style={{ display: 'flex', gap: 12 }}>
                                    <span className="st-nitem" style={{ pointerEvents: 'none', width: 'auto', padding: 0 }}><span className="ic" style={{ width: 40, height: 40, borderRadius: 14, display: 'grid', placeItems: 'center', background: 'color-mix(in srgb,var(--st-primary) 12%,transparent)', color: 'var(--st-primary)' }}><Icon name={ICON[t.id] || 'file'} /></span></span>
                                    <div><b>{t.name}</b><small style={{ display: 'block' }}>{DESC[t.id]}</small></div>
                                </div>
                                <Btn kind="pri" icon="download" busy={busy === t.id} onClick={() => dl(t.id)}>Tải CSV</Btn>
                            </div>))}
                    </div>
                )}
            </Card>

            <div className="rp-grid2">
                <Card icon="star" title="Bộ lọc đã lưu" desc="Bấm để mở lại báo cáo với đúng bộ lọc" flush>
                    {!saved.data ? <div style={{ padding: 20 }}><Skeleton rows={1} /></div> : saved.data.length === 0 ? <Empty icon="star" text="Chưa lưu bộ lọc nào. Ở mỗi tab báo cáo, bấm “Lưu bộ lọc”." /> : (
                        <div className="st-tw"><table className="st-table"><tbody>{saved.data.map((s: any) => (
                            <tr key={s.id}><td><b>{s.name}</b><div className="rp-note">Báo cáo {TAB_NAME[s.report_type] || s.report_type} · {fmtDT(s.created_at)}</div></td>
                                <td className="act"><Btn className="sm" onClick={() => onFilters(s.report_type, s.params)}>Mở</Btn> <Btn className="sm ghost dng" icon="trash" onClick={() => del(s)} /></td></tr>))}</tbody></table></div>
                    )}
                </Card>

                <Card icon="file" title="Lịch sử xuất báo cáo" desc="30 lần xuất gần nhất" flush>
                    {!logs.data ? <div style={{ padding: 20 }}><Skeleton rows={1} /></div> : logs.data.length === 0 ? <Empty text="Chưa có lần xuất nào" /> : (
                        <div className="st-tw"><table className="st-table">
                            <thead><tr><th>Thời gian</th><th>Báo cáo</th><th>Người xuất</th><th>Số dòng</th></tr></thead>
                            <tbody>{logs.data.map((l: any) => (<tr key={l.id}><td>{fmtDT(l.created_at)}</td><td>{l.type_name}</td><td>{l.user_name || '—'}</td><td><Badge>{nf(l.row_count)}</Badge></td></tr>))}</tbody></table></div>
                    )}
                </Card>
            </div>
        </>
    );
}