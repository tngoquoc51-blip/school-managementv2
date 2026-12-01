<?php

namespace Modules\NoticeCenter\Services;

use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Modules\Catalog\Exceptions\CatalogException;
use Modules\Catalog\Services\AuditService;
use Modules\NoticeCenter\Support\NoticeMeta;
use Modules\Roster\Services\RosterSupport;

/**
 * Theo dõi học lực từng học sinh theo điểm thật trong sm_grades.
 * Mỗi học sinh có đúng MỘT dòng cho mỗi (năm học, kỳ) trong ntc_learning_tracking (khóa UNIQUE).
 * Mức học lực theo Thông tư 22/2021/TT-BGDĐT: Tốt / Khá / Đạt / Chưa đạt.
 */
class LearningService
{
    public function __construct(private AuditService $audit, private RosterSupport $support, private NoticeService $notices) {}

    // ───────────── Tính toán ─────────────

    /** @param array<string,float> $scores mã môn => điểm */
    public static function classify(array $scores): ?string
    {
        if (count($scores) < 6) {
            return count($scores) ? 'Chưa đạt' : null;
        }
        $min = min($scores);
        $mv = fn (float $t) => ($scores['TOAN'] ?? -1) >= $t || ($scores['VAN'] ?? -1) >= $t;
        $cnt = fn (float $t) => count(array_filter($scores, fn ($v) => $v >= $t));

        if ($cnt(8.0) >= 6 && $mv(8.0) && $min >= 6.5) return 'Tốt';
        if ($cnt(6.5) >= 6 && $mv(6.5) && $min >= 5.0) return 'Khá';
        if ($cnt(5.0) >= 6 && $mv(5.0) && $min >= 3.5) return 'Đạt';

        return 'Chưa đạt';
    }

    private static function risk(?string $level, ?float $avg, int $weak, int $failing, ?float $trend, ?string $conduct): string
    {
        if ($level === 'Chưa đạt' || $failing > 0 || ($avg !== null && $avg < 5.0) || $conduct === 'Chưa đạt') return 'high';
        if ($weak >= 2 || ($trend !== null && $trend <= -1.0) || ($level === 'Đạt' && $avg !== null && $avg < 6.0)) return 'watch';

        return 'none';
    }

