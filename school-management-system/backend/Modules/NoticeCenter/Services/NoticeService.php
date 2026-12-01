<?php

namespace Modules\NoticeCenter\Services;

use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Modules\Catalog\Exceptions\CatalogException;
use Modules\Catalog\Services\AuditService;
use Modules\NoticeCenter\Support\NoticeMeta;
use Modules\Roster\Services\RosterSupport;

class NoticeService
{
    public function __construct(private AudienceResolver $audience, private AuditService $audit, private RosterSupport $support) {}

    // ───────────── Truy vấn ─────────────

    private function base()
    {
        return DB::table('ntc_notifications as n')->selectRaw(
            'n.*, (SELECT COUNT(*) FROM ntc_recipients r WHERE r.notification_id = n.id AND r.read_at IS NOT NULL) as read_count,
                  (SELECT COUNT(*) FROM ntc_recipients r WHERE r.notification_id = n.id AND r.ack_at IS NOT NULL) as ack_count'
        );
    }

    private function present(object $n): array
    {
        $total = (int) $n->recipients_count;
        $read = (int) ($n->read_count ?? 0);

        return [
            'id' => (int) $n->id, 'code' => $n->code, 'title' => $n->title, 'body' => $n->body, 'category' => $n->category, 'priority' => $n->priority,
            'status' => $n->status, 'audience_type' => $n->audience_type, 'audience_filter' => $n->audience_filter ? json_decode($n->audience_filter, true) : null,
            'school_year_id' => $n->school_year_id ? (int) $n->school_year_id : null, 'recipients_count' => $total, 'read_count' => $read,
            'ack_count' => (int) ($n->ack_count ?? 0), 'read_rate' => $total ? round($read / $total * 100, 1) : 0,
            'scheduled_at' => $n->scheduled_at, 'sent_at' => $n->sent_at, 'expires_at' => $n->expires_at,
            'is_pinned' => (bool) $n->is_pinned, 'require_ack' => (bool) $n->require_ack, 'template_id' => $n->template_id ? (int) $n->template_id : null,
            'remind_count' => (int) $n->remind_count, 'last_reminded_at' => $n->last_reminded_at, 'sender_name' => $n->sender_name,
            'created_at' => $n->created_at, 'updated_at' => $n->updated_at,
        ];
    }

    public function paginate(array $f, int $perPage): LengthAwarePaginator
    {
        $q = $this->base();
        foreach (['status', 'category', 'priority'] as $k) {
            if (! empty($f[$k])) $q->where("n.$k", $f[$k]);
        }
        if (! empty($f['search'])) {
            $like = '%' . addcslashes(trim((string) $f['search']), '%_\\') . '%';
            $q->where(fn ($w) => $w->where('n.title', 'like', $like)->orWhere('n.code', 'like', $like)->orWhere('n.body', 'like', $like));
        }
        if (! empty($f['from'])) $q->whereDate(DB::raw('COALESCE(n.sent_at, n.created_at)'), '>=', $f['from']);
        if (! empty($f['to'])) $q->whereDate(DB::raw('COALESCE(n.sent_at, n.created_at)'), '<=', $f['to']);
        if (! empty($f['pinned'])) $q->where('n.is_pinned', 1);

        $page = $q->orderByDesc('n.is_pinned')->orderByRaw('COALESCE(n.sent_at, n.scheduled_at, n.created_at) DESC')->orderByDesc('n.id')->paginate($perPage);
        $page->setCollection($page->getCollection()->map(fn ($n) => $this->present($n)));

        return $page;
    }

    private function findRaw(int $id): object
    {
        $n = $this->base()->where('n.id', $id)->first();
        if (! $n) throw new CatalogException('Không tìm thấy thông báo.', 404);

        return $n;
    }

