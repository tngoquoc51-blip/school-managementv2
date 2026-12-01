<?php

namespace Modules\LessonNotes\Services;

use Carbon\Carbon;
use DomainException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Throwable;

/**
 * Giáo án của giáo viên (Cổng Giáo viên – /teacher/lesson-notes).
 *
 * Quy trình trạng thái:  draft ──nộp──▶ submitted ──duyệt──▶ approved
 *                                             └──trả lại──▶ returned ──sửa & nộp lại──▶ submitted
 * - Chỉ chủ giáo án được sửa khi trạng thái là draft hoặc returned.
 * - Tổ trưởng chuyên môn (sm_subject_groups.head_teacher_id) duyệt giáo án của các môn trong tổ.
 * - Chia sẻ: visibility = private | group (cùng tổ chuyên môn) | school (toàn trường); chỉ giáo án đã duyệt mới hiện ở Thư viện.
 * Mọi mốc thời gian dùng NOW() của MySQL để đồng bộ với các module khác.
 */
class LessonNoteService
{
    public const STATUS = [
        'draft' => 'Bản nháp', 'submitted' => 'Chờ duyệt', 'approved' => 'Đã duyệt', 'returned' => 'Cần chỉnh sửa',
    ];

    private const EDITABLE = ['draft', 'returned'];
    private const KEEP_VERSIONS = 30;

    private const FIELDS = [
        'title', 'unit_name', 'subject_id', 'grade', 'semester', 'week_no', 'lesson_no', 'periods', 'planned_date',
        'obj_knowledge', 'obj_competence', 'obj_quality', 'equipment', 'assessment', 'homework', 'reflection', 'tags',
    ];
    private const TEXT_FIELDS = ['unit_name', 'obj_knowledge', 'obj_competence', 'obj_quality', 'equipment', 'assessment', 'homework', 'reflection', 'tags', 'planned_date', 'lesson_no'];
    private const ACT_FIELDS = ['kind', 'title', 'minutes', 'goal', 'content', 'teacher_action', 'student_action', 'product', 'method'];

    /* ===================================================================
     *  TRỢ GIÚP CHUNG
     * =================================================================== */

    private function now(): string
    {
        return (string) DB::selectOne('SELECT NOW() AS n')->n;
    }

    private function clean(array $d): array
    {
        foreach ($d as $k => $v) {
            if (is_string($v)) {
                $v = trim($v);
                $d[$k] = ($v === '' && in_array($k, self::TEXT_FIELDS, true)) ? null : $v;
            }
        }
        return $d;
    }

    private function event(int $noteId, array $tc, string $action, ?string $note = null): void
    {
        DB::table('sm_lesson_note_events')->insert([
            'note_id' => $noteId, 'actor_id' => $tc['id'], 'actor_name' => $tc['name'], 'action' => $action,
            'note' => $note !== null && trim($note) !== '' ? mb_substr(trim($note), 0, 500) : null, 'created_at' => DB::raw('NOW()'),
        ]);
    }

    /** Gửi thông báo vào Trung tâm thông báo của một giáo viên (bảng sm_nt_items). Bỏ qua êm nếu module thông báo chưa cài. */
    private function notifyTeacher(int $teacherId, string $title, string $body, string $link, string $prio = 'normal'): void
    {
        if ($teacherId <= 0) {
            return;
        }
        try {
            DB::table('sm_nt_items')->insert([
                'kind' => 'event', 'priority' => $prio, 'title' => mb_substr($title, 0, 200), 'body' => $body, 'link' => $link,
                'audience' => 'teacher', 'teacher_id' => $teacherId, 'sender_name' => 'Giáo án', 'sender_role' => 'system',
                'pinned' => 0, 'status' => 'active', 'expires_at' => null, 'created_at' => gmdate('Y-m-d H:i:s'), 'updated_at' => gmdate('Y-m-d H:i:s'),
            ]);
        } catch (Throwable $e) {
            // chưa cài Trung tâm thông báo giáo viên: không làm hỏng thao tác chính
        }
    }

    /** Các tổ trưởng chuyên môn phụ trách một môn. */
    private function headsOfSubject(int $subjectId): array
    {
        $a = DB::table('sm_subject_groups as g')->join('sm_subject_group_subjects as gs', 'gs.group_id', '=', 'g.id')
            ->where('gs.subject_id', $subjectId)->whereNotNull('g.head_teacher_id')->pluck('g.head_teacher_id')->all();
        $b = DB::table('sm_subject_groups as g')->join('sm_subjects as s', 's.group_id', '=', 'g.id')
            ->where('s.id', $subjectId)->whereNotNull('g.head_teacher_id')->pluck('g.head_teacher_id')->all();
        return array_values(array_unique(array_map('intval', array_merge($a, $b))));
    }

    private function noteLink(int $id): string
    {
        return '/teacher/lesson-notes#tab=mine&note=' . $id;
    }

    /** Môn giáo viên được phép soạn: môn chính + các môn được phân công trong năm học hiện tại. */
    private function teachableSubjects(array $tc): array
    {
        $ids = DB::table('sm_class_subjects as cs')->join('sm_classes as c', 'c.id', '=', 'cs.class_id')
            ->where('cs.teacher_id', $tc['id'])->where('c.school_year_id', $tc['year_id'])->pluck('cs.subject_id')->all();
        $main = DB::table('sm_teachers')->where('id', $tc['id'])->value('main_subject_id');
        if ($main) {
            $ids[] = (int) $main;
        }
        return array_values(array_unique(array_map('intval', $ids)));
    }

    private function mustTeach(array $tc, int $subjectId): void
    {
        if (!in_array($subjectId, $this->teachableSubjects($tc), true)) {
            throw new DomainException('Bạn không được phân công giảng dạy môn này nên chưa thể soạn giáo án cho môn đó.');
        }
    }

    /** Các tổ chuyên môn mà giáo viên thuộc về (theo môn giảng dạy) hoặc làm tổ trưởng. */
    private function myGroupIds(array $tc): array
    {
        $subjects = $this->teachableSubjects($tc);
        $ids = $subjects ? array_merge(
            DB::table('sm_subject_group_subjects')->whereIn('subject_id', $subjects)->pluck('group_id')->all(),
            DB::table('sm_subjects')->whereIn('id', $subjects)->whereNotNull('group_id')->pluck('group_id')->all()
        ) : [];
        $heads = DB::table('sm_subject_groups')->where('head_teacher_id', $tc['id'])->pluck('id')->all();
        return array_values(array_unique(array_map('intval', array_merge($ids, $heads))));
    }

    private function headGroupIds(array $tc): array
    {
        return array_map('intval', DB::table('sm_subject_groups')->where('head_teacher_id', $tc['id'])->pluck('id')->all());
    }

    private function subjectsOfGroups(array $groupIds): array
    {
        if (!$groupIds) {
            return [];
        }
        $a = DB::table('sm_subject_group_subjects')->whereIn('group_id', $groupIds)->pluck('subject_id')->all();
        $b = DB::table('sm_subjects')->whereIn('group_id', $groupIds)->pluck('id')->all();
        return array_values(array_unique(array_map('intval', array_merge($a, $b))));
    }

    private function completeness(array $n, array $acts): int
    {
        $len = fn ($v) => mb_strlen(trim((string) ($v ?? '')));
        $s = 0;
        $s += $len($n['title'] ?? '') >= 5 ? 5 : 0;
        $s += $len($n['obj_knowledge'] ?? '') >= 15 ? 15 : 0;
        $s += $len($n['obj_competence'] ?? '') >= 15 ? 10 : 0;
        $s += $len($n['obj_quality'] ?? '') >= 10 ? 5 : 0;
        $s += $len($n['equipment'] ?? '') >= 10 ? 10 : 0;
        $s += $len($n['assessment'] ?? '') >= 10 ? 6 : 0;
        $s += $len($n['homework'] ?? '') >= 10 ? 5 : 0;
        $filled = 0;
        foreach (['start', 'learn', 'practice', 'apply'] as $k) {
            foreach ($acts as $a) {
                if (($a['kind'] ?? '') === $k && ($len($a['teacher_action'] ?? '') >= 10 || $len($a['content'] ?? '') >= 10)) {
                    $filled++;
                    break;
                }
            }
        }
        return min(100, $s + $filled * 11);
    }

    /* ===================================================================
     *  TẢI DỮ LIỆU
     * =================================================================== */

    private function mine(array $tc, bool $trash = false)
    {
        $q = DB::table('sm_lesson_notes as n')
            ->join('sm_subjects as s', 's.id', '=', 'n.subject_id')
            ->where('n.teacher_id', $tc['id'])->where('n.school_year_id', $tc['year_id']);
        return $trash ? $q->whereNotNull('n.deleted_at') : $q->whereNull('n.deleted_at');
    }

