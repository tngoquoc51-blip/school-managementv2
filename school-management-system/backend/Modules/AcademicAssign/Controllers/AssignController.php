<?php
// Đặt tại: backend/Modules/AcademicAssign/Controllers/AssignController.php

namespace Modules\AcademicAssign\Controllers;

use App\Http\Controllers\Controller;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Modules\AcademicAssign\Services\AssignService;

class AssignController extends Controller
{
    public function __construct(private AssignService $svc) {}

    private function staff(Request $r): array
    {
        $s = (array) $r->attributes->get('sm_staff', []);
        return ['id' => (int) ($s['id'] ?? 0), 'name' => (string) ($s['name'] ?? $s['full_name'] ?? 'Giáo vụ')];
    }

    private function yr(Request $r): int { return $this->svc->year($r->query('year') ? (int) $r->query('year') : null); }

    private function data($d) { return response()->json(['data' => $d]); }

    private function out(array $x)
    {
        if (!$x['ok']) {
            return response()->json(['message' => $x['message'], 'errors' => !empty($x['code']) ? ['code' => $x['code']] : null], $x['status']);
        }
        return response()->json(['data' => array_merge(['message' => $x['message']], $x['data'] ?? [])]);
    }

    private function bad(string $msg) { return response()->json(['message' => $msg], 422); }

    /* ---- Xem dữ liệu ---- */
    public function meta(Request $r)     { return $this->data($this->svc->meta($this->yr($r))); }
    public function overview(Request $r) { return $this->data($this->svc->overview($this->yr($r))); }
    public function matrix(Request $r)   { return $this->data($this->svc->matrix($this->yr($r), $r->query('grade') ? (int) $r->query('grade') : null)); }
    public function conflicts(Request $r){ return $this->data($this->svc->conflicts($this->yr($r))); }
    public function suggest(Request $r)  { return $this->data($this->svc->suggest($this->yr($r))); }
    public function teachers(Request $r) { return $this->data($this->svc->teachers($this->yr($r), $r->query())); }

    public function classDetail(Request $r, int $id)
    {
        $d = $this->svc->classDetail($id, $this->yr($r));
        return $d ? $this->data($d) : response()->json(['message' => 'Không tìm thấy lớp.'], 404);
    }

    public function teacherDetail(Request $r, int $id)
    {
        $d = $this->svc->teacherDetail($id, $this->yr($r));
        return $d ? $this->data($d) : response()->json(['message' => 'Không tìm thấy giáo viên.'], 404);
    }

    public function candidates(Request $r, int $csId)
    {
        $d = $this->svc->candidates($csId);
        return $d ? $this->data($d) : response()->json(['message' => 'Không tìm thấy phân công.'], 404);
    }

    public function history(Request $r)
    {
        return $this->data($this->svc->history($this->yr($r), (int) $r->query('page', 1), (int) $r->query('per_page', 20), trim((string) $r->query('q', '')), (string) $r->query('action', '')));
    }

    /* ---- Thao tác ghi ---- */
    public function reassign(Request $r)
    {
        $cs = (int) $r->input('cs_id'); $t = (int) $r->input('teacher_id');
        if (!$cs || !$t) return $this->bad('Thiếu thông tin phân công hoặc giáo viên.');
        return $this->out($this->svc->reassign($cs, $t, $this->staff($r), (bool) $r->input('confirm_overload')));
    }

    public function bulk(Request $r)
    {
        $classes = (array) $r->input('class_ids', []);
        if (!(int) $r->input('subject_id') || !(int) $r->input('teacher_id')) return $this->bad('Hãy chọn môn học và giáo viên.');
        return $this->out($this->svc->bulk((int) $r->input('subject_id'), (int) $r->input('teacher_id'), $classes, $this->staff($r), (bool) $r->input('confirm_overload')));
    }

    public function swap(Request $r)
    {
        if (!(int) $r->input('cs_a') || !(int) $r->input('cs_b')) return $this->bad('Hãy chọn đủ hai lớp để đổi chéo.');
        return $this->out($this->svc->swap((int) $r->input('cs_a'), (int) $r->input('cs_b'), $this->staff($r)));
    }

