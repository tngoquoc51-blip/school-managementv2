<?php

namespace Modules\AccDash\Controllers;

use Illuminate\Http\Request;
use Modules\AccDash\Support\AccRepo;

class DebtController extends BaseController
{
    private function filters(Request $r): array
    {
        return array_filter($r->query(), fn ($k) => in_array($k, ['term', 'grade', 'class_id', 'period_id', 'q', 'status', 'min', 'sort', 'dir'], true), ARRAY_FILTER_USE_KEY);
    }

    public function index(Request $r)
    {
        [$p, $per] = $this->page($r);
        $year = $this->year($r);
        $f = $this->filters($r);
        return $this->success($this->repo->debts($year, $f, $p, $per) + ['aging' => $this->repo->aging($year, $f)]);
    }

    public function export(Request $r)
    {
        $res = $this->repo->debts($this->year($r), $this->filters($r), 1, 5000);
        $rows = array_map(fn ($x) => [$x['code'], $x['full_name'], $x['class_name'], $x['homeroom'], $x['invoiced'], $x['paid'], $x['balance'], $x['overdue'], $x['oldest_due'], $x['days_overdue']], $res['items']);
        return $this->csv('cong-no-' . date('Ymd') . '.csv', AccRepo::csv(['Mã HS', 'Họ tên', 'Lớp', 'GVCN', 'Phải thu', 'Đã thu', 'Còn nợ', 'Quá hạn', 'Hạn sớm nhất', 'Số ngày quá hạn'], $rows));
    }

    public function searchStudents(Request $r)
    {
        return $this->success($this->repo->searchStudents((string) $r->query('q', ''), $this->year($r)));
    }

    public function student(Request $r, int $id)
    {
        $d = $this->repo->studentFinance($id, $this->year($r));
        return $d ? $this->success($d) : $this->error('Không tìm thấy học sinh', 404);
    }

    public function remind(Request $r)
    {
        if ($d = $this->denyWrite($r)) return $d;
        $in = $r->all();
        if ($e = $this->check($in, ['student_ids' => 'required|array', 'channel' => 'required|in:app,sms,call,letter', 'message' => 'required|min:10|max:500'], ['student_ids' => 'Danh sách học sinh', 'channel' => 'Kênh nhắc', 'message' => 'Nội dung'])) return $e;
        if (count($in['student_ids']) > 300) return $this->error('Mỗi lần chỉ nhắc tối đa 300 học sinh', 422);
        $res = $this->repo->remind($in['student_ids'], $this->year($r), $in['channel'], (string) $in['message'], $this->name($r));
        if ($res['sent'] === 0) return $this->error('Không có học sinh nào còn nợ trong danh sách đã chọn', 422);
        return $this->success($res, 'Đã ghi nhận nhắc nợ cho ' . $res['sent'] . ' học sinh');
    }

    public function reminders(Request $r)
    {
        [$p, $per] = $this->page($r);
        return $this->success($this->repo->reminders($p, $per));
    }
}
