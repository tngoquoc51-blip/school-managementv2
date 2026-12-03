<?php

namespace Modules\StudentGrades\Controllers;

use Illuminate\Http\Request;
use Illuminate\Routing\Controller;
use Illuminate\Support\Facades\DB;
use Modules\GradeCenter\Services\GcService as G;
use Modules\StudentGrades\Services\SgService as S;

class ToolsController extends Controller
{
    // =================== MỤC TIÊU ===================
    public function goals(Request $r)
    {
        $sid = (int) S::me($r)->id;
        $yid = S::yearId($sid, $r);
        $b = S::bundle($sid, $yid);
        if (! $b) return S::ok([]);
        $out = [];
        foreach (DB::table('sg_goals')->where('student_id', $sid)->where('school_year_id', $yid)->orderBy('semester')->orderBy('subject_id')->get() as $g) {
            $out[] = $this->goalView($b, $g);
        }
        return S::ok($out, ['year_id' => $yid]);
    }

    private function goalView(array $b, $g): array
    {
        $sem = (int) $g->semester; $target = (float) $g->target; $subId = $g->subject_id ? (int) $g->subject_id : null;
        $name = 'ĐTB chung'; $cur = null; $need = null; $hint = null;
        if ($subId) {
            $name = $b['cs'][$subId]['name'] ?? 'Môn học';
            $row = isset($b['cs'][$subId]) ? S::subjectRow($b, $subId, $sem) : null;
            $cur = $row ? $row['view']['tbm'] : null;
            if ($row && $sem > 0 && $cur === null) {
                $gr = $b['raw'][$subId][$sem] ?? null;
                $c = G::cur($b['curr'], $subId, $b['class']['grade']);
                if ($gr) $need = S::neededCk($c, ['tx1' => $gr->tx1, 'tx2' => $gr->tx2, 'tx3' => $gr->tx3, 'tx4' => $gr->tx4, 'gk' => $gr->gk], $target);
            }
            if ($row && $sem === 0 && $row['hk1']['tbm'] !== null && $row['hk2']['tbm'] === null) {
                $w = (float) G::settings()['hk2_weight'];
                $hint = ['hk2_needed' => max(0, ceil((($target - 0.05) * (1 + $w) - $row['hk1']['tbm']) / $w * 10 - 1e-9) / 10)];
            }
        } else {
            $t = S::term($b, $sem); $cur = $t['avg'];
            if ($cur !== null && ! $t['complete']) {
                $left = max(0, $t['expected'] - $t['filled']);
                $hint = $left ? ['avg_needed_remaining' => round(($target * $t['expected'] - $cur * $t['filled']) / $left, 1)] : null;
            }
        }
        $status = $cur === null ? 'waiting' : ($cur >= $target ? 'achieved' : 'behind');
        return ['id' => (int) $g->id, 'semester' => $sem, 'subject_id' => $subId, 'name' => $name, 'target' => $target, 'note' => $g->note, 'current' => $cur,
            'gap' => $cur === null ? null : round($target - $cur, 1), 'status' => $status, 'need' => $need, 'hint' => $hint];
    }

    public function saveGoal(Request $r)
    {
        $sid = (int) S::me($r)->id;
        $yid = S::yearId($sid, $r);
        $b = S::bundle($sid, $yid);
        if (! $b) return S::fail('Chưa có dữ liệu ghi danh năm học này.');
        $sem = (int) $r->input('semester', 1);
        if (! in_array($sem, [0, 1, 2], true)) return S::fail('Học kỳ không hợp lệ.');
        $sub = $r->input('subject_id');
        $sub = ($sub === null || $sub === '' || (int) $sub === 0) ? null : (int) $sub;
        if ($sub !== null && ! isset($b['cs'][$sub])) return S::fail('Môn học không thuộc lớp của bạn.');
        if ($sub !== null && $b['cs'][$sub]['kind'] === 'pass') return S::fail('Môn đánh giá bằng nhận xét không đặt mục tiêu điểm.');
        $err = null; $t = G::parseVal($r->input('target'), $err);
        if ($err || $t === null || $t < 1 || $t > 10) return S::fail('Mục tiêu phải từ 1.0 đến 10.');
        $note = mb_substr(trim((string) $r->input('note', '')), 0, 200);
        $key = ['student_id' => $sid, 'school_year_id' => $yid, 'semester' => $sem, 'subject_id' => $sub];
        $ex = DB::table('sg_goals')->where($key)->first();
        if ($ex) DB::table('sg_goals')->where('id', $ex->id)->update(['target' => $t, 'note' => $note ?: null, 'updated_at' => now()]);
        else {
            if (DB::table('sg_goals')->where('student_id', $sid)->where('school_year_id', $yid)->count() >= 40) return S::fail('Bạn đã đặt quá nhiều mục tiêu (tối đa 40).');
            DB::table('sg_goals')->insert($key + ['target' => $t, 'note' => $note ?: null, 'created_at' => now(), 'updated_at' => now()]);
        }
        return S::ok(null, ['message' => 'Đã lưu mục tiêu.']);
    }