    private function listCols(): array
    {
        return [
            'n.id', 'n.code', 'n.title', 'n.unit_name', 'n.subject_id', 'n.grade', 'n.semester', 'n.week_no', 'n.lesson_no', 'n.periods',
            'n.planned_date', 'n.status', 'n.visibility', 'n.is_taught', 'n.taught_at', 'n.is_starred', 'n.version', 'n.completeness',
            'n.review_note', 'n.reviewer_name', 'n.reviewer_role', 'n.submitted_at', 'n.reviewed_at', 'n.updated_at', 'n.deleted_at', 'n.tags',
            's.name as subject', 's.color as subject_color',
            DB::raw('(SELECT COUNT(*) FROM sm_lesson_note_classes x WHERE x.note_id = n.id) AS class_count'),
            DB::raw('(SELECT COUNT(*) FROM sm_lesson_note_attachments x WHERE x.note_id = n.id) AS file_count'),
            DB::raw('(SELECT COUNT(*) FROM sm_lesson_note_activities x WHERE x.note_id = n.id) AS act_count'),
        ];
    }

    private function row(object $r, array $extra = []): array
    {
        $a = (array) $r;
        foreach (['id', 'subject_id', 'grade', 'semester', 'week_no', 'periods', 'version', 'completeness', 'class_count', 'file_count', 'act_count'] as $k) {
            if (array_key_exists($k, $a)) {
                $a[$k] = (int) $a[$k];
            }
        }
        foreach (['is_taught', 'is_starred'] as $k) {
            if (array_key_exists($k, $a)) {
                $a[$k] = (bool) $a[$k];
            }
        }
        if (array_key_exists('lesson_no', $a) && $a['lesson_no'] !== null) {
            $a['lesson_no'] = (int) $a['lesson_no'];
        }
        $a['status_label'] = self::STATUS[$a['status'] ?? 'draft'] ?? '';
        return array_merge($a, $extra);
    }

    private function currentWeek(array $tc): array
    {
        $year = DB::table('sm_school_years')->where('id', $tc['year_id'])->first();
        $sems = DB::table('sm_semesters')->where('school_year_id', $tc['year_id'])->orderBy('code')->get();
        $today = Carbon::today();
        $cur = $sems->firstWhere('is_current', 1);
        if (!$cur) {
            foreach ($sems as $s) {
                if ($s->start_date && $s->end_date && $today->between(Carbon::parse($s->start_date), Carbon::parse($s->end_date))) {
                    $cur = $s;
                    break;
                }
            }
        }
        $semester = $cur ? (int) $cur->code : 1;
        $start = $cur && $cur->start_date ? Carbon::parse($cur->start_date) : ($year && $year->start_date ? Carbon::parse($year->start_date) : $today->copy()->startOfYear());
        $week = max(1, min(40, intdiv(max(0, (int) $start->diffInDays($today, false)), 7) + 1));
        return ['semester' => $semester, 'week' => $week, 'year_label' => $year->label ?? '', 'semesters' => $sems->map(fn ($s) => ['code' => (int) $s->code, 'name' => $s->name])->all()];
    }

    public function meta(array $tc): array
    {
        $subjectIds = $this->teachableSubjects($tc);
        $subjects = $subjectIds ? DB::table('sm_subjects')->whereIn('id', $subjectIds)->orderBy('name')->get(['id', 'name', 'code', 'color'])
            ->map(fn ($s) => ['id' => (int) $s->id, 'name' => $s->name, 'code' => $s->code, 'color' => $s->color])->all() : [];

        $classes = DB::table('sm_class_subjects as cs')->join('sm_classes as c', 'c.id', '=', 'cs.class_id')
            ->where('cs.teacher_id', $tc['id'])->where('c.school_year_id', $tc['year_id'])
            ->orderBy('c.grade')->orderBy('c.name')->get(['c.id as class_id', 'c.name', 'c.grade', 'cs.subject_id'])
            ->map(fn ($c) => ['class_id' => (int) $c->class_id, 'name' => $c->name, 'grade' => (int) $c->grade, 'subject_id' => (int) $c->subject_id])->all();

        $heads = DB::table('sm_subject_groups')->where('head_teacher_id', $tc['id'])->get(['id', 'name', 'code', 'color'])
            ->map(fn ($g) => ['id' => (int) $g->id, 'name' => $g->name, 'code' => $g->code, 'color' => $g->color])->all();

        $cw = $this->currentWeek($tc);
        return [
            'teacher' => ['id' => $tc['id'], 'name' => $tc['name']],
            'year' => ['id' => $tc['year_id'], 'label' => $cw['year_label']],
            'semesters' => $cw['semesters'] ?: [['code' => 1, 'name' => 'Học kỳ 1'], ['code' => 2, 'name' => 'Học kỳ 2']],
            'current' => ['semester' => $cw['semester'], 'week' => $cw['week']],
            'subjects' => $subjects, 'classes' => $classes, 'grades' => [10, 11, 12],
            'statuses' => collect(self::STATUS)->map(fn ($label, $key) => ['key' => $key, 'label' => $label])->values()->all(),
            'is_head' => count($heads) > 0, 'head_groups' => $heads,
            'limits' => ['upload_mb' => 10],
        ];
    }

    public function overview(array $tc): array
    {
        $base = fn () => $this->mine($tc);
        $total = (int) $base()->count();
        $byStatus = $base()->selectRaw('n.status, COUNT(*) AS c')->groupBy('n.status')->pluck('c', 'status')->all();
        $taught = (int) $base()->where('n.is_taught', 1)->count();
        $avg = (int) round((float) $base()->avg('n.completeness'));
        $cw = $this->currentWeek($tc);

        $byWeek = $base()->where('n.semester', $cw['semester'])->selectRaw('n.week_no, COUNT(*) AS total, SUM(n.is_taught) AS taught')
            ->groupBy('n.week_no')->orderBy('n.week_no')->get()
            ->map(fn ($r) => ['week_no' => (int) $r->week_no, 'total' => (int) $r->total, 'taught' => (int) $r->taught])->all();

        $bySubject = $base()->selectRaw('s.name AS subject, s.color, COUNT(*) AS total, SUM(n.is_taught) AS taught')->groupBy('s.id', 's.name', 's.color')->orderByDesc('total')->get()
            ->map(fn ($r) => ['subject' => $r->subject, 'color' => $r->color, 'total' => (int) $r->total, 'taught' => (int) $r->taught])->all();

        $attention = $base()->where('n.status', 'returned')->orderByDesc('n.reviewed_at')->limit(6)->get($this->listCols())->map(fn ($r) => $this->row($r))->all();
        $recent = $base()->orderByDesc('n.updated_at')->limit(6)->get($this->listCols())->map(fn ($r) => $this->row($r))->all();
        $upcoming = $base()->where('n.is_taught', 0)->whereNotNull('n.planned_date')->whereRaw('n.planned_date >= CURDATE()')
            ->orderBy('n.planned_date')->limit(6)->get($this->listCols())->map(fn ($r) => $this->row($r))->all();
        $overdue = (int) $base()->where('n.is_taught', 0)->whereNotNull('n.planned_date')->whereRaw('n.planned_date < CURDATE()')->whereIn('n.status', ['draft', 'returned'])->count();

        $pending = 0;
        $heads = $this->headGroupIds($tc);
        if ($heads) {
            $pending = (int) DB::table('sm_lesson_notes')->whereNull('deleted_at')->where('status', 'submitted')->where('school_year_id', $tc['year_id'])
                ->whereIn('subject_id', $this->subjectsOfGroups($heads))->where('teacher_id', '!=', $tc['id'])->count();
        }
        $activity = DB::table('sm_lesson_note_events as e')->join('sm_lesson_notes as n', 'n.id', '=', 'e.note_id')
            ->where('n.teacher_id', $tc['id'])->whereNull('n.deleted_at')->orderByDesc('e.id')->limit(8)
            ->get(['e.id', 'e.action', 'e.note', 'e.actor_name', 'e.created_at', 'n.title', 'n.id as note_id'])
            ->map(fn ($e) => (array) $e)->all();

        return [
            'total' => $total, 'taught' => $taught, 'avg_completeness' => $avg, 'overdue' => $overdue, 'pending_review' => $pending,
            'starred' => (int) $base()->where('n.is_starred', 1)->count(),
            'by_status' => ['draft' => (int) ($byStatus['draft'] ?? 0), 'submitted' => (int) ($byStatus['submitted'] ?? 0), 'approved' => (int) ($byStatus['approved'] ?? 0), 'returned' => (int) ($byStatus['returned'] ?? 0)],
            'by_week' => $byWeek, 'by_subject' => $bySubject, 'attention' => $attention, 'recent' => $recent, 'upcoming' => $upcoming, 'activity' => $activity,
            'current' => ['semester' => $cw['semester'], 'week' => $cw['week']],
        ];
    }

