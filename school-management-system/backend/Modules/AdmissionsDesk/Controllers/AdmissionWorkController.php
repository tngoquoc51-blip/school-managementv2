<?php

namespace Modules\AdmissionsDesk\Controllers;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Modules\AdmissionsDesk\Services\AdmissionsService as A;

/** Xử lý một hồ sơ: bổ sung thông tin, liên hệ, nhắc việc, giấy tờ, nhập học, mẫu tin nhắn. */
class AdmissionWorkController extends BaseController
{
    private function admission(int $id): object
    {
        $a = DB::table('sm_admissions')->where('id', $id)->first();
        if (! $a) {
            $this->stop('Không tìm thấy hồ sơ.', 404);
        }
        return $a;
    }

    // ------------------------------------------------------------ thông tin bổ sung / xét tuyển
    public function meta(Request $req, int $id)
    {
        $a = $this->admission($id);
        $d = $this->validated($req, [
            'priority' => 'nullable|in:normal,high,urgent', 'is_starred' => 'nullable|boolean', 'assigned_to' => 'nullable|string|max:80',
            'source' => 'nullable|in:' . implode(',', array_keys(A::SOURCE)),
            'score_math' => 'nullable|numeric|min:0|max:10', 'score_lit' => 'nullable|numeric|min:0|max:10', 'score_eng' => 'nullable|numeric|min:0|max:10',
            'bonus' => 'nullable|numeric|min:0|max:5', 'interview_at' => 'nullable|date', 'interview_result' => 'nullable|in:pending,pass,fail', 'interview_note' => 'nullable|string|max:255',
        ], ['score_math.max' => 'Điểm tối đa là 10.', 'score_lit.max' => 'Điểm tối đa là 10.', 'score_eng.max' => 'Điểm tối đa là 10.', 'bonus.max' => 'Điểm ưu tiên tối đa 5.']);
        $actor = $this->actor($req);
        A::ensureMeta($id);
        $old = DB::table('sm_adm_meta')->where('admission_id', $id)->first();
        $upd = [];
        foreach (array_keys($d) as $k) {
            $v = $d[$k];
            $upd[$k] = ($v === '' ? null : $v);
        }
        if (isset($upd['is_starred'])) { $upd['is_starred'] = $upd['is_starred'] ? 1 : 0; }
        if (array_key_exists('bonus', $upd) && $upd['bonus'] === null) { $upd['bonus'] = 0; }
        if (array_key_exists('priority', $upd) && $upd['priority'] === null) { $upd['priority'] = 'normal'; }
        if (! $upd) { return $this->ok(null, 'Không có thay đổi'); }
        DB::table('sm_adm_meta')->where('admission_id', $id)->update($upd + ['updated_at' => A::now()]);

        if (array_key_exists('assigned_to', $upd) && ($old->assigned_to ?? null) !== $upd['assigned_to']) {
            A::log($id, 'system', $upd['assigned_to'] ? 'Giao cho ' . $upd['assigned_to'] . ' phụ trách' : 'Bỏ người phụ trách', $actor);
        }
        if (array_key_exists('priority', $upd) && ($old->priority ?? 'normal') !== $upd['priority']) {
            A::log($id, 'system', 'Đặt mức ưu tiên: ' . A::PRIORITY[$upd['priority']], $actor);
        }
        if (array_intersect(['score_math', 'score_lit', 'score_eng', 'bonus'], array_keys($upd))) {
            $m = DB::table('sm_adm_meta')->where('admission_id', $id)->first();
            A::log($id, 'exam', sprintf('Nhập điểm xét tuyển: Toán %s · Văn %s · Anh %s · ưu tiên %s', $m->score_math ?? '—', $m->score_lit ?? '—', $m->score_eng ?? '—', $m->bonus), $actor);
        }
        if (array_key_exists('interview_at', $upd) || array_key_exists('interview_result', $upd)) {
            $m = DB::table('sm_adm_meta')->where('admission_id', $id)->first();
            $rs = ['pending' => 'chờ kết quả', 'pass' => 'đạt', 'fail' => 'chưa đạt'][$m->interview_result ?? ''] ?? '';
            A::log($id, 'exam', 'Phỏng vấn: ' . ($m->interview_at ? date('d/m/Y H:i', strtotime($m->interview_at)) : 'chưa đặt lịch') . ($rs ? " · $rs" : ''), $actor);
        }
        return $this->ok(null, 'Đã lưu');
    }

    // ------------------------------------------------------------ lịch sử liên hệ
    public function addEvent(Request $req, int $id)
    {
        $this->admission($id);
        $d = $this->validated($req, ['kind' => 'required|in:' . implode(',', A::MANUAL_KINDS), 'body' => 'required|string|min:2|max:1000'], ['body.required' => 'Vui lòng nhập nội dung liên hệ.', 'body.min' => 'Nội dung quá ngắn.']);
        A::ensureMeta($id);
        A::log($id, $d['kind'], trim($d['body']), $this->actor($req));
        DB::table('sm_admissions')->where('id', $id)->where('status', 'new')->update(['status' => 'contacted', 'updated_at' => A::now()]);
        return $this->ok(null, 'Đã ghi vào lịch sử liên hệ', 201);
    }

