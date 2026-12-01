<?php

namespace Modules\Statistics\Controllers;

use App\Core\Traits\ApiResponse;
use Illuminate\Http\Request;
use Illuminate\Routing\Controller;
use Illuminate\Support\Facades\DB;
use Modules\Statistics\Middleware\ReportAccess;
use Modules\Statistics\Services\StatService;

/** Xuất báo cáo CSV (mở bằng Excel), bộ lọc đã lưu và nhật ký xuất. */
class ReportExportController extends Controller
{
    use ApiResponse;

    public const TYPES = [
        'students'   => 'Danh sách học sinh theo lớp',
        'grades'     => 'Bảng điểm tổng hợp học kỳ',
        'attendance' => 'Tổng hợp chuyên cần theo học sinh',
        'debts'      => 'Danh sách công nợ học phí',
    ];

    public function __construct(private StatService $st) {}

    public function types(Request $r)
    {
        $fin = $r->user()->hasAnyRole(ReportAccess::FINANCE_ROLES);
        return $this->success(collect(self::TYPES)->filter(fn ($_, $k) => $k !== 'debts' || $fin)->map(fn ($v, $k) => ['id' => $k, 'name' => $v])->values());
    }

    public function export(Request $r, string $type)
    {
        if (! isset(self::TYPES[$type])) return $this->error('Loại báo cáo không tồn tại', 404);
        if ($type === 'debts' && ! $r->user()->hasAnyRole(ReportAccess::FINANCE_ROLES)) return $this->error('Bạn không có quyền xuất báo cáo tài chính', 403);

        [$y, $s] = $this->st->context($r);
        $grade = $r->query('grade'); $classId = $r->query('class_id');
        [$head, $query] = $this->build($type, $y, $s, $grade, $classId, $r);
        $count = (clone $query)->count();
        $this->st->logExport($r, $type, $r->query(), $count);

        $name = 'bao-cao-' . $type . '-' . now()->format('Ymd-His') . '.csv';
        return response()->streamDownload(function () use ($head, $query) {
            $o = fopen('php://output', 'w');
            fwrite($o, "\xEF\xBB\xBF");
            fputcsv($o, $head);
            foreach ($query->cursor() as $row) fputcsv($o, array_values((array) $row));
            fclose($o);
        }, $name, ['Content-Type' => 'text/csv; charset=UTF-8']);
    }

