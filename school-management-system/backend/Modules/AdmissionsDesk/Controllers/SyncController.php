<?php

namespace Modules\AdmissionsDesk\Controllers;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Modules\AdmissionsDesk\Services\AdmissionsService as A;

/**
 * Đồng bộ Hồ sơ tuyển sinh từ DỮ LIỆU THẬT của trường (sm_students + sm_student_profiles + sm_accounts + lớp).
 * Mỗi học sinh chưa có hồ sơ tuyển sinh -> tạo 1 hồ sơ trạng thái "Đã nhập học", gắn mã học sinh + lớp.
 * Chạy lại bao nhiêu lần cũng không tạo trùng (nhận biết bằng sm_adm_meta.student_id).
 */
class SyncController extends BaseController
{
    private const UNKNOWN = 'Chưa cập nhật';

    /** Giải mã số điện thoại (hệ thống lưu mã hóa bằng Crypt của Laravel); nếu là số thường thì dùng luôn. */
    private function phone(?string $v): string
    {
        if (! $v) { return ''; }
        try { $v = Crypt::decryptString($v); } catch (\Throwable $e) { /* không mã hóa */ }
        $d = preg_replace('/\D+/', '', (string) $v) ?? '';
        return strlen($d) >= 9 && strlen($d) <= 15 ? $d : '';
    }

    private function pending(array $years = [])
    {
        $q = DB::table('sm_students as s')->leftJoin('sm_adm_meta as m', 'm.student_id', '=', 's.id')->whereNull('m.student_id');
        if ($years) { $q->whereIn('s.admission_year', $years); }
        return $q;
    }

    public function preview()
    {
        $all = DB::table('sm_students')->selectRaw('admission_year AS y, COUNT(*) AS n')->groupBy('admission_year')->orderByDesc('y')->pluck('n', 'y');
        $linked = DB::table('sm_adm_meta as m')->join('sm_students as s', 's.id', '=', 'm.student_id')->selectRaw('s.admission_year AS y, COUNT(*) AS n')->groupBy('s.admission_year')->pluck('n', 'y');
        $out = [];
        foreach ($all as $y => $n) {
            $out[] = ['year' => (int) $y, 'students' => (int) $n, 'synced' => (int) ($linked[$y] ?? 0), 'pending' => (int) $n - (int) ($linked[$y] ?? 0)];
        }
        return $this->ok(['cohorts' => $out, 'latest' => $out ? $out[0]['year'] : null]);
    }

    public function run(Request $req)
    {
        $d = $this->validated($req, ['years' => 'nullable|array', 'years.*' => 'integer', 'latest' => 'nullable|boolean']);
        $years = array_map('intval', $d['years'] ?? []);
        if (! $years) {
            $latest = (int) DB::table('sm_students')->max('admission_year');
            if (! $latest) { return $this->ok(['created' => 0, 'skipped' => 0], 'Chưa có học sinh nào trong hệ thống.'); }
            $years = [$latest];
        }
        $actor = $this->actor($req);
        $created = 0; $skipped = 0; $now = A::now();

        $ids = $this->pending($years)->orderBy('s.id')->pluck('s.id')->all();
        foreach (array_chunk($ids, 100) as $chunk) {
            DB::transaction(function () use ($chunk, $actor, $now, &$created, &$skipped) {
                $rows = DB::table('sm_students as s')
                    ->leftJoin('sm_student_profiles as p', 'p.student_id', '=', 's.id')
                    ->leftJoin('sm_accounts as ac', 'ac.student_id', '=', 's.id')
                    ->leftJoin('sm_classes as c', 'c.id', '=', 's.class_id')
                    ->whereIn('s.id', $chunk)
                    ->get(['s.id', 's.code', 's.full_name', 's.gender', 's.birth_date', 's.admission_year', 's.created_at', 's.class_id', 'c.name AS class_name',
                        'p.father_name', 'p.mother_name', 'p.guardian_name', 'p.father_phone', 'p.mother_phone', 'p.guardian_phone', 'p.phone AS home_phone', 'ac.email']);
                foreach ($rows as $s) {
                    $classId = $s->class_id ?: DB::table('sm_enrollments')->where('student_id', $s->id)->orderByDesc('school_year_id')->value('class_id');
                    $className = $s->class_name ?: ($classId ? DB::table('sm_classes')->where('id', $classId)->value('name') : null);
                    $parent = $s->father_name ?: ($s->mother_name ?: ($s->guardian_name ?: self::UNKNOWN));
                    $phone = $this->phone($s->father_phone) ?: ($this->phone($s->mother_phone) ?: ($this->phone($s->guardian_phone) ?: $this->phone($s->home_phone)));
                    $code = 'TS' . $s->admission_year . '-' . str_pad(substr((string) $s->code, 4), 5, '0', STR_PAD_LEFT);
                    if (DB::table('sm_admissions')->where('code', $code)->exists()) { $skipped++; continue; }
                    $note = 'Học sinh ' . $s->code . ($className ? ' · lớp ' . $className : '') . ' đã nhập học.';
                    $aid = DB::table('sm_admissions')->insertGetId([
                        'code' => $code, 'full_name' => $s->full_name, 'dob' => $s->birth_date, 'gender' => $s->gender, 'middle_school' => self::UNKNOWN,
                        'parent_name' => mb_substr($parent, 0, 80), 'phone' => $phone, 'email' => $s->email, 'track' => 'Chưa xác định', 'note' => null,
                        'status' => 'enrolled', 'status_note' => mb_substr($note, 0, 255), 'created_at' => $s->created_at ?: $now, 'updated_at' => $now,
                    ]);
                    DB::table('sm_adm_meta')->insert([
                        'admission_id' => $aid, 'source' => 'system', 'student_id' => $s->id, 'class_id' => $classId, 'enrolled_at' => $s->created_at ?: $now,
                        'enrolled_by' => 'Đồng bộ hệ thống', 'updated_at' => $now,
                    ]);
                    A::log($aid, 'system', 'Tạo hồ sơ từ học sinh ' . $s->code . ($className ? ' (lớp ' . $className . ')' : '') . ' - đồng bộ từ hồ sơ học sinh của trường', $actor);
                    $created++;
                }
            });
        }
        // Bổ sung số điện thoại cho hồ sơ đồng bộ bằng SQL (SQL không giải mã được số điện thoại)
        $filled = 0;
        $need = DB::table('sm_admissions as a')->join('sm_adm_meta as m', 'm.admission_id', '=', 'a.id')->join('sm_student_profiles as p', 'p.student_id', '=', 'm.student_id')
            ->where('m.source', 'system')->where('a.phone', '')->get(['a.id', 'p.father_phone', 'p.mother_phone', 'p.guardian_phone', 'p.phone AS home_phone']);
        foreach ($need as $n) {
            $ph = $this->phone($n->father_phone) ?: ($this->phone($n->mother_phone) ?: ($this->phone($n->guardian_phone) ?: $this->phone($n->home_phone)));
            if ($ph !== '') { DB::table('sm_admissions')->where('id', $n->id)->update(['phone' => $ph]); $filled++; }
        }
        return $this->ok(['created' => $created, 'skipped' => $skipped], $created ? "Đã đồng bộ $created học sinh vào hồ sơ tuyển sinh" : 'Không có học sinh mới cần đồng bộ');
    }
}
