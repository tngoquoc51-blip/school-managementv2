<?php

namespace Modules\HrConduct\Controllers;

use Illuminate\Http\Request;
use Illuminate\Routing\Controller;
use Illuminate\Support\Facades\DB;
use Modules\HrConduct\Services\HcService as H;

/** Sổ theo dõi nề nếp, khen thưởng/kỷ luật (liên kết sm_rw_awards) và mẫu nhận xét. */
class SupportController extends Controller
{
    private const TYPES = ['praise', 'warning', 'violation', 'parent', 'health', 'other'];

    private function ctx(Request $r)
    {
        $a = H::actor($r); $y = H::year($r);
        $cid = (int) ($r->input('class_id') ?: $r->query('class_id'));
        if (! $cid) return H::fail('Thiếu lớp (class_id).');
        $acc = H::accessClass($a, $cid, $y);
        if (! $acc) return H::fail('Bạn không phải giáo viên chủ nhiệm lớp này.', 403);
        return [$a, $y, $acc[0], $acc[1]];
    }

    private function inClass(int $sid, int $cid, int $y): bool
    {
        return DB::table('sm_enrollments')->where('student_id', $sid)->where('class_id', $cid)->where('school_year_id', $y)->exists();
    }

    /* ---------------- Sổ theo dõi ---------------- */
    public function notes(Request $r)
    {
        $c = $this->ctx($r); if (! is_array($c)) return $c; [$a, $y, $cls, $can] = $c;
        $q = DB::table('hc_notes as n')->join('sm_students as st', 'st.id', '=', 'n.student_id')->where('n.class_id', $cls->id)->where('n.school_year_id', $y)
            ->when($r->filled('student_id'), fn ($x) => $x->where('n.student_id', (int) $r->query('student_id')))
            ->when($r->filled('type'), fn ($x) => $x->where('n.type', $r->query('type')))
            ->when($r->filled('from'), fn ($x) => $x->whereDate('n.note_date', '>=', $r->query('from')))
            ->when($r->filled('to'), fn ($x) => $x->whereDate('n.note_date', '<=', $r->query('to')));
        $by = (clone $q)->selectRaw('n.type, COUNT(*) c')->groupBy('n.type')->pluck('c', 'type');
        $items = $q->orderByDesc('n.note_date')->orderByDesc('n.id')->limit(300)->get(['n.id', 'n.student_id', 'n.note_date', 'n.type', 'n.severity', 'n.content', 'n.created_by', 'st.full_name as student', 'st.code']);
        return H::ok(['items' => $items, 'by_type' => $by, 'can_edit' => $can]);
    }

    public function addNote(Request $r)
    {
        $c = $this->ctx($r); if (! is_array($c)) return $c; [$a, $y, $cls, $can] = $c;
        if (! $can) return H::fail('Chỉ giáo viên chủ nhiệm được ghi sổ theo dõi.', 403);
        $sid = (int) $r->input('student_id'); $content = trim((string) $r->input('content', ''));
        if (! $this->inClass($sid, $cls->id, $y)) return H::fail('Hãy chọn học sinh thuộc lớp.');
        if ($content === '') return H::fail('Nội dung ghi nhận không được để trống.');
        $type = in_array($r->input('type'), self::TYPES, true) ? $r->input('type') : 'other';
        $date = $r->filled('note_date') ? date('Y-m-d', strtotime($r->input('note_date'))) : date('Y-m-d');
        $id = DB::table('hc_notes')->insertGetId(['student_id' => $sid, 'class_id' => $cls->id, 'school_year_id' => $y, 'note_date' => $date, 'type' => $type,
            'severity' => max(1, min(3, (int) $r->input('severity', 1))), 'content' => mb_substr($content, 0, 1000), 'created_by' => $a->name, 'created_at' => now()]);
        H::log($cls->id, $sid, $y, null, 'note', $type . ': ' . mb_substr($content, 0, 100), $a);
        return H::ok(['id' => $id], 201);
    }

    public function deleteNote(Request $r, $id)
    {
        $a = H::actor($r); $y = H::year($r);
        $n = DB::table('hc_notes')->where('id', (int) $id)->first();
        if (! $n) return H::fail('Không tìm thấy ghi nhận.', 404);
        $acc = H::accessClass($a, (int) $n->class_id, $y);
        if (! $acc || ! $acc[1]) return H::fail('Bạn không có quyền xóa ghi nhận này.', 403);
        DB::table('hc_notes')->where('id', $n->id)->delete();
        H::log((int) $n->class_id, (int) $n->student_id, $y, null, 'note_del', mb_substr($n->content, 0, 100), $a);
        return H::ok(['deleted' => true]);
    }

    /* ---------------- Khen thưởng / kỷ luật (bảng sm_rw_awards của module Thi đua) ---------------- */
    public function awards(Request $r)
    {
        $c = $this->ctx($r); if (! is_array($c)) return $c; [$a, $y, $cls, $can] = $c;
        $items = DB::table('sm_rw_awards as w')->join('sm_students as st', 'st.id', '=', 'w.student_id')->where('w.target_type', 'student')->where('w.class_id', $cls->id)->where('w.school_year_id', $y)
            ->orderByDesc('w.id')->limit(200)->get(['w.id', 'w.kind', 'w.title', 'w.reason', 'w.level', 'w.status', 'w.review_note', 'w.proposed_by_name', 'w.created_at', 'st.full_name as student', 'st.code', 'w.student_id']);
        $types = DB::table('sm_rw_award_types')->where('is_active', 1)->whereIn('target_type', ['student', 'both'])->orderBy('sort_order')->get(['id', 'code', 'name', 'level', 'bonus_points']);
        $cnt = ['khen_thuong' => 0, 'nhac_nho' => 0, 'ky_luat' => 0, 'pending' => 0];
        foreach ($items as $i) { if (isset($cnt[$i->kind])) $cnt[$i->kind]++; if ($i->status === 'pending') $cnt['pending']++; }
        return H::ok(['items' => $items, 'types' => $types, 'count' => $cnt, 'can_edit' => $can]);
    }