    public function list(array $tc, array $f): array
    {
        $trash = !empty($f['trash']);
        $q = $this->mine($tc, $trash);
        if (!empty($f['q'])) {
            $like = '%' . str_replace(['%', '_'], ['\\%', '\\_'], trim($f['q'])) . '%';
            $q->where(fn ($w) => $w->where('n.title', 'like', $like)->orWhere('n.unit_name', 'like', $like)->orWhere('n.code', 'like', $like)->orWhere('n.tags', 'like', $like));
        }
        foreach (['subject_id' => 'n.subject_id', 'grade' => 'n.grade', 'semester' => 'n.semester', 'week_no' => 'n.week_no'] as $k => $col) {
            if (isset($f[$k]) && $f[$k] !== '') {
                $q->where($col, (int) $f[$k]);
            }
        }
        if (!empty($f['status']) && isset(self::STATUS[$f['status']])) {
            $q->where('n.status', $f['status']);
        }
        if (!empty($f['starred'])) {
            $q->where('n.is_starred', 1);
        }
        if (isset($f['taught']) && $f['taught'] !== '') {
            $q->where('n.is_taught', (int) $f['taught']);
        }
        $total = (clone $q)->count();
        $sorts = ['updated' => ['n.updated_at', 'desc'], 'week' => ['n.week_no', 'asc'], 'title' => ['n.title', 'asc'], 'planned' => ['n.planned_date', 'asc'], 'progress' => ['n.completeness', 'desc']];
        [$col, $dir] = $sorts[$f['sort'] ?? 'updated'] ?? $sorts['updated'];
        $per = max(1, min(200, (int) ($f['per_page'] ?? 12)));
        $page = max(1, (int) ($f['page'] ?? 1));
        $rows = $q->orderBy($col, $dir)->orderByDesc('n.id')->forPage($page, $per)->get($this->listCols())->map(fn ($r) => $this->row($r))->all();
        return ['rows' => $rows, 'meta' => ['total' => (int) $total, 'page' => $page, 'per_page' => $per, 'last_page' => max(1, (int) ceil($total / $per))]];
    }

    /** Tìm giáo án mà người dùng được xem: chủ sở hữu, tổ trưởng duyệt, hoặc người trong thư viện chia sẻ. */
    private function accessible(array $tc, int $id): ?array
    {
        $n = DB::table('sm_lesson_notes')->where('id', $id)->whereNull('deleted_at')->first();
        if (!$n) {
            return null;
        }
        if ((int) $n->teacher_id === $tc['id']) {
            return [$n, 'owner'];
        }
        $heads = $this->headGroupIds($tc);
        if ($heads && in_array((int) $n->subject_id, $this->subjectsOfGroups($heads), true) && $n->status !== 'draft') {
            return [$n, 'reviewer'];
        }
        if ($n->status === 'approved') {
            if ($n->visibility === 'school') {
                return [$n, 'viewer'];
            }
            if ($n->visibility === 'group' && array_intersect($this->subjectsOfGroups($this->myGroupIds($tc)), [(int) $n->subject_id])) {
                return [$n, 'viewer'];
            }
        }
        return null;
    }

    private function owned(array $tc, int $id, bool $withTrashed = false): ?object
    {
        $q = DB::table('sm_lesson_notes')->where('id', $id)->where('teacher_id', $tc['id']);
        return ($withTrashed ? $q : $q->whereNull('deleted_at'))->first();
    }

    private function mustEdit(object $n): void
    {
        if (!in_array($n->status, self::EDITABLE, true)) {
            throw new DomainException('Giáo án đang chờ duyệt hoặc đã được duyệt nên chưa sửa được. Hãy mở lại giáo án trước khi chỉnh sửa.');
        }
    }

    private function activitiesOf(int $noteId): array
    {
        return DB::table('sm_lesson_note_activities')->where('note_id', $noteId)->orderBy('position')->orderBy('id')->get()
            ->map(function ($a) {
                $a = (array) $a;
                $a['id'] = (int) $a['id'];
                $a['minutes'] = (int) $a['minutes'];
                $a['position'] = (int) $a['position'];
                unset($a['note_id']);
                return $a;
            })->all();
    }

    private function attachmentsOf(int $noteId): array
    {
        return DB::table('sm_lesson_note_attachments')->where('note_id', $noteId)->orderBy('id')->get()
            ->map(function ($a) {
                $a = (array) $a;
                $a['id'] = (int) $a['id'];
                $a['size_kb'] = (int) $a['size_kb'];
                // Tệp lưu ở kho riêng tư, chỉ tải được qua API có kiểm tra quyền (không có đường dẫn công khai).
                $a['href'] = $a['kind'] === 'link' ? $a['url'] : null;
                unset($a['note_id'], $a['file_path'], $a['disk']);
                return $a;
            })->all();
    }

    public function detail(array $tc, int $id, bool $asBgh = false): ?array
    {
        $acc = $asBgh ? $this->bghAccess($id) : $this->accessible($tc, $id);
        if (!$acc) {
            return null;
        }
        [$n, $mode] = $acc;
        $row = $this->row(DB::table('sm_lesson_notes as n')->join('sm_subjects as s', 's.id', '=', 'n.subject_id')->join('sm_teachers as t', 't.id', '=', 'n.teacher_id')
            ->where('n.id', $id)->first(array_merge(['n.*', 's.name as subject', 's.color as subject_color', 't.full_name as owner_name'])));
        $row['obj_knowledge'] = $n->obj_knowledge;
        $classes = DB::table('sm_lesson_note_classes as x')->join('sm_classes as c', 'c.id', '=', 'x.class_id')->where('x.note_id', $id)->orderBy('c.grade')->orderBy('c.name')
            ->get(['x.class_id', 'c.name', 'c.grade', 'x.taught_on', 'x.period', 'x.remark'])
            ->map(fn ($c) => ['class_id' => (int) $c->class_id, 'name' => $c->name, 'grade' => (int) $c->grade, 'taught_on' => $c->taught_on, 'period' => $c->period !== null ? (int) $c->period : null, 'remark' => $c->remark])->all();
        $events = DB::table('sm_lesson_note_events')->where('note_id', $id)->orderByDesc('id')->limit(40)->get(['id', 'actor_id', 'actor_name', 'action', 'note', 'created_at'])->map(fn ($e) => (array) $e)->all();
        $versions = $mode === 'owner'
            ? DB::table('sm_lesson_note_versions')->where('note_id', $id)->orderByDesc('version_no')->get(['version_no', 'change_note', 'created_by_name', 'created_at'])->map(fn ($v) => ['version_no' => (int) $v->version_no, 'change_note' => $v->change_note, 'created_by_name' => $v->created_by_name, 'created_at' => $v->created_at])->all()
            : [];
        $row['activities'] = $this->activitiesOf($id);
        $row['classes'] = $classes;
        $row['attachments'] = $this->attachmentsOf($id);
        $row['events'] = $events;
        $row['versions'] = $versions;
        $row['access'] = $mode;
        $row['can_edit'] = $mode === 'owner' && in_array($n->status, self::EDITABLE, true);
        $row['can_review'] = ($mode === 'reviewer' && $n->status === 'submitted' && (int) $n->teacher_id !== $tc['id']) || ($mode === 'bgh' && in_array($n->status, ['submitted', 'approved'], true));
        unset($row['teacher_id']);
        return $row;
    }

    /* ===================================================================
     *  SOẠN / SỬA
     * =================================================================== */

    private function snapshot(int $noteId): string
    {
        $n = (array) DB::table('sm_lesson_notes')->where('id', $noteId)->first();
        $data = array_intersect_key($n, array_flip(self::FIELDS));
        $data['activities'] = array_map(fn ($a) => array_intersect_key($a, array_flip(self::ACT_FIELDS)), $this->activitiesOf($noteId));
        $data['classes'] = DB::table('sm_lesson_note_classes')->where('note_id', $noteId)->get(['class_id', 'taught_on', 'period', 'remark'])->map(fn ($c) => (array) $c)->all();
        return json_encode($data, JSON_UNESCAPED_UNICODE);
    }

    private function writeVersion(int $noteId, array $tc, string $note): int
    {
        $ver = (int) DB::table('sm_lesson_notes')->where('id', $noteId)->value('version');
        $next = ((int) DB::table('sm_lesson_note_versions')->where('note_id', $noteId)->max('version_no')) + 1;
        $next = max($next, $ver);
        if (DB::table('sm_lesson_note_versions')->where('note_id', $noteId)->where('version_no', $next)->exists()) {
            $next++;
        }
        DB::table('sm_lesson_note_versions')->insert([
            'note_id' => $noteId, 'version_no' => $next, 'snapshot' => $this->snapshot($noteId), 'change_note' => mb_substr($note, 0, 255),
            'created_by' => $tc['id'], 'created_by_name' => $tc['name'], 'created_at' => DB::raw('NOW()'),
        ]);
        DB::table('sm_lesson_notes')->where('id', $noteId)->update(['version' => $next]);
        $old = DB::table('sm_lesson_note_versions')->where('note_id', $noteId)->orderByDesc('version_no')->skip(self::KEEP_VERSIONS)->take(1000)->pluck('id')->all();
        if ($old) {
            DB::table('sm_lesson_note_versions')->whereIn('id', $old)->delete();
        }
        return $next;
    }

