<?php

namespace Modules\AdmissionsDesk\Controllers;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Modules\AdmissionsDesk\Services\AdmissionsService as A;

/** Hồ sơ tuyển sinh: danh sách, chi tiết, thêm, sửa, đổi trạng thái, thao tác hàng loạt, xuất file. */
class AdmissionController extends BaseController
{
    private function filtered(Request $req)
    {
        $q = A::listQuery();
        if ($v = $req->query('status')) { $q->where('a.status', $v); }
        if ($v = $req->query('track')) { $q->where('a.track', $v); }
        if ($v = $req->query('priority')) { $q->where('m.priority', $v); }
        if ($v = $req->query('source')) { $q->where('m.source', $v); }
        if ($v = $req->query('assigned')) { $v === '__none' ? $q->whereNull('m.assigned_to') : $q->where('m.assigned_to', $v); }
        if ($req->query('starred')) { $q->where('m.is_starred', 1); }
        if ($v = $req->query('from')) { $q->where('a.created_at', '>=', $v . ' 00:00:00'); }
        if ($v = $req->query('to')) { $q->where('a.created_at', '<=', $v . ' 23:59:59'); }
        if ($req->query('overdue')) {
            $q->whereExists(fn ($s) => $s->select(DB::raw(1))->from('sm_adm_tasks as t')->whereColumn('t.admission_id', 'a.id')->where('t.done', 0)->where('t.due_at', '<', A::now()));
        }
        if ($req->query('interview')) { $q->whereNotNull('m.interview_at')->where('m.interview_at', '>=', A::now()); }
        if ($k = trim((string) $req->query('q', ''))) {
            $q->where(function ($w) use ($k) {
                $like = "%$k%";
                $w->where('a.full_name', 'like', $like)->orWhere('a.code', 'like', $like)->orWhere('a.phone', 'like', $like)
                    ->orWhere('a.parent_name', 'like', $like)->orWhere('a.middle_school', 'like', $like)->orWhere('a.email', 'like', $like);
            });
        }
        return $q;
    }

    public function index(Request $req)
    {
        $per = min(max((int) $req->query('per_page', 20), 5), 300);
        $page = max((int) $req->query('page', 1), 1);
        $base = $this->filtered($req);
        $total = (clone $base)->count();
        $sort = $req->query('sort', 'new');
        match ($sort) {
            'name' => $base->orderBy('a.full_name'),
            'score' => $base->orderByRaw('(COALESCE(m.score_math,0)+COALESCE(m.score_lit,0)+COALESCE(m.score_eng,0)+COALESCE(m.bonus,0)) DESC'),
            'contact' => $base->orderByRaw('m.interview_at IS NULL, m.interview_at ASC'),
            'old' => $base->orderBy('a.created_at'),
            default => $base->orderByRaw("FIELD(COALESCE(m.priority,'normal'),'urgent','high','normal')")->orderByDesc('a.created_at'),
        };
        $rows = $base->orderByDesc('a.id')->forPage($page, $per)->get();
        return $this->ok([
            'items' => $rows->map(fn ($r) => A::cast($r))->all(),
            'meta' => ['total' => $total, 'page' => $page, 'per_page' => $per, 'last_page' => max((int) ceil($total / $per), 1)],
        ]);
    }

    public function show(Request $req, int $id)
    {
        $r = A::listQuery()->where('a.id', $id)->first();
        if (! $r) {
            return $this->fail('Không tìm thấy hồ sơ.', 404);
        }
        $out = A::cast($r);
        $out['events'] = DB::table('sm_adm_events')->where('admission_id', $id)->orderByDesc('id')->limit(200)->get()
            ->map(fn ($e) => ['id' => (int) $e->id, 'kind' => $e->kind, 'kind_label' => A::EVENT_KIND[$e->kind] ?? $e->kind, 'body' => $e->body, 'actor' => $e->actor, 'created_at' => $e->created_at])->all();
        $out['tasks'] = DB::table('sm_adm_tasks')->where('admission_id', $id)->orderBy('done')->orderBy('due_at')->get()
            ->map(fn ($t) => ['id' => (int) $t->id, 'title' => $t->title, 'due_at' => $t->due_at, 'done' => (bool) $t->done, 'done_at' => $t->done_at, 'done_by' => $t->done_by, 'created_by' => $t->created_by])->all();
        $got = DB::table('sm_adm_docs')->where('admission_id', $id)->get()->keyBy('doc_key');
        $out['docs'] = collect(A::DOCS)->map(fn ($label, $key) => [
            'key' => $key, 'label' => $label, 'received' => $got->has($key),
            'received_at' => $got[$key]->received_at ?? null, 'received_by' => $got[$key]->received_by ?? null, 'note' => $got[$key]->note ?? null,
        ])->values()->all();
        $out['duplicates'] = A::duplicates($r);
        return $this->ok($out);
    }