    public function deleteGoal(Request $r, $id)
    {
        $sid = (int) S::me($r)->id;
        $n = DB::table('sg_goals')->where('id', (int) $id)->where('student_id', $sid)->delete();
        return $n ? S::ok(null, ['message' => 'Đã xoá mục tiêu.']) : S::fail('Không tìm thấy mục tiêu.', 404);
    }

    // =================== GIẢ LẬP ===================
    /** Nhập thử điểm chưa có → xem ĐTB / xếp loại / thứ hạng thay đổi thế nào (không ghi vào DB) */
    public function simulate(Request $r)
    {
        $sid = (int) S::me($r)->id;
        $yid = S::yearId($sid, $r);
        $sem = (int) $r->input('semester', 1);
        if (! in_array($sem, [1, 2], true)) return S::fail('Chọn học kỳ 1 hoặc 2 để giả lập.');
        $b = S::bundle($sid, $yid);
        if (! $b) return S::fail('Chưa có dữ liệu ghi danh năm học này.');
        $changes = $r->input('changes', []);
        if (! is_array($changes)) return S::fail('Dữ liệu giả lập không hợp lệ.');
        $ov = [];
        foreach ($changes as $c) {
            $sub = (int) ($c['subject_id'] ?? 0);
            if (! isset($b['cs'][$sub]) || $b['cs'][$sub]['kind'] === 'pass') continue;
            foreach (S::FIELDS as $f) {
                if (! array_key_exists($f, $c) || $c[$f] === null || $c[$f] === '') continue;
                $err = null; $v = G::parseVal($c[$f], $err);
                if ($err || $v === null) return S::fail("Điểm không hợp lệ ở môn {$b['cs'][$sub]['name']} ({$f}).");
                $ov[$sub][$f] = $v;
            }
        }

        $subs = []; $oldVals = []; $newVals = []; $oldYear = []; $newYear = [];
        foreach ($b['cs'] as $subId => $s) {
            if ($s['kind'] === 'pass') continue;
            $cur = G::cur($b['curr'], (int) $subId, $b['class']['grade']);
            $g = $b['raw'][$subId][$sem] ?? null;
            $base = ['tx1' => $g->tx1 ?? null, 'tx2' => $g->tx2 ?? null, 'tx3' => $g->tx3 ?? null, 'tx4' => $g->tx4 ?? null, 'gk' => $g->gk ?? null, 'ck' => $g->ck ?? null];
            $old = S::tbmOf($g, $cur);
            $merged = array_merge($base, $ov[$subId] ?? []);
            $new = G::calcTbm($merged, $cur);
            if ($old !== null) $oldVals[] = $old;
            if ($new !== null) $newVals[] = $new;
            $other = $sem === 2 ? S::tbmOf($b['raw'][$subId][1] ?? null, $cur) : S::tbmOf($b['raw'][$subId][2] ?? null, $cur);
            $h1o = $sem === 1 ? $old : $other; $h2o = $sem === 2 ? $old : $other;
            $h1n = $sem === 1 ? $new : $other; $h2n = $sem === 2 ? $new : $other;
            $yo = S::yearTbm($h1o, $h2o); $yn = S::yearTbm($h1n, $h2n);
            if ($yo !== null) $oldYear[] = $yo;
            if ($yn !== null) $newYear[] = $yn;
            $subs[] = ['subject_id' => (int) $subId, 'name' => $s['name'], 'color' => $s['color'], 'old' => $old, 'new' => $new, 'changed' => isset($ov[$subId]), 'year_new' => $yn];
        }
        $avgOld = count($oldVals) ? G::round1(array_sum($oldVals) / count($oldVals)) : null;
        $avgNew = count($newVals) ? G::round1(array_sum($newVals) / count($newVals)) : null;
        $level = $avgNew === null ? null : G::level($avgNew, min($newVals));
        // thứ hạng ước tính trong lớp (so với ĐTB hiện tại của bạn cùng lớp)
        $others = [];
        foreach ($b['an'][$sem] as $id => $st) if ($id !== $sid && $st['avg'] !== null) $others[] = (float) $st['avg'];
        $rank = $avgNew === null ? null : 1 + count(array_filter($others, fn ($v) => $v > $avgNew));
        $rankOld = $avgOld === null ? null : 1 + count(array_filter($others, fn ($v) => $v > $avgOld));
        $yAvgNew = count($newYear) ? G::round1(array_sum($newYear) / count($newYear)) : null;
        return S::ok(['semester' => $sem, 'subjects' => $subs, 'avg_old' => $avgOld, 'avg_new' => $avgNew, 'level_new' => $level,
            'rank_old' => $rankOld, 'rank_new' => $rank, 'class_size' => count($b['an'][$sem]), 'year_avg_new' => $yAvgNew,
            'year_level_new' => $yAvgNew === null ? null : G::level($yAvgNew, min($newYear))], ['message' => 'Kết quả giả lập chỉ để tham khảo, không lưu vào hệ thống.']);
    }

