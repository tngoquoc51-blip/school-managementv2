<?php

namespace Modules\HrContact\Controllers;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Modules\HrContact\Services\ContactService;
use Modules\HrSeating\Controllers\HrBaseController;

/** Gửi thông báo tới phụ huynh/học sinh (hiện trong cổng học sinh) + theo dõi đã đọc + mẫu tin nhắn. */
class MessageController extends HrBaseController
{
    public function __construct(private ContactService $s) {}

    public function index(Request $r)
    {
        $c = $this->ctx($r);
        $items = DB::table('sm_hr_messages as m')->leftJoin('sm_hr_message_rcpt as r', 'r.message_id', '=', 'm.id')->leftJoin('notifications as nt', 'nt.id', '=', 'r.notification_id')->where('m.class_id', $c['class_id'])
            ->groupBy('m.id', 'm.title', 'm.priority', 'm.audience', 'm.recipients', 'm.sender_name', 'm.created_at', 'm.template_code')->orderByDesc('m.id')->limit(60)
            ->selectRaw('m.id, m.title, m.priority, m.audience, m.recipients, m.sender_name, m.created_at, m.template_code, SUM(r.delivered) delivered, SUM(nt.is_read = 1) read_n')->get();
        return $this->success($items);
    }

    public function show(Request $r, int $id)
    {
        $c = $this->ctx($r); $m = DB::table('sm_hr_messages')->where('id', $id)->where('class_id', $c['class_id'])->first(); abort_if(! $m, 404, 'Không tìm thấy thông báo.');
        $rc = DB::table('sm_hr_message_rcpt as r')->join('sm_students as s', 's.id', '=', 'r.student_id')->leftJoin('notifications as nt', 'nt.id', '=', 'r.notification_id')->where('r.message_id', $id)->orderBy('s.code')
            ->get(['s.id as student_id', 's.code', 's.full_name', 'r.delivered', 'nt.is_read', 'nt.read_at', 'r.body_final']);
        return $this->success(['message' => $m, 'recipients' => $rc]);
    }

    /** Xem trước nội dung đã thay biến cho 1 học sinh + số người nhận. */
    public function preview(Request $r)
    {
        $c = $this->ctx($r); $ids = $this->audience($c, $r->input('audience', 'class'), (array) $r->input('student_ids', []));
        $first = $ids ? DB::table('sm_students')->find($ids[0]) : null;
        $acc = $ids ? DB::table('sm_accounts')->whereIn('student_id', $ids)->where('status', 'active')->count() : 0;
        return $this->success(['recipients' => count($ids), 'with_account' => $acc, 'sample_title' => $first ? $this->s->render((string) $r->input('title', ''), $first, $c) : '', 'sample_body' => $first ? $this->s->render((string) $r->input('body', ''), $first, $c) : '']);
    }

    private function audience(array $c, string $aud, array $picked): array
    {
        $all = array_map(fn ($s) => (int) $s->id, $this->s->students($c['class_id']));
        if ($aud === 'students') return array_values(array_intersect($all, array_map('intval', $picked)));
        if ($aud === 'risk') { $f = $this->s->facts($c); return array_values(array_filter($all, fn ($id) => ($f[$id]['risk'] ?? 0) >= 2)); }
        if ($aud === 'no_contact') { $st = $this->s->contactStats($c['class_id'])['logs']; return array_values(array_filter($all, fn ($id) => ! isset($st[$id]) || (int) $st[$id]->n30 === 0)); }
        return $all;
    }

