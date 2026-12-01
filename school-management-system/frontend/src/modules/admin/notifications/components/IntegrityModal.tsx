'use client';

import c from '@/modules/admin/categories/categories.module.css';
import { Modal, formatDateTime } from '@/modules/admin/categories/components/ui';
import s from '../notices.module.css';
import type { Integrity } from '../types';
import NIcon from './NIcon';

export default function IntegrityModal({ data, onClose, onRecheck, busy }: { data: Integrity | null; onClose: () => void; onRecheck: () => void; busy: boolean }) {
    return (
        <Modal open={!!data} title="Kiểm tra toàn vẹn dữ liệu học lực" onClose={onClose} wide>
            {data && (
                <>
                    <div className={data.ok ? s.okBox : s.badBox}>
                        <NIcon name={data.ok ? 'check' : 'alert'} size={26} />
                        <div>
                            {data.ok ? 'Dữ liệu hợp lệ: không có học sinh nào bị trùng dữ liệu học lực.' : `Phát hiện ${data.duplicate_groups} nhóm dữ liệu trùng nhau và ${data.duplicate_keys} khóa trùng.`}
                            <div style={{ fontWeight: 500 }}>Kiểm tra lúc {formatDateTime(data.checked_at)}</div>
                        </div>
                    </div>
                    <div className={s.dStats}>
                        <div className={s.dStat}><small>Học sinh đang học</small><b>{data.students_enrolled}</b></div>
                        <div className={s.dStat}><small>Đã có theo dõi</small><b>{data.students_tracked}</b></div>
                        <div className={s.dStat}><small>Thiếu theo dõi</small><b>{data.missing}</b></div>
                    </div>
                    <p className={s.muted}>Mỗi học sinh có đúng một dòng theo dõi cho mỗi học kỳ (khóa duy nhất học sinh + năm học + học kỳ). Điểm từng học sinh được băm (SHA-1) để phát hiện hai học sinh có cùng bộ điểm. Tổng số dòng: <b>{data.rows}</b>.</p>
                    {data.duplicates.map((d, i) => (
                        <div key={i} className={s.bodyText} style={{ marginBottom: 8 }}>
                            Học kỳ {d.semester}: {d.students.map((x) => `${x.full_name} (${x.code})`).join(' = ')}
                        </div>
                    ))}
                    <div className={c.dialogActions}>
                        <button className={c.btnSoft} onClick={onRecheck} disabled={busy}>Kiểm tra lại</button>
                        <button className={c.btnPrimary} onClick={onClose}>Đóng</button>
                    </div>
                </>
            )}
        </Modal>
    );
}