    private const RULES = [
        'full_name' => 'required|string|min:2|max:80', 'dob' => 'required|date|before:today', 'gender' => 'required|in:Nam,Nữ',
        'middle_school' => 'required|string|max:120', 'parent_name' => 'required|string|max:80', 'phone' => 'required|string|min:9|max:15',
        'email' => 'nullable|email|max:120', 'track' => 'nullable|string|max:40', 'note' => 'nullable|string|max:500',
    ];
    private const MSG = [
        'full_name.required' => 'Vui lòng nhập họ tên học sinh.', 'dob.required' => 'Vui lòng nhập ngày sinh.', 'dob.before' => 'Ngày sinh không hợp lệ.',
        'gender.required' => 'Vui lòng chọn giới tính.', 'gender.in' => 'Giới tính phải là Nam hoặc Nữ.', 'middle_school.required' => 'Vui lòng nhập trường THCS.',
        'parent_name.required' => 'Vui lòng nhập họ tên phụ huynh.', 'phone.required' => 'Vui lòng nhập số điện thoại.', 'phone.min' => 'Số điện thoại chưa đúng.',
        'email.email' => 'Email chưa đúng định dạng.',
    ];

    public function store(Request $req)
    {
        $d = $this->validated($req, self::RULES + [
            'source' => 'nullable|in:' . implode(',', array_keys(A::SOURCE)), 'priority' => 'nullable|in:normal,high,urgent', 'assigned_to' => 'nullable|string|max:80',
        ], self::MSG);
        $actor = $this->actor($req);
        $phone = A::vnPhone($d['phone']);
        if (strlen($phone) < 9) { $this->stop('Số điện thoại chưa đúng.'); }
        $dupe = DB::table('sm_admissions')->where('full_name', $d['full_name'])->where('dob', $d['dob'])->first();
        if ($dupe && ! $req->boolean('force')) {
            return $this->fail("Đã có hồ sơ {$dupe->code} cùng họ tên và ngày sinh. Bấm \"Vẫn tạo\" nếu là hai em khác nhau.", 409, ['duplicate' => $dupe->code]);
        }
        $id = 0; $code = '';
        for ($i = 0; $i < 5 && ! $id; $i++) {
            try {
                $code = A::nextCode();
                $id = DB::transaction(function () use ($d, $phone, $code, $actor) {
                    $id = DB::table('sm_admissions')->insertGetId([
                        'code' => $code, 'full_name' => trim($d['full_name']), 'dob' => $d['dob'], 'gender' => $d['gender'], 'middle_school' => trim($d['middle_school']),
                        'parent_name' => trim($d['parent_name']), 'phone' => $phone, 'email' => $d['email'] ?? null, 'track' => $d['track'] ?: 'Chưa xác định',
                        'note' => $d['note'] ?? null, 'status' => 'new', 'created_at' => A::now(),
                    ]);
                    DB::table('sm_adm_meta')->insert(['admission_id' => $id, 'source' => $d['source'] ?? 'walkin', 'priority' => $d['priority'] ?? 'normal', 'assigned_to' => $d['assigned_to'] ?? null, 'updated_at' => A::now()]);
                    A::log($id, 'system', 'Tạo hồ sơ mới ' . $code . ' (' . (A::SOURCE[$d['source'] ?? 'walkin'] ?? '') . ')', $actor);
                    return $id;
                });
            } catch (\Illuminate\Database\QueryException $e) {
                if ($i === 4) { throw $e; }
            }
        }
        return $this->ok(['id' => $id, 'code' => $code], 'Đã tạo hồ sơ ' . $code, 201);
    }