    /** Tính lại toàn bộ học lực của một năm học từ bảng điểm. Giữ nguyên ghi chú theo dõi (follow_*). */
    public function sync(int $yearId): array
    {
        $enroll = DB::table('sm_enrollments as e')->join('sm_classes as c', 'c.id', '=', 'e.class_id')->where('e.school_year_id', $yearId)
            ->get(['e.student_id', 'e.class_id', 'c.grade', 'c.homeroom_teacher_id']);
        if ($enroll->isEmpty()) {
            throw new CatalogException('Năm học này chưa có học sinh nào được xếp lớp.', 422);
        }
        $codes = DB::table('sm_subjects')->pluck('code', 'id');
        $conduct = DB::table('sm_conduct')->where('school_year_id', $yearId)->get()->keyBy('student_id');

        // $tbm[student][sem][subject_code] = điểm
        $tbm = [];
        foreach (DB::table('sm_grades')->where('school_year_id', $yearId)->whereNotNull('tbm')->get(['student_id', 'semester', 'subject_id', 'tbm']) as $g) {
            $tbm[$g->student_id][(int) $g->semester][$codes[$g->subject_id] ?? ('M' . $g->subject_id)] = (float) $g->tbm;
        }

        $now = now();
        $rows = [];
        foreach ($enroll as $en) {
            $sid = (int) $en->student_id;
            $s1 = $tbm[$sid][1] ?? [];
            $s2 = $tbm[$sid][2] ?? [];
            $all = [];
            foreach (array_unique(array_merge(array_keys($s1), array_keys($s2))) as $code) {
                $all[$code] = isset($s1[$code], $s2[$code]) ? round(($s1[$code] + 2 * $s2[$code]) / 3, 1) : ($s1[$code] ?? $s2[$code]);
            }
            foreach ([1 => $s1, 2 => $s2, 3 => $all] as $sem => $scores) {
                if (! $scores) continue;
                ksort($scores);
                $avg = round(array_sum($scores) / count($scores), 2);
                $rows[$sem][$sid] = [
                    'student_id' => $sid, 'school_year_id' => $yearId, 'semester' => $sem, 'class_id' => (int) $en->class_id, 'homeroom_teacher_id' => $en->homeroom_teacher_id,
                    'avg_score' => $avg, 'subjects_count' => count($scores), 'weak_subjects' => count(array_filter($scores, fn ($v) => $v < 5.0)),
                    'failing_subjects' => count(array_filter($scores, fn ($v) => $v < 3.5)), 'academic_level' => self::classify($scores),
                    'conduct' => $conduct[$sid]->{['', 'hk1', 'hk2', 'year_result'][$sem]} ?? null,
                    'score_hash' => sha1(implode('|', array_map(fn ($k, $v) => "$k:" . number_format($v, 1), array_keys($scores), $scores))),
                    '_grade' => (int) $en->grade, '_sum' => array_sum($scores),
                ];
            }
        }

        $out = [];
        foreach ($rows as $sem => $list) {
            // xếp hạng duy nhất: ĐTB giảm dần → tổng điểm giảm dần → mã học sinh tăng dần
            uasort($list, fn ($a, $b) => [$b['avg_score'], $b['_sum'], $a['student_id']] <=> [$a['avg_score'], $a['_sum'], $b['student_id']]);
            $school = 0; $perClass = []; $perGrade = [];
            foreach ($list as $sid => &$r) {
                $r['school_rank'] = ++$school;
                $r['class_rank'] = $perClass[$r['class_id']] = ($perClass[$r['class_id']] ?? 0) + 1;
                $r['grade_rank'] = $perGrade[$r['_grade']] = ($perGrade[$r['_grade']] ?? 0) + 1;
            }
            unset($r);
            $rows[$sem] = $list;
        }
        foreach ($rows as $sem => &$list) {
            foreach ($list as $sid => &$r) {
                $prev = $sem === 1 ? null : ($rows[1][$sid]['avg_score'] ?? null);
                $r['prev_avg'] = $prev;
                $r['trend'] = $prev !== null ? round($r['avg_score'] - $prev, 2) : null;
                $r['risk_level'] = self::risk($r['academic_level'], $r['avg_score'], $r['weak_subjects'], $r['failing_subjects'], $r['trend'], $r['conduct']);
                $r['computed_at'] = $now;
                unset($r['_grade'], $r['_sum']);
                $out[] = $r;
            }
            unset($r);
        }
        unset($list);

        $update = ['class_id', 'homeroom_teacher_id', 'avg_score', 'subjects_count', 'weak_subjects', 'failing_subjects', 'academic_level', 'conduct', 'class_rank', 'grade_rank', 'school_rank', 'prev_avg', 'trend', 'risk_level', 'score_hash', 'computed_at'];
        DB::transaction(function () use ($out, $update, $yearId, $enroll) {
            foreach (array_chunk($out, 300) as $chunk) {
                DB::table('ntc_learning_tracking')->upsert($chunk, ['student_id', 'school_year_id', 'semester'], $update);
            }
            // dọn dòng của học sinh không còn học trong năm này
            DB::table('ntc_learning_tracking')->where('school_year_id', $yearId)->whereNotIn('student_id', $enroll->pluck('student_id'))->delete();
        });

        $dup = $this->integrity($yearId);
        $this->audit->record('student', 0, 'Đồng bộ học lực ' . DB::table('sm_school_years')->where('id', $yearId)->value('label'), 'sync', null, ['rows' => count($out), 'students' => $enroll->count(), 'duplicates' => $dup['duplicate_groups']]);

        return ['rows' => count($out), 'students' => $enroll->count(), 'integrity' => $dup];
    }

    /** Kiểm tra: không có hai học sinh nào cùng một bảng điểm trong cùng năm học + kỳ. */
    public function integrity(int $yearId): array
    {
        $total = DB::table('ntc_learning_tracking')->where('school_year_id', $yearId)->count();
        $students = DB::table('sm_enrollments')->where('school_year_id', $yearId)->count();
        $withTracking = DB::table('ntc_learning_tracking')->where('school_year_id', $yearId)->distinct()->count('student_id');
        $groups = DB::table('ntc_learning_tracking as t')->where('t.school_year_id', $yearId)->whereNotNull('t.score_hash')->groupBy('t.semester', 't.score_hash')->havingRaw('COUNT(*) > 1')
            ->selectRaw('t.semester, t.score_hash, COUNT(*) c, GROUP_CONCAT(t.student_id) ids')->get();
        $detail = [];
        foreach ($groups->take(20) as $g) {
            $ids = explode(',', $g->ids);
            $detail[] = ['semester' => (int) $g->semester, 'students' => DB::table('sm_students')->whereIn('id', $ids)->get(['id', 'code', 'full_name'])->map(fn ($s) => (array) $s)->all()];
        }
        // dòng trùng khóa (không thể xảy ra nhờ UNIQUE, vẫn kiểm để chắc chắn)
        $dupKeys = DB::table('ntc_learning_tracking')->where('school_year_id', $yearId)->groupBy('student_id', 'semester')->havingRaw('COUNT(*) > 1')->get()->count();

        return [
            'ok' => $groups->isEmpty() && $dupKeys === 0, 'students_enrolled' => $students, 'students_tracked' => $withTracking, 'rows' => $total,
            'duplicate_groups' => $groups->count(), 'duplicate_keys' => $dupKeys, 'duplicates' => $detail, 'missing' => max(0, $students - $withTracking),
            'checked_at' => now()->toDateTimeString(),
        ];
    }