    public function show(int $id): array
    {
        $this->syncPortalReads($id);
        $n = $this->findRaw($id);
        $data = $this->present($n);

        $byClass = DB::table('ntc_recipients as r')->leftJoin('sm_classes as c', 'c.id', '=', 'r.class_id')->where('r.notification_id', $id)->whereNotNull('r.class_id')
            ->groupBy('r.class_id', 'c.name', 'c.grade')->orderBy('c.grade')->orderBy('c.name')
            ->selectRaw('r.class_id, c.name as class_name, COUNT(*) total, SUM(r.read_at IS NOT NULL) read_count, SUM(r.ack_at IS NOT NULL) ack_count')->get()
            ->map(fn ($r) => ['class_id' => (int) $r->class_id, 'class_name' => $r->class_name, 'total' => (int) $r->total, 'read' => (int) $r->read_count, 'ack' => (int) $r->ack_count])->all();
        $byType = DB::table('ntc_recipients')->where('notification_id', $id)->groupBy('recipient_type')
            ->selectRaw('recipient_type, COUNT(*) total, SUM(read_at IS NOT NULL) read_count')->get()
            ->map(fn ($r) => ['type' => $r->recipient_type, 'total' => (int) $r->total, 'read' => (int) $r->read_count])->all();

        return $data + ['by_class' => $byClass, 'by_type' => $byType];
    }

    public function recipients(int $id, array $f, int $perPage): LengthAwarePaginator
    {
        $this->findRaw($id);
        $this->syncPortalReads($id);
        $q = DB::table('ntc_recipients as r')
            ->leftJoin('sm_students as s', fn ($j) => $j->on('s.id', '=', 'r.recipient_id')->where('r.recipient_type', 'student'))
            ->leftJoin('sm_teachers as t', fn ($j) => $j->on('t.id', '=', 'r.recipient_id')->where('r.recipient_type', 'teacher'))
            ->leftJoin('sm_classes as c', 'c.id', '=', 'r.class_id')
            ->where('r.notification_id', $id)
            ->selectRaw("r.id, r.recipient_type, r.recipient_id, COALESCE(s.full_name, t.full_name) as name, COALESCE(s.code, t.code) as code, c.name as class_name, r.class_id, r.delivered_at, r.read_at, r.ack_at");
        $st = $f['state'] ?? '';
        if ($st === 'read') $q->whereNotNull('r.read_at');
        if ($st === 'unread') $q->whereNull('r.read_at');
        if ($st === 'ack') $q->whereNotNull('r.ack_at');
        if ($st === 'noack') $q->whereNull('r.ack_at');
        if (! empty($f['type'])) $q->where('r.recipient_type', $f['type']);
        if (! empty($f['class_id'])) $q->where('r.class_id', (int) $f['class_id']);
        if (! empty($f['search'])) {
            $like = '%' . addcslashes(trim((string) $f['search']), '%_\\') . '%';
            $q->where(fn ($w) => $w->where('s.full_name', 'like', $like)->orWhere('t.full_name', 'like', $like)->orWhere('s.code', 'like', $like)->orWhere('t.code', 'like', $like));
        }
        $page = $q->orderBy('c.name')->orderBy('name')->paginate($perPage);
        $page->setCollection($page->getCollection()->map(fn ($r) => (array) $r));

        return $page;
    }

    // ───────────── Tạo / sửa / gửi ─────────────

    private function year(?int $id): int
    {
        return $this->support->resolveYear($id);
    }

    public function previewAudience(array $a, ?int $yearId): array
    {
        return $this->audience->preview($a, $this->year($yearId));
    }