    public function update(Request $req, int $id)
    {
        $d = $this->validated($req, self::RULES, self::MSG);
        $a = DB::table('sm_admissions')->where('id', $id)->first();
        if (! $a) { return $this->fail('Không tìm thấy hồ sơ.', 404); }
        $phone = A::vnPhone($d['phone']);
        $new = ['full_name' => trim($d['full_name']), 'dob' => $d['dob'], 'gender' => $d['gender'], 'middle_school' => trim($d['middle_school']), 'parent_name' => trim($d['parent_name']),
            'phone' => $phone, 'email' => $d['email'] ?? null, 'track' => ($d['track'] ?? '') ?: 'Chưa xác định', 'note' => $d['note'] ?? null];
        $changed = [];
        foreach ($new as $k => $v) { if ((string) $a->{$k} !== (string) $v) { $changed[] = $k; } }
        if (! $changed) { return $this->ok(null, 'Không có thay đổi'); }
        DB::table('sm_admissions')->where('id', $id)->update($new + ['updated_at' => A::now()]);
        A::log($id, 'system', 'Sửa thông tin hồ sơ (' . implode(', ', $changed) . ')', $this->actor($req));
        return $this->ok(null, 'Đã lưu thông tin hồ sơ');
    }

    /** Đổi trạng thái. "Đã nhập học" chỉ thực hiện qua chức năng Nhập học (tạo học sinh thật). */
    public function status(Request $req, int $id)
    {
        $d = $this->validated($req, ['status' => 'required|in:new,contacted,invited,rejected', 'note' => 'nullable|string|max:255']);
        $actor = $this->actor($req);
        DB::transaction(function () use ($id, $d, $actor) {
            $a = DB::table('sm_admissions')->where('id', $id)->lockForUpdate()->first();
            if (! $a) { $this->stop('Không tìm thấy hồ sơ.', 404); }
            $meta = DB::table('sm_adm_meta')->where('admission_id', $id)->first();
            if ($a->status === 'enrolled' && ($meta->student_id ?? null)) { $this->stop('Hồ sơ đã nhập học và có mã học sinh, không đổi trạng thái được.'); }
            if ($d['status'] === 'rejected' && mb_strlen(trim((string) ($d['note'] ?? ''))) < 3) { $this->stop('Vui lòng ghi lý do để phụ huynh tra cứu được.'); }
            DB::table('sm_admissions')->where('id', $id)->update(['status' => $d['status'], 'status_note' => $d['note'] ?? null, 'updated_at' => A::now()]);
            A::ensureMeta($id);
            A::log($id, 'status', 'Chuyển từ "' . (A::STATUS[$a->status] ?? $a->status) . '" sang "' . A::STATUS[$d['status']] . '"' . (($d['note'] ?? '') ? ' - ' . $d['note'] : ''), $actor);
        });
        return $this->ok(null, 'Đã cập nhật trạng thái');
    }

    public function destroy(Request $req, int $id)
    {
        $actor = $this->actor($req);
        DB::transaction(function () use ($id) {
            $a = DB::table('sm_admissions')->where('id', $id)->lockForUpdate()->first();
            if (! $a) { $this->stop('Không tìm thấy hồ sơ.', 404); }
            if (DB::table('sm_adm_meta')->where('admission_id', $id)->whereNotNull('student_id')->exists()) { $this->stop('Hồ sơ đã tạo học sinh, không xóa được.'); }
            foreach (['sm_adm_events', 'sm_adm_tasks', 'sm_adm_docs', 'sm_adm_meta'] as $t) { DB::table($t)->where('admission_id', $id)->delete(); }
            DB::table('sm_admissions')->where('id', $id)->delete();
        });
        return $this->ok(null, 'Đã xóa hồ sơ');
    }

