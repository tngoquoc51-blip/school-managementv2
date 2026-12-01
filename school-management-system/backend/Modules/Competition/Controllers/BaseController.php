<?php

namespace Modules\Competition\Controllers;

use App\Core\Traits\ApiResponse;
use Illuminate\Http\Request;
use Illuminate\Routing\Controller;
use Illuminate\Support\Facades\Validator;
use Modules\Competition\Support\CompRepo;

/** Lớp nền: người thao tác (do BghAccess gắn vào request), kiểm tra dữ liệu, kỳ thi đua đang chọn. */
abstract class BaseController extends Controller
{
    use ApiResponse;

    public function __construct(protected CompRepo $repo) {}

    protected function me(Request $r): array
    {
        return $r->attributes->get('log_actor') ?? ['id' => null, 'full_name' => 'Hệ thống', 'role' => null, 'can_admin' => false];
    }

    protected function name(Request $r): string
    {
        return (string) ($this->me($r)['full_name'] ?? 'Hệ thống');
    }

    /** Trả null nếu hợp lệ, ngược lại trả response 422 với thông báo đầu tiên. */
    protected function check(array $data, array $rules, array $messages = [])
    {
        $v = Validator::make($data, $rules, $messages + [
            'required' => ':attribute là bắt buộc', 'date' => ':attribute không đúng định dạng ngày',
            'in' => ':attribute không hợp lệ', 'max' => ':attribute quá dài hoặc quá lớn', 'integer' => ':attribute phải là số nguyên',
            'numeric' => ':attribute phải là số', 'min' => ':attribute quá nhỏ', 'array' => ':attribute không hợp lệ',
        ], [
            'name' => 'Tên', 'kind' => 'Loại kỳ', 'start_date' => 'Ngày bắt đầu', 'end_date' => 'Ngày kết thúc', 'base_score' => 'Điểm gốc',
            'code' => 'Mã tiêu chí', 'group_key' => 'Nhóm', 'default_points' => 'Điểm mặc định', 'max_points' => 'Điểm tối đa', 'criterion_id' => 'Tiêu chí',
            'points' => 'Số điểm', 'event_date' => 'Ngày ghi nhận', 'note' => 'Ghi chú', 'class_id' => 'Lớp', 'title' => 'Danh hiệu', 'award_type' => 'Loại khen thưởng',
        ]);
        if ($v->fails()) {
            return $this->error($v->errors()->first(), 422);
        }
        return null;
    }

    protected function nullable($v)
    {
        $v = is_string($v) ? trim($v) : $v;
        return $v === '' ? null : $v;
    }

    /** Lấy kỳ theo ?period_id (hoặc kỳ mặc định của năm học). Trả [kỳ|null, response|null]. */
    protected function pickPeriod(Request $r, bool $required = true): array
    {
        if (! $this->repo->ready()) {
            return [null, $this->error('Chưa tạo bảng Thi đua. Hãy chạy file 08_competition.sql trong HeidiSQL.', 503)];
        }
        $id = (int) $r->query('period_id', 0);
        if (! $id) {
            $y = $this->repo->year();
            $id = $y ? (int) $this->repo->defaultPeriod((int) $y['id']) : 0;
        }
        if (! $id) {
            return [null, $required ? $this->error('Chưa có kỳ thi đua nào. Hãy tạo kỳ ở mục "Kỳ thi đua".', 404) : null];
        }
        $p = $this->repo->period($id);
        if (! $p) return [null, $this->error('Không tìm thấy kỳ thi đua', 404)];
        return [$p, null];
    }
}