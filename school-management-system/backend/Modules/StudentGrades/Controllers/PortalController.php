<?php

namespace Modules\StudentGrades\Controllers;

use Illuminate\Http\Request;
use Illuminate\Routing\Controller;
use Illuminate\Support\Facades\DB;
use Modules\GradeCenter\Services\GcService as G;
use Modules\StudentGrades\Services\SgService as S;

class PortalController extends Controller
{
    private function semParam(Request $r, int $default = 0): int
    {
        $s = (int) $r->query('semester', $default);
        return in_array($s, [0, 1, 2], true) ? $s : $default;
    }

    public function meta(Request $r)
    {
        $st = S::me($r);
        $ys = S::years((int) $st->id);
        $sid = (int) $st->id;
        $unread = 0; $openInq = 0;
        try { $unread = ToolsController::countUnread($sid); } catch (\Throwable $e) {}
        try { $openInq = DB::table('sg_inquiries')->where('student_id', $sid)->whereIn('status', ['pending', 'reviewing'])->count(); } catch (\Throwable $e) {}
        $curSem = (int) (DB::table('sm_semesters')->where('is_current', 1)->value('code') ?: 1);
        return S::ok([
            'student' => ['id' => $sid, 'code' => $st->code, 'name' => $st->full_name, 'gender' => $st->gender, 'birth_date' => $st->birth_date],
            'years' => $ys, 'current_semester' => $curSem, 'settings' => S::settings(), 'unread' => $unread, 'open_inquiries' => $openInq,
            'levels' => G::settings(),
        ]);
    }

    public function overview(Request $r)
    {
        $sid = (int) S::me($r)->id;
        $yid = S::yearId($sid, $r);
        $b = S::bundle($sid, $yid);
        if (! $b) return S::ok(['empty' => true, 'message' => 'Chưa có dữ liệu ghi danh cho năm học này.']);

        $terms = ['hk1' => S::term($b, 1), 'hk2' => S::term($b, 2), 'year' => S::term($b, 0)];
        $r1 = S::rows($b, 1); $r2 = S::rows($b, 2); $ry = S::rows($b, 0);

        // học kỳ đang xem = HK2 nếu đã có điểm, ngược lại HK1
        $focus = $terms['hk2']['filled'] > 0 ? 2 : 1;
        $rows = $focus === 2 ? $r2 : $r1;
        $scored = array_values(array_filter($rows, fn ($x) => $x['kind'] === 'score' && $x['view']['tbm'] !== null));
        usort($scored, fn ($a, $c) => $c['view']['tbm'] <=> $a['view']['tbm']);
        $best = array_slice($scored, 0, 3);
        $weak = array_slice(array_reverse($scored), 0, 3);

        $cfg = G::settings();
        $insights = [];
        foreach ($scored as $x) {
            if ($x['view']['tbm'] < $cfg['pass_line']) $insights[] = ['type' => 'danger', 'text' => "Môn {$x['name']} đang dưới {$cfg['pass_line']} ({$x['view']['tbm']}). Cần cải thiện trong các bài kiểm tra tới.", 'subject_id' => $x['subject_id']];
        }
        foreach ($ry as $x) {
            if ($x['delta'] !== null && $x['delta'] <= -1.0) $insights[] = ['type' => 'warn', 'text' => "Môn {$x['name']} giảm " . abs($x['delta']) . ' điểm từ HK1 sang HK2.', 'subject_id' => $x['subject_id']];
            if ($x['delta'] !== null && $x['delta'] >= 1.0) $insights[] = ['type' => 'good', 'text' => "Môn {$x['name']} tăng {$x['delta']} điểm từ HK1 sang HK2. Tiếp tục phát huy!", 'subject_id' => $x['subject_id']];
        }
        foreach ($rows as $x) {
            if ($x['kind'] === 'pass' && $x['view']['assessment'] === 'Chưa đạt') $insights[] = ['type' => 'danger', 'text' => "Môn {$x['name']} (đánh giá bằng nhận xét) đang ở mức Chưa đạt.", 'subject_id' => $x['subject_id']];
        }
        $pending = count(array_filter($rows, fn ($x) => $x['state'] !== 'full'));
        if ($pending) $insights[] = ['type' => 'info', 'text' => "Còn $pending môn chưa có đủ điểm trong HK$focus. Điểm sẽ hiện khi giáo viên nhập xong.", 'subject_id' => null];
        if ($terms['hk1']['avg'] !== null && $terms['hk2']['avg'] !== null) {
            $d = round($terms['hk2']['avg'] - $terms['hk1']['avg'], 1);
            $insights[] = ['type' => $d >= 0 ? 'good' : 'warn', 'text' => 'ĐTB HK2 ' . ($d >= 0 ? 'tăng ' : 'giảm ') . abs($d) . ' so với HK1.', 'subject_id' => null];
        }
        $order = ['danger' => 0, 'warn' => 1, 'info' => 2, 'good' => 3];
        usort($insights, fn ($a, $c) => $order[$a['type']] <=> $order[$c['type']]);

        // phân bố điểm theo khoảng của học sinh
        $dist = ['<3.5' => 0, '3.5-4.9' => 0, '5-6.4' => 0, '6.5-7.9' => 0, '>=8' => 0];
        foreach ($scored as $x) {
            $v = $x['view']['tbm'];
            $dist[$v < 3.5 ? '<3.5' : ($v < 5 ? '3.5-4.9' : ($v < 6.5 ? '5-6.4' : ($v < 8 ? '6.5-7.9' : '>=8')))]++;
        }

        $series = array_map(fn ($x) => ['name' => $x['name'], 'color' => $x['color'], 'hk1' => $x['hk1']['tbm'], 'hk2' => $x['hk2']['tbm'], 'year' => $x['year']['tbm'] ?? null, 'class_avg' => $x['class']['avg'] ?? null], array_values(array_filter($ry, fn ($x) => $x['kind'] === 'score')));

        return S::ok(['year_id' => $yid, 'year' => $b['year'], 'class' => $b['class'], 'terms' => $terms, 'focus' => $focus,
            'best' => $best, 'weak' => $weak, 'insights' => array_slice($insights, 0, 8), 'distribution' => $dist, 'series' => $series]);
    }

