<?php
// Đặt tại: backend/Modules/Finance/Controllers/InvoiceController.php

namespace Modules\Finance\Controllers;

use Illuminate\Http\Request;
use Illuminate\Routing\Controller;
use Illuminate\Support\Facades\DB;

/**
 * Hóa đơn / Biên lai điện tử (Cổng Kế toán).
 * Bảng dùng: sm_invoices, sm_invoice_lines, sm_payments, sm_invoice_disputes, sm_fee_periods,
 * sm_fee_items, sm_fee_waivers, sm_students, sm_enrollments, sm_classes, sm_school_years,
 * sm_fee_settings, sm_fee_audit (nhật ký sự kiện: lập / gửi / in / hủy / điều chỉnh).
 * Không cần tạo bảng mới.
 */
class InvoiceController extends Controller
{
    /* ------------------------------------------------------------ helpers */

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

    /** Ghi nhật ký: action luôn bắt đầu bằng student_finance.invoice. để timeline tìm lại được. */
    private function audit(Request $r, string $action, array $detail): void
    {
        $detail['by'] = $this->actor($r);
        DB::table('sm_fee_audit')->insert([
            'actor_id' => optional($this->staffRow($r))->id, 'action' => 'student_finance.invoice.' . $action,
            'detail' => json_encode($detail, JSON_UNESCAPED_UNICODE), 'ip' => $r->ip(),
        ]);
    }

    private function settings(): array
    {
        return DB::table('sm_fee_settings')->pluck('svalue', 'skey')->all();
    }

    private function yearId(Request $r): int
    {
        if ($r->filled('year')) return (int) $r->query('year');
        $id = DB::table('sm_school_years')->where('is_current', 1)->value('id');
        return (int) ($id ?: DB::table('sm_school_years')->max('id'));
    }

    /** Mã xác thực ngắn dùng cho tra cứu công khai (HMAC theo khóa ứng dụng, không cần lưu DB). */
    private function sig(string $code): string
    {
        return substr(hash_hmac('sha256', $code, (string) config('app.key')), 0, 12);
    }

    private function mask(string $name): string
    {
        return implode(' ', array_map(function ($w) {
            $n = mb_strlen($w);
            return $n <= 1 ? $w : mb_substr($w, 0, 1) . str_repeat('*', min($n - 1, 4));
        }, preg_split('/\s+/u', trim($name))));
    }

    private function money($n): string
    {
        return number_format((float) $n, 0, ',', '.') . ' đ';
    }

    /* --------------------------------------------------------- truy vấn gốc */

    private function baseSql(): string
    {
        return "
        SELECT i.id, i.code, i.term, i.title, i.issue_date, i.due_date, i.subtotal, i.discount, i.total, i.status, i.period_id,
               s.code AS student_code, s.full_name, c.id AS class_id, c.name AS class_name, c.grade,
               COALESCE(p.paid,0) AS paid, COALESCE(p.pending,0) AS pending,
               CASE WHEN i.status='cancelled' THEN 'cancelled'
                    WHEN i.total-COALESCE(p.paid,0)<=0 THEN 'paid'
                    WHEN i.due_date<CURDATE() THEN 'overdue'
                    WHEN COALESCE(p.paid,0)>0 THEN 'partial' ELSE 'unpaid' END AS state,
               (SELECT COUNT(*) FROM sm_invoice_disputes d WHERE d.invoice_id=i.id AND d.status='open') AS open_disputes
        FROM sm_invoices i
        JOIN sm_students s ON s.id=i.student_id
        LEFT JOIN sm_enrollments e ON e.student_id=i.student_id AND e.school_year_id=i.school_year_id
        LEFT JOIN sm_classes c ON c.id=e.class_id
        LEFT JOIN (SELECT invoice_id,
                          SUM(CASE WHEN status='confirmed' THEN amount ELSE 0 END) AS paid,
                          SUM(CASE WHEN status='pending' THEN amount ELSE 0 END) AS pending
                   FROM sm_payments GROUP BY invoice_id) p ON p.invoice_id=i.id
        WHERE i.school_year_id=:y";
    }