    // =================== THẮC MẮC / PHÚC KHẢO ===================
    public function inquiries(Request $r)
    {
        $sid = (int) S::me($r)->id;
        $subjects = G::subjects();
        $out = [];
        try {
            foreach (DB::table('sg_inquiries')->where('student_id', $sid)->orderByDesc('id')->limit(100)->get() as $q) {
                $a = (array) $q; $a['subject'] = $subjects[(int) $q->subject_id]['name'] ?? ''; $out[] = $a;
            }
        } catch (\Throwable $e) {
            return S::fail('Chưa tạo bảng sg_inquiries. Hãy chạy file SQL student_grades_module.sql trong HeidiSQL.', 500);
        }
        return S::ok($out);
    }

    public function createInquiry(Request $r)
    {
        $cfg = S::settings();
        if (! $cfg['allow_inquiry']) return S::fail('Nhà trường đang tạm tắt chức năng gửi thắc mắc điểm.', 403);
        $sid = (int) S::me($r)->id;
        $yid = S::yearId($sid, $r);
        $b = S::bundle($sid, $yid);
        if (! $b) return S::fail('Chưa có dữ liệu ghi danh năm học này.');
        $sem = (int) $r->input('semester', 1);
        if (! in_array($sem, [1, 2], true)) return S::fail('Học kỳ không hợp lệ.');
        $sub = (int) $r->input('subject_id');
        if (! isset($b['cs'][$sub])) return S::fail('Môn học không thuộc lớp của bạn.');
        $field = (string) $r->input('field', 'tbm');
        if (! in_array($field, array_merge(S::FIELDS, ['tbm', 'other']), true)) return S::fail('Cột điểm không hợp lệ.');
        $kind = $r->input('kind') === 'recheck' ? 'recheck' : 'inquiry';
        $reason = trim((string) $r->input('reason', ''));
        if (mb_strlen($reason) < 10) return S::fail('Hãy mô tả rõ thắc mắc (tối thiểu 10 ký tự).');
        $open = DB::table('sg_inquiries')->where('student_id', $sid)->whereIn('status', ['pending', 'reviewing'])->count();
        if ($open >= $cfg['inquiry_limit_open']) return S::fail("Bạn đang có {$open} thắc mắc chưa được xử lý (tối đa {$cfg['inquiry_limit_open']}). Vui lòng chờ phản hồi.");
        $dup = DB::table('sg_inquiries')->where('student_id', $sid)->where('school_year_id', $yid)->where('semester', $sem)->where('subject_id', $sub)->where('field', $field)->whereIn('status', ['pending', 'reviewing'])->exists();
        if ($dup) return S::fail('Bạn đã gửi thắc mắc cho cột điểm này và đang chờ xử lý.');
        $g = $b['raw'][$sub][$sem] ?? null;
        $curVal = null;
        if ($g) {
            if (in_array($field, S::FIELDS, true)) $curVal = $g->$field;
            elseif ($field === 'tbm') $curVal = $b['cs'][$sub]['kind'] === 'pass' ? $g->assessment : $g->tbm;
        }
        $id = DB::table('sg_inquiries')->insertGetId(['student_id' => $sid, 'school_year_id' => $yid, 'semester' => $sem, 'class_id' => $b['class_id'], 'subject_id' => $sub,
            'field' => $field, 'current_value' => $curVal === null ? null : (string) $curVal, 'kind' => $kind, 'reason' => mb_substr($reason, 0, 500), 'status' => 'pending', 'created_at' => now(), 'updated_at' => now()]);
        return S::ok(['id' => $id], ['message' => $kind === 'recheck' ? 'Đã gửi đề nghị phúc khảo. Nhà trường sẽ phản hồi trong hệ thống.' : 'Đã gửi thắc mắc. Bạn sẽ nhận thông báo khi có phản hồi.']);
    }

