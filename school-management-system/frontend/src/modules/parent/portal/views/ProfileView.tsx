'use client';

import s from '../portal.module.css';
import { api } from '../api';
import { useLoad } from '../hooks';
import { fmtDate, initials } from '../format';
import { Card, ErrorBox, Ico, Skeleton } from '../ui';

const Row = ({ k, v }: { k: string; v: React.ReactNode }) => <><dt>{k}</dt><dd>{v === null || v === undefined || v === '' ? '—' : v}</dd></>;

export default function ProfileView({ childId, refreshKey }: { childId: number; refreshKey: number }) {
    const { data: p, err, reload } = useLoad(() => api.profile(childId), [childId, refreshKey]);
    if (err) return <ErrorBox message={err} onRetry={reload} />;
    if (!p) return <Skeleton rows={8} />;
    const fam = p.family;

    return (
        <div className={s.stack}>
            <Card className={s.profileHero}>
                <span className={`${s.avatar} ${s.avatarLg}`}>{initials(p.full_name)}</span>
                <div><h2>{p.full_name}</h2><p>Mã học sinh <b>{p.code}</b> · Lớp <b>{p.class_name ?? '—'}</b> · Năm học {p.school_year ?? '—'}</p>
                    <p>{p.homeroom ? `GVCN: ${p.homeroom.gender === 'Nữ' ? 'Cô' : 'Thầy'} ${p.homeroom.name}` : 'Chưa có GVCN'}</p></div>
            </Card>
            <div className={s.grid2}>
                <Card title="Thông tin cá nhân" icon="user">
                    <dl className={s.dl}>
                        <Row k="Giới tính" v={p.gender} /><Row k="Ngày sinh" v={`${fmtDate(p.birth_date)} (${p.age} tuổi)`} /><Row k="Năm nhập học" v={p.admission_year} />
                        <Row k="Dân tộc" v={p.personal?.ethnicity} /><Row k="Tôn giáo" v={p.personal?.religion} /><Row k="Nơi sinh" v={p.personal?.birth_place} /><Row k="Quê quán" v={p.personal?.hometown} />
                        <Row k="Địa chỉ thường trú" v={p.personal?.permanent_address} /><Row k="Chỗ ở hiện nay" v={p.personal?.current_address} /><Row k="Đoàn viên" v={p.personal ? (p.personal.youth_union ? 'Có' : 'Chưa') : null} />
                    </dl>
                </Card>
                <Card title="Gia đình & liên hệ khẩn cấp" icon="phone">
                    {!fam ? <p className={s.muted}>Chưa có thông tin.</p> : (
                        <dl className={s.dl}>
                            <Row k="Bố" v={fam.father.name && `${fam.father.name}${fam.father.job ? ' · ' + fam.father.job : ''}`} /><Row k="Điện thoại bố" v={fam.father.phone} />
                            <Row k="Mẹ" v={fam.mother.name && `${fam.mother.name}${fam.mother.job ? ' · ' + fam.mother.job : ''}`} /><Row k="Điện thoại mẹ" v={fam.mother.phone} />
                            <Row k="Người giám hộ" v={fam.guardian.name && `${fam.guardian.name}${fam.guardian.relation ? ' (' + fam.guardian.relation + ')' : ''}`} /><Row k="Điện thoại" v={fam.guardian.phone} />
                            <Row k="Liên hệ khẩn cấp" v={fam.emergency.name && `${fam.emergency.name}${fam.emergency.relation ? ' (' + fam.emergency.relation + ')' : ''}`} /><Row k="Điện thoại" v={fam.emergency.phone} />
                        </dl>
                    )}
                    <p className={s.muted}><Ico name="info" size={15} /> Nếu thông tin chưa chính xác, vui lòng liên hệ GVCN hoặc Phòng Giáo vụ để cập nhật.</p>
                </Card>
                <Card title="Sức khỏe" icon="heart">
                    <dl className={s.dl}><Row k="Nhóm máu" v={p.health?.blood_type} /><Row k="Chiều cao" v={p.health?.height_cm ? `${p.health.height_cm} cm` : null} /><Row k="Cân nặng" v={p.health?.weight_kg ? `${p.health.weight_kg} kg` : null} /><Row k="Ghi chú" v={p.health?.note} /></dl>
                </Card>
                <Card title="Tài khoản học sinh" icon="school">
                    <dl className={s.dl}><Row k="Tên đăng nhập" v={p.account?.username} /><Row k="Email" v={p.account?.email} /><Row k="Đăng nhập gần nhất" v={p.account?.last_login_at ? fmtDate(p.account.last_login_at) : null} /></dl>
                </Card>
            </div>
        </div>
    );
}