    public function grades(Request $r)
    {
        $sid = (int) S::me($r)->id;
        $yid = S::yearId($sid, $r);
        $sem = $this->semParam($r, 1);
        $b = S::bundle($sid, $yid);
        if (! $b) return S::ok(['empty' => true, 'rows' => []]);
        return S::ok(['year_id' => $yid, 'year' => $b['year'], 'semester' => $sem, 'class' => $b['class'], 'rows' => S::rows($b, $sem), 'term' => S::term($b, $sem)]);
    }

    public function subject(Request $r, $id)
    {
        $sid = (int) S::me($r)->id;
        $yid = S::yearId($sid, $r);
        $b = S::bundle($sid, $yid);
        $id = (int) $id;
        if (! $b || ! isset($b['cs'][$id])) return S::fail('Không tìm thấy môn học trong lớp của bạn.', 404);
        $sem = $this->semParam($r, 1);
        $s = $b['cs'][$id];
        $cur = G::cur($b['curr'], $id, $b['class']['grade']);

        // phân bố điểm của lớp trong môn
        $edges = [[0, 3.5], [3.5, 5], [5, 6.5], [6.5, 8], [8, 10.01]];
        $labels = ['<3.5', '3.5–4.9', '5–6.4', '6.5–7.9', '≥8'];
        $buckets = array_fill(0, 5, 0); $mine = $b['an'][$sem][$sid]['cells'][$id]['tbm'] ?? null; $myBucket = null;
        foreach ($b['an'][$sem] as $st) {
            $v = $st['cells'][$id]['tbm'] ?? null; if ($v === null) continue;
            foreach ($edges as $i => [$lo, $hi]) if ($v >= $lo && $v < $hi) { $buckets[$i]++; if ($mine !== null && (float) $mine >= $lo && (float) $mine < $hi) $myBucket = $i; }
        }

        $row1 = S::subjectRow($b, $id, 1); $row2 = S::subjectRow($b, $id, 2); $rowY = S::subjectRow($b, $id, 0);

        // lịch sử thay đổi điểm của chính học sinh trong môn
        $hist = [];
        try {
            foreach (DB::table('gc_history')->where('student_id', $sid)->where('subject_id', $id)->where('school_year_id', $yid)->orderByDesc('id')->limit(30)->get() as $h) {
                $hist[] = ['id' => (int) $h->id, 'semester' => (int) $h->semester, 'field' => $h->field, 'old' => $h->old_value, 'new' => $h->new_value, 'action' => $h->action, 'reason' => $h->reason, 'by' => $h->actor_name, 'at' => $h->created_at];
            }
        } catch (\Throwable $e) {}

        // mục tiêu gợi ý
        $plan = [];
        if ($s['kind'] === 'score') {
            foreach ([1, 2] as $hk) {
                $g = $b['raw'][$id][$hk] ?? null;
                $arr = $g ? ['tx1' => $g->tx1, 'tx2' => $g->tx2, 'tx3' => $g->tx3, 'tx4' => $g->tx4, 'gk' => $g->gk] : [];
                if (! $g || $g->ck !== null) continue;
                foreach ([5.0, 6.5, 8.0, 9.0] as $t) { $n = S::neededCk($cur, $arr, $t); if ($n) $plan[] = ['semester' => $hk, 'target' => $t] + $n; }
            }
        }

        $inq = [];
        try { foreach (DB::table('sg_inquiries')->where('student_id', $sid)->where('subject_id', $id)->where('school_year_id', $yid)->orderByDesc('id')->limit(10)->get() as $q) $inq[] = (array) $q; } catch (\Throwable $e) {}

        return S::ok(['year_id' => $yid, 'subject' => ['id' => $id, 'name' => $s['name'], 'code' => $s['code'], 'kind' => $s['kind'], 'color' => $s['color'], 'teacher' => $s['teacher']],
            'weights' => ['tx' => $cur['w_tx'], 'gk' => $cur['w_gk'], 'ck' => $cur['w_ck'], 'tx_count' => $cur['tx_count']],
            'hk1' => $row1, 'hk2' => $row2, 'year' => $rowY, 'semester' => $sem,
            'distribution' => ['labels' => $labels, 'counts' => $buckets, 'mine' => $myBucket], 'history' => $hist, 'plan' => $plan, 'inquiries' => $inq]);
    }

