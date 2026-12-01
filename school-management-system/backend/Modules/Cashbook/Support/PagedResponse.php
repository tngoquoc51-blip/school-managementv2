<?php

namespace Modules\Cashbook\Support;

trait PagedResponse
{
    protected function paged($page, array $extra = []): array
    {
        return [
            'items' => $page->getCollection()->values()->all(),
            'meta' => ['current_page' => $page->currentPage(), 'last_page' => $page->lastPage(), 'per_page' => $page->perPage(), 'total' => $page->total(), 'from' => $page->firstItem(), 'to' => $page->lastItem()],
        ] + $extra;
    }

    protected function per(\Illuminate\Http\Request $r, int $def = 15): int
    {
        return max(5, min((int) $r->query('per_page', $def), 100));
    }
}
