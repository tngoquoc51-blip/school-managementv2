<?php

namespace Modules\StudentGrades\Controllers;

use Illuminate\Http\Request;
use Illuminate\Routing\Controller;
use Illuminate\Support\Facades\DB;
use Modules\GradeCenter\Services\GcService as G;
use Modules\StudentGrades\Services\SgService as S;

/** Giáo vụ / BGH xem và trả lời thắc mắc điểm của học sinh (qua GradeAccess) */
class StaffController extends Controller
{
    public function index(Request $r)
    {
        $q = DB::table('sg_inquiries as i')->join('sm_students as s', 's.id', '=', 'i.student_id')->leftJoin('sm_classes as c', 'c.id', '=', 'i.class_id')
            ->leftJoin('sm_subjects as sb', 'sb.id', '=', 'i.subject_id')->orderByRaw("FIELD(i.status,'pending','reviewing','resolved','rejected','cancelled')")->orderByDesc('i.id');
        if ($st = $r->query('status')) $q->where('i.status', $st);
        if ($c = (int) $r->query('class_id')) $q->where('i.class_id', $c);
        $rows = $q->limit(200)->get(['i.*', 's.code', 's.full_name', 'c.name as class_name', 'sb.name as subject']);
        $count = DB::table('sg_inquiries')->selectRaw('status, count(*) n')->groupBy('status')->pluck('n', 'status');
        return S::ok($rows, ['counts' => $count]);
    }

    public function respond(Request $r, $id)
    {
        $a = G::actor($r);
        $q = DB::table('sg_inquiries')->where('id', (int) $id)->first();
        if (! $q) return S::fail('Không tìm thấy thắc mắc.', 404);
        if (in_array($q->status, ['cancelled'], true)) return S::fail('Học sinh đã huỷ thắc mắc này.');
        $status = (string) $r->input('status');
        if (! in_array($status, ['reviewing', 'resolved', 'rejected'], true)) return S::fail('Trạng thái không hợp lệ.');
        $resp = trim((string) $r->input('response', ''));
        if ($status !== 'reviewing' && mb_strlen($resp) < 3) return S::fail('Hãy nhập nội dung phản hồi cho học sinh.');
        DB::table('sg_inquiries')->where('id', $q->id)->update(['status' => $status, 'response' => $resp ?: $q->response, 'responder' => $a ? $a->name : null,
            'updated_at' => now(), 'resolved_at' => $status === 'reviewing' ? null : now()]);
        return S::ok(null, ['message' => 'Đã gửi phản hồi cho học sinh.']);
    }
}
