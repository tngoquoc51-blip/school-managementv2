<?php

namespace Modules\ExamSched\Controllers;

use App\Core\Traits\ApiResponse;
use Illuminate\Http\Request;
use Illuminate\Routing\Controller;
use Illuminate\Support\Facades\Validator;
use Modules\ExamSched\Support\ExamRepo;

abstract class BaseController extends Controller
{
    use ApiResponse;

    public function __construct(protected ExamRepo $repo)
    {
    }

    protected function me(Request $r): array
    {
        return $r->attributes->get('log_actor') ?? ['id' => 0, 'full_name' => 'Hệ thống', 'role' => 'academic', 'can_admin' => false];
    }

    protected function name(Request $r): string
    {
        $m = $this->me($r);
        return (string) ($m['full_name'] ?: ($m['username'] ?? 'Giáo vụ'));
    }

    protected function check(array $data, array $rules, array $attrs = [])
    {
        $v = Validator::make($data, $rules, [], $attrs);
        return $v->fails() ? $this->error($v->errors()->first(), 422) : null;
    }

    /** Chạy một thao tác nghiệp vụ; lỗi nghiệp vụ (RuntimeException) trả 422 với thông điệp tiếng Việt. */
    protected function run(callable $fn, string $msg = '', int $code = 200)
    {
        try {
            $res = $fn();
        } catch (\RuntimeException $e) {
            return $this->error($e->getMessage(), 422);
        }
        return $this->success($res, $msg, $code);
    }

    protected function csv(string $name, string $body)
    {
        return response($body, 200, ['Content-Type' => 'text/csv; charset=UTF-8', 'Content-Disposition' => 'attachment; filename="' . $name . '"']);
    }
}
