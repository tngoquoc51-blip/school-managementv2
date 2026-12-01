<?php

namespace Modules\Dashboard\Controllers;

use App\Http\Controllers\Controller;
use Carbon\Carbon;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Modules\Dashboard\Services\DashboardService;
use Modules\Statistics\Services\StatService;

class OverviewController extends Controller
{
    public function __construct(private DashboardService $d, private StatService $st) {}

    /** Danh sách năm học + học kỳ để chọn ở thanh trên. */
    public function meta(Request $r)
    {
        $c = $this->d->ctx($r);
        $years = DB::table('sm_school_years')->orderByDesc('is_current')->orderByDesc('id')
            ->get(['id', 'label', 'start_date', 'end_date', 'is_current', 'status']);
        return $this->d->ok([
            'years' => $years, 'context' => $this->d->metaCtx($c),
            'thresholds' => $this->d->thresholds(), 'flag_labels' => DashboardService::FLAG_LABELS,
            'levels' => DashboardService::LEVELS, 'conduct' => DashboardService::CONDUCT,
            'server_time' => now()->toIso8601String(),
        ]);
    }

    /** Trang chủ Dashboard: KPI, bản đồ 18 lớp, xu hướng, việc cần xử lý, hoạt động gần đây. */
    public function overview(Request $r)
    {
        $c = $this->d->ctx($r);
        $data = $this->d->remember($c, 'overview', 60, fn () => $this->build($c));
        $this->d->snapshot($c, $data['kpi'] + ['pending_items' => count($data['attention'])]);
        $data['trend'] = $this->snapshots($c);
        return $this->d->ok($data, $this->d->metaCtx($c));
    }

    private function build(array $c): array
    {
        $facts = $this->d->facts($c);
        $classes = $this->d->classes($c);
        $t = $this->d->thresholds();
        $ref = $this->d->attRef($c);
        $lateOk = $this->st->lateCounts();

        $students = count($facts);
        $avgs = array_values(array_filter(array_column($facts, 'avg'), fn ($v) => $v !== null));
        $dist = $this->d->dist($facts);

        // Chuyên cần 30 ngày gần nhất có dữ liệu
        $trend = []; $attRate = null;
        if ($ref['ref']) {
            $from = Carbon::parse($ref['ref'])->subDays(29)->toDateString();
            $rows = DB::table('sm_att_records')->where('school_year_id', $c['year'])->whereBetween('att_date', [$from, $ref['ref']])
                ->groupBy('att_date')->orderBy('att_date')
                ->selectRaw("att_date d, COUNT(*) n, SUM(status='present') p, SUM(status='late') l, SUM(status='excused') e, SUM(status='unexcused') u")->get();
            $tot = 0; $pres = 0;
            foreach ($rows as $x) {
                $pr = $x->p + ($lateOk ? $x->l : 0); $tot += $x->n; $pres += $pr;
                $trend[] = ['date' => $x->d, 'rate' => $this->d->pct($pr, $x->n), 'excused' => (int) $x->e, 'unexcused' => (int) $x->u, 'late' => (int) $x->l];
            }
            $attRate = $this->d->pct($pres, $tot);
        }

        // Tài chính năm học
        $fin = DB::table('sm_invoices as i')
            ->leftJoin(DB::raw("(SELECT invoice_id, SUM(amount) paid FROM sm_payments WHERE status='confirmed' GROUP BY invoice_id) p"), 'p.invoice_id', '=', 'i.id')
            ->where('i.school_year_id', $c['year'])->selectRaw('SUM(i.total) billed, SUM(COALESCE(p.paid,0)) paid')->first();
        $billed = (int) ($fin->billed ?? 0); $paid = (int) ($fin->paid ?? 0);

        $teachers = DB::table('sm_teachers')->where('status', 'active')->count();
        $staffAcc = DB::table('sm_staff_accounts')->selectRaw("COUNT(*) n, SUM(status='active') a, SUM(locked_until > NOW()) locked")->first();
        $stuAcc = DB::table('sm_accounts')->selectRaw("COUNT(*) n, SUM(status='active') a, SUM(locked_until > NOW()) locked")->first();
        $gvcn = collect($classes)->filter(fn ($k) => $k['gvcn'])->count();

        $attention = $this->attention($c, $facts, $classes);
        $openAlerts = collect($attention)->whereIn('key', ['log_alerts', 'mon_alerts'])->sum('count');

        $kpi = [
            'students' => $students, 'teachers' => $teachers, 'classes' => count($classes), 'homeroom' => $gvcn,
            'avg' => $avgs ? round(array_sum($avgs) / count($avgs), 2) : null,
            'pass_rate' => $this->d->pct(count(array_filter($avgs, fn ($v) => $v >= $t['pass'])), count($avgs)),
            'good_rate' => $this->d->pct(($dist['levels']['Giỏi'] + $dist['levels']['Khá']), $students),
            'att_rate' => $attRate, 'att_window_days' => count($trend),
            'billed' => $billed, 'paid' => $paid, 'debt' => max(0, $billed - $paid), 'fee_paid_pct' => $this->d->pct($paid, $billed),
            'at_risk' => count(array_filter($facts, fn ($f) => $f['risk'] >= 2)),
            'staff_accounts' => (int) $staffAcc->n, 'staff_active' => (int) $staffAcc->a,
            'student_accounts' => (int) $stuAcc->n, 'student_active' => (int) $stuAcc->a,
            'locked_accounts' => (int) $staffAcc->locked + (int) $stuAcc->locked,
            'open_alerts' => (int) $openAlerts,
            'boys' => count(array_filter($facts, fn ($f) => $f['gender'] === 'Nam')),
            'girls' => count(array_filter($facts, fn ($f) => $f['gender'] === 'Nữ')),
        ];

        $grades = [];
        foreach ([10, 11, 12] as $g) {
            $rows = array_filter($facts, fn ($f) => $f['grade'] === $g);
            $a = array_values(array_filter(array_column($rows, 'avg'), fn ($v) => $v !== null));
            $grades[] = ['grade' => $g, 'students' => count($rows), 'classes' => count(array_filter($classes, fn ($k) => $k['grade'] === $g)),
                'avg' => $a ? round(array_sum($a) / count($a), 2) : null, 'levels' => $this->d->dist($rows)['levels']];
        }

        $activity = DB::table('sm_audit_logs')->whereNotIn('action', ['get:gv/approvals/stats', 'get:gv/approvals/overview'])
            ->where('action', 'not like', 'get:%')->orderByDesc('occurred_at')->limit(12)
            ->get(['occurred_at', 'actor_name', 'actor_role', 'module', 'action', 'summary', 'severity', 'status', 'ip'])
            ->map(fn ($a) => [
                'time' => $a->occurred_at, 'actor' => $a->actor_name ?: 'Hệ thống', 'role' => $a->actor_role, 'module' => $a->module,
                'action' => $a->action, 'summary' => $a->summary ?: $a->action,
                'level' => $a->severity === 'critical' || $a->status === 'error' ? 'danger' : ($a->severity === 'warning' || $a->status === 'denied' ? 'warning' : 'ok'),
            ]);

        $exams = DB::table('sm_exam_schedules as s')->join('sm_exam_periods as p', 'p.id', '=', 's.exam_period_id')
            ->join('sm_subjects as sb', 'sb.id', '=', 's.subject_id')->where('p.school_year_id', $c['year'])
            ->orderBy('s.exam_date')->orderBy('s.start_time')
            ->get(['s.exam_date', 's.start_time', 's.duration_minutes', 's.grade', 'sb.name as subject', 'p.name as period', 'p.code'])->toArray();

        return compact('kpi', 'grades', 'activity') + [
            'classes' => $classes, 'levels' => $dist['levels'], 'conduct' => $dist['conduct'],
            'attendance' => ['trend' => $trend, 'ref' => $ref],
            'attention' => $attention,
            'exams' => $exams,
        ];
    }

