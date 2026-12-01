<?php

namespace Modules\NoticeCenter\Controllers;

use App\Core\Traits\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Routing\Controller;
use Illuminate\Validation\Rule;
use Modules\NoticeCenter\Services\NoticeService;
use Modules\NoticeCenter\Support\NoticeMeta;
use Modules\Roster\Services\RosterSupport;
use Symfony\Component\HttpFoundation\StreamedResponse;

class NoticeController extends Controller
{
    use ApiResponse;

    public function __construct(private NoticeService $service, private RosterSupport $support) {}

    private function paged($page): array
    {
        return [
            'items' => $page->getCollection()->values()->all(),
            'meta' => ['current_page' => $page->currentPage(), 'last_page' => $page->lastPage(), 'per_page' => $page->perPage(), 'total' => $page->total(), 'from' => $page->firstItem(), 'to' => $page->lastItem()],
        ];
    }

    public function overview(): JsonResponse
    {
        return $this->success($this->service->overview());
    }

    public function lookups(Request $request): JsonResponse
    {
        $year = $this->support->resolveYear($request->integer('year_id') ?: null);
        $classes = \Illuminate\Support\Facades\DB::table('sm_classes as c')->leftJoin('sm_teachers as t', 't.id', '=', 'c.homeroom_teacher_id')->where('c.school_year_id', $year)->orderBy('c.grade')->orderBy('c.name')
            ->get(['c.id', 'c.name', 'c.grade', 't.id as teacher_id', 't.full_name as teacher_name'])->map(fn ($c) => (array) $c)->all();

        return $this->success([
            'year_id' => $year, 'years' => $this->support->years(), 'classes' => $classes, 'templates' => $this->service->templates(true),
            'categories' => NoticeMeta::CATEGORIES, 'priorities' => NoticeMeta::PRIORITIES, 'statuses' => NoticeMeta::STATUSES,
        ]);
    }

    public function index(Request $request): JsonResponse
    {
        $this->service->dispatchDue();

        return $this->success($this->paged($this->service->paginate($request->only(['status', 'category', 'priority', 'search', 'from', 'to', 'pinned']), max(5, min((int) $request->query('per_page', 15), 100)))));
    }

    public function show(int $id): JsonResponse
    {
        return $this->success($this->service->show($id));
    }

    private function rules(): array
    {
        return [
            'title' => 'required|string|max:255', 'body' => 'required|string|max:20000',
            'category' => ['required', Rule::in(array_keys(NoticeMeta::CATEGORIES))], 'priority' => ['required', Rule::in(array_keys(NoticeMeta::PRIORITIES))],
            'audience' => 'required|array', 'audience.type' => ['required', Rule::in(NoticeMeta::AUDIENCES)],
            'audience.grades' => 'nullable|array', 'audience.class_ids' => 'nullable|array', 'audience.student_ids' => 'nullable|array', 'audience.teacher_ids' => 'nullable|array',
            'audience.include_homeroom' => 'nullable|boolean', 'audience.risk_levels' => 'nullable|array', 'audience.semester' => 'nullable|integer|in:1,2,3',
            'expires_at' => 'nullable|date', 'scheduled_at' => 'nullable|date', 'is_pinned' => 'boolean', 'require_ack' => 'boolean',
            'template_id' => 'nullable|integer', 'school_year_id' => 'nullable|integer', 'mode' => 'required|in:draft,send,schedule',
        ];
    }

    public function store(Request $request): JsonResponse
    {
        $d = $request->validate($this->rules());
        $r = $this->service->save(null, $d, $d['mode']);

        return $this->success($r, ['draft' => 'Đã lưu bản nháp', 'send' => 'Đã gửi thông báo tới ' . $r['recipients_count'] . ' người nhận', 'schedule' => 'Đã lên lịch gửi'][$d['mode']], 201);
    }

    public function update(Request $request, int $id): JsonResponse
    {
        $d = $request->validate($this->rules());
        $r = $this->service->save($id, $d, $d['mode']);

        return $this->success($r, ['draft' => 'Đã lưu bản nháp', 'send' => 'Đã gửi thông báo tới ' . $r['recipients_count'] . ' người nhận', 'schedule' => 'Đã lên lịch gửi'][$d['mode']]);
    }