    // ------------------------------------------------------------ nhắc việc
    public function addTask(Request $req, int $id)
    {
        $this->admission($id);
        $d = $this->validated($req, ['title' => 'required|string|min:2|max:160', 'due_at' => 'required|date'], ['title.required' => 'Vui lòng nhập nội dung nhắc việc.', 'due_at.required' => 'Vui lòng chọn thời hạn.']);
        $actor = $this->actor($req);
        $due = date('Y-m-d H:i:s', strtotime($d['due_at']));
        $tid = DB::table('sm_adm_tasks')->insertGetId(['admission_id' => $id, 'title' => trim($d['title']), 'due_at' => $due, 'created_by' => $actor, 'created_at' => A::now()]);
        A::log($id, 'task', 'Đặt nhắc việc: ' . trim($d['title']) . ' (hạn ' . date('d/m/Y H:i', strtotime($due)) . ')', $actor);
        return $this->ok(['id' => $tid], 'Đã tạo nhắc việc', 201);
    }

    public function doneTask(Request $req, int $id, bool $done = true)
    {
        $t = DB::table('sm_adm_tasks')->where('id', $id)->first();
        if (! $t) { return $this->fail('Không tìm thấy nhắc việc.', 404); }
        $actor = $this->actor($req);
        DB::table('sm_adm_tasks')->where('id', $id)->update($done ? ['done' => 1, 'done_at' => A::now(), 'done_by' => $actor] : ['done' => 0, 'done_at' => null, 'done_by' => null]);
        A::log((int) $t->admission_id, 'task', ($done ? 'Hoàn thành: ' : 'Mở lại: ') . $t->title, $actor);
        return $this->ok(null, $done ? 'Đã hoàn thành nhắc việc' : 'Đã mở lại nhắc việc');
    }

    public function reopenTask(Request $req, int $id)
    {
        return $this->doneTask($req, $id, false);
    }

    public function deleteTask(Request $req, int $id)
    {
        $t = DB::table('sm_adm_tasks')->where('id', $id)->first();
        if (! $t) { return $this->fail('Không tìm thấy nhắc việc.', 404); }
        DB::table('sm_adm_tasks')->where('id', $id)->delete();
        return $this->ok(null, 'Đã xóa nhắc việc');
    }

    // ------------------------------------------------------------ giấy tờ
    public function doc(Request $req, int $id)
    {
        $this->admission($id);
        $d = $this->validated($req, ['doc_key' => 'required|in:' . implode(',', array_keys(A::DOCS)), 'received' => 'required|boolean', 'note' => 'nullable|string|max:160']);
        $actor = $this->actor($req);
        $label = A::DOCS[$d['doc_key']];
        if ($d['received']) {
            $row = ['received_at' => A::now(), 'received_by' => $actor, 'note' => $d['note'] ?? null];
            $exists = DB::table('sm_adm_docs')->where('admission_id', $id)->where('doc_key', $d['doc_key'])->exists();
            $exists ? DB::table('sm_adm_docs')->where('admission_id', $id)->where('doc_key', $d['doc_key'])->update($row)
                : DB::table('sm_adm_docs')->insert(['admission_id' => $id, 'doc_key' => $d['doc_key']] + $row);
            if (! $exists) { A::log($id, 'doc', "Đã nhận: $label", $actor); }
        } else {
            DB::table('sm_adm_docs')->where('admission_id', $id)->where('doc_key', $d['doc_key'])->delete();
            A::log($id, 'doc', "Bỏ đánh dấu đã nhận: $label", $actor);
        }
        return $this->ok(['docs' => (int) DB::table('sm_adm_docs')->where('admission_id', $id)->count()], 'Đã cập nhật giấy tờ');
    }