    /** $d: title, body, category, priority, audience{...}, expires_at, is_pinned, require_ack, scheduled_at, template_id, school_year_id; $mode: draft|send|schedule */
    public function save(?int $id, array $d, string $mode): array
    {
        $year = $this->year($d['school_year_id'] ?? null);
        $aud = $d['audience'];
        if ($id) {
            $cur = $this->findRaw($id);
            if (! in_array($cur->status, ['draft', 'scheduled'], true)) {
                throw new CatalogException('Thông báo đã gửi nên không sửa được. Hãy nhân bản để tạo bản mới.', 409);
            }
        }
        if ($mode === 'schedule') {
            if (empty($d['scheduled_at']) || strtotime((string) $d['scheduled_at']) <= time()) {
                throw new CatalogException('Thời điểm hẹn gửi phải ở tương lai.', 422, ['scheduled_at' => ['Chọn thời điểm trong tương lai.']]);
            }
        }
        if ($mode === 'send' || $mode === 'schedule') {
            if (! $this->audience->resolve($aud, $year)) {
                throw new CatalogException('Đối tượng đã chọn chưa có người nhận nào.', 422, ['audience' => ['Chưa có người nhận.']]);
            }
        }

        $user = Auth::user();
        $row = [
            'title' => trim($d['title']), 'body' => trim($d['body']), 'category' => $d['category'], 'priority' => $d['priority'],
            'audience_type' => $aud['type'], 'audience_filter' => json_encode($aud, JSON_UNESCAPED_UNICODE), 'school_year_id' => $year,
            'expires_at' => $d['expires_at'] ?? null, 'is_pinned' => (int) ($d['is_pinned'] ?? 0), 'require_ack' => (int) ($d['require_ack'] ?? 0),
            'template_id' => $d['template_id'] ?? null, 'scheduled_at' => $mode === 'schedule' ? $d['scheduled_at'] : null,
            'status' => $mode === 'schedule' ? 'scheduled' : 'draft', 'updated_at' => now(),
        ];

        if ($id) {
            DB::table('ntc_notifications')->where('id', $id)->update($row);
            $this->audit->record('notice', $id, $row['title'], 'update', null, ['status' => $row['status']]);
        } else {
            $row += ['sender_id' => Auth::id(), 'sender_name' => $user ? mb_substr((string) ($user->name ?? $user->username ?? ''), 0, 120) : null, 'created_at' => now()];
            $id = DB::table('ntc_notifications')->insertGetId($row);
            DB::table('ntc_notifications')->where('id', $id)->update(['code' => 'TB' . date('Y') . '-' . str_pad((string) $id, 4, '0', STR_PAD_LEFT)]);
            $this->audit->record('notice', $id, $row['title'], 'create', null, ['status' => $row['status'], 'audience' => $aud['type']]);
        }

        if ($mode === 'send') {
            $this->dispatch($id);
        }

        return $this->show($id);
    }

    /** Tạo danh sách người nhận và chuyển sang trạng thái "đã gửi". */
    public function dispatch(int $id): array
    {
        $n = $this->findRaw($id);
        if (! in_array($n->status, ['draft', 'scheduled'], true)) {
            throw new CatalogException('Thông báo này đã được gửi hoặc thu hồi.', 409);
        }
        $aud = $n->audience_filter ? json_decode($n->audience_filter, true) : ['type' => $n->audience_type];
        $year = $this->year($n->school_year_id ? (int) $n->school_year_id : null);
        $list = $this->audience->resolve($aud, $year);
        if (! $list) {
            throw new CatalogException('Đối tượng đã chọn chưa có người nhận nào.', 422);
        }
        $yearLabel = (string) DB::table('sm_school_years')->where('id', $year)->value('label');
        $sem = isset($aud['semester']) ? (int) $aud['semester'] : null;
        $now = now();

        DB::transaction(function () use ($id, $list, $now, $n, $yearLabel, $sem) {
            DB::table('ntc_recipients')->where('notification_id', $id)->delete();
            $rows = [];
            foreach ($list as $r) {
                $rows[] = ['notification_id' => $id, 'recipient_type' => $r['type'], 'recipient_id' => $r['id'], 'class_id' => $r['class_id'], 'delivered_at' => $now];
                if (count($rows) >= 500) { DB::table('ntc_recipients')->insert($rows); $rows = []; }
            }
            if ($rows) DB::table('ntc_recipients')->insert($rows);
            DB::table('ntc_notifications')->where('id', $id)->update([
                'status' => 'sent', 'sent_at' => $now, 'recipients_count' => count($list), 'scheduled_at' => null, 'updated_at' => $now,
                'title' => NoticeMeta::fill($n->title, $yearLabel, $sem), 'body' => NoticeMeta::fill($n->body, $yearLabel, $sem),
            ]);
        });
        $portal = $this->mirrorToPortal($id);
        $this->audit->record('notice', $id, $n->title, 'send', null, ['recipients' => count($list), 'audience' => $n->audience_type, 'portal' => $portal]);

        return ['recipients' => count($list), 'portal' => $portal];
    }

    private const PORTAL_PREFIX = 'notice:';