    public function compare(Request $r)
    {
        $sid = (int) S::me($r)->id;
        $yid = S::yearId($sid, $r);
        $sem = $this->semParam($r, 1);
        $b = S::bundle($sid, $yid);
        if (! $b) return S::ok(['empty' => true]);
        $rows = array_values(array_filter(S::rows($b, $sem), fn ($x) => $x['kind'] === 'score'));
        $subjects = array_map(fn ($x) => ['subject_id' => $x['subject_id'], 'name' => $x['name'], 'color' => $x['color'], 'mine' => $x['view']['tbm'], 'class_avg' => $x['class']['avg'] ?? null, 'class_max' => $x['class']['max'] ?? null, 'class_min' => $x['class']['min'] ?? null, 'above' => $x['class']['above'] ?? null, 'rank' => $x['rank'], 'n' => $x['class']['n'] ?? null], $rows);

        // lịch sử qua các năm
        $hist = [];
        foreach (S::years($sid) as $y) {
            $bb = S::bundle($sid, $y['year_id']); if (! $bb) continue;
            $hist[] = ['year_id' => $y['year_id'], 'label' => $y['label'], 'class' => $y['class_name'], 'hk1' => S::term($bb, 1), 'hk2' => S::term($bb, 2), 'year' => S::term($bb, 0)];
        }
        return S::ok(['year_id' => $yid, 'semester' => $sem, 'term' => S::term($b, $sem), 'subjects' => $subjects, 'history' => array_reverse($hist)]);
    }

    public function export(Request $r)
    {
        $st = S::me($r);
        $sid = (int) $st->id;
        $yid = S::yearId($sid, $r);
        $sem = $this->semParam($r, 0);
        $b = S::bundle($sid, $yid);
        if (! $b) return S::fail('Chưa có dữ liệu để xuất.');
        $rows = S::rows($b, $sem);
        $head = $sem === 0 ? ['Môn', 'ĐTB HK1', 'ĐTB HK2', 'Cả năm', 'Xếp loại'] : ['Môn', 'TX1', 'TX2', 'TX3', 'TX4', 'Giữa kỳ', 'Cuối kỳ', 'TBM', 'Xếp loại'];
        $out = [];
        foreach ($rows as $x) {
            if ($sem === 0) {
                $out[] = [$x['name'], $x['hk1']['tbm'] ?? $x['hk1']['assessment'], $x['hk2']['tbm'] ?? $x['hk2']['assessment'], $x['year']['tbm'] ?? $x['year']['assessment'], $x['level']];
            } else {
                $h = $x['hk' . $sem];
                $out[] = [$x['name'], $h['tx'][0] ?? '', $h['tx'][1] ?? '', $h['tx'][2] ?? '', $h['tx'][3] ?? '', $h['gk'], $h['ck'], $x['kind'] === 'pass' ? $h['assessment'] : $h['tbm'], $x['level']];
            }
        }
        $t = S::term($b, $sem);
        $out[] = []; $out[] = ['Học sinh', $st->full_name, 'Mã', $st->code, 'Lớp', $b['class']['name']];
        $out[] = ['ĐTB', $t['avg'], 'Xếp loại', $t['level'], 'Hạnh kiểm', $t['conduct']];
        $name = 'bang-diem-' . $st->code . '-' . ($sem === 0 ? 'ca-nam' : 'hk' . $sem) . '.csv';
        return G::csv($name, $head, $out);
    }
}
