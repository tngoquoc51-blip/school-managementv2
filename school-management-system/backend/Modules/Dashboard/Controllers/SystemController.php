<?php

namespace Modules\Dashboard\Controllers;

use App\Http\Controllers\Controller;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Modules\Dashboard\Services\DashboardService;

/** Cảnh báo & bảo mật, sức khỏe hệ thống, kiểm tra toàn vẹn dữ liệu. */
class SystemController extends Controller
{
    public function __construct(private DashboardService $d) {}

    /* ---------------------------------------------------------------- CẢNH BÁO */
    public function alerts(Request $r)
    {
        $c = $this->d->ctx($r);
        $log = DB::table('sm_log_alerts')->orderByRaw("FIELD(status,'open','ack','resolved')")->orderByRaw("FIELD(severity,'critical','warning','info')")->orderByDesc('created_at')->limit(40)
            ->get(['id', 'severity', 'title', 'detail', 'actor_label', 'ip', 'status', 'created_at', 'ack_by', 'resolved_by'])->map(fn ($a) => (array) $a + ['src' => 'log']);
        $mon = DB::table('sm_mon_alerts')->orderByRaw("FIELD(status,'open','ack','resolved')")->orderByDesc('created_at')->limit(20)
            ->get(['id', 'severity', 'title', 'detail', 'status', 'created_at', 'ack_by', 'resolved_by'])->map(fn ($a) => (array) $a + ['src' => 'mon', 'actor_label' => null, 'ip' => null]);
        $count = fn (string $t) => DB::table($t)->selectRaw("SUM(status='open') open_n, SUM(status='ack') ack_n, SUM(status='resolved') resolved_n, SUM(status='open' AND severity='critical') crit")->first();
        $l = $count('sm_log_alerts'); $m = $count('sm_mon_alerts');

        $loginDaily = DB::table('sm_audit_logs')->where('occurred_at', '>=', now()->subDays(14))->where(fn ($w) => $w->where('severity', 'critical')->orWhereIn('status', ['denied', 'error']))
            ->groupBy(DB::raw('DATE(occurred_at)'))->orderBy(DB::raw('DATE(occurred_at)'))->selectRaw('DATE(occurred_at) d, COUNT(*) n')->get();
        $topIp = DB::table('sm_audit_logs')->where('occurred_at', '>=', now()->subDays(14))->whereIn('status', ['denied', 'error'])->whereNotNull('ip')
            ->groupBy('ip')->orderByDesc(DB::raw('COUNT(*)'))->limit(5)->selectRaw('ip, COUNT(*) n')->get();
        $acc = fn (string $t) => DB::table($t)->selectRaw('SUM(failed_attempts > 0) failed, SUM(locked_until > NOW()) locked, SUM(last_login_at IS NULL) never, COUNT(*) n')->first();
        $staff = $acc('sm_staff_accounts'); $stu = $acc('sm_accounts');
        $mustChange = DB::table('sm_accounts')->where('must_change_password', 1)->count();
        $byRole = DB::table('sm_staff_accounts')->groupBy('role')->selectRaw('role, COUNT(*) n, SUM(last_login_at >= ?) active7', [now()->subDays(7)])->orderByDesc('n')->get();

        return $this->d->ok(['alerts' => $log->concat($mon)->sortBy(fn ($a) => [['open' => 0, 'ack' => 1, 'resolved' => 2][$a['status']] ?? 3, ['critical' => 0, 'warning' => 1, 'info' => 2][$a['severity']] ?? 3])->values(),
            'counts' => ['open' => (int) $l->open_n + (int) $m->open_n, 'ack' => (int) $l->ack_n + (int) $m->ack_n, 'resolved' => (int) $l->resolved_n + (int) $m->resolved_n, 'critical' => (int) $l->crit + (int) $m->crit],
            'security' => ['staff' => $staff, 'students' => $stu, 'must_change_password' => $mustChange, 'failed_daily' => $loginDaily, 'top_ip' => $topIp, 'by_role' => $byRole]], $this->d->metaCtx($c));
    }

