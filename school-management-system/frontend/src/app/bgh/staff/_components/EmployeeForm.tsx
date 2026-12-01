'use client';

import { hr } from '../_lib/api';
import { useFeedback } from '../_lib/feedback';
import type { EmployeeDetail, Options } from '../_lib/types';
import FieldsModal from './FieldsModal';

interface Props { opts: Options; initial?: EmployeeDetail | null; onClose: () => void; onSaved: (id: number) => void }

const S = (v: unknown) => (v === null || v === undefined ? '' : String(v));

export default function EmployeeForm({ opts, initial, onClose, onSaved }: Props) {
    const { toast } = useFeedback();
    const e = initial;
    const init: Record<string, string> = e ? {
        full_name: e.full_name, code: e.code, gender: S(e.gender), birth_date: S(e.birth_date), id_number: S(e.id_number), phone: S(e.phone), email: S(e.email), address: S(e.address), hometown: S(e.hometown),
        ethnicity: S(e.ethnicity), religion: S(e.religion), category: e.category, position: S(e.position), department: S(e.department), subject_name: S(e.subject_name), employment_type: e.employment_type,
        joined_at: S(e.joined_at), career_start_year: S(e.career_start_year), degree_level: S(e.degree_level), major: S(e.major), salary_coef: S(e.salary_coef), salary_grade: S(e.salary_grade),
        emergency_contact_name: S(e.emergency_contact_name), emergency_contact_phone: S(e.emergency_contact_phone), emergency_contact_relation: S(e.emergency_contact_relation), note: S(e.note),
    } : { category: 'teacher', employment_type: 'permanent', ethnicity: 'Kinh' };

    return (
        <FieldsModal wide title={e ? 'Sửa hồ sơ nhân sự' : 'Thêm nhân sự'} sub={e ? `${e.code} · ${e.full_name}` : 'Nhập thông tin cơ bản – các mục còn lại có thể bổ sung sau.'} ok={e ? 'Lưu thay đổi' : 'Thêm nhân sự'} initial={init} onClose={onClose}
                     fields={[
                         { key: 's1', type: 'section', label: 'Thông tin cá nhân' },
                         { key: 'full_name', label: 'Họ và tên', required: true, max: 120 }, { key: 'code', label: 'Mã nhân sự', placeholder: 'Để trống để tự sinh', max: 20 },
                         { key: 'gender', label: 'Giới tính', type: 'select', options: [['Nam', 'Nam'], ['Nữ', 'Nữ']] }, { key: 'birth_date', label: 'Ngày sinh', type: 'date' },
                         { key: 'id_number', label: 'CCCD / CMND', max: 20 }, { key: 'phone', label: 'Số điện thoại', max: 20 }, { key: 'email', label: 'Email', type: 'text', max: 120 },
                         { key: 'ethnicity', label: 'Dân tộc' }, { key: 'hometown', label: 'Quê quán', full: true }, { key: 'address', label: 'Địa chỉ thường trú', full: true },
                         { key: 's2', type: 'section', label: 'Công tác' },
                         { key: 'category', label: 'Nhóm nhân sự', type: 'select', required: true, options: Object.entries(opts.categories) }, { key: 'employment_type', label: 'Hình thức', type: 'select', required: true, options: Object.entries(opts.employment_types) },
                         { key: 'position', label: 'Chức vụ', list: opts.positions }, { key: 'department', label: 'Tổ / bộ phận', list: opts.departments },
                         { key: 'subject_name', label: 'Bộ môn (giáo viên)', list: opts.subjects }, { key: 'joined_at', label: 'Ngày vào trường', type: 'date' },
                         { key: 's3', type: 'section', label: 'Trình độ & lương' },
                         { key: 'degree_level', label: 'Trình độ', type: 'select', options: opts.degree_levels.map((x) => [x, x] as [string, string]) }, { key: 'major', label: 'Chuyên ngành' },
                         { key: 'career_start_year', label: 'Năm bắt đầu đi làm', type: 'number' }, { key: 'salary_coef', label: 'Hệ số lương', type: 'number', step: '0.01' }, { key: 'salary_grade', label: 'Bậc lương', type: 'number' },
                         { key: 's4', type: 'section', label: 'Liên hệ khẩn cấp' },
                         { key: 'emergency_contact_name', label: 'Người liên hệ' }, { key: 'emergency_contact_relation', label: 'Quan hệ' }, { key: 'emergency_contact_phone', label: 'Số điện thoại' },
                         { key: 'note', label: 'Ghi chú', type: 'textarea', max: 3000 },
                     ]}
                     onSubmit={async (v) => {
                         const body: Record<string, unknown> = {};
                         Object.entries(v).forEach(([k, x]) => { body[k] = x === '' ? null : x; });
                         if (!body.full_name) throw new Error('Vui lòng nhập họ tên.');
                         if (!body.code) delete body.code;
                         if (e) { await hr.update(e.id, body); toast({ tone: 'success', title: 'Đã lưu hồ sơ', text: e.full_name }); onSaved(e.id); }
                         else { const r = await hr.create(body); toast({ tone: 'success', title: 'Đã thêm nhân sự', text: String(body.full_name) }); onSaved(r.data.id); }
                     }} />
    );
}