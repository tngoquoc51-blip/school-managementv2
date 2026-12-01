<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\Validator;

/**
 * Cổng HỌC SINH: xem thông báo do giáo viên chủ nhiệm gửi (/student/notifications).
 * Dùng chung bảng với trang giáo viên: sm_hr_notices + sm_hr_notice_recipients,
 * nên học sinh đọc / xác nhận là giáo viên thấy ngay.
 * Xác thực: middleware StudentToken (Bearer token của học sinh).
 */
class StudentHomeroomNoticeController extends Controller
{
    /** Xác định học sinh đang đăng nhập từ tài khoản mà StudentToken đã nạp. */
    private function snStudentId(Request $r): int
    {
        foreach (['sm_hr_notices', 'sm_hr_notice_recipients'] as $tb) {
            abort_unless(Schema::hasTable($tb), 503, 'Chưa tạo bảng thông báo. Vui lòng liên hệ quản trị hệ thống.');
        }
        $acc = $r->attributes->get('sm_account');
        $sid = (int) (data_get($acc, 'student_id') ?: 0);

        if (!$sid) {
            $aid = (int) data_get($acc, 'id', 0);
            if ($aid && Schema::hasTable('sm_accounts') && Schema::hasColumn('sm_accounts', 'student_id')) {
                $sid = (int) DB::table('sm_accounts')->where('id', $aid)->value('student_id');
            }
        }
        if (!$sid) {
            $un = (string) (data_get($acc, 'username') ?: data_get($acc, 'code') ?: '');
            if ($un !== '') {
                $sid = (int) DB::table('sm_students')->whereRaw('LOWER(code) = ?', [strtolower($un)])->value('id');
            }
        }
        abort_unless($sid > 0, 403, 'Tài khoản này không phải tài khoản học sinh.');
        return $sid;
    }

    private function snBase(int $sid)
    {
        return DB::table('sm_hr_notice_recipients as r')
            ->join('sm_hr_notices as n', 'n.id', '=', 'r.notice_id')
            ->where('r.student_id', $sid)->where('n.status', 'sent')->where('n.archived', 0);
    }

    private function snRow($x): array
    {
        return [
            'id' => (int) $x->id,
            'title' => $x->title,
            'body' => $x->body,
            'category' => $x->category,
            'priority' => $x->priority,
            'require_ack' => (bool) $x->require_ack,
            'deadline' => $x->deadline ? (string) $x->deadline : null,
            'sent_at' => $x->sent_at ? (string) $x->sent_at : null,
            'read_at' => $x->read_at ? (string) $x->read_at : null,
            'ack_at' => $x->ack_at ? (string) $x->ack_at : null,
            'ack_by' => $x->ack_by,
            'ack_note' => $x->ack_note,
            'reminded_at' => $x->reminded_at ? (string) $x->reminded_at : null,
            'teacher' => $x->teacher,
            'class_name' => $x->class_name,
        ];
    }

    /** Danh sách thông báo của học sinh. */
    public function snIndex(Request $r)
    {
        $sid = $this->snStudentId($r);
        $rows = $this->snBase($sid)
            ->leftJoin('sm_teachers as t', 't.id', '=', 'n.teacher_id')
            ->leftJoin('sm_classes as c', 'c.id', '=', 'n.class_id')
            ->orderByDesc('n.sent_at')->orderByDesc('n.id')->limit(200)
            ->get(['n.id', 'n.title', 'n.body', 'n.category', 'n.priority', 'n.require_ack', 'n.deadline', 'n.sent_at',
                'r.read_at', 'r.ack_at', 'r.ack_by', 'r.ack_note', 'r.reminded_at', 't.full_name as teacher', 'c.name as class_name']);

        $data = $rows->map(fn ($x) => $this->snRow($x))->all();
        return response()->json([
            'data' => $data,
            'unread' => count(array_filter($data, fn ($d) => $d['read_at'] === null)),
            'pending_ack' => count(array_filter($data, fn ($d) => $d['require_ack'] && $d['ack_at'] === null)),
        ]);
    }

    /** Ghi nhận đã đọc (gọi lại nhiều lần vẫn an toàn). */
    public function snRead(Request $r, int $id)
    {
        $sid = $this->snStudentId($r);
        abort_unless($this->snBase($sid)->where('n.id', $id)->exists(), 404, 'Không tìm thấy thông báo này.');
        DB::table('sm_hr_notice_recipients')->where('notice_id', $id)->where('student_id', $sid)->whereNull('read_at')->update(['read_at' => now()]);
        return response()->json(['message' => 'Đã ghi nhận đã đọc.']);
    }

    public function snReadAll(Request $r)
    {
        $sid = $this->snStudentId($r);
        $ids = $this->snBase($sid)->whereNull('r.read_at')->pluck('n.id');
        if ($ids->isNotEmpty()) {
            DB::table('sm_hr_notice_recipients')->where('student_id', $sid)->whereIn('notice_id', $ids)->whereNull('read_at')->update(['read_at' => now()]);
        }
        return response()->json(['message' => 'Đã đánh dấu đọc ' . $ids->count() . ' thông báo.']);
    }

    /** Học sinh xác nhận đã nhận thông báo (chỉ với thông báo yêu cầu xác nhận). */
    public function snAck(Request $r, int $id)
    {
        $sid = $this->snStudentId($r);
        $d = Validator::make($r->all(), ['note' => 'nullable|string|max:255'], ['note.max' => 'Ghi chú tối đa 255 ký tự.'])->validate();

        $n = $this->snBase($sid)->where('n.id', $id)->first(['n.require_ack', 'r.ack_at']);
        abort_unless($n, 404, 'Không tìm thấy thông báo này.');
        abort_unless($n->require_ack, 422, 'Thông báo này không yêu cầu xác nhận.');
        abort_if($n->ack_at, 422, 'Bạn đã xác nhận thông báo này rồi.');

        DB::table('sm_hr_notice_recipients')->where('notice_id', $id)->where('student_id', $sid)->update([
            'read_at' => DB::raw('COALESCE(read_at, NOW())'),
            'ack_at' => now(), 'ack_by' => 'student', 'ack_note' => $d['note'] ?? null,
        ]);
        return response()->json(['message' => 'Đã xác nhận. Giáo viên chủ nhiệm sẽ thấy xác nhận của bạn.']);
    }
}
