<?php

namespace Modules\BghClasses\Controllers;

use App\Core\Traits\ApiResponse;
use App\Http\Controllers\Controller;
use DomainException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\ValidationException;
use Modules\BghClasses\Services\ClassActionService;
use Modules\BghClasses\Services\ClassMetricsService;

/**
 * API Lớp học của Ban Giám hiệu: /api/v1/bgh/classes/...
 * Quyền do middleware NoticeAccess (cổng BGH sẵn có) quyết định: Hiệu trưởng, Phó hiệu trưởng, Quản trị.
 */
class BghClassController extends Controller
{
    use ApiResponse;

    private const MESSAGES = [
        'required' => 'Vui lòng nhập :attribute.', 'integer' => ':attribute phải là số nguyên.', 'numeric' => ':attribute phải là số.',
        'min' => ':attribute không hợp lệ (giá trị/độ dài tối thiểu :min).', 'max' => ':attribute không hợp lệ (giá trị/độ dài tối đa :max).',
        'in' => ':attribute không hợp lệ.', 'date' => ':attribute không phải ngày hợp lệ.', 'array' => ':attribute không hợp lệ.',
        'string' => ':attribute không hợp lệ.', 'boolean' => ':attribute không hợp lệ.', 'regex' => ':attribute sai định dạng.',
    ];
    private const ATTRS = [
        'name' => 'tên lớp', 'grade' => 'khối', 'school_year_id' => 'năm học', 'capacity' => 'sĩ số tối đa', 'room' => 'phòng học',
        'teacher_id' => 'giáo viên', 'student_ids' => 'danh sách học sinh', 'to_class_id' => 'lớp chuyển đến', 'reason' => 'lý do',
        'title' => 'tiêu đề', 'kind' => 'loại', 'status' => 'trạng thái', 'level' => 'mức theo dõi', 'content' => 'nội dung',
    ];

    public function __construct(private ClassMetricsService $metrics, private ClassActionService $actions) {}

    // ------------------------------------------------------------ helpers
    private function actor(Request $r): array
    {
        $s = (array) ($r->attributes->get('sm_staff') ?? []);
        return ['name' => (string) ($s['name'] ?? $s['username'] ?? 'Ban Giám hiệu'), 'role' => (string) ($s['role'] ?? ''), 'id' => (int) ($s['id'] ?? 0)];
    }

    private function v(Request $r, array $rules): array
    {
        return Validator::make($r->all(), $rules, self::MESSAGES, self::ATTRS)->validate();
    }

