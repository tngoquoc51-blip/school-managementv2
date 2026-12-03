<?php

namespace Modules\StudentExams\Controllers;

use App\Core\Traits\ApiResponse;
use Illuminate\Http\Request;
use Illuminate\Routing\Controller;
use Modules\StudentExams\Support\StudentExamRepo;

class StudentExamController extends Controller
{
    use ApiResponse;

    public function __construct(private StudentExamRepo $repo)
    {
    }

    private function sid(Request $r): int
    {
        return (int) $r->attributes->get('student')['id'];
    }

    /** Lỗi nghiệp vụ (RuntimeException) → 422 với thông điệp tiếng Việt. */
    private function run(callable $fn, string $msg = '', int $code = 200)
    {
        try {
            return $this->success($fn(), $msg, $code);
        } catch (\RuntimeException $e) {
            return $this->error($e->getMessage(), 422);
        }
    }

    public function me(Request $r)
    {
        return $this->run(fn () => $this->repo->me($this->sid($r)));
    }

    public function overview(Request $r)
    {
        return $this->run(fn () => $this->repo->overview($this->sid($r), $r->query('year_id') ? (int) $r->query('year_id') : null));
    }

    public function period(Request $r, int $id)
    {
        return $this->run(fn () => $this->repo->period($this->sid($r), $id));
    }

    public function ticket(Request $r, int $id)
    {
        return $this->run(fn () => $this->repo->ticket($this->sid($r), $id));
    }

    public function pref(Request $r, int $id)
    {
        $in = $r->only(['remind', 'prepared', 'note']);
        return $this->run(fn () => $this->repo->savePref($this->sid($r), $id, $in), 'Đã lưu');
    }

    public function addTask(Request $r, int $id)
    {
        return $this->run(function () use ($r, $id) {
            $tid = $this->repo->addTask($this->sid($r), $id, (string) $r->input('title', ''));
            return ['id' => $tid, 'tasks' => $this->repo->tasks($this->sid($r), $id)];
        }, 'Đã thêm việc cần chuẩn bị', 201);
    }

    public function setTask(Request $r, int $tid)
    {
        return $this->run(function () use ($r, $tid) {
            $this->repo->setTask($this->sid($r), $tid, $r->only(['done', 'title']));
            return ['id' => $tid];
        }, 'Đã cập nhật');
    }

    public function deleteTask(Request $r, int $tid)
    {
        return $this->run(function () use ($r, $tid) {
            $this->repo->deleteTask($this->sid($r), $tid);
            return ['id' => $tid];
        }, 'Đã xóa');
    }
}