    public function applySuggestions(Request $r)
    {
        $items = array_values(array_filter((array) $r->input('items', []), fn ($i) => !empty($i['cs_id']) && !empty($i['teacher_id'])));
        if (!$items) return $this->bad('Chưa chọn đề xuất nào để áp dụng.');
        return $this->out($this->svc->applySuggestions($items, $this->staff($r)));
    }

    public function addSubject(Request $r)
    {
        $c = (int) $r->input('class_id'); $s = (int) $r->input('subject_id'); $t = (int) $r->input('teacher_id');
        if (!$c || !$s || !$t) return $this->bad('Hãy chọn đủ lớp, môn học và giáo viên.');
        return $this->out($this->svc->addSubject($c, $s, $t, $this->staff($r)));
    }

    public function removeSubject(Request $r, int $csId) { return $this->out($this->svc->removeSubject($csId, $this->staff($r))); }

    /** Hoàn tác một thao tác trong nhật ký: trả giáo viên về như trước. */
    public function undo(Request $r, int $id)
    {
        $a = DB::table('sm_class_activity')->where('id', $id)->where('action', 'like', 'assign.%')->first();
        $d = $a ? json_decode((string) $a->detail, true) : null;
        if (!$d || empty($d['cs']) || empty($d['from'])) return response()->json(['message' => 'Thao tác này không thể hoàn tác.'], 422);
        return $this->out($this->svc->reassign((int) $d['cs'], (int) $d['from'], $this->staff($r), true, 'assign.undo'));
    }

    /* ---- Xuất CSV (UTF-8 BOM – mở bằng Excel) ---- */
    public function export(Request $r, string $type)
    {
        $year = $this->yr($r);
        switch ($type) {
            case 'matrix':
                $m = $this->svc->matrix($year, $r->query('grade') ? (int) $r->query('grade') : null);
                $head = array_merge(['Lớp', 'Khối', 'GVCN'], array_map(fn ($s) => $s['name'], $m['subjects']));
                $rows = array_map(function ($c) use ($m) {
                    $line = [$c['name'], $c['grade'], $c['homeroom'] ?? ''];
                    foreach ($m['subjects'] as $s) $line[] = $m['cells'][$c['id']][$s['id']]['name'] ?? '';
                    return $line;
                }, $m['classes']);
                break;
            case 'teachers':
                $lv = ['free' => 'Chưa phân công', 'under' => 'Thiếu giờ', 'ok' => 'Đủ giờ', 'high' => 'Gần tối đa', 'over' => 'Quá tải'];
                $head = ['Mã GV', 'Họ tên', 'Môn chính', 'Số lớp', 'Tiết/tuần', 'Mức tải', 'GVCN lớp', 'Các lớp phụ trách'];
                $rows = array_map(fn ($t) => [$t['code'], $t['full_name'], $t['main_subject'], $t['classes'], $t['periods'], $lv[$t['level']] ?? '', $t['homeroom']['name'] ?? '',
                    implode('; ', array_map(fn ($a) => $a['class_name'] . ' (' . $a['subject'] . ')', $t['assignments_list']))], $this->svc->teachers($year, []));
                break;
            case 'history':
                $head = ['Thời gian', 'Người thực hiện', 'Lớp', 'Thao tác', 'Môn', 'Từ giáo viên', 'Sang giáo viên'];
                $rows = array_map(fn ($h) => [$h['created_at'], $h['staff'] ?? '', $h['class_name'], $h['action'], $h['d']['subject'] ?? '', $h['d']['fromName'] ?? '', $h['d']['toName'] ?? ''],
                    $this->svc->history($year, 1, 100)['rows']);
                break;
            default:
                return $this->bad('Loại báo cáo không hợp lệ.');
        }
        return response()->streamDownload(function () use ($head, $rows) {
            $o = fopen('php://output', 'w'); fwrite($o, "\xEF\xBB\xBF"); fputcsv($o, $head);
            foreach ($rows as $row) fputcsv($o, $row);
            fclose($o);
        }, "phan-cong-{$type}-" . date('Ymd-His') . '.csv', ['Content-Type' => 'text/csv; charset=UTF-8']);
    }
}