    private function replaceActivities(int $noteId, array $acts): void
    {
        DB::table('sm_lesson_note_activities')->where('note_id', $noteId)->delete();
        $rows = [];
        foreach (array_values($acts) as $i => $a) {
            $a = $this->clean($a);
            $rows[] = [
                'note_id' => $noteId, 'position' => $i, 'kind' => $a['kind'] ?? 'custom', 'title' => mb_substr((string) ($a['title'] ?? 'Hoạt động ' . ($i + 1)), 0, 160) ?: 'Hoạt động ' . ($i + 1),
                'minutes' => max(0, min(90, (int) ($a['minutes'] ?? 5))), 'goal' => $a['goal'] ?? null, 'content' => $a['content'] ?? null,
                'teacher_action' => $a['teacher_action'] ?? null, 'student_action' => $a['student_action'] ?? null, 'product' => $a['product'] ?? null,
                'method' => isset($a['method']) ? mb_substr((string) $a['method'], 0, 255) : null,
            ];
        }
        if ($rows) {
            DB::table('sm_lesson_note_activities')->insert($rows);
        }
    }

    private function syncClasses(array $tc, int $noteId, int $subjectId, array $classes): void
    {
        $allowed = DB::table('sm_class_subjects as cs')->join('sm_classes as c', 'c.id', '=', 'cs.class_id')
            ->where('cs.teacher_id', $tc['id'])->where('cs.subject_id', $subjectId)->where('c.school_year_id', $tc['year_id'])->pluck('cs.class_id')->map(fn ($v) => (int) $v)->all();
        DB::table('sm_lesson_note_classes')->where('note_id', $noteId)->delete();
        $seen = [];
        foreach ($classes as $c) {
            $cid = (int) ($c['class_id'] ?? 0);
            if (!$cid || isset($seen[$cid])) {
                continue;
            }
            if (!in_array($cid, $allowed, true)) {
                throw new DomainException('Có lớp bạn không được phân công dạy môn này. Hãy bỏ lớp đó khỏi danh sách áp dụng.');
            }
            $seen[$cid] = 1;
            DB::table('sm_lesson_note_classes')->insert([
                'note_id' => $noteId, 'class_id' => $cid, 'taught_on' => !empty($c['taught_on']) ? $c['taught_on'] : null,
                'period' => !empty($c['period']) ? (int) $c['period'] : null, 'remark' => !empty($c['remark']) ? mb_substr((string) $c['remark'], 0, 255) : null,
            ]);
        }
    }

    private function template(int $id): ?array
    {
        $t = DB::table('sm_lesson_note_templates')->where('id', $id)->first();
        if (!$t) {
            return null;
        }
        $s = json_decode((string) $t->structure, true);
        return is_array($s) ? $s : null;
    }

    public function create(array $tc, array $d): int
    {
        $d = $this->clean($d);
        $subject = (int) $d['subject_id'];
        $this->mustTeach($tc, $subject);
        $cw = $this->currentWeek($tc);
        $tpl = !empty($d['template_id']) ? $this->template((int) $d['template_id']) : null;
        if (!empty($d['template_id']) && !$tpl) {
            throw new DomainException('Không tìm thấy mẫu giáo án đã chọn.');
        }
        $tpl = $tpl ?? [];
        $acts = $tpl['activities'] ?? [
            ['kind' => 'start', 'title' => 'Hoạt động 1: Mở đầu', 'minutes' => 5], ['kind' => 'learn', 'title' => 'Hoạt động 2: Hình thành kiến thức mới', 'minutes' => 20],
            ['kind' => 'practice', 'title' => 'Hoạt động 3: Luyện tập', 'minutes' => 12], ['kind' => 'apply', 'title' => 'Hoạt động 4: Vận dụng', 'minutes' => 8],
        ];

        $id = DB::transaction(function () use ($tc, $d, $subject, $cw, $tpl, $acts) {
            $id = (int) DB::table('sm_lesson_notes')->insertGetId([
                'code' => 'TMP-' . uniqid(), 'teacher_id' => $tc['id'], 'subject_id' => $subject, 'school_year_id' => $tc['year_id'],
                'semester' => (int) ($d['semester'] ?? $cw['semester']), 'grade' => (int) ($d['grade'] ?? 10), 'week_no' => (int) ($d['week_no'] ?? $cw['week']),
                'lesson_no' => $d['lesson_no'] ?? null, 'periods' => (int) ($d['periods'] ?? 1), 'title' => $d['title'], 'unit_name' => $d['unit_name'] ?? null,
                'planned_date' => $d['planned_date'] ?? null, 'template_id' => $d['template_id'] ?? null,
                'obj_knowledge' => $tpl['obj_knowledge'] ?? null, 'obj_competence' => $tpl['obj_competence'] ?? null, 'obj_quality' => $tpl['obj_quality'] ?? null,
                'equipment' => $tpl['equipment'] ?? null, 'assessment' => $tpl['assessment'] ?? null, 'homework' => $tpl['homework'] ?? null,
                'created_at' => DB::raw('NOW()'), 'updated_at' => DB::raw('NOW()'),
            ]);
            DB::table('sm_lesson_notes')->where('id', $id)->update(['code' => 'GA-' . date('Y') . '-' . str_pad((string) $id, 5, '0', STR_PAD_LEFT)]);
            $this->replaceActivities($id, $acts);
            if (!empty($d['classes']) && is_array($d['classes'])) {
                $this->syncClasses($tc, $id, $subject, $d['classes']);
            }
            $n = (array) DB::table('sm_lesson_notes')->where('id', $id)->first();
            DB::table('sm_lesson_notes')->where('id', $id)->update(['completeness' => $this->completeness($n, $this->activitiesOf($id))]);
            $this->writeVersion($id, $tc, 'Khởi tạo giáo án');
            $this->event($id, $tc, 'created', !empty($d['template_id']) ? 'Tạo từ mẫu giáo án' : 'Tạo giáo án mới');
            if (!empty($d['template_id'])) {
                DB::table('sm_lesson_note_templates')->where('id', (int) $d['template_id'])->increment('uses');
            }
            return $id;
        });
        return $id;
    }

    /** $manual = true: lưu thủ công → tạo phiên bản mới. $manual = false: tự động lưu nháp, không tạo phiên bản. */
    public function save(array $tc, int $id, array $d, bool $manual, ?string $changeNote = null): ?array
    {
        $n = $this->owned($tc, $id);
        if (!$n) {
            return null;
        }
        $this->mustEdit($n);
        $d = $this->clean($d);
        if (isset($d['subject_id'])) {
            $this->mustTeach($tc, (int) $d['subject_id']);
        }
        DB::transaction(function () use ($tc, $id, $d, $manual, $changeNote, $n) {
            $upd = array_intersect_key($d, array_flip(self::FIELDS));
            if ($upd) {
                DB::table('sm_lesson_notes')->where('id', $id)->update($upd);
            }
            if (isset($d['activities']) && is_array($d['activities'])) {
                $this->replaceActivities($id, $d['activities']);
            }
            if (isset($d['classes']) && is_array($d['classes'])) {
                $this->syncClasses($tc, $id, (int) ($d['subject_id'] ?? $n->subject_id), $d['classes']);
            }
            $fresh = (array) DB::table('sm_lesson_notes')->where('id', $id)->first();
            DB::table('sm_lesson_notes')->where('id', $id)->update(['completeness' => $this->completeness($fresh, $this->activitiesOf($id)), 'updated_at' => DB::raw('NOW()')]);
            if ($manual) {
                $v = $this->writeVersion($id, $tc, $changeNote ?: 'Lưu giáo án');
                $this->event($id, $tc, 'saved', 'Lưu phiên bản ' . $v . ($changeNote ? ': ' . $changeNote : ''));
            }
        });
        $r = DB::table('sm_lesson_notes')->where('id', $id)->first(['version', 'completeness', 'status', 'updated_at']);
        return ['version' => (int) $r->version, 'completeness' => (int) $r->completeness, 'status' => $r->status, 'updated_at' => $r->updated_at];
    }

    public function setVisibility(array $tc, int $id, string $v): ?bool
    {
        $n = $this->owned($tc, $id);
        if (!$n) {
            return null;
        }
        DB::table('sm_lesson_notes')->where('id', $id)->update(['visibility' => $v, 'updated_at' => DB::raw('NOW()')]);
        $this->event($id, $tc, 'shared', ['private' => 'Chuyển về riêng tư', 'group' => 'Chia sẻ cho tổ chuyên môn', 'school' => 'Chia sẻ toàn trường'][$v] ?? $v);
        return true;
    }

    public function toggleStar(array $tc, int $id): ?bool
    {
        $n = $this->owned($tc, $id);
        if (!$n) {
            return null;
        }
        $new = $n->is_starred ? 0 : 1;
        DB::table('sm_lesson_notes')->where('id', $id)->update(['is_starred' => $new]);
        return (bool) $new;
    }

