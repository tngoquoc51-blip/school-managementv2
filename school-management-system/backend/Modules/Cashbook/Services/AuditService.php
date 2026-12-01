<?php

namespace Modules\Cashbook\Services;

use Illuminate\Support\Facades\DB;
use Modules\Cashbook\Support\CashMeta;

/** Nhật ký thao tác riêng của sổ quỹ (cb_audit). */
class AuditService
{
    public function log(string $entity, ?int $id, string $label, string $action, ?string $detail = null): void
    {
        try {
            DB::table('cb_audit')->insert([
                'entity' => $entity, 'entity_id' => $id, 'label' => mb_substr($label, 0, 200), 'action' => $action,
                'detail' => $detail ? mb_substr($detail, 0, 1000) : null, 'actor' => CashMeta::actor(), 'ip' => request()->ip(), 'created_at' => now(),
            ]);
        } catch (\Throwable) { /* nhật ký không được làm hỏng nghiệp vụ */ }
    }

    public function list(array $f, int $perPage)
    {
        $q = DB::table('cb_audit')->orderByDesc('id');
        if (! empty($f['entity'])) $q->where('entity', $f['entity']);
        if (! empty($f['action'])) $q->where('action', $f['action']);
        if (! empty($f['from'])) $q->where('created_at', '>=', $f['from'] . ' 00:00:00');
        if (! empty($f['to'])) $q->where('created_at', '<=', $f['to'] . ' 23:59:59');
        if (! empty($f['search'])) { $like = '%' . $f['search'] . '%'; $q->where(fn ($w) => $w->where('label', 'like', $like)->orWhere('detail', 'like', $like)->orWhere('actor', 'like', $like)); }

        return $q->paginate($perPage);
    }
}
