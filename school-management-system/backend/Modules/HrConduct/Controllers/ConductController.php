<?php

namespace Modules\HrConduct\Controllers;

use Illuminate\Http\Request;
use Illuminate\Routing\Controller;
use Illuminate\Support\Facades\DB;
use Modules\HrConduct\Services\HcService as H;

class ConductController extends Controller
{
    /** [actor, year, sem, class, canEdit] hoặc response lỗi. */
    private function ctx(Request $r, bool $needClass = true)
    {
        $a = H::actor($r); $y = H::year($r); $s = H::semester($r, $y);
        if (! $needClass) return [$a, $y, $s, null, false];
        $cid = (int) ($r->input('class_id') ?: $r->query('class_id'));
        if (! $cid) return H::fail('Thiếu lớp (class_id).');
        $acc = H::accessClass($a, $cid, $y);
        if (! $acc) return H::fail('Bạn không phải giáo viên chủ nhiệm lớp này.', 403);
        return [$a, $y, $s, $acc[0], $acc[1]];
    }

    private function locked(int $cid, int $y, int $s): bool
    {
        return in_array(H::status($cid, $y, $s)->status, ['submitted', 'approved'], true);
    }

    public function meta(Request $r)
    {
        [$a, $y, $s] = $this->ctx($r, false);
        $classes = H::classes($a, $y)->map(function ($c) use ($y, $s) {
            $n = DB::table('sm_enrollments')->where('class_id', $c->id)->where('school_year_id', $y)->count();
            $done = DB::table('hc_reviews')->where('class_id', $c->id)->where('school_year_id', $y)->where('semester', $s)->whereNotNull('conduct')->count();
            $c->students = $n; $c->reviewed = $done; $c->status = H::status($c->id, $y, $s)->status;
            return $c;
        });
        $mine = $a->teacher_id ? DB::table('sm_classes')->where('homeroom_teacher_id', $a->teacher_id)->where('school_year_id', $y)->pluck('id')->all() : [];
        return H::ok([
            'year' => $y, 'semester' => $s,
            'years' => DB::table('sm_school_years')->orderByDesc('id')->get(['id', 'label', 'is_current']),
            'classes' => $classes, 'my_class_ids' => $mine,
            'settings' => H::settings(), 'is_reviewer' => H::isReviewer($a),
            'me' => ['name' => $a->name, 'roles' => $a->roles, 'teacher_id' => $a->teacher_id],
        ]);
    }

    public function overview(Request $r)
    {
        $c = $this->ctx($r); if (! is_array($c)) return $c; [$a, $y, $s, $cls, $can] = $c;
        $rows = H::roster($cls->id, $y, $s);
        $n = count($rows);
        $dist = array_fill_keys(array_reverse(H::LEVELS), 0); $sdist = $dist; $reviewed = 0; $withComment = 0; $sum = 0; $ns = 0;
        $cross = [];
        foreach ($rows as $x) {
            if ($x['conduct']) { $dist[$x['conduct']]++; $reviewed++; }
            $sdist[$x['suggest']]++;
            if (trim((string) $x['comment']) !== '') $withComment++;
            $sc = $x['score'] ?? null; if ($sc !== null) { $sum += $sc; $ns++; }
            $cross[($x['learning'] ?? 'Chưa có') . '|' . ($x['conduct'] ?? 'Chưa xếp')] = ($cross[($x['learning'] ?? 'Chưa có') . '|' . ($x['conduct'] ?? 'Chưa xếp')] ?? 0) + 1;
        }
        $att = array_values(array_filter($rows, fn ($x) => $x['attention']));
        usort($att, fn ($p, $q) => count($q['attention']) <=> count($p['attention']) ?: $p['sig']['emu'] <=> $q['sig']['emu']);
        $top = $rows; usort($top, fn ($p, $q) => $q['sig']['emu'] <=> $p['sig']['emu']);
        $notes = DB::table('hc_notes as n')->join('sm_students as st', 'st.id', '=', 'n.student_id')->where('n.class_id', $cls->id)->where('n.school_year_id', $y)
            ->orderByDesc('n.note_date')->orderByDesc('n.id')->limit(6)->get(['n.id', 'n.note_date', 'n.type', 'n.content', 'n.severity', 'st.full_name as student']);
        return H::ok([
            'class' => $cls, 'can_edit' => $can, 'status' => H::status($cls->id, $y, $s),
            'kpi' => ['students' => $n, 'reviewed' => $reviewed, 'commented' => $withComment, 'avg_score' => $ns ? round($sum / $ns, 1) : null,
                'attention' => count($att), 'unexcused' => array_sum(array_map(fn ($x) => $x['sig']['unexcused'], $rows)), 'late' => array_sum(array_map(fn ($x) => $x['sig']['late'], $rows)),
                'praise' => array_sum(array_map(fn ($x) => $x['sig']['praise'], $rows)), 'discipline' => array_sum(array_map(fn ($x) => $x['sig']['discipline'], $rows))],
            'dist' => collect($dist)->map(fn ($v, $l) => ['label' => $l, 'value' => $v])->values(),
            'suggest_dist' => collect($sdist)->map(fn ($v, $l) => ['label' => $l, 'value' => $v])->values(),
            'attention' => array_slice(array_map(fn ($x) => ['id' => $x['id'], 'name' => $x['name'], 'code' => $x['code'], 'reasons' => $x['attention'], 'conduct' => $x['conduct'], 'suggest' => $x['suggest']], $att), 0, 12),
            'top' => array_slice(array_map(fn ($x) => ['id' => $x['id'], 'name' => $x['name'], 'emu' => $x['sig']['emu'], 'score' => $x['suggest_score']], $top), 0, 5),
            'notes' => $notes,
        ]);
    }

