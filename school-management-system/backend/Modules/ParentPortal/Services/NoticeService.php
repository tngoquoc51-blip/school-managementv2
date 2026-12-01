<?php

namespace Modules\ParentPortal\Services;

use Illuminate\Support\Facades\DB;
use Modules\ParentPortal\Support\PortalException;

/** Thông báo của nhà trường gửi phụ huynh (bảng sm_notifications – dùng chung Trung tâm Thông báo). */
class NoticeService
{
    private const AUDIENCE = ['all', 'everyone', 'parent', 'parents', 'student', 'students'];

    public const TYPE = ['meeting' => 'Họp phụ huynh', 'fee' => 'Học phí', 'exam' => 'Kiểm tra – thi', 'grade' => 'Điểm số', 'general' => 'Thông báo chung'];

    private function base()
    {
        return DB::table('sm_notifications as n')->whereIn('n.audience', self::AUDIENCE);
    }

    public function list(string $ownerKey, string $filter = 'all', int $page = 1, int $per = 15): array
    {
        $q = $this->base()->leftJoin('pp_notice_reads as r', function ($j) use ($ownerKey) {
            $j->on('r.notification_id', '=', 'n.id')->where('r.owner_key', '=', $ownerKey);
        });
        if ($filter === 'unread') $q->whereNull('r.id');
        $total = (clone $q)->count();
        $rows = $q->orderByDesc('n.created_at')->forPage($page, $per)
            ->get(['n.id', 'n.title', 'n.body', 'n.type', 'n.priority', 'n.sender_name', 'n.created_at', 'r.id as read_id']);
        return [
            'items' => $rows->map(fn ($n) => [
                'id' => (int) $n->id, 'title' => preg_replace('/^\[Demo\]\s*/', '', $n->title), 'body' => $n->body,
                'type' => $n->type, 'type_label' => self::TYPE[$n->type] ?? 'Thông báo', 'priority' => $n->priority,
                'sender' => $n->sender_name ?: 'Nhà trường', 'created_at' => $n->created_at, 'read' => $n->read_id !== null,
            ])->all(),
            'meta' => ['page' => $page, 'per_page' => $per, 'total' => $total, 'last_page' => max(1, (int) ceil($total / $per))],
            'unread' => $this->unread($ownerKey),
        ];
    }

    public function unread(string $ownerKey): int
    {
        return (int) $this->base()->leftJoin('pp_notice_reads as r', function ($j) use ($ownerKey) {
            $j->on('r.notification_id', '=', 'n.id')->where('r.owner_key', '=', $ownerKey);
        })->whereNull('r.id')->count();
    }

    public function markRead(string $ownerKey, int $id): void
    {
        if (!$this->base()->where('n.id', $id)->exists()) throw new PortalException('Không tìm thấy thông báo.', 404);
        DB::table('pp_notice_reads')->insertOrIgnore(['owner_key' => $ownerKey, 'notification_id' => $id, 'read_at' => now()]);
    }

    public function markAll(string $ownerKey): int
    {
        $ids = $this->base()->leftJoin('pp_notice_reads as r', function ($j) use ($ownerKey) {
            $j->on('r.notification_id', '=', 'n.id')->where('r.owner_key', '=', $ownerKey);
        })->whereNull('r.id')->pluck('n.id');
        foreach ($ids->chunk(200) as $chunk) {
            DB::table('pp_notice_reads')->insertOrIgnore($chunk->map(fn ($id) => ['owner_key' => $ownerKey, 'notification_id' => $id, 'read_at' => now()])->all());
        }
        return $ids->count();
    }
}
