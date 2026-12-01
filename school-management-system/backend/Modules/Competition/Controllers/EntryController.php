<?php

namespace Modules\Competition\Controllers;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class EntryController extends BaseController
{
    public function index(Request $r)
    {
        [$p, $err] = $this->pickPeriod($r);
        if ($err) return $err;
        $q = $r->query();
        $q['period_id'] = $p['id'];
        return $this->success($this->repo->entries($q, max(1, (int) $r->query('page', 1)), (int) $r->query('per_page', 20)) + ['period' => $p]);
    }

    private function openPeriod(int $pid)
    {
        $p = $this->repo->period($pid);
        if (! $p) return [null, $this->error('Không tìm thấy kỳ thi đua', 404)];
        if ($p['status'] !== 'open') return [null, $this->error('Kỳ này không còn mở để ghi nhận điểm (trạng thái hiện tại không cho phép sửa).', 422)];
        return [$p, null];
    }

    /** Kiểm tra số điểm theo tiêu chí: đúng dấu, không vượt mức tối đa, trừ điểm phải có lý do. */
    private function checkPoints(array $k, $points, ?string $note): ?string
    {
        $pts = (float) $points;
        if ($pts == 0.0) return 'Số điểm phải khác 0';
        if ($k['kind'] === 'plus' && $pts < 0) return 'Tiêu chí này là cộng điểm, số điểm phải dương';
        if ($k['kind'] === 'minus' && $pts > 0) return 'Tiêu chí này là trừ điểm, số điểm phải âm (ví dụ -2)';
        if (abs($pts) > (float) $k['max_points']) return 'Vượt mức tối đa ' . (float) $k['max_points'] . ' điểm của tiêu chí';
        if ($k['kind'] === 'minus' && mb_strlen(trim((string) $note)) < 3) return 'Trừ điểm cần ghi lý do (tối thiểu 3 ký tự)';
        return null;
    }

    public function store(Request $r)
    {
        if ($e = $this->check($r->all(), ['period_id' => 'required|integer', 'criterion_id' => 'required|integer', 'points' => 'required|numeric', 'event_date' => 'required|date', 'note' => 'nullable|max:255'])) return $e;
        [$p, $err] = $this->openPeriod((int) $r->input('period_id'));
        if ($err) return $err;
        $k = $this->repo->criterion((int) $r->input('criterion_id'));
        if (! $k || ! (int) $k['active']) return $this->error('Tiêu chí không tồn tại hoặc đã bị ẩn', 422);
        if ($k['auto_source'] !== 'none') return $this->error('Tiêu chí này tính tự động từ dữ liệu điểm danh/sổ điểm. Hãy dùng nút "Đồng bộ tự động".', 422);
        $date = date('Y-m-d', strtotime($r->input('event_date')));
        if ($date < $p['start_date'] || $date > $p['end_date']) return $this->error("Ngày ghi nhận phải nằm trong kỳ ({$p['start_date']} → {$p['end_date']})", 422);
        $note = $this->nullable($r->input('note'));
        if ($m = $this->checkPoints($k, $r->input('points'), $note)) return $this->error($m, 422);

        $ids = $r->input('class_ids');
        if (! is_array($ids)) $ids = $r->input('class_id') ? [$r->input('class_id')] : [];
        $ids = array_values(array_unique(array_map('intval', $ids)));
        if (! $ids) return $this->error('Hãy chọn ít nhất một lớp', 422);
        if (count($ids) > 60) return $this->error('Mỗi lần chỉ ghi nhận tối đa 60 lớp', 422);
        $valid = array_column($this->repo->rows('SELECT id FROM sm_classes WHERE school_year_id = ? AND id IN (' . implode(',', array_fill(0, count($ids), '?')) . ')', array_merge([$p['school_year_id']], $ids)), 'id');
        if (count($valid) !== count($ids)) return $this->error('Có lớp không thuộc năm học của kỳ này', 422);

        $needApproval = (string) ($this->repo->settings()['require_approval'] ?? '1') === '1';
        $approve = ! $needApproval || filter_var($r->input('approve_now', false), FILTER_VALIDATE_BOOLEAN);
        $by = $this->name($r);
        DB::transaction(function () use ($ids, $p, $k, $r, $date, $note, $approve, $by) {
            foreach ($ids as $cid) {
                $this->repo->insert(
                    'INSERT INTO sm_cp_entries (period_id, class_id, criterion_id, points, event_date, note, source, status, recorded_by, approved_by, approved_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)',
                    [$p['id'], $cid, $k['id'], $r->input('points'), $date, $note, 'manual', $approve ? 'approved' : 'pending', $by, $approve ? $by : null, $approve ? date('Y-m-d H:i:s') : null]
                );
            }
        });
        $this->repo->log((int) $p['id'], $by, 'entry.create', 'Ghi nhận ' . ($r->input('points') > 0 ? '+' : '') . $r->input('points') . "đ ({$k['name']}) cho " . count($ids) . ' lớp');
        return $this->success(['created' => count($ids), 'status' => $approve ? 'approved' : 'pending'], 'Đã ghi nhận cho ' . count($ids) . ' lớp' . ($approve ? '' : ' (chờ duyệt)'), 201);
    }