    public function roster(Request $r)
    {
        $c = $this->ctx($r); if (! is_array($c)) return $c; [$a, $y, $s, $cls, $can] = $c;
        $st = H::status($cls->id, $y, $s);
        return H::ok(['class' => $cls, 'rows' => H::roster($cls->id, $y, $s), 'status' => $st, 'can_edit' => $can && ! in_array($st->status, ['submitted', 'approved'], true), 'settings' => H::settings()]);
    }

    private function validLevel($v): ?string
    {
        return in_array($v, H::LEVELS, true) ? $v : null;
    }

    private function autoComment(array $x): array
    {
        $lv = $x['conduct'] ?? $x['suggest']; $sg = $x['sig']; $p = [];
        $p[] = match ($lv) {
            'Tốt' => 'Em có ý thức kỷ luật tốt, lễ phép với thầy cô và hòa nhã với bạn bè.',
            'Khá' => 'Em chấp hành nội quy khá tốt, ngoan và hòa đồng với bạn bè.',
            'Đạt' => 'Em đã có ý thức thực hiện nội quy nhưng còn vi phạm một số lần, cần cố gắng hơn.',
            default => 'Em còn vi phạm nội quy nhiều lần, cần được nhắc nhở và theo dõi thường xuyên.',
        };
        if ($sg['avg'] !== null) $p[] = $sg['avg'] >= 8 ? 'Kết quả học tập tốt, cần phát huy.' : ($sg['avg'] >= 6.5 ? 'Học tập khá, cần chủ động hơn để tiến bộ.' : ($sg['avg'] >= 5 ? 'Học lực trung bình, cần dành thêm thời gian ôn tập.' : 'Kết quả học tập còn yếu, cần được phụ đạo và hỗ trợ.'));
        if ($sg['unexcused'] >= 3) $p[] = "Em vắng không phép {$sg['unexcused']} buổi, cần đi học đầy đủ hơn.";
        elseif ($sg['unexcused'] === 0 && $sg['late'] <= 1) $p[] = 'Đi học chuyên cần, đúng giờ.';
        if ($sg['late'] >= 5) $p[] = "Còn đi học muộn ({$sg['late']} lần).";
        if ($sg['praise'] > 0) $p[] = 'Có thành tích được khen thưởng.';
        if ($sg['emu_pos'] >= 5) $p[] = 'Tích cực tham gia hoạt động của lớp, của trường.';
        return ['comment' => implode(' ', $p), 'strengths' => $sg['emu_pos'] >= 3 ? 'Tích cực, có tinh thần xây dựng tập thể' : null,
            'improvements' => ($sg['unexcused'] >= 3 || $sg['late'] >= 5) ? 'Đi học đúng giờ, đầy đủ' : ($sg['emu_neg'] >= 3 ? 'Chấp hành nội quy lớp học' : null)];
    }

