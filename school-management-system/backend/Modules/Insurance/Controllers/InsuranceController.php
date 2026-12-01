<?php

namespace Modules\Insurance\Controllers;

use App\Core\Traits\ApiResponse;
use App\Http\Controllers\Controller;
use DomainException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\ValidationException;
use Modules\Accountant\Middleware\StaffTokenAuth;
use Modules\Insurance\Services\InsuranceService;

/**
 * API Bảo hiểm y tế học sinh: /api/v1/insurance/...
 * Quyền do middleware StaffTokenAuth quyết định:
 *   :read  -> kế toán, hiệu trưởng, hiệu phó, quản trị (xem + xuất file)
 *   :write -> kế toán, quản trị (thao tác ghi dữ liệu)
 */
class InsuranceController extends Controller
{
    use ApiResponse;

    private const MESSAGES = [
        'required' => 'Vui lòng nhập :attribute.', 'integer' => ':attribute phải là số nguyên.', 'numeric' => ':attribute phải là số.',
        'min' => ':attribute không hợp lệ (giá trị/độ dài tối thiểu :min).', 'max' => ':attribute không hợp lệ (giá trị/độ dài tối đa :max).',
        'in' => ':attribute không hợp lệ.', 'date' => ':attribute không phải ngày hợp lệ.', 'array' => ':attribute không hợp lệ.',
        'string' => ':attribute không hợp lệ.', 'boolean' => ':attribute không hợp lệ.', 'regex' => ':attribute sai định dạng.',
    ];
    private const ATTRS = [
        'campaign_id' => 'đợt tham gia', 'school_year_id' => 'năm học', 'name' => 'tên', 'months' => 'số tháng', 'amount' => 'số tiền',
        'method' => 'phương thức thanh toán', 'enrollment_id' => 'hồ sơ', 'reason' => 'lý do', 'code' => 'mã', 'label' => 'tên nhóm',
        'student_pay_percent' => '% học sinh đóng', 'subject' => 'tiêu đề', 'body' => 'nội dung', 'target' => 'nhóm nhận', 'ids' => 'danh sách hồ sơ',
        'bhxh_ref' => 'số biên nhận BHXH', 'status' => 'trạng thái', 'base_salary' => 'lương cơ sở', 'rate_percent' => 'tỷ lệ đóng',
    ];

    public function __construct(private InsuranceService $svc) {}

    // ------------------------------------------------------------ helpers
    private function actor(Request $r): string
    {
        $s = $r->attributes->get('staff');
        if (!$s) return 'Hệ thống';
        $prefix = ($s->role ?? '') === 'accountant' ? 'Kế toán ' : '';
        return mb_substr($prefix . ($s->full_name ?? 'Hệ thống'), 0, 80);
    }

    private function canWrite(Request $r): bool
    {
        $s = $r->attributes->get('staff');
        return $s && in_array($s->role ?? '', StaffTokenAuth::WRITE_ROLES, true);
    }

    private function v(Request $r, array $rules): array
    {
        return Validator::make($r->all(), $rules, self::MESSAGES, self::ATTRS)->validate();
    }

    /** Bọc xử lý: lỗi nghiệp vụ / lỗi nhập liệu -> JSON 422 có thông báo tiếng Việt. */
    private function run(callable $fn): JsonResponse
    {
        try {
            return $this->success($fn());
        } catch (ValidationException $e) {
            return $this->error($e->validator->errors()->first(), 422, $e->errors());
        } catch (DomainException $e) {
            return $this->error($e->getMessage(), 422);
        }
    }

    // ------------------------------------------------------------ đọc
    public function meta(Request $r)
    {
        return $this->run(fn () => $this->svc->meta() + ['can_write' => $this->canWrite($r), 'me' => $this->actor($r)]);
    }

    public function classes(Request $r)
    {
        return $this->run(fn () => $this->svc->classes((int) $r->query('campaign_id')));
    }

    public function campaigns(Request $r)
    {
        return $this->run(fn () => $this->svc->listCampaigns($r->integer('school_year_id') ?: null));
    }

    public function stats(Request $r)
    {
        return $this->run(fn () => $this->svc->stats((int) $r->query('campaign_id')));
    }

    public function enrollments(Request $r)
    {
        return $this->run(fn () => $this->svc->listEnrollments($r->all()));
    }

    public function showEnrollment(int $id)
    {
        return $this->run(fn () => $this->svc->showEnrollment($id));
    }

    public function studentHistory(int $id)
    {
        return $this->run(fn () => $this->svc->studentHistory($id));
    }

    public function searchStudents(Request $r)
    {
        return $this->run(fn () => $this->svc->searchStudents((int) $r->query('campaign_id'), (string) $r->query('q')));
    }

    public function payments(Request $r)
    {
        return $this->run(fn () => $this->svc->listPayments($r->all()));
    }

    public function submissions(Request $r)
    {
        return $this->run(fn () => $this->svc->listSubmissions((int) $r->query('campaign_id')));
    }

    public function eligible(Request $r)
    {
        return $this->run(fn () => $this->svc->eligible((int) $r->query('campaign_id')));
    }