    private function snapshots(array $c): array
    {
        try {
            return DB::table('sm_dash_snapshots')->where('school_year_id', $c['year'])->orderByDesc('snap_date')->limit(30)->get()->reverse()->values()->toArray();
        } catch (\Throwable) { return []; }
    }

    /** Danh sách "việc cần xử lý": mỗi dòng có đường dẫn mở thẳng chức năng liên quan. */
    private function attention(array $c, array $facts, array $classes): array
    {
        $n = fn (string $tbl, array $where) => Schema::hasTable($tbl) ? DB::table($tbl)->where($where)->count() : 0;
        $items = [];
        $add = function (string $key, string $level, string $title, string $detail, int $count, string $href) use (&$items) {
            if ($count > 0) $items[] = compact('key', 'level', 'title', 'detail', 'count', 'href');
        };

        $logOpen = $n('sm_log_alerts', ['status' => 'open']);
        $monOpen = $n('sm_mon_alerts', ['status' => 'open']);
        $crit = Schema::hasTable('sm_log_alerts') ? DB::table('sm_log_alerts')->where('status', 'open')->where('severity', 'critical')->count() : 0;
        $add('log_alerts', $crit ? 'danger' : 'warning', 'Cảnh báo bảo mật chưa xử lý', $crit ? "$crit cảnh báo mức nghiêm trọng" : 'Đăng nhập bất thường, truy cập ngoài giờ', $logOpen, '/admin/dashboard/canh-bao');
        $add('mon_alerts', 'warning', 'Cảnh báo giám sát hệ thống', 'Mật khẩu mặc định, dò mật khẩu…', $monOpen, '/admin/dashboard/canh-bao');
        $add('payments', 'warning', 'Phiếu thu chờ xác nhận', 'Kế toán đã ghi nhận, cần đối soát', $n('sm_payments', ['status' => 'pending']), '/admin/dashboard/hoc-phi');
        $add('discipline', 'warning', 'Vi phạm chờ duyệt', 'Giám thị đã lập biên bản', DB::table('sm_disc_records')->where('school_year_id', $c['year'])->where('status', 'pending')->count(), '/admin/dashboard/ky-luat');
        $add('approvals', 'info', 'Hồ sơ chờ Ban giám hiệu phê duyệt', 'Đổi thông tin, nghỉ dài ngày…', $n('sm_apv_requests', ['status' => 'pending']), '/bgh');
        $add('leaves', 'info', 'Đơn xin nghỉ học chờ duyệt', 'Từ cổng học sinh', $n('sm_leave_requests', ['status' => 'pending']), '/admin/dashboard/diem-danh');

        $nogv = count(array_filter($classes, fn ($k) => ! $k['gvcn']));
        $add('no_gvcn', 'danger', 'Lớp chưa có giáo viên chủ nhiệm', 'Cần phân công trước khi vào học', $nogv, '/admin/classes');
        $risk = count(array_filter($facts, fn ($f) => $f['risk'] >= 2));
        $add('at_risk', 'warning', 'Học sinh cần hỗ trợ', 'Có từ 2 dấu hiệu trở lên (điểm, vắng, hạnh kiểm…)', $risk, '/admin/dashboard/hoc-sinh?risk=1');

        $bk = Schema::hasTable('sm_backups') ? DB::table('sm_backups')->orderByDesc('id')->first() : null;
        if ($bk && $bk->status === 'failed') $add('backup', 'danger', 'Lần sao lưu gần nhất thất bại', mb_substr((string) $bk->error_message, 0, 90), 1, '/admin/backup');
        elseif (! $bk || Carbon::parse($bk->created_at)->lt(now()->subDays(7))) $add('backup', 'warning', 'Đã hơn 7 ngày chưa sao lưu', 'Nên sao lưu trước khi đưa lên máy chủ', 1, '/admin/backup');

        $order = ['danger' => 0, 'warning' => 1, 'info' => 2];
        usort($items, fn ($a, $b) => $order[$a['level']] <=> $order[$b['level']]);
        return $items;
    }

