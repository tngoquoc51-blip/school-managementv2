<?php

namespace Modules\Cashbook\Services;

use Illuminate\Support\Facades\DB;
use Modules\Cashbook\Support\CashMeta;
use Modules\Catalog\Exceptions\CatalogException;

/** Phiếu thu / chi / chuyển quỹ và quy trình duyệt. */
class VoucherService
{
    public function __construct(private MasterService $master, private AuditService $audit) {}

    private function base()
    {
        return DB::table('cb_vouchers as v')->join('cb_accounts as a', 'a.id', '=', 'v.account_id')->leftJoin('cb_accounts as t', 't.id', '=', 'v.to_account_id')
            ->leftJoin('cb_categories as c', 'c.id', '=', 'v.category_id')->leftJoin('sm_students as s', 's.id', '=', 'v.student_id')
            ->selectRaw('v.*, a.name as account_name, a.color as account_color, t.name as to_account_name, c.name as category_name, c.color as category_color, c.code as category_code,
                s.full_name as student_name, s.code as student_code');
    }

    private function present($r): array
    {
        $a = (array) $r;
        $a['id'] = (int) $a['id'];
        $a['amount'] = (int) $a['amount'];
        $a['account_id'] = (int) $a['account_id'];
        $a['to_account_id'] = $a['to_account_id'] ? (int) $a['to_account_id'] : null;
        $a['category_id'] = $a['category_id'] ? (int) $a['category_id'] : null;
        $a['student_id'] = $a['student_id'] ? (int) $a['student_id'] : null;

        return $a;
    }

    public function paginate(array $f, int $perPage)
    {
        $q = $this->base();
        foreach (['status', 'direction'] as $k) if (! empty($f[$k])) $q->where("v.$k", $f[$k]);
        if (! empty($f['account_id'])) $q->where(fn ($w) => $w->where('v.account_id', (int) $f['account_id'])->orWhere('v.to_account_id', (int) $f['account_id']));
        if (! empty($f['category_id'])) $q->where('v.category_id', (int) $f['category_id']);
        if (! empty($f['from'])) $q->where('v.voucher_at', '>=', $f['from'] . ' 00:00:00');
        if (! empty($f['to'])) $q->where('v.voucher_at', '<=', $f['to'] . ' 23:59:59');
        if (! empty($f['search'])) {
            $like = '%' . $f['search'] . '%';
            $q->where(fn ($w) => $w->where('v.code', 'like', $like)->orWhere('v.counterparty', 'like', $like)->orWhere('v.description', 'like', $like)->orWhere('v.reference', 'like', $like));
        }
        $order = ['voucher_at' => 'v.voucher_at', 'amount' => 'v.amount', 'code' => 'v.code'][$f['sort'] ?? ''] ?? 'v.voucher_at';
        $q->orderBy($order, ($f['dir'] ?? 'desc') === 'asc' ? 'asc' : 'desc')->orderByDesc('v.id');
        $p = $q->paginate($perPage);
        $p->setCollection($p->getCollection()->map(fn ($r) => $this->present($r)));

        return $p;
    }

    public function counts(): array
    {
        $c = DB::table('cb_vouchers')->selectRaw('status, COUNT(*) n')->groupBy('status')->pluck('n', 'status');

        return array_merge(array_fill_keys(array_keys(CashMeta::STATUSES), 0), $c->map(fn ($n) => (int) $n)->all());
    }

    private function find(int $id)
    {
        $r = $this->base()->where('v.id', $id)->first();
        if (! $r) throw new CatalogException('Không tìm thấy phiếu.', 404);

        return $r;
    }

    public function show(int $id): array
    {
        $v = $this->present($this->find($id));
        $v['log'] = DB::table('cb_audit')->where('entity', 'voucher')->where('entity_id', $id)->orderByDesc('id')->limit(30)->get(['action', 'detail', 'actor', 'created_at'])->map(fn ($r) => (array) $r)->all();
        $v['balance_after'] = null;

        return $v;
    }

    /** Kiểm tra dữ liệu nghiệp vụ (ngoài kiểm tra cú pháp ở controller). */
    private function validateBusiness(array $d): void
    {
        $acc = DB::table('cb_accounts')->where('id', $d['account_id'])->first();
        if (! $acc || ! $acc->is_active) throw new CatalogException('Tài khoản quỹ không hợp lệ hoặc đã tắt.', 422, ['account_id' => ['Chọn quỹ đang hoạt động.']]);
        if ($d['direction'] === 'transfer') {
            $to = DB::table('cb_accounts')->where('id', $d['to_account_id'] ?? 0)->first();
            if (! $to || ! $to->is_active) throw new CatalogException('Quỹ nhận không hợp lệ.', 422, ['to_account_id' => ['Chọn quỹ nhận đang hoạt động.']]);
            if ((int) $d['to_account_id'] === (int) $d['account_id']) throw new CatalogException('Quỹ chuyển và quỹ nhận phải khác nhau.', 422, ['to_account_id' => ['Phải khác quỹ chuyển.']]);
        } else {
            $cat = DB::table('cb_categories')->where('id', $d['category_id'] ?? 0)->first();
            if (! $cat || ! $cat->is_active || $cat->direction !== $d['direction']) throw new CatalogException('Hạng mục không phù hợp với loại phiếu.', 422, ['category_id' => ['Chọn hạng mục ' . ($d['direction'] === 'in' ? 'thu' : 'chi') . '.']]);
            if ($cat->code === 'HOC_PHI') throw new CatalogException('Tiền học phí được ghi sổ tự động từ phiếu thu học phí, không lập phiếu tay.', 422, ['category_id' => ['Hạng mục này do hệ thống tự ghi.']]);
        }
        if ((int) $d['amount'] <= 0) throw new CatalogException('Số tiền phải lớn hơn 0.', 422, ['amount' => ['Số tiền phải lớn hơn 0.']]);
        if (strtotime((string) $d['voucher_at']) > time() + 3600) throw new CatalogException('Ngày giờ chứng từ không được ở tương lai.', 422, ['voucher_at' => ['Không được ở tương lai.']]);
    }

    /** Bảo đảm quỹ đủ tiền trước khi ghi sổ phiếu chi / chuyển quỹ. */
    private function assertFunds(int $accountId, int $amount, string $direction, ?int $exceptVoucher = null): void
    {
        if ($direction === 'in') return;
        $bal = $this->master->balance($accountId);
        if ($bal < $amount) {
            $name = DB::table('cb_accounts')->where('id', $accountId)->value('name');
            throw new CatalogException('Quỹ "' . $name . '" không đủ số dư: hiện có ' . number_format($bal, 0, ',', '.') . ' ₫, cần ' . number_format($amount, 0, ',', '.') . ' ₫.', 409, ['amount' => ['Vượt số dư quỹ.']]);
        }
    }

    /** @return array{voucher: array, warnings: string[]} */
    public function save(?int $id, array $d, string $mode): array
    {
        $this->validateBusiness($d);
        $actor = CashMeta::actor();
        if ($id) {
            $cur = $this->find($id);
            if (! in_array($cur->status, ['draft', 'rejected'], true)) throw new CatalogException('Chỉ sửa được phiếu nháp hoặc bị từ chối.', 409);
        }
        $row = ['direction' => $d['direction'], 'account_id' => (int) $d['account_id'], 'to_account_id' => $d['direction'] === 'transfer' ? (int) $d['to_account_id'] : null,
            'category_id' => $d['direction'] === 'transfer' ? null : (int) $d['category_id'], 'amount' => (int) $d['amount'], 'voucher_at' => $d['voucher_at'],
            'counterparty' => $d['counterparty'] ?? null, 'student_id' => ! empty($d['student_id']) ? (int) $d['student_id'] : null, 'description' => trim($d['description']),
            'reference' => $d['reference'] ?? null, 'status' => 'draft', 'reject_reason' => null, 'updated_at' => now()];

        if ($id) {
            DB::table('cb_vouchers')->where('id', $id)->update($row);
            $this->audit->log('voucher', $id, $cur->code ?? '', 'update');
        } else {
            $id = DB::table('cb_vouchers')->insertGetId($row + ['created_by' => $actor, 'created_at' => now()]);
            $prefix = ['in' => 'PT', 'out' => 'PC', 'transfer' => 'CQ'][$row['direction']];
            $code = $prefix . date('ym', strtotime($row['voucher_at'])) . '-' . str_pad((string) $id, 4, '0', STR_PAD_LEFT);
            DB::table('cb_vouchers')->where('id', $id)->update(['code' => $code]);
            $this->audit->log('voucher', $id, $code, 'create', number_format($row['amount'], 0, ',', '.') . ' ₫ · ' . $row['description']);
        }

        if ($mode === 'submit') $this->submit($id);
        if ($mode === 'post') $this->approve($id);

        return ['voucher' => $this->present($this->find($id)), 'warnings' => $this->budgetWarnings($id)];
    }

    private function budgetWarnings(int $id): array
    {
        $v = DB::table('cb_vouchers')->where('id', $id)->first();
        if (! $v || $v->direction !== 'out' || ! $v->category_id) return [];
        $month = date('Y-m', strtotime($v->voucher_at));
        $b = collect($this->master->budgets($month))->firstWhere('category_id', (int) $v->category_id);
        if ($b && $b['limit'] > 0 && $b['spent'] + ($v->status === 'approved' ? 0 : $v->amount) > $b['limit']) {
            return ['Hạng mục "' . $b['name'] . '" đã vượt hạn mức chi tháng ' . $month . ' (hạn mức ' . number_format($b['limit'], 0, ',', '.') . ' ₫).'];
        }

        return [];
    }

    public function submit(int $id): array
    {
        $v = $this->find($id);
        if (! in_array($v->status, ['draft', 'rejected'], true)) throw new CatalogException('Phiếu không ở trạng thái gửi duyệt được.', 409);
        DB::table('cb_vouchers')->where('id', $id)->update(['status' => 'pending', 'submitted_at' => now(), 'reject_reason' => null, 'updated_at' => now()]);
        $this->audit->log('voucher', $id, $v->code, 'submit');

        return $this->show($id);
    }

    public function approve(int $id): array
    {
        $v = $this->find($id);
        if (! in_array($v->status, ['draft', 'pending'], true)) throw new CatalogException('Phiếu đã được xử lý.', 409);
        DB::transaction(function () use ($v, $id) {
            DB::table('cb_accounts')->where('id', $v->account_id)->lockForUpdate()->first();  // tuần tự hóa kiểm tra số dư
            $this->assertFunds((int) $v->account_id, (int) $v->amount, $v->direction);
            DB::table('cb_vouchers')->where('id', $id)->update(['status' => 'approved', 'approved_by' => CashMeta::actor(), 'approved_at' => now(), 'voucher_at' => $v->voucher_at, 'updated_at' => now()]);
        });
        $this->audit->log('voucher', $id, $v->code, 'approve', 'Ghi sổ ' . number_format((int) $v->amount, 0, ',', '.') . ' ₫');

        return $this->show($id);
    }

    public function reject(int $id, string $reason): array
    {
        $v = $this->find($id);
        if ($v->status !== 'pending') throw new CatalogException('Chỉ từ chối được phiếu đang chờ duyệt.', 409);
        DB::table('cb_vouchers')->where('id', $id)->update(['status' => 'rejected', 'reject_reason' => mb_substr($reason, 0, 255), 'updated_at' => now()]);
        $this->audit->log('voucher', $id, $v->code, 'reject', $reason);

        return $this->show($id);
    }

    public function void(int $id, string $reason): array
    {
        $v = $this->find($id);
        if ($v->status !== 'approved') throw new CatalogException('Chỉ hủy được phiếu đã ghi sổ.', 409);
        DB::transaction(function () use ($v, $id, $reason) {
            // Hủy phiếu thu / nhận chuyển quỹ sẽ làm giảm quỹ nhận: không để âm
            $target = $v->direction === 'in' ? (int) $v->account_id : ($v->direction === 'transfer' ? (int) $v->to_account_id : 0);
            if ($target) {
                DB::table('cb_accounts')->where('id', $target)->lockForUpdate()->first();
                $this->assertFunds($target, (int) $v->amount, 'out');
            }
            DB::table('cb_vouchers')->where('id', $id)->update(['status' => 'void', 'void_reason' => mb_substr($reason, 0, 255), 'voided_by' => CashMeta::actor(), 'voided_at' => now(), 'updated_at' => now()]);
        });
        $this->audit->log('voucher', $id, $v->code, 'void', $reason);

        return $this->show($id);
    }

    public function delete(int $id): void
    {
        $v = $this->find($id);
        if (! in_array($v->status, ['draft', 'rejected'], true)) throw new CatalogException('Chỉ xóa được phiếu nháp hoặc bị từ chối. Phiếu đã ghi sổ phải hủy.', 409);
        DB::table('cb_vouchers')->where('id', $id)->delete();
        $this->audit->log('voucher', $id, $v->code, 'remove');
    }

    public function duplicate(int $id): array
    {
        $v = $this->find($id);

        return $this->save(null, ['direction' => $v->direction, 'account_id' => $v->account_id, 'to_account_id' => $v->to_account_id, 'category_id' => $v->category_id, 'amount' => $v->amount,
            'voucher_at' => date('Y-m-d H:i:s'), 'counterparty' => $v->counterparty, 'student_id' => $v->student_id, 'description' => $v->description, 'reference' => $v->reference], 'draft');
    }

    public function export(array $f)
    {
        $rows = $this->base();
        foreach (['status', 'direction'] as $k) if (! empty($f[$k])) $rows->where("v.$k", $f[$k]);
        if (! empty($f['from'])) $rows->where('v.voucher_at', '>=', $f['from'] . ' 00:00:00');
        if (! empty($f['to'])) $rows->where('v.voucher_at', '<=', $f['to'] . ' 23:59:59');
        $rows = $rows->orderBy('v.voucher_at')->limit(20000)->get();

        return response()->streamDownload(function () use ($rows) {
            $o = fopen('php://output', 'w');
            fwrite($o, "\xEF\xBB\xBF");
            fputcsv($o, ['Số phiếu', 'Loại', 'Ngày', 'Quỹ', 'Quỹ nhận', 'Hạng mục', 'Đối tượng', 'Diễn giải', 'Số tiền', 'Trạng thái', 'Người lập', 'Người duyệt']);
            foreach ($rows as $r) fputcsv($o, [$r->code, CashMeta::DIRECTIONS[$r->direction] ?? $r->direction, $r->voucher_at, $r->account_name, $r->to_account_name, $r->category_name, $r->counterparty, $r->description, $r->amount, CashMeta::STATUSES[$r->status] ?? $r->status, $r->created_by, $r->approved_by]);
            fclose($o);
        }, 'phieu_thu_chi_' . date('Ymd_His') . '.csv', ['Content-Type' => 'text/csv; charset=UTF-8']);
    }
}