    // ───────────── Truy vấn ─────────────

    private function sem(?int $s): int
    {
        return in_array($s, [1, 2, 3], true) ? $s : 3;
    }

    public function summary(int $yearId, int $sem): array
    {
        $sem = $this->sem($sem);
        $t = DB::table('ntc_learning_tracking')->where('school_year_id', $yearId)->where('semester', $sem);
        $level = (clone $t)->selectRaw('academic_level l, COUNT(*) c')->groupBy('academic_level')->pluck('c', 'l');
        $risk = (clone $t)->selectRaw('risk_level r, COUNT(*) c')->groupBy('risk_level')->pluck('c', 'r');
        $follow = (clone $t)->where('risk_level', '!=', 'none')->selectRaw('follow_status f, COUNT(*) c')->groupBy('follow_status')->pluck('c', 'f');
        $avg = (clone $t)->avg('avg_score');
        $grade = DB::table('ntc_learning_tracking as t')->join('sm_classes as c', 'c.id', '=', 't.class_id')->where('t.school_year_id', $yearId)->where('t.semester', $sem)
            ->groupBy('c.grade')->orderBy('c.grade')->selectRaw('c.grade, COUNT(*) n, AVG(t.avg_score) avg, SUM(t.risk_level = "high") high')->get()
            ->map(fn ($g) => ['grade' => (int) $g->grade, 'students' => (int) $g->n, 'avg' => round((float) $g->avg, 2), 'high' => (int) $g->high])->all();
        $computed = (clone $t)->max('computed_at');

        return [
            'year_id' => $yearId, 'semester' => $sem, 'tracked' => (int) (clone $t)->count(), 'enrolled' => DB::table('sm_enrollments')->where('school_year_id', $yearId)->count(),
            'avg' => $avg ? round((float) $avg, 2) : null,
            'levels' => collect(NoticeMeta::LEVELS)->map(fn ($l) => ['label' => $l, 'count' => (int) ($level[$l] ?? 0)])->all(),
            'risk' => ['high' => (int) ($risk['high'] ?? 0), 'watch' => (int) ($risk['watch'] ?? 0), 'none' => (int) ($risk['none'] ?? 0)],
            'follow' => ['none' => (int) ($follow['none'] ?? 0), 'open' => (int) ($follow['open'] ?? 0), 'contacted' => (int) ($follow['contacted'] ?? 0), 'resolved' => (int) ($follow['resolved'] ?? 0)],
            'by_grade' => $grade, 'computed_at' => $computed,
        ];
    }