    /** [sql, bindings] đã áp bộ lọc. $plain=true bỏ qua tìm kiếm & trạng thái (dùng cho thẻ KPI). */
    private function listQuery(Request $r, bool $plain = false): array
    {
        $b = ['y' => $this->yearId($r)];
        $w = ['1=1'];
        if ($r->filled('term'))      { $w[] = 't.term = :term';      $b['term'] = $r->query('term'); }
        if ($r->filled('period_id')) { $w[] = 't.period_id = :pid';  $b['pid']  = (int) $r->query('period_id'); }
        if ($r->filled('grade'))     { $w[] = 't.grade = :gr';       $b['gr']   = (int) $r->query('grade'); }
        if ($r->filled('class_id'))  { $w[] = 't.class_id = :cid';   $b['cid']  = (int) $r->query('class_id'); }
        if ($r->filled('due_from'))  { $w[] = 't.due_date >= :df';   $b['df']   = $r->query('due_from'); }
        if ($r->filled('due_to'))    { $w[] = 't.due_date <= :dt';   $b['dt']   = $r->query('due_to'); }
        if ($r->filled('issue_from')) { $w[] = 't.issue_date >= :if'; $b['if']  = $r->query('issue_from'); }
        if ($r->filled('issue_to'))   { $w[] = 't.issue_date <= :it'; $b['it']  = $r->query('issue_to'); }
        if (!$plain) {
            if ($k = trim((string) $r->query('q', ''))) {
                $w[] = '(t.code LIKE :q1 OR t.full_name LIKE :q2 OR t.student_code LIKE :q3)';
                $b['q1'] = $b['q2'] = $b['q3'] = "%$k%";
            }
            if (in_array($r->query('state'), ['paid', 'partial', 'unpaid', 'overdue', 'cancelled'], true)) { $w[] = 't.state = :st'; $b['st'] = $r->query('state'); }
            if ($r->boolean('has_dispute')) $w[] = 't.open_disputes > 0';
        }
        $sorts = [
            'issue_desc' => 't.issue_date DESC, t.id DESC', 'due_asc' => 't.due_date ASC, t.id ASC', 'code' => 't.code ASC',
            'total_desc' => 't.total DESC', 'balance_desc' => "(CASE WHEN t.state IN ('cancelled','paid') THEN 0 ELSE t.total-t.paid END) DESC",
            'name' => 't.full_name ASC',
        ];
        $order = $sorts[$r->query('sort', 'issue_desc')] ?? $sorts['issue_desc'];
        return ['SELECT * FROM (' . $this->baseSql() . ') t WHERE ' . implode(' AND ', $w) . ' ORDER BY ' . $order, $b];
    }

    /* ---------------------------------------------------------- endpoints */

    /** GET /meta */
    public function meta(Request $r)
    {
        $y = $this->yearId($r);
        return $this->ok([
            'current_year' => $y,
            'years' => DB::table('sm_school_years')->orderByDesc('id')->get(['id', 'label', 'is_current']),
            'periods' => DB::table('sm_fee_periods')->where('school_year_id', $y)->orderBy('open_date')->get(['id', 'code', 'name', 'term', 'grade', 'status']),
            'classes' => DB::table('sm_classes')->where('school_year_id', $y)->orderBy('grade')->orderBy('name')->get(['id', 'name', 'grade']),
            'fee_items' => DB::table('sm_fee_items')->orderBy('category')->orderBy('id')->get(['id', 'code', 'name', 'category', 'amount', 'unit', 'grade', 'is_mandatory']),
        ]);
    }

