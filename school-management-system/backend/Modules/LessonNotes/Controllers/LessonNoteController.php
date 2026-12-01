<?php

namespace Modules\LessonNotes\Controllers;

use App\Http\Controllers\Api\LessonAttendanceStaffController;
use DomainException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Modules\LessonNotes\Services\LessonNoteService;

/**
 * API Giáo án – URL: /api/gv/teacher/lesson-notes/...  (và alias /api/v1/gv/teacher/lesson-notes/...)
 * Dùng chung cơ chế StaffToken với Cổng Giáo viên; mọi thao tác đều gắn với giáo viên đang đăng nhập.
 */
class LessonNoteController extends LessonAttendanceStaffController
{
    private const NOT_FOUND = 'Không tìm thấy giáo án của bạn.';

    private const MSG = [
        'title.required' => 'Vui lòng nhập tên bài dạy.', 'title.max' => 'Tên bài dạy tối đa 200 ký tự.',
        'subject_id.required' => 'Vui lòng chọn môn học.', 'grade.between' => 'Khối lớp chỉ gồm 10, 11, 12.',
        'week_no.between' => 'Tuần học phải từ 1 đến 40.', 'planned_date.date_format' => 'Ngày dạy dự kiến không đúng định dạng.',
    ];

    private function svc(): LessonNoteService
    {
        return app(LessonNoteService::class);
    }

    private function ctx(Request $r): array
    {
        $st = $this->staff($r);
        abort_unless(
            in_array($st->role ?? '', ['teacher', 'homeroom_teacher'], true) && (int) ($st->teacher_id ?? 0) > 0,
            403,
            'Giáo án dành cho tài khoản giáo viên. Hãy đăng nhập đúng cổng bằng tài khoản giảng dạy.'
        );
        $tid = (int) $st->teacher_id;
        $year = DB::table('sm_school_years')->where('is_current', 1)->value('id');
        abort_unless($year, 404, 'Chưa có năm học hiện tại.');

        return ['id' => $tid, 'name' => DB::table('sm_teachers')->where('id', $tid)->value('full_name') ?: 'Giáo viên', 'year_id' => (int) $year];
    }

    private function ok($data = null, string $message = 'OK', array $extra = [], int $code = 200): JsonResponse
    {
        return response()->json(array_merge(['data' => $data, 'message' => $message], $extra), $code);
    }

    /** Chuyển DomainException (lỗi nghiệp vụ) thành HTTP 422 với thông báo tiếng Việt. */
    private function run(callable $fn)
    {
        try {
            return $fn();
        } catch (DomainException $e) {
            abort(422, $e->getMessage());
        }
    }

    private function rules(bool $create): array
    {
        $req = $create ? 'required' : 'sometimes';

        return [
            'title' => [$req, 'string', 'max:200'], 'unit_name' => 'nullable|string|max:200', 'subject_id' => [$req, 'integer'],
            'grade' => ['sometimes', 'integer', 'between:10,12'], 'semester' => 'sometimes|in:1,2', 'week_no' => 'sometimes|integer|between:1,40',
            'lesson_no' => 'nullable|integer|between:1,999', 'periods' => 'sometimes|integer|between:1,6', 'planned_date' => 'nullable|date_format:Y-m-d',
            'obj_knowledge' => 'nullable|string|max:8000', 'obj_competence' => 'nullable|string|max:8000', 'obj_quality' => 'nullable|string|max:8000',
            'equipment' => 'nullable|string|max:8000', 'assessment' => 'nullable|string|max:8000', 'homework' => 'nullable|string|max:8000',
            'reflection' => 'nullable|string|max:8000', 'tags' => 'nullable|string|max:255',
            'activities' => 'sometimes|array|max:12', 'activities.*.kind' => 'nullable|string|max:16', 'activities.*.title' => 'required_with:activities|string|max:160',
            'activities.*.minutes' => 'nullable|integer|between:0,90', 'activities.*.goal' => 'nullable|string|max:8000', 'activities.*.content' => 'nullable|string|max:12000',
            'activities.*.teacher_action' => 'nullable|string|max:12000', 'activities.*.student_action' => 'nullable|string|max:12000',
            'activities.*.product' => 'nullable|string|max:8000', 'activities.*.method' => 'nullable|string|max:255',
            'classes' => 'sometimes|array|max:30', 'classes.*.class_id' => 'required_with:classes|integer', 'classes.*.taught_on' => 'nullable|date_format:Y-m-d',
            'classes.*.period' => 'nullable|integer|between:1,12', 'classes.*.remark' => 'nullable|string|max:255',
        ];
    }

    /* ---------------- đọc ---------------- */

