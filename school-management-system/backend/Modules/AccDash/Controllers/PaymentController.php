<?php

namespace Modules\AccDash\Controllers;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Modules\AccDash\Support\AccRepo;

class PaymentController extends BaseController
{
    private function filters(Request $r): array
    {
        return array_filter($r->query(), fn ($k) => in_array($k, ['status', 'method', 'term', 'from', 'to', 'q'], true), ARRAY_FILTER_USE_KEY);
    }

    public function index(Request $r)
    {
        [$p, $per] = $this->page($r);
        return $this->success($this->repo->payments($this->year($r), $this->filters($r), $p, $per));
    }

    public function export(Request $r)
    {
        $res = $this->repo->payments($this->year($r), $this->filters($r), 1, 5000);
        $rows = array_map(fn ($x) => [$x['receipt_code'], $x['paid_at'], $x['student_code'], $x['student'], $x['class_name'], $x['invoice_code'], AccRepo::METHODS[$x['method']] ?? $x['method'], $x['reference'], $x['amount'], $x['status'], $x['confirmed_by']], $res['items']);
        return $this->csv('phieu-thu-' . date('Ymd') . '.csv', AccRepo::csv(['Số phiếu', 'Ngày thu', 'Mã HS', 'Họ tên', 'Lớp', 'Hóa đơn', 'Hình thức', 'Mã giao dịch', 'Số tiền', 'Trạng thái', 'Người xác nhận'], $rows));
    }

    public function store(Request $r)
    {
        if ($d = $this->denyWrite($r)) return $d;
        $in = $r->all();
        if ($e = $this->check($in, ['invoice_id' => 'required|integer', 'amount' => 'required|integer|min:1000', 'method' => 'required|in:cash,bank_transfer,card,ewallet', 'reference' => 'nullable|max:60', 'note' => 'nullable|max:255'],
            ['invoice_id' => 'Hóa đơn', 'amount' => 'Số tiền', 'method' => 'Hình thức', 'reference' => 'Mã giao dịch', 'note' => 'Ghi chú'])) return $e;
        if ($in['method'] !== 'cash' && trim((string) ($in['reference'] ?? '')) === '') return $this->error('Thu qua ngân hàng/thẻ/ví phải nhập mã giao dịch để đối soát', 422);
        try {
            $res = $this->repo->collect(['invoice_id' => (int) $in['invoice_id'], 'amount' => (int) $in['amount'], 'method' => $in['method'], 'reference' => trim((string) ($in['reference'] ?? '')), 'note' => trim((string) ($in['note'] ?? ''))], $this->name($r));
        } catch (\RuntimeException $e) {
            return $this->error($e->getMessage(), 422);
        }
        return $this->success($res, 'Đã lập phiếu thu ' . $res['receipt_code'], 201);
    }

    public function show(Request $r, int $id)
    {
        $p = $this->repo->payment($id);
        return $p ? $this->success($p + ['log' => $this->repo->paymentLog($id)]) : $this->error('Không tìm thấy phiếu thu', 404);
    }

    private function act(Request $r, int $id, \Closure $fn, string $ok)
    {
        if ($d = $this->denyWrite($r)) return $d;
        try { $fn(); } catch (\RuntimeException $e) { return $this->error($e->getMessage(), 422); }
        return $this->success(['id' => $id], $ok);
    }

    public function confirm(Request $r, int $id)
    {
        return $this->act($r, $id, fn () => $this->repo->confirmPayment($id, $this->name($r)), 'Đã xác nhận phiếu thu');
    }

    public function reject(Request $r, int $id)
    {
        $reason = trim((string) $r->input('reason', ''));
        if (mb_strlen($reason) < 5) return $this->error('Hãy nhập lý do từ chối (ít nhất 5 ký tự)', 422);
        return $this->act($r, $id, fn () => $this->repo->rejectPayment($id, mb_substr($reason, 0, 250), $this->name($r)), 'Đã từ chối phiếu thu');
    }

    public function void(Request $r, int $id)
    {
        $reason = trim((string) $r->input('reason', ''));
        if (mb_strlen($reason) < 5) return $this->error('Hãy nhập lý do hủy phiếu (ít nhất 5 ký tự)', 422);
        return $this->act($r, $id, fn () => $this->repo->voidPayment($id, mb_substr($reason, 0, 250), $this->name($r)), 'Đã hủy phiếu thu');
    }

    public function bulkConfirm(Request $r)
    {
        if ($d = $this->denyWrite($r)) return $d;
        $ids = (array) $r->input('ids', []);
        if (! $ids || count($ids) > 200) return $this->error('Chọn từ 1 đến 200 phiếu', 422);
        $ok = 0; $fail = [];
        foreach (array_unique(array_map('intval', $ids)) as $id) {
            try { $this->repo->confirmPayment($id, $this->name($r)); $ok++; } catch (\RuntimeException $e) { $fail[] = ['id' => $id, 'message' => $e->getMessage()]; }
        }
        return $this->success(['confirmed' => $ok, 'failed' => $fail], "Đã xác nhận $ok phiếu" . ($fail ? ', ' . count($fail) . ' phiếu lỗi' : ''));
    }

    // ---- hóa đơn
    public function invoices(Request $r)
    {
        [$p, $per] = $this->page($r);
        $f = array_filter($r->query(), fn ($k) => in_array($k, ['term', 'grade', 'class_id', 'period_id', 'q', 'pay'], true), ARRAY_FILTER_USE_KEY);
        return $this->success($this->repo->invoices($this->year($r), $f, $p, $per));
    }

    public function invoice(Request $r, int $id)
    {
        $d = $this->repo->invoice($id);
        return $d ? $this->success($d) : $this->error('Không tìm thấy hóa đơn', 404);
    }

    // ---- khiếu nại
    public function disputes(Request $r)
    {
        return $this->success($this->repo->disputes($this->year($r), (string) $r->query('status', '')));
    }

    public function reply(Request $r, int $id)
    {
        if ($d = $this->denyWrite($r)) return $d;
        $text = trim((string) $r->input('reply', ''));
        if (mb_strlen($text) < 5 || mb_strlen($text) > 900) return $this->error('Nội dung trả lời dài 5–900 ký tự', 422);
        $row = $this->repo->one('SELECT id, status FROM sm_invoice_disputes WHERE id = ?', [$id]);
        if (! $row) return $this->error('Không tìm thấy khiếu nại', 404);
        DB::update("UPDATE sm_invoice_disputes SET status = 'answered', reply = ?, replied_by = ?, replied_at = ? WHERE id = ?", [$text, $this->name($r), AccRepo::now(), $id]);
        $this->repo->log($this->name($r), 'dispute.reply', "Trả lời khiếu nại #$id");
        return $this->success(['id' => $id], 'Đã gửi phản hồi');
    }
}
