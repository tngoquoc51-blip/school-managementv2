<?php
// Đặt tại: backend/Modules/Finance/Controllers/StudentFinanceController.php

namespace Modules\Finance\Controllers;

use Illuminate\Http\Request;
use Illuminate\Routing\Controller;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\StreamedResponse;

/**
 * Hồ sơ tài chính học sinh (Cổng Kế toán).
 * Dùng trực tiếp các bảng sm_*: sm_students, sm_enrollments, sm_classes, sm_invoices,
 * sm_invoice_lines, sm_payments, sm_wallets, sm_wallet_tx, sm_fee_waivers,
 * sm_debt_notes, sm_reminders, sm_reminder_batches, sm_invoice_disputes, sm_fee_audit.
 */
class StudentFinanceController extends Controller
{
    /* ------------------------------------------------------------------ helpers */

    private function ok($data, int $code = 200, string $message = 'OK')
    {
        return response()->json(['success' => true, 'message' => $message, 'data' => $data], $code);
    }

    /** Nhân viên đang đăng nhập: $r->user(), hoặc dữ liệu middleware gắn vào request, hoặc tra theo token (sm_staff_tokens). */
    private function staffRow(Request $r): ?object
    {
        $u = $r->user();
        if (!$u) {
            foreach (['staff', 'fee_staff', 'kt_staff', 'auth_staff'] as $k) {
                if ($v = $r->attributes->get($k)) { $u = is_array($v) ? (object) $v : $v; break; }
            }
        }
        if (!$u && ($t = $r->bearerToken())) {
            $u = DB::table('sm_staff_tokens as t')->join('sm_staff_accounts as a', 'a.id', '=', 't.staff_id')
                ->where('t.token_hash', hash('sha256', $t))->first(['a.id', 'a.username', 'a.full_name']);
        }
        return $u ?: null;
    }

    private function actor(Request $r): string
    {
        $u = $this->staffRow($r);
        return $u ? (string) ($u->full_name ?? $u->name ?? $u->username ?? 'Kế toán') : 'Kế toán';
    }

    private function audit(Request $r, string $action, array $detail): void
    {
        DB::table('sm_fee_audit')->insert([
            'actor_id' => optional($this->staffRow($r))->id,
            'action'   => 'student_finance.' . $action,
            'detail'   => json_encode($detail, JSON_UNESCAPED_UNICODE),
            'ip'       => $r->ip(),
        ]);
    }

    private function yearId(Request $r): int
    {
        if ($r->filled('year')) return (int) $r->query('year');
        $id = DB::table('sm_school_years')->where('is_current', 1)->value('id');
        return (int) ($id ?: DB::table('sm_school_years')->max('id'));
    }

    private function studentByCode(string $code)
    {
        $s = DB::table('sm_students')->where(ctype_digit($code) ? 'id' : 'code', $code)->first(); // nhận cả id số lẫn mã HS...
        abort_if(!$s, 404, 'Không tìm thấy học sinh');
        return $s;
    }

    /** SQL tổng hợp công nợ mỗi học sinh trong 1 năm học. */
    private function baseSql(): string
    {
        return "
        SELECT s.id, s.code, s.full_name, s.gender, s.birth_date,
               c.id AS class_id, c.name AS class_name, c.grade,
               COALESCE(inv.billed,0) AS billed,
               COALESCE(pay.paid,0)   AS paid,
               GREATEST(COALESCE(inv.billed,0)-COALESCE(pay.paid,0),0) AS debt,
               COALESCE(od.overdue_amt,0) AS overdue_amt,
               od.oldest_due,
               COALESCE(inv.n,0) AS invoice_count,
               EXISTS(SELECT 1 FROM sm_fee_waivers w WHERE w.student_id=s.id AND w.school_year_id=:y1) AS has_waiver,
               (SELECT COUNT(*) FROM sm_debt_notes n WHERE n.student_id=s.id AND n.kind='promise' AND n.status='open') AS open_promises
        FROM sm_students s
        JOIN sm_enrollments e ON e.student_id=s.id AND e.school_year_id=:y2
        JOIN sm_classes c ON c.id=e.class_id
        LEFT JOIN (SELECT student_id, SUM(total) billed, COUNT(*) n FROM sm_invoices
                   WHERE status='issued' AND school_year_id=:y3 GROUP BY student_id) inv ON inv.student_id=s.id
        LEFT JOIN (SELECT i.student_id, SUM(p.amount) paid FROM sm_payments p
                   JOIN sm_invoices i ON i.id=p.invoice_id
                   WHERE p.status='confirmed' AND i.status='issued' AND i.school_year_id=:y4
                   GROUP BY i.student_id) pay ON pay.student_id=s.id
        LEFT JOIN (SELECT i.student_id, SUM(i.total-COALESCE(pp.paid,0)) overdue_amt, MIN(i.due_date) oldest_due
                   FROM sm_invoices i
                   LEFT JOIN (SELECT invoice_id, SUM(amount) paid FROM sm_payments WHERE status='confirmed' GROUP BY invoice_id) pp
                          ON pp.invoice_id=i.id
                   WHERE i.status='issued' AND i.school_year_id=:y5 AND i.due_date<CURDATE() AND i.total>COALESCE(pp.paid,0)
                   GROUP BY i.student_id) od ON od.student_id=s.id";
    }

