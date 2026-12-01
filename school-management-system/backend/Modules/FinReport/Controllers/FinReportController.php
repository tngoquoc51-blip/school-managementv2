<?php
// Đặt tại: backend/Modules/FinReport/Controllers/FinReportController.php

namespace Modules\FinReport\Controllers;

use App\Http\Controllers\Controller;
use Illuminate\Http\Request;
use Modules\FinReport\Services\FinReportService;

class FinReportController extends Controller
{
    public function __construct(private FinReportService $svc) {}

    private function ok($data, string $msg = 'OK')
    {
        return response()->json(['success' => true, 'message' => $msg, 'data' => $data]);
    }

    private function staff(Request $r): array
    {
        $s = (array) $r->attributes->get('kt_staff', []);
        return ['id' => (int) ($s['id'] ?? 0), 'name' => (string) ($s['name'] ?? 'Kế toán')];
    }

    public function meta(Request $r)      { return $this->ok($this->svc->meta($this->svc->filters($r->query()))); }
    public function overview(Request $r)  { return $this->ok($this->svc->overview($this->svc->filters($r->query()))); }
    public function fees(Request $r)      { return $this->ok($this->svc->feeRows($this->svc->filters($r->query()))); }
    public function classes(Request $r)   { return $this->ok($this->svc->classRows($this->svc->filters($r->query()))); }
    public function students(Request $r)  { return $this->ok($this->svc->studentRows($this->svc->filters($r->query()), $r->query())); }

    public function student(Request $r, int $id)
    {
        $d = $this->svc->studentDetail($id, $this->svc->filters($r->query()));
        return $d ? $this->ok($d) : response()->json(['success' => false, 'message' => 'Không tìm thấy học sinh'], 404);
    }

    public function debt(Request $r)
    {
        $f = $this->svc->filters($r->query());
        return $this->ok(['aging' => $this->svc->aging($f), 'debtors' => $this->svc->debtors($f, 100)]);
    }

    public function cashflow(Request $r)
    {
        return $this->ok($this->svc->cashflow($this->svc->filters($r->query()), $r->query('from'), $r->query('to')));
    }

    public function transactions(Request $r)
    {
        return $this->ok($this->svc->transactions($this->svc->filters($r->query()), $r->query()));
    }

    /* ---- Báo cáo đã lưu ---- */
    public function saved(Request $r) { return $this->ok($this->svc->saved($this->staff($r)['id'])); }

    public function save(Request $r)
    {
        $d = $r->validate(['name' => 'required|string|max:120', 'type' => 'required|string|max:30', 'params' => 'nullable|array']);
        $id = $this->svc->saveReport($this->staff($r)['id'], $d['name'], $d['type'], $d['params'] ?? []);
        return $this->ok(['id' => $id], 'Đã lưu bộ lọc báo cáo');
    }

    public function destroy(Request $r, int $id)
    {
        $this->svc->deleteReport($this->staff($r)['id'], $id);
        return $this->ok(null, 'Đã xóa');
    }

    /* ---- Xuất CSV (UTF-8 BOM, mở thẳng bằng Excel) ---- */
    public function export(Request $r, string $type)
    {
        $f = $this->svc->filters($r->query());
        $vnd = fn ($n) => (int) $n;
        $methods = ['cash' => 'Tiền mặt', 'bank_transfer' => 'Chuyển khoản', 'card' => 'Thẻ', 'momo' => 'MoMo', 'vnpay' => 'VNPay', 'wallet' => 'Ví', 'other' => 'Khác'];
        $stt = ['paid' => 'Đã nộp đủ', 'partial' => 'Nộp một phần', 'unpaid' => 'Chưa nộp', 'none' => 'Chưa có hóa đơn',
                'confirmed' => 'Đã xác nhận', 'pending' => 'Chờ xác nhận', 'rejected' => 'Từ chối'];

        switch ($type) {
            case 'fees':
                $head = ['Mã', 'Khoản thu', 'Nhóm', 'Số HS', 'HS còn nợ', 'Phải thu', 'Đã thu', 'Còn lại', 'Tỷ lệ %'];
                $rows = array_map(fn ($x) => [$x['code'], $x['name'], $x['category'] ?? '', $x['students'], $x['owing_students'], $x['billed'], $x['collected'], $x['outstanding'], $x['rate']], $this->svc->feeRows($f));
                break;
            case 'classes':
                $head = ['Lớp', 'Khối', 'GVCN', 'Mã GV', 'Sĩ số', 'HS đã nộp đủ', 'HS còn nợ', 'Phải thu', 'Đã thu', 'Còn lại', 'Tỷ lệ %'];
                $rows = array_map(fn ($x) => [$x['name'], $x['grade'], $x['teacher'] ?? '', $x['teacher_code'] ?? '', $x['students'], $x['paid_students'], $x['owing_students'], $x['billed'], $x['collected'], $x['outstanding'], $x['rate']], $this->svc->classRows($f));
                break;
            case 'students':
            case 'debtors':
                $q = $r->query(); $q['per_page'] = 1000;
                if ($type === 'debtors') { $q['status'] = 'owing'; $q['sort'] = 'outstanding'; }
                $head = ['Mã HS', 'Họ tên', 'Giới tính', 'Lớp', 'Phải thu', 'Đã thu', 'Còn nợ', 'Quá hạn', 'Trạng thái', 'Lần nộp gần nhất'];
                $rows = array_map(fn ($x) => [$x['code'], $x['full_name'], $x['gender'], $x['class_name'], $x['billed'], $x['paid'], $x['outstanding'], $x['overdue'], $stt[$x['status']] ?? '', $x['last_paid'] ?? ''], $this->svc->studentRows($f, $q)['rows']);
                break;
            case 'transactions':
                $head = ['Số phiếu', 'Hóa đơn', 'Mã HS', 'Họ tên', 'Lớp', 'Số tiền', 'Hình thức', 'Trạng thái', 'Ngày nộp', 'Người xác nhận'];
                $rows = array_map(fn ($x) => [$x['receipt_code'], $x['invoice_code'], $x['student_code'], $x['full_name'], $x['class_name'] ?? '', $x['amount'], $methods[$x['method']] ?? $x['method'], $stt[$x['status']] ?? $x['status'], $x['paid_at'], $x['confirmed_by'] ?? ''], $this->svc->transactions($f, $r->query(), false)['rows']);
                break;
            case 'cashflow':
                $head = ['Tháng', 'Thu học phí', 'Thu khác', 'Chi', 'Chênh lệch', 'Lũy kế'];
                $rows = array_map(fn ($x) => [$x['month'], $x['fee_income'], $x['other_income'], $x['expense'], $x['net'], $x['cumulative']], $this->svc->cashflow($f, $r->query('from'), $r->query('to'))['months']);
                break;
            default:
                return response()->json(['success' => false, 'message' => 'Loại báo cáo không hợp lệ'], 422);
        }

        $s = $this->staff($r);
        $this->svc->logExport($s['id'], $s['name'], $type, $r->query(), count($rows), $r->ip());
        $name = "bao-cao-{$type}-" . date('Ymd-His') . '.csv';

        return response()->streamDownload(function () use ($head, $rows) {
            $o = fopen('php://output', 'w');
            fwrite($o, "\xEF\xBB\xBF");
            fputcsv($o, $head);
            foreach ($rows as $row) fputcsv($o, $row);
            fclose($o);
        }, $name, ['Content-Type' => 'text/csv; charset=UTF-8']);
    }
}
