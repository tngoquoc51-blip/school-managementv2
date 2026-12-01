<?php

namespace Modules\Competition\Controllers;

use Illuminate\Http\Request;
use Modules\Competition\Support\CompRepo;

class CriterionController extends BaseController
{
    public function index()
    {
        return $this->success($this->repo->criteria());
    }

    private function rules(): array
    {
        return ['name' => 'required|max:160', 'group_key' => 'required|in:' . implode(',', array_keys(CompRepo::GROUPS)), 'kind' => 'required|in:plus,minus',
            'default_points' => 'required|numeric|min:-50|max:50', 'max_points' => 'required|numeric|min:0.5|max:50', 'description' => 'nullable|max:255', 'sort' => 'nullable|integer'];
    }

    /** Điểm mặc định phải đúng dấu theo loại (cộng > 0, trừ < 0) và không vượt mức tối đa. */
    private function validPoints(Request $r, ?string $auto = null): ?string
    {
        $kind = $r->input('kind'); $def = (float) $r->input('default_points'); $max = (float) $r->input('max_points');
        if ($auto && $auto !== 'none') return null;
        if ($kind === 'plus' && $def <= 0) return 'Tiêu chí cộng điểm phải có điểm mặc định lớn hơn 0';
        if ($kind === 'minus' && $def >= 0) return 'Tiêu chí trừ điểm phải có điểm mặc định nhỏ hơn 0 (ví dụ -2)';
        if (abs($def) > $max) return 'Điểm mặc định không được vượt quá mức tối đa';
        return null;
    }

    public function store(Request $r)
    {
        if ($e = $this->check($r->all(), $this->rules() + ['code' => 'required|max:20|regex:/^[A-Za-z0-9_-]+$/'])) return $e;
        if ($m = $this->validPoints($r)) return $this->error($m, 422);
        $code = strtoupper(trim($r->input('code')));
        if ($this->repo->one('SELECT id FROM sm_cp_criteria WHERE code = ?', [$code])) return $this->error("Mã \"$code\" đã tồn tại", 422);
        $id = $this->repo->insert(
            "INSERT INTO sm_cp_criteria (code, name, group_key, description, kind, default_points, max_points, auto_source, active, is_system, sort) VALUES (?,?,?,?,?,?,?,'none',1,0,?)",
            [$code, trim($r->input('name')), $r->input('group_key'), $this->nullable($r->input('description')), $r->input('kind'), $r->input('default_points'), $r->input('max_points'), (int) $r->input('sort', 100)]
        );
        $this->repo->log(null, $this->name($r), 'criterion.create', "Thêm tiêu chí {$code} – " . trim($r->input('name')));
        return $this->success($this->repo->criterion($id), 'Đã thêm tiêu chí', 201);
    }

    public function update(Request $r, int $id)
    {
        $k = $this->repo->criterion($id);
        if (! $k) return $this->error('Không tìm thấy tiêu chí', 404);
        if ($e = $this->check($r->all(), $this->rules())) return $e;
        if ($k['used'] && $k['kind'] !== $r->input('kind')) return $this->error('Tiêu chí đã có bản ghi điểm, không đổi loại cộng/trừ được', 422);
        if ($m = $this->validPoints($r, $k['auto_source'])) return $this->error($m, 422);
        $this->repo->exec('UPDATE sm_cp_criteria SET name=?, group_key=?, description=?, kind=?, default_points=?, max_points=?, sort=? WHERE id=?',
            [trim($r->input('name')), $r->input('group_key'), $this->nullable($r->input('description')), $r->input('kind'), $r->input('default_points'), $r->input('max_points'), (int) $r->input('sort', $k['sort']), $id]);
        $this->repo->log(null, $this->name($r), 'criterion.update', "Sửa tiêu chí {$k['code']}");
        return $this->success($this->repo->criterion($id), 'Đã cập nhật tiêu chí');
    }

    public function toggle(Request $r, int $id)
    {
        $k = $this->repo->criterion($id);
        if (! $k) return $this->error('Không tìm thấy tiêu chí', 404);
        $to = $k['active'] ? 0 : 1;
        $this->repo->exec('UPDATE sm_cp_criteria SET active = ? WHERE id = ?', [$to, $id]);
        $this->repo->log(null, $this->name($r), 'criterion.toggle', ($to ? 'Bật' : 'Ẩn') . " tiêu chí {$k['code']}");
        return $this->success($this->repo->criterion($id), $to ? 'Đã bật tiêu chí' : 'Đã ẩn tiêu chí');
    }

    public function destroy(Request $r, int $id)
    {
        $k = $this->repo->criterion($id);
        if (! $k) return $this->error('Không tìm thấy tiêu chí', 404);
        if ((int) $k['is_system']) return $this->error('Tiêu chí hệ thống không xoá được, bạn có thể ẩn đi', 422);
        if ((int) $k['used']) return $this->error("Tiêu chí đã được dùng {$k['used']} lần, chỉ có thể ẩn", 422);
        $this->repo->exec('DELETE FROM sm_cp_criteria WHERE id = ?', [$id]);
        $this->repo->log(null, $this->name($r), 'criterion.delete', "Xoá tiêu chí {$k['code']}");
        return $this->success(null, 'Đã xoá tiêu chí');
    }
}