    public function markTaught(array $tc, int $id, bool $taught, ?string $date, ?string $reflection): ?bool
    {
        $n = $this->owned($tc, $id);
        if (!$n) {
            return null;
        }
        $upd = ['is_taught' => $taught ? 1 : 0, 'taught_at' => $taught ? ($date ?: date('Y-m-d')) : null, 'updated_at' => DB::raw('NOW()')];
        if ($reflection !== null) {
            $upd['reflection'] = trim($reflection) === '' ? null : trim($reflection);
        }
        DB::table('sm_lesson_notes')->where('id', $id)->update($upd);
        $this->event($id, $tc, 'taught', $taught ? 'Đánh dấu đã dạy' . ($reflection ? ' và ghi rút kinh nghiệm' : '') : 'Bỏ đánh dấu đã dạy');
        return true;
    }

    /* ===================================================================
     *  NỘP – DUYỆT – MỞ LẠI
     * =================================================================== */

    public function submit(array $tc, int $id): ?bool
    {
        $n = $this->owned($tc, $id);
        if (!$n) {
            return null;
        }
        $this->mustEdit($n);
        $acts = $this->activitiesOf($id);
        $score = $this->completeness((array) $n, $acts);
        $missing = [];
        if (mb_strlen(trim((string) $n->obj_knowledge)) < 15) {
            $missing[] = 'mục tiêu kiến thức';
        }
        if (mb_strlen(trim((string) $n->equipment)) < 10) {
            $missing[] = 'thiết bị dạy học';
        }
        if (!collect($acts)->contains(fn ($a) => mb_strlen(trim((string) $a['teacher_action'])) >= 10 || mb_strlen(trim((string) $a['content'])) >= 10)) {
            $missing[] = 'nội dung các hoạt động';
        }
        if ($missing || $score < 60) {
            throw new DomainException('Giáo án mới hoàn thiện ' . $score . '%. Cần đạt tối thiểu 60% và có đủ: ' . ($missing ? implode(', ', $missing) : 'các mục chính') . '.');
        }
        DB::table('sm_lesson_notes')->where('id', $id)->update([
            'status' => 'submitted', 'submitted_at' => DB::raw('NOW()'), 'reviewer_id' => null, 'reviewer_name' => null, 'reviewer_role' => null, 'review_note' => null, 'reviewed_at' => null, 'completeness' => $score, 'updated_at' => DB::raw('NOW()'),
        ]);
        $this->event($id, $tc, 'submitted', 'Nộp giáo án để duyệt');
        $subj = (string) DB::table('sm_subjects')->where('id', $n->subject_id)->value('name');
        foreach (array_diff($this->headsOfSubject((int) $n->subject_id), [$tc['id']]) as $head) {
            $this->notifyTeacher($head, 'Giáo án chờ duyệt', $tc['name'] . ' vừa nộp giáo án “' . $n->title . '” (' . $subj . ', khối ' . $n->grade . ', tuần ' . $n->week_no . ').', '/teacher/lesson-notes#tab=review');
        }
        return true;
    }

    public function reopen(array $tc, int $id, ?string $note): ?bool
    {
        $n = $this->owned($tc, $id);
        if (!$n) {
            return null;
        }
        if (!in_array($n->status, ['submitted', 'approved'], true)) {
            throw new DomainException('Giáo án này đang ở trạng thái có thể chỉnh sửa.');
        }
        DB::table('sm_lesson_notes')->where('id', $id)->update(['status' => 'draft', 'visibility' => 'private', 'reviewer_role' => null, 'updated_at' => DB::raw('NOW()')]);
        $this->event($id, $tc, 'reopened', $note ?: 'Mở lại giáo án để chỉnh sửa');
        return true;
    }

    public function reviewQueue(array $tc, string $filter): array
    {
        $heads = $this->headGroupIds($tc);
        if (!$heads) {
            return ['rows' => [], 'counts' => ['submitted' => 0, 'decided' => 0], 'is_head' => false];
        }
        $subjects = $this->subjectsOfGroups($heads);
        $base = fn () => DB::table('sm_lesson_notes as n')->join('sm_subjects as s', 's.id', '=', 'n.subject_id')->join('sm_teachers as t', 't.id', '=', 'n.teacher_id')
            ->whereNull('n.deleted_at')->where('n.school_year_id', $tc['year_id'])->whereIn('n.subject_id', $subjects ?: [0])->where('n.teacher_id', '!=', $tc['id']);
        $q = $base();
        $filter === 'decided' ? $q->whereIn('n.status', ['approved', 'returned'])->whereNotNull('n.reviewed_at') : $q->where('n.status', 'submitted');
        $cols = array_merge($this->listCols(), ['t.full_name as owner_name', 't.code as owner_code']);
        $rows = $q->orderByDesc($filter === 'decided' ? 'n.reviewed_at' : 'n.submitted_at')->limit(100)->get($cols)->map(fn ($r) => $this->row($r))->all();
        return ['rows' => $rows, 'is_head' => true, 'counts' => [
            'submitted' => (int) $base()->where('n.status', 'submitted')->count(),
            'decided' => (int) $base()->whereIn('n.status', ['approved', 'returned'])->whereNotNull('n.reviewed_at')->count(),
        ]];
    }

    public function decide(array $tc, int $id, string $decision, ?string $note): ?bool
    {
        $acc = $this->accessible($tc, $id);
        if (!$acc || $acc[1] !== 'reviewer') {
            return null;
        }
        [$n] = $acc;
        if ($n->status !== 'submitted') {
            throw new DomainException('Giáo án này không còn ở trạng thái chờ duyệt.');
        }
        if ($decision === 'return' && trim((string) $note) === '') {
            throw new DomainException('Hãy ghi rõ nội dung cần chỉnh sửa để giáo viên biết đường sửa.');
        }
        $approve = $decision === 'approve';
        DB::table('sm_lesson_notes')->where('id', $id)->update([
            'status' => $approve ? 'approved' : 'returned', 'reviewer_id' => $tc['id'], 'reviewer_name' => $tc['name'], 'reviewer_role' => 'head',
            'review_note' => $note !== null && trim($note) !== '' ? mb_substr(trim($note), 0, 500) : null, 'reviewed_at' => DB::raw('NOW()'), 'updated_at' => DB::raw('NOW()'),
        ]);
        $this->event($id, $tc, $approve ? 'approved' : 'returned', $note ?: ($approve ? 'Đã duyệt giáo án' : 'Trả lại giáo án'));
        $this->notifyDecision($n, $approve, 'Tổ trưởng ' . $tc['name'], $note);
        return true;
    }

    public function comment(array $tc, int $id, string $text): ?bool
    {
        $acc = $this->accessible($tc, $id);
        if (!$acc || !in_array($acc[1], ['owner', 'reviewer'], true)) {
            return null;
        }
        $this->event($id, $tc, 'comment', $text);
        [$n, $mode] = $acc;
        $link = $this->noteLink($id);
        if ($mode === 'owner') {
            $to = $n->reviewer_id ? [(int) $n->reviewer_id] : $this->headsOfSubject((int) $n->subject_id);
            foreach (array_diff($to, [$tc['id']]) as $t) {
                $this->notifyTeacher($t, 'Trao đổi về giáo án', $tc['name'] . ' (' . $n->title . '): ' . mb_substr($text, 0, 160), '/teacher/lesson-notes#tab=review');
            }
        } else {
            $this->notifyTeacher((int) $n->teacher_id, 'Góp ý về giáo án “' . $n->title . '”', $tc['name'] . ': ' . mb_substr($text, 0, 160), $link);
        }
        return true;
    }

    /* ===================================================================
     *  NHÂN BẢN – XÓA – KHÔI PHỤC – PHIÊN BẢN
     * =================================================================== */

    public function cloneNote(array $tc, int $id, ?int $week): ?int
    {
        $acc = $this->accessible($tc, $id);
        if (!$acc) {
            return null;
        }
        [$src, $mode] = $acc;
        $this->mustTeach($tc, (int) $src->subject_id);
        $cw = $this->currentWeek($tc);
        return DB::transaction(function () use ($tc, $src, $mode, $week, $cw) {
            $new = (int) DB::table('sm_lesson_notes')->insertGetId([
                'code' => 'TMP-' . uniqid(), 'teacher_id' => $tc['id'], 'subject_id' => $src->subject_id, 'school_year_id' => $tc['year_id'], 'semester' => $cw['semester'],
                'grade' => $src->grade, 'week_no' => $week ?: $cw['week'], 'lesson_no' => $src->lesson_no, 'periods' => $src->periods,
                'title' => mb_substr($src->title . ($mode === 'owner' ? ' (bản sao)' : ''), 0, 200), 'unit_name' => $src->unit_name, 'template_id' => $src->template_id,
                'obj_knowledge' => $src->obj_knowledge, 'obj_competence' => $src->obj_competence, 'obj_quality' => $src->obj_quality, 'equipment' => $src->equipment,
                'assessment' => $src->assessment, 'homework' => $src->homework, 'tags' => $src->tags, 'completeness' => $src->completeness,
                'created_at' => DB::raw('NOW()'), 'updated_at' => DB::raw('NOW()'),
            ]);
            DB::table('sm_lesson_notes')->where('id', $new)->update(['code' => 'GA-' . date('Y') . '-' . str_pad((string) $new, 5, '0', STR_PAD_LEFT)]);
            $this->replaceActivities($new, array_map(fn ($a) => array_intersect_key($a, array_flip(self::ACT_FIELDS)), $this->activitiesOf((int) $src->id)));
            $this->writeVersion($new, $tc, 'Nhân bản từ ' . $src->code);
            $this->event($new, $tc, 'cloned', 'Nhân bản từ ' . $src->code . ($mode === 'owner' ? '' : ' (thư viện chung)'));
            return $new;
        });
    }

