<?php

namespace Modules\Competition\Controllers;

use Illuminate\Http\Request;

class AwardController extends BaseController
{
    public function index(Request $r)
    {
        [$p, $err] = $this->pickPeriod($r);
        if ($err) return $err;
        return $this->success(['period' => $p, 'items' => $this->repo->awards((int) $p['id'])]);
    }

    /** Khen thưởng thủ công (danh hiệu đặc biệt, lớp tiến bộ…) — chỉ khi kỳ đã chốt hoặc công bố. */
    public function store(Request $r)
    {
        if ($e = $this->check($r->all(), ['period_id' => 'required|integer', 'class_id' => 'required|integer', 'award_type' => 'required|in:special,progress', 'title' => 'required|max:160', 'note' => 'nullable|max:255'])) return $e;
        $p = $this->repo->period((int) $r->input('period_id'));
        if (! $p) return $this->error('Không tìm thấy kỳ thi đua', 404);
        if (! in_array($p['status'], ['closed', 'published'], true)) return $this->error('Hãy chốt kỳ trước khi trao khen thưởng', 422);
        $c = $this->repo->classOne((int) $r->input('class_id'));
        if (! $c || (int) $c['school_year_id'] !== (int) $p['school_year_id']) return $this->error('Lớp không thuộc năm học của kỳ này', 422);
        if ($this->repo->one('SELECT id FROM sm_cp_awards WHERE period_id = ? AND class_id = ? AND award_type = ?', [$p['id'], $c['id'], $r->input('award_type')])) {
            return $this->error("Lớp {$c['name']} đã có danh hiệu loại này trong kỳ", 422);
        }
        $row = null;
        foreach ($this->repo->ranking($p) as $x) if ($x['id'] === (int) $c['id']) $row = $x;
        $id = $this->repo->insert(
            'INSERT INTO sm_cp_awards (period_id, class_id, award_type, title, rank_no, total, note, auto_generated, decided_by) VALUES (?,?,?,?,?,?,?,0,?)',
            [$p['id'], $c['id'], $r->input('award_type'), trim($r->input('title')), $row['rank'] ?? null, $row['total'] ?? null, $this->nullable($r->input('note')), $this->name($r)]
        );
        $this->repo->log((int) $p['id'], $this->name($r), 'award.create', "Trao \"" . trim($r->input('title')) . "\" cho lớp {$c['name']}");
        return $this->success(['id' => $id], 'Đã trao khen thưởng', 201);
    }

    public function destroy(Request $r, int $id)
    {
        $a = $this->repo->one('SELECT a.*, c.name AS class_name FROM sm_cp_awards a JOIN sm_classes c ON c.id = a.class_id WHERE a.id = ?', [$id]);
        if (! $a) return $this->error('Không tìm thấy khen thưởng', 404);
        $this->repo->exec('DELETE FROM sm_cp_awards WHERE id = ?', [$id]);
        $this->repo->log((int) $a['period_id'], $this->name($r), 'award.delete', "Gỡ \"{$a['title']}\" của lớp {$a['class_name']}");
        return $this->success(null, 'Đã gỡ khen thưởng');
    }
}
