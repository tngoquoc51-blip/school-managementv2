<?php

namespace App\Http\Controllers\Api\Bgh;

use App\Services\Hr\HrService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

/** API Nhân sự của Ban Giám hiệu: /api/gv/hr/... (HT / PHT / Quản trị – NoticeAccess). */
class HrController extends BasePlanController
{
    public function __construct(private HrService $svc) {}

    private function who(Request $r): array
    {
        $s = (array) $r->attributes->get('sm_staff');

        return ['id' => isset($s['id']) ? (int) $s['id'] : null, 'name' => $s['name'] ?? 'Ban Giám hiệu'];
    }

    private function keys(string $k): array
    {
        return array_keys(config("school_hr.$k"));
    }

    private function empRules(bool $partial): array
    {
        $req = $partial ? ['sometimes', 'required'] : ['required'];

        return [
            'full_name' => array_merge($req, ['string', 'max:120']), 'code' => ['nullable', 'string', 'max:20'],
            'gender' => ['nullable', Rule::in(['Nam', 'Nữ'])], 'birth_date' => ['nullable', 'date', 'before:today'], 'id_number' => ['nullable', 'string', 'max:20'],
            'phone' => ['nullable', 'string', 'max:20'], 'email' => ['nullable', 'email', 'max:120'], 'address' => ['nullable', 'string', 'max:255'], 'hometown' => ['nullable', 'string', 'max:255'],
            'ethnicity' => ['nullable', 'string', 'max:40'], 'religion' => ['nullable', 'string', 'max:40'],
            'category' => ['sometimes', Rule::in($this->keys('categories'))], 'position' => ['nullable', 'string', 'max:100'], 'department' => ['nullable', 'string', 'max:120'],
            'subject_name' => ['nullable', 'string', 'max:80'], 'employment_type' => ['sometimes', Rule::in($this->keys('employment_types'))],
            'joined_at' => ['nullable', 'date'], 'career_start_year' => ['nullable', 'integer', 'between:1960,2100'], 'degree_level' => ['nullable', 'string', 'max:40'], 'major' => ['nullable', 'string', 'max:120'],
            'salary_coef' => ['nullable', 'numeric', 'between:0,20'], 'salary_grade' => ['nullable', 'integer', 'between:0,30'],
            'emergency_contact_name' => ['nullable', 'string', 'max:100'], 'emergency_contact_phone' => ['nullable', 'string', 'max:20'], 'emergency_contact_relation' => ['nullable', 'string', 'max:50'],
            'note' => ['nullable', 'string', 'max:3000'],
        ];
    }

    public function options(): JsonResponse
    {
        return $this->ok($this->svc->options());
    }

    public function stats(): JsonResponse
    {
        return $this->ok($this->svc->stats());
    }

    public function sync(Request $r): JsonResponse
    {
        return $this->run(fn () => $this->ok($this->svc->sync($this->who($r)), 'Đã đồng bộ nhân sự từ danh sách giáo viên và tài khoản.'));
    }

    public function departments(): JsonResponse
    {
        return $this->ok($this->svc->departments());
    }

    public function workload(): JsonResponse
    {
        return $this->ok($this->svc->workload());
    }

    public function index(Request $r): JsonResponse
    {
        $f = $r->only(['q', 'category', 'department', 'employment_type', 'gender', 'degree_level', 'status', 'flag', 'sort', 'page', 'per_page']) + ['all' => $r->boolean('all'), 'include_left' => $r->boolean('include_left')];
        $res = $this->svc->list($f);

        return $this->ok($res['rows'], 'OK', ['meta' => $res['meta']]);
    }

    public function show(int $id): JsonResponse
    {
        return $this->run(fn () => $this->ok($this->svc->show($id)));
    }

    public function store(Request $r): JsonResponse
    {
        return $this->run(function () use ($r) {
            $d = $r->validate($this->empRules(false), $this->messages());

            return $this->ok(['id' => $this->svc->store($d, $this->who($r))], 'Đã thêm nhân sự.', [], 201);
        });
    }

    public function update(Request $r, int $id): JsonResponse
    {
        return $this->run(function () use ($r, $id) {
            $d = $r->validate($this->empRules(true), $this->messages());
            $this->svc->update($id, $d, $this->who($r));

            return $this->ok(null, 'Đã cập nhật hồ sơ.');
        });
    }