    /** @return array{0:array,1:\Illuminate\Database\Query\Builder} */
    private function build(string $type, int $y, int $s, $grade, $classId, Request $r): array
    {
        if ($type === 'students') {
            $q = DB::table('sm_enrollments as e')->join('sm_students as st', 'st.id', '=', 'e.student_id')->join('sm_classes as c', 'c.id', '=', 'e.class_id')
                ->where('e.school_year_id', $y)->orderBy('c.grade')->orderBy('c.name')->orderBy('st.full_name')
                ->selectRaw("c.name, c.grade, st.code, st.full_name, st.gender, DATE_FORMAT(st.birth_date,'%d/%m/%Y'), st.admission_year");
            if ($grade) $q->where('c.grade', (int) $grade);
            if ($classId) $q->where('e.class_id', (int) $classId);
            return [['Lớp', 'Khối', 'Mã HS', 'Họ và tên', 'Giới tính', 'Ngày sinh', 'Năm nhập học'], $q];
        }
        if ($type === 'grades') {
            $q = DB::table('sm_grades as g')->join('sm_students as st', 'st.id', '=', 'g.student_id')->join('sm_classes as c', 'c.id', '=', 'g.class_id')->join('sm_subjects as sb', 'sb.id', '=', 'g.subject_id')
                ->where('g.school_year_id', $y)->where('g.semester', $s)->orderBy('c.grade')->orderBy('c.name')->orderBy('st.full_name')->orderBy('sb.sort_order')
                ->selectRaw('c.name, st.code, st.full_name, sb.name, g.tx1, g.tx2, g.tx3, g.tx4, g.gk, g.ck, g.tbm');
            if ($grade) $q->where('c.grade', (int) $grade);
            if ($classId) $q->where('g.class_id', (int) $classId);
            return [['Lớp', 'Mã HS', 'Họ và tên', 'Môn', 'TX1', 'TX2', 'TX3', 'TX4', 'Giữa kỳ', 'Cuối kỳ', 'ĐTB môn'], $q];
        }
        if ($type === 'attendance') {
            $from = $r->query('from'); $to = $r->query('to');
            $q = DB::table('sm_att_records as a')->join('sm_students as st', 'st.id', '=', 'a.student_id')->join('sm_classes as c', 'c.id', '=', 'a.class_id')
                ->where('a.school_year_id', $y)->groupBy('c.id', 'c.name', 'c.grade', 'st.id', 'st.code', 'st.full_name')->orderBy('c.grade')->orderBy('c.name')->orderBy('st.full_name')
                ->selectRaw("c.name, st.code, st.full_name, COUNT(*) as tong, SUM(a.status='present') as cm, SUM(a.status='late') as dm, SUM(a.status='excused') as vcp, SUM(a.status='unexcused') as vkp");
            if ($from) $q->where('a.att_date', '>=', $from);
            if ($to) $q->where('a.att_date', '<=', $to);
            if ($grade) $q->where('c.grade', (int) $grade);
            if ($classId) $q->where('a.class_id', (int) $classId);
            return [['Lớp', 'Mã HS', 'Họ và tên', 'Tổng buổi', 'Có mặt', 'Đi muộn', 'Vắng có phép', 'Vắng không phép'], $q];
        }
        // debts
        $q = DB::table('sm_invoices as i')->join('sm_students as st', 'st.id', '=', 'i.student_id')
            ->leftJoin('sm_enrollments as e', function ($j) { $j->on('e.student_id', '=', 'i.student_id')->on('e.school_year_id', '=', 'i.school_year_id'); })
            ->leftJoin('sm_classes as c', 'c.id', '=', 'e.class_id')
            ->where('i.school_year_id', $y)->where('i.status', 'issued')
            ->whereRaw("i.total > COALESCE((SELECT SUM(p.amount) FROM sm_payments p WHERE p.invoice_id=i.id AND p.status='confirmed'),0)")
            ->orderBy('c.grade')->orderBy('c.name')->orderBy('st.full_name')
            ->selectRaw("c.name, st.code, st.full_name, i.code as hd, i.title, DATE_FORMAT(i.due_date,'%d/%m/%Y'), i.total,
                COALESCE((SELECT SUM(p.amount) FROM sm_payments p WHERE p.invoice_id=i.id AND p.status='confirmed'),0) as paid,
                i.total - COALESCE((SELECT SUM(p.amount) FROM sm_payments p WHERE p.invoice_id=i.id AND p.status='confirmed'),0) as debt");
        if ($grade) $q->where('c.grade', (int) $grade);
        if ($classId) $q->where('e.class_id', (int) $classId);
        return [['Lớp', 'Mã HS', 'Họ và tên', 'Số hóa đơn', 'Nội dung', 'Hạn nộp', 'Phải thu (đ)', 'Đã thu (đ)', 'Còn nợ (đ)'], $q];
    }

    public function logs()
    {
        $types = self::TYPES;
        return $this->success(DB::table('rpt_export_logs')->orderByDesc('id')->limit(30)->get()->map(function ($x) use ($types) {
            $x->type_name = $types[$x->report_type] ?? $x->report_type; $x->params = $x->params ? json_decode($x->params, true) : null; return $x;
        }));
    }

    /* ---- bộ lọc đã lưu ---- */
    public function saved(Request $r)
    {
        return $this->success(DB::table('rpt_saved_reports')->where('user_id', $r->user()->id)->orderByDesc('id')->get()->map(function ($x) { $x->params = $x->params ? json_decode($x->params, true) : []; return $x; }));
    }

    public function saveFilter(Request $r)
    {
        $d = $r->validate(['name' => 'required|string|max:120', 'report_type' => 'required|in:overview,students,academic,attendance,finance,teachers', 'params' => 'nullable|array']);
        $id = DB::table('rpt_saved_reports')->insertGetId(['user_id' => $r->user()->id, 'name' => $d['name'], 'report_type' => $d['report_type'],
            'params' => json_encode($d['params'] ?? [], JSON_UNESCAPED_UNICODE), 'created_at' => now()]);
        return $this->success(['id' => $id], 'Đã lưu bộ lọc báo cáo', 201);
    }

    public function deleteSaved(Request $r, int $id)
    {
        $n = DB::table('rpt_saved_reports')->where('id', $id)->where('user_id', $r->user()->id)->delete();
        return $n ? $this->success(null, 'Đã xóa') : $this->error('Không tìm thấy', 404);
    }
}