    public function saveReview(Request $r, $studentId)
    {
        $c = $this->ctx($r); if (! is_array($c)) return $c; [$a, $y, $s, $cls, $can] = $c;
        if (! $can) return H::fail('Chỉ giáo viên chủ nhiệm được nhập hạnh kiểm và nhận xét.', 403);
        if ($this->locked($cls->id, $y, $s)) return H::fail('Học kỳ này đã nộp/duyệt, không thể sửa. Nhờ BGH hoặc giáo vụ trả lại nếu cần chỉnh.', 409);
        if (! DB::table('sm_enrollments')->where('student_id', $studentId)->where('class_id', $cls->id)->where('school_year_id', $y)->exists()) return H::fail('Học sinh không thuộc lớp này.', 404);
        $lv = $r->input('conduct');
        if ($lv !== null && $lv !== '' && ! $this->validLevel($lv)) return H::fail('Mức hạnh kiểm không hợp lệ.');
        $score = $r->input('score');
        if ($score !== null && $score !== '' && (! is_numeric($score) || $score < 0 || $score > 100)) return H::fail('Điểm rèn luyện phải từ 0 đến 100.');
        $row = ['class_id' => $cls->id, 'conduct' => $lv ?: null, 'score' => ($score === null || $score === '') ? null : round((float) $score, 1),
            'comment' => mb_substr(trim((string) $r->input('comment', '')), 0, 4000) ?: null,
            'strengths' => mb_substr(trim((string) $r->input('strengths', '')), 0, 600) ?: null,
            'improvements' => mb_substr(trim((string) $r->input('improvements', '')), 0, 600) ?: null,
            'source' => in_array($r->input('source'), ['manual', 'auto', 'template']) ? $r->input('source') : 'manual',
            'updated_by' => $a->name, 'updated_at' => now()];
        $sig = H::signals([(int) $studentId], $y, $s); $row['suggested'] = H::suggest($sig[(int) $studentId], H::settings())['level'];
        DB::table('hc_reviews')->updateOrInsert(['student_id' => (int) $studentId, 'school_year_id' => $y, 'semester' => $s], $row + ['created_at' => now()]);
        H::log($cls->id, (int) $studentId, $y, $s, 'review', ($lv ?: 'chưa xếp loại') . ' — ' . mb_substr((string) $row['comment'], 0, 80), $a);
        return H::ok(['saved' => true, 'suggested' => $row['suggested']]);
    }