    public function remove(array $tc, int $id): ?bool
    {
        $n = $this->owned($tc, $id);
        if (!$n) {
            return null;
        }
        if ($n->status === 'submitted') {
            throw new DomainException('Giáo án đang chờ duyệt, hãy mở lại giáo án trước khi xóa.');
        }
        DB::table('sm_lesson_notes')->where('id', $id)->update(['deleted_at' => DB::raw('NOW()'), 'visibility' => 'private']);
        return true;
    }

    public function restore(array $tc, int $id): ?bool
    {
        $n = $this->owned($tc, $id, true);
        if (!$n || !$n->deleted_at) {
            return null;
        }
        DB::table('sm_lesson_notes')->where('id', $id)->update(['deleted_at' => null, 'updated_at' => DB::raw('NOW()')]);
        $this->event($id, $tc, 'restored', 'Khôi phục từ thùng rác');
        return true;
    }

    public function forceDelete(array $tc, int $id): ?bool
    {
        $n = $this->owned($tc, $id, true);
        if (!$n || !$n->deleted_at) {
            return null;
        }
        $files = DB::table('sm_lesson_note_attachments')->where('note_id', $id)->whereNotNull('file_path')->get(['file_path', 'disk']);
        DB::table('sm_lesson_notes')->where('id', $id)->delete();
        foreach ($files as $f) {
            Storage::disk($f->disk ?: 'public')->delete($f->file_path);
        }
        return true;
    }

    public function versionDetail(array $tc, int $id, int $no): ?array
    {
        if (!$this->owned($tc, $id)) {
            return null;
        }
        $v = DB::table('sm_lesson_note_versions')->where('note_id', $id)->where('version_no', $no)->first();
        if (!$v) {
            return null;
        }
        $s = json_decode((string) $v->snapshot, true) ?: [];
        return ['version_no' => (int) $v->version_no, 'change_note' => $v->change_note, 'created_by_name' => $v->created_by_name, 'created_at' => $v->created_at, 'snapshot' => $s];
    }

    public function restoreVersion(array $tc, int $id, int $no): ?array
    {
        $n = $this->owned($tc, $id);
        $v = $n ? DB::table('sm_lesson_note_versions')->where('note_id', $id)->where('version_no', $no)->first() : null;
        if (!$n || !$v) {
            return null;
        }
        $this->mustEdit($n);
        $s = json_decode((string) $v->snapshot, true);
        if (!is_array($s)) {
            throw new DomainException('Phiên bản này bị lỗi dữ liệu nên không khôi phục được.');
        }
        $payload = array_intersect_key($s, array_flip(self::FIELDS));
        $payload['activities'] = $s['activities'] ?? [];
        $payload['classes'] = $s['classes'] ?? [];
        try {
            $this->save($tc, $id, $payload, true, 'Khôi phục về phiên bản ' . $no);
        } catch (DomainException $e) {
            unset($payload['classes']);
            $this->save($tc, $id, $payload, true, 'Khôi phục về phiên bản ' . $no . ' (không gồm danh sách lớp)');
        }
        $this->event($id, $tc, 'restored', 'Khôi phục về phiên bản ' . $no);
        return $this->detail($tc, $id);
    }

    /* ===================================================================
     *  TỆP ĐÍNH KÈM
     * =================================================================== */

    public function addAttachment(array $tc, int $id, array $a): ?array
    {
        $n = $this->owned($tc, $id);
        if (!$n) {
            return null;
        }
        $this->mustEdit($n);
        if (DB::table('sm_lesson_note_attachments')->where('note_id', $id)->count() >= 20) {
            throw new DomainException('Mỗi giáo án đính kèm tối đa 20 tệp/liên kết.');
        }
        $aid = (int) DB::table('sm_lesson_note_attachments')->insertGetId([
            'note_id' => $id, 'kind' => $a['kind'], 'title' => mb_substr($a['title'], 0, 200), 'file_path' => $a['file_path'] ?? null, 'url' => $a['url'] ?? null,
            'mime' => $a['mime'] ?? null, 'size_kb' => (int) ($a['size_kb'] ?? 0), 'disk' => $a['disk'] ?? 'local', 'created_at' => DB::raw('NOW()'),
        ]);
        DB::table('sm_lesson_notes')->where('id', $id)->update(['updated_at' => DB::raw('NOW()')]);
        return collect($this->attachmentsOf($id))->firstWhere('id', $aid);
    }

    public function removeAttachment(array $tc, int $attId): ?bool
    {
        $a = DB::table('sm_lesson_note_attachments as a')->join('sm_lesson_notes as n', 'n.id', '=', 'a.note_id')
            ->where('a.id', $attId)->where('n.teacher_id', $tc['id'])->first(['a.id', 'a.file_path', 'a.disk', 'n.status', 'n.id as note_id']);
        if (!$a) {
            return null;
        }
        if (!in_array($a->status, self::EDITABLE, true)) {
            throw new DomainException('Giáo án đang chờ duyệt hoặc đã duyệt nên chưa xóa được tệp đính kèm.');
        }
        DB::table('sm_lesson_note_attachments')->where('id', $attId)->delete();
        if ($a->file_path) {
            Storage::disk($a->disk ?: 'public')->delete($a->file_path);
        }
        return true;
    }

    /* ===================================================================
     *  THƯ VIỆN CHUNG & MẪU
     * =================================================================== */

    public function library(array $tc, array $f): array
    {
        $groupSubjects = $this->subjectsOfGroups($this->myGroupIds($tc));
        $q = DB::table('sm_lesson_notes as n')->join('sm_subjects as s', 's.id', '=', 'n.subject_id')->join('sm_teachers as t', 't.id', '=', 'n.teacher_id')
            ->whereNull('n.deleted_at')->where('n.status', 'approved')->where('n.teacher_id', '!=', $tc['id'])
            ->where(function ($w) use ($groupSubjects) {
                $w->where('n.visibility', 'school');
                if ($groupSubjects) {
                    $w->orWhere(fn ($g) => $g->where('n.visibility', 'group')->whereIn('n.subject_id', $groupSubjects));
                }
            });
        if (!empty($f['q'])) {
            $like = '%' . str_replace(['%', '_'], ['\\%', '\\_'], trim($f['q'])) . '%';
            $q->where(fn ($w) => $w->where('n.title', 'like', $like)->orWhere('n.unit_name', 'like', $like)->orWhere('t.full_name', 'like', $like)->orWhere('n.tags', 'like', $like));
        }
        foreach (['subject_id' => 'n.subject_id', 'grade' => 'n.grade'] as $k => $col) {
            if (!empty($f[$k])) {
                $q->where($col, (int) $f[$k]);
            }
        }
        $total = (clone $q)->count();
        $per = max(1, min(60, (int) ($f['per_page'] ?? 12)));
        $page = max(1, (int) ($f['page'] ?? 1));
        $cols = array_merge($this->listCols(), ['t.full_name as owner_name']);
        $rows = $q->orderByDesc('n.reviewed_at')->orderByDesc('n.id')->forPage($page, $per)->get($cols)->map(fn ($r) => $this->row($r))->all();
        return ['rows' => $rows, 'meta' => ['total' => (int) $total, 'page' => $page, 'per_page' => $per, 'last_page' => max(1, (int) ceil($total / $per))]];
    }

    public function templates(array $tc): array
    {
        return DB::table('sm_lesson_note_templates as t')->leftJoin('sm_subjects as s', 's.id', '=', 't.subject_id')
            ->where(fn ($w) => $w->whereIn('t.scope', ['system', 'school'])->orWhere('t.teacher_id', $tc['id']))
            ->orderByRaw("FIELD(t.scope,'mine','school','system')")->orderBy('t.name')
            ->get(['t.id', 't.scope', 't.name', 't.description', 't.uses', 't.subject_id', 't.structure', 's.name as subject'])
            ->map(function ($t) {
                $s = json_decode((string) $t->structure, true) ?: [];
                $acts = $s['activities'] ?? [];
                return [
                    'id' => (int) $t->id, 'scope' => $t->scope, 'name' => $t->name, 'description' => $t->description, 'uses' => (int) $t->uses,
                    'subject_id' => $t->subject_id ? (int) $t->subject_id : null, 'subject' => $t->subject,
                    'activity_count' => count($acts), 'minutes' => array_sum(array_map(fn ($a) => (int) ($a['minutes'] ?? 0), $acts)),
                    'outline' => array_map(fn ($a) => ['title' => $a['title'] ?? '', 'minutes' => (int) ($a['minutes'] ?? 0)], $acts),
                ];
            })->all();
    }

