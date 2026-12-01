<?php

namespace Modules\LessonNotes\Controllers;

use App\Http\Controllers\Controller;
use DomainException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Modules\LessonNotes\Services\LessonNoteService;

/**
 * API Giáo án cho Ban giám hiệu – /api/gv/ln/...  (middleware NoticeAccess: Hiệu trưởng, Phó hiệu trưởng, Quản trị).
 * Ban giám hiệu chỉ thấy giáo án đã nộp trở lên; bản nháp là riêng tư của giáo viên.
 */
class BghLessonNoteController extends Controller
{
    private function svc(): LessonNoteService
    {
        return app(LessonNoteService::class);
    }

    private function actor(Request $r): array
    {
        $st = (array) ($r->attributes->get('sm_staff') ?? []);

        return ['id' => null, 'name' => (string) ($st['name'] ?? $st['full_name'] ?? 'Ban giám hiệu')];
    }

    private function ok($data = null, string $message = 'OK', array $extra = [], int $code = 200): JsonResponse
    {
        return response()->json(array_merge(['data' => $data, 'message' => $message], $extra), $code);
    }

    private function run(callable $fn)
    {
        try {
            return $fn();
        } catch (DomainException $e) {
            abort(422, $e->getMessage());
        }
    }

    public function meta(): JsonResponse
    {
        return $this->ok($this->svc()->bghMeta());
    }

    public function overview(): JsonResponse
    {
        return $this->ok($this->svc()->bghOverview());
    }

    public function index(Request $r): JsonResponse
    {
        $res = $this->svc()->bghList($r->only(['q', 'status', 'subject_id', 'group_id', 'grade', 'page', 'per_page']));

        return $this->ok($res['rows'], 'OK', ['meta' => $res['meta']]);
    }

    public function show(Request $r, int $id): JsonResponse
    {
        $d = $this->svc()->detail($this->actor($r) + ['year_id' => 0], $id, true);
        abort_unless($d, 404, 'Không tìm thấy giáo án (bản nháp của giáo viên không hiển thị).');

        return $this->ok($d);
    }

    public function decide(Request $r, int $id): JsonResponse
    {
        $a = $this->actor($r);
        $d = $r->validate(['decision' => 'required|in:approve,return', 'note' => 'nullable|string|max:500']);
        abort_unless($this->run(fn () => $this->svc()->bghDecide($a, $id, $d['decision'], $d['note'] ?? null)), 404, 'Không tìm thấy giáo án.');

        return $this->ok($this->svc()->detail($a + ['year_id' => 0], $id, true), $d['decision'] === 'approve' ? 'Đã duyệt giáo án.' : 'Đã trả lại giáo án cho giáo viên.');
    }

    public function comment(Request $r, int $id): JsonResponse
    {
        $a = $this->actor($r);
        $d = $r->validate(['text' => 'required|string|max:500'], ['text.required' => 'Vui lòng nhập nội dung góp ý.']);
        abort_unless($this->svc()->bghComment($a, $id, $d['text']), 404, 'Không tìm thấy giáo án.');

        return $this->ok($this->svc()->detail($a + ['year_id' => 0], $id, true), 'Đã gửi góp ý cho giáo viên.');
    }

    public function download(Request $r, int $attId)
    {
        $f = $this->svc()->attachmentFor(null, $attId, true);
        abort_unless($f && Storage::disk($f['disk'])->exists($f['path']), 404, 'Không tìm thấy tệp.');

        return Storage::disk($f['disk'])->download($f['path'], $f['name'], $f['mime'] ? ['Content-Type' => $f['mime']] : []);
    }
}