    /** Xác nhận (ack) hoặc đóng (resolve) một cảnh báo; có ghi nhật ký. */
    public function act(Request $r, string $src, int $id, string $do)
    {
        abort_unless(in_array($src, ['log', 'mon'], true) && in_array($do, ['ack', 'resolve'], true), 404);
        $tbl = $src === 'log' ? 'sm_log_alerts' : 'sm_mon_alerts';
        $row = DB::table($tbl)->find($id); abort_if(! $row, 404, 'Không tìm thấy cảnh báo.');
        $who = (string) ($r->user()->name ?? 'admin');
        $upd = $do === 'ack' ? ['status' => 'ack', 'ack_by' => $who, 'ack_at' => now()] : ['status' => 'resolved', 'resolved_by' => $who, 'resolved_at' => now()];
        if ($src === 'log' && $do === 'resolve' && $r->filled('note')) $upd['resolve_note'] = mb_substr((string) $r->input('note'), 0, 500);
        DB::table($tbl)->where('id', $id)->update($upd);
        return $this->d->ok(['id' => $id, 'src' => $src, 'status' => $upd['status']]);
    }

    /* ---------------------------------------------------------------- SỨC KHỎE HỆ THỐNG */
    public function health(Request $r)
    {
        $c = $this->d->ctx($r);
        $t0 = microtime(true); DB::select('select 1'); $ping = round((microtime(true) - $t0) * 1000, 1);
        $db = DB::selectOne('SELECT ROUND(SUM(data_length+index_length)/1048576,1) mb, COUNT(*) tables_n FROM information_schema.tables WHERE table_schema = DATABASE()');
        $big = DB::select('SELECT table_name name, table_rows `rows`, ROUND((data_length+index_length)/1048576,1) mb FROM information_schema.tables WHERE table_schema = DATABASE() ORDER BY (data_length+index_length) DESC LIMIT 8');
        $free = @disk_free_space(base_path()); $total = @disk_total_space(base_path());
        $backups = Schema::hasTable('sm_backups') ? DB::table('sm_backups')->orderByDesc('id')->limit(5)->get(['code', 'type', 'status', 'file_size', 'error_message', 'created_at']) : collect();
        $lastOk = $backups->firstWhere('status', 'success') ?? $backups->firstWhere('status', 'completed');
        $jobs = Schema::hasTable('jobs') ? DB::table('jobs')->count() : 0; $failedJobs = Schema::hasTable('failed_jobs') ? DB::table('failed_jobs')->count() : 0;
        $req = null;
        try { if (Schema::hasTable('sm_mon_requests')) $req = DB::table('sm_mon_requests')->where('created_at', '>=', now()->subHour())->selectRaw('COUNT(*) n, ROUND(AVG(duration_ms)) avg_ms, SUM(status_code >= 500) errors')->first(); } catch (\Throwable) {}

        $debug = (bool) config('app.debug'); $env = app()->environment();
        $checks = [
            ['key' => 'db', 'label' => 'Kết nối cơ sở dữ liệu', 'status' => $ping < 200 ? 'ok' : 'warn', 'detail' => "Phản hồi {$ping} ms · {$db->tables_n} bảng · {$db->mb} MB"],
            ['key' => 'debug', 'label' => 'Chế độ gỡ lỗi (APP_DEBUG)', 'status' => $debug ? 'bad' : 'ok', 'detail' => $debug ? 'Đang BẬT – lộ thông tin lỗi. Đặt APP_DEBUG=false khi chạy thật.' : 'Đã tắt'],
            ['key' => 'env', 'label' => 'Môi trường chạy', 'status' => $env === 'production' ? 'ok' : 'warn', 'detail' => "APP_ENV = $env"],
            ['key' => 'disk', 'label' => 'Dung lượng đĩa', 'status' => ($total && $free / $total < 0.1) ? 'bad' : (($total && $free / $total < 0.2) ? 'warn' : 'ok'), 'detail' => $total ? round($free / 1073741824, 1) . ' GB trống / ' . round($total / 1073741824, 1) . ' GB' : 'Không đọc được'],
            ['key' => 'storage', 'label' => 'Thư mục storage ghi được', 'status' => is_writable(storage_path()) ? 'ok' : 'bad', 'detail' => storage_path()],
            ['key' => 'backup', 'label' => 'Sao lưu gần nhất', 'status' => $lastOk && now()->diffInDays($lastOk->created_at) <= 7 ? 'ok' : 'warn', 'detail' => $lastOk ? 'Thành công lúc ' . $lastOk->created_at : 'Chưa có bản sao lưu thành công'],
            ['key' => 'queue', 'label' => 'Hàng đợi tác vụ', 'status' => $failedJobs ? 'warn' : 'ok', 'detail' => "Driver: " . config('queue.default') . " · chờ $jobs · lỗi $failedJobs"],
            ['key' => 'cache', 'label' => 'Bộ nhớ đệm', 'status' => 'ok', 'detail' => 'Driver: ' . config('cache.default')],
        ];
        $score = (int) round(collect($checks)->avg(fn ($k) => ['ok' => 100, 'warn' => 60, 'bad' => 0][$k['status']]));
        return $this->d->ok(['score' => $score, 'checks' => $checks, 'db' => ['ping_ms' => $ping, 'size_mb' => (float) $db->mb, 'tables' => (int) $db->tables_n, 'largest' => $big],
            'runtime' => ['php' => PHP_VERSION, 'laravel' => app()->version(), 'env' => $env, 'timezone' => config('app.timezone'), 'server_time' => now()->toDateTimeString(), 'memory_mb' => round(memory_get_peak_usage(true) / 1048576, 1)],
            'backups' => $backups, 'requests_last_hour' => $req], $this->d->metaCtx($c));
    }