    /**
     * Đẩy thông báo vào hộp thông báo thật của học sinh (bảng `notifications`, user_id = id học sinh,
     * cổng học sinh đọc bảng này). Dùng type "notice:{id}" để nhận diện, thu hồi và đồng bộ trạng thái đọc.
     */
    private function mirrorToPortal(int $id): int
    {
        $n = DB::table('ntc_notifications')->where('id', $id)->first();
        DB::table('notifications')->where('type', self::PORTAL_PREFIX . $id)->delete();
        $now = now();
        $count = 0;
        DB::table('ntc_recipients')->where('notification_id', $id)->where('recipient_type', 'student')->orderBy('id')->chunkById(500, function ($chunk) use ($n, $id, $now, &$count) {
            $rows = [];
            foreach ($chunk as $r) {
                $rows[] = ['user_id' => $r->recipient_id, 'title' => mb_substr($n->title, 0, 255), 'body' => $n->body, 'type' => self::PORTAL_PREFIX . $id,
                    'link' => '/student/notifications', 'is_read' => 0, 'created_at' => $now, 'updated_at' => $now];
            }
            DB::table('notifications')->insert($rows);
            $count += count($rows);
        });

        return $count;
    }

    /** Kéo trạng thái "đã đọc" của học sinh trên cổng về bảng người nhận. */
    public function syncPortalReads(?int $id = null): void
    {
        $sql = "UPDATE ntc_recipients r JOIN notifications p ON p.user_id = r.recipient_id AND p.type = CONCAT('" . self::PORTAL_PREFIX . "', r.notification_id)
                SET r.read_at = COALESCE(p.read_at, p.updated_at) WHERE r.recipient_type = 'student' AND r.read_at IS NULL AND p.is_read = 1" . ($id ? ' AND r.notification_id = ' . (int) $id : '');
        try { DB::statement($sql); } catch (\Throwable) { /* bảng cổng khác cấu trúc: bỏ qua, không làm hỏng trang */ }
    }

    public function sendNow(int $id): array
    {
        return $this->dispatch($id) + ['notice' => $this->show($id)];
    }

    /** Gửi các thông báo đã đến giờ hẹn. Được gọi mỗi khi quản trị mở trang. */
    public function dispatchDue(): int
    {
        $ids = DB::table('ntc_notifications')->where('status', 'scheduled')->where('scheduled_at', '<=', now())->pluck('id');
        $n = 0;
        foreach ($ids as $id) {
            try { $this->dispatch((int) $id); $n++; } catch (CatalogException) { /* giữ nguyên, báo ở danh sách */ }
        }

        return $n;
    }

    public function unschedule(int $id): array
    {
        $n = $this->findRaw($id);
        if ($n->status !== 'scheduled') throw new CatalogException('Thông báo này không ở trạng thái đã lên lịch.', 409);
        DB::table('ntc_notifications')->where('id', $id)->update(['status' => 'draft', 'scheduled_at' => null, 'updated_at' => now()]);
        $this->audit->record('notice', $id, $n->title, 'unschedule', ['status' => 'scheduled'], ['status' => 'draft']);

        return $this->show($id);
    }

    public function recall(int $id): array
    {
        $n = $this->findRaw($id);
        if ($n->status !== 'sent') throw new CatalogException('Chỉ thu hồi được thông báo đã gửi.', 409);
        DB::table('ntc_notifications')->where('id', $id)->update(['status' => 'recalled', 'updated_at' => now()]);
        DB::table('notifications')->where('type', self::PORTAL_PREFIX . $id)->delete(); // học sinh không còn thấy
        $this->audit->record('notice', $id, $n->title, 'recall', ['status' => 'sent'], ['status' => 'recalled']);

        return $this->show($id);
    }

    public function duplicate(int $id): array
    {
        $n = $this->findRaw($id);
        $user = Auth::user();
        $new = DB::table('ntc_notifications')->insertGetId([
            'title' => mb_substr('Bản sao: ' . $n->title, 0, 255), 'body' => $n->body, 'category' => $n->category, 'priority' => $n->priority, 'status' => 'draft',
            'audience_type' => $n->audience_type, 'audience_filter' => $n->audience_filter, 'school_year_id' => $n->school_year_id, 'is_pinned' => 0,
            'require_ack' => $n->require_ack, 'template_id' => $n->template_id, 'sender_id' => Auth::id(),
            'sender_name' => $user ? mb_substr((string) ($user->name ?? $user->username ?? ''), 0, 120) : null, 'created_at' => now(), 'updated_at' => now(),
        ]);
        DB::table('ntc_notifications')->where('id', $new)->update(['code' => 'TB' . date('Y') . '-' . str_pad((string) $new, 4, '0', STR_PAD_LEFT)]);
        $this->audit->record('notice', $new, $n->title, 'create', null, ['duplicated_from' => $id]);

        return $this->show($new);
    }