    /** GET /overview */
    public function overview(Request $r)
    {
        [$sql, $b] = $this->listQuery($r, true);
        $sql = preg_replace('/ ORDER BY .*$/s', '', $sql);
        $row = DB::selectOne("
            SELECT COUNT(*) AS total_count,
                   COALESCE(SUM(CASE WHEN state<>'cancelled' THEN total END),0) AS billed,
                   COALESCE(SUM(CASE WHEN state<>'cancelled' THEN LEAST(paid,total) END),0) AS collected,
                   COALESCE(SUM(CASE WHEN state NOT IN ('cancelled','paid') THEN total-paid END),0) AS outstanding,
                   COALESCE(SUM(CASE WHEN state='overdue' THEN total-paid END),0) AS overdue_amt,
                   COALESCE(SUM(state='paid'),0) AS c_paid, COALESCE(SUM(state='partial'),0) AS c_partial,
                   COALESCE(SUM(state='unpaid'),0) AS c_unpaid, COALESCE(SUM(state='overdue'),0) AS c_overdue,
                   COALESCE(SUM(state='cancelled'),0) AS c_cancelled, COALESCE(SUM(open_disputes>0),0) AS c_disputes
            FROM ($sql) x", $b);
        $row->rate = $row->billed > 0 ? round($row->collected / $row->billed * 100, 1) : 0;
        $row->by_term = DB::select("SELECT term, COUNT(*) AS n, COALESCE(SUM(total),0) AS billed, COALESCE(SUM(LEAST(paid,total)),0) AS collected
            FROM ($sql) x WHERE state<>'cancelled' GROUP BY term ORDER BY FIELD(term,'YEAR','HK1','HK2')", $b);
        $row->pending_payments = DB::table('sm_payments')->where('status', 'pending')->count();
        $row->open_disputes = DB::table('sm_invoice_disputes')->where('status', 'open')->count();
        return $this->ok($row);
    }

    /** GET / – danh sách hóa đơn */
    public function index(Request $r)
    {
        [$sql, $b] = $this->listQuery($r);
        $per = min(max((int) $r->query('per_page', 20), 5), 100);
        $page = max((int) $r->query('page', 1), 1);
        $count = preg_replace('/ ORDER BY .*$/s', '', $sql);
        $total = (int) DB::selectOne("SELECT COUNT(*) c FROM ($count) x", $b)->c;
        $items = DB::select($sql . " LIMIT $per OFFSET " . (($page - 1) * $per), $b);
        return $this->ok(['items' => $items, 'meta' => ['total' => $total, 'page' => $page, 'per_page' => $per, 'last_page' => (int) ceil($total / $per)]]);
    }

    /** GET /export – CSV (UTF-8 BOM, mở được bằng Excel) */
    public function export(Request $r)
    {
        [$sql, $b] = $this->listQuery($r);
        $rows = DB::select($sql, $b);
        $this->audit($r, 'export', ['rows' => count($rows)]);
        $labels = ['paid' => 'Đã thanh toán', 'partial' => 'Thanh toán một phần', 'unpaid' => 'Chưa thanh toán', 'overdue' => 'Quá hạn', 'cancelled' => 'Đã hủy'];
        return response()->streamDownload(function () use ($rows, $labels) {
            $o = fopen('php://output', 'w');
            fwrite($o, "\xEF\xBB\xBF");
            fputcsv($o, ['Số hóa đơn', 'Mã HS', 'Họ tên', 'Lớp', 'Kỳ', 'Nội dung', 'Ngày lập', 'Hạn nộp', 'Tổng tiền', 'Giảm', 'Phải thu', 'Đã thu', 'Còn lại', 'Tình trạng']);
            foreach ($rows as $x) {
                fputcsv($o, [$x->code, $x->student_code, $x->full_name, $x->class_name, $x->term, $x->title, $x->issue_date, $x->due_date,
                    $x->subtotal, $x->discount, $x->total, $x->paid, in_array($x->state, ['cancelled', 'paid']) ? 0 : max($x->total - $x->paid, 0), $labels[$x->state] ?? $x->state]);
            }
            fclose($o);
        }, 'hoa-don-' . date('Ymd-His') . '.csv', ['Content-Type' => 'text/csv; charset=UTF-8']);
    }

    /** GET /periods – tổng hợp theo đợt thu */
    public function periods(Request $r)
    {
        $rows = DB::select("
            SELECT fp.id, fp.code, fp.name, fp.term, fp.grade, fp.open_date, fp.due_date, fp.status, fp.issued_at, fp.issued_by,
                   COUNT(i.id) AS invoices, COALESCE(SUM(i.total),0) AS billed,
                   COALESCE(SUM(LEAST(COALESCE(pp.paid,0), i.total)),0) AS collected,
                   COALESCE(SUM(i.id IS NOT NULL AND i.total>COALESCE(pp.paid,0) AND i.due_date<CURDATE()),0) AS overdue
            FROM sm_fee_periods fp
            LEFT JOIN sm_invoices i ON i.period_id=fp.id AND i.status='issued'
            LEFT JOIN (SELECT invoice_id, SUM(amount) AS paid FROM sm_payments WHERE status='confirmed' GROUP BY invoice_id) pp ON pp.invoice_id=i.id
            WHERE fp.school_year_id=:y GROUP BY fp.id ORDER BY fp.open_date DESC, fp.id DESC", ['y' => $this->yearId($r)]);
        return $this->ok($rows);
    }

    /** GET /disputes – khiếu nại hóa đơn toàn trường */
    public function disputes(Request $r)
    {
        $q = DB::table('sm_invoice_disputes as d')->join('sm_invoices as i', 'i.id', '=', 'd.invoice_id')->join('sm_students as s', 's.id', '=', 'd.student_id')
            ->leftJoin('sm_enrollments as e', function ($j) { $j->on('e.student_id', '=', 's.id')->on('e.school_year_id', '=', 'i.school_year_id'); })
            ->leftJoin('sm_classes as c', 'c.id', '=', 'e.class_id');
        if (($st = $r->query('status', 'open')) && $st !== 'all') $q->where('d.status', $st);
        if ($k = trim((string) $r->query('q', ''))) $q->where(function ($w) use ($k) { $w->where('s.full_name', 'like', "%$k%")->orWhere('s.code', 'like', "%$k%")->orWhere('i.code', 'like', "%$k%"); });
        $counts = DB::table('sm_invoice_disputes')->selectRaw('status, COUNT(*) c')->groupBy('status')->pluck('c', 'status');
        $items = $q->orderByRaw("d.status='open' DESC")->orderByDesc('d.id')->limit(200)
            ->get(['d.id', 'd.message', 'd.status', 'd.reply', 'd.replied_by', 'd.created_at', 'd.replied_at', 'i.code as invoice_code', 'i.total', 's.code as student_code', 's.full_name', 'c.name as class_name']);
        return $this->ok(['items' => $items, 'counts' => $counts]);
    }

    /** GET /student-lookup?q=&year= – tìm học sinh để lập hóa đơn */
    public function studentLookup(Request $r)
    {
        $k = trim((string) $r->query('q', ''));
        abort_if(mb_strlen($k) < 2, 422, 'Nhập ít nhất 2 ký tự để tìm');
        $y = $this->yearId($r);
        $rows = DB::table('sm_students as s')->join('sm_enrollments as e', function ($j) use ($y) { $j->on('e.student_id', '=', 's.id')->where('e.school_year_id', '=', $y); })
            ->join('sm_classes as c', 'c.id', '=', 'e.class_id')
            ->where(function ($w) use ($k) { $w->where('s.full_name', 'like', "%$k%")->orWhere('s.code', 'like', "%$k%"); })
            ->orderBy('s.full_name')->limit(12)->get(['s.id', 's.code', 's.full_name', 'c.name as class_name', 'c.grade']);
        foreach ($rows as $s) {
            $s->waivers = DB::table('sm_fee_waivers')->where('student_id', $s->id)->where('school_year_id', $y)->get(['label', 'percent']);
            $s->waiver_percent = (int) $s->waivers->max('percent');
            $s->invoice_count = DB::table('sm_invoices')->where('student_id', $s->id)->where('school_year_id', $y)->where('status', 'issued')->count();
        }
        return $this->ok($rows);
    }

    /** POST / – lập hóa đơn lẻ cho một học sinh */
    public function store(Request $r)
    {
        $d = $r->validate([
            'student_code' => 'required|string', 'school_year_id' => 'required|integer', 'term' => 'required|in:YEAR,HK1,HK2',
            'title' => 'required|string|max:160', 'issue_date' => 'required|date', 'due_date' => 'required|date|after_or_equal:issue_date',
            'note' => 'nullable|string|max:255', 'allow_duplicate' => 'nullable|boolean',
            'items' => 'required|array|min:1|max:30', 'items.*.description' => 'required|string|max:160',
            'items.*.fee_item_id' => 'nullable|integer', 'items.*.quantity' => 'required|integer|min:1|max:999',
            'items.*.unit_price' => 'required|integer|min:0', 'items.*.discount' => 'nullable|integer|min:0',
        ]);
        $s = DB::table('sm_students')->where('code', $d['student_code'])->first();
        abort_if(!$s, 404, 'Không tìm thấy học sinh');
        abort_if(!DB::table('sm_enrollments')->where('student_id', $s->id)->where('school_year_id', $d['school_year_id'])->exists(), 422, 'Học sinh không học trong năm học này');

        $lines = []; $sub = 0; $disc = 0;
        foreach ($d['items'] as $it) {
            $gross = $it['quantity'] * $it['unit_price']; $ld = (int) ($it['discount'] ?? 0);
            abort_if($ld > $gross, 422, 'Giảm giá của khoản "' . $it['description'] . '" vượt thành tiền');
            $lines[] = ['fee_item_id' => $it['fee_item_id'] ?? null, 'description' => $it['description'], 'quantity' => $it['quantity'],
                        'unit_price' => $it['unit_price'], 'discount' => $ld, 'amount' => $gross - $ld];
            $sub += $gross; $disc += $ld;
        }
        abort_if($sub <= 0, 422, 'Hóa đơn phải có tổng tiền hàng lớn hơn 0');

        $dup = DB::table('sm_invoices')->where('student_id', $s->id)->where('school_year_id', $d['school_year_id'])->where('term', $d['term'])
            ->where('title', $d['title'])->where('status', 'issued')->value('code');
        abort_if($dup && !($d['allow_duplicate'] ?? false), 422, "Học sinh đã có hóa đơn cùng kỳ và nội dung ($dup). Bật \"cho phép trùng\" nếu vẫn muốn lập.");

        $res = DB::transaction(function () use ($d, $s, $lines, $sub, $disc) {
            $label = (string) DB::table('sm_school_years')->where('id', $d['school_year_id'])->value('label');
            preg_match_all('/\d{4}/', $label, $m);
            $prefix = 'HD' . substr($m[0][0] ?? date('Y'), 2) . substr($m[0][1] ?? date('Y'), 2) . '-';
            $max = (int) DB::table('sm_invoices')->where('code', 'like', $prefix . '%')->lockForUpdate()->max(DB::raw('CAST(SUBSTRING(code, ' . (strlen($prefix) + 1) . ') AS UNSIGNED)'));
            $code = $prefix . str_pad((string) ($max + 1), 5, '0', STR_PAD_LEFT);
            $id = DB::table('sm_invoices')->insertGetId([
                'code' => $code, 'student_id' => $s->id, 'school_year_id' => $d['school_year_id'], 'term' => $d['term'], 'title' => $d['title'],
                'issue_date' => $d['issue_date'], 'due_date' => $d['due_date'], 'subtotal' => $sub, 'discount' => $disc, 'total' => $sub - $disc,
                'status' => 'issued', 'note' => $d['note'] ?? null, 'period_id' => null,
            ]);
            foreach ($lines as &$l) $l['invoice_id'] = $id;
            DB::table('sm_invoice_lines')->insert($lines);
            return ['id' => $id, 'code' => $code, 'total' => $sub - $disc];
        });
        $this->audit($r, 'create', ['invoice_id' => $res['id'], 'code' => $res['code'], 'student' => $d['student_code'], 'total' => $res['total']]);
        return $this->ok($res, 201, 'Đã lập hóa đơn ' . $res['code']);
    }

    /** GET /{code} – chi tiết hóa đơn + biên lai + timeline + khiếu nại */
    public function show(Request $r, string $code)
    {
        $i = DB::table('sm_invoices')->where('code', $code)->first();
        abort_if(!$i, 404, 'Không tìm thấy hóa đơn');
        $s = DB::table('sm_students')->where('id', $i->student_id)->first(['id', 'code', 'full_name', 'gender', 'birth_date']);
        $class = DB::table('sm_enrollments as e')->join('sm_classes as c', 'c.id', '=', 'e.class_id')->where('e.student_id', $s->id)->where('e.school_year_id', $i->school_year_id)->first(['c.id', 'c.name', 'c.grade']);
        $profile = DB::table('sm_student_profiles')->where('student_id', $s->id)->first(['father_name', 'mother_name', 'guardian_name']);
        $period = $i->period_id ? DB::table('sm_fee_periods')->where('id', $i->period_id)->first(['id', 'code', 'name', 'status']) : null;
        $lines = DB::table('sm_invoice_lines')->where('invoice_id', $i->id)->orderBy('id')->get();
        $pays = DB::table('sm_payments')->where('invoice_id', $i->id)->orderByDesc('paid_at')->orderByDesc('id')
            ->get(['id', 'receipt_code', 'amount', 'method', 'reference', 'payer_note', 'status', 'paid_at', 'confirmed_by', 'confirmed_at', 'reject_reason']);
        $disputes = DB::table('sm_invoice_disputes')->where('invoice_id', $i->id)->orderByDesc('id')->get();

        $paid = (int) $pays->where('status', 'confirmed')->sum('amount');
        $pending = (int) $pays->where('status', 'pending')->sum('amount');
        $i->paid = $paid; $i->pending = $pending;
        $i->balance = $i->status === 'cancelled' ? 0 : max($i->total - $paid, 0);
        $i->state = $i->status === 'cancelled' ? 'cancelled' : ($i->balance == 0 ? 'paid' : ($i->due_date < date('Y-m-d') ? 'overdue' : ($paid > 0 ? 'partial' : 'unpaid')));
        $i->lines = $lines;

        /* timeline hợp nhất */
        $tl = [['t' => $i->issue_date . ' 00:00:00', 'type' => 'issue', 'title' => 'Phát hành hóa đơn', 'detail' => $i->title, 'by' => null]];
        foreach ($pays as $p) {
            $map = ['confirmed' => ['payment', 'Đã thu'], 'pending' => ['pending', 'Phiếu chờ xác nhận'], 'rejected' => ['rejected', 'Từ chối phiếu'], 'cancelled' => ['cancelled', 'Hủy phiếu']];
            [$ty, $ti] = $map[$p->status] ?? ['payment', $p->status];
            $tl[] = ['t' => $p->paid_at, 'type' => $ty, 'title' => "$ti {$this->money($p->amount)}", 'detail' => $p->receipt_code . ($p->reject_reason ? ' – ' . $p->reject_reason : ''), 'by' => $p->confirmed_by];
        }
        foreach ($disputes as $x) {
            $tl[] = ['t' => $x->created_at, 'type' => 'dispute', 'title' => 'Phụ huynh/học sinh khiếu nại', 'detail' => $x->message, 'by' => null];
            if ($x->replied_at) $tl[] = ['t' => $x->replied_at, 'type' => 'reply', 'title' => 'Đã trả lời khiếu nại', 'detail' => $x->reply, 'by' => $x->replied_by];
        }
        $audit = DB::table('sm_fee_audit')->where('action', 'like', 'student_finance.invoice.%')
            ->where(function ($q) use ($i) { $q->where('detail', 'like', '%"invoice_id":' . $i->id . ',%')->orWhere('detail', 'like', '%"invoice_id":' . $i->id . '}%'); })
            ->orderByDesc('id')->limit(50)->get(['action', 'detail', 'created_at']);
        $titles = ['create' => 'Lập hóa đơn', 'send' => 'Gửi hóa đơn điện tử', 'print' => 'In hóa đơn', 'cancel' => 'Hủy hóa đơn', 'adjust' => 'Điều chỉnh hóa đơn'];
        foreach ($audit as $a) {
            $k = substr($a->action, strlen('student_finance.invoice.'));
            $j = json_decode($a->detail, true) ?: [];
            $det = $j['reason'] ?? $j['note'] ?? (isset($j['channel']) ? 'Kênh: ' . $j['channel'] . (!empty($j['note']) ? ' – ' . $j['note'] : '') : '');
            if ($k === 'adjust' && isset($j['after']['total'])) $det = 'Tổng mới ' . $this->money($j['after']['total']) . ', hạn ' . ($j['after']['due_date'] ?? '') . (empty($j['note']) ? '' : ' – ' . $j['note']);
            if (!isset($titles[$k])) continue;
            $tl[] = ['t' => $a->created_at, 'type' => $k, 'title' => $titles[$k], 'detail' => $det, 'by' => $j['by'] ?? null];
        }
        usort($tl, fn ($a, $b) => strcmp((string) $b['t'], (string) $a['t']));

        $sg = $this->sig($i->code);
        return $this->ok([
            'invoice' => $i, 'student' => $s, 'class' => $class, 'profile' => $profile, 'period' => $period,
            'year_label' => DB::table('sm_school_years')->where('id', $i->school_year_id)->value('label'),
            'payments' => $pays, 'disputes' => $disputes, 'timeline' => $tl,
            'verify' => ['code' => $i->code, 'sig' => $sg, 'path' => '/verify/invoice?code=' . urlencode($i->code) . '&sig=' . $sg],
            'school' => $this->settings(),
        ]);
    }

    /** POST /events – ghi nhận đã gửi / đã in cho 1 hoặc nhiều hóa đơn */
    public function events(Request $r)
    {
        $d = $r->validate([
            'ids' => 'required|array|min:1|max:200', 'ids.*' => 'integer', 'type' => 'required|in:send,print',
            'channel' => 'required_if:type,send|nullable|in:inapp,email,sms,zalo,direct', 'note' => 'nullable|string|max:200',
        ]);
        $ids = DB::table('sm_invoices')->whereIn('id', $d['ids'])->pluck('id');
        abort_if($ids->isEmpty(), 404, 'Không tìm thấy hóa đơn');
        foreach ($ids as $id) {
            $this->audit($r, $d['type'], ['invoice_id' => $id] + ($d['type'] === 'send' ? ['channel' => $d['channel'], 'note' => $d['note'] ?? null] : []));
        }
        return $this->ok(['count' => $ids->count()], 200, $d['type'] === 'send' ? "Đã ghi nhận gửi {$ids->count()} hóa đơn" : "Đã ghi nhận in {$ids->count()} hóa đơn");
    }

    /** GET /public/invoice-verify – tra cứu công khai bằng mã + mã xác thực (không cần đăng nhập) */
    public function verify(Request $r)
    {
        $code = trim((string) $r->query('code', '')); $sg = trim((string) $r->query('sig', ''));
        abort_if($code === '' || $sg === '' || !hash_equals($this->sig($code), $sg), 404, 'Mã hóa đơn hoặc mã xác thực không hợp lệ');
        $i = DB::table('sm_invoices')->where('code', $code)->first();
        abort_if(!$i, 404, 'Không tìm thấy hóa đơn');
        $paid = (int) DB::table('sm_payments')->where('invoice_id', $i->id)->where('status', 'confirmed')->sum('amount');
        $st = $i->status === 'cancelled' ? 'cancelled' : ($i->total - $paid <= 0 ? 'paid' : ($i->due_date < date('Y-m-d') ? 'overdue' : ($paid > 0 ? 'partial' : 'unpaid')));
        $name = DB::table('sm_students')->where('id', $i->student_id)->value('full_name');
        $set = $this->settings();
        return $this->ok([
            'valid' => true, 'code' => $i->code, 'title' => $i->title, 'student' => $this->mask((string) $name),
            'issue_date' => $i->issue_date, 'due_date' => $i->due_date, 'total' => (int) $i->total, 'paid' => min($paid, (int) $i->total), 'state' => $st,
            'year_label' => DB::table('sm_school_years')->where('id', $i->school_year_id)->value('label'),
            'school_name' => $set['school_name'] ?? '', 'hotline' => $set['hotline'] ?? '',
        ]);
    }
}