    public function saveAsTemplate(array $tc, int $id, string $name, ?string $desc): ?int
    {
        $n = $this->owned($tc, $id);
        if (!$n) {
            return null;
        }
        $struct = [
            'obj_knowledge' => $n->obj_knowledge, 'obj_competence' => $n->obj_competence, 'obj_quality' => $n->obj_quality,
            'equipment' => $n->equipment, 'assessment' => $n->assessment, 'homework' => $n->homework,
            'activities' => array_map(fn ($a) => array_intersect_key($a, array_flip(self::ACT_FIELDS)), $this->activitiesOf($id)),
        ];
        return (int) DB::table('sm_lesson_note_templates')->insertGetId([
            'teacher_id' => $tc['id'], 'subject_id' => $n->subject_id, 'scope' => 'mine', 'name' => mb_substr($name, 0, 120), 'description' => $desc ? mb_substr($desc, 0, 300) : null,
            'structure' => json_encode($struct, JSON_UNESCAPED_UNICODE), 'created_at' => DB::raw('NOW()'), 'updated_at' => DB::raw('NOW()'),
        ]);
    }

    public function deleteTemplate(array $tc, int $id): ?bool
    {
        $t = DB::table('sm_lesson_note_templates')->where('id', $id)->where('teacher_id', $tc['id'])->where('scope', 'mine')->first();
        if (!$t) {
            return null;
        }
        DB::table('sm_lesson_note_templates')->where('id', $id)->delete();
        return true;
    }

    /* ===================================================================
     *  THÔNG BÁO KẾT QUẢ DUYỆT
     * =================================================================== */

    private function notifyDecision(object $n, bool $approve, string $who, ?string $note): void
    {
        $this->notifyTeacher(
            (int) $n->teacher_id,
            $approve ? 'Giáo án đã được duyệt' : 'Giáo án cần chỉnh sửa',
            $who . ($approve ? ' đã duyệt' : ' đã trả lại') . ' giáo án “' . $n->title . '”.' . ($note ? ' Ghi chú: ' . mb_substr($note, 0, 200) : ''),
            $this->noteLink((int) $n->id)
        );
    }

    /* ===================================================================
     *  BAN GIÁM HIỆU (HT / PHT / Quản trị) – /bgh/lesson-notes
     * =================================================================== */

    private function currentYearId(): int
    {
        return (int) (DB::table('sm_school_years')->where('is_current', 1)->value('id') ?: DB::table('sm_school_years')->max('id'));
    }

    private function bghAccess(int $id): ?array
    {
        $n = DB::table('sm_lesson_notes')->where('id', $id)->whereNull('deleted_at')->where('status', '!=', 'draft')->first();
        return $n ? [$n, 'bgh'] : null;
    }

    /** Giáo án đã nộp trở lên của toàn trường (bản nháp là riêng tư của giáo viên nên Ban giám hiệu không thấy). */
    private function bghBase()
    {
        return DB::table('sm_lesson_notes as n')->join('sm_subjects as s', 's.id', '=', 'n.subject_id')->join('sm_teachers as t', 't.id', '=', 'n.teacher_id')
            ->whereNull('n.deleted_at')->where('n.school_year_id', $this->currentYearId())->where('n.status', '!=', 'draft');
    }

    public function bghMeta(): array
    {
        $year = DB::table('sm_school_years')->where('id', $this->currentYearId())->first();
        return [
            'year' => ['id' => (int) ($year->id ?? 0), 'label' => $year->label ?? ''],
            'subjects' => DB::table('sm_subjects')->orderBy('name')->get(['id', 'name'])->map(fn ($s) => ['id' => (int) $s->id, 'name' => $s->name])->all(),
            'groups' => DB::table('sm_subject_groups')->orderBy('name')->get(['id', 'name'])->map(fn ($g) => ['id' => (int) $g->id, 'name' => $g->name])->all(),
            'grades' => [10, 11, 12],
        ];
    }

    public function bghOverview(): array
    {
        $by = $this->bghBase()->selectRaw('n.status, COUNT(*) AS c')->groupBy('n.status')->pluck('c', 'status')->all();
        $total = array_sum(array_map('intval', $by));
        $bySubject = $this->bghBase()->selectRaw('s.name AS subject, COUNT(*) AS total, SUM(n.status = \'approved\') AS approved, SUM(n.status = \'submitted\') AS pending')
            ->groupBy('s.id', 's.name')->orderByDesc('total')->limit(12)->get()
            ->map(fn ($r) => ['subject' => $r->subject, 'total' => (int) $r->total, 'approved' => (int) $r->approved, 'pending' => (int) $r->pending])->all();
        $oldest = $this->bghBase()->where('n.status', 'submitted')->orderBy('n.submitted_at')->limit(8)->get(array_merge($this->listCols(), ['t.full_name as owner_name', 't.code as owner_code']))
            ->map(fn ($r) => $this->row($r))->all();
        return [
            'total' => (int) $total,
            'by_status' => ['submitted' => (int) ($by['submitted'] ?? 0), 'approved' => (int) ($by['approved'] ?? 0), 'returned' => (int) ($by['returned'] ?? 0)],
            'waiting_3d' => (int) $this->bghBase()->where('n.status', 'submitted')->whereRaw('n.submitted_at < DATE_SUB(NOW(), INTERVAL 3 DAY)')->count(),
            'avg_completeness' => (int) round((float) $this->bghBase()->avg('n.completeness')),
            'teachers_with_notes' => (int) $this->bghBase()->distinct()->count('n.teacher_id'),
            'teachers_total' => (int) DB::table('sm_teachers')->count(),
            'taught' => (int) $this->bghBase()->where('n.is_taught', 1)->count(),
            'by_subject' => $bySubject, 'oldest_pending' => $oldest,
        ];
    }

    public function bghList(array $f): array
    {
        $q = $this->bghBase();
        if (!empty($f['q'])) {
            $like = '%' . str_replace(['%', '_'], ['\\%', '\\_'], trim($f['q'])) . '%';
            $q->where(fn ($w) => $w->where('n.title', 'like', $like)->orWhere('n.unit_name', 'like', $like)->orWhere('n.code', 'like', $like)->orWhere('t.full_name', 'like', $like));
        }
        if (!empty($f['status']) && isset(self::STATUS[$f['status']]) && $f['status'] !== 'draft') {
            $q->where('n.status', $f['status']);
        }
        foreach (['subject_id' => 'n.subject_id', 'grade' => 'n.grade'] as $k => $col) {
            if (!empty($f[$k])) {
                $q->where($col, (int) $f[$k]);
            }
        }
        if (!empty($f['group_id'])) {
            $q->whereIn('n.subject_id', $this->subjectsOfGroups([(int) $f['group_id']]) ?: [0]);
        }
        $total = (clone $q)->count();
        $per = max(1, min(100, (int) ($f['per_page'] ?? 15)));
        $page = max(1, (int) ($f['page'] ?? 1));
        $order = ($f['status'] ?? '') === 'submitted' || empty($f['status']) ? 'n.submitted_at' : 'n.reviewed_at';
        $rows = $q->orderByRaw("FIELD(n.status,'submitted','returned','approved')")->orderBy($order)->orderByDesc('n.id')->forPage($page, $per)
            ->get(array_merge($this->listCols(), ['t.full_name as owner_name', 't.code as owner_code']))->map(fn ($r) => $this->row($r))->all();
        return ['rows' => $rows, 'meta' => ['total' => (int) $total, 'page' => $page, 'per_page' => $per, 'last_page' => max(1, (int) ceil($total / $per))]];
    }

    /** Ban giám hiệu duyệt hoặc trả lại. Có thể trả lại cả giáo án tổ trưởng đã duyệt; chỉ duyệt được giáo án đang chờ. */
    public function bghDecide(array $actor, int $id, string $decision, ?string $note): ?bool
    {
        $acc = $this->bghAccess($id);
        if (!$acc) {
            return null;
        }
        [$n] = $acc;
        $approve = $decision === 'approve';
        if ($approve && $n->status !== 'submitted') {
            throw new DomainException('Chỉ duyệt được giáo án đang ở trạng thái chờ duyệt.');
        }
        if (!$approve && !in_array($n->status, ['submitted', 'approved'], true)) {
            throw new DomainException('Giáo án này không ở trạng thái có thể trả lại.');
        }
        if (!$approve && trim((string) $note) === '') {
            throw new DomainException('Hãy ghi rõ nội dung cần chỉnh sửa để giáo viên biết đường sửa.');
        }
        DB::table('sm_lesson_notes')->where('id', $id)->update([
            'status' => $approve ? 'approved' : 'returned', 'reviewer_id' => null, 'reviewer_name' => $actor['name'], 'reviewer_role' => 'bgh',
            'review_note' => $note !== null && trim($note) !== '' ? mb_substr(trim($note), 0, 500) : null, 'reviewed_at' => DB::raw('NOW()'), 'updated_at' => DB::raw('NOW()'),
        ]);
        $this->event($id, $actor, $approve ? 'approved' : 'returned', ($approve ? 'Ban giám hiệu duyệt: ' : 'Ban giám hiệu trả lại: ') . ($note ?: ($approve ? 'Đạt yêu cầu' : '')));
        $this->notifyDecision($n, $approve, 'Ban giám hiệu', $note);
        return true;
    }

