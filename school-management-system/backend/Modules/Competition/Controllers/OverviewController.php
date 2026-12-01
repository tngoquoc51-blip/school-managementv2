<?php

namespace Modules\Competition\Controllers;

use Illuminate\Http\Request;
use Modules\Competition\Support\CompRepo;

class OverviewController extends BaseController
{
    public function profile(Request $r)
    {
        return $this->success(['user' => $this->me($r), 'ready' => $this->repo->ready()]);
    }

    /** Danh mục dùng chung cho mọi tab: năm học, kỳ, tiêu chí, lớp, nhóm, cài đặt. */
    public function lookups(Request $r)
    {
        if (! $this->repo->ready()) return $this->error('Chưa tạo bảng Thi đua. Hãy chạy file 08_competition.sql trong HeidiSQL.', 503);
        $y = $this->repo->year();
        if (! $y) return $this->error('Chưa có năm học nào trong hệ thống', 404);
        $yid = (int) $y['id'];
        return $this->success([
            'year' => $y,
            'periods' => $this->repo->periods($yid),
            'default_period' => $this->repo->defaultPeriod($yid),
            'criteria' => $this->repo->criteria(),
            'classes' => $this->repo->classes($yid),
            'groups' => CompRepo::GROUPS, 'tiers' => CompRepo::TIERS, 'award_types' => CompRepo::AWARD_TYPES,
            'settings' => $this->repo->settings(),
        ]);
    }

    public function overview(Request $r)
    {
        [$p, $err] = $this->pickPeriod($r);
        if ($err) return $err;
        return $this->success(['period' => $p] + $this->repo->overview($p));
    }

    public function ranking(Request $r)
    {
        [$p, $err] = $this->pickPeriod($r);
        if ($err) return $err;
        $rows = $this->repo->ranking($p);
        $grade = (int) $r->query('grade', 0);
        $tier = (string) $r->query('tier', '');
        $q = mb_strtolower(trim((string) $r->query('q', '')));
        $total = count($rows);
        $rows = array_values(array_filter($rows, function ($x) use ($grade, $tier, $q) {
            if ($grade && $x['grade'] !== $grade) return false;
            if ($tier && $x['tier'] !== $tier) return false;
            if ($q !== '' && ! str_contains(mb_strtolower($x['name'] . ' ' . ($x['homeroom'] ?? '')), $q)) return false;
            return true;
        }));
        $sort = (string) $r->query('sort', 'rank');
        $dir = $r->query('dir', 'asc') === 'desc' ? -1 : 1;
        if ($sort !== 'rank') {
            usort($rows, function ($a, $b) use ($sort, $dir) {
                $va = $sort === 'name' ? $a['name'] : ($a[$sort] ?? ($a['groups'][$sort] ?? 0));
                $vb = $sort === 'name' ? $b['name'] : ($b[$sort] ?? ($b['groups'][$sort] ?? 0));
                return $dir * ($va <=> $vb);
            });
        } elseif ($dir === -1) {
            $rows = array_reverse($rows);
        }
        return $this->success(['period' => $p, 'items' => $rows, 'total' => $total]);
    }

    public function classDetail(Request $r, int $id)
    {
        [$p, $err] = $this->pickPeriod($r);
        if ($err) return $err;
        $c = $this->repo->classOne($id);
        if (! $c) return $this->error('Không tìm thấy lớp', 404);
        return $this->success($this->repo->classDetail($p, $c));
    }

    public function report(Request $r)
    {
        [$p, $err] = $this->pickPeriod($r);
        if ($err) return $err;
        return $this->success($this->repo->report($p));
    }

    /** Xuất bảng xếp hạng ra CSV (mở được bằng Excel, có BOM để không lỗi tiếng Việt). */
    public function export(Request $r)
    {
        [$p, $err] = $this->pickPeriod($r);
        if ($err) return $err;
        $rep = $this->repo->report($p);
        $out = fopen('php://temp', 'r+');
        fputcsv($out, [$p['name'] . ' (' . $p['start_date'] . ' → ' . $p['end_date'] . ')']);
        $head = ['Hạng', 'Hạng trong khối', 'Lớp', 'Khối', 'GVCN', 'Sĩ số', 'Điểm gốc', 'Điểm cộng', 'Điểm trừ', 'Tổng điểm', 'Xếp loại', 'Hạng kỳ trước', 'Biến động'];
        foreach (CompRepo::GROUPS as $g) $head[] = $g;
        fputcsv($out, $head);
        foreach ($rep['ranking'] as $x) {
            $row = [$x['rank'], $x['rank_grade'], $x['name'], $x['grade'], $x['homeroom'] ?? '', $x['students'], $p['base_score'], $x['plus'], $x['minus'], $x['total'], CompRepo::TIERS[$x['tier']], $x['prev_rank'] ?? '', $x['move'] ?? ''];
            foreach (array_keys(CompRepo::GROUPS) as $g) $row[] = $x['groups'][$g];
            fputcsv($out, $row);
        }
        rewind($out);
        $csv = "\xEF\xBB\xBF" . stream_get_contents($out);
        fclose($out);
        $this->repo->log((int) $p['id'], $this->name($r), 'export', 'Xuất bảng xếp hạng ' . $p['name']);
        $file = 'thi-dua-' . preg_replace('/[^a-z0-9]+/', '-', strtolower(iconv('UTF-8', 'ASCII//TRANSLIT', $p['name']) ?: 'ky')) . '.csv';
        return response($csv, 200, ['Content-Type' => 'text/csv; charset=UTF-8', 'Content-Disposition' => 'attachment; filename="' . $file . '"']);
    }

    public function logs(Request $r)
    {
        $pid = (int) $r->query('period_id', 0) ?: null;
        return $this->success($this->repo->logs($pid, (int) $r->query('limit', 60)));
    }

    public function settings()
    {
        return $this->success($this->repo->settingRows());
    }

    public function updateSettings(Request $r)
    {
        $vals = $r->input('values');
        if (! is_array($vals) || ! $vals) return $this->error('Thiếu dữ liệu cài đặt', 422);
        $ranges = [
            'base_score' => [50, 200], 'tier_excellent' => [50, 300], 'tier_good' => [50, 300], 'tier_pass' => [0, 300],
            'att_target' => [50, 100], 'att_factor' => [0, 10], 'gpa_target' => [0, 10], 'gpa_factor' => [0, 20], 'require_approval' => [0, 1], 'min_year_competition' => [1, 100],
        ];
        $cur = $this->repo->settings();
        foreach ($vals as $k => $v) {
            if (! isset($ranges[$k])) return $this->error("Cài đặt không tồn tại: $k", 422);
            if (! is_numeric($v) || $v < $ranges[$k][0] || $v > $ranges[$k][1]) return $this->error("Giá trị \"$k\" phải nằm trong khoảng {$ranges[$k][0]} – {$ranges[$k][1]}", 422);
            $cur[$k] = (string) $v;
        }
        if (! ((float) $cur['tier_excellent'] > (float) $cur['tier_good'] && (float) $cur['tier_good'] > (float) $cur['tier_pass'])) {
            return $this->error('Các mức xếp loại phải giảm dần: Xuất sắc > Tốt > Khá', 422);
        }
        foreach ($vals as $k => $v) $this->repo->setSetting($k, (string) $v);
        $this->repo->log(null, $this->name($r), 'settings', 'Cập nhật cài đặt thi đua: ' . implode(', ', array_keys($vals)));
        return $this->success($this->repo->settingRows(), 'Đã lưu cài đặt');
    }
}