    public function proposeAward(Request $r)
    {
        $c = $this->ctx($r); if (! is_array($c)) return $c; [$a, $y, $cls, $can] = $c;
        if (! $can) return H::fail('Chỉ giáo viên chủ nhiệm được đề xuất.', 403);
        $sid = (int) $r->input('student_id'); $title = trim((string) $r->input('title', '')); $reason = trim((string) $r->input('reason', ''));
        $kind = $r->input('kind');
        if (! $this->inClass($sid, $cls->id, $y)) return H::fail('Hãy chọn học sinh thuộc lớp.');
        if (! in_array($kind, ['khen_thuong', 'nhac_nho', 'ky_luat'], true)) return H::fail('Loại đề xuất không hợp lệ.');
        if ($title === '' || $reason === '') return H::fail('Nhập tiêu đề và lý do đề xuất.');
        $type = $r->filled('type_id') ? DB::table('sm_rw_award_types')->where('id', (int) $r->input('type_id'))->first() : null;
        $sem = H::semester($r, $y);
        $id = DB::table('sm_rw_awards')->insertGetId([
            'school_year_id' => $y, 'target_type' => 'student', 'class_id' => $cls->id, 'student_id' => $sid, 'type_id' => $type->id ?? null, 'kind' => $kind,
            'title' => mb_substr($title, 0, 150), 'reason' => mb_substr($reason, 0, 2000), 'level' => $type->level ?? 'Lớp', 'bonus_points' => $type->bonus_points ?? 0, 'bonus_applied' => 0,
            'period_label' => 'HK' . $sem, 'status' => 'pending', 'proposed_by_name' => $a->name, 'created_at' => now(), 'updated_at' => now()]);
        H::log($cls->id, $sid, $y, $sem, 'award', "Đề xuất $kind: " . mb_substr($title, 0, 100), $a);
        return H::ok(['id' => $id], 201);
    }

    /* ---------------- Mẫu nhận xét ---------------- */
    public function templates(Request $r)
    {
        $a = H::actor($r);
        $items = DB::table('hc_templates')->where(fn ($q) => $q->whereNull('teacher_id')->orWhere('teacher_id', $a->teacher_id ?: 0))
            ->when($r->filled('conduct'), fn ($q) => $q->where(fn ($x) => $x->where('conduct', $r->query('conduct'))->orWhereNull('conduct')))
            ->orderByRaw('teacher_id IS NULL')->orderBy('conduct')->orderBy('title')->get()
            ->map(function ($t) use ($a) { $t->mine = $t->teacher_id && (int) $t->teacher_id === (int) $a->teacher_id; $t->editable = $t->mine || H::isReviewer($a); return $t; });
        return H::ok(['items' => $items, 'is_reviewer' => H::isReviewer($a)]);
    }

    public function saveTemplate(Request $r, $id = null)
    {
        $a = H::actor($r);
        $title = trim((string) $r->input('title', '')); $content = trim((string) $r->input('content', ''));
        if ($title === '' || $content === '') return H::fail('Nhập tiêu đề và nội dung mẫu.');
        $lv = $r->input('conduct'); if ($lv !== null && $lv !== '' && ! in_array($lv, H::LEVELS, true)) return H::fail('Mức hạnh kiểm không hợp lệ.');
        $global = $r->boolean('global') && H::isReviewer($a);
        if (! $global && ! $a->teacher_id) return H::fail('Tài khoản chưa liên kết hồ sơ giáo viên nên không tạo được mẫu riêng.', 403);
        $d = ['title' => mb_substr($title, 0, 120), 'content' => mb_substr($content, 0, 1000), 'conduct' => $lv ?: null, 'is_active' => $r->boolean('is_active', true) ? 1 : 0];
        if ($id) {
            $t = DB::table('hc_templates')->where('id', (int) $id)->first();
            if (! $t) return H::fail('Không tìm thấy mẫu.', 404);
            if (! ($t->teacher_id ? (int) $t->teacher_id === (int) $a->teacher_id || H::isReviewer($a) : H::isReviewer($a))) return H::fail('Bạn không được sửa mẫu này.', 403);
            DB::table('hc_templates')->where('id', $t->id)->update($d);
            return H::ok(['id' => (int) $t->id]);
        }
        return H::ok(['id' => DB::table('hc_templates')->insertGetId($d + ['teacher_id' => $global ? null : $a->teacher_id, 'created_at' => now()])], 201);
    }

    public function deleteTemplate(Request $r, $id)
    {
        $a = H::actor($r);
        $t = DB::table('hc_templates')->where('id', (int) $id)->first();
        if (! $t) return H::fail('Không tìm thấy mẫu.', 404);
        if (! ($t->teacher_id ? (int) $t->teacher_id === (int) $a->teacher_id || H::isReviewer($a) : H::isReviewer($a))) return H::fail('Bạn không được xóa mẫu này.', 403);
        DB::table('hc_templates')->where('id', $t->id)->delete();
        return H::ok(['deleted' => true]);
    }
}