    public function update(Request $r, int $id)
    {
        $e0 = $this->repo->entry($id);
        if (! $e0) return $this->error('Không tìm thấy bản ghi', 404);
        if ($e0['source'] === 'auto') return $this->error('Dòng đồng bộ tự động không sửa tay được. Hãy đồng bộ lại.', 422);
        [$p, $err] = $this->openPeriod((int) $e0['period_id']);
        if ($err) return $err;
        if ($e = $this->check($r->all(), ['points' => 'required|numeric', 'event_date' => 'required|date', 'note' => 'nullable|max:255'])) return $e;
        $date = date('Y-m-d', strtotime($r->input('event_date')));
        if ($date < $p['start_date'] || $date > $p['end_date']) return $this->error("Ngày ghi nhận phải nằm trong kỳ ({$p['start_date']} → {$p['end_date']})", 422);
        $k = $this->repo->criterion((int) $e0['criterion_id']);
        $note = $this->nullable($r->input('note'));
        if ($m = $this->checkPoints($k, $r->input('points'), $note)) return $this->error($m, 422);
        $needApproval = (string) ($this->repo->settings()['require_approval'] ?? '1') === '1';
        $approve = ! $needApproval || filter_var($r->input('approve_now', false), FILTER_VALIDATE_BOOLEAN);
        $by = $this->name($r);
        $this->repo->exec(
            'UPDATE sm_cp_entries SET points=?, event_date=?, note=?, status=?, approved_by=?, approved_at=?, reject_reason=NULL WHERE id=?',
            [$r->input('points'), $date, $note, $approve ? 'approved' : 'pending', $approve ? $by : null, $approve ? date('Y-m-d H:i:s') : null, $id]
        );
        $this->repo->log((int) $p['id'], $by, 'entry.update', "Sửa bản ghi #{$id} của lớp {$e0['class_name']} ({$e0['criterion']})");
        return $this->success($this->repo->entry($id), 'Đã cập nhật bản ghi');
    }

    public function approve(Request $r, int $id)
    {
        $e0 = $this->repo->entry($id);
        if (! $e0) return $this->error('Không tìm thấy bản ghi', 404);
        [$p, $err] = $this->openPeriod((int) $e0['period_id']);
        if ($err) return $err;
        if ($e0['status'] === 'approved') return $this->error('Bản ghi đã được duyệt', 422);
        $this->repo->exec("UPDATE sm_cp_entries SET status='approved', approved_by=?, approved_at=NOW(), reject_reason=NULL WHERE id=?", [$this->name($r), $id]);
        $this->repo->log((int) $p['id'], $this->name($r), 'entry.approve', "Duyệt {$e0['points']}đ của lớp {$e0['class_name']} ({$e0['criterion']})");
        return $this->success($this->repo->entry($id), 'Đã duyệt');
    }

    public function reject(Request $r, int $id)
    {
        $e0 = $this->repo->entry($id);
        if (! $e0) return $this->error('Không tìm thấy bản ghi', 404);
        [$p, $err] = $this->openPeriod((int) $e0['period_id']);
        if ($err) return $err;
        $reason = trim((string) $r->input('reason', ''));
        if (mb_strlen($reason) < 3) return $this->error('Hãy nhập lý do từ chối (tối thiểu 3 ký tự)', 422);
        if (mb_strlen($reason) > 255) return $this->error('Lý do quá dài (tối đa 255 ký tự)', 422);
        $this->repo->exec("UPDATE sm_cp_entries SET status='rejected', approved_by=?, approved_at=NOW(), reject_reason=? WHERE id=?", [$this->name($r), $reason, $id]);
        $this->repo->log((int) $p['id'], $this->name($r), 'entry.reject', "Từ chối bản ghi #{$id} của lớp {$e0['class_name']}: {$reason}");
        return $this->success($this->repo->entry($id), 'Đã từ chối bản ghi');
    }

    /** Duyệt hàng loạt: theo danh sách ids, hoặc toàn bộ bản ghi đang chờ của kỳ. */
    public function bulkApprove(Request $r)
    {
        if ($e = $this->check($r->all(), ['period_id' => 'required|integer'])) return $e;
        [$p, $err] = $this->openPeriod((int) $r->input('period_id'));
        if ($err) return $err;
        $ids = $r->input('ids');
        if (is_array($ids) && $ids) {
            $ids = array_values(array_unique(array_map('intval', $ids)));
            $n = $this->repo->exec(
                "UPDATE sm_cp_entries SET status='approved', approved_by=?, approved_at=NOW(), reject_reason=NULL WHERE period_id=? AND status='pending' AND id IN (" . implode(',', array_fill(0, count($ids), '?')) . ')',
                array_merge([$this->name($r), $p['id']], $ids)
            );
        } else {
            $n = $this->repo->exec("UPDATE sm_cp_entries SET status='approved', approved_by=?, approved_at=NOW() WHERE period_id=? AND status='pending'", [$this->name($r), $p['id']]);
        }
        $this->repo->log((int) $p['id'], $this->name($r), 'entry.bulk_approve', "Duyệt hàng loạt {$n} bản ghi");
        return $this->success(['approved' => $n], "Đã duyệt {$n} bản ghi");
    }

    public function destroy(Request $r, int $id)
    {
        $e0 = $this->repo->entry($id);
        if (! $e0) return $this->error('Không tìm thấy bản ghi', 404);
        if ($e0['source'] === 'auto') return $this->error('Dòng đồng bộ tự động không xoá tay được. Hãy đồng bộ lại.', 422);
        [$p, $err] = $this->openPeriod((int) $e0['period_id']);
        if ($err) return $err;
        $this->repo->exec('DELETE FROM sm_cp_entries WHERE id = ?', [$id]);
        $this->repo->log((int) $p['id'], $this->name($r), 'entry.delete', "Xoá bản ghi #{$id} của lớp {$e0['class_name']} ({$e0['criterion']}, {$e0['points']}đ)");
        return $this->success(null, 'Đã xoá bản ghi');
    }
}