    public function destroy(Request $r, int $id): JsonResponse
    {
        return $this->run(function () use ($r, $id) {
            $this->svc->destroy($id, $this->who($r));

            return $this->ok(null, 'Đã xóa hồ sơ nhân sự.');
        });
    }

    public function status(Request $r, int $id): JsonResponse
    {
        return $this->run(function () use ($r, $id) {
            $d = $r->validate(['status' => ['required', Rule::in($this->keys('statuses'))], 'date' => 'nullable|date', 'note' => 'nullable|string|max:255'], $this->messages());
            $this->svc->setStatus($id, $d['status'], $d['date'] ?? null, $d['note'] ?? null, $this->who($r));

            return $this->ok(null, 'Đã cập nhật trạng thái công tác.');
        });
    }

    public function note(Request $r, int $id): JsonResponse
    {
        return $this->run(function () use ($r, $id) {
            $d = $r->validate(['body' => 'required|string|max:500'], $this->messages());
            $this->svc->note($id, $d['body'], $this->who($r));

            return $this->ok(null, 'Đã ghi chú.', [], 201);
        });
    }

    /* ---- hợp đồng ---- */

    public function contracts(Request $r): JsonResponse
    {
        return $this->ok(...$this->pair($this->svc->listContracts($r->only(['status', 'type', 'employee_id', 'q']) + ['expiring' => $r->boolean('expiring')])));
    }

    public function addContract(Request $r, int $id): JsonResponse
    {
        return $this->run(function () use ($r, $id) {
            $d = $r->validate(['type' => ['required', Rule::in($this->keys('contract_types'))], 'code' => 'nullable|string|max:30', 'start_date' => 'required|date', 'end_date' => 'nullable|date',
                'position' => 'nullable|string|max:100', 'salary_coef' => 'nullable|numeric|between:0,20', 'note' => 'nullable|string|max:255'], $this->messages());

            return $this->ok(['id' => $this->svc->addContract($id, $d, $this->who($r))], 'Đã lập hợp đồng.', [], 201);
        });
    }

    public function renewContract(Request $r, int $cid): JsonResponse
    {
        return $this->run(function () use ($r, $cid) {
            $d = $r->validate(['end_date' => 'required|date', 'note' => 'nullable|string|max:255'], $this->messages());
            $this->svc->renewContract($cid, $d['end_date'], $d['note'] ?? null, $this->who($r));

            return $this->ok(null, 'Đã gia hạn hợp đồng.');
        });
    }

    public function terminateContract(Request $r, int $cid): JsonResponse
    {
        return $this->run(function () use ($r, $cid) {
            $d = $r->validate(['note' => 'required|string|max:255'], $this->messages());
            $this->svc->terminateContract($cid, $d['note'], $this->who($r));

            return $this->ok(null, 'Đã chấm dứt hợp đồng.');
        });
    }

    /* ---- nghỉ phép ---- */

    public function leaves(Request $r): JsonResponse
    {
        return $this->ok(...$this->pair($this->svc->listLeaves($r->only(['status', 'type', 'employee_id', 'from', 'to', 'q']))));
    }

    public function addLeave(Request $r, int $id): JsonResponse
    {
        return $this->run(function () use ($r, $id) {
            $d = $r->validate(['type' => ['required', Rule::in($this->keys('leave_types'))], 'from_date' => 'required|date', 'to_date' => 'required|date', 'days' => 'nullable|numeric|between:0.5,365',
                'reason' => 'nullable|string|max:500', 'auto_approve' => 'sometimes|boolean'], $this->messages());

            return $this->ok(['id' => $this->svc->addLeave($id, $d, $this->who($r))], ! empty($d['auto_approve']) ? 'Đã ghi nhận nghỉ phép.' : 'Đã tạo đơn nghỉ, chờ duyệt.', [], 201);
        });
    }

    public function reviewLeave(Request $r, int $lid): JsonResponse
    {
        return $this->run(function () use ($r, $lid) {
            $d = $r->validate(['action' => 'required|in:approve,reject', 'note' => 'nullable|string|max:255', 'substitute_id' => 'nullable|integer'], $this->messages());
            $this->svc->reviewLeave($lid, $d['action'], $d['note'] ?? null, $d['substitute_id'] ?? null, $this->who($r));

            return $this->ok(null, $d['action'] === 'approve' ? 'Đã duyệt đơn nghỉ.' : 'Đã từ chối đơn nghỉ.');
        });
    }

