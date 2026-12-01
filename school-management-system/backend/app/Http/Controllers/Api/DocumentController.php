<?php

namespace App\Http\Controllers\Api;

use Carbon\Carbon;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;

/**
 * BAN GIÁM HIỆU – CÔNG VĂN (/bgh/documents). Đi sau middleware NoticeAccess, prefix gv/dc  →  /api/gv/dc/...
 *
 * Văn bản ĐẾN : received (vào sổ) → assigned (đã phân công) → processing (đang xử lý) → done (hoàn thành) → archived (lưu trữ) | cancelled
 * Văn bản ĐI / NỘI BỘ : draft → pending (chờ ký) → approved (đã duyệt) → issued (phát hành, cấp số) → archived | recalled (thu hồi) ; rejected → reopen → draft ; cancelled
 * Số công văn cấp tự động theo sổ từng năm (dc_books). Khi phát hành văn bản nội bộ, hệ thống gửi thông báo đến giáo viên nhận
 * (tất cả giáo viên / 18 giáo viên chủ nhiệm / từng giáo viên) và theo dõi đã xem – đã xác nhận (dc_recipients).
 * Mọi chuyển trạng thái đều là cập nhật có điều kiện (WHERE status IN …) nên hai người bấm cùng lúc không làm hỏng dữ liệu (409).
 */
