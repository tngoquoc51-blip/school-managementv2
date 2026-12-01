import { ActKind, Activity, Draft, KIND_LABEL, NoteDetail } from './types';

let seq = 0;
export const uid = () => `a${Date.now().toString(36)}${(seq++).toString(36)}`;

export const blankActivity = (kind: ActKind = 'custom', title?: string): Activity => ({
    uid: uid(), kind, title: title ?? (kind === 'custom' ? 'Hoạt động mới' : KIND_LABEL[kind]), minutes: 5,
    goal: '', content: '', teacher_action: '', student_action: '', product: '', method: '',
});

export function fromDetail(n: NoteDetail): Draft {
    return {
        title: n.title, unit_name: n.unit_name ?? '', subject_id: n.subject_id, grade: n.grade, semester: n.semester, week_no: n.week_no,
        lesson_no: n.lesson_no != null ? String(n.lesson_no) : '', periods: n.periods, planned_date: n.planned_date ?? '',
        obj_knowledge: n.obj_knowledge ?? '', obj_competence: n.obj_competence ?? '', obj_quality: n.obj_quality ?? '',
        equipment: n.equipment ?? '', assessment: n.assessment ?? '', homework: n.homework ?? '', reflection: n.reflection ?? '', tags: n.tags ?? '',
        activities: n.activities.map((a) => ({
            uid: uid(), kind: a.kind, title: a.title, minutes: a.minutes, goal: a.goal ?? '', content: a.content ?? '',
            teacher_action: a.teacher_action ?? '', student_action: a.student_action ?? '', product: a.product ?? '', method: a.method ?? '',
        })),
        classes: n.classes.map((c) => ({ class_id: c.class_id, name: c.name, grade: c.grade, taught_on: c.taught_on, period: c.period, remark: c.remark })),
    };
}

/** Điểm hoàn thiện tính tại trình duyệt – cùng công thức với backend để hiện tức thì khi đang gõ. */
export function completeness(d: Draft): { score: number; items: { label: string; ok: boolean; pts: number }[] } {
    const len = (s: string) => s.trim().length;
    const items: { label: string; ok: boolean; pts: number }[] = [
        { label: 'Tên bài dạy', ok: len(d.title) >= 5, pts: 5 },
        { label: 'Mục tiêu kiến thức', ok: len(d.obj_knowledge) >= 15, pts: 15 },
        { label: 'Mục tiêu năng lực', ok: len(d.obj_competence) >= 15, pts: 10 },
        { label: 'Mục tiêu phẩm chất', ok: len(d.obj_quality) >= 10, pts: 5 },
        { label: 'Thiết bị dạy học', ok: len(d.equipment) >= 10, pts: 10 },
        { label: 'Kiểm tra, đánh giá', ok: len(d.assessment) >= 10, pts: 6 },
        { label: 'Hướng dẫn về nhà', ok: len(d.homework) >= 10, pts: 5 },
    ];
    (['start', 'learn', 'practice', 'apply'] as const).forEach((k) => {
        const ok = d.activities.some((a) => a.kind === k && (len(a.teacher_action) >= 10 || len(a.content) >= 10));
        items.push({ label: `Hoạt động: ${KIND_LABEL[k]}`, ok, pts: 11 });
    });
    return { score: Math.min(100, items.reduce((s, i) => s + (i.ok ? i.pts : 0), 0)), items };
}

export const totalMinutes = (d: Draft) => d.activities.reduce((s, a) => s + (Number(a.minutes) || 0), 0);