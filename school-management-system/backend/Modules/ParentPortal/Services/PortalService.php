<?php

namespace Modules\ParentPortal\Services;

use Carbon\Carbon;
use Illuminate\Support\Facades\DB;
use Modules\ParentPortal\Support\Ctx;
use Modules\ParentPortal\Support\PortalException;

/** Gom dữ liệu cho màn hình Tổng quan và danh sách con. */
class PortalService
{
    public function __construct(
        private AcademicService $academic,
        private LifeService $life,
        private FinanceService $finance,
        private NoticeService $notices,
    ) {}

    public function me(array $owner): array
    {
        $ids = Ctx::children($owner);
        $kids = [];
        foreach ($ids as $id) {
            $s = DB::table('sm_students')->where('id', $id)->first(['id', 'code', 'full_name', 'gender']);
            if (!$s) continue;
            $en = $this->academic->current($id);
            $kids[] = ['id' => (int) $s->id, 'code' => $s->code, 'name' => $s->full_name, 'gender' => $s->gender, 'class_name' => $en['class_name'] ?? null, 'grade' => isset($en['grade']) ? (int) $en['grade'] : null,
                'unread_messages' => $this->life->unreadMessages((int) $id),
                'pending_leaves' => (int) DB::table('pp_leaves')->where('student_id', $id)->where('status', 'pending')->count()];
        }
        return ['name' => $owner['name'], 'key' => $owner['key'], 'children' => $kids, 'unread_notices' => $this->notices->unread($owner['key'])];
    }

    public function overview(array $owner, int $sid): array
    {
        $profile = $this->life->profile($sid);
        $ac = $this->academic->academics($sid);
        $sum = $ac['summary'] ?? [];
        $month = $this->life->attendance($sid);
        $fees = $this->finance->fees($sid);
        $tt = $this->life->timetable($sid);
        $leaves = $this->life->leaves($sid);
        $notices = $this->notices->list($owner['key'], 'all', 1, 5);
        $unreadMsg = $this->life->unreadMessages($sid);
        $conduct = $this->academic->conductNow($sid);
        $conductLatest = $conduct ? (($conduct['year_result'] ?? null) ?: ($conduct['hk2'] ?? $conduct['hk1'] ?? null)) : null;

        $kpis = [
            'gpa' => $sum['gpa'] ?? null,
            'classification' => $sum['classification'] ?? null,
            'rank' => $sum['rank'] ?? null,
            'class_size' => $sum['class_size'] ?? null,
            'conduct' => $conductLatest,
            'absent_month' => $month['stats']['absent_excused'] + $month['stats']['absent_unexcused'],
            'late_month' => $month['stats']['late'],
            'attendance_rate' => $month['stats']['rate'],
            'debt' => $fees['summary']['debt'],
            'unread_notices' => $notices['unread'],
            'unread_messages' => $unreadMsg,
            'pending_leaves' => $leaves['counts']['pending'],
        ];

        return [
            'child' => $profile,
            'kpis' => $kpis,
            'summary' => $sum,
            'subjects' => array_values(array_filter($ac['subjects'] ?? [], fn ($s) => $s['kind'] === 'score')),
            'trend' => $ac['trend'] ?? [],
            'year' => $ac['year'] ?? null,
            'semester' => $ac['semester'] ?? null,
            'attendance_days' => $this->life->lastDays($sid, 8),
            'attendance_stats' => $month['stats'],
            'streak' => $month['streak'],
            'today' => ['weekday' => $tt['today_weekday'] ?? null, 'periods' => $tt['periods'], 'rows' => $tt['today'], 'date' => now()->toDateString()],
            'notices' => $notices['items'],
            'fees' => $fees['summary'],
            'alerts' => $this->alerts($sum, $month, $fees, $leaves, $unreadMsg, $notices['unread']),
        ];
    }

