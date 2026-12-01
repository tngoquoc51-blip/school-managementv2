<?php

namespace Modules\Cashbook\Services;

use Illuminate\Support\Facades\DB;
use Modules\Cashbook\Support\CashMeta;
use Modules\Catalog\Exceptions\CatalogException;

/** Phiếu nộp học phí học sinh gửi lên đang chờ kế toán xác nhận (sm_payments.status = pending). */
class PaymentDeskService
{
    public function __construct(private AuditService $audit) {}

    public function pending(array $f, int $perPage)
    {
        $q = DB::table('sm_payments as p')->join('sm_invoices as i', 'i.id', '=', 'p.invoice_id')->leftJoin('sm_students as s', 's.id', '=', 'p.student_id')
            ->leftJoin('sm_enrollments as e', fn ($j) => $j->on('e.student_id', '=', 's.id')->on('e.school_year_id', '=', 'i.school_year_id'))->leftJoin('sm_classes as c', 'c.id', '=', 'e.class_id')
            ->where('p.status', 'pending')
            ->selectRaw('p.id, p.receipt_code, p.amount, p.method, p.reference, p.payer_note, p.paid_at, p.created_at, i.code as invoice_code, i.title as invoice_title, s.id as student_id, s.code as student_code, s.full_name, c.name as class_name')
            ->orderBy('p.paid_at');
        if (! empty($f['method'])) $q->where('p.method', $f['method']);
        if (! empty($f['search'])) { $like = '%' . $f['search'] . '%'; $q->where(fn ($w) => $w->where('s.full_name', 'like', $like)->orWhere('s.code', 'like', $like)->orWhere('p.receipt_code', 'like', $like)->orWhere('p.reference', 'like', $like)); }
        $p = $q->paginate($perPage);
        $p->setCollection($p->getCollection()->map(function ($r) { $a = (array) $r; $a['amount'] = (int) $a['amount']; return $a; }));

        return $p;
    }

    private function find(int $id)
    {
        $p = DB::table('sm_payments')->where('id', $id)->first();
        if (! $p) throw new CatalogException('Không tìm thấy phiếu nộp.', 404);
        if ($p->status !== 'pending') throw new CatalogException('Phiếu nộp này đã được xử lý.', 409);

        return $p;
    }

    public function confirm(int $id): array
    {
        $p = $this->find($id);
        $actor = CashMeta::actor();
        DB::transaction(function () use ($id, $actor) {
            DB::table('sm_payments')->where('id', $id)->update(['status' => 'confirmed', 'confirmed_by' => $actor, 'confirmed_at' => now()]);
            DB::table('sm_payment_log')->insert(['payment_id' => $id, 'action' => 'confirm', 'detail' => 'Xác nhận từ Sổ quỹ', 'actor' => $actor, 'created_at' => now()]);
        });
        $this->audit->log('payment', $id, $p->receipt_code, 'confirm', number_format((int) $p->amount, 0, ',', '.') . ' ₫');

        return ['id' => $id, 'status' => 'confirmed'];
    }

    public function reject(int $id, string $reason): array
    {
        $p = $this->find($id);
        $actor = CashMeta::actor();
        DB::transaction(function () use ($id, $actor, $reason) {
            DB::table('sm_payments')->where('id', $id)->update(['status' => 'rejected', 'reject_reason' => mb_substr($reason, 0, 255), 'confirmed_by' => $actor, 'confirmed_at' => now()]);
            DB::table('sm_payment_log')->insert(['payment_id' => $id, 'action' => 'reject', 'detail' => mb_substr($reason, 0, 500), 'actor' => $actor, 'created_at' => now()]);
        });
        $this->audit->log('payment', $id, $p->receipt_code, 'reject', $reason);

        return ['id' => $id, 'status' => 'rejected'];
    }

    /** Xác nhận hàng loạt. Trả về số thành công và danh sách lỗi. */
    public function confirmMany(array $ids): array
    {
        $ok = 0;
        $fail = [];
        foreach ($ids as $id) {
            try { $this->confirm((int) $id); $ok++; } catch (CatalogException $e) { $fail[] = ['id' => (int) $id, 'message' => $e->getMessage()]; }
        }

        return ['confirmed' => $ok, 'failed' => $fail];
    }
}