    public function cancelLeave(Request $r, int $lid): JsonResponse
    {
        return $this->run(function () use ($r, $lid) {
            $this->svc->cancelLeave($lid, $this->who($r));

            return $this->ok(null, 'Đã hủy đơn nghỉ.');
        });
    }

    public function substitutes(int $lid): JsonResponse
    {
        return $this->run(fn () => $this->ok($this->svc->substitutes($lid)));
    }

    /* ---- chứng chỉ ---- */

    public function addCert(Request $r, int $id): JsonResponse
    {
        return $this->run(function () use ($r, $id) {
            $d = $r->validate(['type' => ['required', Rule::in($this->keys('cert_types'))], 'title' => 'required|string|max:160', 'organization' => 'nullable|string|max:160', 'issued_year' => 'nullable|integer|between:1960,2100',
                'expires_at' => 'nullable|date', 'note' => 'nullable|string|max:255', 'level' => 'nullable|string|max:40'], $this->messages());

            return $this->ok(['id' => $this->svc->addCert($id, $d, $this->who($r))], 'Đã thêm chứng chỉ.', [], 201);
        });
    }

    public function updateCert(Request $r, int $cid): JsonResponse
    {
        return $this->run(function () use ($r, $cid) {
            $d = $r->validate(['type' => ['sometimes', Rule::in($this->keys('cert_types'))], 'title' => 'sometimes|required|string|max:160', 'organization' => 'nullable|string|max:160', 'issued_year' => 'nullable|integer',
                'expires_at' => 'nullable|date', 'note' => 'nullable|string|max:255'], $this->messages());
            $this->svc->updateCert($cid, $d);

            return $this->ok(null, 'Đã cập nhật chứng chỉ.');
        });
    }

    public function deleteCert(Request $r, int $cid): JsonResponse
    {
        $this->svc->deleteCert($cid, $this->who($r));

        return $this->ok(null, 'Đã xóa chứng chỉ.');
    }

    /* ---- đánh giá ---- */

    public function evaluations(Request $r): JsonResponse
    {
        return $this->ok($this->svc->listEvaluations($r->only(['school_year', 'term', 'rating', 'department', 'q'])));
    }

    public function saveEvaluation(Request $r, int $id): JsonResponse
    {
        return $this->run(function () use ($r, $id) {
            $d = $r->validate(['school_year' => ['required', 'regex:/^\d{4}-\d{4}$/'], 'term' => ['sometimes', Rule::in($this->keys('terms'))], 'score' => 'nullable|numeric|between:0,10',
                'rating' => ['nullable', Rule::in($this->keys('ratings'))], 'strengths' => 'nullable|string|max:2000', 'improvements' => 'nullable|string|max:2000'], $this->messages());

            return $this->ok(['id' => $this->svc->saveEvaluation($id, $d, $this->who($r))], 'Đã lưu đánh giá.', [], 201);
        });
    }

    public function deleteEvaluation(Request $r, int $vid): JsonResponse
    {
        $this->svc->deleteEvaluation($vid, $this->who($r));

        return $this->ok(null, 'Đã xóa đánh giá.');
    }

    /* ---- khen thưởng / kỷ luật ---- */

    public function addRecord(Request $r, int $id): JsonResponse
    {
        return $this->run(function () use ($r, $id) {
            $d = $r->validate(['kind' => ['required', Rule::in($this->keys('record_kinds'))], 'level' => 'nullable|string|max:12', 'title' => 'required|string|max:200', 'issued_date' => 'nullable|date',
                'decided_by' => 'nullable|string|max:120', 'note' => 'nullable|string|max:500'], $this->messages());

            return $this->ok(['id' => $this->svc->addRecord($id, $d, $this->who($r))], 'Đã ghi nhận.', [], 201);
        });
    }

    public function deleteRecord(Request $r, int $rid): JsonResponse
    {
        $this->svc->deleteRecord($rid, $this->who($r));

        return $this->ok(null, 'Đã xóa.');
    }

    /** Tách ['rows'=>..,'summary'=>..] thành đối số cho ok(). */
    private function pair(array $res): array
    {
        return [$res['rows'], 'OK', ['meta' => ['summary' => $res['summary']]]];
    }
}