    public function showSubmission(int $id)
    {
        return $this->run(fn () => $this->svc->showSubmission($id));
    }

    public function cards(Request $r)
    {
        return $this->run(fn () => $this->svc->listCards($r->all()));
    }

    public function groups()
    {
        return $this->run(fn () => DB::table('sm_bhyt_groups')->orderBy('sort_order')->orderBy('id')->get());
    }

    public function logs(Request $r)
    {
        return $this->run(fn () => $this->svc->logs($r->all()));
    }

    public function reminderPreview(Request $r)
    {
        $d = $this->v($r, ['campaign_id' => 'required|integer', 'target' => 'required|in:unpaid,pending,missing']);
        return $this->run(fn () => $this->svc->reminderPreview((int) $d['campaign_id'], $d['target']));
    }

    public function export(Request $r)
    {
        $what = in_array($r->query('what'), ['enrollments', 'payments', 'submission'], true) ? $r->query('what') : 'enrollments';
        try {
            [$head, $rows] = $this->svc->exportRows($what, (int) $r->query('campaign_id'), $r->integer('id') ?: null);
        } catch (DomainException $e) {
            return $this->error($e->getMessage(), 422);
        }
        $name = "bhyt-$what-" . now()->format('Ymd-His') . '.csv';
        return response()->streamDownload(function () use ($head, $rows) {
            $out = fopen('php://output', 'w');
            fwrite($out, "\xEF\xBB\xBF"); // BOM để Excel đọc đúng tiếng Việt
            fputcsv($out, $head);
            foreach ($rows as $row) fputcsv($out, array_values((array) $row));
            fclose($out);
        }, $name, ['Content-Type' => 'text/csv; charset=UTF-8']);
    }

    // ------------------------------------------------------------ ghi: đợt tham gia
    public function saveCampaign(Request $r, ?int $id = null)
    {
        $d = $this->v($r, [
            'school_year_id' => 'required|integer', 'name' => 'required|string|min:3|max:160', 'months' => 'required|integer',
            'card_from' => 'nullable|date', 'card_to' => 'nullable|date', 'open_date' => 'nullable|date', 'close_date' => 'nullable|date',
            'note' => 'nullable|string|max:255', 'use_current_rate' => 'nullable|boolean',
        ]);
        return $this->run(fn () => $this->svc->saveCampaign($d, $id, $this->actor($r)));
    }

    public function campaignStatus(Request $r, int $id)
    {
        $d = $this->v($r, ['status' => 'required|in:draft,open,closed']);
        return $this->run(fn () => $this->svc->setCampaignStatus($id, $d['status'], $this->actor($r)));
    }

    public function recalc(Request $r, int $id)
    {
        return $this->run(fn () => $this->svc->recalcCampaign($id, $this->actor($r)));
    }

    public function generate(Request $r, int $id)
    {
        return $this->run(fn () => $this->svc->generate($id, $this->actor($r)));
    }

    // ------------------------------------------------------------ ghi: hồ sơ
    public function updateEnrollment(Request $r, int $id)
    {
        $d = $this->v($r, [
            'participation' => 'nullable|in:pending,school,other,declined', 'group_id' => 'nullable|integer', 'months' => 'nullable|integer',
            'citizen_id' => 'nullable|string|max:20', 'hospital_code' => 'nullable|string|max:12', 'hospital_name' => 'nullable|string|max:120',
            'other_card_no' => 'nullable|string|max:20', 'other_card_to' => 'nullable|date', 'other_source' => 'nullable|string|max:120',
            'note' => 'nullable|string|max:255',
        ]);
        return $this->run(fn () => $this->svc->updateEnrollment($id, $d, $this->actor($r)));
    }

    public function bulkEnrollments(Request $r)
    {
        $d = $this->v($r, [
            'ids' => 'required|array|min:1|max:500', 'ids.*' => 'integer', 'action' => 'required|in:set_participation,set_group',
            'value' => 'required', 'reason' => 'nullable|string|max:120',
        ]);
        return $this->run(fn () => $this->svc->bulkEnrollments($d['ids'], $d['action'], $d['value'], $d['reason'] ?? null, $this->actor($r)));
    }

    public function bulkHospital(Request $r)
    {
        $d = $this->v($r, ['ids' => 'required|array|min:1|max:1000', 'ids.*' => 'integer', 'hospital_code' => 'required|string|max:12', 'hospital_name' => 'nullable|string|max:120']);
        return $this->run(fn () => $this->svc->bulkHospital($d['ids'], $d['hospital_code'], $d['hospital_name'] ?? '', $this->actor($r)));
    }

    public function importInfo(Request $r)
    {
        $d = $this->v($r, [
            'campaign_id' => 'required|integer', 'lines' => 'required|array|min:1|max:1500', 'lines.*.student_code' => 'required|string|max:20',
            'lines.*.citizen_id' => 'nullable|string|max:20', 'lines.*.hospital_code' => 'nullable|string|max:12', 'lines.*.hospital_name' => 'nullable|string|max:120',
        ]);
        return $this->run(fn () => $this->svc->importInfo((int) $d['campaign_id'], $d['lines'], $this->actor($r)));
    }