    /** Cảnh báo thông minh cho phụ huynh (xếp theo mức độ). */
    private function alerts(array $sum, array $month, array $fees, array $leaves, int $unreadMsg, int $unreadNotices): array
    {
        $a = [];
        $st = $month['stats'];
        if (($sum['below5'] ?? 0) > 0) {
            $a[] = ['level' => 'danger', 'icon' => 'alert', 'title' => "{$sum['below5']} môn dưới 5.0", 'text' => 'Môn yếu nhất: ' . ($sum['weakest']['subject'] ?? '—') . ' (' . ($sum['weakest']['tbm'] ?? '—') . '). Nên trao đổi với GVCN và giáo viên bộ môn.', 'go' => 'academics'];
        }
        if ($st['absent_unexcused'] >= 2) {
            $a[] = ['level' => 'danger', 'icon' => 'calendar', 'title' => "Nghỉ không phép {$st['absent_unexcused']} buổi trong tháng", 'text' => 'Phụ huynh vui lòng gửi đơn xin phép hoặc liên hệ GVCN để giải trình.', 'go' => 'leaves'];
        } elseif ($st['absent_unexcused'] === 1) {
            $a[] = ['level' => 'warn', 'icon' => 'calendar', 'title' => 'Có 1 buổi nghỉ không phép trong tháng', 'text' => 'Nếu có lý do chính đáng, hãy gửi đơn bổ sung cho GVCN.', 'go' => 'attendance'];
        }
        if ($st['late'] >= 3) {
            $a[] = ['level' => 'warn', 'icon' => 'clock', 'title' => "Đi muộn {$st['late']} lần trong tháng", 'text' => 'Nên điều chỉnh giờ giấc để con kịp tiết 1.', 'go' => 'attendance'];
        }
        if ($fees['summary']['overdue'] > 0) {
            $a[] = ['level' => 'danger', 'icon' => 'wallet', 'title' => 'Có khoản học phí quá hạn', 'text' => 'Số tiền quá hạn cần thanh toán: ' . number_format($fees['summary']['overdue'], 0, ',', '.') . ' ₫.', 'go' => 'fees'];
        } elseif ($fees['summary']['next_due']) {
            $nd = $fees['summary']['next_due'];
            $days = (int) Carbon::today()->diffInDays(Carbon::parse($nd["due_date"]), false);
            if ($days <= 14) {
                $a[] = ['level' => 'warn', 'icon' => 'wallet', 'title' => $days >= 0 ? "Học phí đến hạn sau {$days} ngày" : 'Học phí đã đến hạn', 'text' => $nd['title'] . ' – còn ' . number_format($nd['remain'], 0, ',', '.') . ' ₫.', 'go' => 'fees'];
            }
        }
        if ($fees['summary']['pending'] > 0) {
            $a[] = ['level' => 'info', 'icon' => 'clock', 'title' => 'Khoản nộp đang chờ kế toán xác nhận', 'text' => number_format($fees['summary']['pending'], 0, ',', '.') . ' ₫ sẽ được ghi nhận sau khi kế toán đối soát.', 'go' => 'fees'];
        }
        if ($unreadMsg > 0) {
            $a[] = ['level' => 'info', 'icon' => 'chat', 'title' => "{$unreadMsg} tin nhắn mới từ GVCN", 'text' => 'Mở mục Nhắn GVCN để xem và trả lời.', 'go' => 'messages'];
        }
        if ($leaves['counts']['pending'] > 0) {
            $a[] = ['level' => 'info', 'icon' => 'clipboard', 'title' => 'Đơn xin nghỉ đang chờ GVCN duyệt', 'text' => "Có {$leaves['counts']['pending']} đơn chưa được duyệt.", 'go' => 'leaves'];
        }
        if ($unreadNotices > 0) {
            $a[] = ['level' => 'info', 'icon' => 'bell', 'title' => "{$unreadNotices} thông báo chưa đọc", 'text' => 'Nhà trường có thông báo mới gửi phụ huynh.', 'go' => 'notices'];
        }
        if (!$a) {
            $a[] = ['level' => 'ok', 'icon' => 'success', 'title' => 'Mọi thứ đang ổn', 'text' => 'Không có cảnh báo nào cần xử lý. Chúc gia đình một ngày tốt lành!', 'go' => null];
        }
        $order = ['danger' => 0, 'warn' => 1, 'info' => 2, 'ok' => 3];
        usort($a, fn ($x, $y) => $order[$x['level']] <=> $order[$y['level']]);
        return $a;
    }
}