    /** Trả về [sql đầy đủ, bindings] đã áp bộ lọc + sắp xếp (chưa phân trang). */
    private function listQuery(Request $r, bool $plain = false): array
    {
        $y = $this->yearId($r);
        $b = ['y1' => $y, 'y2' => $y, 'y3' => $y, 'y4' => $y, 'y5' => $y];
        $w = [];

        if (!$plain && ($q = trim((string) $r->query('q', '')))) {
            $w[] = '(t.full_name LIKE :q1 OR t.code LIKE :q2)';
            $b['q1'] = $b['q2'] = "%{$q}%";
        }
        if ($r->filled('class_id')) { $w[] = 't.class_id = :cid'; $b['cid'] = (int) $r->query('class_id'); }
        if ($r->filled('grade'))    { $w[] = 't.grade = :gr';     $b['gr']  = (int) $r->query('grade'); }

        switch ($plain ? null : $r->query('status')) {
            case 'debt':    $w[] = 't.debt > 0'; break;
            case 'overdue': $w[] = 't.overdue_amt > 0'; break;
            case 'clear':   $w[] = 't.billed > 0 AND t.debt = 0'; break;
            case 'waiver':  $w[] = 't.has_waiver = 1'; break;
            case 'promise': $w[] = 't.open_promises > 0'; break;
        }

        $sorts = [
            'name' => 't.full_name ASC', 'code' => 't.code ASC', 'class' => 't.grade ASC, t.class_name ASC, t.full_name ASC',
            'debt_desc' => 't.debt DESC', 'paid_desc' => 't.paid DESC', 'overdue_desc' => 't.overdue_amt DESC',
        ];
        $order = $sorts[$r->query('sort', 'debt_desc')] ?? $sorts['debt_desc'];

        $sql = 'SELECT * FROM (' . $this->baseSql() . ') t'
             . ($w ? ' WHERE ' . implode(' AND ', $w) : '')
             . ' ORDER BY ' . $order . ', t.id ASC';
        return [$sql, $b];
    }

    /* ---------------------------------------------------------------- endpoints */

    /** GET /meta – năm học, lớp, danh mục dùng cho bộ lọc & form. */
    public function meta(Request $r)
    {
        $y = $this->yearId($r);
        return $this->ok([
            'current_year' => $y,
            'years'   => DB::table('sm_school_years')->orderByDesc('id')->get(['id', 'label', 'is_current']),
            'classes' => DB::table('sm_classes')->where('school_year_id', $y)->orderBy('grade')->orderBy('name')->get(['id', 'name', 'grade']),
            'waiver_kinds' => DB::table('sm_fee_waivers')->select('kind', 'label', 'percent')->distinct()->orderBy('kind')->get(),
            'reminder_templates' => DB::table('sm_reminder_templates')->where('is_active', 1)->get(['id', 'name', 'level', 'subject', 'body']),
        ]);
    }