    // ------------------------------------------------------------ ghi: thu tiền
    public function collect(Request $r)
    {
        $d = $this->v($r, [
            'enrollment_id' => 'required|integer', 'amount' => 'required|integer|min:1000', 'method' => 'required|in:cash,bank_transfer,card,ewallet',
            'reference' => 'nullable|string|max:60', 'payer_note' => 'nullable|string|max:255',
        ]);
        return $this->run(fn () => $this->svc->collect($d, $this->actor($r)));
    }

    public function cancelPayment(Request $r, int $id)
    {
        $d = $this->v($r, ['reason' => 'required|string|min:3|max:255']);
        return $this->run(fn () => $this->svc->cancelPayment($id, $d['reason'], $this->actor($r)));
    }

    // ------------------------------------------------------------ ghi: bảng kê nộp BHXH
    public function createSubmission(Request $r)
    {
        $d = $this->v($r, [
            'campaign_id' => 'required|integer', 'name' => 'nullable|string|max:160', 'note' => 'nullable|string|max:255',
            'enrollment_ids' => 'nullable|array', 'enrollment_ids.*' => 'integer', 'include_incomplete' => 'nullable|boolean',
        ]);
        return $this->run(fn () => $this->svc->createSubmission($d, $this->actor($r)));
    }

    public function removeFromSubmission(Request $r, int $id, int $enrollmentId)
    {
        return $this->run(fn () => $this->svc->removeFromSubmission($id, $enrollmentId, $this->actor($r)));
    }

    public function sendSubmission(Request $r, int $id)
    {
        $d = $this->v($r, ['bhxh_ref' => 'nullable|string|max:60']);
        return $this->run(fn () => $this->svc->sendSubmission($id, $d['bhxh_ref'] ?? null, $this->actor($r)));
    }

    public function confirmSubmission(Request $r, int $id)
    {
        $d = $this->v($r, ['bhxh_ref' => 'required|string|min:2|max:60']);
        return $this->run(fn () => $this->svc->confirmSubmission($id, $d['bhxh_ref'], $this->actor($r)));
    }

    public function deleteSubmission(Request $r, int $id)
    {
        return $this->run(fn () => $this->svc->deleteSubmission($id, $this->actor($r)));
    }

    // ------------------------------------------------------------ ghi: thẻ
    public function issueCards(Request $r)
    {
        $d = $this->v($r, [
            'campaign_id' => 'required|integer', 'items' => 'required|array|min:1|max:1000',
            'items.*.enrollment_id' => 'nullable|integer', 'items.*.student_code' => 'nullable|string|max:20',
            'items.*.card_no' => 'required|string|max:30', 'items.*.card_from' => 'nullable|date', 'items.*.card_to' => 'nullable|date',
        ]);
        return $this->run(fn () => $this->svc->issueCards((int) $d['campaign_id'], $d['items'], $this->actor($r)));
    }

    public function handover(Request $r)
    {
        $d = $this->v($r, ['ids' => 'required|array|min:1|max:500', 'ids.*' => 'integer']);
        return $this->run(fn () => $this->svc->handover($d['ids'], $this->actor($r)));
    }

    // ------------------------------------------------------------ ghi: nhắc phụ huynh
    public function remind(Request $r)
    {
        $d = $this->v($r, [
            'campaign_id' => 'required|integer', 'target' => 'required|in:unpaid,pending,missing',
            'subject' => 'required|string|min:3|max:120', 'body' => 'required|string|min:5|max:1500',
        ]);
        return $this->run(fn () => $this->svc->remind((int) $d['campaign_id'], $d['target'], $d['subject'], $d['body'], $this->actor($r)));
    }

    // ------------------------------------------------------------ ghi: cấu hình
    public function saveGroup(Request $r, ?int $id = null)
    {
        $d = $this->v($r, [
            'code' => 'required|string|min:2|max:30', 'label' => 'required|string|min:3|max:120', 'description' => 'nullable|string|max:255',
            'student_pay_percent' => 'required|integer|min:0|max:100', 'proof_docs' => 'nullable|string|max:255',
            'waiver_kind' => 'nullable|string|max:30', 'sort_order' => 'nullable|integer',
        ]);
        return $this->run(fn () => $this->svc->saveGroup($d, $id, $this->actor($r)));
    }

    public function toggleGroup(Request $r, int $id)
    {
        return $this->run(fn () => $this->svc->toggleGroup($id, $this->actor($r)));
    }

    public function saveSettings(Request $r)
    {
        $d = $this->v($r, [
            'base_salary' => 'nullable|integer|min:1000000|max:20000000', 'rate_percent' => 'nullable|numeric|min:0.1|max:20',
            'default_months' => 'nullable|integer', 'retain_percent' => 'nullable|numeric|min:0|max:100', 'card_warn_days' => 'nullable|integer|min:1|max:365',
        ]);
        return $this->run(fn () => $this->svc->saveSettings($d, $this->actor($r)));
    }
}
