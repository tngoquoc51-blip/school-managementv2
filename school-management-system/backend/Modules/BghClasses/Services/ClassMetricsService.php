<?php

namespace Modules\BghClasses\Services;

use DomainException;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Chỉ số và báo cáo lớp học cho Ban Giám hiệu (chỉ đọc).
 *
 * Nguồn dữ liệu thật của hệ thống:
 *   sm_classes, sm_enrollments, sm_students, sm_teachers      -> sĩ số, GVCN, phòng
 *   sm_att_records                                            -> chuyên cần theo ngày
 *   sm_grades (tbm)                                           -> điểm trung bình, học lực
 *   sm_disc_records / sm_disc_commendations / sm_conduct      -> nề nếp, khen thưởng, hạnh kiểm
 *   sm_invoices / sm_payments                                 -> công nợ học phí
 *   sm_bhyt_enrollments (nếu đã cài module BHYT)               -> bảo hiểm y tế
 *   sm_class_subjects / sm_timetable                          -> giáo viên bộ môn, thời khóa biểu
 */
class ClassMetricsService
{
    public const OFFICER_ROLES = [
        'monitor' => 'Lớp trưởng', 'deputy_study' => 'Lớp phó học tập',
        'deputy_labor' => 'Lớp phó lao động', 'deputy_culture' => 'Lớp phó văn thể',
    ];

    // ------------------------------------------------------------------ cấu hình + ngữ cảnh
    public function settings(): array
    {
        $m = DB::table('sm_bgh_class_settings')->pluck('svalue', 'skey');
        return [
            'window_days' => (int) ($m['window_days'] ?? 30), 'att_warn' => (float) ($m['att_warn'] ?? 95), 'att_bad' => (float) ($m['att_bad'] ?? 90),
            'avg_warn' => (float) ($m['avg_warn'] ?? 6.5), 'avg_bad' => (float) ($m['avg_bad'] ?? 5.5), 'disc_warn' => (int) ($m['disc_warn'] ?? 15),
            'min_size' => (int) ($m['min_size'] ?? 30), 'debt_warn_pct' => (float) ($m['debt_warn_pct'] ?? 15),
        ];
    }

    public function currentYearId(): int
    {
        return (int) (DB::table('sm_school_years')->where('is_current', 1)->value('id') ?? DB::table('sm_school_years')->orderByDesc('id')->value('id'));
    }

    /** Học kỳ, khoảng ngày tính chuyên cần cho một năm học. */
    public function context(?int $yearId, ?int $semester, ?int $days): array
    {
        $yearId = $yearId ?: $this->currentYearId();
        if (!DB::table('sm_school_years')->where('id', $yearId)->exists()) $this->fail('Năm học không tồn tại.');
        $s = $this->settings();
        $semester = $semester ?: (int) (DB::table('sm_semesters')->where('school_year_id', $yearId)->where('is_current', 1)->value('code') ?? 1);
        $days = max(7, min(180, $days ?: $s['window_days']));
        $maxAtt = DB::table('sm_att_records')->where('school_year_id', $yearId)->max('att_date');
        $today = date('Y-m-d');
        $anchor = $maxAtt && $maxAtt < $today ? $maxAtt : $today;
        $from = date('Y-m-d', strtotime("$anchor -" . ($days - 1) . ' days'));
        return ['year_id' => $yearId, 'semester' => $semester, 'days' => $days, 'from' => $from, 'to' => $anchor, 'settings' => $s];
    }

    private function fail(string $m): never
    {
        throw new DomainException($m);
    }

    public function meta(): array
    {
        $y = $this->currentYearId();
        return [
            'years' => DB::table('sm_school_years')->orderByDesc('is_current')->orderByDesc('id')->get(['id', 'label', 'is_current', 'status']),
            'current_year_id' => $y,
            'semesters' => DB::table('sm_semesters')->orderBy('school_year_id')->orderBy('code')->get(['id', 'school_year_id', 'code', 'name', 'is_current']),
            'subjects' => DB::table('sm_subjects')->where('status', 'active')->orderBy('sort_order')->get(['id', 'code', 'name', 'color']),
            'settings' => $this->settings(),
            'officer_roles' => self::OFFICER_ROLES,
            'has_bhyt' => $this->hasBhyt(),
        ];
    }

    private function hasBhyt(): bool
    {
        try { return Schema::hasTable('sm_bhyt_enrollments') && Schema::hasTable('sm_bhyt_campaigns'); } catch (\Throwable) { return false; }
    }