    /** GET /overview – thẻ KPI toàn trường (theo năm học & bộ lọc lớp/khối). */
    public function overview(Request $r)
    {
        [$sql, $b] = $this->listQuery($r, true);
        $row = DB::selectOne(
            "SELECT COUNT(*) students, COALESCE(SUM(billed),0) billed, COALESCE(SUM(paid),0) paid,
                    COALESCE(SUM(debt),0) debt, COALESCE(SUM(overdue_amt),0) overdue_amt,
                    SUM(debt>0) debtors, SUM(overdue_amt>0) overdue_students,
                    SUM(has_waiver=1) waivers, SUM(open_promises>0) promises
             FROM ({$sql}) x", $b);
        $row->rate = $row->billed > 0 ? round($row->paid / $row->billed * 100, 1) : 0;
        $row->pending_payments = DB::table('sm_payments')->where('status', 'pending')->count();
        $row->open_disputes    = DB::table('sm_invoice_disputes')->where('status', 'open')->count();
        return $this->ok($row);
    }

    /** GET / – danh sách học sinh + công nợ (phân trang). */
    public function index(Request $r)
    {
        [$sql, $b] = $this->listQuery($r);
        $per  = min(max((int) $r->query('per_page', 20), 5), 100);
        $page = max((int) $r->query('page', 1), 1);

        $total = (int) DB::selectOne("SELECT COUNT(*) c FROM ({$sql}) x", $b)->c;
        $items = DB::select($sql . " LIMIT {$per} OFFSET " . (($page - 1) * $per), $b);

        return $this->ok([
            'items' => $items,
            'meta'  => ['total' => $total, 'page' => $page, 'per_page' => $per, 'last_page' => (int) ceil($total / $per)],
        ]);
    }

    /** GET /export – xuất CSV (mở được bằng Excel, có BOM UTF-8). */
    public function export(Request $r): StreamedResponse
    {
        [$sql, $b] = $this->listQuery($r);
        $rows = DB::select($sql, $b);
        $this->audit($r, 'export', ['rows' => count($rows), 'filters' => $r->query()]);

        return response()->streamDownload(function () use ($rows) {
            $o = fopen('php://output', 'w');
            fwrite($o, "\xEF\xBB\xBF");
            fputcsv($o, ['Mã HS', 'Họ tên', 'Lớp', 'Tổng phải thu', 'Đã thu', 'Còn nợ', 'Nợ quá hạn', 'Hạn cũ nhất', 'Miễn giảm']);
            foreach ($rows as $x) {
                fputcsv($o, [$x->code, $x->full_name, $x->class_name, $x->billed, $x->paid, $x->debt,
                    $x->overdue_amt, $x->oldest_due, $x->has_waiver ? 'Có' : '']);
            }
            fclose($o);
        }, 'ho-so-tai-chinh-hoc-sinh-' . date('Ymd-His') . '.csv', ['Content-Type' => 'text/csv; charset=UTF-8']);
    }

    /** GET /{code} – hồ sơ tài chính đầy đủ của một học sinh. */
    public function show(Request $r, string $code)
    {
        $s = $this->studentByCode($code);
        $y = $this->yearId($r);

        $profile = DB::table('sm_student_profiles')->where('student_id', $s->id)
            ->first(['father_name', 'mother_name', 'guardian_name', 'guardian_relation', 'current_address']);

        $class = DB::table('sm_enrollments as e')->join('sm_classes as c', 'c.id', '=', 'e.class_id')
            ->where('e.student_id', $s->id)->where('e.school_year_id', $y)->first(['c.id', 'c.name', 'c.grade']);

        $paidSub = DB::table('sm_payments')->where('status', 'confirmed')->select('invoice_id', DB::raw('SUM(amount) AS paid'))->groupBy('invoice_id');
        $invoices = DB::table('sm_invoices as i')->leftJoinSub($paidSub, 'p', 'p.invoice_id', '=', 'i.id')
            ->where('i.student_id', $s->id)->where('i.school_year_id', $y)
            ->orderBy('i.issue_date')
            ->get(['i.id', 'i.code', 'i.term', 'i.title', 'i.issue_date', 'i.due_date', 'i.subtotal', 'i.discount', 'i.total', 'i.status', 'i.note',
                   DB::raw('COALESCE(p.paid,0) AS paid')]);
        $lines = DB::table('sm_invoice_lines')->whereIn('invoice_id', $invoices->pluck('id'))->get()->groupBy('invoice_id');
        $today = date('Y-m-d');
        foreach ($invoices as $i) {
            $i->balance = max($i->total - $i->paid, 0);
            $i->state   = $i->status === 'cancelled' ? 'cancelled' : ($i->balance == 0 ? 'paid' : ($i->due_date < $today ? 'overdue' : ($i->paid > 0 ? 'partial' : 'unpaid')));
            $i->lines   = $lines->get($i->id, collect())->values();
        }
        $active = $invoices->where('status', 'issued');

        $payments = DB::table('sm_payments as p')->join('sm_invoices as i', 'i.id', '=', 'p.invoice_id')
            ->where('p.student_id', $s->id)->where('i.school_year_id', $y)->orderByDesc('p.paid_at')
            ->get(['p.id', 'p.receipt_code', 'i.code as invoice_code', 'p.amount', 'p.method', 'p.reference', 'p.status', 'p.paid_at', 'p.confirmed_by', 'p.reject_reason']);

        $wallet = DB::table('sm_wallets')->whereRaw('LOWER(student_code)=?', [strtolower($s->code)])->first();
        $walletTx = DB::table('sm_wallet_tx')->whereRaw('LOWER(student_code)=?', [strtolower($s->code)])->orderByDesc('created_at')->limit(30)->get();

        // Lịch sử tất cả năm học của học sinh
        $history = DB::select("
            SELECT sy.id, sy.label, COALESCE(SUM(i.total),0) billed,
                   COALESCE(SUM((SELECT SUM(p.amount) FROM sm_payments p WHERE p.invoice_id=i.id AND p.status='confirmed')),0) paid
            FROM sm_invoices i JOIN sm_school_years sy ON sy.id=i.school_year_id
            WHERE i.student_id=? AND i.status='issued' GROUP BY sy.id, sy.label ORDER BY sy.id", [$s->id]);
        foreach ($history as $h) $h->debt = max($h->billed - $h->paid, 0);

        return $this->ok([
            'student' => $s, 'profile' => $profile, 'class' => $class, 'year_id' => $y,
            'summary' => [
                'billed' => (int) $active->sum('total'), 'paid' => (int) $active->sum('paid'),
                'debt'   => (int) $active->sum('balance'),
                'overdue' => (int) $active->where('state', 'overdue')->sum('balance'),
                'discount' => (int) $active->sum('discount'),
                'invoice_count' => $active->count(),
                'oldest_due' => optional($active->where('state', 'overdue')->sortBy('due_date')->first())->due_date,
            ],
            'invoices' => $invoices, 'payments' => $payments,
            'wallet' => ['balance' => (int) ($wallet->balance ?? 0), 'transactions' => $walletTx],
            'waivers' => DB::table('sm_fee_waivers')->where('student_id', $s->id)->where('school_year_id', $y)->orderByDesc('id')->get(),
            'notes'   => DB::table('sm_debt_notes')->where('student_id', $s->id)->orderByDesc('id')->get(),
            'reminders' => DB::table('sm_reminders')->where('student_id', $s->id)->orderByDesc('id')->get(),
            'disputes'  => DB::table('sm_invoice_disputes as d')->join('sm_invoices as i', 'i.id', '=', 'd.invoice_id')
                ->where('d.student_id', $s->id)->orderByDesc('d.id')->get(['d.*', 'i.code as invoice_code']),
            'history' => $history,
        ]);
    }

    /** POST /{code}/notes – ghi chú / liên hệ / hẹn trả. */
    public function addNote(Request $r, string $code)
    {
        $s = $this->studentByCode($code);
        $d = $r->validate([
            'kind' => 'required|in:note,contact,promise',
            'channel' => 'nullable|in:phone,zalo,sms,direct,email,other',
            'note' => 'required|string|max:500',
            'promise_date' => 'required_if:kind,promise|nullable|date|after_or_equal:today',
            'promise_amount' => 'required_if:kind,promise|nullable|integer|min:1000',
        ]);
        $id = DB::table('sm_debt_notes')->insertGetId([
            'student_id' => $s->id, 'kind' => $d['kind'], 'channel' => $d['channel'] ?? null, 'note' => $d['note'],
            'promise_date' => $d['kind'] === 'promise' ? $d['promise_date'] : null,
            'promise_amount' => $d['kind'] === 'promise' ? $d['promise_amount'] : null,
            'status' => $d['kind'] === 'promise' ? 'open' : 'done',
            'created_by' => $this->actor($r), 'created_at' => now(),
        ]);
        $this->audit($r, 'note.add', ['student' => $code, 'note_id' => $id, 'kind' => $d['kind']]);
        return $this->ok(['id' => $id], 201, 'Đã lưu ghi chú công nợ');
    }

    /** PATCH /notes/{id} – cập nhật kết quả lời hẹn trả. */
    public function resolveNote(Request $r, int $id)
    {
        $d = $r->validate(['status' => 'required|in:kept,broken,cancelled']);
        $n = DB::table('sm_debt_notes')->where('id', $id)->where('kind', 'promise')->where('status', 'open')->first();
        abort_if(!$n, 422, 'Lời hẹn không còn ở trạng thái mở');
        DB::table('sm_debt_notes')->where('id', $id)->update(['status' => $d['status'], 'resolved_by' => $this->actor($r), 'resolved_at' => now()]);
        $this->audit($r, 'note.resolve', ['note_id' => $id, 'status' => $d['status']]);
        return $this->ok(null, 200, 'Đã cập nhật lời hẹn trả');
    }

    /** POST /{code}/waivers – thêm miễn giảm học phí. */
    public function addWaiver(Request $r, string $code)
    {
        $s = $this->studentByCode($code);
        $d = $r->validate([
            'kind' => 'required|string|max:30', 'label' => 'required|string|max:120',
            'percent' => 'required|integer|min:1|max:100', 'note' => 'nullable|string|max:255',
            'school_year_id' => 'nullable|integer',
        ]);
        $y = $d['school_year_id'] ?? $this->yearId($r);
        $id = DB::table('sm_fee_waivers')->insertGetId([
            'student_id' => $s->id, 'school_year_id' => $y, 'kind' => $d['kind'], 'label' => $d['label'],
            'percent' => $d['percent'], 'note' => $d['note'] ?? null, 'approved_by' => $this->actor($r), 'created_at' => now(),
        ]);
        $this->audit($r, 'waiver.add', ['student' => $code, 'waiver_id' => $id, 'percent' => $d['percent']]);
        return $this->ok(['id' => $id], 201, 'Đã thêm diện miễn giảm');
    }

    /** DELETE /waivers/{id} */
    public function deleteWaiver(Request $r, int $id)
    {
        $w = DB::table('sm_fee_waivers')->where('id', $id)->first();
        abort_if(!$w, 404, 'Không tìm thấy miễn giảm');
        DB::table('sm_fee_waivers')->where('id', $id)->delete();
        $this->audit($r, 'waiver.delete', ['waiver_id' => $id, 'student_id' => $w->student_id]);
        return $this->ok(null, 200, 'Đã gỡ diện miễn giảm');
    }

    /** POST /{code}/reminders – tạo nhắc nợ cho một học sinh (xếp hàng chờ gửi). */
    public function addReminder(Request $r, string $code)
    {
        $s = $this->studentByCode($code);
        $d = $r->validate([
            'level' => 'required|integer|min:1|max:3', 'channel' => 'required|in:inapp,sms,zalo,print',
            'subject' => 'required|string|max:120', 'body' => 'required|string|max:1500',
        ]);
        $sum = DB::selectOne("SELECT COALESCE(SUM(i.total-COALESCE(pp.paid,0)),0) debt,
                    COALESCE(MAX(DATEDIFF(CURDATE(), i.due_date)),0) days
             FROM sm_invoices i LEFT JOIN (SELECT invoice_id, SUM(amount) paid FROM sm_payments WHERE status='confirmed' GROUP BY invoice_id) pp ON pp.invoice_id=i.id
             WHERE i.student_id=? AND i.status='issued' AND i.school_year_id=? AND i.total>COALESCE(pp.paid,0)", [$s->id, $this->yearId($r)]);
        abort_if($sum->debt <= 0, 422, 'Học sinh không còn công nợ để nhắc');

        $by = $this->actor($r);
        $id = DB::transaction(function () use ($d, $s, $sum, $by) {
            $batch = DB::table('sm_reminder_batches')->insertGetId([
                'name' => 'Nhắc nợ lẻ - ' . $s->code, 'level' => $d['level'], 'channel' => $d['channel'],
                'subject' => $d['subject'], 'body' => $d['body'], 'created_by' => $by, 'created_at' => now(),
            ]);
            return DB::table('sm_reminders')->insertGetId([
                'batch_id' => $batch, 'student_id' => $s->id, 'level' => $d['level'], 'channel' => $d['channel'],
                'subject' => $d['subject'], 'body' => $d['body'], 'debt_amount' => $sum->debt,
                'overdue_days' => max((int) $sum->days, 0), 'status' => 'queued', 'created_by' => $by, 'created_at' => now(),
            ]);
        });
        $this->audit($r, 'reminder.add', ['student' => $code, 'reminder_id' => $id]);
        return $this->ok(['id' => $id], 201, 'Đã tạo nhắc nợ, đang chờ gửi');
    }

    /** POST /disputes/{id}/reply – trả lời khiếu nại hóa đơn. */
    public function replyDispute(Request $r, int $id)
    {
        $d = $r->validate(['reply' => 'required|string|max:1000']);
        $x = DB::table('sm_invoice_disputes')->where('id', $id)->first();
        abort_if(!$x, 404, 'Không tìm thấy khiếu nại');
        DB::table('sm_invoice_disputes')->where('id', $id)->update([
            'reply' => $d['reply'], 'status' => 'answered', 'replied_by' => $this->actor($r), 'replied_at' => now(),
        ]);
        $this->audit($r, 'dispute.reply', ['dispute_id' => $id]);
        return $this->ok(null, 200, 'Đã trả lời khiếu nại');
    }
}
