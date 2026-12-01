<?php

namespace App\Console\Commands;

use App\Http\Controllers\Api\GvNoticeController;
use App\Services\Notices\AcademicNoticeDelivery;
use Illuminate\Console\Command;
use Illuminate\Http\Request;

/**
 * Đẩy thông báo hẹn giờ đã tới giờ và đồng bộ giao nhận / lượt đọc – chạy mỗi phút để thông báo hẹn giờ
 * tới đúng giờ ngay cả khi không ai mở trang Giáo vụ.
 *   Thủ công : php artisan notices:deliver
 *   Tự động  : thêm vào routes/console.php:  Schedule::command('notices:deliver')->everyMinute();
 *              (và bật cron: * * * * * php /đường-dẫn/backend/artisan schedule:run)
 */
class DeliverAcademicNotices extends Command
{
    protected $signature = 'notices:deliver';
    protected $description = 'Gửi thông báo hẹn giờ đến hạn và đồng bộ giao nhận / lượt đọc của Trung tâm thông báo';

    public function handle(): int
    {
        try {
            // index() tự chuyển thông báo "hẹn giờ" đã tới giờ sang "đã gửi"
            app(GvNoticeController::class)->index(Request::create('/internal/notices', 'GET', ['per' => 1]));
        } catch (\Throwable $e) {
            report($e);
        }
        AcademicNoticeDelivery::sync(true);
        $this->info('Đã đồng bộ thông báo.');

        return self::SUCCESS;
    }
}
