'use client';

import { useState } from 'react';
import { Badge, Btn, Card, Empty, Field, Icon, Modal, Skeleton, useConfirm, useToast } from '../../admin/settings/ui';
import { errMsg, hcApi, LEVELS, LV_KIND, PageProps, useData } from './api';

export default function Templates({ tick }: PageProps) {
    const toast = useToast(); const confirm = useConfirm();
    const [n, setN] = useState(0); const [lv, setLv] = useState('');
    const { data: d, loading, err } = useData(() => hcApi.templates({ conduct: lv }), [lv, tick, n]);
    const [edit, setEdit] = useState<any>(null); const [busy, setBusy] = useState(false);
    const save = async () => {
        setBusy(true);
        try { await hcApi.saveTemplate({ title: edit.title, content: edit.content, conduct: edit.conduct, global: edit.global, is_active: edit.is_active ?? true }, edit.id); toast('ok', 'Đã lưu mẫu nhận xét'); setEdit(null); setN((x) => x + 1); } catch (e) { toast('err', 'Không lưu được', errMsg(e)); } finally { setBusy(false); }
    };
    const del = async (t: any) => {
        if (!(await confirm({ title: `Xóa mẫu "${t.title}"?`, danger: true, okText: 'Xóa' }))) return;
        try { await hcApi.delTemplate(t.id); toast('ok', 'Đã xóa mẫu'); setN((x) => x + 1); } catch (e) { toast('err', 'Không xóa được', errMsg(e)); }
    };
    if (loading && !d) return <Skeleton rows={4} />;
    if (err || !d) return <div className="st-alert bad"><Icon name="alert" /> {err || 'Không tải được dữ liệu'}</div>;
    return (
        <>
            <div className="rp-filters">
                <div className="f"><label>Mức hạnh kiểm</label><select className="st-in" value={lv} onChange={(e) => setLv(e.target.value)}><option value="">Tất cả</option>{LEVELS.map((l) => <option key={l}>{l}</option>)}</select></div>
                <span className="grow" /><div className="acts"><Btn kind="pri" icon="plus" onClick={() => setEdit({ title: '', content: '', conduct: lv, global: false })}>Tạo mẫu mới</Btn></div>
            </div>
            <Card icon="file" title="Thư viện mẫu nhận xét" desc="Mẫu chung do nhà trường cung cấp và mẫu riêng của bạn. Chèn mẫu trong hồ sơ học sinh ở mục Đánh giá hạnh kiểm.">
                {d.items.length === 0 ? <Empty icon="file" text="Chưa có mẫu nào" /> : (
                    <div style={{ display: 'grid', gap: 10 }}>{d.items.map((t: any) => (
                        <div key={t.id} className="hc-note info">
                            <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                                <b>{t.title}</b>{t.conduct ? <Badge kind={LV_KIND[t.conduct]}>{t.conduct}</Badge> : <Badge>Mọi mức</Badge>}{t.teacher_id ? <Badge kind="info">Của tôi</Badge> : <Badge kind="pri">Mẫu chung</Badge>}{!t.is_active && <Badge>Đã tắt</Badge>}
                                <span style={{ flex: 1 }} />
                                {t.editable && <><Btn className="sm" icon="edit" onClick={() => setEdit({ ...t, global: !t.teacher_id })}>Sửa</Btn><Btn className="sm dng" icon="trash" onClick={() => del(t)} /></>}
                            </div>
                            <div>{t.content}</div>
                        </div>))}</div>)}
            </Card>
            {edit && (
                <Modal title={edit.id ? 'Sửa mẫu nhận xét' : 'Tạo mẫu nhận xét'} onClose={() => setEdit(null)} footer={<><Btn onClick={() => setEdit(null)}>Hủy</Btn><Btn kind="pri" icon="check" busy={busy} onClick={save}>Lưu mẫu</Btn></>}>
                    <div className="st-grid">
                        <Field label="Tiêu đề" wide><input className="st-in" autoFocus value={edit.title} onChange={(e) => setEdit({ ...edit, title: e.target.value })} /></Field>
                        <Field label="Phù hợp mức"><select className="st-in" value={edit.conduct || ''} onChange={(e) => setEdit({ ...edit, conduct: e.target.value })}><option value="">Mọi mức</option>{LEVELS.map((l) => <option key={l}>{l}</option>)}</select></Field>
                        {d.is_reviewer && !edit.id && <Field label="Phạm vi"><select className="st-in" value={edit.global ? '1' : '0'} onChange={(e) => setEdit({ ...edit, global: e.target.value === '1' })}><option value="0">Mẫu riêng của tôi</option><option value="1">Mẫu chung toàn trường</option></select></Field>}
                        <Field label="Nội dung" wide><textarea className="hc-ta" value={edit.content} onChange={(e) => setEdit({ ...edit, content: e.target.value })} /></Field>
                    </div>
                </Modal>)}
        </>
    );
}