    public function delete(int $id): void
    {
        $n = $this->findRaw($id);
        if (! in_array($n->status, ['draft', 'recalled'], true)) {
            throw new CatalogException('Hãy thu hồi hoặc hủy lịch gửi trước khi xóa thông báo.', 409);
        }
        DB::table('ntc_notifications')->where('id', $id)->delete();
        $this->audit->record('notice', $id, $n->title, 'remove', ['title' => $n->title, 'status' => $n->status], null);
    }

    public function togglePin(int $id): array
    {
        $n = $this->findRaw($id);
        DB::table('ntc_notifications')->where('id', $id)->update(['is_pinned' => $n->is_pinned ? 0 : 1, 'updated_at' => now()]);

        return $this->show($id);
    }

    /** Nhắc lại: ghi nhận lần nhắc, trả về số người chưa đọc. */
    public function remind(int $id): array
    {
        $n = $this->findRaw($id);
        if ($n->status !== 'sent') throw new CatalogException('Chỉ nhắc được thông báo đã gửi.', 409);
        $unread = DB::table('ntc_recipients')->where('notification_id', $id)->whereNull('read_at')->count();
        DB::table('ntc_notifications')->where('id', $id)->update(['remind_count' => DB::raw('remind_count + 1'), 'last_reminded_at' => now()]);
        $this->audit->record('notice', $id, $n->title, 'remind', null, ['unread' => $unread]);

        return ['unread' => $unread, 'notice' => $this->show($id)];
    }

    /** Đánh dấu đã đọc / đã xác nhận (ví dụ GVCN xác nhận thay phụ huynh qua điện thoại). */
    public function markReceipts(int $id, string $action, ?array $recipientIds): int
    {
        $this->findRaw($id);
        $q = DB::table('ntc_recipients')->where('notification_id', $id);
        if ($recipientIds !== null) $q->whereIn('id', $recipientIds);
        $now = now();
        if ($action === 'ack') {
            return $q->whereNull('ack_at')->update(['ack_at' => $now, 'read_at' => DB::raw('COALESCE(read_at, ' . DB::getPdo()->quote($now->toDateTimeString()) . ')')]);
        }

        return $q->whereNull('read_at')->update(['read_at' => $now]);
    }

    // ───────────── Tổng quan ─────────────

    public function overview(): array
    {
        $this->dispatchDue();
        $this->syncPortalReads();
        $byStatus = DB::table('ntc_notifications')->selectRaw('status, COUNT(*) c')->groupBy('status')->pluck('c', 'status');
        $sent30 = DB::table('ntc_notifications')->where('status', 'sent')->where('sent_at', '>=', now()->subDays(30))->count();

        $tot = DB::table('ntc_recipients as r')->join('ntc_notifications as n', 'n.id', '=', 'r.notification_id')->where('n.status', 'sent')
            ->selectRaw('COUNT(*) total, SUM(r.read_at IS NOT NULL) read_count, SUM(n.require_ack = 1) ack_total, SUM(n.require_ack = 1 AND r.ack_at IS NOT NULL) ack_done')->first();
        $readRate = $tot && $tot->total ? round($tot->read_count / $tot->total * 100, 1) : 0;

        $byCategory = DB::table('ntc_notifications')->where('status', 'sent')->selectRaw('category, COUNT(*) c')->groupBy('category')->orderByDesc('c')->get()
            ->map(fn ($r) => ['key' => $r->category, 'label' => NoticeMeta::CATEGORIES[$r->category] ?? $r->category, 'count' => (int) $r->c])->all();

        $daily = DB::table('ntc_notifications')->where('status', 'sent')->where('sent_at', '>=', now()->subDays(13)->startOfDay())
            ->selectRaw('DATE(sent_at) d, COUNT(*) c')->groupBy('d')->pluck('c', 'd');
        $series = [];
        for ($i = 13; $i >= 0; $i--) {
            $d = now()->subDays($i)->toDateString();
            $series[] = ['date' => $d, 'count' => (int) ($daily[$d] ?? 0)];
        }

        $lowClasses = DB::table('ntc_recipients as r')->join('ntc_notifications as n', 'n.id', '=', 'r.notification_id')->join('sm_classes as c', 'c.id', '=', 'r.class_id')
            ->where('n.status', 'sent')->where('r.recipient_type', 'student')->groupBy('r.class_id', 'c.name')
            ->selectRaw('r.class_id, c.name, COUNT(*) total, SUM(r.read_at IS NOT NULL) read_count')->havingRaw('COUNT(*) >= 10')
            ->orderByRaw('SUM(r.read_at IS NOT NULL) / COUNT(*) ASC')->limit(5)->get()
            ->map(fn ($r) => ['class_id' => (int) $r->class_id, 'name' => $r->name, 'rate' => round($r->read_count / $r->total * 100, 1), 'total' => (int) $r->total])->all();

        $attention = $this->base()->where('n.status', 'sent')->whereIn('n.priority', ['high', 'urgent'])->whereRaw('(SELECT COUNT(*) FROM ntc_recipients r WHERE r.notification_id = n.id AND r.read_at IS NOT NULL) < n.recipients_count * 0.6')
            ->orderByDesc('n.sent_at')->limit(5)->get()->map(fn ($n) => $this->present($n))->all();

        $upcoming = $this->base()->where('n.status', 'scheduled')->orderBy('n.scheduled_at')->limit(5)->get()->map(fn ($n) => $this->present($n))->all();
        $recent = $this->base()->where('n.status', 'sent')->orderByDesc('n.sent_at')->limit(6)->get()->map(fn ($n) => $this->present($n))->all();

        return [
            'counts' => ['draft' => (int) ($byStatus['draft'] ?? 0), 'scheduled' => (int) ($byStatus['scheduled'] ?? 0), 'sent' => (int) ($byStatus['sent'] ?? 0), 'recalled' => (int) ($byStatus['recalled'] ?? 0)],
            'sent_30d' => $sent30, 'read_rate' => $readRate, 'deliveries' => (int) ($tot->total ?? 0),
            'ack' => ['total' => (int) ($tot->ack_total ?? 0), 'done' => (int) ($tot->ack_done ?? 0)],
            'by_category' => $byCategory, 'daily' => $series, 'low_classes' => $lowClasses, 'attention' => $attention, 'upcoming' => $upcoming, 'recent' => $recent,
        ];
    }