    public function preview(Request $request): JsonResponse
    {
        $d = $request->validate(['audience' => 'required|array', 'audience.type' => ['required', Rule::in(NoticeMeta::AUDIENCES)], 'school_year_id' => 'nullable|integer']);

        return $this->success($this->service->previewAudience($d['audience'] + $request->input('audience', []), $d['school_year_id'] ?? null));
    }

    public function send(int $id): JsonResponse
    {
        $r = $this->service->sendNow($id);

        return $this->success($r['notice'], 'Đã gửi thông báo tới ' . $r['recipients'] . ' người nhận');
    }

    public function unschedule(int $id): JsonResponse
    {
        return $this->success($this->service->unschedule($id), 'Đã hủy lịch gửi, thông báo trở về bản nháp');
    }

    public function recall(int $id): JsonResponse
    {
        return $this->success($this->service->recall($id), 'Đã thu hồi thông báo');
    }

    public function duplicate(int $id): JsonResponse
    {
        return $this->success($this->service->duplicate($id), 'Đã nhân bản thành bản nháp mới', 201);
    }

    public function pin(int $id): JsonResponse
    {
        return $this->success($this->service->togglePin($id));
    }

    public function remind(int $id): JsonResponse
    {
        $r = $this->service->remind($id);

        return $this->success($r['notice'], "Đã ghi nhận nhắc lại — còn {$r['unread']} người chưa đọc");
    }

    public function destroy(int $id): JsonResponse
    {
        $this->service->delete($id);

        return $this->success(null, 'Đã xóa thông báo');
    }

    public function recipients(Request $request, int $id): JsonResponse
    {
        return $this->success($this->paged($this->service->recipients($id, $request->only(['state', 'type', 'class_id', 'search']), max(5, min((int) $request->query('per_page', 20), 100)))));
    }

    public function receipts(Request $request, int $id): JsonResponse
    {
        $d = $request->validate(['action' => 'required|in:read,ack', 'recipient_ids' => 'nullable|array', 'recipient_ids.*' => 'integer']);
        $n = $this->service->markReceipts($id, $d['action'], $d['recipient_ids'] ?? null);

        return $this->success(['updated' => $n, 'notice' => $this->service->show($id)], "Đã cập nhật $n người nhận");
    }

    public function exportRecipients(Request $request, int $id): StreamedResponse
    {
        $n = $this->service->show($id);
        $rows = $this->service->recipients($id, $request->only(['state', 'type', 'class_id', 'search']), 5000)->getCollection();

        return response()->streamDownload(function () use ($rows) {
            $o = fopen('php://output', 'w');
            fwrite($o, "\xEF\xBB\xBF");
            fputcsv($o, ['Loại', 'Mã', 'Họ tên', 'Lớp', 'Đã nhận', 'Đã đọc', 'Đã xác nhận']);
            foreach ($rows as $r) {
                fputcsv($o, [$r['recipient_type'] === 'student' ? 'Học sinh' : 'Giáo viên', $r['code'], $r['name'], $r['class_name'], $r['delivered_at'], $r['read_at'], $r['ack_at']]);
            }
            fclose($o);
        }, 'nguoi_nhan_' . $n['code'] . '.csv', ['Content-Type' => 'text/csv; charset=UTF-8']);
    }

    // ── Mẫu thông báo ──
    public function templates(): JsonResponse
    {
        return $this->success($this->service->templates());
    }

    private function templateRules(): array
    {
        return ['name' => 'required|string|max:150', 'category' => ['required', Rule::in(array_keys(NoticeMeta::CATEGORIES))], 'priority' => ['required', Rule::in(array_keys(NoticeMeta::PRIORITIES))],
            'title_tpl' => 'required|string|max:255', 'body_tpl' => 'required|string|max:20000', 'is_active' => 'boolean'];
    }

    public function storeTemplate(Request $request): JsonResponse
    {
        return $this->success($this->service->saveTemplate(null, $request->validate($this->templateRules())), 'Đã tạo mẫu thông báo', 201);
    }

    public function updateTemplate(Request $request, int $id): JsonResponse
    {
        return $this->success($this->service->saveTemplate($id, $request->validate($this->templateRules())), 'Đã lưu mẫu thông báo');
    }

    public function destroyTemplate(int $id): JsonResponse
    {
        $this->service->deleteTemplate($id);

        return $this->success(null, 'Đã xóa mẫu thông báo');
    }
}