    /** Dữ liệu cho chuông thông báo (tự làm mới mỗi phút). */
    public function feed(Request $r)
    {
        $c = $this->d->ctx($r);
        $items = $this->attention($c, $this->d->facts($c), $this->d->classes($c));
        $unread = (int) DB::table('admin_notifications')->whereNull('read_at')->count();
        return $this->d->ok(['items' => $items, 'unread_admin_notifications' => $unread, 'count' => collect($items)->sum('count')]);
    }

    /** Tìm nhanh (Ctrl+K): học sinh, giáo viên, lớp. */
    public function search(Request $r)
    {
        $q = trim((string) $r->query('q', ''));
        if (mb_strlen($q) < 2) return $this->d->ok(['students' => [], 'teachers' => [], 'classes' => []]);
        $c = $this->d->ctx($r);
        $like = '%' . str_replace(['%', '_'], ['\%', '\_'], $q) . '%';
        $facts = $this->d->facts($c);

        $ids = DB::table('sm_students')->where(fn ($w) => $w->where('code', 'like', $like)->orWhere('full_name', 'like', $like))
            ->orderBy('full_name')->limit(8)->pluck('id')->all();
        $students = array_values(array_filter(array_map(fn ($id) => $facts[$id] ?? null, $ids)));
        $students = array_map(fn ($f) => ['id' => $f['id'], 'code' => $f['code'], 'name' => $f['name'], 'class_name' => $f['class_name'], 'avg' => $f['avg'], 'level' => $f['level']], $students);

        $teachers = DB::table('sm_teachers as t')->leftJoin('sm_subjects as s', 's.id', '=', 't.main_subject_id')
            ->where(fn ($w) => $w->where('t.code', 'like', $like)->orWhere('t.full_name', 'like', $like))
            ->orderBy('t.full_name')->limit(5)->get(['t.id', 't.code', 't.full_name as name', 's.name as subject']);
        $homeroom = DB::table('sm_classes')->where('school_year_id', $c['year'])->whereIn('homeroom_teacher_id', $teachers->pluck('id'))->pluck('name', 'homeroom_teacher_id');
        $teachers = $teachers->map(fn ($t) => (array) $t + ['homeroom_class' => $homeroom[$t->id] ?? null]);

        $classes = collect($this->d->classes($c))->filter(fn ($k) => stripos($k['name'], $q) !== false || ($k['gvcn'] && mb_stripos($k['gvcn']['name'], $q) !== false))
            ->take(5)->map(fn ($k) => ['id' => $k['id'], 'name' => $k['name'], 'gvcn' => $k['gvcn']['name'] ?? null, 'size' => $k['size']])->values();

        return $this->d->ok(compact('students', 'teachers', 'classes'));
    }
}
