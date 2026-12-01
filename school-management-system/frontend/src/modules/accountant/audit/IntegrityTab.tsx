'use client';
import { useEffect, useState } from 'react';
import { auditService, errMsg } from './auditService';
import { ago, fmtDT } from './constants';
import { Badge, Icon, SkelRows, useUI } from './ui';
import type { TabProps } from './types';

const V = {
    ok: { t: 'Toàn vẹn', d: 'Chuỗi hash liền mạch, không phát hiện dòng nhật ký bị sửa hoặc chèn.', i: 'shield' },
    warning: { t: 'Có khoảng trống', d: 'Chuỗi hash không đứt nhưng thiếu một số mã dòng – cần đối chiếu việc xóa/lưu trữ.', i: 'alert' },
    fail: { t: 'Phát hiện đứt chuỗi', d: 'Có dòng nhật ký bị sửa, chèn hoặc xóa. Cần báo ngay cho quản trị hệ thống.', i: 'alert' },
} as const;

export default function IntegrityTab({ tick, refresh }: TabProps) {
    const { toast, confirm } = useUI();
    const [d, setD] = useState<any>(null);
    const [run, setRun] = useState<any>(null);
    const [busy, setBusy] = useState(false);
    useEffect(() => { setD(null); auditService.integrity().then(setD).catch((e) => toast('error', 'Không tải được dữ liệu', errMsg(e))); }, [tick]);

    const verify = async () => {
        if (!(await confirm({ title: 'Chạy kiểm tra toàn vẹn?', text: 'Hệ thống quét toàn bộ chuỗi nhật ký. Lần chạy sẽ được lưu lại kèm tên người thực hiện.', okLabel: 'Chạy kiểm tra' }))) return;
        setBusy(true);
        try { const r = await auditService.verify(); setRun(r); toast(r.result === 'ok' ? 'success' : r.result === 'warning' ? 'warn' : 'error', `Kết quả: ${V[r.result as keyof typeof V].t}`, `${r.scanned} dòng · ${r.broken} đứt chuỗi · ${r.gaps} khoảng trống`); refresh(); }
        catch (e) { toast('error', 'Không chạy được kiểm tra', errMsg(e)); } finally { setBusy(false); }
    };
    if (!d) return <SkelRows n={6} />;
    const last = run ?? (d.runs[0] ? { ...d.runs[0], issues: d.runs[0].detail ?? [] } : null);
    const v = last ? V[last.result as keyof typeof V] : null;
    const st = d.stats;

    return (
        <div className="au-stack">
            {v && last ? (
                <div className={`au-verdict ${last.result}`}>
                    <Icon n={v.i} className="" />
                    <div style={{ flex: 1 }}><h3 style={{ fontSize: 18 }}>{v.t}</h3><p style={{ marginTop: 4 }}>{v.d}</p>
                        <p style={{ marginTop: 6, fontSize: 12.5, opacity: .8 }}>Lần kiểm tra gần nhất: {fmtDT(last.created_at ?? new Date().toISOString())}{last.run_by ? ` bởi ${last.run_by}` : ''}</p></div>
                    <button className="au-btn primary" disabled={busy} onClick={verify}><Icon n="refresh" />{busy ? 'Đang quét…' : 'Kiểm tra lại'}</button>
                </div>
            ) : (
                <div className="au-verdict" style={{ background: 'var(--mute-l)' }}><Icon n="lock" className="" /><div style={{ flex: 1 }}><h3 style={{ fontSize: 18 }}>Chưa có lần kiểm tra nào</h3><p style={{ marginTop: 4 }}>Chạy kiểm tra để xác nhận nhật ký hệ thống chưa bị can thiệp.</p></div>
                    <button className="au-btn primary" disabled={busy} onClick={verify}><Icon n="shield" />{busy ? 'Đang quét…' : 'Chạy kiểm tra'}</button></div>)}

            <div className="au-kpis">
                {[['Tổng dòng nhật ký hệ thống', st.total, 'file'], ['Dòng có chuỗi hash', st.chained, 'hash'], ['Dòng cũ (chưa gắn hash)', st.total - st.chained, 'clock'], ['Ghi nhận mới nhất', ago(st.last_at), 'pulse']].map(([l, n, ic]) => (
                    <div key={String(l)} className="au-kpi"><div className="ic" style={{ background: 'var(--brand-l)', color: 'var(--brand-d)' }}><Icon n={String(ic)} /></div><div><b style={{ fontSize: 20 }}>{n}</b><span>{l}</span></div></div>))}
            </div>

            {last && last.issues?.length > 0 && (
                <section className="au-card"><div className="au-card-h"><h3>Vấn đề phát hiện ({last.broken ?? 0} đứt chuỗi · {last.gaps ?? 0} khoảng trống)</h3></div>
                    <div className="au-list">{last.issues.map((x: any, i: number) => <div key={i} className="au-item"><span className={`au-sevdot ${x.type === 'broken' ? 'critical' : 'warning'}`} /><div className="grow au-mono">{x.text}</div></div>)}</div></section>)}

            <section className="au-card"><div className="au-card-h"><h3>Lịch sử kiểm tra</h3></div>
                {!d.runs.length ? <p className="au-card-b" style={{ color: 'var(--muted)' }}>Chưa có.</p> : (
                    <div className="au-table-wrap"><table className="au-table"><thead><tr><th>Thời gian</th><th>Người chạy</th><th className="num">Số dòng</th><th className="num">Đứt chuỗi</th><th className="num">Khoảng trống</th><th className="num">Thời lượng</th><th>Kết quả</th></tr></thead>
                        <tbody>{d.runs.map((r: any) => <tr key={r.id}><td>{fmtDT(r.created_at)}</td><td>{r.run_by}</td><td className="num">{r.scanned}</td><td className="num">{r.broken}</td><td className="num">{r.gaps}</td><td className="num">{r.duration_ms} ms</td>
                            <td><Badge tone={r.result === 'ok' ? 'ok' : r.result === 'warning' ? 'warn' : 'bad'}>{V[r.result as keyof typeof V].t}</Badge></td></tr>)}</tbody></table></div>)}
            </section>
            <div className="au-note info">Cách kiểm tra: mỗi dòng nhật ký lưu <span className="au-mono">prev_hash</span> trỏ tới <span className="au-mono">row_hash</span> của dòng liền trước. Nếu ai đó sửa, chèn hoặc xóa một dòng, chuỗi sẽ đứt. Phép kiểm tra này phát hiện đứt chuỗi và thiếu mã dòng, không tính lại nội dung hash.</div>
        </div>
    );
}