    // ───────────── Mẫu ─────────────

    public function templates(bool $activeOnly = false): array
    {
        return DB::table('ntc_templates')->when($activeOnly, fn ($q) => $q->where('is_active', 1))->orderByDesc('is_system')->orderBy('name')->get()
            ->map(fn ($t) => (array) $t + [])->map(function ($t) { $t['is_system'] = (bool) $t['is_system']; $t['is_active'] = (bool) $t['is_active']; return $t; })->all();
    }

    public function saveTemplate(?int $id, array $d): array
    {
        $row = ['name' => trim($d['name']), 'category' => $d['category'], 'priority' => $d['priority'], 'title_tpl' => trim($d['title_tpl']), 'body_tpl' => trim($d['body_tpl']),
            'is_active' => (int) ($d['is_active'] ?? 1), 'updated_at' => now()];
        if ($id) {
            if (! DB::table('ntc_templates')->where('id', $id)->exists()) throw new CatalogException('Không tìm thấy mẫu.', 404);
            DB::table('ntc_templates')->where('id', $id)->update($row);
        } else {
            $code = strtoupper(preg_replace('/[^A-Za-z0-9]+/', '_', \Illuminate\Support\Str::ascii($row['name']))) ?: 'MAU';
            $code = substr(trim($code, '_'), 0, 30) . '_' . strtoupper(\Illuminate\Support\Str::random(4));
            $id = DB::table('ntc_templates')->insertGetId($row + ['code' => $code, 'is_system' => 0, 'created_at' => now()]);
        }
        $this->audit->record('notice', $id, 'Mẫu: ' . $row['name'], $id ? 'update' : 'create', null, ['template' => $row['name']]);

        return (array) DB::table('ntc_templates')->where('id', $id)->first();
    }

    public function deleteTemplate(int $id): void
    {
        $t = DB::table('ntc_templates')->where('id', $id)->first();
        if (! $t) throw new CatalogException('Không tìm thấy mẫu.', 404);
        if ($t->is_system) throw new CatalogException('Mẫu hệ thống không xóa được, chỉ có thể tắt.', 409);
        DB::table('ntc_templates')->where('id', $id)->delete();
        $this->audit->record('notice', $id, 'Mẫu: ' . $t->name, 'remove', ['name' => $t->name], null);
    }
}