    public function meta(Request $r): JsonResponse
    {
        return $this->ok($this->svc()->meta($this->ctx($r)));
    }

    public function overview(Request $r): JsonResponse
    {
        return $this->ok($this->svc()->overview($this->ctx($r)));
    }

    public function index(Request $r): JsonResponse
    {
        $res = $this->svc()->list($this->ctx($r), $r->only(['q', 'subject_id', 'grade', 'semester', 'week_no', 'status', 'starred', 'taught', 'trash', 'sort', 'page', 'per_page']));

        return $this->ok($res['rows'], 'OK', ['meta' => $res['meta']]);
    }

    public function show(Request $r, int $id): JsonResponse
    {
        $d = $this->svc()->detail($this->ctx($r), $id);
        abort_unless($d, 404, 'Không tìm thấy giáo án hoặc bạn không có quyền xem.');

        return $this->ok($d);
    }

    public function library(Request $r): JsonResponse
    {
        $res = $this->svc()->library($this->ctx($r), $r->only(['q', 'subject_id', 'grade', 'page', 'per_page']));

        return $this->ok($res['rows'], 'OK', ['meta' => $res['meta']]);
    }

    public function templates(Request $r): JsonResponse
    {
        return $this->ok($this->svc()->templates($this->ctx($r)));
    }

    public function reviewQueue(Request $r): JsonResponse
    {
        $res = $this->svc()->reviewQueue($this->ctx($r), $r->query('filter') === 'decided' ? 'decided' : 'submitted');

        return $this->ok($res['rows'], 'OK', ['meta' => ['counts' => $res['counts'], 'is_head' => $res['is_head']]]);
    }

    public function version(Request $r, int $id, int $no): JsonResponse
    {
        $d = $this->svc()->versionDetail($this->ctx($r), $id, $no);
        abort_unless($d, 404, 'Không tìm thấy phiên bản này.');

        return $this->ok($d);
    }

    /* ---------------- soạn / sửa ---------------- */

    public function store(Request $r): JsonResponse
    {
        $tc = $this->ctx($r);
        $d = $r->validate($this->rules(true) + ['template_id' => 'nullable|integer'], self::MSG);
        $id = $this->run(fn () => $this->svc()->create($tc, $d));

        return $this->ok($this->svc()->detail($tc, $id), 'Đã tạo giáo án mới.', [], 201);
    }

    public function update(Request $r, int $id): JsonResponse
    {
        $tc = $this->ctx($r);
        $d = $r->validate($this->rules(false) + ['autosave' => 'sometimes|boolean', 'change_note' => 'nullable|string|max:255'], self::MSG);
        $manual = !($d['autosave'] ?? false);
        $note = $d['change_note'] ?? null;
        unset($d['autosave'], $d['change_note']);
        $res = $this->run(fn () => $this->svc()->save($tc, $id, $d, $manual, $note));
        abort_unless($res, 404, self::NOT_FOUND);

        return $this->ok($res, $manual ? 'Đã lưu giáo án.' : 'Đã tự động lưu.');
    }

    public function destroy(Request $r, int $id): JsonResponse
    {
        abort_unless($this->run(fn () => $this->svc()->remove($this->ctx($r), $id)), 404, self::NOT_FOUND);

        return $this->ok(['ok' => true], 'Đã chuyển giáo án vào thùng rác.');
    }

    public function restore(Request $r, int $id): JsonResponse
    {
        abort_unless($this->svc()->restore($this->ctx($r), $id), 404, 'Không tìm thấy giáo án trong thùng rác.');

        return $this->ok(['ok' => true], 'Đã khôi phục giáo án.');
    }

    public function forceDelete(Request $r, int $id): JsonResponse
    {
        abort_unless($this->svc()->forceDelete($this->ctx($r), $id), 404, 'Không tìm thấy giáo án trong thùng rác.');

        return $this->ok(['ok' => true], 'Đã xóa vĩnh viễn giáo án.');
    }

    public function submit(Request $r, int $id): JsonResponse
    {
        $tc = $this->ctx($r);
        abort_unless($this->run(fn () => $this->svc()->submit($tc, $id)), 404, self::NOT_FOUND);

        return $this->ok($this->svc()->detail($tc, $id), 'Đã nộp giáo án để tổ trưởng duyệt.');
    }

    public function reopen(Request $r, int $id): JsonResponse
    {
        $tc = $this->ctx($r);
        $d = $r->validate(['note' => 'nullable|string|max:500']);
        abort_unless($this->run(fn () => $this->svc()->reopen($tc, $id, $d['note'] ?? null)), 404, self::NOT_FOUND);

        return $this->ok($this->svc()->detail($tc, $id), 'Đã mở lại giáo án để chỉnh sửa.');
    }