    public function cancelInquiry(Request $r, $id)
    {
        $sid = (int) S::me($r)->id;
        $n = DB::table('sg_inquiries')->where('id', (int) $id)->where('student_id', $sid)->whereIn('status', ['pending', 'reviewing'])
            ->update(['status' => 'cancelled', 'updated_at' => now(), 'resolved_at' => now()]);
        return $n ? S::ok(null, ['message' => 'Đã huỷ thắc mắc.']) : S::fail('Không thể huỷ (đã được xử lý hoặc không tồn tại).', 404);
    }

    // =================== THÔNG BÁO ===================
    public static function build(int $sid): array
    {
        $subjects = G::subjects();
        $items = [];
        try {
            foreach (DB::table('gc_history')->where('student_id', $sid)->orderByDesc('id')->limit(60)->get() as $h) {
                $sn = $subjects[(int) $h->subject_id]['name'] ?? 'môn học';
                $fl = ['tx1' => 'TX1', 'tx2' => 'TX2', 'tx3' => 'TX3', 'tx4' => 'TX4', 'gk' => 'giữa kỳ', 'ck' => 'cuối kỳ', 'assessment' => 'đánh giá'][$h->field] ?? (string) $h->field;
                $old = ($h->old_value === null || $h->old_value === '') ? null : $h->old_value;
                $txt = $old === null ? "Môn {$sn}: có điểm {$fl} HK{$h->semester} = {$h->new_value}." : "Môn {$sn}: điểm {$fl} HK{$h->semester} đổi từ {$old} thành {$h->new_value}.";
                if ($h->new_value === null || $h->new_value === '') $txt = "Môn {$sn}: điểm {$fl} HK{$h->semester} đã bị xoá / chờ nhập lại.";
                $items[] = ['key' => 'h' . $h->id, 'type' => $old === null ? 'new' : 'change', 'title' => $old === null ? 'Có điểm mới' : 'Điểm được cập nhật', 'text' => $txt,
                    'subject_id' => (int) $h->subject_id, 'semester' => (int) $h->semester, 'year_id' => (int) $h->school_year_id, 'at' => $h->created_at];
            }
        } catch (\Throwable $e) {}
        try {
            foreach (DB::table('sg_inquiries')->where('student_id', $sid)->whereIn('status', ['reviewing', 'resolved', 'rejected'])->orderByDesc('id')->limit(30)->get() as $q) {
                $sn = $subjects[(int) $q->subject_id]['name'] ?? 'môn học';
                $lab = ['reviewing' => 'đang được xem xét', 'resolved' => 'đã được giải quyết', 'rejected' => 'không được chấp nhận'][$q->status];
                $items[] = ['key' => 'q' . $q->id . $q->status, 'type' => 'inquiry', 'title' => 'Phản hồi thắc mắc', 'text' => "Thắc mắc môn {$sn} HK{$q->semester} {$lab}." . ($q->response ? " Phản hồi: {$q->response}" : ''),
                    'subject_id' => (int) $q->subject_id, 'semester' => (int) $q->semester, 'year_id' => (int) $q->school_year_id, 'at' => $q->updated_at];
            }
        } catch (\Throwable $e) {}
        usort($items, fn ($a, $b) => strcmp((string) $b['at'], (string) $a['at']));
        $read = [];
        try { $read = DB::table('sg_reads')->where('student_id', $sid)->pluck('nkey')->all(); } catch (\Throwable $e) {}
        $set = array_flip($read);
        foreach ($items as &$i) $i['read'] = isset($set[$i['key']]);
        return $items;
    }

    public static function countUnread(int $sid): int
    {
        return count(array_filter(self::build($sid), fn ($i) => ! $i['read']));
    }

    public function notifications(Request $r)
    {
        $sid = (int) S::me($r)->id;
        $items = self::build($sid);
        return S::ok($items, ['unread' => count(array_filter($items, fn ($i) => ! $i['read']))]);
    }

    public function markRead(Request $r)
    {
        $sid = (int) S::me($r)->id;
        $keys = $r->boolean('all') ? array_column(self::build($sid), 'key') : array_filter((array) $r->input('keys', []), 'is_string');
        foreach (array_slice(array_unique($keys), 0, 200) as $k) {
            DB::table('sg_reads')->insertOrIgnore(['student_id' => $sid, 'nkey' => mb_substr($k, 0, 40), 'read_at' => now()]);
        }
        return S::ok(null, ['message' => 'Đã đánh dấu đã đọc.']);
    }
}
