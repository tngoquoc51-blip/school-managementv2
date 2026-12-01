<?php

namespace Modules\Competition\Controllers;

use Illuminate\Http\Request;

class PeriodController extends BaseController
{
    public function index()
    {
        $y = $this->repo->year();
        return $this->success($y ? $this->repo->periods((int) $y['id']) : []);
    }

    private function rules(): array
    {
        return ['name' => 'required|max:120', 'kind' => 'required|in:week,month,semester,year', 'start_date' => 'required|date', 'end_date' => 'required|date',
            'base_score' => 'required|numeric|min:50|max:200', 'note' => 'nullable|max:255'];
    }

    public function store(Request $r)
    {
        if ($e = $this->check($r->all(), $this->rules())) return $e;
        $y = $this->repo->year();
        if (! $y) return $this->error('Chưa có năm học', 404);
        $from = date('Y-m-d', strtotime($r->input('start_date')));
        $to = date('Y-m-d', strtotime($r->input('end_date')));
        if ($to < $from) return $this->error('Ngày kết thúc phải sau ngày bắt đầu', 422);
        if ($o = $this->repo->overlap((int) $y['id'], $r->input('kind'), $from, $to)) return $this->error("Trùng thời gian với kỳ \"{$o['name']}\" cùng loại", 422);
        $id = $this->repo->insert(
            "INSERT INTO sm_cp_periods (school_year_id, name, kind, start_date, end_date, base_score, status, note, created_by) VALUES (?,?,?,?,?,?,'draft',?,?)",
            [$y['id'], trim($r->input('name')), $r->input('kind'), $from, $to, $r->input('base_score'), $this->nullable($r->input('note')), $this->name($r)]
        );
        $this->repo->log($id, $this->name($r), 'period.create', 'Tạo kỳ thi đua ' . trim($r->input('name')));
        return $this->success($this->repo->period($id), 'Đã tạo kỳ thi đua', 201);
    }

    public function update(Request $r, int $id)
    {
        $p = $this->repo->period($id);
        if (! $p) return $this->error('Không tìm thấy kỳ thi đua', 404);
        if (in_array($p['status'], ['closed', 'published'], true)) return $this->error('Kỳ đã chốt. Hãy mở lại kỳ trước khi sửa.', 422);
        if ($e = $this->check($r->all(), $this->rules())) return $e;
        $from = date('Y-m-d', strtotime($r->input('start_date')));
        $to = date('Y-m-d', strtotime($r->input('end_date')));
        if ($to < $from) return $this->error('Ngày kết thúc phải sau ngày bắt đầu', 422);
        if ($o = $this->repo->overlap((int) $p['school_year_id'], $r->input('kind'), $from, $to, $id)) return $this->error("Trùng thời gian với kỳ \"{$o['name']}\" cùng loại", 422);
        $this->repo->exec('UPDATE sm_cp_periods SET name=?, kind=?, start_date=?, end_date=?, base_score=?, note=? WHERE id=?',
            [trim($r->input('name')), $r->input('kind'), $from, $to, $r->input('base_score'), $this->nullable($r->input('note')), $id]);
        $this->repo->log($id, $this->name($r), 'period.update', 'Sửa kỳ thi đua ' . trim($r->input('name')));
        return $this->success($this->repo->period($id), 'Đã cập nhật kỳ');
    }