    private function ctx(Request $r): array
    {
        return $this->metrics->context($r->integer('year_id') ?: null, $r->integer('semester') ?: null, $r->integer('days') ?: null);
    }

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
        return $this->run(fn () => $this->metrics->meta() + ['me' => $this->actor($r)]);
    }

    public function pulse(Request $r)
    {
        return $this->run(fn () => $this->metrics->pulse($r->integer('year_id') ?: null));
    }

    public function overview(Request $r)
    {
        return $this->run(fn () => $this->metrics->overview($this->ctx($r)));
    }

    public function classes(Request $r)
    {
        return $this->run(function () use ($r) {
            $x = $this->ctx($r);
            $all = $this->metrics->classes($x);
            $rows = $this->metrics->filterClasses($all, $r->all());
            $per = max(6, min(100, $r->integer('per_page') ?: 100));
            $page = max(1, $r->integer('page') ?: 1);
            return [
                'data' => $rows->forPage($page, $per)->values(), 'total' => $rows->count(), 'page' => $page, 'per_page' => $per, 'last_page' => max(1, (int) ceil($rows->count() / $per)),
                'counts' => ['all' => $all->count(), 'ok' => $all->where('level', 'ok')->count(), 'warn' => $all->where('level', 'warn')->count(), 'bad' => $all->where('level', 'bad')->count(), 'flagged' => $all->filter(fn ($c) => $c->flag)->count()],
                'context' => array_diff_key($x, ['settings' => 1]),
            ];
        });
    }

    public function show(Request $r, int $id)
    {
        return $this->run(fn () => $this->metrics->profile($id, ['year_id' => null, 'semester' => $r->integer('semester') ?: null, 'days' => $r->integer('days') ?: null]));
    }

    public function students(Request $r, int $id)
    {
        return $this->run(fn () => $this->metrics->students($id, ['semester' => $r->integer('semester') ?: null, 'days' => $r->integer('days') ?: null], $r->query('q')));
    }

    public function teachers(Request $r)
    {
        return $this->run(fn () => $this->metrics->teachers($r->integer('year_id') ?: null));
    }

    public function transfers(Request $r)
    {
        return $this->run(fn () => $this->metrics->transfers($r->all()));
    }

    public function notes(Request $r)
    {
        return $this->run(fn () => $this->metrics->notes($r->all()));
    }

    public function logs(Request $r)
    {
        return $this->run(fn () => $this->metrics->logs($r->all()));
    }

    public function export(Request $r)
    {
        $what = $r->query('what') === 'students' ? 'students' : 'classes';
        try {
            [$head, $rows] = $this->metrics->exportRows($what, $this->ctx($r), $r->integer('class_id') ?: null);
        } catch (DomainException $e) {
            return $this->error($e->getMessage(), 422);
        }
        $name = "lop-hoc-$what-" . now()->format('Ymd-His') . '.csv';
        return response()->streamDownload(function () use ($head, $rows) {
            $out = fopen('php://output', 'w');
            fwrite($out, "\xEF\xBB\xBF");
            fputcsv($out, $head);
            foreach ($rows as $row) fputcsv($out, array_values((array) $row));
            fclose($out);
        }, $name, ['Content-Type' => 'text/csv; charset=UTF-8']);
    }

    // ------------------------------------------------------------ ghi: lớp
    public function store(Request $r)
    {
        $d = $this->v($r, [
            'school_year_id' => 'required|integer', 'name' => ['required', 'string', 'min:2', 'max:10', 'regex:/^[0-9A-Za-zÀ-ỹ\- ]+$/u'], 'grade' => 'required|integer|in:10,11,12',
            'capacity' => 'nullable|integer|min:20|max:60', 'room' => 'nullable|string|max:30', 'homeroom_teacher_id' => 'nullable|integer', 'note' => 'nullable|string|max:255',
        ]);
        return $this->run(fn () => $this->actions->createClass($d, $this->actor($r)));
    }

    public function update(Request $r, int $id)
    {
        $d = $this->v($r, [
            'name' => ['nullable', 'string', 'min:2', 'max:10', 'regex:/^[0-9A-Za-zÀ-ỹ\- ]+$/u'], 'grade' => 'nullable|integer|in:10,11,12',
            'capacity' => 'nullable|integer|min:20|max:60', 'room' => 'nullable|string|max:30', 'note' => 'nullable|string|max:255',
        ]);
        return $this->run(fn () => $this->actions->updateClass($id, $r->only(array_keys($d)), $this->actor($r)));
    }

    public function status(Request $r, int $id)
    {
        $d = $this->v($r, ['status' => 'required|in:active,closed']);
        return $this->run(fn () => $this->actions->setStatus($id, $d['status'], $this->actor($r)));
    }

    public function destroy(Request $r, int $id)
    {
        return $this->run(fn () => $this->actions->deleteClass($id, $this->actor($r)));
    }

    public function homeroom(Request $r, int $id)
    {
        $d = $this->v($r, ['teacher_id' => 'nullable|integer', 'swap' => 'nullable|boolean']);
        return $this->run(fn () => $this->actions->setHomeroom($id, $d['teacher_id'] ?? null, (bool) ($d['swap'] ?? false), $this->actor($r)));
    }

    public function subjectTeacher(Request $r, int $id, int $subjectId)
    {
        $d = $this->v($r, ['teacher_id' => 'nullable|integer', 'force' => 'nullable|boolean']);
        return $this->run(fn () => $this->actions->setSubjectTeacher($id, $subjectId, $d['teacher_id'] ?? null, (bool) ($d['force'] ?? false), $this->actor($r)));
    }

    public function transfer(Request $r)
    {
        $d = $this->v($r, [
            'student_ids' => 'required|array|min:1|max:60', 'student_ids.*' => 'integer', 'to_class_id' => 'required|integer', 'reason' => 'required|string|min:3|max:255',
            'effective_date' => 'nullable|date', 'allow_cross_grade' => 'nullable|boolean', 'force' => 'nullable|boolean',
        ]);
        return $this->run(fn () => $this->actions->transfer($d['student_ids'], (int) $d['to_class_id'], $d['reason'], $d['effective_date'] ?? null, (bool) ($d['allow_cross_grade'] ?? false), (bool) ($d['force'] ?? false), $this->actor($r)));
    }

    // ------------------------------------------------------------ ghi: chỉ đạo, cờ, cấu hình
    public function addNote(Request $r, int $id)
    {
        $d = $this->v($r, [
            'kind' => 'required|in:directive,note,praise', 'title' => 'required|string|min:3|max:160', 'content' => 'nullable|string|max:3000',
            'priority' => 'nullable|in:normal,high,urgent', 'due_date' => 'nullable|date',
        ]);
        return $this->run(fn () => $this->actions->addNote($id, $d, $this->actor($r)));
    }

    public function noteStatus(Request $r, int $id)
    {
        $d = $this->v($r, ['status' => 'required|in:open,done']);
        return $this->run(fn () => $this->actions->setNoteStatus($id, $d['status'], $this->actor($r)));
    }

    public function deleteNote(Request $r, int $id)
    {
        return $this->run(fn () => $this->actions->deleteNote($id, $this->actor($r)));
    }

    public function setFlag(Request $r, int $id)
    {
        $d = $this->v($r, ['level' => 'required|integer|in:1,2,3', 'reason' => 'required|string|min:3|max:255', 'review_date' => 'nullable|date']);
        return $this->run(fn () => $this->actions->setFlag($id, (int) $d['level'], $d['reason'], $d['review_date'] ?? null, $this->actor($r)));
    }

    public function clearFlag(Request $r, int $id)
    {
        return $this->run(fn () => $this->actions->clearFlag($id, $this->actor($r)));
    }

    public function saveSettings(Request $r)
    {
        $d = $this->v($r, [
            'window_days' => 'nullable|integer|min:7|max:180', 'att_warn' => 'nullable|numeric|min:50|max:100', 'att_bad' => 'nullable|numeric|min:30|max:100',
            'avg_warn' => 'nullable|numeric|min:1|max:10', 'avg_bad' => 'nullable|numeric|min:1|max:10', 'disc_warn' => 'nullable|integer|min:1|max:500',
            'min_size' => 'nullable|integer|min:1|max:60', 'debt_warn_pct' => 'nullable|numeric|min:1|max:100',
        ]);
        return $this->run(fn () => $this->actions->saveSettings($d, $this->actor($r)));
    }
}