    public function cloneNote(Request $r, int $id): JsonResponse
    {
        $tc = $this->ctx($r);
        $d = $r->validate(['week_no' => 'nullable|integer|between:1,40']);
        $new = $this->run(fn () => $this->svc()->cloneNote($tc, $id, isset($d['week_no']) ? (int) $d['week_no'] : null));
        abort_unless($new, 404, 'Không tìm thấy giáo án hoặc bạn không có quyền sao chép.');

        return $this->ok($this->svc()->detail($tc, $new), 'Đã nhân bản giáo án vào kho của bạn.', [], 201);
    }

    public function star(Request $r, int $id): JsonResponse
    {
        $v = $this->svc()->toggleStar($this->ctx($r), $id);
        abort_if($v === null, 404, self::NOT_FOUND);

        return $this->ok(['is_starred' => $v], $v ? 'Đã gắn sao giáo án.' : 'Đã bỏ gắn sao.');
    }

    public function taught(Request $r, int $id): JsonResponse
    {
        $tc = $this->ctx($r);
        $d = $r->validate(['taught' => 'required|boolean', 'date' => 'nullable|date_format:Y-m-d', 'reflection' => 'nullable|string|max:8000']);
        abort_unless($this->run(fn () => $this->svc()->markTaught($tc, $id, (bool) $d['taught'], $d['date'] ?? null, $d['reflection'] ?? null)), 404, self::NOT_FOUND);

        return $this->ok($this->svc()->detail($tc, $id), $d['taught'] ? 'Đã đánh dấu đã dạy.' : 'Đã bỏ đánh dấu đã dạy.');
    }

    public function visibility(Request $r, int $id): JsonResponse
    {
        $tc = $this->ctx($r);
        $d = $r->validate(['visibility' => 'required|in:private,group,school']);
        abort_unless($this->svc()->setVisibility($tc, $id, $d['visibility']), 404, self::NOT_FOUND);

        return $this->ok($this->svc()->detail($tc, $id), 'Đã cập nhật phạm vi chia sẻ.');
    }

    public function comment(Request $r, int $id): JsonResponse
    {
        $tc = $this->ctx($r);
        $d = $r->validate(['text' => 'required|string|max:500'], ['text.required' => 'Vui lòng nhập nội dung trao đổi.']);
        abort_unless($this->svc()->comment($tc, $id, $d['text']), 404, 'Không tìm thấy giáo án hoặc bạn không có quyền trao đổi.');

        return $this->ok($this->svc()->detail($tc, $id), 'Đã gửi trao đổi.');
    }

    public function restoreVersion(Request $r, int $id, int $no): JsonResponse
    {
        $d = $this->run(fn () => $this->svc()->restoreVersion($this->ctx($r), $id, $no));
        abort_unless($d, 404, 'Không tìm thấy phiên bản này.');

        return $this->ok($d, 'Đã khôi phục về phiên bản ' . $no . '.');
    }

    /* ---------------- tệp đính kèm ---------------- */

    public function attach(Request $r, int $id): JsonResponse
    {
        $tc = $this->ctx($r);
        $path = null;
        if ($r->hasFile('file')) {
            $r->validate(
                ['file' => 'file|max:10240|mimes:pdf,doc,docx,ppt,pptx,xls,xlsx,png,jpg,jpeg,gif,zip,rar,mp4,mp3,txt', 'title' => 'nullable|string|max:200'],
                ['file.max' => 'Tệp tối đa 10 MB.', 'file.mimes' => 'Chỉ nhận PDF, Word, PowerPoint, Excel, ảnh, MP3/MP4, ZIP hoặc TXT.']
            );
            abort_unless(DB::table('sm_lesson_notes')->where('id', $id)->where('teacher_id', $tc['id'])->whereNull('deleted_at')->exists(), 404, self::NOT_FOUND);
            $f = $r->file('file');
            $path = $f->store('lesson-notes/' . $id, 'local'); // kho riêng tư, không có đường dẫn công khai
            $a = ['kind' => 'file', 'title' => $r->input('title') ?: $f->getClientOriginalName(), 'file_path' => $path, 'mime' => $f->getClientMimeType(), 'size_kb' => (int) ceil($f->getSize() / 1024), 'disk' => 'local'];
        } else {
            $v = $r->validate(
                ['url' => 'required|url|max:500', 'title' => 'nullable|string|max:200'],
                ['url.required' => 'Vui lòng chọn tệp hoặc dán liên kết.', 'url.url' => 'Liên kết chưa đúng định dạng (bắt đầu bằng http:// hoặc https://).']
            );
            $a = ['kind' => 'link', 'title' => ($v['title'] ?? null) ?: (parse_url($v['url'], PHP_URL_HOST) ?: 'Liên kết'), 'url' => $v['url']];
        }
        try {
            $res = $this->svc()->addAttachment($tc, $id, $a);
        } catch (DomainException $e) {
            if ($path) {
                Storage::disk('local')->delete($path);
            }
            abort(422, $e->getMessage());
        }
        if (!$res && $path) {
            Storage::disk('local')->delete($path);
        }
        abort_unless($res, 404, self::NOT_FOUND);

        return $this->ok($res, 'Đã thêm tệp đính kèm.', [], 201);
    }