    /** Chuyển trạng thái: open | close | reopen | publish | unpublish. */
    public function transition(Request $r, int $id, string $to)
    {
        $p = $this->repo->period($id);
        if (! $p) return $this->error('Không tìm thấy kỳ thi đua', 404);
        $by = $this->name($r);
        $st = $p['status'];
        switch ($to) {
            case 'open':
                if ($st !== 'draft') return $this->error('Chỉ kỳ ở trạng thái nháp mới mở được', 422);
                $this->repo->exec("UPDATE sm_cp_periods SET status='open' WHERE id=?", [$id]);
                $msg = 'Đã mở kỳ, bắt đầu ghi nhận điểm';
                break;
            case 'close':
                if ($st !== 'open') return $this->error('Chỉ kỳ đang mở mới chốt được', 422);
                if ((int) $p['pending'] > 0) return $this->error("Còn {$p['pending']} bản ghi chờ duyệt. Hãy duyệt hoặc từ chối hết trước khi chốt kỳ.", 422);
                $this->repo->exec("UPDATE sm_cp_periods SET status='closed', closed_at=NOW() WHERE id=?", [$id]);
                $msg = 'Đã chốt kỳ, điểm không thể thay đổi';
                break;
            case 'reopen':
                if ($st !== 'closed') return $this->error('Chỉ kỳ đã chốt (chưa công bố) mới mở lại được', 422);
                $this->repo->exec("UPDATE sm_cp_periods SET status='open', closed_at=NULL WHERE id=?", [$id]);
                $msg = 'Đã mở lại kỳ';
                break;
            case 'publish':
                if ($st !== 'closed') return $this->error('Hãy chốt kỳ trước khi công bố kết quả', 422);
                $min = (int) ($this->repo->settings()['min_year_competition'] ?? 1);
                if (count($this->repo->ranking($p)) < $min) return $this->error("Cần ít nhất {$min} lớp để công bố xếp hạng", 422);
                $this->repo->exec("UPDATE sm_cp_periods SET status='published', published_at=NOW() WHERE id=?", [$id]);
                $n = $this->repo->generateAwards($this->repo->period($id), $by);
                $msg = "Đã công bố kết quả và tạo {$n} danh hiệu";
                break;
            case 'unpublish':
                if ($st !== 'published') return $this->error('Kỳ chưa công bố', 422);
                $this->repo->exec('DELETE FROM sm_cp_awards WHERE period_id = ? AND auto_generated = 1', [$id]);
                $this->repo->exec("UPDATE sm_cp_periods SET status='closed', published_at=NULL WHERE id=?", [$id]);
                $msg = 'Đã thu hồi công bố (các danh hiệu tự động đã xoá)';
                break;
            default:
                return $this->error('Thao tác không hợp lệ', 422);
        }
        $this->repo->log($id, $by, 'period.' . $to, "{$msg}: {$p['name']}");
        return $this->success($this->repo->period($id), $msg);
    }

    public function open(Request $r, int $id) { return $this->transition($r, $id, 'open'); }
    public function close(Request $r, int $id) { return $this->transition($r, $id, 'close'); }
    public function reopen(Request $r, int $id) { return $this->transition($r, $id, 'reopen'); }
    public function publish(Request $r, int $id) { return $this->transition($r, $id, 'publish'); }
    public function unpublish(Request $r, int $id) { return $this->transition($r, $id, 'unpublish'); }

    /** Đồng bộ điểm tự động từ điểm danh (chuyên cần) và sổ điểm (học tập). */
    public function sync(Request $r, int $id)
    {
        $p = $this->repo->period($id);
        if (! $p) return $this->error('Không tìm thấy kỳ thi đua', 404);
        if ($p['status'] !== 'open') return $this->error('Chỉ đồng bộ được khi kỳ đang mở', 422);
        $res = $this->repo->sync($p, $this->name($r));
        $this->repo->log($id, $this->name($r), 'period.sync', "Đồng bộ tự động: chuyên cần {$res['attendance']} lớp, học tập {$res['grades']} lớp, bỏ qua {$res['skipped']}");
        return $this->success($res, "Đã đồng bộ: {$res['attendance']} lớp chuyên cần, {$res['grades']} lớp học tập" . ($res['skipped'] ? " ({$res['skipped']} mục chưa có dữ liệu nguồn)" : ''));
    }

    public function destroy(Request $r, int $id)
    {
        $p = $this->repo->period($id);
        if (! $p) return $this->error('Không tìm thấy kỳ thi đua', 404);
        if ($p['status'] === 'published') return $this->error('Kỳ đã công bố, hãy thu hồi công bố trước khi xoá', 422);
        $this->repo->exec('DELETE FROM sm_cp_awards WHERE period_id = ?', [$id]);
        $this->repo->exec('DELETE FROM sm_cp_entries WHERE period_id = ?', [$id]);
        $this->repo->exec('DELETE FROM sm_cp_periods WHERE id = ?', [$id]);
        $this->repo->log(null, $this->name($r), 'period.delete', "Xoá kỳ thi đua {$p['name']} ({$p['entries']} bản ghi)");
        return $this->success(null, 'Đã xoá kỳ thi đua');
    }
}