    /** 18 giáo viên chủ nhiệm: mỗi lớp một thẻ, kèm số liệu học lực của đúng lớp đó. */
    public function homerooms(int $yearId, int $sem): array
    {
        $sem = $this->sem($sem);
        $classes = DB::table('sm_classes as c')->leftJoin('sm_teachers as t', 't.id', '=', 'c.homeroom_teacher_id')->leftJoin('sm_subjects as sub', 'sub.id', '=', 't.main_subject_id')
            ->where('c.school_year_id', $yearId)->orderBy('c.grade')->orderBy('c.name')
            ->get(['c.id', 'c.grade', 'c.name', 'c.homeroom_teacher_id', 't.full_name as teacher_name', 't.code as teacher_code', 't.gender as teacher_gender', 'sub.name as teacher_subject']);

        $stats = DB::table('ntc_learning_tracking')->where('school_year_id', $yearId)->where('semester', $sem)->groupBy('class_id')
            ->selectRaw("class_id, COUNT(*) n, AVG(avg_score) avg, SUM(academic_level='Tốt') good, SUM(academic_level='Khá') fair, SUM(academic_level='Đạt') ok, SUM(academic_level='Chưa đạt') bad,
                SUM(risk_level='high') high, SUM(risk_level='watch') watch, SUM(risk_level!='none' AND follow_status IN ('open','contacted')) following, SUM(risk_level!='none' AND follow_status='none') untouched")->get()->keyBy('class_id');
        $size = DB::table('sm_enrollments')->where('school_year_id', $yearId)->groupBy('class_id')->selectRaw('class_id, COUNT(*) n')->pluck('n', 'class_id');
        $notice = DB::table('ntc_recipients as r')->join('ntc_notifications as n', 'n.id', '=', 'r.notification_id')->where('n.status', 'sent')->where('r.recipient_type', 'student')
            ->groupBy('r.class_id')->selectRaw('r.class_id, COUNT(DISTINCT n.id) notices, COUNT(*) total, SUM(r.read_at IS NOT NULL) read_count')->get()->keyBy('class_id');

        return $classes->map(function ($c) use ($stats, $size, $notice) {
            $s = $stats[$c->id] ?? null;
            $nt = $notice[$c->id] ?? null;

            return [
                'class_id' => (int) $c->id, 'class_name' => $c->name, 'grade' => (int) $c->grade, 'students' => (int) ($size[$c->id] ?? 0),
                'teacher_id' => $c->homeroom_teacher_id ? (int) $c->homeroom_teacher_id : null, 'teacher_name' => $c->teacher_name, 'teacher_code' => $c->teacher_code,
                'teacher_gender' => $c->teacher_gender, 'teacher_subject' => $c->teacher_subject,
                'tracked' => $s ? (int) $s->n : 0, 'avg' => $s ? round((float) $s->avg, 2) : null,
                'levels' => ['Tốt' => (int) ($s->good ?? 0), 'Khá' => (int) ($s->fair ?? 0), 'Đạt' => (int) ($s->ok ?? 0), 'Chưa đạt' => (int) ($s->bad ?? 0)],
                'high' => (int) ($s->high ?? 0), 'watch' => (int) ($s->watch ?? 0), 'following' => (int) ($s->following ?? 0), 'untouched' => (int) ($s->untouched ?? 0),
                'notices' => (int) ($nt->notices ?? 0), 'read_rate' => $nt && $nt->total ? round($nt->read_count / $nt->total * 100, 1) : null,
            ];
        })->all();
    }

    private function trackingQuery(int $yearId, int $sem)
    {
        return DB::table('sm_enrollments as e')->join('sm_classes as c', 'c.id', '=', 'e.class_id')->join('sm_students as s', 's.id', '=', 'e.student_id')
            ->leftJoin('ntc_learning_tracking as t', fn ($j) => $j->on('t.student_id', '=', 'e.student_id')->on('t.school_year_id', '=', 'e.school_year_id')->where('t.semester', $sem))
            ->where('e.school_year_id', $yearId)
            ->selectRaw('s.id as student_id, s.code, s.full_name, s.gender, c.id as class_id, c.name as class_name, c.grade, t.id as tracking_id, t.avg_score, t.academic_level, t.conduct, t.class_rank, t.grade_rank, t.school_rank,
                t.weak_subjects, t.failing_subjects, t.subjects_count, t.trend, t.risk_level, t.follow_status, t.follow_note, t.followed_by, t.followed_at');
    }

    private function trackRow(object $r): array
    {
        return [
            'student_id' => (int) $r->student_id, 'code' => $r->code, 'full_name' => $r->full_name, 'gender' => $r->gender, 'class_id' => (int) $r->class_id, 'class_name' => $r->class_name, 'grade' => (int) $r->grade,
            'tracking_id' => $r->tracking_id ? (int) $r->tracking_id : null, 'avg_score' => $r->avg_score !== null ? (float) $r->avg_score : null, 'academic_level' => $r->academic_level, 'conduct' => $r->conduct,
            'class_rank' => $r->class_rank ? (int) $r->class_rank : null, 'grade_rank' => $r->grade_rank ? (int) $r->grade_rank : null, 'school_rank' => $r->school_rank ? (int) $r->school_rank : null,
            'weak_subjects' => (int) $r->weak_subjects, 'failing_subjects' => (int) $r->failing_subjects, 'subjects_count' => (int) $r->subjects_count,
            'trend' => $r->trend !== null ? (float) $r->trend : null, 'risk_level' => $r->risk_level ?? 'none', 'follow_status' => $r->follow_status ?? 'none',
            'follow_note' => $r->follow_note, 'followed_by' => $r->followed_by, 'followed_at' => $r->followed_at,
        ];
    }

    private function applyFilters($q, array $f): void
    {
        foreach (['class_id' => 'c.id', 'grade' => 'c.grade'] as $k => $col) {
            if (! empty($f[$k])) $q->where($col, (int) $f[$k]);
        }
        if (! empty($f['level'])) $q->where('t.academic_level', $f['level']);
        if (! empty($f['risk'])) $q->where('t.risk_level', $f['risk']);
        if (! empty($f['follow'])) $q->where('t.follow_status', $f['follow']);
        if (! empty($f['search'])) {
            $like = '%' . addcslashes(trim((string) $f['search']), '%_\\') . '%';
            $q->where(fn ($w) => $w->where('s.full_name', 'like', $like)->orWhere('s.code', 'like', $like));
        }
    }

    public function schoolTracking(int $yearId, int $sem, array $f, int $perPage): LengthAwarePaginator
    {
        $sem = $this->sem($sem);
        $q = $this->trackingQuery($yearId, $sem);
        $this->applyFilters($q, $f);
        $sorts = ['school_rank' => 't.school_rank', 'avg_score' => 't.avg_score', 'full_name' => 's.full_name', 'class_name' => 'c.name', 'trend' => 't.trend'];
        $col = $sorts[$f['sort'] ?? ''] ?? 't.school_rank';
        $dir = ($f['dir'] ?? 'asc') === 'desc' ? 'desc' : 'asc';
        $page = $q->orderByRaw("$col IS NULL")->orderBy($col, $dir)->orderBy('s.id')->paginate($perPage);
        $page->setCollection($page->getCollection()->map(fn ($r) => $this->trackRow($r)));

        return $page;
    }

    public function classTracking(int $classId, int $sem): array
    {
        $sem = $this->sem($sem);
        $c = DB::table('sm_classes as c')->leftJoin('sm_teachers as t', 't.id', '=', 'c.homeroom_teacher_id')->where('c.id', $classId)
            ->first(['c.id', 'c.name', 'c.grade', 'c.school_year_id', 'c.homeroom_teacher_id', 't.full_name as teacher_name', 't.code as teacher_code']);
        if (! $c) throw new CatalogException('Không tìm thấy lớp.', 404);

        $rows = $this->trackingQuery((int) $c->school_year_id, $sem)->where('e.class_id', $classId)->orderByRaw('t.class_rank IS NULL')->orderBy('t.class_rank')->orderBy('s.full_name')->get()->map(fn ($r) => $this->trackRow($r))->all();
        $subjectAvg = DB::table('sm_grades as g')->join('sm_subjects as s', 's.id', '=', 'g.subject_id')->where('g.class_id', $classId)->where('g.school_year_id', $c->school_year_id)
            ->when($sem !== 3, fn ($q) => $q->where('g.semester', $sem))->whereNotNull('g.tbm')->groupBy('s.id', 's.name', 's.sort_order')->orderBy('s.sort_order')
            ->selectRaw('s.name, AVG(g.tbm) avg, SUM(g.tbm < 5) weak')->get()->map(fn ($r) => ['subject' => $r->name, 'avg' => round((float) $r->avg, 2), 'weak' => (int) $r->weak])->all();

        return ['class' => ['id' => (int) $c->id, 'name' => $c->name, 'grade' => (int) $c->grade, 'year_id' => (int) $c->school_year_id, 'teacher_id' => $c->homeroom_teacher_id, 'teacher_name' => $c->teacher_name, 'teacher_code' => $c->teacher_code],
            'students' => $rows, 'subject_avg' => $subjectAvg];
    }

    /** Hồ sơ học lực của MỘT học sinh: điểm từng môn, so với lớp, lịch sử các kỳ, thông báo đã nhận. */
    public function studentDetail(int $studentId, int $yearId, int $sem): array
    {
        $sem = $this->sem($sem);
        $s = DB::table('sm_students')->where('id', $studentId)->first();
        if (! $s) throw new CatalogException('Không tìm thấy học sinh.', 404);
        $en = DB::table('sm_enrollments as e')->join('sm_classes as c', 'c.id', '=', 'e.class_id')->leftJoin('sm_teachers as t', 't.id', '=', 'c.homeroom_teacher_id')
            ->where('e.student_id', $studentId)->where('e.school_year_id', $yearId)->first(['c.id as class_id', 'c.name as class_name', 'c.grade', 't.full_name as teacher_name', 't.code as teacher_code']);

        $grades = DB::table('sm_grades as g')->join('sm_subjects as sub', 'sub.id', '=', 'g.subject_id')->where('g.student_id', $studentId)->where('g.school_year_id', $yearId)->orderBy('sub.sort_order')
            ->get(['sub.id as subject_id', 'sub.name as subject', 'sub.kind', 'g.semester', 'g.tx1', 'g.tx2', 'g.tx3', 'g.tx4', 'g.gk', 'g.ck', 'g.tbm', 'g.assessment']);
        $classAvg = $en ? DB::table('sm_grades')->where('class_id', $en->class_id)->where('school_year_id', $yearId)->whereNotNull('tbm')->groupBy('subject_id', 'semester')->selectRaw('subject_id, semester, AVG(tbm) a')->get() : collect();
        $ca = [];
        foreach ($classAvg as $r) $ca[$r->subject_id][(int) $r->semester] = round((float) $r->a, 2);

        $bySub = [];
        foreach ($grades as $g) {
            $r = &$bySub[$g->subject_id];
            $r['subject'] = $g->subject; $r['kind'] = $g->kind;
            $r['sem' . $g->semester] = ['tx' => array_values(array_filter([$g->tx1, $g->tx2, $g->tx3, $g->tx4], fn ($v) => $v !== null)), 'gk' => $g->gk, 'ck' => $g->ck, 'tbm' => $g->tbm !== null ? (float) $g->tbm : null, 'assessment' => $g->assessment];
            $r['class_avg1'] = $ca[$g->subject_id][1] ?? null; $r['class_avg2'] = $ca[$g->subject_id][2] ?? null;
            unset($r);
        }

        $history = DB::table('ntc_learning_tracking as t')->join('sm_school_years as y', 'y.id', '=', 't.school_year_id')->where('t.student_id', $studentId)->orderBy('y.start_date')->orderBy('t.semester')
            ->get(['y.label as year_label', 't.school_year_id', 't.semester', 't.avg_score', 't.academic_level', 't.conduct', 't.class_rank', 't.risk_level'])->map(fn ($r) => (array) $r)->all();

        $current = $this->trackingQuery($yearId, $sem)->where('e.student_id', $studentId)->first();
        $received = DB::table('ntc_recipients as r')->join('ntc_notifications as n', 'n.id', '=', 'r.notification_id')->where('r.recipient_type', 'student')->where('r.recipient_id', $studentId)->where('n.status', 'sent')
            ->orderByDesc('n.sent_at')->limit(8)->get(['n.id', 'n.code', 'n.title', 'n.category', 'n.priority', 'n.sent_at', 'r.read_at', 'r.ack_at'])->map(fn ($r) => (array) $r)->all();

        return [
            'student' => ['id' => (int) $s->id, 'code' => $s->code, 'full_name' => $s->full_name, 'gender' => $s->gender, 'birth_date' => $s->birth_date],
            'class' => $en ? (array) $en : null, 'tracking' => $current ? $this->trackRow($current) : null,
            'subjects' => array_values($bySub), 'history' => $history, 'notices' => $received,
        ];
    }

    public function updateFollow(int $trackingId, string $status, ?string $note): array
    {
        if (! in_array($status, ['none', 'open', 'contacted', 'resolved'], true)) throw new CatalogException('Trạng thái theo dõi không hợp lệ.', 422);
        $t = DB::table('ntc_learning_tracking as t')->join('sm_students as s', 's.id', '=', 't.student_id')->where('t.id', $trackingId)->first(['t.*', 's.full_name', 's.code']);
        if (! $t) throw new CatalogException('Không tìm thấy bản ghi theo dõi.', 404);
        $user = Auth::user();
        $by = $user ? mb_substr((string) ($user->name ?? $user->username ?? ''), 0, 100) : null;
        DB::table('ntc_learning_tracking')->where('id', $trackingId)->update(['follow_status' => $status, 'follow_note' => $note !== null ? mb_substr($note, 0, 500) : null, 'followed_by' => $by, 'followed_at' => now()]);
        $this->audit->record('student', (int) $t->student_id, "{$t->full_name} ({$t->code})", 'follow', ['follow_status' => $t->follow_status], ['follow_status' => $status, 'note' => $note]);

        return ['follow_status' => $status, 'follow_note' => $note, 'followed_by' => $by, 'followed_at' => now()->toDateTimeString()];
    }

    // ───────────── Gửi thông báo cá nhân hóa ─────────────

    /** Mỗi học sinh một thông báo riêng, nội dung lấy từ chính điểm của em đó (không dùng chung nội dung). */
    public function sendAlerts(int $yearId, int $sem, array $studentIds, bool $includeHomeroom): array
    {
        $sem = $this->sem($sem);
        $yearLabel = (string) DB::table('sm_school_years')->where('id', $yearId)->value('label');
        $semLabel = NoticeMeta::SEMESTERS[$sem];
        $rows = $this->trackingQuery($yearId, $sem)->whereIn('e.student_id', array_slice(array_unique($studentIds), 0, 200))->whereNotNull('t.id')->get();
        if ($rows->isEmpty()) throw new CatalogException('Chưa có dữ liệu học lực của các học sinh đã chọn. Hãy bấm “Đồng bộ học lực” trước.', 422);

        $weakBy = [];
        foreach (DB::table('sm_grades as g')->join('sm_subjects as sub', 'sub.id', '=', 'g.subject_id')->where('g.school_year_id', $yearId)->whereIn('g.student_id', $rows->pluck('student_id'))
            ->when($sem !== 3, fn ($q) => $q->where('g.semester', $sem))->whereNotNull('g.tbm')->where('g.tbm', '<', 5.0)->orderBy('sub.sort_order')->get(['g.student_id', 'sub.name', 'g.tbm']) as $g) {
            $weakBy[$g->student_id][$g->name] = (float) $g->tbm;
        }

        $created = 0; $ids = [];
        foreach ($rows as $r) {
            $weak = $weakBy[$r->student_id] ?? [];
            $weakTxt = $weak ? implode(', ', array_map(fn ($n, $v) => "$n (" . number_format($v, 1) . ')', array_keys($weak), $weak)) : 'không có môn nào dưới 5.0';
            $trend = $r->trend !== null ? ($r->trend >= 0 ? ' (tăng ' : ' (giảm ') . number_format(abs((float) $r->trend), 2) . ' điểm so với kỳ trước)' : '';
            $body = "Em {$r->full_name} (mã {$r->code}, lớp {$r->class_name}) – kết quả {$semLabel}, năm học {$yearLabel}:\n"
                . "• Điểm trung bình: " . number_format((float) $r->avg_score, 2) . $trend . "\n"
                . "• Học lực: {$r->academic_level}" . ($r->conduct ? " · Hạnh kiểm: {$r->conduct}" : '') . "\n"
                . "• Xếp hạng: {$r->class_rank} trong lớp · {$r->grade_rank} trong khối\n"
                . "• Môn cần cải thiện: {$weakTxt}\n\n"
                . 'Đề nghị gia đình liên hệ giáo viên chủ nhiệm để được hỗ trợ kịp thời.';
            $aud = ['type' => 'students', 'student_ids' => [(int) $r->student_id], 'include_homeroom' => $includeHomeroom, 'semester' => $sem];
            $nid = DB::table('ntc_notifications')->insertGetId([
                'title' => mb_substr("Cảnh báo kết quả học tập {$semLabel} – {$r->full_name}", 0, 255), 'body' => $body, 'category' => 'academic', 'priority' => $r->risk_level === 'high' ? 'urgent' : 'high',
                'status' => 'draft', 'audience_type' => 'students', 'audience_filter' => json_encode($aud, JSON_UNESCAPED_UNICODE), 'school_year_id' => $yearId, 'require_ack' => 1,
                'sender_id' => Auth::id(), 'sender_name' => Auth::user() ? mb_substr((string) (Auth::user()->name ?? Auth::user()->username ?? ''), 0, 120) : null, 'created_at' => now(), 'updated_at' => now(),
            ]);
            DB::table('ntc_notifications')->where('id', $nid)->update(['code' => 'TB' . date('Y') . '-' . str_pad((string) $nid, 4, '0', STR_PAD_LEFT)]);
            $this->notices->dispatch($nid);
            if ($r->follow_status === 'none') {
                DB::table('ntc_learning_tracking')->where('id', $r->tracking_id)->update(['follow_status' => 'open', 'followed_at' => now(), 'followed_by' => 'Hệ thống (đã gửi cảnh báo)']);
            }
            $created++; $ids[] = $nid;
        }

        return ['created' => $created, 'notice_ids' => $ids];
    }

    /** Một thông báo cho từng GVCN: tóm tắt học sinh cần hỗ trợ trong chính lớp của thầy/cô. */
    public function sendHomeroomDigest(int $yearId, int $sem, array $classIds): array
    {
        $sem = $this->sem($sem);
        $semLabel = NoticeMeta::SEMESTERS[$sem];
        $yearLabel = (string) DB::table('sm_school_years')->where('id', $yearId)->value('label');
        $classes = DB::table('sm_classes')->where('school_year_id', $yearId)->when($classIds, fn ($q) => $q->whereIn('id', $classIds))->whereNotNull('homeroom_teacher_id')->orderBy('grade')->orderBy('name')->get();
        if ($classes->isEmpty()) throw new CatalogException('Các lớp đã chọn chưa có giáo viên chủ nhiệm.', 422);

        $created = 0;
        foreach ($classes as $c) {
            $list = DB::table('ntc_learning_tracking as t')->join('sm_students as s', 's.id', '=', 't.student_id')->where('t.school_year_id', $yearId)->where('t.semester', $sem)->where('t.class_id', $c->id)
                ->where('t.risk_level', '!=', 'none')->orderByRaw("t.risk_level = 'high' DESC")->orderBy('t.avg_score')->limit(15)->get(['s.full_name', 's.code', 't.avg_score', 't.academic_level', 't.weak_subjects', 't.risk_level']);
            $stat = DB::table('ntc_learning_tracking')->where('school_year_id', $yearId)->where('semester', $sem)->where('class_id', $c->id)->selectRaw('COUNT(*) n, AVG(avg_score) a, SUM(risk_level="high") h, SUM(risk_level="watch") w')->first();
            if (! $stat || ! $stat->n) continue;
            $lines = $list->map(fn ($x, $i) => ($i + 1) . ". {$x->full_name} ({$x->code}) – ĐTB " . number_format((float) $x->avg_score, 2) . ", {$x->academic_level}, {$x->weak_subjects} môn dưới 5.0" . ($x->risk_level === 'high' ? ' [cần hỗ trợ ngay]' : ' [theo dõi]'))->implode("\n");
            $body = "Báo cáo học lực lớp {$c->name} – {$semLabel}, năm học {$yearLabel}:\n• Sĩ số có điểm: {$stat->n} · ĐTB lớp: " . number_format((float) $stat->a, 2) . "\n• Cần hỗ trợ ngay: {$stat->h} · Cần theo dõi: {$stat->w}\n\n"
                . ($lines ?: 'Không có học sinh nào cần theo dõi.') . "\n\nĐề nghị thầy/cô liên hệ phụ huynh và cập nhật tình trạng theo dõi trên hệ thống.";
            $aud = ['type' => 'homeroom_teachers', 'class_ids' => [(int) $c->id], 'semester' => $sem];
            $nid = DB::table('ntc_notifications')->insertGetId([
                'title' => "Báo cáo học lực lớp {$c->name} – {$semLabel}", 'body' => $body, 'category' => 'homeroom', 'priority' => $stat->h > 0 ? 'high' : 'normal', 'status' => 'draft', 'audience_type' => 'homeroom_teachers',
                'audience_filter' => json_encode($aud, JSON_UNESCAPED_UNICODE), 'school_year_id' => $yearId, 'require_ack' => 1, 'sender_id' => Auth::id(),
                'sender_name' => Auth::user() ? mb_substr((string) (Auth::user()->name ?? Auth::user()->username ?? ''), 0, 120) : null, 'created_at' => now(), 'updated_at' => now(),
            ]);
            DB::table('ntc_notifications')->where('id', $nid)->update(['code' => 'TB' . date('Y') . '-' . str_pad((string) $nid, 4, '0', STR_PAD_LEFT)]);
            $this->notices->dispatch($nid);
            $created++;
        }

        return ['created' => $created];
    }

    public function export(int $yearId, int $sem, array $f): array
    {
        $q = $this->trackingQuery($yearId, $this->sem($sem));
        $this->applyFilters($q, $f);

        return $q->orderBy('c.grade')->orderBy('c.name')->orderByRaw('t.class_rank IS NULL')->orderBy('t.class_rank')->limit(5000)->get()->map(fn ($r) => $this->trackRow($r))->all();
    }
}
