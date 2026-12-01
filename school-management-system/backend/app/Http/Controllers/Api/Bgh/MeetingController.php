<?php

namespace App\Http\Controllers\Api\Bgh;

use App\Services\Meetings\MeetingService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

/** API Lịch công tác & Họp của Ban Giám hiệu: /api/gv/meetings/... (quyền: Hiệu trưởng / Phó HT / Quản trị – NoticeAccess). */
class MeetingController extends BasePlanController
{
    public function __construct(private MeetingService $svc) {}

    private function who(Request $r): array
    {
        $s = (array) $r->attributes->get('sm_staff');

        return ['id' => isset($s['id']) ? (int) $s['id'] : null, 'name' => $s['name'] ?? 'Ban Giám hiệu'];
    }

    private function keys(string $k): array
    {
        return array_keys(config("school_meetings.$k"));
    }

    private function rules(bool $partial = false): array
    {
        $req = $partial ? ['sometimes', 'required'] : ['required'];

        return [
            'title' => array_merge($req, ['string', 'max:255']),
            'type' => ['sometimes', Rule::in($this->keys('types'))],
            'priority' => ['sometimes', Rule::in($this->keys('priorities'))],
            'mode' => ['sometimes', Rule::in($this->keys('modes'))],
            'starts_at' => array_merge($partial ? ['sometimes'] : ['required'], ['date']),
            'ends_at' => array_merge($partial ? ['sometimes'] : ['required'], ['date']),
            'location' => ['nullable', 'string', 'max:191'],
            'room_id' => ['nullable', 'integer'],
            'online_url' => ['nullable', 'string', 'max:500'],
            'department' => ['nullable', 'string', 'max:120'],
            'plan_id' => ['nullable', 'integer'],
            'chair_name' => ['nullable', 'string', 'max:120'],
            'secretary_name' => ['nullable', 'string', 'max:120'],
            'description' => ['nullable', 'string', 'max:5000'],
            'remind_minutes' => ['nullable', 'integer', 'between:0,10080'],
            'recurrence' => ['sometimes', Rule::in($this->keys('recurrences'))],
            'repeat_count' => ['nullable', 'integer', 'between:2,26'],
            'force' => ['sometimes', 'boolean'],
            'notify' => ['sometimes', 'boolean'],
            'attendees' => ['sometimes', 'array', 'max:300'],
            'attendees.*.name' => ['required_with:attendees', 'string', 'max:120'],
            'attendees.*.staff_id' => ['nullable', 'integer'],
            'attendees.*.role' => ['nullable', Rule::in($this->keys('attendee_roles'))],
            'agenda' => ['sometimes', 'array', 'max:60'],
            'agenda.*.title' => ['required_with:agenda', 'string', 'max:255'],
            'agenda.*.duration_min' => ['nullable', 'integer', 'between:1,600'],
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

    public function index(Request $r): JsonResponse
    {
        $f = $r->only(['q', 'status', 'type', 'department', 'priority', 'mode', 'from', 'to', 'view', 'dir', 'page', 'per_page', 'mine']) + ['all' => $r->boolean('all')];
        $res = $this->svc->list($f);

        return $this->ok($res['rows'], 'OK', ['meta' => $res['meta']]);
    }

    public function show(int $id): JsonResponse
    {
        return $this->run(fn () => $this->ok($this->svc->show($id)));
    }

    public function conflicts(Request $r): JsonResponse
    {
        return $this->run(function () use ($r) {
            $d = $r->validate(['starts_at' => 'required|date', 'ends_at' => 'required|date|after:starts_at', 'room_id' => 'nullable|integer', 'attendees' => 'sometimes|array', 'exclude_id' => 'nullable|integer'], $this->messages());

            return $this->ok($this->svc->conflicts($d, $d['exclude_id'] ?? null));
        });
    }

    public function store(Request $r): JsonResponse
    {
        return $this->run(function () use ($r) {
            $d = $r->validate($this->rules(), $this->messages());
            $res = $this->svc->store($d, $this->who($r));

            return $this->ok($res, $res['created'] > 1 ? "Đã tạo {$res['created']} cuộc họp theo lịch lặp." : 'Đã tạo cuộc họp.', [], 201);
        });
    }

    public function update(Request $r, int $id): JsonResponse
    {
        return $this->run(function () use ($r, $id) {
            $d = $r->validate($this->rules(true), $this->messages());
            $this->svc->update($id, $d, $this->who($r));

            return $this->ok(null, 'Đã cập nhật cuộc họp.');
        });
    }

    public function destroy(Request $r, int $id): JsonResponse
    {
        return $this->run(function () use ($r, $id) {
            $this->svc->destroy($id, $this->who($r));

            return $this->ok(null, 'Đã xóa cuộc họp.');
        });
    }

    public function duplicate(Request $r, int $id): JsonResponse
    {
        return $this->run(function () use ($r, $id) {
            $d = $r->validate(['starts_at' => 'required|date'], $this->messages());

            return $this->ok(['id' => $this->svc->duplicate($id, $d['starts_at'], $this->who($r))], 'Đã nhân bản cuộc họp.', [], 201);
        });
    }

    public function transition(Request $r, int $id): JsonResponse
    {
        return $this->run(function () use ($r, $id) {
            $d = $r->validate(['to' => ['required', Rule::in($this->keys('statuses'))], 'note' => 'nullable|string|max:500'], $this->messages());
            $this->svc->transition($id, $d['to'], $d['note'] ?? null, $this->who($r));

            return $this->ok(null, 'Đã cập nhật trạng thái.');
        });
    }

    public function reschedule(Request $r, int $id): JsonResponse
    {
        return $this->run(function () use ($r, $id) {
            $d = $r->validate(['starts_at' => 'required|date', 'ends_at' => 'required|date|after:starts_at', 'reason' => 'nullable|string|max:300', 'force' => 'sometimes|boolean'], $this->messages());
            $this->svc->reschedule($id, $d['starts_at'], $d['ends_at'], $d['reason'] ?? null, (bool) ($d['force'] ?? false), $this->who($r));

            return $this->ok(null, 'Đã dời lịch và thông báo cho người dự.');
        });
    }

    public function notify(Request $r, int $id): JsonResponse
    {
        return $this->run(function () use ($r, $id) {
            $d = $r->validate(['message' => 'nullable|string|max:1000'], $this->messages());
            $this->svc->notify($id, $d['message'] ?? null, $this->who($r));

            return $this->ok(null, 'Đã gửi thông báo cho người dự.');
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

    /* ---- người dự ---- */

    public function addAttendee(Request $r, int $id): JsonResponse
    {
        return $this->run(function () use ($r, $id) {
            $d = $r->validate(['name' => 'required|string|max:120', 'staff_id' => 'nullable|integer', 'position' => 'nullable|string|max:120', 'role' => ['nullable', Rule::in($this->keys('attendee_roles'))]], $this->messages());

            return $this->ok(['id' => $this->svc->addAttendee($id, $d, $this->who($r))], 'Đã thêm người dự.', [], 201);
        });
    }

    public function updateAttendee(Request $r, int $aid): JsonResponse
    {
        return $this->run(function () use ($r, $aid) {
            $d = $r->validate([
                'role' => ['sometimes', Rule::in($this->keys('attendee_roles'))], 'rsvp' => ['sometimes', Rule::in($this->keys('rsvp'))],
                'attendance' => ['sometimes', Rule::in($this->keys('attendance'))], 'note' => 'nullable|string|max:255', 'position' => 'nullable|string|max:120',
            ], $this->messages());
            $this->svc->updateAttendee($aid, $d, $this->who($r));

            return $this->ok(null, 'Đã cập nhật.');
        });
    }

    public function deleteAttendee(Request $r, int $aid): JsonResponse
    {
        return $this->run(function () use ($r, $aid) {
            $this->svc->deleteAttendee($aid, $this->who($r));

            return $this->ok(null, 'Đã bỏ người dự.');
        });
    }

    public function attendance(Request $r, int $id): JsonResponse
    {
        return $this->run(function () use ($r, $id) {
            $d = $r->validate(['all' => ['nullable', Rule::in($this->keys('attendance'))], 'items' => 'sometimes|array', 'items.*.id' => 'required_with:items|integer', 'items.*.attendance' => ['required_with:items', Rule::in($this->keys('attendance'))]], $this->messages());

            return $this->ok(['updated' => $this->svc->bulkAttendance($id, $d, $this->who($r))], 'Đã lưu điểm danh.');
        });
    }

    /* ---- chương trình ---- */

    public function addAgenda(Request $r, int $id): JsonResponse
    {
        return $this->run(function () use ($r, $id) {
            $d = $r->validate(['title' => 'required|string|max:255', 'presenter' => 'nullable|string|max:120', 'duration_min' => 'nullable|integer|between:1,600', 'note' => 'nullable|string|max:500'], $this->messages());

            return $this->ok(['id' => $this->svc->addAgenda($id, $d, $this->who($r))], 'Đã thêm nội dung.', [], 201);
        });
    }

    public function updateAgenda(Request $r, int $aid): JsonResponse
    {
        return $this->run(function () use ($r, $aid) {
            $d = $r->validate(['title' => 'sometimes|required|string|max:255', 'presenter' => 'nullable|string|max:120', 'duration_min' => 'nullable|integer|between:1,600', 'note' => 'nullable|string|max:500', 'status' => 'sometimes|in:todo,done', 'position' => 'sometimes|integer'], $this->messages());
            $this->svc->updateAgenda($aid, $d);

            return $this->ok(null, 'Đã cập nhật.');
        });
    }

    public function deleteAgenda(int $aid): JsonResponse
    {
        $this->svc->deleteAgenda($aid);

        return $this->ok(null, 'Đã xóa nội dung.');
    }

    /* ---- biên bản ---- */

    public function minutes(Request $r, int $id): JsonResponse
    {
        return $this->run(function () use ($r, $id) {
            $d = $r->validate(['minutes' => 'nullable|string|max:60000', 'conclusion' => 'nullable|string|max:5000', 'minutes_status' => 'sometimes|in:draft,final'], $this->messages());
            $this->svc->saveMinutes($id, $d, $this->who($r));

            return $this->ok(null, ($d['minutes_status'] ?? '') === 'final' ? 'Đã chốt biên bản.' : 'Đã lưu biên bản.');
        });
    }

    /* ---- nhiệm vụ sau họp ---- */

    public function actions(Request $r): JsonResponse
    {
        return $this->ok($this->svc->listActions($r->only(['status', 'assignee_id']) + ['overdue' => $r->boolean('overdue')]));
    }

    public function addAction(Request $r, int $id): JsonResponse
    {
        return $this->run(function () use ($r, $id) {
            $d = $r->validate([
                'title' => 'required|string|max:255', 'assignee_id' => 'nullable|integer', 'assignee_name' => 'nullable|string|max:120',
                'due_date' => 'nullable|date', 'priority' => ['nullable', Rule::in($this->keys('priorities'))], 'note' => 'nullable|string|max:500',
            ], $this->messages());

            return $this->ok(['id' => $this->svc->addAction($id, $d, $this->who($r))], 'Đã giao nhiệm vụ.', [], 201);
        });
    }

    public function updateAction(Request $r, int $aid): JsonResponse
    {
        return $this->run(function () use ($r, $aid) {
            $d = $r->validate([
                'title' => 'sometimes|required|string|max:255', 'assignee_id' => 'nullable|integer', 'assignee_name' => 'nullable|string|max:120',
                'due_date' => 'nullable|date', 'priority' => ['sometimes', Rule::in($this->keys('priorities'))], 'status' => ['sometimes', Rule::in($this->keys('action_statuses'))], 'note' => 'nullable|string|max:500',
            ], $this->messages());
            $this->svc->updateAction($aid, $d, $this->who($r));

            return $this->ok(null, 'Đã cập nhật nhiệm vụ.');
        });
    }

    public function deleteAction(int $aid): JsonResponse
    {
        $this->svc->deleteAction($aid);

        return $this->ok(null, 'Đã xóa nhiệm vụ.');
    }
}
