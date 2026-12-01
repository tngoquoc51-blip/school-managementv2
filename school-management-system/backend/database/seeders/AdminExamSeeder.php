<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Modules\AdminExam\Services\ExamAssignmentService;

/**
 * Sinh dữ liệu "đang vận hành" cho TẤT CẢ lớp của năm học hiện tại (dựa trên cấu trúc lịch thi có sẵn trong CSDL):
 *   1) Kỳ thi ĐANG DIỄN RA tuần này  (KS1-26): sao chép khung môn/giờ từ kỳ thi nhỏ nhất, dời sang tuần hiện tại.
 *   2) Kỳ thi ĐÃ CÔNG BỐ sắp tới     (CK1-26): sao chép khung từ kỳ thi lớn nhất, dời sang 3 tuần sau.
 *   3) Tự động phân phòng thi + 2 giám thị cho mọi lớp trong hai kỳ trên (dùng đúng thuật toán của trang Admin).
 *   4) Bài kiểm tra giáo viên sắp tới cho từng lớp (nhân bản từ bài kiểm tra sẵn có, chỉ khi bảng sm_tch_tests tồn tại).
 * Chạy lại nhiều lần an toàn (không tạo trùng).
 *
 *   php artisan db:seed --class=AdminExamLiveSeeder
 */
class AdminExamLiveSeeder extends Seeder
{
    public function run(): void
    {
        foreach (['sm_exam_period_states', 'sm_exam_assignments'] as $t) {
            if (! Schema::hasTable($t)) {
                $this->command?->error("Thiếu bảng {$t}. Hãy chạy: php artisan migrate (hoặc file SQL admin_exam_tables_and_states.sql)");

                return;
            }
        }

        $year = DB::table('sm_school_years')->where('is_current', 1)->orderByDesc('id')->value('id') ?? DB::table('sm_school_years')->max('id');
        $classes = DB::table('sm_classes')->where('school_year_id', $year)->where('status', 'active')->orderBy('grade')->orderBy('name')->get();
        $this->command?->info('Năm học id ' . $year . ': ' . $classes->count() . ' lớp.');

        // Khung lịch thi mẫu: kỳ có ít môn nhất (nhỏ) và nhiều môn nhất (lớn) trong năm học.
        $tpl = DB::select(
            'SELECT p.id, p.start_date, p.end_date, COUNT(es.id) AS n FROM sm_exam_periods p
             JOIN sm_exam_schedules es ON es.exam_period_id = p.id WHERE p.school_year_id = ?
             GROUP BY p.id, p.start_date, p.end_date ORDER BY n ASC, p.start_date DESC', [$year]);
        if (! $tpl) {
            $this->command?->error('Năm học chưa có lịch thi mẫu để nhân bản.');

            return;
        }
        $small = $tpl[0];
        $big = $tpl[count($tpl) - 1];

        $plans = [
            ['code' => 'KS1-26', 'name' => 'Khảo sát chất lượng học kỳ 1', 'start' => date('Y-m-d', strtotime('monday this week')), 'status' => 'ongoing', 'tpl' => $small],
            ['code' => 'CK1-26', 'name' => 'Kiểm tra cuối học kỳ 1 (đợt 2026)', 'start' => date('Y-m-d', strtotime('monday this week +3 weeks')), 'status' => 'published', 'tpl' => $big],
        ];

        $svc = app(ExamAssignmentService::class);
        foreach ($plans as $pl) {
            $pid = DB::table('sm_exam_periods')->where('school_year_id', $year)->where('code', $pl['code'])->value('id');
            if (! $pid) {
                $t = $pl['tpl'];
                $span = (int) round((strtotime($t->end_date) - strtotime($t->start_date)) / 86400);
                $shift = (int) round((strtotime($pl['start']) - strtotime($t->start_date)) / 86400);
                $pid = DB::table('sm_exam_periods')->insertGetId([
                    'school_year_id' => $year, 'code' => $pl['code'], 'name' => $pl['name'], 'semester' => 1,
                    'start_date' => $pl['start'], 'end_date' => date('Y-m-d', strtotime($pl['start'] . " +{$span} days")),
                ]);
                DB::insert(
                    'INSERT INTO sm_exam_schedules (exam_period_id, grade, subject_id, exam_date, start_time, duration_minutes, exam_format)
                     SELECT ?, grade, subject_id, DATE_ADD(exam_date, INTERVAL ? DAY), start_time, duration_minutes, exam_format
                     FROM sm_exam_schedules WHERE exam_period_id = ?', [$pid, $shift, $t->id]);
            }
            DB::table('sm_exam_period_states')->insertOrIgnore([
                'period_id' => $pid, 'status' => $pl['status'], 'note' => 'Dữ liệu vận hành tự sinh',
                'published_at' => now(), 'updated_at' => now(),
            ]);
            $r = $svc->auto((int) $pid, null, false, []);
            $this->command?->info("{$pl['code']} – {$pl['name']} [{$pl['status']}] ({$pl['start']}): xếp mới {$r['assigned']} phòng, giữ nguyên {$r['kept']}"
                . (empty($r['shortages']) ? '' : ' – thiếu giám thị ' . count($r['shortages']) . ' phòng'));
        }

        $this->seedTests((int) $year, $classes);
    }

    /** Mỗi lớp thêm tối đa 3 bài kiểm tra sắp tới (nhân bản từ bài kiểm tra sẵn có của lớp đó). */
    private function seedTests(int $year, $classes): void
    {
        if (! Schema::hasTable('sm_tch_tests')) {
            $this->command?->warn('Chưa có bảng sm_tch_tests – bỏ qua bài kiểm tra giáo viên.');

            return;
        }
        $offsets = [2, 5, 9];
        $added = 0;
        foreach ($classes as $c) {
            $src = DB::table('sm_tch_tests')->where('class_id', $c->id)->where('school_year_id', $year)->orderByDesc('id')->get()->unique('subject_id')->take(3)->values();
            foreach ($src as $i => $s) {
                $day = strtotime('+' . $offsets[$i] . ' days');
                if ((int) date('N', $day) >= 6) {
                    $day = strtotime('next monday', $day);
                }
                $date = date('Y-m-d', $day);
                $title = mb_substr($s->title . ' (đợt tới)', 0, 150);
                $exists = DB::table('sm_tch_tests')->where('class_id', $c->id)->where('subject_id', $s->subject_id)->where('test_date', $date)->where('title', $title)->exists();
                if ($exists) {
                    continue;
                }
                $row = (array) $s;
                unset($row['id']);
                $row['title'] = $title;
                $row['test_date'] = $date;
                $row['status'] = 'scheduled';
                foreach (['created_at', 'updated_at'] as $ts) {
                    if (array_key_exists($ts, $row)) {
                        $row[$ts] = now();
                    }
                }
                try {
                    DB::table('sm_tch_tests')->insert($row);
                    $added++;
                } catch (\Throwable $e) {
                    $this->command?->warn("Lớp {$c->name}: bỏ qua 1 bài ({$e->getMessage()})");
                }
            }
        }
        $this->command?->info("Bài kiểm tra giáo viên sắp tới: thêm {$added} bài cho {$classes->count()} lớp.");
    }
}