    public function detach(Request $r, int $attId): JsonResponse
    {
        abort_unless($this->run(fn () => $this->svc()->removeAttachment($this->ctx($r), $attId)), 404, 'Không tìm thấy tệp đính kèm.');

        return $this->ok(['ok' => true], 'Đã xóa tệp đính kèm.');
    }

    /* ---------------- mẫu giáo án ---------------- */

    public function saveTemplate(Request $r, int $id): JsonResponse
    {
        $tc = $this->ctx($r);
        $d = $r->validate(['name' => 'required|string|max:120', 'description' => 'nullable|string|max:300'], ['name.required' => 'Vui lòng đặt tên cho mẫu giáo án.']);
        $tid = $this->svc()->saveAsTemplate($tc, $id, $d['name'], $d['description'] ?? null);
        abort_unless($tid, 404, self::NOT_FOUND);

        return $this->ok(['id' => $tid], 'Đã lưu thành mẫu giáo án của bạn.', [], 201);
    }

    public function deleteTemplate(Request $r, int $id): JsonResponse
    {
        abort_unless($this->svc()->deleteTemplate($this->ctx($r), $id), 404, 'Chỉ xóa được mẫu do bạn tạo.');

        return $this->ok(['ok' => true], 'Đã xóa mẫu giáo án.');
    }

    /* ---------------- tổ trưởng duyệt ---------------- */

    public function decide(Request $r, int $id): JsonResponse
    {
        $tc = $this->ctx($r);
        $d = $r->validate(['decision' => 'required|in:approve,return', 'note' => 'nullable|string|max:500']);
        abort_unless($this->run(fn () => $this->svc()->decide($tc, $id, $d['decision'], $d['note'] ?? null)), 404, 'Bạn không có quyền duyệt giáo án này.');

        return $this->ok($this->svc()->detail($tc, $id), $d['decision'] === 'approve' ? 'Đã duyệt giáo án.' : 'Đã trả lại giáo án để chỉnh sửa.');
    }

    /* ---------------- tải tệp (kiểm tra quyền mỗi lần) ---------------- */

    public function download(Request $r, int $attId)
    {
        $f = $this->svc()->attachmentFor($this->ctx($r), $attId);
        abort_unless($f && Storage::disk($f['disk'])->exists($f['path']), 404, 'Không tìm thấy tệp hoặc bạn không có quyền tải.');

        return Storage::disk($f['disk'])->download($f['path'], $f['name'], $f['mime'] ? ['Content-Type' => $f['mime']] : []);
    }

    /* ---------------- lịch dạy theo thời khóa biểu ---------------- */

    public function agenda(Request $r): JsonResponse
    {
        $tc = $this->ctx($r);
        $d = $r->validate(['semester' => 'nullable|in:1,2', 'week_no' => 'nullable|integer|between:1,40', 'subject_id' => 'nullable|integer']);
        $cur = $this->svc()->meta($tc)['current'];

        return $this->ok($this->svc()->agenda($tc, (int) ($d['semester'] ?? $cur['semester']), (int) ($d['week_no'] ?? $cur['week']), isset($d['subject_id']) ? (int) $d['subject_id'] : null));
    }

    public function linkSlot(Request $r, int $id): JsonResponse
    {
        $tc = $this->ctx($r);
        $d = $r->validate(['class_id' => 'required|integer', 'date' => 'required|date_format:Y-m-d', 'period' => 'required|integer|between:1,12']);
        abort_unless($this->run(fn () => $this->svc()->linkSlot($tc, $id, (int) $d['class_id'], $d['date'], (int) $d['period'])), 404, self::NOT_FOUND);

        return $this->ok($this->svc()->detail($tc, $id), 'Đã gắn giáo án vào tiết học.');
    }

    public function unlinkSlot(Request $r, int $id): JsonResponse
    {
        $tc = $this->ctx($r);
        $d = $r->validate(['class_id' => 'required|integer']);
        abort_unless($this->svc()->unlinkSlot($tc, $id, (int) $d['class_id']), 404, self::NOT_FOUND);

        return $this->ok(['ok' => true], 'Đã gỡ giáo án khỏi tiết học.');
    }
}
