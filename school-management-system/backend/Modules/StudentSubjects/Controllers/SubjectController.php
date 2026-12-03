<?php
// Đặt tại: backend/Modules/StudentSubjects/Controllers/SubjectController.php

namespace Modules\StudentSubjects\Controllers;

use App\Http\Controllers\Controller;
use Illuminate\Http\Request;
use Modules\StudentSubjects\Services\SubjectService;

class SubjectController extends Controller
{
    public function __construct(private SubjectService $svc) {}

    private function sid(Request $r): int { return (int) ($r->attributes->get('sm_account')['student_id'] ?? 0); }
    private function yid(Request $r): ?int { $v = $r->input('year_id', $r->query('year_id')); return $v ? (int) $v : null; }
    private function bad(string $m) { return response()->json(['message' => $m], 422); }

    private function out(array $x)
    {
        if (!$x['ok']) return response()->json(['message' => $x['message']], $x['status']);
        return response()->json(['data' => array_merge(['message' => $x['message']], $x['data'] ?? [])]);
    }

    /** GET overview?year_id=&sem= */
    public function overview(Request $r)
    {
        return response()->json(['data' => $this->svc->overview($this->sid($r), $this->yid($r), (int) $r->query('sem', 2))]);
    }

    /** GET {subjectId}?year_id=&sem= */
    public function detail(Request $r, int $subjectId)
    {
        $d = $this->svc->detail($this->sid($r), $subjectId, $this->yid($r), (int) $r->query('sem', 2));
        return $d ? response()->json(['data' => $d]) : response()->json(['message' => 'Không tìm thấy môn học.'], 404);
    }

    /** POST goals {year_id, semester, subject_id, target} */
    public function setGoal(Request $r)
    {
        if (!$r->filled('year_id') || !$r->filled('subject_id') || !is_numeric($r->input('target'))) return $this->bad('Thiếu thông tin mục tiêu.');
        return $this->out($this->svc->setGoal($this->sid($r), (int) $r->input('year_id'), (int) $r->input('semester', 2), (int) $r->input('subject_id'), (float) $r->input('target')));
    }

    /** DELETE goals?year_id=&semester=&subject_id= */
    public function deleteGoal(Request $r)
    {
        return $this->out($this->svc->deleteGoal($this->sid($r), (int) $this->yid($r), (int) $r->input('semester', $r->query('semester', 2)), (int) $r->input('subject_id', $r->query('subject_id'))));
    }

    public function addNote(Request $r)
    {
        if (!$r->filled('year_id') || !$r->filled('subject_id')) return $this->bad('Thiếu thông tin môn học.');
        return $this->out($this->svc->addNote($this->sid($r), (int) $r->input('year_id'), (int) $r->input('subject_id'), (string) $r->input('content', '')));
    }

    public function deleteNote(Request $r, int $id) { return $this->out($this->svc->deleteNote($this->sid($r), $id)); }

    public function createReview(Request $r)
    {
        if (!$r->filled('grade_id') || !$r->filled('column')) return $this->bad('Hãy chọn cột điểm cần xem lại.');
        return $this->out($this->svc->createReview($this->sid($r), (int) $r->input('grade_id'), (string) $r->input('column'), (string) $r->input('reason', '')));
    }

    public function cancelReview(Request $r, int $id) { return $this->out($this->svc->cancelReview($this->sid($r), $id)); }

    /** GET export?year_id= – CSV UTF-8 BOM, mở bằng Excel */
    public function export(Request $r)
    {
        [$head, $rows] = array_pad($this->svc->exportRows($this->sid($r), $this->yid($r)), 2, []);
        if (!$head) return $this->bad('Chưa có dữ liệu để xuất.');
        return response()->streamDownload(function () use ($head, $rows) {
            $o = fopen('php://output', 'w'); fwrite($o, "\xEF\xBB\xBF"); fputcsv($o, $head);
            foreach ($rows as $row) fputcsv($o, $row);
            fclose($o);
        }, 'bang-diem-' . date('Ymd-His') . '.csv', ['Content-Type' => 'text/csv; charset=UTF-8']);
    }
}