    public function bulk(Request $r)
    {
        $c = $this->ctx($r); if (! is_array($c)) return $c; [$a, $y, $s, $cls, $can] = $c;
        if (! $can) return H::fail('Chỉ giáo viên chủ nhiệm được thao tác.', 403);
        if ($this->locked($cls->id, $y, $s)) return H::fail('Học kỳ này đã nộp/duyệt, không thể sửa.', 409);
        $action = $r->input('action'); $onlyEmpty = $r->boolean('only_empty', true);
        $ids = array_map('intval', (array) $r->input('ids', []));
        $rows = H::roster($cls->id, $y, $s);
        $tpl = null;
        if ($action === 'apply_template') {
            $tpl = DB::table('hc_templates')->where('id', (int) $r->input('template_id'))->where('is_active', 1)->first();
            if (! $tpl) return H::fail('Không tìm thấy mẫu nhận xét.', 404);
        }
        if ($action === 'set_level' && ! $this->validLevel($r->input('conduct'))) return H::fail('Mức hạnh kiểm không hợp lệ.');
        if (! in_array($action, ['apply_suggest', 'set_level', 'auto_comment', 'apply_template', 'clear'])) return H::fail('Thao tác không hợp lệ.');
        $n = 0;
        DB::transaction(function () use ($rows, $ids, $action, $onlyEmpty, $r, $tpl, $cls, $y, $s, $a, &$n) {
            foreach ($rows as $x) {
                if ($ids && ! in_array($x['id'], $ids, true)) continue;
                $upd = [];
                switch ($action) {
                    case 'apply_suggest': if ($onlyEmpty && $x['conduct']) break; $upd = ['conduct' => $x['suggest'], 'score' => $x['suggest_score'], 'source' => 'auto']; break;
                    case 'set_level': if ($onlyEmpty && $x['conduct']) break; $upd = ['conduct' => $r->input('conduct'), 'source' => 'manual']; break;
                    case 'auto_comment': if ($onlyEmpty && trim((string) $x['comment']) !== '') break; $upd = $this->autoComment($x) + ['source' => 'auto']; break;
                    case 'apply_template': if ($onlyEmpty && trim((string) $x['comment']) !== '') break; $upd = ['comment' => $tpl->content, 'source' => 'template']; break;
                    case 'clear': $upd = ['conduct' => null, 'score' => null, 'comment' => null, 'strengths' => null, 'improvements' => null, 'source' => 'manual']; break;
                }
                if (! $upd) continue;
                DB::table('hc_reviews')->updateOrInsert(['student_id' => $x['id'], 'school_year_id' => $y, 'semester' => $s],
                    $upd + ['class_id' => $cls->id, 'suggested' => $x['suggest'], 'updated_by' => $a->name, 'updated_at' => now(), 'created_at' => now()]);
                $n++;
            }
        });
        H::log($cls->id, null, $y, $s, 'bulk', "$action cho $n học sinh", $a);
        return H::ok(['affected' => $n]);
    }

    public function student(Request $r, $studentId)
    {
        $c = $this->ctx($r); if (! is_array($c)) return $c; [$a, $y, $s, $cls, $can] = $c;
        $row = collect(H::roster($cls->id, $y, $s))->firstWhere('id', (int) $studentId);
        if (! $row) return H::fail('Học sinh không thuộc lớp này.', 404);
        $other = collect(H::roster($cls->id, $y, $s === 1 ? 2 : 1))->firstWhere('id', (int) $studentId);
        [$from, $to] = H::semRange($y, $s);
        $emu = DB::table('sm_emu_records as e')->join('sm_emu_criteria as c', 'c.id', '=', 'e.criterion_id')->where('e.student_id', $studentId)->where('e.school_year_id', $y)->where('e.semester', $s)->whereNull('e.voided_at')
            ->orderByDesc('e.record_date')->limit(40)->get(['e.record_date', 'e.points', 'e.note', 'c.name', 'c.category']);
        $absent = DB::table('sm_att_records')->where('student_id', $studentId)->where('school_year_id', $y)->whereIn('status', ['unexcused', 'excused', 'late'])
            ->when($from, fn ($q) => $q->whereDate('att_date', '>=', $from))->when($to, fn ($q) => $q->whereDate('att_date', '<=', $to))->orderByDesc('att_date')->limit(30)->get(['att_date', 'status']);
        $awards = DB::table('sm_rw_awards')->where('target_type', 'student')->where('student_id', $studentId)->where('school_year_id', $y)->orderByDesc('id')->limit(20)->get(['kind', 'title', 'status', 'created_at']);
        $notes = DB::table('hc_notes')->where('student_id', $studentId)->where('school_year_id', $y)->orderByDesc('note_date')->orderByDesc('id')->limit(30)->get(['id', 'note_date', 'type', 'severity', 'content', 'created_by']);
        $grades = DB::table('sm_grades as g')->join('sm_subjects as sb', 'sb.id', '=', 'g.subject_id')->where('g.student_id', $studentId)->where('g.school_year_id', $y)->where('g.semester', $s)
            ->orderBy('sb.name')->get(['sb.name as subject', 'g.tbm', 'g.assessment']);
        $profile = DB::table('sm_students')->where('id', $studentId)->first(['id', 'code', 'full_name', 'gender', 'birth_date']);
        return H::ok(['student' => $row, 'other_semester' => $other ? ['conduct' => $other['conduct'], 'comment' => $other['comment']] : null, 'profile' => $profile,
            'emu' => $emu, 'absent' => $absent, 'awards' => $awards, 'notes' => $notes, 'grades' => $grades, 'can_edit' => $can]);
    }