    // ------------------------------------------------------------ nhập học: tạo học sinh thật + xếp lớp
    public function enroll(Request $req, int $id)
    {
        $d = $this->validated($req, ['class_id' => 'required|integer', 'note' => 'nullable|string|max:255'], ['class_id.required' => 'Vui lòng chọn lớp xếp vào.']);
        $actor = $this->actor($req);
        $res = DB::transaction(function () use ($id, $d, $actor) {
            $a = DB::table('sm_admissions')->where('id', $id)->lockForUpdate()->first();
            if (! $a) { $this->stop('Không tìm thấy hồ sơ.', 404); }
            A::ensureMeta($id);
            $meta = DB::table('sm_adm_meta')->where('admission_id', $id)->lockForUpdate()->first();
            if ($meta->student_id) { $this->stop('Hồ sơ này đã nhập học (mã học sinh đã được tạo).'); }
            if ($a->status === 'rejected') { $this->stop('Hồ sơ đang ở trạng thái "Chưa phù hợp". Hãy chuyển lại trạng thái trước khi nhập học.'); }
            if ($meta->interview_result === 'fail') { $this->stop('Kết quả phỏng vấn "chưa đạt". Hãy sửa kết quả nếu vẫn muốn nhập học.'); }

            $cl = DB::table('sm_classes as c')->join('sm_school_years as y', 'y.id', '=', 'c.school_year_id')->where('c.id', $d['class_id'])
                ->selectRaw('c.id, c.name, c.grade, c.capacity, c.status, y.id AS year_id, y.label AS year_label, YEAR(y.start_date) AS start_year')->lockForUpdate()->first();
            if (! $cl || $cl->status !== 'active') { $this->stop('Lớp không tồn tại hoặc đã đóng.'); }
            $count = (int) DB::table('sm_enrollments')->where('class_id', $cl->id)->count();
            if ($cl->capacity && $count >= (int) $cl->capacity) { $this->stop("Lớp {$cl->name} đã đủ sĩ số ({$count}/{$cl->capacity}). Hãy chọn lớp khác."); }

            $yy = substr((string) $cl->start_year, 2);
            $prefix = 'HS' . $yy;
            $max = (int) DB::table('sm_students')->where('code', 'like', $prefix . '%')->selectRaw('MAX(CAST(SUBSTRING(code, ?) AS UNSIGNED)) AS m', [strlen($prefix) + 1])->value('m');
            $code = $prefix . str_pad((string) ($max + 1), 4, '0', STR_PAD_LEFT);
            $sid = DB::table('sm_students')->insertGetId([
                'code' => $code, 'full_name' => $a->full_name, 'gender' => $a->gender, 'birth_date' => $a->dob, 'admission_year' => (int) $cl->start_year, 'created_at' => A::now(),
            ]);
            DB::table('sm_enrollments')->insert(['student_id' => $sid, 'school_year_id' => $cl->year_id, 'class_id' => $cl->id]);
            DB::table('sm_adm_meta')->where('admission_id', $id)->update(['student_id' => $sid, 'class_id' => $cl->id, 'enrolled_at' => A::now(), 'enrolled_by' => $actor, 'updated_at' => A::now()]);
            $msg = ($d['note'] ?? '') ?: "Chúc mừng em đã nhập học lớp {$cl->name} ({$cl->year_label}). Mã học sinh: {$code}.";
            DB::table('sm_admissions')->where('id', $id)->update(['status' => 'enrolled', 'status_note' => mb_substr($msg, 0, 255), 'updated_at' => A::now()]);
            A::log($id, 'enroll', "Nhập học: tạo học sinh {$code}, xếp lớp {$cl->name} ({$cl->year_label})", $actor);
            return ['student_id' => $sid, 'student_code' => $code, 'class_name' => $cl->name, 'year_label' => $cl->year_label];
        });
        return $this->ok($res, 'Đã nhập học · mã học sinh ' . $res['student_code'] . ' · lớp ' . $res['class_name']);
    }

    // ------------------------------------------------------------ mẫu tin nhắn
    public function templates()
    {
        return $this->ok(DB::table('sm_adm_templates')->orderBy('sort_order')->orderBy('id')->get(['id', 'title', 'status_hint', 'body'])->all());
    }

    public function saveTemplate(Request $req, ?int $id = null)
    {
        $d = $this->validated($req, ['title' => 'required|string|min:2|max:80', 'body' => 'required|string|min:5|max:500', 'status_hint' => 'nullable|in:new,contacted,invited,enrolled,rejected'],
            ['title.required' => 'Vui lòng nhập tên mẫu.', 'body.required' => 'Vui lòng nhập nội dung mẫu.']);
        $row = ['title' => trim($d['title']), 'body' => trim($d['body']), 'status_hint' => $d['status_hint'] ?? null];
        if ($id) {
            if (! DB::table('sm_adm_templates')->where('id', $id)->exists()) { return $this->fail('Không tìm thấy mẫu.', 404); }
            DB::table('sm_adm_templates')->where('id', $id)->update($row);
            return $this->ok(null, 'Đã lưu mẫu');
        }
        $max = (int) DB::table('sm_adm_templates')->max('sort_order');
        $nid = DB::table('sm_adm_templates')->insertGetId($row + ['sort_order' => $max + 1, 'created_at' => A::now()]);
        return $this->ok(['id' => $nid], 'Đã thêm mẫu', 201);
    }

    public function updateTemplate(Request $req, int $id)
    {
        return $this->saveTemplate($req, $id);
    }

    public function deleteTemplate(Request $req, int $id)
    {
        DB::table('sm_adm_templates')->where('id', $id)->delete();
        return $this->ok(null, 'Đã xóa mẫu');
    }
}