class DocumentController extends LessonAttendanceStaffController
{
    private const TZ = 'Asia/Ho_Chi_Minh';
    private const ADMIN = ['academic', 'principal', 'vice_principal', 'super_admin'];
    private const SIGN = ['principal', 'vice_principal', 'super_admin'];
    private const DIRS = ['in' => 'Công văn đến', 'out' => 'Công văn đi', 'internal' => 'Nội bộ'];
    public const STATUS = ['draft' => 'Soạn thảo', 'pending' => 'Chờ ký duyệt', 'approved' => 'Đã duyệt', 'rejected' => 'Bị trả lại', 'issued' => 'Đã phát hành', 'recalled' => 'Đã thu hồi',
        'received' => 'Mới tiếp nhận', 'assigned' => 'Đã phân công', 'processing' => 'Đang xử lý', 'done' => 'Hoàn thành', 'archived' => 'Đã lưu trữ', 'cancelled' => 'Đã hủy'];
    private const OPEN_IN = ['received', 'assigned', 'processing'];
    private const OPEN_OUT = ['draft', 'pending', 'approved'];
    private const EXT = ['pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'jpg', 'jpeg', 'png', 'zip', 'rar', 'txt'];

    /* ---------- tiện ích ---------- */
    private function today(): string { return Carbon::now(self::TZ)->toDateString(); }
    private function utc(): string { return now()->format('Y-m-d H:i:s'); }
    private function iso($s): ?string { return $s ? str_replace(' ', 'T', substr((string) $s, 0, 19)) . 'Z' : null; }
    private function lc(string $c): string { return "DATE(CONVERT_TZ($c, '+00:00', '+07:00'))"; }
    private function like(string $q): string { return '%' . str_replace(['\\', '%', '_'], ['\\\\', '\\%', '\\_'], trim($q)) . '%'; }
    private function sel(string $sql, array $p = []): array { try { return DB::select($sql, $p); } catch (\Throwable $e) { return []; } }
    private function one(string $sql, array $p = []) { try { return DB::selectOne($sql, $p); } catch (\Throwable $e) { return null; } }
    private function setting(string $k, string $d = ''): string { $x = $this->one('SELECT v FROM dc_settings WHERE k = ?', [$k]); return $x ? (string) $x->v : $d; }
    private function validDate($v, string $label, bool $req = false): ?string
    {
        if ($v === null || $v === '') { abort_if($req, 422, "$label không được để trống."); return null; }
        $v = (string) $v; abort_if(!preg_match('/^\d{4}-\d{2}-\d{2}$/', $v) || date('Y-m-d', strtotime($v)) !== $v, 422, "$label không hợp lệ."); return $v;
    }
    private function who(Request $r): array
    {
        $st = $this->staff($r); $role = (string) ($st->role ?? '');
        abort_unless(in_array($role, self::ADMIN, true), 403, 'Chỉ Ban giám hiệu / giáo vụ mới dùng được chức năng Công văn.');
        $name = (string) ($st->full_name ?? $st->name ?? $st->username ?? 'Ban giám hiệu');
        return [$st, mb_substr($name, 0, 100), in_array($role, self::SIGN, true), (int) ($st->teacher_id ?? 0), $role];
    }
    private function title(string $role): string { return ['principal' => 'Hiệu trưởng', 'vice_principal' => 'Phó hiệu trưởng', 'super_admin' => 'Quản trị', 'academic' => 'Giáo vụ'][$role] ?? ''; }
    private function ev(int $doc, string $action, ?string $from, ?string $to, string $actor, ?string $note = null): void
    {
        DB::table('dc_events')->insert(['document_id' => $doc, 'action' => $action, 'from_status' => $from, 'to_status' => $to, 'actor' => $actor, 'note' => $note !== null ? mb_substr($note, 0, 1000) : null, 'created_at' => $this->utc()]);
    }
    private function doc(int $id, bool $lock = false)
    {
        $d = $this->one('SELECT * FROM dc_documents WHERE id = ?' . ($lock ? ' FOR UPDATE' : ''), [$id]); abort_if(!$d, 404, 'Không tìm thấy văn bản.'); return $d;
    }
    private function openStatuses(string $dir): array { return $dir === 'in' ? self::OPEN_IN : self::OPEN_OUT; }

    /** Thông báo vào Trung tâm thông báo của giáo viên (bỏ qua êm nếu chưa cài module thông báo) */
    private function notify(int $teacherId, string $title, string $body, string $prio = 'normal'): void
    {
        if ($teacherId <= 0) return;
        try {
            DB::table('sm_nt_items')->insert(['kind' => 'announcement', 'priority' => $prio, 'title' => mb_substr($title, 0, 200), 'body' => mb_substr($body, 0, 1000), 'link' => '/teacher/notifications', 'audience' => 'teacher', 'teacher_id' => $teacherId,
                'sender_name' => 'Công văn', 'sender_role' => 'system', 'pinned' => 0, 'status' => 'active', 'created_at' => $this->utc(), 'updated_at' => $this->utc()]);
        } catch (\Throwable $e) { /* chưa cài module thông báo */ }
    }
    private function prio(string $u): string { return $u === 'flash' ? 'urgent' : ($u === 'urgent' ? 'high' : 'normal'); }

    /** Cấp số tiếp theo trong sổ (nguyên tử, không trùng) → [book_id, number] */
    private function nextNo(string $dir, int $year): array
    {
        $dir = $dir === 'in' ? 'in' : 'out'; // văn bản đi và nội bộ dùng chung Sổ công văn đi để số hiệu không bao giờ trùng
        $nm = ($dir === 'in' ? 'Sổ công văn đến' : 'Sổ công văn đi') . " $year";
        DB::statement('INSERT INTO dc_books (direction, year, name, last_no) VALUES (?, ?, ?, 0) ON DUPLICATE KEY UPDATE id = id', [$dir, $year, $nm]);
        DB::statement('UPDATE dc_books SET last_no = LAST_INSERT_ID(last_no + 1) WHERE direction = ? AND year = ?', [$dir, $year]);
        $n = (int) DB::selectOne('SELECT LAST_INSERT_ID() n')->n; $b = DB::selectOne('SELECT id FROM dc_books WHERE direction = ? AND year = ?', [$dir, $year]);
        return [(int) $b->id, $n];
    }

    private function cats(): array { $o = []; foreach ($this->sel('SELECT id, code, name, symbol, color, is_active FROM dc_categories ORDER BY sort_order, id') as $x) $o[] = ['id' => (int) $x->id, 'code' => $x->code, 'name' => $x->name, 'symbol' => $x->symbol, 'color' => $x->color, 'is_active' => (bool) $x->is_active]; return $o; }

    private function row($x): array
    {
        $dir = $x->direction; $open = in_array($x->status, $this->openStatuses($dir), true); $today = $this->today(); $left = null;
        if ($x->deadline && $open) $left = (int) ((strtotime($x->deadline) - strtotime($today)) / 86400);
        return ['id' => (int) $x->id, 'direction' => $dir, 'year' => (int) $x->year, 'number' => $x->number !== null ? (int) $x->number : null, 'symbol' => $x->symbol, 'category_id' => $x->category_id ? (int) $x->category_id : null,
            'cat_name' => $x->cat_name ?? null, 'cat_color' => $x->cat_color ?? null, 'title' => $x->title, 'agency_id' => $x->agency_id ? (int) $x->agency_id : null, 'agency_name' => $x->agency_name,
            'doc_date' => $x->doc_date, 'received_date' => $x->received_date, 'issued_date' => $x->issued_date, 'deadline' => $x->deadline, 'urgency' => $x->urgency, 'security' => $x->security, 'status' => $x->status, 'status_label' => self::STATUS[$x->status] ?? $x->status,
            'drafter_name' => $x->drafter_name, 'signer_name' => $x->signer_name, 'signer_title' => $x->signer_title, 'dept_name' => $x->dept_name, 'need_reply' => (bool) $x->need_reply, 'starred' => (bool) $x->starred, 'tags' => $x->tags,
            'overdue' => $left !== null && $left < 0, 'days_left' => $left, 'n_as' => (int) ($x->n_as ?? 0), 'n_as_done' => (int) ($x->n_as_done ?? 0), 'n_rc' => (int) ($x->n_rc ?? 0), 'n_rc_read' => (int) ($x->n_rc_read ?? 0), 'n_rc_ack' => (int) ($x->n_rc_ack ?? 0), 'n_files' => (int) ($x->n_files ?? 0),
            'created_at' => $this->iso($x->created_at), 'updated_at' => $this->iso($x->updated_at)];
    }

    private const SELECT = "SELECT d.*, c.name cat_name, c.color cat_color,
        (SELECT COUNT(*) FROM dc_assignments a WHERE a.document_id = d.id) n_as, (SELECT COUNT(*) FROM dc_assignments a WHERE a.document_id = d.id AND a.status = 'done') n_as_done,
        (SELECT COUNT(*) FROM dc_recipients r WHERE r.document_id = d.id) n_rc, (SELECT COUNT(*) FROM dc_recipients r WHERE r.document_id = d.id AND r.read_at IS NOT NULL) n_rc_read,
        (SELECT COUNT(*) FROM dc_recipients r WHERE r.document_id = d.id AND r.ack_at IS NOT NULL) n_rc_ack, (SELECT COUNT(*) FROM dc_files f WHERE f.document_id = d.id) n_files
        FROM dc_documents d LEFT JOIN dc_categories c ON c.id = d.category_id";

    /* ================= META ================= */
    public function meta(Request $r)
    {
        [$st, $name, $sign, $tid, $role] = $this->who($r);
        $ag = []; foreach ($this->sel('SELECT id, code, name, short_name, kind, address, phone, email, is_active FROM dc_agencies ORDER BY kind, name') as $x) $ag[] = ['id' => (int) $x->id, 'code' => $x->code, 'name' => $x->name, 'short_name' => $x->short_name, 'kind' => $x->kind, 'address' => $x->address, 'phone' => $x->phone, 'email' => $x->email, 'is_active' => (bool) $x->is_active];
        $tc = []; foreach ($this->sel("SELECT id, code, full_name, position FROM sm_teachers WHERE status NOT IN ('retired','resigned','inactive','left') ORDER BY full_name") as $x) $tc[] = ['id' => (int) $x->id, 'code' => $x->code, 'name' => $x->full_name, 'position' => $x->position];
        $dp = []; foreach ($this->sel('SELECT id, code, name FROM cat_departments WHERE is_active = 1 ORDER BY sort_order, name') as $x) $dp[] = ['id' => (int) $x->id, 'code' => $x->code, 'name' => $x->name];
        $yr = (int) (DB::table('sm_school_years')->where('is_current', 1)->value('id') ?: 0);
        $hr = []; foreach ($this->sel('SELECT c.id, c.name, t.id tid, t.full_name FROM sm_classes c JOIN sm_teachers t ON t.id = c.homeroom_teacher_id WHERE c.school_year_id = ? ORDER BY c.grade, c.name', [$yr]) as $x) $hr[] = ['class_id' => (int) $x->id, 'class' => $x->name, 'teacher_id' => (int) $x->tid, 'teacher' => $x->full_name];
        $years = array_map(fn ($x) => (int) $x->year, $this->sel('SELECT DISTINCT year FROM dc_documents ORDER BY year DESC')); $cy = (int) Carbon::now(self::TZ)->format('Y'); if (!in_array($cy, $years, true)) array_unshift($years, $cy);
        $set = []; foreach ($this->sel('SELECT k, v FROM dc_settings') as $x) $set[$x->k] = $x->v;
        $tpl = []; foreach ($this->sel('SELECT id, code, name, direction, category_code, title_tpl, body_tpl, is_active FROM dc_templates ORDER BY id') as $x) $tpl[] = ['id' => (int) $x->id, 'code' => $x->code, 'name' => $x->name, 'direction' => $x->direction, 'category_code' => $x->category_code, 'title_tpl' => $x->title_tpl, 'body_tpl' => $x->body_tpl, 'is_active' => (bool) $x->is_active];
        return response()->json(['dirs' => self::DIRS, 'status' => self::STATUS, 'categories' => $this->cats(), 'agencies' => $ag, 'teachers' => $tc, 'departments' => $dp, 'homeroom' => $hr, 'years' => $years, 'year' => $cy, 'settings' => $set, 'templates' => $tpl,
            'me' => ['name' => $name, 'role' => $role, 'title' => $this->title($role), 'can_sign' => $sign, 'teacher_id' => $tid], 'today' => $this->today()]);
    }

    /* ================= TỔNG QUAN ================= */
    public function overview(Request $r)
    {
        [$st, $name, $sign, $tid] = $this->who($r); $y = (int) $r->input('year', (int) Carbon::now(self::TZ)->format('Y')); $today = $this->today(); $warn = (int) $this->setting('warn_days', '2');
        $oi = "'received','assigned','processing'"; $oo = "'draft','pending','approved'";
        $k = $this->one("SELECT COALESCE(SUM(direction = 'in'), 0) in_total, COALESCE(SUM(direction = 'in' AND status IN ($oi)), 0) in_open,
                COALESCE(SUM(direction = 'in' AND status IN ($oi) AND deadline < ?), 0) in_overdue, COALESCE(SUM(direction = 'in' AND status IN ($oi) AND deadline BETWEEN ? AND DATE_ADD(?, INTERVAL ? DAY)), 0) in_soon,
                COALESCE(SUM(direction = 'in' AND status = 'received'), 0) in_new, COALESCE(SUM(direction = 'in' AND status = 'done'), 0) in_done,
                COALESCE(SUM(direction <> 'in'), 0) out_total, COALESCE(SUM(direction <> 'in' AND status = 'draft'), 0) out_draft, COALESCE(SUM(direction <> 'in' AND status = 'pending'), 0) out_pending,
                COALESCE(SUM(direction <> 'in' AND status = 'approved'), 0) out_approved, COALESCE(SUM(direction <> 'in' AND status IN ('issued','archived')), 0) out_issued,
                COALESCE(SUM(urgency <> 'normal' AND ((direction = 'in' AND status IN ($oi)) OR (direction <> 'in' AND status IN ($oo)))), 0) urgent_open,
                COALESCE(SUM(need_reply = 1 AND direction = 'in' AND status IN ($oi)), 0) need_reply, COALESCE(SUM(security = 'confidential'), 0) confidential, COALESCE(SUM(starred = 1), 0) starred
              FROM dc_documents WHERE year = ? AND status <> 'cancelled'", [$today, $today, $today, $warn, $y]);
        $month = $this->one("SELECT COALESCE(SUM(direction = 'in'),0) a, COALESCE(SUM(direction <> 'in'),0) b FROM dc_documents WHERE status <> 'cancelled' AND DATE_FORMAT(COALESCE(received_date, issued_date, doc_date), '%Y-%m') = ?", [substr($today, 0, 7)]);

        $series = []; for ($i = 11; $i >= 0; $i--) { $m = Carbon::parse($today)->startOfMonth()->subMonths($i)->format('Y-m'); $series[$m] = ['m' => $m, 'in' => 0, 'out' => 0]; }
        foreach ($this->sel("SELECT DATE_FORMAT(COALESCE(received_date, issued_date, doc_date), '%Y-%m') m, SUM(direction = 'in') a, SUM(direction <> 'in') b FROM dc_documents WHERE status <> 'cancelled' AND COALESCE(received_date, issued_date, doc_date) >= ? GROUP BY m", [array_key_first($series) . '-01']) as $x) if (isset($series[$x->m])) { $series[$x->m]['in'] = (int) $x->a; $series[$x->m]['out'] = (int) $x->b; }

        $cats = array_map(fn ($x) => ['name' => $x->name, 'color' => $x->color, 'n' => (int) $x->n], $this->sel("SELECT c.name, c.color, COUNT(*) n FROM dc_documents d JOIN dc_categories c ON c.id = d.category_id WHERE d.year = ? AND d.status <> 'cancelled' GROUP BY c.id, c.name, c.color ORDER BY n DESC", [$y]));
        $agencies = array_map(fn ($x) => ['name' => $x->name, 'n' => (int) $x->n], $this->sel("SELECT COALESCE(a.short_name, d.agency_name, 'Khác') name, COUNT(*) n FROM dc_documents d LEFT JOIN dc_agencies a ON a.id = d.agency_id WHERE d.year = ? AND d.direction = 'in' AND d.status <> 'cancelled' GROUP BY 1 ORDER BY n DESC LIMIT 6", [$y]));

        $list = fn (string $w, string $order, int $n = 6, array $p = []) => array_map(fn ($x) => $this->row($x), $this->sel(self::SELECT . " WHERE $w ORDER BY $order LIMIT $n", $p));
        $overdue = $list("d.direction = 'in' AND d.status IN ($oi) AND d.deadline < ?", 'd.deadline', 6, [$today]);
        $approve = $list("d.direction <> 'in' AND d.status = 'pending'", "FIELD(d.urgency,'flash','urgent','normal'), d.updated_at", 6);
        $recent = $list("d.status <> 'cancelled'", 'd.id DESC', 8);
        $unassigned = $list("d.direction = 'in' AND d.status = 'received'", "FIELD(d.urgency,'flash','urgent','normal'), d.deadline IS NULL, d.deadline", 6);

        $work = array_map(fn ($x) => ['teacher_id' => (int) $x->teacher_id, 'name' => $x->assignee_name, 'open' => (int) $x->open, 'done' => (int) $x->done],
            $this->sel("SELECT a.teacher_id, a.assignee_name, SUM(a.status IN ('pending','accepted')) open, SUM(a.status = 'done') done FROM dc_assignments a JOIN dc_documents d ON d.id = a.document_id WHERE a.teacher_id IS NOT NULL AND d.year = ? AND d.status <> 'cancelled' GROUP BY a.teacher_id, a.assignee_name ORDER BY open DESC, done DESC LIMIT 6", [$y]));
        $reads = array_map(fn ($x) => ['id' => (int) $x->id, 'symbol' => $x->symbol, 'title' => $x->title, 'n' => (int) $x->n, 'read' => (int) $x->rd, 'ack' => (int) $x->ak, 'issued_at' => $this->iso($x->issued_at)],
            $this->sel("SELECT d.id, d.symbol, d.title, d.issued_at, COUNT(r.id) n, SUM(r.read_at IS NOT NULL) rd, SUM(r.ack_at IS NOT NULL) ak FROM dc_documents d JOIN dc_recipients r ON r.document_id = d.id WHERE d.status = 'issued' GROUP BY d.id, d.symbol, d.title, d.issued_at HAVING ak < n ORDER BY d.issued_at DESC LIMIT 5"));
        $mine = ['assignments' => (int) ($tid > 0 ? ($this->one("SELECT COUNT(*) n FROM dc_assignments a JOIN dc_documents d ON d.id = a.document_id WHERE a.teacher_id = ? AND a.status IN ('pending','accepted') AND d.status <> 'cancelled'", [$tid])->n ?? 0) : 0), 'approve' => $sign ? (int) ($k->out_pending ?? 0) : 0];

        $alerts = [];
        $add = function (string $key, string $lv, string $t, string $tx, string $tab, array $f = []) use (&$alerts) { $alerts[] = ['key' => $key, 'level' => $lv, 'title' => $t, 'text' => $tx, 'tab' => $tab, 'filter' => $f]; };
        if ((int) $k->in_overdue > 0) $add('overdue', 'danger', 'Công văn đến quá hạn xử lý', $k->in_overdue . ' văn bản đã quá hạn xử lý – cần đôn đốc người được phân công.', 'den', ['overdue' => '1']);
        if ((int) $k->in_soon > 0) $add('soon', 'warn', 'Sắp đến hạn xử lý', $k->in_soon . " văn bản đến hạn trong $warn ngày tới.", 'den', ['status' => 'open']);
        if ((int) $k->in_new > 0) $add('new', 'info', 'Văn bản đến chưa phân công', $k->in_new . ' văn bản mới tiếp nhận, chưa chuyển cho ai xử lý.', 'den', ['status' => 'received']);
        if ((int) $k->out_pending > 0) $add('pending', $sign ? 'warn' : 'info', 'Văn bản chờ ký duyệt', $k->out_pending . ' văn bản đang chờ Hiệu trưởng / Phó hiệu trưởng ký duyệt.', 'xuly', []);
        if ((int) $k->out_approved > 0) $add('approved', 'info', 'Văn bản đã duyệt, chưa phát hành', $k->out_approved . ' văn bản cần cấp số và phát hành.', 'xuly', []);
        if ((int) $k->urgent_open > 0) $add('urgent', 'danger', 'Văn bản hỏa tốc / khẩn đang mở', $k->urgent_open . ' văn bản khẩn cần ưu tiên.', 'den', ['urgency' => 'urgent']);
        if ((int) $k->need_reply > 0) $add('reply', 'warn', 'Văn bản đến cần trả lời', $k->need_reply . ' văn bản yêu cầu có văn bản phản hồi.', 'den', ['need_reply' => '1']);
        $order = ['danger' => 0, 'warn' => 1, 'info' => 2]; usort($alerts, fn ($a, $b) => $order[$a['level']] <=> $order[$b['level']]);

        return response()->json(['year' => $y, 'today' => $today, 'kpi' => array_map('intval', (array) $k) + ['month_in' => (int) $month->a, 'month_out' => (int) $month->b], 'series' => array_values($series), 'categories' => $cats, 'agencies' => $agencies,
            'overdue' => $overdue, 'approve' => $approve, 'unassigned' => $unassigned, 'recent' => $recent, 'workload' => $work, 'reads' => $reads, 'mine' => $mine, 'alerts' => $alerts]);
    }

    /* ================= DANH SÁCH ================= */
    public function index(Request $r)
    {
        $this->who($r); $w = []; $p = []; $today = $this->today();
        $y = (int) $r->input('year', 0); if ($y > 0) { $w[] = 'd.year = ?'; $p[] = $y; }
        $dir = (string) $r->input('direction', ''); if ($dir === 'out') { $w[] = "d.direction IN ('out','internal')"; } elseif (isset(self::DIRS[$dir])) { $w[] = 'd.direction = ?'; $p[] = $dir; }
        $s = (string) $r->input('status', '');
        if ($s === 'open') $w[] = "((d.direction = 'in' AND d.status IN ('received','assigned','processing')) OR (d.direction <> 'in' AND d.status IN ('draft','pending','approved')))";
        elseif ($s === 'closed') $w[] = "d.status IN ('done','issued','archived','recalled','cancelled')";
        elseif (isset(self::STATUS[$s])) { $w[] = 'd.status = ?'; $p[] = $s; }
        elseif ($r->input('with_cancelled') != 1) $w[] = "d.status <> 'cancelled'";
        if ((int) $r->input('category_id', 0) > 0) { $w[] = 'd.category_id = ?'; $p[] = (int) $r->input('category_id'); }
        if ((int) $r->input('agency_id', 0) > 0) { $w[] = 'd.agency_id = ?'; $p[] = (int) $r->input('agency_id'); }
        if (in_array((string) $r->input('urgency', ''), ['normal', 'urgent', 'flash'], true)) { $u = (string) $r->input('urgency'); $w[] = $u === 'urgent' ? "d.urgency IN ('urgent','flash')" : 'd.urgency = ?'; if ($u !== 'urgent') $p[] = $u; }
        if (($q = trim((string) $r->input('q', ''))) !== '') { $w[] = '(d.title LIKE ? OR d.symbol LIKE ? OR d.agency_name LIKE ? OR d.tags LIKE ? OR d.drafter_name LIKE ?)'; $l = $this->like($q); array_push($p, $l, $l, $l, $l, $l); }
        if ($r->input('from')) { $w[] = 'COALESCE(d.received_date, d.issued_date, d.doc_date) >= ?'; $p[] = $this->validDate($r->input('from'), 'Từ ngày'); }
        if ($r->input('to')) { $w[] = 'COALESCE(d.received_date, d.issued_date, d.doc_date) <= ?'; $p[] = $this->validDate($r->input('to'), 'Đến ngày'); }
        if ($r->input('overdue') == 1) { $w[] = "d.deadline < ? AND ((d.direction = 'in' AND d.status IN ('received','assigned','processing')) OR (d.direction <> 'in' AND d.status IN ('draft','pending','approved')))"; $p[] = $today; }
        if ($r->input('need_reply') == 1) $w[] = "d.need_reply = 1 AND d.direction = 'in' AND d.status IN ('received','assigned','processing')";
        if ($r->input('starred') == 1) $w[] = 'd.starred = 1';
        if ($r->input('confidential') == 1) $w[] = "d.security = 'confidential'";
        $where = $w ? 'WHERE ' . implode(' AND ', $w) : '';
        $sort = ['new' => 'COALESCE(d.received_date, d.issued_date, d.doc_date) DESC, d.id DESC', 'deadline' => 'd.deadline IS NULL, d.deadline ASC, d.id DESC', 'number' => 'd.number IS NULL, d.number DESC, d.id DESC', 'urgency' => "FIELD(d.urgency,'flash','urgent','normal'), d.id DESC", 'updated' => 'd.updated_at DESC'][(string) $r->input('sort', 'new')] ?? 'd.id DESC';
        $per = max(5, min(100, (int) $r->input('per', 20))); $page = max(1, (int) $r->input('page', 1)); $off = ($page - 1) * $per;
        $total = (int) ($this->one("SELECT COUNT(*) n FROM dc_documents d $where", $p)->n ?? 0);
        $rows = array_map(fn ($x) => $this->row($x), $this->sel(self::SELECT . " $where ORDER BY $sort LIMIT $per OFFSET $off", $p));
        return response()->json(['data' => $rows, 'meta' => ['total' => $total, 'page' => $page, 'per' => $per, 'pages' => max(1, (int) ceil($total / $per))]]);
    }

    /** Hàng đợi "Cần xử lý": các nhóm việc theo vai trò */
    public function queue(Request $r)
    {
        [$st, $name, $sign, $tid] = $this->who($r); $today = $this->today(); $f = fn (string $w, string $o, array $p = []) => array_map(fn ($x) => $this->row($x), $this->sel(self::SELECT . " WHERE $w ORDER BY $o LIMIT 50", $p));
        $mineAs = $tid > 0 ? array_map(fn ($x) => $this->row($x) + ['as_id' => (int) $x->as_id, 'as_status' => $x->as_status, 'as_role' => $x->as_role, 'as_due' => $x->as_due, 'as_instruction' => $x->as_instruction],
            $this->sel("SELECT d.*, c.name cat_name, c.color cat_color, a.id as_id, a.status as_status, a.role as_role, a.due_date as_due, a.instruction as_instruction, 0 n_as, 0 n_as_done, 0 n_rc, 0 n_rc_read, 0 n_rc_ack, 0 n_files
                FROM dc_assignments a JOIN dc_documents d ON d.id = a.document_id LEFT JOIN dc_categories c ON c.id = d.category_id WHERE a.teacher_id = ? AND a.status IN ('pending','accepted') AND d.status <> 'cancelled' ORDER BY a.due_date IS NULL, a.due_date", [$tid])) : [];
        return response()->json(['sign' => $sign,
            'approve' => $f("d.direction <> 'in' AND d.status = 'pending'", "FIELD(d.urgency,'flash','urgent','normal'), d.updated_at"),
            'issue' => $f("d.direction <> 'in' AND d.status = 'approved'", 'd.updated_at'),
            'assign' => $f("d.direction = 'in' AND d.status = 'received'", "FIELD(d.urgency,'flash','urgent','normal'), d.deadline IS NULL, d.deadline"),
            'overdue' => $f("d.direction = 'in' AND d.status IN ('received','assigned','processing') AND d.deadline < ?", 'd.deadline', [$today]),
            'finish' => $f("d.direction = 'in' AND d.status = 'processing' AND NOT EXISTS (SELECT 1 FROM dc_assignments a WHERE a.document_id = d.id AND a.status IN ('pending','accepted'))", 'd.updated_at'),
            'drafts' => $f("d.direction <> 'in' AND d.status IN ('draft','rejected') AND (d.drafter_id = ? OR ? = 0)", 'd.updated_at DESC', [(int) ($st->id ?? 0), (int) ($st->id ?? 0)]),
            'mine' => $mineAs]);
    }

    /* ================= CHI TIẾT ================= */
    public function show(Request $r, $id)
    {
        $this->who($r); $id = (int) $id; $x = $this->one(self::SELECT . ' WHERE d.id = ?', [$id]); abort_if(!$x, 404, 'Không tìm thấy văn bản.');
        $d = $this->row($x) + ['content' => $x->content, 'signer_name' => $x->signer_name, 'dept_id' => $x->dept_id ? (int) $x->dept_id : null, 'reply_to_id' => $x->reply_to_id ? (int) $x->reply_to_id : null, 'pages' => $x->pages, 'note' => $x->note, 'audience' => $x->audience ? json_decode($x->audience, true) : null,
            'completed_at' => $this->iso($x->completed_at), 'issued_at' => $this->iso($x->issued_at), 'created_by' => $x->created_by, 'book' => $x->book_id ? ($this->one('SELECT name FROM dc_books WHERE id = ?', [$x->book_id])->name ?? null) : null];
        $as = array_map(fn ($a) => ['id' => (int) $a->id, 'kind' => $a->kind, 'teacher_id' => $a->teacher_id ? (int) $a->teacher_id : null, 'dept_id' => $a->dept_id ? (int) $a->dept_id : null, 'name' => $a->assignee_name, 'role' => $a->role, 'instruction' => $a->instruction, 'due_date' => $a->due_date,
            'status' => $a->status, 'result_note' => $a->result_note, 'assigned_by' => $a->assigned_by, 'assigned_at' => $this->iso($a->assigned_at), 'accepted_at' => $this->iso($a->accepted_at), 'done_at' => $this->iso($a->done_at),
            'late' => $a->due_date && (($a->status === 'done' && $a->done_at && $this->lcd($a->done_at) > $a->due_date) || (in_array($a->status, ['pending', 'accepted'], true) && $a->due_date < $this->today()))],
            $this->sel("SELECT * FROM dc_assignments WHERE document_id = ? ORDER BY FIELD(role,'main','support','info'), id", [$id]));
        $rc = array_map(fn ($a) => ['id' => (int) $a->id, 'teacher_id' => (int) $a->teacher_id, 'name' => $a->full_name, 'code' => $a->code, 'label' => $a->label, 'delivered_at' => $this->iso($a->delivered_at), 'read_at' => $this->iso($a->read_at), 'ack_at' => $this->iso($a->ack_at), 'ack_by' => $a->ack_by],
            $this->sel('SELECT r.*, t.full_name, t.code FROM dc_recipients r JOIN sm_teachers t ON t.id = r.teacher_id WHERE r.document_id = ? ORDER BY r.ack_at IS NULL DESC, r.read_at IS NULL DESC, t.full_name', [$id]));
        $fl = array_map(fn ($f) => ['id' => (int) $f->id, 'name' => $f->file_name, 'size' => (int) $f->size, 'mime' => $f->mime, 'uploaded_by' => $f->uploaded_by, 'uploaded_at' => $this->iso($f->uploaded_at)], $this->sel('SELECT * FROM dc_files WHERE document_id = ? ORDER BY id', [$id]));
        $ev = array_map(fn ($e) => ['id' => (int) $e->id, 'action' => $e->action, 'from' => $e->from_status, 'to' => $e->to_status, 'actor' => $e->actor, 'note' => $e->note, 'at' => $this->iso($e->created_at)], $this->sel('SELECT * FROM dc_events WHERE document_id = ? ORDER BY id DESC', [$id]));
        $rel = array_map(fn ($e) => ['id' => (int) $e->id, 'direction' => $e->direction, 'symbol' => $e->symbol, 'title' => $e->title, 'status' => $e->status, 'status_label' => self::STATUS[$e->status] ?? $e->status],
            $this->sel('SELECT id, direction, symbol, title, status FROM dc_documents WHERE (reply_to_id = ? OR id = ?) AND id <> ? ORDER BY id', [$id, (int) ($x->reply_to_id ?? 0), $id]));
        return response()->json(['doc' => $d, 'assignments' => $as, 'recipients' => $rc, 'files' => $fl, 'events' => $ev, 'related' => $rel]);
    }
    private function lcd($utc): string { return Carbon::parse((string) $utc, 'UTC')->setTimezone(self::TZ)->toDateString(); }

    /* ================= TẠO / SỬA / XÓA ================= */
    private function input(Request $r, ?object $old = null): array
    {
        $dir = $old ? $old->direction : (string) $r->input('direction', ''); abort_if(!isset(self::DIRS[$dir]), 422, 'Hướng văn bản không hợp lệ.');
        $title = trim((string) $r->input('title', '')); abort_if($title === '' || mb_strlen($title) > 300, 422, 'Trích yếu không được để trống và tối đa 300 ký tự.');
        $cat = (int) $r->input('category_id', 0); abort_if($cat > 0 && !DB::table('dc_categories')->where('id', $cat)->exists(), 422, 'Loại văn bản không tồn tại.');
        $ag = (int) $r->input('agency_id', 0); $agn = trim((string) $r->input('agency_name', ''));
        if ($ag > 0) { $a = $this->one('SELECT name FROM dc_agencies WHERE id = ?', [$ag]); abort_if(!$a, 422, 'Cơ quan không tồn tại.'); if ($agn === '') $agn = $a->name; }
        abort_if($agn === '' && $dir !== 'internal', 422, $dir === 'in' ? 'Hãy chọn hoặc nhập cơ quan gửi.' : 'Hãy chọn hoặc nhập nơi nhận.');
        $docDate = $this->validDate($r->input('doc_date'), 'Ngày văn bản', true); abort_if($docDate > date('Y-m-d', strtotime($this->today() . ' +1 day')), 422, 'Ngày văn bản không được ở tương lai.');
        $recv = $dir === 'in' ? ($this->validDate($r->input('received_date'), 'Ngày đến') ?: $this->today()) : null;
        if ($recv) abort_if($recv < $docDate, 422, 'Ngày đến không được trước ngày văn bản.');
        $dl = $this->validDate($r->input('deadline'), 'Hạn xử lý'); if ($dl) abort_if($dl < ($recv ?: $docDate), 422, 'Hạn xử lý không được trước ngày ' . ($recv ? 'đến' : 'văn bản') . '.');
        $urg = (string) $r->input('urgency', 'normal'); abort_if(!in_array($urg, ['normal', 'urgent', 'flash'], true), 422, 'Mức khẩn không hợp lệ.');
        $sec = (string) $r->input('security', 'normal'); abort_if(!in_array($sec, ['normal', 'confidential'], true), 422, 'Mức mật không hợp lệ.');
        $symbol = trim((string) $r->input('symbol', '')); abort_if($dir === 'in' && $symbol === '', 422, 'Hãy nhập số, ký hiệu của văn bản đến.'); abort_if(mb_strlen($symbol) > 60, 422, 'Số ký hiệu tối đa 60 ký tự.');
        $dept = (int) $r->input('dept_id', 0); $deptName = null; if ($dept > 0) { $dd = $this->one('SELECT name FROM cat_departments WHERE id = ?', [$dept]); abort_if(!$dd, 422, 'Đơn vị không tồn tại.'); $deptName = $dd->name; }
        $reply = (int) $r->input('reply_to_id', 0); abort_if($reply > 0 && !DB::table('dc_documents')->where('id', $reply)->exists(), 422, 'Văn bản được trả lời không tồn tại.');
        $aud = $r->input('audience'); $audience = null;
        if ($dir !== 'in' && is_array($aud)) {
            $clean = []; if (!empty($aud['all'])) $clean['all'] = true; if (!empty($aud['homeroom'])) $clean['homeroom'] = true;
            if (!empty($aud['teachers']) && is_array($aud['teachers'])) { $ids = array_values(array_unique(array_filter(array_map('intval', $aud['teachers'])))); abort_if(count($ids) > 300, 422, 'Chọn tối đa 300 giáo viên.'); if ($ids) $clean['teachers'] = $ids; }
            $audience = $clean ? json_encode($clean) : null;
        }
        return ['direction' => $dir, 'title' => $title, 'content' => ($c = trim((string) $r->input('content', ''))) !== '' ? mb_substr($c, 0, 60000) : null, 'category_id' => $cat ?: null, 'agency_id' => $ag ?: null, 'agency_name' => $agn !== '' ? mb_substr($agn, 0, 160) : null,
            'doc_date' => $docDate, 'received_date' => $recv, 'deadline' => $dl, 'urgency' => $urg, 'security' => $sec, 'symbol' => $symbol !== '' ? $symbol : null, 'dept_id' => $dept ?: null, 'dept_name' => $deptName,
            'reply_to_id' => $reply ?: null, 'need_reply' => $r->input('need_reply') ? 1 : 0, 'pages' => (int) $r->input('pages', 0) ?: null, 'audience' => $audience, 'tags' => ($t = trim((string) $r->input('tags', ''))) !== '' ? mb_substr($t, 0, 200) : null,
            'note' => ($n = trim((string) $r->input('note', ''))) !== '' ? mb_substr($n, 0, 500) : null];
    }

    public function store(Request $r)
    {
        [$st, $name, $sign, $tid, $role] = $this->who($r); $d = $this->input($r); $dir = $d['direction']; $now = $this->utc();
        if ($dir === 'in') {
            $dup = $this->one("SELECT id, number FROM dc_documents WHERE direction = 'in' AND symbol = ? AND COALESCE(agency_name, '') = ? AND status <> 'cancelled' AND year = ?", [$d['symbol'], (string) $d['agency_name'], (int) substr((string) $d['received_date'], 0, 4)]);
            if ($dup) abort(422, 'Văn bản này đã vào sổ (số đến ' . $dup->number . '). Không nhập trùng số, ký hiệu của cùng một cơ quan.');
        }
        $id = DB::transaction(function () use ($d, $dir, $st, $name, $now) {
            $row = $d + ['year' => (int) substr((string) ($dir === 'in' ? $d['received_date'] : $this->today()), 0, 4), 'status' => $dir === 'in' ? 'received' : 'draft', 'drafter_id' => (int) ($st->id ?? 0) ?: null, 'drafter_name' => $name,
                'created_by' => mb_substr((string) ($st->username ?? $name), 0, 60), 'created_at' => $now, 'updated_at' => $now];
            if ($dir === 'in') { [$book, $no] = $this->nextNo('in', $row['year']); $row['book_id'] = $book; $row['number'] = $no; }
            $id = (int) DB::table('dc_documents')->insertGetId($row);
            $this->ev($id, 'create', null, $row['status'], $name, $dir === 'in' ? 'Vào sổ công văn đến số ' . $row['number'] : 'Tạo văn bản mới');
            return $id;
        });
        return response()->json(['id' => $id], 201);
    }

    public function update(Request $r, $id)
    {
        [$st, $name] = $this->who($r); $id = (int) $id; $old = $this->doc($id);
        $editable = $old->direction === 'in' ? self::OPEN_IN : ['draft', 'rejected']; abort_if(!in_array($old->status, $editable, true), 409, 'Văn bản ở trạng thái "' . (self::STATUS[$old->status] ?? $old->status) . '" nên không sửa được nội dung.');
        $d = $this->input($r, $old); unset($d['direction']);
        if ($old->direction === 'in') { $dup = $this->one("SELECT id, number FROM dc_documents WHERE direction = 'in' AND symbol = ? AND COALESCE(agency_name, '') = ? AND status <> 'cancelled' AND year = ? AND id <> ?", [$d['symbol'], (string) $d['agency_name'], (int) $old->year, $id]); if ($dup) abort(422, 'Đã có văn bản khác cùng số, ký hiệu và cơ quan (số đến ' . $dup->number . ').'); }
        $d['updated_at'] = $this->utc(); DB::table('dc_documents')->where('id', $id)->update($d); $this->ev($id, 'edit', $old->status, $old->status, $name, 'Cập nhật thông tin văn bản');
        return response()->json(['ok' => true]);
    }

    public function destroy(Request $r, $id)
    {
        [$st, $name] = $this->who($r); $id = (int) $id; $d = $this->doc($id);
        $ok = in_array($d->status, ['draft', 'cancelled'], true) || ($d->direction === 'in' && $d->status === 'received' && !DB::table('dc_assignments')->where('document_id', $id)->exists());
        abort_if(!$ok, 409, 'Chỉ xóa được văn bản đang soạn thảo, đã hủy hoặc văn bản đến chưa phân công. Văn bản khác hãy dùng chức năng Hủy / Thu hồi để còn lưu vết.');
        DB::transaction(function () use ($id) {
            foreach ($this->sel('SELECT stored_path FROM dc_files WHERE document_id = ?', [$id]) as $f) { try { Storage::disk('local')->delete($f->stored_path); } catch (\Throwable $e) { /* bỏ qua */ } }
            foreach (['dc_files', 'dc_assignments', 'dc_recipients', 'dc_events'] as $t) DB::table($t)->where('document_id', $id)->delete();
            DB::statement('UPDATE dc_documents SET reply_to_id = NULL WHERE reply_to_id = ?', [$id]); DB::table('dc_documents')->where('id', $id)->delete();
        });
        return response()->json(['ok' => true]);
    }

    public function star(Request $r, $id) { $this->who($r); $id = (int) $id; $d = $this->doc($id); DB::table('dc_documents')->where('id', $id)->update(['starred' => $d->starred ? 0 : 1]); return response()->json(['starred' => !$d->starred]); }

    /* ================= CHUYỂN TRẠNG THÁI ================= */
    public function action(Request $r, $id)
    {
        [$st, $name, $sign, $tid, $role] = $this->who($r); $id = (int) $id; $a = (string) $r->input('action', ''); $note = trim((string) $r->input('note', '')); $d = $this->doc($id); $dir = $d->direction; $out = $dir !== 'in';
        $map = [ // action => [hướng, từ các trạng thái, sang, cần quyền ký, bắt buộc ghi chú]
            'submit' => ['out', ['draft'], 'pending', false, false], 'approve' => ['out', ['pending'], 'approved', true, false], 'reject' => ['out', ['pending'], 'rejected', true, true], 'reopen_out' => ['out', ['rejected'], 'draft', false, false],
            'issue' => ['out', ['approved'], 'issued', false, false], 'recall' => ['out', ['issued'], 'recalled', true, true], 'cancel_out' => ['out', ['draft', 'pending', 'approved', 'rejected'], 'cancelled', false, true], 'archive_out' => ['out', ['issued'], 'archived', false, false],
            'complete' => ['in', ['assigned', 'processing'], 'done', false, false], 'archive_in' => ['in', ['done'], 'archived', false, false], 'reopen_in' => ['in', ['done', 'archived'], 'processing', false, true], 'cancel_in' => ['in', ['received'], 'cancelled', false, true],
        ];
        $alias = ['reopen' => $out ? 'reopen_out' : 'reopen_in', 'cancel' => $out ? 'cancel_out' : 'cancel_in', 'archive' => $out ? 'archive_out' : 'archive_in']; $a = $alias[$a] ?? $a;
        abort_if(!isset($map[$a]), 422, 'Thao tác không hợp lệ.'); [$need, $from, $to, $signOnly, $mustNote] = $map[$a];
        abort_if(($need === 'out') !== $out, 409, 'Thao tác này không áp dụng cho ' . ($out ? 'văn bản đi / nội bộ.' : 'văn bản đến.'));
        abort_if($signOnly && !$sign, 403, 'Chỉ Hiệu trưởng / Phó hiệu trưởng mới được thực hiện thao tác này.');
        abort_if($mustNote && mb_strlen($note) < 5, 422, 'Hãy nhập lý do (ít nhất 5 ký tự).');
        if ($a === 'approve' && !$this->setting('allow_self_approve', '1') && $d->drafter_name === $name) abort(403, 'Người soạn thảo không được tự duyệt văn bản của mình (theo cài đặt).');
        abort_if($a === 'submit' && trim((string) $d->content) === '' && !DB::table('dc_files')->where('document_id', $id)->exists(), 422, 'Hãy nhập nội dung hoặc đính kèm tệp trước khi trình ký.');
        abort_if($a === 'issue' && ($d->security === 'confidential' && !$sign), 403, 'Văn bản mật chỉ Hiệu trưởng / Phó hiệu trưởng mới được phát hành.');
        $now = $this->utc(); $set = ['status' => $to, 'updated_at' => $now]; $extra = [];
        if ($a === 'approve') { $set['signer_name'] = $name; $set['signer_title'] = $this->title($role); }
        if (in_array($a, ['complete'], true)) $set['completed_at'] = $now; if (in_array($a, ['archive_in', 'archive_out'], true)) $set['archived_at'] = $now; if ($a === 'reopen_in') { $set['completed_at'] = null; $set['archived_at'] = null; } if ($a === 'reopen_out') $set['signer_name'] = null;
        $res = DB::transaction(function () use ($id, $a, $from, $to, $set, $d, $name, $note) {
            if ($a === 'issue') {
                $today = $this->today(); $yr = (int) substr($today, 0, 4);
                if ($d->number === null || (int) $d->year !== $yr) { [$book, $no] = $this->nextNo($d->direction, $yr); $set['book_id'] = $book; $set['number'] = $no; $set['year'] = $yr;
                    $cat = $d->category_id ? $this->one('SELECT symbol FROM dc_categories WHERE id = ?', [$d->category_id]) : null; $set['symbol'] = $no . '/' . ($cat->symbol ?? 'VB') . '-' . $this->setting('org_symbol', 'NSL'); }
                $set['issued_date'] = $today; $set['issued_at'] = $set['updated_at'];
            }
            $n = DB::table('dc_documents')->where('id', $id)->whereIn('status', $from)->update($set); abort_if($n === 0, 409, 'Văn bản vừa được người khác xử lý. Hãy tải lại trang.');
            $this->ev($id, $a === 'reopen_in' || $a === 'reopen_out' ? 'reopen' : (str_starts_with($a, 'cancel') ? 'cancel' : (str_starts_with($a, 'archive') ? 'archive' : $a)), $d->status, $to, $name, $note ?: null);
            return $set;
        });
        $sent = 0;
        if ($a === 'issue' && $this->setting('notify_on_issue', '1') === '1') $sent = $this->distribute($id, $name);
        if ($a === 'recall') { foreach ($this->sel('SELECT teacher_id FROM dc_recipients WHERE document_id = ?', [$id]) as $x) $this->notify((int) $x->teacher_id, 'Văn bản đã bị thu hồi', ($d->symbol ?: 'Văn bản') . ' – ' . $d->title . '. Lý do: ' . $note, 'high'); }
        return response()->json(['ok' => true, 'status' => $to, 'symbol' => $res['symbol'] ?? $d->symbol, 'number' => $res['number'] ?? $d->number, 'sent' => $sent]);
    }

    /* ================= GỬI NỘI BỘ – NGƯỜI NHẬN ================= */
    private function audienceIds(?string $aud): array
    {
        $a = $aud ? json_decode($aud, true) : null; if (!is_array($a)) return [];
        $ids = [];
        if (!empty($a['all'])) foreach ($this->sel("SELECT id FROM sm_teachers WHERE status NOT IN ('retired','resigned','inactive','left')") as $x) $ids[(int) $x->id] = 'all';
        if (!empty($a['homeroom'])) foreach ($this->sel('SELECT DISTINCT c.homeroom_teacher_id id FROM sm_classes c JOIN sm_school_years y ON y.id = c.school_year_id AND y.is_current = 1 WHERE c.homeroom_teacher_id IS NOT NULL') as $x) $ids[(int) $x->id] = $ids[(int) $x->id] ?? 'homeroom';
        if (!empty($a['teachers'])) foreach ($a['teachers'] as $t) { $t = (int) $t; if ($t > 0 && DB::table('sm_teachers')->where('id', $t)->exists()) $ids[$t] = $ids[$t] ?? 'teacher'; }
        return $ids;
    }

    /** Tạo danh sách người nhận + gửi thông báo cho giáo viên (chỉ những người chưa có) */
    private function distribute(int $id, string $actor): int
    {
        $d = $this->doc($id); $ids = $this->audienceIds($d->audience); $n = 0; $now = $this->utc();
        foreach ($ids as $tid => $label) {
            if ($this->one('SELECT 1 x FROM dc_recipients WHERE document_id = ? AND teacher_id = ?', [$id, $tid])) continue;
            DB::statement('INSERT IGNORE INTO dc_recipients (document_id, teacher_id, label, delivered_at) VALUES (?, ?, ?, ?)', [$id, $tid, $label, $now]);
            { $n++; $this->notify($tid, ($d->urgency !== 'normal' ? '[KHẨN] ' : '') . 'Công văn mới: ' . $d->title, ($d->symbol ?: '') . ' – gửi từ Ban giám hiệu. Vui lòng đọc và xác nhận.', $this->prio($d->urgency)); }
        }
        if ($n > 0) $this->ev($id, 'distribute', null, null, $actor, "Gửi $n giáo viên");
        return $n;
    }

    public function recipients(Request $r, $id)
    {
        [$st, $name] = $this->who($r); $id = (int) $id; $d = $this->doc($id); abort_if($d->direction === 'in', 409, 'Văn bản đến không có danh sách người nhận nội bộ.'); abort_if(!in_array($d->status, ['draft', 'pending', 'approved', 'rejected', 'issued'], true), 409, 'Văn bản ở trạng thái này không đổi được người nhận.');
        $tmp = new Request; $in = ['direction' => $d->direction, 'title' => $d->title, 'doc_date' => $d->doc_date, 'agency_name' => $d->agency_name ?: 'Nội bộ', 'audience' => $r->input('audience')];
        $tmp->replace($in); $aud = $this->input($tmp, $d)['audience'];
        DB::table('dc_documents')->where('id', $id)->update(['audience' => $aud, 'updated_at' => $this->utc()]); $this->ev($id, 'audience', $d->status, $d->status, $name, 'Cập nhật đối tượng nhận');
        $sent = $d->status === 'issued' ? $this->distribute($id, $name) : 0;
        return response()->json(['ok' => true, 'sent' => $sent, 'count' => count($this->audienceIds($aud))]);
    }

    /** Văn thư ghi nhận giáo viên đã đọc / đã xác nhận (giáo viên cũng có thể tự xác nhận ở cổng giáo viên) */
    public function ack(Request $r, $id)
    {
        [$st, $name] = $this->who($r); $id = (int) $id; $d = $this->doc($id); $kind = (string) $r->input('kind', 'ack'); abort_if(!in_array($kind, ['read', 'ack'], true), 422, 'Thao tác không hợp lệ.');
        $ids = $r->input('all') ? array_map(fn ($x) => (int) $x->teacher_id, $this->sel('SELECT teacher_id FROM dc_recipients WHERE document_id = ?', [$id])) : array_values(array_unique(array_filter(array_map('intval', (array) $r->input('teacher_ids', [])))));
        abort_if(!$ids, 422, 'Chưa chọn giáo viên nào.'); $now = $this->utc(); $n = 0;
        foreach ($ids as $t) {
            if ($kind === 'read') { DB::statement('UPDATE dc_recipients SET read_at = COALESCE(read_at, ?) WHERE document_id = ? AND teacher_id = ?', [$now, $id, $t]); $n++; }
            else { DB::statement('UPDATE dc_recipients SET read_at = COALESCE(read_at, ?), ack_at = COALESCE(ack_at, ?), ack_by = COALESCE(ack_by, ?) WHERE document_id = ? AND teacher_id = ?', [$now, $now, $name, $id, $t]); $n++; }
        }
        $this->ev($id, 'ack', $d->status, $d->status, $name, ($kind === 'ack' ? 'Ghi nhận đã xác nhận ' : 'Ghi nhận đã xem ') . $n . ' giáo viên');
        return response()->json(['ok' => true, 'n' => $n]);
    }

    public function remind(Request $r, $id)
    {
        [$st, $name] = $this->who($r); $id = (int) $id; $d = $this->doc($id); abort_if($d->status !== 'issued', 409, 'Chỉ nhắc được với văn bản đã phát hành.'); $n = 0;
        foreach ($this->sel('SELECT teacher_id FROM dc_recipients WHERE document_id = ? AND ack_at IS NULL', [$id]) as $x) { $this->notify((int) $x->teacher_id, 'Nhắc: chưa xác nhận công văn', ($d->symbol ?: '') . ' – ' . $d->title, 'high'); $n++; }
        abort_if($n === 0, 409, 'Tất cả người nhận đã xác nhận.'); $this->ev($id, 'remind', $d->status, $d->status, $name, "Nhắc $n giáo viên chưa xác nhận");
        return response()->json(['ok' => true, 'n' => $n]);
    }

    /* ================= PHÂN CÔNG XỬ LÝ (văn bản đến) ================= */
    public function assign(Request $r, $id)
    {
        [$st, $name] = $this->who($r); $id = (int) $id; $d = $this->doc($id); abort_if($d->direction !== 'in', 409, 'Chỉ phân công xử lý với văn bản đến.'); abort_if(!in_array($d->status, self::OPEN_IN, true), 409, 'Văn bản đã ở trạng thái "' . self::STATUS[$d->status] . '" nên không phân công thêm được.');
        $items = $r->input('items', []); abort_if(!is_array($items) || count($items) < 1 || count($items) > 30, 422, 'Hãy chọn từ 1 đến 30 người / đơn vị xử lý.');
        $rows = []; $seen = []; $mains = 0;
        foreach ($items as $i => $it) {
            $kind = (string) ($it['kind'] ?? 'teacher'); abort_if(!in_array($kind, ['teacher', 'dept'], true), 422, 'Loại người xử lý không hợp lệ.'); $role = (string) ($it['role'] ?? 'main'); abort_if(!in_array($role, ['main', 'support', 'info'], true), 422, 'Vai trò xử lý không hợp lệ.');
            $due = $this->validDate($it['due_date'] ?? null, 'Hạn xử lý'); if ($due) abort_if($due < ($d->received_date ?: $d->doc_date), 422, 'Hạn xử lý của người được giao không được trước ngày đến.');
            $ins = mb_substr(trim((string) ($it['instruction'] ?? '')), 0, 500) ?: null; $key = $kind . ':' . ($kind === 'teacher' ? (int) ($it['teacher_id'] ?? 0) : (int) ($it['dept_id'] ?? 0)); abort_if(isset($seen[$key]), 422, 'Một người / đơn vị bị chọn trùng.'); $seen[$key] = 1;
            if ($kind === 'teacher') { $t = $this->one('SELECT id, full_name FROM sm_teachers WHERE id = ?', [(int) ($it['teacher_id'] ?? 0)]); abort_if(!$t, 422, 'Giáo viên được giao không tồn tại.'); $rows[] = ['kind' => 'teacher', 'teacher_id' => (int) $t->id, 'dept_id' => null, 'assignee_name' => $t->full_name, 'role' => $role, 'instruction' => $ins, 'due_date' => $due]; }
            else { $t = $this->one('SELECT id, name FROM cat_departments WHERE id = ?', [(int) ($it['dept_id'] ?? 0)]); abort_if(!$t, 422, 'Đơn vị được giao không tồn tại.'); $rows[] = ['kind' => 'dept', 'teacher_id' => null, 'dept_id' => (int) $t->id, 'assignee_name' => $t->name, 'role' => $role, 'instruction' => $ins, 'due_date' => $due]; }
            if ($role === 'main') $mains++;
        }
        $exists = DB::table('dc_assignments')->where('document_id', $id)->where('role', 'main')->exists(); abort_if($mains === 0 && !$exists, 422, 'Phải có ít nhất một người / đơn vị xử lý chính.');
        $now = $this->utc(); $new = 0;
        DB::transaction(function () use ($rows, $id, $d, $name, $now, &$new) {
            foreach ($rows as $row) {
                $dup = DB::table('dc_assignments')->where('document_id', $id)->where('kind', $row['kind'])->where($row['kind'] === 'teacher' ? 'teacher_id' : 'dept_id', $row['kind'] === 'teacher' ? $row['teacher_id'] : $row['dept_id'])->first();
                if ($dup) { DB::table('dc_assignments')->where('id', $dup->id)->update(['role' => $row['role'], 'instruction' => $row['instruction'], 'due_date' => $row['due_date']] + (in_array($dup->status, ['returned'], true) ? ['status' => 'pending', 'done_at' => null] : [])); continue; }
                DB::table('dc_assignments')->insert($row + ['document_id' => $id, 'status' => $row['role'] === 'info' ? 'done' : 'pending', 'assigned_by' => $name, 'assigned_at' => $now, 'done_at' => $row['role'] === 'info' ? $now : null]); $new++;
            }
            if ($d->status === 'received') DB::table('dc_documents')->where('id', $id)->where('status', 'received')->update(['status' => 'assigned', 'updated_at' => $now]);
            $this->ev($id, 'assign', $d->status, $d->status === 'received' ? 'assigned' : $d->status, $name, 'Phân công: ' . implode(', ', array_map(fn ($x) => $x['assignee_name'] . ' (' . ['main' => 'chính', 'support' => 'phối hợp', 'info' => 'để biết'][$x['role']] . ')', $rows)));
        });
        foreach ($rows as $row) if ($row['teacher_id']) $this->notify($row['teacher_id'], ($d->urgency !== 'normal' ? '[KHẨN] ' : '') . 'Được giao xử lý công văn', ($d->symbol ?: '') . ' – ' . $d->title . ($row['instruction'] ? '. Chỉ đạo: ' . $row['instruction'] : '') . ($row['due_date'] ? '. Hạn: ' . date('d/m/Y', strtotime($row['due_date'])) : ''), $this->prio($d->urgency));
        return response()->json(['ok' => true, 'added' => $new]);
    }

    public function assignmentAction(Request $r, $aid)
    {
        [$st, $name] = $this->who($r); $aid = (int) $aid; $a = $this->one('SELECT * FROM dc_assignments WHERE id = ?', [$aid]); abort_if(!$a, 404, 'Không tìm thấy phân công.'); $d = $this->doc((int) $a->document_id);
        abort_if(!in_array($d->status, ['assigned', 'processing', 'done'], true), 409, 'Văn bản ở trạng thái này không cập nhật phân công được.');
        $act = (string) $r->input('action', ''); $note = trim((string) $r->input('note', '')); $now = $this->utc();
        $map = ['accept' => [['pending'], 'accepted'], 'done' => [['pending', 'accepted'], 'done'], 'return' => [['pending', 'accepted'], 'returned'], 'reopen' => [['done', 'returned'], 'pending'], 'remove' => [['pending', 'returned'], null]];
        abort_if(!isset($map[$act]), 422, 'Thao tác không hợp lệ.'); [$from, $to] = $map[$act];
        abort_if(in_array($act, ['done', 'return'], true) && mb_strlen($note) < 5, 422, $act === 'done' ? 'Hãy ghi kết quả xử lý (ít nhất 5 ký tự).' : 'Hãy ghi lý do trả lại (ít nhất 5 ký tự).');
        $docTo = null;
        DB::transaction(function () use ($a, $d, $act, $from, $to, $note, $now, $name, &$docTo) {
            if ($act === 'remove') { $n = DB::table('dc_assignments')->where('id', $a->id)->whereIn('status', $from)->delete(); abort_if($n === 0, 409, 'Người này đã xử lý nên không gỡ được.'); $this->ev((int) $d->id, 'unassign', $d->status, $d->status, $name, 'Gỡ phân công: ' . $a->assignee_name); return; }
            $set = ['status' => $to] + ($act === 'accept' ? ['accepted_at' => $now] : []) + ($act === 'done' ? ['done_at' => $now, 'result_note' => mb_substr($note, 0, 1000)] : []) + ($act === 'return' ? ['result_note' => mb_substr($note, 0, 1000)] : []) + ($act === 'reopen' ? ['done_at' => null] : []);
            $n = DB::table('dc_assignments')->where('id', $a->id)->whereIn('status', $from)->update($set); abort_if($n === 0, 409, 'Phân công vừa được cập nhật bởi người khác. Hãy tải lại.');
            $label = ['accept' => 'tiếp nhận xử lý', 'done' => 'hoàn thành xử lý', 'return' => 'trả lại', 'reopen' => 'mở lại'][$act];
            $this->ev((int) $d->id, 'as_' . $act, $d->status, $d->status, $name, $a->assignee_name . ' ' . $label . ($note ? ': ' . $note : ''));
            if (in_array($act, ['accept']) && $d->status === 'assigned') { DB::table('dc_documents')->where('id', $d->id)->where('status', 'assigned')->update(['status' => 'processing', 'updated_at' => $now]); $docTo = 'processing'; }
            if ($act === 'reopen' && $d->status === 'done') { DB::table('dc_documents')->where('id', $d->id)->where('status', 'done')->update(['status' => 'processing', 'completed_at' => null, 'updated_at' => $now]); $docTo = 'processing'; }
            if ($act === 'done') {
                $left = DB::table('dc_assignments')->where('document_id', $d->id)->where('role', 'main')->whereIn('status', ['pending', 'accepted', 'returned'])->count(); $mains = DB::table('dc_assignments')->where('document_id', $d->id)->where('role', 'main')->count();
                if ($mains > 0 && $left === 0 && in_array($d->status, ['assigned', 'processing'], true)) { $n2 = DB::table('dc_documents')->where('id', $d->id)->whereIn('status', ['assigned', 'processing'])->update(['status' => 'done', 'completed_at' => $now, 'updated_at' => $now]); if ($n2) { $docTo = 'done'; $this->ev((int) $d->id, 'auto_done', $d->status, 'done', 'Hệ thống', 'Tất cả người xử lý chính đã hoàn thành'); } }
            }
        });
        return response()->json(['ok' => true, 'doc_status' => $docTo]);
    }

    /* ================= TỆP ĐÍNH KÈM ================= */
    public function upload(Request $r, $id)
    {
        [$st, $name] = $this->who($r); $id = (int) $id; $d = $this->doc($id); $f = $r->file('file'); abort_if(!$f, 422, 'Chưa chọn tệp.');
        abort_if(in_array($d->status, ['cancelled', 'recalled'], true), 409, 'Văn bản đã hủy / thu hồi, không thêm tệp được.'); abort_if(DB::table('dc_files')->where('document_id', $id)->count() >= 15, 422, 'Mỗi văn bản tối đa 15 tệp.');
        $ext = strtolower((string) $f->getClientOriginalExtension()); abort_if(!in_array($ext, self::EXT, true), 422, 'Chỉ nhận tệp: ' . implode(', ', self::EXT) . '.'); abort_if($f->getSize() > 15 * 1024 * 1024, 422, 'Tệp vượt quá 15 MB.');
        $orig = mb_substr(preg_replace('/[\\\\\/:*?"<>|\x00-\x1f]/u', '_', (string) $f->getClientOriginalName()), 0, 180); $stored = 'documents/' . $id . '/' . bin2hex(random_bytes(8)) . '.' . $ext;
        Storage::disk('local')->putFileAs('documents/' . $id, $f, basename($stored)); $fid = DB::table('dc_files')->insertGetId(['document_id' => $id, 'file_name' => $orig, 'stored_path' => $stored, 'mime' => mb_substr((string) $f->getClientMimeType(), 0, 100), 'size' => (int) $f->getSize(), 'uploaded_by' => $name, 'uploaded_at' => $this->utc()]);
        $this->ev($id, 'file', $d->status, $d->status, $name, 'Đính kèm: ' . $orig); return response()->json(['id' => (int) $fid, 'name' => $orig], 201);
    }
    public function download(Request $r, $fid)
    {
        $this->who($r); $f = $this->one('SELECT * FROM dc_files WHERE id = ?', [(int) $fid]); abort_if(!$f, 404, 'Không tìm thấy tệp.'); abort_if(!Storage::disk('local')->exists($f->stored_path), 404, 'Tệp không còn trên máy chủ.');
        return Storage::disk('local')->download($f->stored_path, $f->file_name);
    }
    public function fileDelete(Request $r, $fid)
    {
        [$st, $name] = $this->who($r); $f = $this->one('SELECT f.*, d.status ds FROM dc_files f JOIN dc_documents d ON d.id = f.document_id WHERE f.id = ?', [(int) $fid]); abort_if(!$f, 404, 'Không tìm thấy tệp.');
        abort_if(in_array($f->ds, ['issued', 'archived', 'recalled'], true), 409, 'Văn bản đã phát hành, không xóa tệp được.'); try { Storage::disk('local')->delete($f->stored_path); } catch (\Throwable $e) { }
        DB::table('dc_files')->where('id', $f->id)->delete(); $this->ev((int) $f->document_id, 'file', $f->ds, $f->ds, $name, 'Xóa tệp: ' . $f->file_name); return response()->json(['ok' => true]);
    }

    /* ================= DANH MỤC ================= */
    public function categorySave(Request $r, $id = null)
    {
        $this->who($r); $code = strtoupper(trim((string) $r->input('code', ''))); $nm = trim((string) $r->input('name', '')); $sy = trim((string) $r->input('symbol', '')); $col = (string) $r->input('color', '#1e88d9');
        abort_if(!preg_match('/^[A-Z0-9]{1,12}$/', $code), 422, 'Mã loại chỉ gồm chữ không dấu và số (tối đa 12 ký tự).'); abort_if($nm === '' || mb_strlen($nm) > 80, 422, 'Tên loại văn bản không hợp lệ.'); abort_if($sy === '' || mb_strlen($sy) > 10, 422, 'Ký hiệu tối đa 10 ký tự.'); abort_if(!preg_match('/^#[0-9a-fA-F]{6}$/', $col), 422, 'Màu không hợp lệ.');
        $dup = DB::table('dc_categories')->where('code', $code)->when($id, fn ($q) => $q->where('id', '<>', (int) $id))->exists(); abort_if($dup, 422, 'Mã loại đã tồn tại.');
        $row = ['code' => $code, 'name' => $nm, 'symbol' => $sy, 'color' => $col, 'is_active' => $r->input('is_active', true) ? 1 : 0];
        if ($id) { abort_if(!DB::table('dc_categories')->where('id', (int) $id)->exists(), 404, 'Không tìm thấy loại văn bản.'); DB::table('dc_categories')->where('id', (int) $id)->update($row); return response()->json(['id' => (int) $id]); }
        return response()->json(['id' => (int) DB::table('dc_categories')->insertGetId($row + ['sort_order' => (int) (DB::table('dc_categories')->max('sort_order') ?: 0) + 1])], 201);
    }
    public function agencySave(Request $r, $id = null)
    {
        $this->who($r); $code = strtoupper(trim((string) $r->input('code', ''))); $nm = trim((string) $r->input('name', '')); $kind = (string) $r->input('kind', 'other');
        abort_if(!preg_match('/^[A-Z0-9]{1,20}$/', $code), 422, 'Mã cơ quan chỉ gồm chữ không dấu và số (tối đa 20 ký tự).'); abort_if($nm === '' || mb_strlen($nm) > 160, 422, 'Tên cơ quan không hợp lệ.'); abort_if(!in_array($kind, ['superior', 'local', 'school', 'union', 'parent', 'other'], true), 422, 'Loại cơ quan không hợp lệ.');
        $em = trim((string) $r->input('email', '')); abort_if($em !== '' && !filter_var($em, FILTER_VALIDATE_EMAIL), 422, 'Email không hợp lệ.');
        $dup = DB::table('dc_agencies')->where('code', $code)->when($id, fn ($q) => $q->where('id', '<>', (int) $id))->exists(); abort_if($dup, 422, 'Mã cơ quan đã tồn tại.');
        $row = ['code' => $code, 'name' => $nm, 'short_name' => mb_substr(trim((string) $r->input('short_name', '')), 0, 40) ?: null, 'kind' => $kind, 'address' => mb_substr(trim((string) $r->input('address', '')), 0, 200) ?: null, 'phone' => mb_substr(trim((string) $r->input('phone', '')), 0, 30) ?: null, 'email' => $em ?: null, 'is_active' => $r->input('is_active', true) ? 1 : 0];
        if ($id) { abort_if(!DB::table('dc_agencies')->where('id', (int) $id)->exists(), 404, 'Không tìm thấy cơ quan.'); DB::table('dc_agencies')->where('id', (int) $id)->update($row); return response()->json(['id' => (int) $id]); }
        return response()->json(['id' => (int) DB::table('dc_agencies')->insertGetId($row)], 201);
    }
    public function templateSave(Request $r, $id = null)
    {
        $this->who($r); $code = strtoupper(trim((string) $r->input('code', ''))); $nm = trim((string) $r->input('name', '')); $dir = (string) $r->input('direction', 'out'); $tt = trim((string) $r->input('title_tpl', ''));
        abort_if(!preg_match('/^[A-Z0-9\-]{2,24}$/', $code), 422, 'Mã mẫu gồm chữ không dấu, số và dấu gạch (2–24 ký tự).'); abort_if($nm === '' || mb_strlen($nm) > 120, 422, 'Tên mẫu không hợp lệ.'); abort_if(!in_array($dir, ['out', 'internal'], true), 422, 'Hướng mẫu không hợp lệ.'); abort_if($tt === '' || mb_strlen($tt) > 300, 422, 'Trích yếu mẫu không hợp lệ.');
        $dup = DB::table('dc_templates')->where('code', $code)->when($id, fn ($q) => $q->where('id', '<>', (int) $id))->exists(); abort_if($dup, 422, 'Mã mẫu đã tồn tại.');
        $row = ['code' => $code, 'name' => $nm, 'direction' => $dir, 'category_code' => mb_substr(trim((string) $r->input('category_code', '')), 0, 12) ?: null, 'title_tpl' => $tt, 'body_tpl' => mb_substr((string) $r->input('body_tpl', ''), 0, 20000) ?: null, 'is_active' => $r->input('is_active', true) ? 1 : 0];
        if ($id) { abort_if(!DB::table('dc_templates')->where('id', (int) $id)->exists(), 404, 'Không tìm thấy mẫu.'); DB::table('dc_templates')->where('id', (int) $id)->update($row); return response()->json(['id' => (int) $id]); }
        return response()->json(['id' => (int) DB::table('dc_templates')->insertGetId($row)], 201);
    }
    public function templateDelete(Request $r, $id) { $this->who($r); DB::table('dc_templates')->where('id', (int) $id)->delete(); return response()->json(['ok' => true]); }

    public function settingsSave(Request $r)
    {
        [$st, $name, $sign] = $this->who($r); abort_if(!$sign, 403, 'Chỉ Hiệu trưởng / Phó hiệu trưởng / Quản trị mới đổi được cài đặt.'); $in = (array) $r->input('settings', []); $ok = ['org_name' => 120, 'org_symbol' => 12, 'parent_org' => 120, 'default_days' => 3, 'allow_self_approve' => 1, 'notify_on_issue' => 1, 'warn_days' => 2];
        DB::transaction(function () use ($in, $ok) { foreach ($ok as $k => $max) { if (!array_key_exists($k, $in)) continue; $v = trim((string) $in[$k]); if (in_array($k, ['default_days', 'warn_days'], true)) { abort_if(!ctype_digit($v) || (int) $v > 60, 422, 'Số ngày phải từ 0 đến 60.'); } elseif (in_array($k, ['allow_self_approve', 'notify_on_issue'], true)) { $v = $v === '1' ? '1' : '0'; } else { abort_if($v === '' || mb_strlen($v) > $max, 422, "Giá trị \"$k\" không hợp lệ."); }
            DB::statement('INSERT INTO dc_settings (k, v) VALUES (?, ?) ON DUPLICATE KEY UPDATE v = VALUES(v)', [$k, $v]); } });
        return response()->json(['ok' => true]);
    }

    /* ================= BÁO CÁO ================= */
    public function report(Request $r)
    {
        $this->who($r); $y = (int) $r->input('year', (int) Carbon::now(self::TZ)->format('Y')); $today = $this->today(); $c = "d.year = ? AND d.status <> 'cancelled'";
        $months = []; for ($m = 1; $m <= 12; $m++) $months[$m] = ['m' => $m, 'in' => 0, 'out' => 0, 'done' => 0];
        foreach ($this->sel("SELECT MONTH(COALESCE(d.received_date, d.issued_date, d.doc_date)) m, SUM(d.direction = 'in') a, SUM(d.direction <> 'in') b FROM dc_documents d WHERE $c GROUP BY m", [$y]) as $x) if (isset($months[(int) $x->m])) { $months[(int) $x->m]['in'] = (int) $x->a; $months[(int) $x->m]['out'] = (int) $x->b; }
        $byCat = array_map(fn ($x) => ['name' => $x->name, 'color' => $x->color, 'in' => (int) $x->a, 'out' => (int) $x->b], $this->sel("SELECT c.name, c.color, SUM(d.direction = 'in') a, SUM(d.direction <> 'in') b FROM dc_documents d JOIN dc_categories c ON c.id = d.category_id WHERE $c GROUP BY c.id, c.name, c.color ORDER BY (a + b) DESC", [$y]));
        $byAg = array_map(fn ($x) => ['name' => $x->name, 'n' => (int) $x->n, 'overdue' => (int) $x->od], $this->sel("SELECT COALESCE(a.short_name, d.agency_name, 'Khác') name, COUNT(*) n, SUM(d.status IN ('received','assigned','processing') AND d.deadline < ?) od FROM dc_documents d LEFT JOIN dc_agencies a ON a.id = d.agency_id WHERE $c AND d.direction = 'in' GROUP BY 1 ORDER BY n DESC LIMIT 10", [$today, $y]));
        $byStatus = array_map(fn ($x) => ['direction' => $x->direction, 'status' => $x->status, 'label' => self::STATUS[$x->status] ?? $x->status, 'n' => (int) $x->n], $this->sel("SELECT IF(d.direction = 'in', 'in', 'out') direction, d.status, COUNT(*) n FROM dc_documents d WHERE $c GROUP BY 1, 2 ORDER BY 1, 3 DESC", [$y]));
        $p = $this->one("SELECT COUNT(*) n, ROUND(AVG(DATEDIFF(" . $this->lc('d.completed_at') . ", d.received_date)), 1) avg_days, SUM(d.deadline IS NOT NULL) with_dl, SUM(d.deadline IS NOT NULL AND " . $this->lc('d.completed_at') . " <= d.deadline) on_time
            FROM dc_documents d WHERE $c AND d.direction = 'in' AND d.completed_at IS NOT NULL", [$y]);
        $open = $this->one("SELECT COALESCE(SUM(d.status IN ('received','assigned','processing')), 0) open, COALESCE(SUM(d.status IN ('received','assigned','processing') AND d.deadline < ?), 0) od FROM dc_documents d WHERE $c AND d.direction = 'in'", [$today, $y]);
        $byAs = array_map(fn ($x) => ['name' => $x->assignee_name, 'total' => (int) $x->n, 'done' => (int) $x->dn, 'open' => (int) $x->op, 'late' => (int) $x->lt, 'avg_days' => $x->avg !== null ? (float) $x->avg : null],
            $this->sel("SELECT a.assignee_name, COUNT(*) n, SUM(a.status = 'done') dn, SUM(a.status IN ('pending','accepted')) op, SUM((a.status = 'done' AND a.due_date IS NOT NULL AND " . $this->lc('a.done_at') . " > a.due_date) OR (a.status IN ('pending','accepted') AND a.due_date < ?)) lt,
                ROUND(AVG(CASE WHEN a.status = 'done' THEN DATEDIFF(" . $this->lc('a.done_at') . ", " . $this->lc('a.assigned_at') . ") END), 1) avg FROM dc_assignments a JOIN dc_documents d ON d.id = a.document_id WHERE $c AND a.role <> 'info' GROUP BY a.assignee_name ORDER BY n DESC LIMIT 15", [$today, $y]));
        $rd = $this->one("SELECT COUNT(*) n, COALESCE(SUM(r.read_at IS NOT NULL), 0) rd, COALESCE(SUM(r.ack_at IS NOT NULL), 0) ak FROM dc_recipients r JOIN dc_documents d ON d.id = r.document_id WHERE $c", [$y]);
        $slow = array_map(fn ($x) => $this->row($x), $this->sel(self::SELECT . " WHERE d.year = ? AND d.status <> 'cancelled' AND d.direction = 'in' AND d.status IN ('received','assigned','processing') AND d.deadline < ? ORDER BY d.deadline LIMIT 10", [$y, $today]));
        return response()->json(['year' => $y, 'months' => array_values($months), 'by_category' => $byCat, 'by_agency' => $byAg, 'by_status' => $byStatus,
            'processing' => ['done' => (int) $p->n, 'avg_days' => $p->avg_days !== null ? (float) $p->avg_days : null, 'on_time_rate' => (int) $p->with_dl > 0 ? (int) round($p->on_time / $p->with_dl * 100) : null, 'open' => (int) $open->open, 'overdue' => (int) $open->od],
            'by_assignee' => $byAs, 'reads' => ['n' => (int) $rd->n, 'read' => (int) $rd->rd, 'ack' => (int) $rd->ak], 'overdue_docs' => $slow]);
    }
}