    public function export(Request $r)
    {
        $c = $this->ctx($r); if (! is_array($c)) return $c; [$a, $y, $s, $cls] = $c;
        $rows = array_map(fn ($x) => [$x['no'], $x['code'], $x['name'], $x['learning'], $x['score'] ?? $x['suggest_score'], $x['conduct'] ?? '', $x['suggest'], $x['sig']['emu'], $x['sig']['unexcused'], $x['sig']['excused'], $x['sig']['late'], $x['comment'], $x['strengths'], $x['improvements']], H::roster($cls->id, $y, $s));
        return H::csv("hanh-kiem-{$cls->name}-hk{$s}.csv", ['STT', 'Mã HS', 'Họ tên', 'Học lực', 'Điểm rèn luyện', 'Hạnh kiểm', 'Gợi ý', 'Điểm thi đua', 'Vắng KP', 'Vắng CP', 'Đi muộn', 'Nhận xét', 'Ưu điểm', 'Cần cải thiện'], $rows);
    }

    public function submit(Request $r)
    {
        $c = $this->ctx($r); if (! is_array($c)) return $c; [$a, $y, $s, $cls, $can] = $c;
        if (! $can) return H::fail('Chỉ giáo viên chủ nhiệm được nộp.', 403);
        $st = H::status($cls->id, $y, $s);
        if (! in_array($st->status, ['open', 'returned'], true)) return H::fail('Học kỳ này đã được nộp.', 409);
        $rows = H::roster($cls->id, $y, $s);
        $miss = array_values(array_filter($rows, fn ($x) => ! $x['conduct']));
        if ($miss) return H::fail('Còn ' . count($miss) . ' học sinh chưa xếp loại hạnh kiểm (vd: ' . implode(', ', array_map(fn ($x) => $x['name'], array_slice($miss, 0, 3))) . ').');
        $nocm = array_filter($rows, fn ($x) => trim((string) $x['comment']) === '');
        if (count($nocm) > 0 && ! $r->boolean('allow_no_comment')) return H::fail('Còn ' . count($nocm) . ' học sinh chưa có nhận xét. Bấm "Nhận xét tự động" hoặc xác nhận nộp không cần nhận xét.', 422);
        DB::table('hc_class_status')->updateOrInsert(['class_id' => $cls->id, 'school_year_id' => $y, 'semester' => $s],
            ['status' => 'submitted', 'submitted_by' => $a->name, 'submitted_at' => now(), 'reviewed_by' => null, 'reviewed_at' => null, 'review_note' => null]);
        H::log($cls->id, null, $y, $s, 'submit', 'Nộp kết quả hạnh kiểm ' . count($rows) . ' học sinh', $a);
        return H::ok(['status' => 'submitted']);
    }

    public function review(Request $r)
    {
        $c = $this->ctx($r); if (! is_array($c)) return $c; [$a, $y, $s, $cls] = $c;
        if (! H::isReviewer($a)) return H::fail('Chỉ Ban giám hiệu / giáo vụ được duyệt.', 403);
        $st = H::status($cls->id, $y, $s); $act = $r->input('action'); $note = trim((string) $r->input('note', ''));
        if ($act === 'reopen') {
            if ($st->status !== 'approved') return H::fail('Chỉ mở lại được kết quả đã duyệt.', 409);
            if ($note === '') return H::fail('Nhập lý do mở lại.');
            $new = 'returned';
        } elseif (in_array($act, ['approve', 'return'], true)) {
            if ($st->status !== 'submitted') return H::fail('Lớp này chưa nộp hoặc đã được xử lý.', 409);
            if ($act === 'return' && $note === '') return H::fail('Nhập lý do trả lại để GVCN chỉnh sửa.');
            $new = $act === 'approve' ? 'approved' : 'returned';
        } else return H::fail('Hành động không hợp lệ.');
        $synced = 0;
        DB::transaction(function () use ($cls, $y, $s, $a, $new, $note, &$synced) {
            DB::table('hc_class_status')->updateOrInsert(['class_id' => $cls->id, 'school_year_id' => $y, 'semester' => $s],
                ['status' => $new, 'reviewed_by' => $a->name, 'reviewed_at' => now(), 'review_note' => mb_substr($note, 0, 1000) ?: null]);
            if ($new === 'approved') $synced = H::syncConduct($cls->id, $y, $s);
        });
        H::log($cls->id, null, $y, $s, $act, $new === 'approved' ? "Duyệt, đã ghi $synced học sinh vào sổ hạnh kiểm (sm_conduct)" : $note, $a);
        return H::ok(['status' => $new, 'synced' => $synced]);
    }

