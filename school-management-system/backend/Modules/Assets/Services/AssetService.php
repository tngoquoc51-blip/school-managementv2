<?php

namespace Modules\Assets\Services;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/** Nghiệp vụ dùng chung của module Tài sản & vật tư. */
class AssetService
{
    public const STATUS = [
        'in_stock' => 'Trong kho', 'in_use' => 'Đang sử dụng', 'repair' => 'Đang sửa chữa',
        'broken' => 'Hỏng', 'lost' => 'Mất / thất lạc', 'liquidated' => 'Đã thanh lý',
    ];

    /** Sinh mã theo năm: TS-2026-0001 */
    public static function nextCode(string $table, string $prefix): string
    {
        $year = now()->format('Y');
        $like = "$prefix-$year-%";
        $last = DB::table($table)->where(self::codeCol($table), 'like', $like)
            ->orderByDesc(self::codeCol($table))->value(self::codeCol($table));
        $n = $last ? ((int) substr($last, -4)) + 1 : 1;
        return sprintf('%s-%s-%04d', $prefix, $year, $n);
    }

    private static function codeCol(string $table): string
    {
        return $table === 'sm_as_stock_docs' ? 'doc_no' : 'code';
    }

    public static function log(?string $actor, string $action, ?string $table = null, ?int $id = null, ?string $detail = null): void
    {
        DB::table('sm_as_logs')->insert([
            'actor' => $actor, 'action' => $action, 'ref_table' => $table, 'ref_id' => $id,
            'detail' => $detail ? mb_substr($detail, 0, 500) : null,
            'ip' => request()?->ip(), 'created_at' => now()->format('Y-m-d H:i:s'),
        ]);
    }

    /** Đẩy thông báo vào Trung tâm thông báo của hệ thống (sm_notifications). */
    public static function notify(string $title, string $body, string $priority = 'normal', ?string $sender = null): void
    {
        try {
            DB::table('sm_notifications')->insert([
                'title' => mb_substr($title, 0, 255), 'body' => $body, 'type' => 'asset', 'priority' => $priority,
                'audience' => 'staff', 'sender_name' => $sender ?? 'Tài sản & vật tư',
                'created_at' => now()->format('Y-m-d H:i:s'),
            ]);
        } catch (\Throwable $e) {
            // không để lỗi thông báo làm hỏng nghiệp vụ chính
        }
    }

    public static function movement(int $assetId, string $kind, array $f, ?string $actor): void
    {
        DB::table('sm_as_movements')->insert(array_merge([
            'asset_id' => $assetId, 'kind' => $kind, 'moved_at' => now()->toDateString(), 'actor' => $actor,
            'created_at' => now()->format('Y-m-d H:i:s'),
        ], $f));
    }

    /** Khấu hao tháng theo đường thẳng. */
    public static function monthlyDepreciation(object $a): int
    {
        $life = (int) $a->useful_life_months;
        $base = (float) $a->purchase_cost - (float) $a->salvage_value;
        return ($life > 0 && $base > 0) ? (int) round($base / $life) : 0;
    }

    public static function bookValue(object $a): int
    {
        return max(0, (int) $a->purchase_cost - (int) $a->accumulated_depr);
    }

    /** Gửi hồ sơ sang Trung tâm phê duyệt (sm_approval_requests), trả về id. */
    public static function submitApproval(string $title, string $desc, ?int $amount, string $refTable, int $refId, string $requester, array $payload): int
    {
        $year = now()->format('Y');
        $last = DB::table('sm_approval_requests')->where('code', 'like', "PD-$year-%")->orderByDesc('code')->value('code');
        $code = sprintf('PD-%s-%05d', $year, $last ? ((int) substr($last, -5)) + 1 : 1);
        $now = now()->format('Y-m-d H:i:s');
        return DB::table('sm_approval_requests')->insertGetId([
            'code' => $code, 'type_code' => 'budget', 'title' => mb_substr($title, 0, 200), 'description' => $desc,
            'requester_kind' => 'staff', 'requester_name' => mb_substr($requester, 0, 90), 'requester_info' => 'Phòng Kế toán',
            'priority' => 'normal', 'status' => 'pending', 'current_level' => 'principal',
            'due_at' => now()->addHours(120)->format('Y-m-d H:i:s'), 'amount' => $amount,
            'ref_table' => $refTable, 'ref_id' => $refId, 'payload' => json_encode($payload, JSON_UNESCAPED_UNICODE),
            'created_at' => $now, 'updated_at' => $now,
        ]);
    }

    /** Đồng bộ kết quả duyệt của BGH về đề xuất / thanh lý. */
    public static function syncApprovals(): void
    {
        foreach (['sm_as_requests' => ['submitted', 'approved', 'rejected'], 'sm_as_disposals' => ['proposed', 'approved', 'rejected']] as $table => [$open, $okS, $noS]) {
            $rows = DB::table("$table as t")->join('sm_approval_requests as p', 'p.id', '=', 't.approval_request_id')
                ->where('t.status', $open)->whereIn('p.status', ['approved', 'rejected'])
                ->get(['t.id', 'p.status as ps', 'p.decision_note']);
            foreach ($rows as $r) {
                DB::table($table)->where('id', $r->id)->update([
                    'status' => $r->ps === 'approved' ? $okS : $noS, 'decision_note' => $r->decision_note,
                ]);
            }
        }
    }

    public static function money($n): string
    {
        return number_format((float) $n, 0, ',', '.') . 'đ';
    }
}
