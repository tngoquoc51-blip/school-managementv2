<?php

namespace Modules\AccDash\Controllers;

use App\Core\Traits\ApiResponse;
use Illuminate\Http\Request;
use Illuminate\Routing\Controller;
use Illuminate\Support\Facades\Validator;
use Modules\AccDash\Support\AccRepo;

abstract class BaseController extends Controller
{
    use ApiResponse;

    public function __construct(protected AccRepo $repo)
    {
    }

    protected function me(Request $r): array
    {
        return $r->attributes->get('log_actor') ?? ['id' => 0, 'full_name' => 'Hệ thống', 'role' => 'accountant', 'can_admin' => false];
    }

    protected function name(Request $r): string
    {
        $m = $this->me($r);
        return (string) ($m['full_name'] ?: $m['username'] ?? 'Kế toán');
    }

    /** Chặn thao tác ghi với tài khoản chỉ có quyền xem (Phó hiệu trưởng). */
    protected function denyWrite(Request $r)
    {
        return ($this->me($r)['can_admin'] ?? false) ? null : $this->error('Tài khoản của bạn chỉ có quyền xem. Thao tác này dành cho Kế toán / Hiệu trưởng.', 403);
    }

    protected function check(array $data, array $rules, array $attrs = [])
    {
        $v = Validator::make($data, $rules, [], $attrs);
        return $v->fails() ? $this->error($v->errors()->first(), 422) : null;
    }

    protected function year(Request $r): int
    {
        return $this->repo->yearId($r->query('year_id'));
    }

    protected function page(Request $r, int $max = 100): array
    {
        return [max(1, (int) $r->query('page', 1)), min($max, max(5, (int) $r->query('per_page', 20)))];
    }

    protected function csv(string $name, string $body)
    {
        return response($body, 200, ['Content-Type' => 'text/csv; charset=UTF-8', 'Content-Disposition' => 'attachment; filename="' . $name . '"']);
    }
}