    public function board(Request $r)
    {
        [$a, $y, $s] = $this->ctx($r, false);
        if (! H::isReviewer($a)) return H::fail('Chỉ Ban giám hiệu / giáo vụ xem được bảng tổng hợp.', 403);
        $rows = H::classes($a, $y)->map(function ($c) use ($y, $s) {
            $d = DB::table('hc_reviews')->where('class_id', $c->id)->where('school_year_id', $y)->where('semester', $s)->selectRaw("SUM(conduct='Tốt') t, SUM(conduct='Khá') k, SUM(conduct='Đạt') d, SUM(conduct='Chưa đạt') c, COUNT(conduct) n")->first();
            $st = H::status($c->id, $y, $s);
            return ['id' => $c->id, 'class' => $c->name, 'grade' => $c->grade, 'homeroom' => $c->homeroom,
                'students' => DB::table('sm_enrollments')->where('class_id', $c->id)->where('school_year_id', $y)->count(),
                'reviewed' => (int) $d->n, 'tot' => (int) $d->t, 'kha' => (int) $d->k, 'dat' => (int) $d->d, 'chua' => (int) $d->c,
                'status' => $st->status, 'submitted_at' => $st->submitted_at, 'reviewed_by' => $st->reviewed_by, 'review_note' => $st->review_note];
        })->values();
        return H::ok(['rows' => $rows]);
    }

    public function logs(Request $r)
    {
        $c = $this->ctx($r); if (! is_array($c)) return $c; [$a, $y, $s, $cls] = $c;
        return H::ok(DB::table('hc_logs as l')->leftJoin('sm_students as st', 'st.id', '=', 'l.student_id')->where('l.class_id', $cls->id)->where('l.school_year_id', $y)
            ->orderByDesc('l.id')->limit(120)->get(['l.action', 'l.detail', 'l.actor_name', 'l.semester', 'l.created_at', 'st.full_name as student']));
    }

    public function saveSettings(Request $r)
    {
        $a = H::actor($r);
        if (! H::isReviewer($a)) return H::fail('Chỉ Ban giám hiệu / giáo vụ được đổi quy tắc xếp loại.', 403);
        $in = $r->only(['base_score', 'thr_tot', 'thr_kha', 'thr_dat', 'discipline_cap', 'absent_days_cap', 'absent_cap_level']);
        foreach (['base_score', 'thr_tot', 'thr_kha', 'thr_dat', 'absent_days_cap'] as $k) if (isset($in[$k]) && (! is_numeric($in[$k]) || $in[$k] < 0 || $in[$k] > 100)) return H::fail("Giá trị $k phải từ 0 đến 100.");
        foreach (['discipline_cap', 'absent_cap_level'] as $k) if (isset($in[$k]) && ! in_array($in[$k], H::LEVELS, true)) return H::fail("Mức $k không hợp lệ.");
        $cur = array_merge(H::settings(), $in);
        if (! ($cur['thr_tot'] > $cur['thr_kha'] && $cur['thr_kha'] > $cur['thr_dat'])) return H::fail('Ngưỡng phải giảm dần: Tốt > Khá > Đạt.');
        foreach ($in as $k => $v) DB::table('hc_settings')->updateOrInsert(['skey' => $k], ['svalue' => (string) $v]);
        H::log(null, null, null, null, 'settings', json_encode($in, JSON_UNESCAPED_UNICODE), $a);
        return H::ok(H::settings());
    }
}