    /** Thao tác hàng loạt: status | assign | star | priority | delete */
    public function bulk(Request $req)
    {
        $d = $this->validated($req, [
            'ids' => 'required|array|min:1|max:300', 'ids.*' => 'integer', 'action' => 'required|in:status,assign,star,priority,delete',
            'value' => 'nullable|string|max:255', 'note' => 'nullable|string|max:255',
        ], ['ids.required' => 'Hãy chọn ít nhất một hồ sơ.']);
        $actor = $this->actor($req);
        $ids = array_values(array_unique(array_map('intval', $d['ids'])));
        $v = $d['value'] ?? null;
        $done = 0; $skipped = 0;
        DB::transaction(function () use ($d, $ids, $v, $actor, &$done, &$skipped) {
            foreach ($ids as $id) {
                $a = DB::table('sm_admissions')->where('id', $id)->first();
                if (! $a) { $skipped++; continue; }
                $meta = DB::table('sm_adm_meta')->where('admission_id', $id)->first();
                $locked = $a->status === 'enrolled' && ($meta->student_id ?? null);
                switch ($d['action']) {
                    case 'status':
                        if (! in_array($v, ['new', 'contacted', 'invited', 'rejected'], true) || $locked) { $skipped++; continue 2; }
                        if ($v === 'rejected' && mb_strlen(trim((string) ($d['note'] ?? ''))) < 3) { $this->stop('Chuyển sang "Chưa phù hợp" cần ghi lý do.'); }
                        DB::table('sm_admissions')->where('id', $id)->update(['status' => $v, 'status_note' => $d['note'] ?? null, 'updated_at' => A::now()]);
                        A::ensureMeta($id);
                        A::log($id, 'status', 'Chuyển hàng loạt sang "' . A::STATUS[$v] . '"', $actor);
                        break;
                    case 'assign':
                        A::ensureMeta($id);
                        DB::table('sm_adm_meta')->where('admission_id', $id)->update(['assigned_to' => $v ?: null, 'updated_at' => A::now()]);
                        A::log($id, 'system', $v ? "Giao cho $v phụ trách" : 'Bỏ người phụ trách', $actor);
                        break;
                    case 'star':
                        A::ensureMeta($id);
                        DB::table('sm_adm_meta')->where('admission_id', $id)->update(['is_starred' => $v === '1' ? 1 : 0, 'updated_at' => A::now()]);
                        break;
                    case 'priority':
                        if (! in_array($v, ['normal', 'high', 'urgent'], true)) { $skipped++; continue 2; }
                        A::ensureMeta($id);
                        DB::table('sm_adm_meta')->where('admission_id', $id)->update(['priority' => $v, 'updated_at' => A::now()]);
                        A::log($id, 'system', 'Đặt mức ưu tiên: ' . A::PRIORITY[$v], $actor);
                        break;
                    case 'delete':
                        if ($meta && $meta->student_id) { $skipped++; continue 2; }
                        foreach (['sm_adm_events', 'sm_adm_tasks', 'sm_adm_docs', 'sm_adm_meta'] as $t) { DB::table($t)->where('admission_id', $id)->delete(); }
                        DB::table('sm_admissions')->where('id', $id)->delete();
                        break;
                }
                $done++;
            }
        });
        return $this->ok(['done' => $done, 'skipped' => $skipped], "Đã xử lý $done hồ sơ" . ($skipped ? ", bỏ qua $skipped hồ sơ không áp dụng được" : ''));
    }

    public function export(Request $req)
    {
        $rows = $this->filtered($req)->orderBy('a.created_at')->limit(10000)->get();
        return response()->streamDownload(function () use ($rows) {
            $o = fopen('php://output', 'w');
            fwrite($o, "\xEF\xBB\xBF");
            fputcsv($o, ['Mã hồ sơ', 'Họ tên', 'Ngày sinh', 'Giới tính', 'Trường THCS', 'Phụ huynh', 'Điện thoại', 'Email', 'Tổ hợp', 'Nguồn', 'Trạng thái', 'Ghi chú gửi phụ huynh', 'Người phụ trách',
                'Toán', 'Văn', 'Anh', 'Ưu tiên', 'Tổng điểm', 'Giấy tờ đã nhận', 'Lớp', 'Mã học sinh', 'Ngày đăng ký']);
            foreach ($rows as $r) {
                $c = A::cast($r);
                fputcsv($o, [$c['code'], $c['full_name'], $c['dob'], $c['gender'], $c['middle_school'], $c['parent_name'], '="' . $c['phone'] . '"', $c['email'], $c['track'], $c['source_label'],
                    $c['status_label'], $c['status_note'], $c['assigned_to'], $c['score_math'], $c['score_lit'], $c['score_eng'], $c['bonus'], $c['score_total'],
                    $c['docs_count'] . '/' . $c['docs_total'], $c['class_name'], $c['student_code'], $c['created_at']]);
            }
            fclose($o);
        }, 'ho-so-tuyen-sinh-' . date('Ymd') . '.csv', ['Content-Type' => 'text/csv; charset=UTF-8']);
    }
}
