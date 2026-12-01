<?php

namespace Modules\AccDash\Controllers;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Modules\AccDash\Support\AccRepo;

class PeriodController extends BaseController
{
    public function index(Request $r)
    {
        return $this->success($this->repo->periods($this->year($r)));
    }

    public function extend(Request $r, int $id)
    {
        if ($d = $this->denyWrite($r)) return $d;
        $in = $r->all();
        if ($e = $this->check($in, ['due_date' => 'required|date', 'reason' => 'required|min:5|max:200'], ['due_date' => 'Hạn mới', 'reason' => 'Lý do'])) return $e;
        try { $this->repo->extendPeriod($id, date('Y-m-d', strtotime($in['due_date'])), trim($in['reason']), $this->name($r)); } catch (\RuntimeException $e) { return $this->error($e->getMessage(), 422); }
        return $this->success(['id' => $id], 'Đã gia hạn đợt thu');
    }

    // ---- miễn giảm
    public function waivers(Request $r)
    {
        return $this->success($this->repo->waivers($this->year($r), trim((string) $r->query('q', ''))));
    }

    public function storeWaiver(Request $r)
    {
        if ($d = $this->denyWrite($r)) return $d;
        $in = $r->all();
        if ($e = $this->check($in, ['student_id' => 'required|integer', 'kind' => 'required|in:poor_household,near_poor,policy_family,sibling,other', 'percent' => 'required|integer|min:1|max:100', 'note' => 'nullable|max:250'],
            ['student_id' => 'Học sinh', 'kind' => 'Diện miễn giảm', 'percent' => 'Tỷ lệ', 'note' => 'Ghi chú'])) return $e;
        $year = $this->year($r);
        if (! $this->repo->one('SELECT id FROM sm_students WHERE id = ?', [$in['student_id']])) return $this->error('Không tìm thấy học sinh', 404);
        if ($this->repo->one('SELECT id FROM sm_fee_waivers WHERE student_id = ? AND school_year_id = ? AND kind = ?', [$in['student_id'], $year, $in['kind']])) return $this->error('Học sinh đã có diện miễn giảm này trong năm học', 422);
        $labels = ['poor_household' => 'Hộ nghèo', 'near_poor' => 'Hộ cận nghèo', 'policy_family' => 'Con thương binh, liệt sĩ', 'sibling' => 'Anh chị em cùng học tại trường', 'other' => 'Diện khác'];
        DB::insert('INSERT INTO sm_fee_waivers (student_id, school_year_id, kind, label, percent, note, approved_by, created_at) VALUES (?,?,?,?,?,?,?,?)',
            [$in['student_id'], $year, $in['kind'], $labels[$in['kind']], (int) $in['percent'], trim((string) ($in['note'] ?? '')) ?: null, $this->name($r), AccRepo::now()]);
        $this->repo->log($this->name($r), 'waiver.create', 'Thêm miễn giảm ' . $labels[$in['kind']] . ' ' . (int) $in['percent'] . '% cho HS #' . $in['student_id']);
        return $this->success(null, 'Đã thêm miễn giảm (áp dụng cho hóa đơn lập từ nay)', 201);
    }

    public function destroyWaiver(Request $r, int $id)
    {
        if ($d = $this->denyWrite($r)) return $d;
        $w = $this->repo->one('SELECT id, student_id, label FROM sm_fee_waivers WHERE id = ?', [$id]);
        if (! $w) return $this->error('Không tìm thấy bản ghi', 404);
        DB::delete('DELETE FROM sm_fee_waivers WHERE id = ?', [$id]);
        $this->repo->log($this->name($r), 'waiver.delete', 'Xóa miễn giảm ' . $w['label'] . ' của HS #' . $w['student_id']);
        return $this->success(null, 'Đã xóa miễn giảm');
    }

    // ---- quỹ cuối ngày
    public function cashbook(Request $r)
    {
        $date = $r->query('date');
        $date = $date && strtotime($date) ? date('Y-m-d', strtotime($date)) : AccRepo::today();
        return $this->success($this->repo->cashbook($date) + ['closings' => $this->repo->closings()]);
    }

    public function close(Request $r)
    {
        if ($d = $this->denyWrite($r)) return $d;
        $in = $r->all();
        if ($e = $this->check($in, ['date' => 'required|date', 'cash_counted' => 'required|integer|min:0', 'note' => 'nullable|max:250'], ['date' => 'Ngày', 'cash_counted' => 'Tiền mặt kiểm đếm', 'note' => 'Ghi chú'])) return $e;
        $date = date('Y-m-d', strtotime($in['date']));
        $exp = $this->repo->cashbook($date)['cash_expected'];
        if ((int) $in['cash_counted'] !== $exp && mb_strlen(trim((string) ($in['note'] ?? ''))) < 5) return $this->error('Tiền kiểm đếm lệch so với sổ. Hãy ghi rõ nguyên nhân trong ghi chú.', 422);
        try { $res = $this->repo->closeDay($date, (int) $in['cash_counted'], trim((string) ($in['note'] ?? '')), $this->name($r)); } catch (\RuntimeException $e) { return $this->error($e->getMessage(), 422); }
        return $this->success($res, 'Đã chốt quỹ ngày ' . date('d/m/Y', strtotime($date)));
    }

    // ---- báo cáo
    public function report(Request $r)
    {
        $term = (string) $r->query('term', '');
        return $this->success($this->repo->report($this->year($r), isset(AccRepo::TERMS[$term]) ? $term : ''));
    }

    public function exportReport(Request $r)
    {
        $term = (string) $r->query('term', '');
        $d = $this->repo->report($this->year($r), isset(AccRepo::TERMS[$term]) ? $term : '');
        $rows = array_map(fn ($c) => [$c['name'], $c['grade'], $c['homeroom'], $c['students'], $c['expected'], $c['collected'], $c['balance'], $c['owing'], $c['rate'] . '%'], $d['classes']);
        return $this->csv('bao-cao-thu-' . date('Ymd') . '.csv', AccRepo::csv(['Lớp', 'Khối', 'GVCN', 'Số HS', 'Phải thu', 'Đã thu', 'Còn nợ', 'HS còn nợ', 'Tỷ lệ thu'], $rows));
    }
}
