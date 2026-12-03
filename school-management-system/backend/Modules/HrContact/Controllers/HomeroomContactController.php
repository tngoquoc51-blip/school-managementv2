<?php

namespace Modules\HrContact\Controllers;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Routing\Controller;
use Illuminate\Support\Facades\DB;

/**
 * GVCN (cn0001–cn0018) – nhận và xử lý các tin nhắn liên hệ do Giáo vụ CHUYỂN cho mình
 * (Giáo vụ chuyển ở trang Liên hệ & Hỗ trợ → assigned_to = tài khoản GVCN). Dùng chung bảng sm_contacts / sm_contact_events:
 *   GET  /api/v1/gv/homeroom/contact               danh sách tin được giao cho tôi (+ đếm theo trạng thái)
 *   GET  /api/v1/gv/homeroom/contact/{id}          chi tiết + nhật ký xử lý
 *   POST /api/v1/gv/homeroom/contact/{id}/reply    ghi nhận đã trả lời phụ huynh (đóng hoặc giữ mở)
 *   POST /api/v1/gv/homeroom/contact/{id}/note     ghi chú nội bộ
 *   POST /api/v1/gv/homeroom/contact/{id}/return   trả lại Giáo vụ
 */
class HomeroomContactController extends Controller
{
    private function me(Request $r): array
    {
        $s = (array) $r->attributes->get('sm_staff');

        return ['u' => mb_substr((string) ($s['username'] ?? ''), 0, 30), 'n' => mb_substr((string) ($s['name'] ?? $s['full_name'] ?? $s['username'] ?? 'Giáo viên'), 0, 80)];
    }

    private function fail(string $msg, int $code = 422): JsonResponse
    {
        return response()->json(['success' => false, 'message' => $msg], $code);
    }

    /** Tin phải đang được giao cho chính tài khoản đang đăng nhập. */
    private function mine(Request $r, int $id): ?object
    {
        $me = $this->me($r);

        return $me['u'] === '' ? null : DB::selectOne('SELECT * FROM sm_contacts WHERE id = ? AND assigned_to = ?', [$id, $me['u']]);
    }

    private function log(int $id, string $kind, ?string $channel, string $body, array $me): void
    {
        DB::insert('INSERT INTO sm_contact_events (contact_id, kind, channel, body, actor, actor_name, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
            [$id, $kind, $channel, mb_substr($body, 0, 2000), $me['u'], $me['n'], now()->format('Y-m-d H:i:s')]);
    }

    public function index(Request $r): JsonResponse
    {
        $me = $this->me($r);
        if ($me['u'] === '') {
            return $this->fail('Không xác định được tài khoản.', 401);
        }
        $status = (string) $r->query('status', 'open');
        $q = trim((string) $r->query('q', ''));
        $where = 'assigned_to = ?';
        $bind = [$me['u']];
        if ($status === 'open') {
            $where .= ' AND status IN ("new", "working")';
        } elseif (in_array($status, ['done', 'spam'], true)) {
            $where .= ' AND status = ?';
            $bind[] = $status;
        }
        if ($q !== '') {
            $like = '%' . str_replace(['%', '_'], ['\\%', '\\_'], $q) . '%';
            $where .= ' AND (full_name LIKE ? OR message LIKE ? OR phone LIKE ?)';
            array_push($bind, $like, $like, $like);
        }
        $items = DB::select(
            "SELECT id, full_name, phone, email, topic, message, status, priority, created_at, first_response_at, closed_at,
                    (SELECT COUNT(*) FROM sm_contact_events e WHERE e.contact_id = sm_contacts.id AND e.kind IN ('note', 'reply')) AS notes
             FROM sm_contacts WHERE {$where} ORDER BY (status IN ('new', 'working')) DESC, priority DESC, created_at DESC LIMIT 200", $bind);
        $c = DB::selectOne('SELECT SUM(status IN ("new", "working")) AS open_n, SUM(status = "done") AS done_n, COUNT(*) AS all_n FROM sm_contacts WHERE assigned_to = ?', [$me['u']]);

        return response()->json(['success' => true, 'data' => [
            'items' => $items, 'counts' => ['open' => (int) $c->open_n, 'done' => (int) $c->done_n, 'all' => (int) $c->all_n],
            'sla_hours' => (int) (DB::table('sm_web_settings')->where('k', 'sla_hours')->value('v') ?: 24),
        ]]);
    }

    public function show(Request $r, int $id): JsonResponse
    {
        $it = $this->mine($r, $id);
        if (! $it) {
            return $this->fail('Tin nhắn không tồn tại hoặc không được giao cho bạn.', 404);
        }
        $events = DB::select('SELECT id, kind, channel, body, actor_name, created_at FROM sm_contact_events WHERE contact_id = ? ORDER BY created_at, id', [$id]);

        return response()->json(['success' => true, 'data' => ['item' => $it, 'events' => $events]]);
    }

    public function reply(Request $r, int $id): JsonResponse
    {
        $d = $r->validate(['body' => 'required|string|min:3|max:2000', 'channel' => 'nullable|string|max:20', 'close' => 'sometimes|boolean']);
        $it = $this->mine($r, $id);
        if (! $it) {
            return $this->fail('Tin nhắn không tồn tại hoặc không được giao cho bạn.', 404);
        }
        $close = (bool) ($d['close'] ?? true);
        $now = now()->format('Y-m-d H:i:s');
        $this->log($id, 'reply', $d['channel'] ?? null, $d['body'], $this->me($r));
        DB::update('UPDATE sm_contacts SET status = ?, first_response_at = COALESCE(first_response_at, ?), closed_at = ?, updated_at = ? WHERE id = ?',
            [$close ? 'done' : 'working', $now, $close ? $now : null, $now, $id]);

        return response()->json(['success' => true, 'message' => $close ? 'Đã ghi nhận trả lời và đóng tin.' : 'Đã ghi nhận trả lời.']);
    }

    public function note(Request $r, int $id): JsonResponse
    {
        $d = $r->validate(['body' => 'required|string|min:3|max:2000']);
        if (! $this->mine($r, $id)) {
            return $this->fail('Tin nhắn không tồn tại hoặc không được giao cho bạn.', 404);
        }
        $this->log($id, 'note', null, $d['body'], $this->me($r));
        DB::update('UPDATE sm_contacts SET status = IF(status = "new", "working", status), updated_at = ? WHERE id = ?', [now()->format('Y-m-d H:i:s'), $id]);

        return response()->json(['success' => true, 'message' => 'Đã thêm ghi chú.']);
    }

    public function giveBack(Request $r, int $id): JsonResponse
    {
        $d = $r->validate(['note' => 'required|string|min:3|max:500']);
        if (! $this->mine($r, $id)) {
            return $this->fail('Tin nhắn không tồn tại hoặc không được giao cho bạn.', 404);
        }
        $me = $this->me($r);
        DB::update('UPDATE sm_contacts SET assigned_to = NULL, status = "new", updated_at = ? WHERE id = ?', [now()->format('Y-m-d H:i:s'), $id]);
        $this->log($id, 'assign', null, 'GVCN trả lại Giáo vụ: ' . $d['note'], $me);

        return response()->json(['success' => true, 'message' => 'Đã trả tin lại cho Giáo vụ.']);
    }
}