    public function store(Request $r)
    {
        $c = $this->ctx($r);
        $v = $r->validate(['title' => 'required|string|min:3|max:200', 'body' => 'required|string|min:10|max:4000', 'priority' => ['nullable', Rule::in(['normal', 'high'])], 'audience' => ['required', Rule::in(['class', 'students', 'risk', 'no_contact'])],
            'student_ids' => 'array', 'student_ids.*' => 'integer', 'template_code' => 'nullable|string|max:30']);
        $ids = $this->audience($c, $v['audience'], $v['student_ids'] ?? []); abort_if(! $ids, 422, 'Không có học sinh nào thuộc nhóm người nhận đã chọn.');
        $stu = DB::table('sm_students')->whereIn('id', $ids)->get()->keyBy('id'); $noAcc = 0;

        $mid = DB::transaction(function () use ($v, $ids, $stu, $c, &$noAcc) {
            $mid = DB::table('sm_hr_messages')->insertGetId(['school_year_id' => $c['year_id'], 'class_id' => $c['class_id'], 'teacher_id' => $c['teacher_id'] ?: null, 'title' => $v['title'], 'body' => $v['body'], 'priority' => $v['priority'] ?? 'normal',
                'audience' => $v['audience'], 'recipients' => count($ids), 'template_code' => $v['template_code'] ?? null, 'sender_name' => $c['staff']['name'], 'created_at' => now()]);
            foreach ($ids as $sid) {
                $title = $this->s->render($v['title'], $stu[$sid], $c); $body = $this->s->render($v['body'], $stu[$sid], $c);
                $nid = $this->s->notify($sid, $title, $body, 'homeroom_contact'); if (! $nid) $noAcc++;
                DB::table('sm_hr_message_rcpt')->insert(['message_id' => $mid, 'student_id' => $sid, 'body_final' => $body, 'notification_id' => $nid, 'delivered' => $nid ? 1 : 0, 'created_at' => now()]);
                if ($v['audience'] === 'students' && count($ids) <= 3) DB::table('sm_hr_contact_logs')->insert(['school_year_id' => $c['year_id'], 'class_id' => $c['class_id'], 'student_id' => $sid, 'teacher_id' => $c['teacher_id'] ?: null, 'contact_with' => 'other', 'channel' => 'message',
                    'topic' => mb_substr($title, 0, 80), 'content' => 'Đã gửi thông báo qua cổng: ' . mb_substr($body, 0, 400), 'outcome' => $nid ? 'success' : 'no_answer', 'follow_up_done' => 0, 'source' => 'message', 'created_at' => now(), 'updated_at' => now()]);
            }
            if (! empty($v['template_code'])) DB::table('sm_hr_msg_templates')->where('code', $v['template_code'])->increment('uses');
            return $mid;
        });
        return $this->success(['id' => $mid, 'recipients' => count($ids), 'delivered' => count($ids) - $noAcc, 'no_account' => $noAcc], $noAcc ? 'Đã gửi (' . $noAcc . ' học sinh chưa có tài khoản cổng nên chưa nhận được)' : 'Đã gửi thông báo tới phụ huynh', 201);
    }

    public function templateStore(Request $r)
    {
        $c = $this->ctx($r); $v = $r->validate(['name' => 'required|string|min:3|max:80', 'category' => 'nullable|string|max:20', 'title' => 'required|string|max:150', 'body' => 'required|string|min:10|max:4000']);
        $id = DB::table('sm_hr_msg_templates')->insertGetId(['code' => 'u' . substr(md5(uniqid('', true)), 0, 12), 'name' => $v['name'], 'category' => $v['category'] ?? 'general', 'title' => $v['title'], 'body' => $v['body'], 'is_system' => 0, 'created_by_name' => $c['staff']['name'], 'created_at' => now()]);
        return $this->success(DB::table('sm_hr_msg_templates')->find($id), 'Đã lưu mẫu tin nhắn', 201);
    }

    public function templateDestroy(Request $r, int $id)
    {
        $this->ctx($r); $t = DB::table('sm_hr_msg_templates')->find($id); abort_if(! $t, 404, 'Không tìm thấy mẫu.'); abort_if($t->is_system, 422, 'Không xóa được mẫu của hệ thống.');
        DB::table('sm_hr_msg_templates')->where('id', $id)->delete(); return $this->success(['deleted' => true], 'Đã xóa mẫu');
    }
}