    public function bghComment(array $actor, int $id, string $text): ?bool
    {
        $acc = $this->bghAccess($id);
        if (!$acc) {
            return null;
        }
        [$n] = $acc;
        $this->event($id, $actor, 'comment', $text);
        $this->notifyTeacher((int) $n->teacher_id, 'Góp ý của Ban giám hiệu', '“' . $n->title . '”: ' . mb_substr($text, 0, 160), $this->noteLink($id));
        return true;
    }

    /* ===================================================================
     *  TẢI TỆP ĐÍNH KÈM (kho riêng tư, kiểm tra quyền từng lần tải)
     * =================================================================== */

    /** @return array{disk:string,path:string,name:string,mime:?string}|null */
    public function attachmentFor(?array $tc, int $attId, bool $asBgh = false): ?array
    {
        $a = DB::table('sm_lesson_note_attachments')->where('id', $attId)->where('kind', 'file')->first();
        if (!$a || !$a->file_path) {
            return null;
        }
        $ok = $asBgh ? (bool) $this->bghAccess((int) $a->note_id) : ($tc && $this->accessible($tc, (int) $a->note_id));
        if (!$ok) {
            return null;
        }
        $ext = pathinfo((string) $a->file_path, PATHINFO_EXTENSION);
        $name = $a->title;
        if ($ext && strtolower(pathinfo($name, PATHINFO_EXTENSION)) !== strtolower($ext)) {
            $name .= '.' . $ext;
        }
        return ['disk' => $a->disk ?: 'public', 'path' => $a->file_path, 'name' => $name, 'mime' => $a->mime];
    }

    /* ===================================================================
     *  LỊCH DẠY THEO THỜI KHÓA BIỂU
     * =================================================================== */

    private function mondayOf(array $tc, int $semester, int $week): Carbon
    {
        $sem = DB::table('sm_semesters')->where('school_year_id', $tc['year_id'])->where('code', $semester)->first();
        $year = DB::table('sm_school_years')->where('id', $tc['year_id'])->first();
        $start = $sem && $sem->start_date ? Carbon::parse($sem->start_date) : ($year && $year->start_date ? Carbon::parse($year->start_date) : Carbon::today()->startOfYear());
        return $start->copy()->startOfWeek(Carbon::MONDAY)->addWeeks(max(0, $week - 1));
    }

    /**
     * Lịch dạy của giáo viên trong một tuần, ghép với giáo án đã gắn vào từng tiết.
     * sm_timetable.weekday: thứ 2 = 2 … thứ 7 = 7.
     */
    public function agenda(array $tc, int $semester, int $week, ?int $subjectId = null): array
    {
        $monday = $this->mondayOf($tc, $semester, $week);
        $sunday = $monday->copy()->addDays(6);
        $q = DB::table('sm_timetable as tt')->join('sm_class_subjects as cs', 'cs.id', '=', 'tt.class_subject_id')->join('sm_classes as c', 'c.id', '=', 'tt.class_id')
            ->join('sm_subjects as s', 's.id', '=', 'cs.subject_id')->leftJoin('sm_periods as p', 'p.id', '=', 'tt.period')
            ->where('cs.teacher_id', $tc['id'])->where('c.school_year_id', $tc['year_id']);
        if ($subjectId) {
            $q->where('cs.subject_id', $subjectId);
        }
        $slots = $q->orderBy('tt.weekday')->orderBy('tt.period')->get(['tt.weekday', 'tt.period', 'c.id as class_id', 'c.name as class_name', 'c.grade', 's.id as subject_id', 's.name as subject', 'p.start_time', 'p.end_time']);

        $links = DB::table('sm_lesson_note_classes as x')->join('sm_lesson_notes as n', 'n.id', '=', 'x.note_id')
            ->where('n.teacher_id', $tc['id'])->whereNull('n.deleted_at')->whereBetween('x.taught_on', [$monday->toDateString(), $sunday->toDateString()])
            ->get(['x.note_id', 'x.class_id', 'x.taught_on', 'x.period', 'n.title', 'n.status', 'n.completeness', 'n.is_taught']);
        $map = [];
        foreach ($links as $l) {
            $map[$l->class_id . '|' . $l->taught_on . '|' . (int) $l->period] = $l;
        }

        $cands = DB::table('sm_lesson_notes')->where('teacher_id', $tc['id'])->where('school_year_id', $tc['year_id'])->whereNull('deleted_at')
            ->where('semester', $semester)->where('week_no', $week)->orderByDesc('updated_at')->get(['id', 'title', 'subject_id', 'grade', 'status'])
            ->map(fn ($n) => ['id' => (int) $n->id, 'title' => $n->title, 'subject_id' => (int) $n->subject_id, 'grade' => (int) $n->grade, 'status' => $n->status])->all();

        $labels = [2 => 'Thứ hai', 3 => 'Thứ ba', 4 => 'Thứ tư', 5 => 'Thứ năm', 6 => 'Thứ sáu', 7 => 'Thứ bảy'];
        $today = Carbon::today()->toDateString();
        $days = [];
        $stats = ['slots' => 0, 'linked' => 0, 'missing' => 0];
        foreach ($labels as $wd => $label) {
            $date = $monday->copy()->addDays($wd - 2)->toDateString();
            $items = [];
            foreach ($slots as $sl) {
                if ((int) $sl->weekday !== $wd) {
                    continue;
                }
                $hit = $map[$sl->class_id . '|' . $date . '|' . (int) $sl->period] ?? null;
                $stats['slots']++;
                $hit ? $stats['linked']++ : $stats['missing']++;
                $items[] = [
                    'period' => (int) $sl->period, 'start' => $sl->start_time ? substr($sl->start_time, 0, 5) : null, 'end' => $sl->end_time ? substr($sl->end_time, 0, 5) : null,
                    'class_id' => (int) $sl->class_id, 'class_name' => $sl->class_name, 'grade' => (int) $sl->grade, 'subject_id' => (int) $sl->subject_id, 'subject' => $sl->subject,
                    'date' => $date, 'late' => $date < $today && !$hit,
                    'note' => $hit ? ['id' => (int) $hit->note_id, 'title' => $hit->title, 'status' => $hit->status, 'completeness' => (int) $hit->completeness, 'is_taught' => (bool) $hit->is_taught] : null,
                ];
            }
            $days[] = ['weekday' => $wd, 'label' => $label, 'date' => $date, 'is_today' => $date === $today, 'slots' => $items];
        }
        return [
            'week' => ['no' => $week, 'semester' => $semester, 'from' => $monday->toDateString(), 'to' => $sunday->toDateString()],
            'days' => $days, 'stats' => $stats, 'candidates' => $cands,
        ];
    }

    /** Gắn giáo án vào một tiết trong thời khóa biểu (không đổi nội dung nên làm được cả khi giáo án đã khóa). */
    public function linkSlot(array $tc, int $id, int $classId, string $date, int $period): ?bool
    {
        $n = $this->owned($tc, $id);
        if (!$n) {
            return null;
        }
        $ok = DB::table('sm_class_subjects as cs')->join('sm_classes as c', 'c.id', '=', 'cs.class_id')->where('cs.teacher_id', $tc['id'])->where('cs.class_id', $classId)
            ->where('cs.subject_id', $n->subject_id)->where('c.school_year_id', $tc['year_id'])->exists();
        if (!$ok) {
            throw new DomainException('Bạn không được phân công dạy môn của giáo án này ở lớp đã chọn.');
        }
        $taken = DB::table('sm_lesson_note_classes as x')->join('sm_lesson_notes as o', 'o.id', '=', 'x.note_id')->where('o.teacher_id', $tc['id'])->whereNull('o.deleted_at')
            ->where('x.class_id', $classId)->where('x.taught_on', $date)->where('x.period', $period)->where('x.note_id', '!=', $id)->value('o.title');
        if ($taken) {
            throw new DomainException('Tiết này đã gắn với giáo án “' . $taken . '”. Hãy gỡ giáo án đó khỏi tiết trước khi gắn giáo án khác.');
        }
        DB::table('sm_lesson_note_classes')->updateOrInsert(['note_id' => $id, 'class_id' => $classId], ['taught_on' => $date, 'period' => $period]);
        DB::table('sm_lesson_notes')->where('id', $id)->update(['planned_date' => $n->planned_date ?: $date, 'updated_at' => DB::raw('NOW()')]);
        return true;
    }

    public function unlinkSlot(array $tc, int $id, int $classId): ?bool
    {
        if (!$this->owned($tc, $id)) {
            return null;
        }
        DB::table('sm_lesson_note_classes')->where('note_id', $id)->where('class_id', $classId)->update(['taught_on' => null, 'period' => null]);
        return true;
    }
}