    /* ---------------------------------------------------------------- TOÀN VẸN DỮ LIỆU */
    public function integrity(Request $r)
    {
        $c = $this->d->ctx($r); $y = $c['year'];
        $data = $this->d->remember($c, 'integrity', 300, function () use ($c, $y) {
            $one = fn (string $sql, array $b = []) => (int) (DB::selectOne($sql, $b)->n ?? 0);
            $sample = fn (string $sql, array $b = []) => collect(DB::select($sql . ' LIMIT 5', $b))->map(fn ($x) => (array) $x)->all();
            $checks = [];
            $add = function (string $key, string $label, string $sev, int $n, string $hint, array $s = []) use (&$checks) { $checks[] = compact('key', 'label', 'sev', 'n', 'hint') + ['sample' => $s]; };

            $add('dup_code', 'Mã học sinh trùng nhau', 'bad', $one('SELECT COUNT(*) n FROM (SELECT code FROM sm_students GROUP BY code HAVING COUNT(*)>1) x'), 'Mỗi học sinh phải có một mã duy nhất.');
            $add('dup_person', 'Trùng họ tên và ngày sinh', 'warn', $one('SELECT COUNT(*) n FROM (SELECT full_name FROM sm_students GROUP BY full_name, birth_date HAVING COUNT(*)>1) x'), 'Có thể là nhập trùng một học sinh.');
            $add('multi_class', 'Học sinh xếp vào nhiều lớp trong cùng năm học', 'bad', $one('SELECT COUNT(*) n FROM (SELECT student_id FROM sm_enrollments WHERE school_year_id=? GROUP BY student_id HAVING COUNT(*)>1) x', [$y]), 'Mỗi học sinh chỉ thuộc một lớp.');
            $add('no_class', 'Học sinh đang học nhưng chưa có lớp', 'bad', $one("SELECT COUNT(*) n FROM sm_students s WHERE s.status='active' AND NOT EXISTS (SELECT 1 FROM sm_enrollments e WHERE e.student_id=s.id AND e.school_year_id=?)", [$y]), 'Cần xếp lớp.');
            $dupSig = $one("SELECT COUNT(*) n FROM (SELECT sig FROM (SELECT student_id, MD5(GROUP_CONCAT(CONCAT_WS(',',semester,subject_id,tx1,tx2,tx3,tx4,gk,ck,tbm) ORDER BY semester,subject_id SEPARATOR '|')) sig FROM sm_grades WHERE school_year_id=? GROUP BY student_id) a GROUP BY sig HAVING COUNT(*)>1) x", [$y]);
            $add('dup_scores', 'Hai học sinh có bảng điểm giống hệt nhau', 'bad', $dupSig, 'Bảng điểm của mỗi học sinh phải khác nhau (kiểm tra toàn bộ điểm thành phần của cả năm).');
            $add('class_no_gvcn', 'Lớp chưa có giáo viên chủ nhiệm', 'bad', $one('SELECT COUNT(*) n FROM sm_classes WHERE school_year_id=? AND homeroom_teacher_id IS NULL', [$y]), 'Phân công GVCN cho lớp.');
            $add('gvcn_multi', 'Giáo viên chủ nhiệm nhiều hơn một lớp', 'warn', $one('SELECT COUNT(*) n FROM (SELECT homeroom_teacher_id FROM sm_classes WHERE school_year_id=? AND homeroom_teacher_id IS NOT NULL GROUP BY homeroom_teacher_id HAVING COUNT(*)>1) x', [$y]), 'Mỗi lớp nên có GVCN riêng.');
            $add('over_capacity', 'Lớp vượt sĩ số tối đa', 'warn', $one('SELECT COUNT(*) n FROM sm_classes k WHERE k.school_year_id=? AND (SELECT COUNT(*) FROM sm_enrollments e WHERE e.class_id=k.id) > k.capacity', [$y]), 'So sánh sĩ số với sức chứa.');
            $add('score_range', 'Điểm nằm ngoài khoảng 0–10', 'bad', $one('SELECT COUNT(*) n FROM sm_grades WHERE school_year_id=? AND (tbm<0 OR tbm>10 OR tx1>10 OR tx2>10 OR tx3>10 OR tx4>10 OR gk>10 OR ck>10)', [$y]), 'Nhập sai điểm.');
            $add('grade_class', 'Điểm ghi sai lớp so với học bạ', 'bad', $one('SELECT COUNT(*) n FROM sm_grades g JOIN sm_enrollments e ON e.student_id=g.student_id AND e.school_year_id=g.school_year_id WHERE g.school_year_id=? AND g.class_id<>e.class_id', [$y]), 'Điểm đang gắn với lớp khác.');
            $add('no_account', 'Học sinh chưa có tài khoản', 'warn', $one("SELECT COUNT(*) n FROM sm_students s WHERE s.status='active' AND NOT EXISTS (SELECT 1 FROM sm_accounts a WHERE a.student_id=s.id)"), 'Tạo tài khoản cổng học sinh.');
            $add('dup_year', 'Năm học bị khai báo trùng nhãn', 'warn', $one('SELECT COUNT(*) n FROM (SELECT label FROM sm_school_years GROUP BY label HAVING COUNT(*)>1) x'), 'Nên giữ một năm học cho mỗi nhãn, tránh chọn nhầm năm khi nhập liệu.', $sample('SELECT id, label, is_current, status FROM sm_school_years WHERE label IN (SELECT label FROM sm_school_years GROUP BY label HAVING COUNT(*)>1)'));
            $add('att_outside', 'Điểm danh có ngày nằm ngoài năm học', 'warn', $one('SELECT COUNT(*) n FROM sm_att_records a JOIN sm_school_years y ON y.id=a.school_year_id WHERE a.school_year_id=? AND (a.att_date < y.start_date OR a.att_date > y.end_date)', [$y]), 'Ngày điểm danh không khớp ngày bắt đầu/kết thúc của năm học đang chọn.');
            $add('inv_outside', 'Hóa đơn có ngày lập trước khi năm học bắt đầu', 'info', $one('SELECT COUNT(*) n FROM sm_invoices i JOIN sm_school_years y ON y.id=i.school_year_id WHERE i.school_year_id=? AND i.issue_date < y.start_date', [$y]), 'Kiểm tra lại năm học gắn với hóa đơn.');
            $add('no_conduct', 'Học sinh chưa có hạnh kiểm', 'warn', $one('SELECT COUNT(*) n FROM sm_enrollments e WHERE e.school_year_id=? AND NOT EXISTS (SELECT 1 FROM sm_conduct c WHERE c.student_id=e.student_id AND c.school_year_id=e.school_year_id)', [$y]), 'GVCN cần nhập hạnh kiểm.');
            $add('class_id_null', 'Cột sm_students.class_id để trống', 'info', $one("SELECT COUNT(*) n FROM sm_students WHERE status='active' AND class_id IS NULL"), 'Hệ thống lấy lớp từ bảng ghi danh (sm_enrollments) nên không ảnh hưởng, chỉ để biết.');
            $bad = collect($checks)->where('n', '>', 0)->groupBy('sev')->map->count();
            return ['checks' => $checks, 'passed' => collect($checks)->where('n', 0)->count(), 'total' => count($checks), 'issues' => $bad, 'checked_at' => now()->toDateTimeString(),
                'students' => (int) DB::table('sm_enrollments')->where('school_year_id', $y)->count()];
        });
        return $this->d->ok($data, $this->d->metaCtx($c));
    }
}