    // ------------------------------------------------------------------ các truy vấn tổng hợp theo lớp
    private function base(int $yearId): Collection
    {
        return collect(DB::select("
            SELECT c.id, c.school_year_id, c.grade, c.name, c.room, c.capacity, c.status, c.note, c.homeroom_teacher_id,
                   t.full_name AS hr_name, t.code AS hr_code, t.phone AS hr_phone,
                   COALESCE(SUM(s.status = 'active'), 0) AS size,
                   COALESCE(SUM(s.status = 'active' AND s.gender = 'Nam'), 0) AS male,
                   COALESCE(SUM(s.status = 'active' AND s.gender = 'Nữ'), 0) AS female
            FROM sm_classes c
            LEFT JOIN sm_teachers t ON t.id = c.homeroom_teacher_id
            LEFT JOIN sm_enrollments e ON e.class_id = c.id AND e.school_year_id = c.school_year_id
            LEFT JOIN sm_students s ON s.id = e.student_id
            WHERE c.school_year_id = ?
            GROUP BY c.id, c.school_year_id, c.grade, c.name, c.room, c.capacity, c.status, c.note, c.homeroom_teacher_id, t.full_name, t.code, t.phone
            ORDER BY c.grade, c.name", [$yearId]));
    }

    /** Chuyên cần của từng lớp trong N ngày gần nhất CÓ dữ liệu của chính lớp đó (mốc riêng từng lớp). */
    private function attendance(array $x): Collection
    {
        return collect(DB::select("
            SELECT a.class_id, m.last_date, COUNT(*) total, SUM(a.status = 'present') present, SUM(a.status = 'late') late,
                   SUM(a.status = 'excused') excused, SUM(a.status = 'unexcused') unexcused
            FROM sm_att_records a
            JOIN (SELECT class_id, MAX(att_date) AS last_date FROM sm_att_records WHERE school_year_id = ? AND att_date <= CURDATE() GROUP BY class_id) m ON m.class_id = a.class_id
            WHERE a.school_year_id = ? AND a.att_date BETWEEN DATE_SUB(m.last_date, INTERVAL ? DAY) AND m.last_date
            GROUP BY a.class_id, m.last_date", [$x['year_id'], $x['year_id'], $x['days'] - 1]))->keyBy('class_id');
    }

    /** Khoảng ngày tính chuyên cần của một lớp: [từ, đến] theo ngày điểm danh gần nhất của lớp. */
    private function classWindow(int $classId, array $x): array
    {
        $last = DB::table('sm_att_records')->where('class_id', $classId)->where('school_year_id', $x['year_id'])->where('att_date', '<=', date('Y-m-d'))->max('att_date');
        $to = $last ?: $x['to'];
        return [date('Y-m-d', strtotime("$to -" . ($x['days'] - 1) . ' days')), $to];
    }

    /** Điểm trung bình theo lớp + phân bố học lực theo điểm trung bình của từng học sinh. */
    private function grades(array $x): array
    {
        $perStudent = DB::table('sm_grades')->where('school_year_id', $x['year_id'])->where('semester', $x['semester'])->whereNotNull('tbm')
            ->groupBy('class_id', 'student_id')->selectRaw('class_id, student_id, AVG(tbm) a, COUNT(*) subjects')->get();
        $out = [];
        foreach ($perStudent->groupBy('class_id') as $cid => $rows) {
            $dist = ['gioi' => 0, 'kha' => 0, 'tb' => 0, 'yeu' => 0, 'kem' => 0];
            foreach ($rows as $r) $dist[$this->bucket((float) $r->a)]++;
            $out[$cid] = ['avg' => round($rows->avg('a'), 2), 'students' => $rows->count(), 'dist' => $dist];
        }
        return $out;
    }

    public function bucket(float $avg): string
    {
        return $avg >= 8.0 ? 'gioi' : ($avg >= 6.5 ? 'kha' : ($avg >= 5.0 ? 'tb' : ($avg >= 3.5 ? 'yeu' : 'kem')));
    }

    private function discipline(array $x): array
    {
        $d = DB::table('sm_disc_records')->where('school_year_id', $x['year_id'])->where('semester', $x['semester'])
            ->groupBy('class_id')->selectRaw("class_id, SUM(status IN ('approved','resolved')) n, SUM(IF(status IN ('approved','resolved'), points, 0)) pts, SUM(status='pending') pending")->get()->keyBy('class_id');
        $c = DB::table('sm_disc_commendations')->where('school_year_id', $x['year_id'])->where('semester', $x['semester'])->where('status', 'approved')
            ->groupBy('class_id')->selectRaw('class_id, COUNT(*) n')->pluck('n', 'class_id');
        return [$d, $c];
    }

    private function debts(int $yearId): Collection
    {
        try {
            return collect(DB::select("
                SELECT e.class_id, COUNT(DISTINCT i.student_id) debtors, SUM(i.total - COALESCE(p.paid, 0)) debt
                FROM sm_invoices i
                JOIN sm_enrollments e ON e.student_id = i.student_id AND e.school_year_id = i.school_year_id
                LEFT JOIN (SELECT invoice_id, SUM(amount) paid FROM sm_payments WHERE status = 'confirmed' GROUP BY invoice_id) p ON p.invoice_id = i.id
                WHERE i.school_year_id = ? AND i.status = 'issued' AND i.total > COALESCE(p.paid, 0)
                GROUP BY e.class_id", [$yearId]))->keyBy('class_id');
        } catch (\Throwable) {
            return collect();
        }
    }

    private function bhytCampaignId(int $yearId): ?int
    {
        if (!$this->hasBhyt()) return null;
        return DB::table('sm_bhyt_campaigns')->where('school_year_id', $yearId)->orderByRaw("status='open' DESC")->orderByDesc('id')->value('id');
    }

    private function bhyt(int $yearId): Collection
    {
        $cid = $this->bhytCampaignId($yearId);
        if (!$cid) return collect();
        return DB::table('sm_bhyt_enrollments')->where('campaign_id', $cid)->groupBy('class_id')
            ->selectRaw("class_id, COUNT(*) total, SUM(participation='school') school, SUM(participation='other') other, SUM(participation='declined') declined, SUM(participation='pending') pending, SUM(card_status IN ('issued','handed')) cards")
            ->get()->keyBy('class_id');
    }

    // ------------------------------------------------------------------ danh sách lớp kèm chỉ số
    public function classes(array $x): Collection
    {
        $s = $x['settings'];
        $att = $this->attendance($x);
        $grades = $this->grades($x);
        [$disc, $comm] = $this->discipline($x);
        $debts = $this->debts($x['year_id']);
        $bhyt = $this->bhyt($x['year_id']);
        $flags = DB::table('sm_bgh_class_flags')->get()->keyBy('class_id');
        $notes = DB::table('sm_bgh_class_notes')->where('status', 'open')->groupBy('class_id')
            ->selectRaw("class_id, COUNT(*) n, SUM(due_date IS NOT NULL AND due_date < CURDATE()) overdue")->get()->keyBy('class_id');
        $today = date('Y-m-d');

        return $this->base($x['year_id'])->map(function ($c) use ($s, $att, $grades, $disc, $comm, $debts, $bhyt, $flags, $notes) {
            $a = $att[$c->id] ?? null;
            $attTotal = (int) ($a->total ?? 0);
            $attRate = $attTotal ? round((($a->present + $a->late) * 100) / $attTotal, 1) : null;
            $g = $grades[$c->id] ?? null;
            $d = $disc[$c->id] ?? null;
            $db = $debts[$c->id] ?? null;
            $b = $bhyt[$c->id] ?? null;
            $f = $flags[$c->id] ?? null;
            $n = $notes[$c->id] ?? null;
            $size = (int) $c->size;

            $row = (object) [
                'id' => (int) $c->id, 'grade' => (int) $c->grade, 'name' => $c->name, 'room' => $c->room, 'capacity' => (int) $c->capacity,
                'status' => $c->status, 'note' => $c->note, 'homeroom_teacher_id' => $c->homeroom_teacher_id ? (int) $c->homeroom_teacher_id : null,
                'hr_name' => $c->hr_name, 'hr_code' => $c->hr_code, 'hr_phone' => $c->hr_phone,
                'size' => $size, 'male' => (int) $c->male, 'female' => (int) $c->female, 'fill' => $c->capacity ? round($size * 100 / $c->capacity, 1) : 0,
                'att' => ['rate' => $attRate, 'total' => $attTotal, 'last_date' => $a->last_date ?? null, 'late' => (int) ($a->late ?? 0), 'excused' => (int) ($a->excused ?? 0), 'unexcused' => (int) ($a->unexcused ?? 0)],
                'avg' => $g['avg'] ?? null, 'dist' => $g['dist'] ?? null,
                'disc' => ['n' => (int) ($d->n ?? 0), 'points' => (int) ($d->pts ?? 0), 'pending' => (int) ($d->pending ?? 0)],
                'commendations' => (int) ($comm[$c->id] ?? 0),
                'debt' => ['students' => (int) ($db->debtors ?? 0), 'amount' => (int) ($db->debt ?? 0), 'pct' => $size ? round(((int) ($db->debtors ?? 0)) * 100 / $size, 1) : 0],
                'bhyt' => $b ? ['school' => (int) $b->school, 'other' => (int) $b->other, 'declined' => (int) $b->declined, 'pending' => (int) $b->pending, 'cards' => (int) $b->cards, 'total' => (int) $b->total] : null,
                'flag' => $f ? ['level' => (int) $f->level, 'reason' => $f->reason, 'review_date' => $f->review_date, 'set_by' => $f->set_by] : null,
                'notes_open' => (int) ($n->n ?? 0), 'notes_overdue' => (int) ($n->overdue ?? 0),
            ];
            $this->evaluate($row, $s);
            return $row;
        });
    }

    /** Sinh cảnh báo, mức độ và điểm xếp hạng cho một lớp. */
    private function evaluate(object $r, array $s): void
    {
        $alerts = [];
        $add = function (string $code, string $text, int $sev) use (&$alerts) { $alerts[] = ['code' => $code, 'text' => $text, 'level' => $sev >= 3 ? 'bad' : ($sev == 2 ? 'warn' : 'info'), 'sev' => $sev]; };

        if ($r->status === 'active' && !$r->homeroom_teacher_id) $add('no_homeroom', 'Chưa có giáo viên chủ nhiệm', 3);
        if ($r->size > $r->capacity) $add('over', "Vượt sĩ số tối đa ({$r->size}/{$r->capacity})", 3);
        elseif ($r->status === 'active' && $r->size > 0 && $r->size < $s['min_size']) $add('under', "Sĩ số thấp ({$r->size} < {$s['min_size']})", 1);
        $rate = $r->att['rate'];
        $last = $r->att['last_date'];
        if ($r->status === 'active' && $r->size > 0) {
            if (!$last) $add('att_none', 'Chưa có dữ liệu điểm danh', 1);
            elseif ((strtotime(date('Y-m-d')) - strtotime($last)) / 86400 > 10) $add('att_stale', 'Chưa cập nhật điểm danh từ ' . date('d/m/Y', strtotime($last)), 2);
        }
        if ($rate !== null) {
            if ($rate < $s['att_bad']) $add('att_bad', "Chuyên cần chỉ {$rate}%", 3);
            elseif ($rate < $s['att_warn']) $add('att_warn', "Chuyên cần thấp ({$rate}%)", 2);
        }
        if ($r->avg !== null) {
            if ($r->avg < $s['avg_bad']) $add('avg_bad', "Điểm trung bình thấp ({$r->avg})", 3);
            elseif ($r->avg < $s['avg_warn']) $add('avg_warn', "Điểm trung bình dưới {$s['avg_warn']} ({$r->avg})", 2);
        }
        if ($r->disc['points'] > $s['disc_warn']) $add('disc', "Vi phạm nề nếp nhiều ({$r->disc['points']} điểm)", 2);
        if ($r->debt['pct'] > $s['debt_warn_pct']) $add('debt', "{$r->debt['students']} học sinh còn nợ phí ({$r->debt['pct']}%)", 1);
        if ($r->notes_overdue > 0) $add('overdue', "{$r->notes_overdue} chỉ đạo quá hạn", 2);
        if ($r->flag) $add('flag', 'Đang theo dõi: ' . $r->flag['reason'], (int) $r->flag['level']);

        usort($alerts, fn ($a, $b) => $b['sev'] <=> $a['sev']);
        $r->alerts = $alerts;
        $max = $alerts ? max(array_column($alerts, 'sev')) : 0;
        $r->level = $max >= 3 ? 'bad' : ($max >= 2 ? 'warn' : 'ok');
        $r->risk = array_sum(array_column($alerts, 'sev'));

        // Điểm xếp hạng: 40% học tập, 35% chuyên cần, 25% nề nếp (mỗi điểm vi phạm trừ 2%)
        $r->score = ($r->avg !== null && $rate !== null)
            ? round(0.40 * ($r->avg * 10) + 0.35 * $rate + 0.25 * max(0, 100 - $r->disc['points'] * 2), 1) : null;
    }

    public function filterClasses(Collection $all, array $f): Collection
    {
        $q = isset($f['q']) ? mb_strtolower(trim((string) $f['q'])) : '';
        $rows = $all->filter(function ($c) use ($f, $q) {
            if ($q !== '' && !str_contains(mb_strtolower($c->name . ' ' . $c->hr_name . ' ' . $c->room), $q)) return false;
            if (!empty($f['grade']) && (int) $c->grade !== (int) $f['grade']) return false;
            if (!empty($f['status']) && $c->status !== $f['status']) return false;
            if (!empty($f['level']) && $c->level !== $f['level']) return false;
            if (!empty($f['flagged']) && !$c->flag) return false;
            if (!empty($f['no_homeroom']) && $c->homeroom_teacher_id) return false;
            return true;
        });
        $sort = $f['sort'] ?? 'name';
        $dir = ($f['dir'] ?? 'asc') === 'desc';
        $key = match ($sort) {
            'size' => fn ($c) => $c->size, 'att' => fn ($c) => $c->att['rate'] ?? -1, 'avg' => fn ($c) => $c->avg ?? -1,
            'disc' => fn ($c) => $c->disc['points'], 'score' => fn ($c) => $c->score ?? -1, 'risk' => fn ($c) => $c->risk,
            default => fn ($c) => sprintf('%02d%s', $c->grade, $c->name),
        };
        return ($dir ? $rows->sortByDesc($key) : $rows->sortBy($key))->values();
    }

    // ------------------------------------------------------------------ tổng quan
    public function overview(array $x): array
    {
        $all = $this->classes($x);
        $active = $all->where('status', 'active');
        $students = (int) $active->sum('size');

        $attTotal = $active->sum(fn ($c) => $c->att['total']);
        $attOk = $active->sum(fn ($c) => $c->att['total'] ? ($c->att['rate'] * $c->att['total'] / 100) : 0);
        $avgRows = $active->filter(fn ($c) => $c->avg !== null);
        $avgWeighted = $avgRows->sum('size') ? round($avgRows->sum(fn ($c) => $c->avg * $c->size) / $avgRows->sum('size'), 2) : null;

        $dist = ['gioi' => 0, 'kha' => 0, 'tb' => 0, 'yeu' => 0, 'kem' => 0];
        foreach ($active as $c) foreach (($c->dist ?? []) as $k => $v) $dist[$k] += $v;

        $byGrade = $active->groupBy('grade')->map(function ($g, $grade) {
            $size = $g->sum('size'); $att = $g->sum(fn ($c) => $c->att['total']);
            $avgR = $g->filter(fn ($c) => $c->avg !== null);
            return [
                'grade' => (int) $grade, 'classes' => $g->count(), 'students' => (int) $size, 'male' => (int) $g->sum('male'), 'female' => (int) $g->sum('female'),
                'att' => $att ? round($g->sum(fn ($c) => ($c->att['rate'] ?? 0) * $c->att['total'] / 100) * 100 / $att, 1) : null,
                'avg' => $avgR->sum('size') ? round($avgR->sum(fn ($c) => $c->avg * $c->size) / $avgR->sum('size'), 2) : null,
                'disc_points' => (int) $g->sum(fn ($c) => $c->disc['points']), 'capacity' => (int) $g->sum('capacity'),
            ];
        })->sortKeys()->values();

        $ranked = $active->filter(fn ($c) => $c->score !== null)->sortByDesc('score')->values();
        $alerts = $active->filter(fn ($c) => $c->level !== 'ok')->sortByDesc('risk')->take(12)->values()
            ->map(fn ($c) => ['id' => $c->id, 'name' => $c->name, 'grade' => $c->grade, 'hr_name' => $c->hr_name, 'level' => $c->level, 'alerts' => array_slice($c->alerts, 0, 3)]);

        $weeks = DB::table('sm_att_records')->where('school_year_id', $x['year_id'])
            ->whereBetween('att_date', [date('Y-m-d', strtotime($x['to'] . ' -55 days')), $x['to']])
            ->groupByRaw('YEARWEEK(att_date, 1)')->orderByRaw('YEARWEEK(att_date, 1)')
            ->selectRaw("MIN(att_date) d, COUNT(*) total, SUM(status IN ('present','late')) ok")->get()
            ->map(fn ($w) => ['week_start' => $w->d, 'rate' => $w->total ? round($w->ok * 100 / $w->total, 1) : null, 'total' => (int) $w->total]);

        return [
            'context' => array_diff_key($x, ['settings' => 1]),
            'totals' => [
                'classes' => $active->count(), 'closed' => $all->count() - $active->count(), 'students' => $students,
                'avg_size' => $active->count() ? round($students / $active->count(), 1) : 0, 'capacity' => (int) $active->sum('capacity'),
                'no_homeroom' => $active->whereNull('homeroom_teacher_id')->count(),
                'over_capacity' => $active->filter(fn ($c) => $c->size > $c->capacity)->count(),
                'under_min' => $active->filter(fn ($c) => $c->size > 0 && $c->size < $x['settings']['min_size'])->count(),
                'att_rate' => $attTotal ? round($attOk * 100 / $attTotal, 1) : null, 'avg' => $avgWeighted,
                'disc_records' => (int) $active->sum(fn ($c) => $c->disc['n']), 'disc_pending' => (int) $active->sum(fn ($c) => $c->disc['pending']),
                'commendations' => (int) $active->sum('commendations'),
                'debtors' => (int) $active->sum(fn ($c) => $c->debt['students']), 'debt' => (int) $active->sum(fn ($c) => $c->debt['amount']),
                'flagged' => $active->filter(fn ($c) => $c->flag)->count(), 'notes_open' => (int) $active->sum('notes_open'),
                'critical' => $active->where('level', 'bad')->count(), 'watch' => $active->where('level', 'warn')->count(),
            ],
            'dist' => $dist, 'by_grade' => $byGrade, 'weeks' => $weeks,
            'top' => $ranked->take(5)->map(fn ($c) => $this->brief($c))->values(),
            'bottom' => $ranked->reverse()->take(5)->map(fn ($c) => $this->brief($c))->values(),
            'alerts' => $alerts,
            'homeroom_reports_pending' => $this->safeCount("SELECT COUNT(*) FROM sm_homeroom_reports WHERE status = 'submitted'"),
            'recent_transfers' => DB::table('sm_bgh_class_transfers as t')->join('sm_students as s', 's.id', '=', 't.student_id')
                ->leftJoin('sm_classes as f', 'f.id', '=', 't.from_class_id')->join('sm_classes as c', 'c.id', '=', 't.to_class_id')
                ->where('t.school_year_id', $x['year_id'])->orderByDesc('t.id')->limit(6)
                ->get(['t.id', 's.full_name', 'f.name as from_name', 'c.name as to_name', 't.reason', 't.created_at']),
            'open_notes' => DB::table('sm_bgh_class_notes as n')->join('sm_classes as c', 'c.id', '=', 'n.class_id')->where('n.status', 'open')->where('n.school_year_id', $x['year_id'])
                ->orderByRaw("FIELD(n.priority,'urgent','high','normal')")->orderByRaw('n.due_date IS NULL')->orderBy('n.due_date')->limit(6)
                ->get(['n.id', 'n.class_id', 'c.name as class_name', 'n.kind', 'n.title', 'n.priority', 'n.due_date']),
        ];
    }

    private function brief(object $c): array
    {
        return ['id' => $c->id, 'name' => $c->name, 'grade' => $c->grade, 'hr_name' => $c->hr_name, 'score' => $c->score, 'avg' => $c->avg, 'att' => $c->att['rate'], 'disc_points' => $c->disc['points']];
    }

    private function safeCount(string $sql): int
    {
        try { return (int) (DB::selectOne($sql)->{'COUNT(*)'} ?? 0); } catch (\Throwable) { return 0; }
    }

    // ------------------------------------------------------------------ hồ sơ một lớp
    public function profile(int $classId, array $x): array
    {
        $cls = DB::table('sm_classes')->where('id', $classId)->first();
        if (!$cls) $this->fail('Không tìm thấy lớp học.');
        $x['year_id'] = (int) $cls->school_year_id;
        $x = $this->context($x['year_id'], $x['semester'], $x['days']);
        $row = $this->classes($x)->firstWhere('id', $classId);

        $officers = DB::table('sm_class_officers as o')->join('sm_students as s', 's.id', '=', 'o.student_id')
            ->where('o.class_id', $classId)->where('o.school_year_id', $x['year_id'])->get(['o.role', 's.id as student_id', 's.full_name', 's.code']);
        $groups = DB::table('sm_class_groups as g')->leftJoin('sm_students as l', 'l.id', '=', 'g.leader_student_id')
            ->where('g.class_id', $classId)->where('g.school_year_id', $x['year_id'])->orderBy('g.number')
            ->selectRaw('g.id, g.number, g.name, g.color, l.full_name as leader, (SELECT COUNT(*) FROM sm_class_group_members m WHERE m.group_id = g.id) as members')->get();

        // Mọi môn của khối (kể cả môn chưa phân công giáo viên) + giáo viên đang dạy lớp này
        $subjects = DB::table('sm_subjects as sj')
            ->leftJoin('sm_class_subjects as cs', fn ($j) => $j->on('cs.subject_id', '=', 'sj.id')->where('cs.class_id', '=', $classId))
            ->leftJoin('sm_teachers as t', 't.id', '=', 'cs.teacher_id')
            ->where('sj.status', 'active')->where(fn ($q) => $q->whereRaw('FIND_IN_SET(?, sj.grades)', [(string) $cls->grade])->orWhereNotNull('cs.id'))
            ->orderBy('sj.sort_order')
            ->selectRaw('cs.id as class_subject_id, sj.id as subject_id, sj.code, sj.name, sj.color, sj.periods_per_week, cs.teacher_id, t.full_name as teacher, (SELECT COUNT(*) FROM sm_timetable tt WHERE tt.class_subject_id = cs.id) as scheduled')->get();
        $subAvg = DB::table('sm_grades')->where('class_id', $classId)->where('school_year_id', $x['year_id'])->where('semester', $x['semester'])->whereNotNull('tbm')
            ->groupBy('subject_id')->selectRaw('subject_id, AVG(tbm) avg, SUM(tbm >= 5) pass, COUNT(*) n')->get()->keyBy('subject_id');
        $subjects = $subjects->map(function ($s) use ($subAvg) {
            $a = $subAvg[$s->subject_id] ?? null;
            $s->avg = $a ? round($a->avg, 2) : null;
            $s->pass_rate = $a && $a->n ? round($a->pass * 100 / $a->n, 1) : null;
            return $s;
        });

        $grid = DB::table('sm_timetable as tt')->join('sm_class_subjects as cs', 'cs.id', '=', 'tt.class_subject_id')->join('sm_subjects as sj', 'sj.id', '=', 'cs.subject_id')
            ->leftJoin('sm_teachers as t', 't.id', '=', 'cs.teacher_id')->where('tt.class_id', $classId)
            ->get(['tt.weekday', 'tt.period', 'sj.code', 'sj.name', 'sj.color', 't.full_name as teacher']);

        [$wFrom, $wTo] = $this->classWindow($classId, $x);
        $trend = DB::table('sm_att_records')->where('class_id', $classId)->where('school_year_id', $x['year_id'])
            ->whereBetween('att_date', [date('Y-m-d', strtotime($wTo . ' -55 days')), $wTo])
            ->groupByRaw('YEARWEEK(att_date, 1)')->orderByRaw('YEARWEEK(att_date, 1)')
            ->selectRaw("MIN(att_date) d, COUNT(*) total, SUM(status IN ('present','late')) ok, SUM(status='unexcused') unexcused")->get()
            ->map(fn ($w) => ['week_start' => $w->d, 'rate' => $w->total ? round($w->ok * 100 / $w->total, 1) : null, 'unexcused' => (int) $w->unexcused]);

        $absentees = DB::table('sm_att_records as a')->join('sm_students as s', 's.id', '=', 'a.student_id')->where('a.class_id', $classId)->where('a.school_year_id', $x['year_id'])
            ->whereBetween('a.att_date', [$wFrom, $wTo])->whereIn('a.status', ['excused', 'unexcused'])
            ->groupBy('s.id', 's.full_name', 's.code')->orderByRaw('COUNT(*) DESC')->limit(8)
            ->selectRaw("s.id, s.full_name, s.code, COUNT(*) absent, SUM(a.status='unexcused') unexcused")->get();

        return [
            'class' => $row, 'context' => array_diff_key($x, ['settings' => 1]) + ['att_from' => $wFrom, 'att_to' => $wTo],
            'officers' => $officers->map(fn ($o) => ['role' => $o->role, 'role_label' => self::OFFICER_ROLES[$o->role] ?? $o->role, 'student_id' => $o->student_id, 'full_name' => $o->full_name, 'code' => $o->code])->values(),
            'groups' => $groups, 'subjects' => $subjects, 'timetable' => $grid, 'att_trend' => $trend, 'absentees' => $absentees,
            'discipline' => DB::table('sm_disc_records as r')->join('sm_students as s', 's.id', '=', 'r.student_id')->leftJoin('sm_disc_categories as k', 'k.id', '=', 'r.category_id')
                ->where('r.class_id', $classId)->where('r.school_year_id', $x['year_id'])->orderByDesc('r.occurred_at')->limit(10)
                ->get(['r.id', 'r.code', 's.full_name', 'k.name as category', 'r.points', 'r.status', 'r.occurred_at']),
            'commendations' => DB::table('sm_disc_commendations as c')->join('sm_students as s', 's.id', '=', 'c.student_id')
                ->where('c.class_id', $classId)->where('c.school_year_id', $x['year_id'])->orderByDesc('c.awarded_date')->limit(8)
                ->get(['c.id', 's.full_name', 'c.kind', 'c.title', 'c.points', 'c.status', 'c.awarded_date']),
            'observations' => DB::table('sm_class_observations as o')->leftJoin('sm_teachers as t', 't.id', '=', 'o.teacher_id')->leftJoin('sm_subjects as sj', 'sj.id', '=', 'o.subject_id')
                ->where('o.class_id', $classId)->orderByDesc('o.observed_on')->limit(5)->get(['o.id', 't.full_name as teacher', 'sj.name as subject', 'o.observed_on', 'o.lesson_title', 'o.score', 'o.rating']),
            'homeroom_reports' => DB::table('sm_homeroom_reports')->where('class_id', $classId)->orderByDesc('id')->limit(5)
                ->get(['id', 'title', 'report_type', 'status', 'period_start', 'period_end', 'attendance_rate', 'avg_score', 'submitted_at']),
            'seating' => DB::table('sm_seat_layouts')->where('class_id', $classId)->where('school_year_id', $x['year_id'])->where('is_active', 1)->first(['id', 'name', 'status', 'published_at']),
            'notes' => DB::table('sm_bgh_class_notes')->where('class_id', $classId)->orderByRaw("status='done'")->orderByDesc('id')->limit(40)->get(),
            'logs' => DB::table('sm_bgh_class_logs')->where('class_id', $classId)->orderByDesc('id')->limit(30)->get(['id', 'action', 'actor', 'detail', 'created_at']),
            'transfers' => DB::table('sm_bgh_class_transfers as t')->join('sm_students as s', 's.id', '=', 't.student_id')->leftJoin('sm_classes as f', 'f.id', '=', 't.from_class_id')->leftJoin('sm_classes as c', 'c.id', '=', 't.to_class_id')
                ->where(fn ($q) => $q->where('t.from_class_id', $classId)->orWhere('t.to_class_id', $classId))->orderByDesc('t.id')->limit(12)
                ->get(['t.id', 's.full_name', 'f.name as from_name', 'c.name as to_name', 't.reason', 't.effective_date']),
        ];
    }

    // ------------------------------------------------------------------ học sinh của lớp
    public function students(int $classId, array $x, ?string $q = null): array
    {
        $cls = DB::table('sm_classes')->where('id', $classId)->first();
        if (!$cls) $this->fail('Không tìm thấy lớp học.');
        $y = (int) $cls->school_year_id;
        $x = $this->context($y, $x['semester'], $x['days']);

        $list = DB::table('sm_enrollments as e')->join('sm_students as s', 's.id', '=', 'e.student_id')->where('e.class_id', $classId)->where('e.school_year_id', $y)
            ->orderBy('s.full_name')->get(['s.id', 's.code', 's.full_name', 's.gender', 's.birth_date', 's.status']);
        if ($q) { $k = mb_strtolower(trim($q)); $list = $list->filter(fn ($s) => str_contains(mb_strtolower($s->full_name . ' ' . $s->code), $k))->values(); }
        $ids = $list->pluck('id')->all();
        if (!$ids) return ['data' => [], 'total' => 0, 'context' => array_diff_key($x, ['settings' => 1])];

        $avg = DB::table('sm_grades')->whereIn('student_id', $ids)->where('school_year_id', $y)->where('semester', $x['semester'])->whereNotNull('tbm')->groupBy('student_id')->selectRaw('student_id, AVG(tbm) a')->pluck('a', 'student_id');
        [$wFrom, $wTo] = $this->classWindow($classId, $x);
        $abs = DB::table('sm_att_records')->whereIn('student_id', $ids)->where('school_year_id', $y)->whereBetween('att_date', [$wFrom, $wTo])
            ->groupBy('student_id')->selectRaw("student_id, SUM(status='excused') ex, SUM(status='unexcused') un, SUM(status='late') late, COUNT(*) total")->get()->keyBy('student_id');
        $conduct = DB::table('sm_conduct')->whereIn('student_id', $ids)->where('school_year_id', $y)->get()->keyBy('student_id');
        $disc = DB::table('sm_disc_records')->whereIn('student_id', $ids)->where('school_year_id', $y)->where('semester', $x['semester'])->whereIn('status', ['approved', 'resolved'])
            ->groupBy('student_id')->selectRaw('student_id, COUNT(*) n, SUM(points) pts')->get()->keyBy('student_id');
        $officer = DB::table('sm_class_officers')->where('class_id', $classId)->where('school_year_id', $y)->pluck('role', 'student_id');
        $group = DB::table('sm_class_group_members as m')->join('sm_class_groups as g', 'g.id', '=', 'm.group_id')->where('g.class_id', $classId)->where('g.school_year_id', $y)->pluck('g.number', 'm.student_id');
        $bh = collect();
        if ($cid = $this->bhytCampaignId($y)) $bh = DB::table('sm_bhyt_enrollments')->where('campaign_id', $cid)->whereIn('student_id', $ids)->get(['student_id', 'participation', 'card_status'])->keyBy('student_id');
        $debt = collect();
        try {
            $debt = collect(DB::select('
                SELECT i.student_id, SUM(i.total - COALESCE(p.paid, 0)) debt
                FROM sm_invoices i LEFT JOIN (SELECT invoice_id, SUM(amount) paid FROM sm_payments WHERE status = ? GROUP BY invoice_id) p ON p.invoice_id = i.id
                WHERE i.school_year_id = ? AND i.status = ? AND i.student_id IN (' . implode(',', array_map('intval', $ids)) . ') AND i.total > COALESCE(p.paid, 0)
                GROUP BY i.student_id', ['confirmed', $y, 'issued']))->pluck('debt', 'student_id');
        } catch (\Throwable) {}

        $data = $list->map(function ($s) use ($avg, $abs, $conduct, $disc, $officer, $group, $bh, $debt, $x) {
            $a = $abs[$s->id] ?? null;
            $cd = $conduct[$s->id] ?? null;
            $av = isset($avg[$s->id]) ? round((float) $avg[$s->id], 2) : null;
            return [
                'id' => $s->id, 'code' => $s->code, 'full_name' => $s->full_name, 'gender' => $s->gender, 'birth_date' => $s->birth_date, 'status' => $s->status,
                'avg' => $av, 'rank' => $av !== null ? $this->bucket($av) : null,
                'absent_excused' => (int) ($a->ex ?? 0), 'absent_unexcused' => (int) ($a->un ?? 0), 'late' => (int) ($a->late ?? 0),
                'conduct' => $x['semester'] == 2 ? ($cd->hk2 ?? null) : ($cd->hk1 ?? null),
                'disc_n' => (int) ($disc[$s->id]->n ?? 0), 'disc_points' => (int) ($disc[$s->id]->pts ?? 0),
                'officer' => $officer[$s->id] ?? null, 'officer_label' => isset($officer[$s->id]) ? (self::OFFICER_ROLES[$officer[$s->id]] ?? $officer[$s->id]) : null,
                'group' => $group[$s->id] ?? null,
                'bhyt' => isset($bh[$s->id]) ? ['participation' => $bh[$s->id]->participation, 'card_status' => $bh[$s->id]->card_status] : null,
                'debt' => (int) ($debt[$s->id] ?? 0),
            ];
        })->values();

        return ['data' => $data, 'total' => $data->count(), 'context' => array_diff_key($x, ['settings' => 1])];
    }

    // ------------------------------------------------------------------ giáo viên + phân công
    public function teachers(?int $yearId): array
    {
        $y = $yearId ?: $this->currentYearId();
        $rows = DB::select("
            SELECT t.id, t.code, t.full_name, t.status, t.phone, t.email, t.main_subject_id, sj.name AS main_subject,
                   (SELECT GROUP_CONCAT(c.name ORDER BY c.name SEPARATOR ', ') FROM sm_classes c WHERE c.homeroom_teacher_id = t.id AND c.school_year_id = ?) AS homeroom_classes,
                   (SELECT c.id FROM sm_classes c WHERE c.homeroom_teacher_id = t.id AND c.school_year_id = ? LIMIT 1) AS homeroom_class_id,
                   (SELECT COUNT(DISTINCT cs.class_id) FROM sm_class_subjects cs JOIN sm_classes c ON c.id = cs.class_id WHERE cs.teacher_id = t.id AND c.school_year_id = ?) AS teaching_classes,
                   (SELECT COUNT(*) FROM sm_timetable tt JOIN sm_class_subjects cs ON cs.id = tt.class_subject_id JOIN sm_classes c ON c.id = cs.class_id WHERE cs.teacher_id = t.id AND c.school_year_id = ?) AS periods
            FROM sm_teachers t LEFT JOIN sm_subjects sj ON sj.id = t.main_subject_id
            WHERE t.status = 'active' ORDER BY t.full_name", [$y, $y, $y, $y]);
        $quals = DB::table('sm_tch_subjects')->get()->groupBy('teacher_id');
        foreach ($rows as $r) $r->subject_ids = ($quals[$r->id] ?? collect())->pluck('subject_id')->values();
        return ['year_id' => $y, 'data' => $rows, 'total' => count($rows)];
    }

    // ------------------------------------------------------------------ chuyển lớp / chỉ đạo / nhật ký
    public function transfers(array $f): array
    {
        $y = (int) ($f['year_id'] ?? 0) ?: $this->currentYearId();
        $q = DB::table('sm_bgh_class_transfers as t')->join('sm_students as s', 's.id', '=', 't.student_id')->leftJoin('sm_classes as fc', 'fc.id', '=', 't.from_class_id')->join('sm_classes as tc', 'tc.id', '=', 't.to_class_id')
            ->where('t.school_year_id', $y);
        if (!empty($f['q'])) { $like = '%' . trim($f['q']) . '%'; $q->where(fn ($x) => $x->where('s.full_name', 'like', $like)->orWhere('s.code', 'like', $like)->orWhere('t.batch_code', 'like', $like)); }
        $per = max(10, min(100, (int) ($f['per_page'] ?? 30))); $page = max(1, (int) ($f['page'] ?? 1));
        $total = (clone $q)->count();
        $data = $q->orderByDesc('t.id')->forPage($page, $per)->get(['t.id', 't.batch_code', 's.id as student_id', 's.full_name', 's.code', 'fc.name as from_name', 'tc.name as to_name', 't.reason', 't.effective_date', 't.created_by', 't.created_at']);
        return ['data' => $data, 'total' => $total, 'page' => $page, 'per_page' => $per, 'last_page' => max(1, (int) ceil($total / $per))];
    }

    public function notes(array $f): array
    {
        $y = (int) ($f['year_id'] ?? 0) ?: $this->currentYearId();
        $q = DB::table('sm_bgh_class_notes as n')->join('sm_classes as c', 'c.id', '=', 'n.class_id')->where('n.school_year_id', $y);
        if (!empty($f['status'])) $q->where('n.status', $f['status']);
        if (!empty($f['kind'])) $q->where('n.kind', $f['kind']);
        if (!empty($f['class_id'])) $q->where('n.class_id', (int) $f['class_id']);
        if (!empty($f['overdue'])) $q->where('n.status', 'open')->whereNotNull('n.due_date')->where('n.due_date', '<', date('Y-m-d'));
        $per = max(10, min(100, (int) ($f['per_page'] ?? 30))); $page = max(1, (int) ($f['page'] ?? 1));
        $total = (clone $q)->count();
        $data = $q->orderByRaw("n.status = 'done'")->orderByRaw("FIELD(n.priority,'urgent','high','normal')")->orderByDesc('n.id')->forPage($page, $per)
            ->get(['n.*', 'c.name as class_name', 'c.grade']);
        return ['data' => $data, 'total' => $total, 'page' => $page, 'per_page' => $per, 'last_page' => max(1, (int) ceil($total / $per))];
    }

    public function logs(array $f): array
    {
        $q = DB::table('sm_bgh_class_logs as l')->leftJoin('sm_classes as c', 'c.id', '=', 'l.class_id')->leftJoin('sm_students as s', 's.id', '=', 'l.student_id');
        if (!empty($f['class_id'])) $q->where('l.class_id', (int) $f['class_id']);
        if (!empty($f['action'])) $q->where('l.action', 'like', $f['action'] . '%');
        if (!empty($f['q'])) { $like = '%' . trim($f['q']) . '%'; $q->where(fn ($x) => $x->where('l.actor', 'like', $like)->orWhere('s.full_name', 'like', $like)->orWhere('c.name', 'like', $like)); }
        $per = max(10, min(100, (int) ($f['per_page'] ?? 30))); $page = max(1, (int) ($f['page'] ?? 1));
        $total = (clone $q)->count();
        $data = $q->orderByDesc('l.id')->forPage($page, $per)->get(['l.id', 'l.action', 'l.actor', 'l.detail', 'l.ip', 'l.created_at', 'c.name as class_name', 's.full_name as student_name']);
        return ['data' => $data, 'total' => $total, 'page' => $page, 'per_page' => $per, 'last_page' => max(1, (int) ceil($total / $per))];
    }


    // ------------------------------------------------------------------ "nhịp" dữ liệu: để giao diện tự cập nhật
    /**
     * Trả về một dấu vân tay rất nhẹ của dữ liệu liên quan tới lớp học trong năm học.
     * Giao diện hỏi định kỳ (30 giây); khi dấu vân tay đổi (có người nhập điểm danh, điểm, kỷ luật,
     * chuyển lớp, đóng tiền...) thì tự tải lại số liệu. Không tải toàn bộ dữ liệu mỗi lần hỏi.
     */
    public function pulse(?int $yearId): array
    {
        $y = $yearId ?: $this->currentYearId();
        $one = function (string $sql, array $b = []) {
            try { return (array) DB::selectOne($sql, $b); } catch (\Throwable) { return null; }
        };
        $parts = [
            'classes' => $one("SELECT COUNT(*) n, COALESCE(MAX(updated_at),'') u, COALESCE(SUM(homeroom_teacher_id),0) h, COALESCE(SUM(capacity),0) c, COALESCE(SUM(status='active'),0) a FROM sm_classes WHERE school_year_id = ?", [$y]),
            'enroll' => $one('SELECT COUNT(*) n, COALESCE(SUM(class_id),0) s, COALESCE(MAX(id),0) m FROM sm_enrollments WHERE school_year_id = ?', [$y]),
            'students' => $one("SELECT COUNT(*) n, COALESCE(SUM(status='active'),0) a FROM sm_students"),
            'teachers' => $one("SELECT COUNT(*) n, COALESCE(MAX(updated_at),'') u FROM sm_teachers"),
            'subjects' => $one('SELECT COUNT(*) n, COALESCE(SUM(teacher_id),0) t FROM sm_class_subjects'),
            'timetable' => $one('SELECT COUNT(*) n, COALESCE(MAX(id),0) m FROM sm_timetable'),
            'att' => $one("SELECT COALESCE(MAX(id),0) m, COALESCE(MAX(updated_at),'') u FROM sm_att_records WHERE school_year_id = ?", [$y]),
            'grades' => $one("SELECT COALESCE(MAX(id),0) m, COALESCE(MAX(updated_at),'') u FROM sm_grades WHERE school_year_id = ?", [$y]),
            'disc' => $one("SELECT COALESCE(MAX(id),0) m, COALESCE(MAX(updated_at),'') u FROM sm_disc_records WHERE school_year_id = ?", [$y]),
            'comm' => $one("SELECT COALESCE(MAX(id),0) m, COALESCE(MAX(updated_at),'') u FROM sm_disc_commendations WHERE school_year_id = ?", [$y]),
            'invoices' => $one('SELECT COALESCE(MAX(id),0) m, COUNT(*) n FROM sm_invoices WHERE school_year_id = ?', [$y]),
            'payments' => $one('SELECT COALESCE(MAX(id),0) m, COUNT(*) n FROM sm_payments'),
            'notes' => $one("SELECT COUNT(*) n, COALESCE(MAX(id),0) m, COALESCE(SUM(status='done'),0) d FROM sm_bgh_class_notes WHERE school_year_id = ?", [$y]),
            'flags' => $one("SELECT COUNT(*) n, COALESCE(MAX(set_at),'') u FROM sm_bgh_class_flags"),
            'transfers' => $one('SELECT COALESCE(MAX(id),0) m FROM sm_bgh_class_transfers WHERE school_year_id = ?', [$y]),
            'settings' => $one("SELECT COUNT(*) n, MD5(GROUP_CONCAT(CONCAT(skey, svalue) ORDER BY skey)) h FROM sm_bgh_class_settings"),
        ];
        if ($this->hasBhyt()) {
            $parts['bhyt'] = $one("SELECT COUNT(*) n, COALESCE(MAX(updated_at),'') u, COALESCE(SUM(card_status IN ('issued','handed')),0) c, COALESCE(SUM(participation='school'),0) p FROM sm_bhyt_enrollments");
        }
        return ['year_id' => $y, 'stamp' => substr(md5(json_encode($parts)), 0, 16), 'at' => date('Y-m-d H:i:s')];
    }

    // ------------------------------------------------------------------ xuất file
    /** @return array{0: string[], 1: array<int, array>} */
    public function exportRows(string $what, array $x, ?int $classId): array
    {
        if ($what === 'students') {
            $cls = DB::table('sm_classes')->where('id', (int) $classId)->first();
            if (!$cls) $this->fail('Không tìm thấy lớp học.');
            $d = $this->students((int) $classId, $x)['data'];
            return [['STT', 'Mã học sinh', 'Họ tên', 'Giới tính', 'Ngày sinh', 'Điểm TB', 'Vắng có phép', 'Vắng không phép', 'Đi muộn', 'Hạnh kiểm', 'Điểm vi phạm', 'Chức vụ', 'Tổ', 'Còn nợ phí'],
                collect($d)->map(fn ($s, $i) => [$i + 1, $s['code'], $s['full_name'], $s['gender'], $s['birth_date'], $s['avg'], $s['absent_excused'], $s['absent_unexcused'], $s['late'], $s['conduct'], $s['disc_points'], $s['officer_label'], $s['group'], $s['debt']])->all()];
        }
        $all = $this->classes($x);
        return [['Lớp', 'Khối', 'Giáo viên chủ nhiệm', 'Phòng', 'Sĩ số', 'Tối đa', 'Nam', 'Nữ', 'Chuyên cần (%)', 'Điểm TB', 'Điểm vi phạm', 'Khen thưởng', 'HS nợ phí', 'Tiền nợ', 'Điểm xếp hạng', 'Mức cảnh báo', 'Trạng thái'],
            $all->map(fn ($c) => [$c->name, $c->grade, $c->hr_name, $c->room, $c->size, $c->capacity, $c->male, $c->female, $c->att['rate'], $c->avg, $c->disc['points'], $c->commendations, $c->debt['students'], $c->debt['amount'], $c->score, ['ok' => 'Ổn định', 'warn' => 'Cần lưu ý', 'bad' => 'Báo động'][$c->level], $c->status === 'active' ? 'Đang hoạt động' : 'Đã đóng'])->all()];
    }
}