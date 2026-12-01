<?php

namespace Modules\Insurance\Services;

use DomainException;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

/**
 * Nghiệp vụ Bảo hiểm y tế học sinh.
 *
 * Nguyên tắc:
 *  - Mức đóng = lương cơ sở x tỷ lệ % x số tháng x % học sinh phải đóng (theo nhóm đối tượng).
 *  - Tiền đã đóng của một hồ sơ = phiếu thu BHYT trực tiếp (sm_bhyt_payments)
 *    + phần BHYT nằm trong hóa đơn đầu năm đã được thanh toán (sm_invoices / sm_payments), chia theo tỷ lệ.
 *  - Chỉ hồ sơ "đóng qua trường", đã đóng đủ (hoặc được ngân sách đóng), đủ thông tin mới được đưa vào bảng kê nộp BHXH.
 */
class InsuranceService
{
    public const MONTHS = [3, 6, 9, 12];
    public const PARTICIPATION = ['pending', 'school', 'other', 'declined'];
    public const METHODS = ['cash', 'bank_transfer', 'card', 'ewallet'];
    public const CARD_REGEX = '/^[A-Z]{2}[0-9]{13}$/';

    // ------------------------------------------------------------------ helpers
    private function fail(string $msg): never
    {
        throw new DomainException($msg);
    }

    public function setting(string $key, string $default = ''): string
    {
        $v = DB::table('sm_fee_settings')->where('skey', $key)->value('svalue');
        return $v === null ? $default : (string) $v;
    }

    private function settingsMap(): array
    {
        return [
            'base_salary'   => (int) $this->setting('bhyt_base_salary', '2340000'),
            'rate_percent'  => (float) $this->setting('bhyt_rate_percent', '4.5'),
            'default_months' => (int) $this->setting('bhyt_default_months', '12'),
            'retain_percent' => (float) $this->setting('bhyt_retain_percent', '0'),
            'card_warn_days' => (int) $this->setting('bhyt_card_warn_days', '60'),
        ];
    }

    public function saveSettings(array $d, string $actor): array
    {
        $map = [
            'base_salary' => 'bhyt_base_salary', 'rate_percent' => 'bhyt_rate_percent', 'default_months' => 'bhyt_default_months',
            'retain_percent' => 'bhyt_retain_percent', 'card_warn_days' => 'bhyt_card_warn_days',
        ];
        if (isset($d['default_months']) && !in_array((int) $d['default_months'], self::MONTHS, true)) {
            $this->fail('Số tháng mặc định chỉ có thể là 3, 6, 9 hoặc 12.');
        }
        foreach ($map as $k => $skey) {
            if (!array_key_exists($k, $d) || $d[$k] === null || $d[$k] === '') continue;
            DB::table('sm_fee_settings')->updateOrInsert(['skey' => $skey], ['svalue' => (string) $d[$k]]);
        }
        $this->log('settings.update', ['detail' => $d], $actor);
        return $this->settingsMap();
    }

    public function yearId(?int $id = null): int
    {
        if ($id) return $id;
        return (int) (DB::table('sm_school_years')->where('is_current', 1)->value('id')
            ?? DB::table('sm_school_years')->orderByDesc('id')->value('id'));
    }

    private function yy(int $yearId): string
    {
        $label = (string) DB::table('sm_school_years')->where('id', $yearId)->value('label');
        preg_match_all('/\d{4}/', $label, $m);
        return substr($m[0][0] ?? '0000', 2) . substr($m[0][1] ?? '00', 2);
    }

    private function log(string $action, array $d = [], ?string $actor = null): void
    {
        DB::table('sm_bhyt_logs')->insert([
            'campaign_id'   => $d['campaign_id'] ?? null,
            'enrollment_id' => $d['enrollment_id'] ?? null,
            'student_id'    => $d['student_id'] ?? null,
            'action'        => $action,
            'actor'         => $actor,
            'detail'        => json_encode($d['detail'] ?? [], JSON_UNESCAPED_UNICODE),
            'ip'            => request()->ip(),
            'created_at'    => now(),
        ]);
    }

    private function notify(string $title, string $body, string $actor, string $priority = 'normal'): void
    {
        try {
            DB::table('sm_notifications')->insert([
                'title' => $title, 'body' => $body, 'type' => 'finance', 'priority' => $priority,
                'audience' => 'staff', 'sender_name' => $actor, 'created_at' => now(),
            ]);
        } catch (\Throwable $e) {
            // thông báo hỏng không được làm hỏng nghiệp vụ chính
        }
    }

    private function campaign(int $id): object
    {
        $c = DB::table('sm_bhyt_campaigns')->where('id', $id)->first();
        if (!$c) $this->fail('Không tìm thấy đợt tham gia BHYT.');
        return $c;
    }

    /** Số tiền học sinh phải đóng cho 1 hồ sơ "đóng qua trường". */
    public function premiumFor(object $campaign, ?object $group, int $months): int
    {
        $full = (float) $campaign->base_salary * ((float) $campaign->rate_percent / 100);
        $pct = $group ? (int) $group->student_pay_percent : 100;
        return (int) round($full * $months * $pct / 100);
    }

    private function addMonths(string $date, int $months): string
    {
        return date('Y-m-d', strtotime("$date +$months months -1 day"));
    }

    // ------------------------------------------------------------------ meta
    public function meta(): array
    {
        $current = $this->yearId();
        return [
            'years'           => DB::table('sm_school_years')->orderByDesc('id')->get(['id', 'label', 'is_current', 'start_date', 'end_date']),
            'current_year_id' => $current,
            'campaigns'       => DB::table('sm_bhyt_campaigns as c')->join('sm_school_years as y', 'y.id', '=', 'c.school_year_id')
                ->orderByDesc('c.school_year_id')->orderByDesc('c.id')
                ->get(['c.id', 'c.code', 'c.name', 'c.school_year_id', 'c.status', 'c.months', 'y.label as year_label']),
            'groups'          => DB::table('sm_bhyt_groups')->orderBy('sort_order')->orderBy('id')->get(),
            'settings'        => $this->settingsMap(),
            'methods'         => self::METHODS,
        ];
    }

    public function classes(int $campaignId): Collection
    {
        $c = $this->campaign($campaignId);
        return DB::table('sm_classes')->where('school_year_id', $c->school_year_id)->orderBy('grade')->orderBy('name')->get(['id', 'grade', 'name']);
    }

    // ------------------------------------------------------------------ đợt tham gia
    public function listCampaigns(?int $yearId = null): Collection
    {
        $q = DB::table('sm_bhyt_campaigns as c')->join('sm_school_years as y', 'y.id', '=', 'c.school_year_id')
            ->select('c.*', 'y.label as year_label')->orderByDesc('c.school_year_id')->orderByDesc('c.id');
        if ($yearId) $q->where('c.school_year_id', $yearId);
        $list = $q->get();

        $agg = DB::table('sm_bhyt_enrollments')->groupBy('campaign_id')
            ->selectRaw("campaign_id, COUNT(*) total, SUM(participation='school') school, SUM(participation='other') other, SUM(participation='declined') declined, SUM(participation='pending') pending, SUM(premium) premium_total")
            ->get()->keyBy('campaign_id');
        $paid = DB::table('sm_bhyt_payments')->where('status', 'confirmed')->groupBy('campaign_id')->selectRaw('campaign_id, SUM(amount) amt')->pluck('amt', 'campaign_id');

        return $list->map(function ($c) use ($agg, $paid) {
            $a = $agg[$c->id] ?? null;
            $c->total = (int) ($a->total ?? 0);
            $c->school = (int) ($a->school ?? 0);
            $c->other = (int) ($a->other ?? 0);
            $c->declined = (int) ($a->declined ?? 0);
            $c->pending = (int) ($a->pending ?? 0);
            $c->expected = (int) ($a->premium_total ?? 0);
            $c->direct_collected = (int) ($paid[$c->id] ?? 0);
            $c->monthly_full = (int) round($c->base_salary * $c->rate_percent / 100);
            return $c;
        });
    }

    public function saveCampaign(array $d, ?int $id, string $actor): array
    {
        $year = DB::table('sm_school_years')->where('id', $d['school_year_id'])->first();
        if (!$year) $this->fail('Năm học không tồn tại.');
        if (!in_array((int) $d['months'], self::MONTHS, true)) $this->fail('Số tháng thẻ chỉ có thể là 3, 6, 9 hoặc 12.');
        $s = $this->settingsMap();

        $cardFrom = $d['card_from'] ?? null;
        $cardTo = $d['card_to'] ?? null;
        if ($cardFrom && !$cardTo) $cardTo = $this->addMonths($cardFrom, (int) $d['months']);
        if ($cardFrom && $cardTo && $cardTo < $cardFrom) $this->fail('Ngày hết hạn thẻ phải sau ngày bắt đầu.');
        if (!empty($d['open_date']) && !empty($d['close_date']) && $d['close_date'] < $d['open_date']) $this->fail('Hạn chót phải sau ngày mở đợt.');

        $row = [
            'school_year_id' => (int) $d['school_year_id'], 'name' => trim($d['name']), 'months' => (int) $d['months'],
            'card_from' => $cardFrom, 'card_to' => $cardTo,
            'open_date' => $d['open_date'] ?? null, 'close_date' => $d['close_date'] ?? null, 'note' => $d['note'] ?? null,
        ];

        if ($id) {
            $old = $this->campaign($id);
            $changedMoney = (int) $old->months !== $row['months'];
            if (!empty($d['use_current_rate'])) {
                $row['base_salary'] = $s['base_salary'];
                $row['rate_percent'] = $s['rate_percent'];
                $changedMoney = true;
            }
            DB::table('sm_bhyt_campaigns')->where('id', $id)->update($row);
            if ($changedMoney) {
                $this->recalcCampaign($id, $actor, false);
            }
            $this->log('campaign.update', ['campaign_id' => $id, 'detail' => $row], $actor);
            return ['id' => $id];
        }

        $seq = DB::table('sm_bhyt_campaigns')->where('school_year_id', $row['school_year_id'])->count() + 1;
        $code = 'BHYT' . $this->yy($row['school_year_id']) . '-' . str_pad((string) $seq, 2, '0', STR_PAD_LEFT);
        while (DB::table('sm_bhyt_campaigns')->where('code', $code)->exists()) {
            $seq++;
            $code = 'BHYT' . $this->yy($row['school_year_id']) . '-' . str_pad((string) $seq, 2, '0', STR_PAD_LEFT);
        }
        $newId = DB::table('sm_bhyt_campaigns')->insertGetId($row + [
            'code' => $code, 'base_salary' => $s['base_salary'], 'rate_percent' => $s['rate_percent'],
            'status' => 'draft', 'created_by' => $actor, 'created_at' => now(),
        ]);
        $this->log('campaign.create', ['campaign_id' => $newId, 'detail' => $row + ['code' => $code]], $actor);
        return ['id' => $newId, 'code' => $code];
    }

    public function setCampaignStatus(int $id, string $status, string $actor): array
    {
        $c = $this->campaign($id);
        if (!in_array($status, ['draft', 'open', 'closed'], true)) $this->fail('Trạng thái không hợp lệ.');
        if ($status === 'open' && DB::table('sm_bhyt_enrollments')->where('campaign_id', $id)->doesntExist()) {
            $this->fail('Hãy tạo hồ sơ học sinh cho đợt này trước khi mở thu.');
        }
        DB::table('sm_bhyt_campaigns')->where('id', $id)->update(['status' => $status]);
        $this->log('campaign.status', ['campaign_id' => $id, 'detail' => ['from' => $c->status, 'to' => $status]], $actor);
        $label = ['draft' => 'chuyển về nháp', 'open' => 'mở thu', 'closed' => 'chốt đợt'][$status];
        $this->notify('BHYT: ' . $c->name, "Đợt {$c->code} đã được $label.", $actor);
        return ['status' => $status];
    }

    /** Tính lại số tiền phải đóng của toàn bộ hồ sơ "đóng qua trường" (khi đổi số tháng, lương cơ sở...). */
    public function recalcCampaign(int $id, string $actor, bool $log = true): array
    {
        $c = $this->campaign($id);
        $groups = DB::table('sm_bhyt_groups')->get()->keyBy('id');
        $changed = 0;
        DB::table('sm_bhyt_enrollments')->where('campaign_id', $id)->orderBy('id')->chunkById(300, function ($rows) use ($c, $groups, &$changed) {
            foreach ($rows as $e) {
                $p = $e->participation === 'school' ? $this->premiumFor($c, $groups[$e->group_id] ?? null, (int) $c->months) : 0;
                if ($p !== (int) $e->premium || (int) $e->months !== (int) $c->months) {
                    DB::table('sm_bhyt_enrollments')->where('id', $e->id)->update(['premium' => $p, 'months' => $c->months]);
                    $changed++;
                }
            }
        });
        if ($log) $this->log('campaign.recalc', ['campaign_id' => $id, 'detail' => ['changed' => $changed]], $actor);
        return ['changed' => $changed];
    }

    /** Tạo hồ sơ BHYT cho toàn bộ học sinh đang học của năm học (bỏ qua học sinh đã có hồ sơ). */
    public function generate(int $id, string $actor): array
    {
        $c = $this->campaign($id);
        $groups = DB::table('sm_bhyt_groups')->where('is_active', 1)->orderBy('sort_order')->get();
        $defaultGroup = $groups->firstWhere('code', 'HSSV') ?? $groups->first();
        $byKind = $groups->whereNotNull('waiver_kind')->keyBy('waiver_kind');

        $students = DB::table('sm_enrollments as en')->join('sm_students as s', 's.id', '=', 'en.student_id')
            ->where('en.school_year_id', $c->school_year_id)->where('s.status', 'active')
            ->get(['en.student_id', 'en.class_id']);
        if ($students->isEmpty()) $this->fail('Năm học này chưa có học sinh nào được xếp lớp.');

        $existing = DB::table('sm_bhyt_enrollments')->where('campaign_id', $id)->pluck('student_id')->flip();

        // học sinh có chính sách miễn giảm đang áp dụng -> gợi ý nhóm đối tượng
        $waivers = DB::table('sm_fee_waivers')->where('school_year_id', $c->school_year_id)->where('status', 'active')
            ->get(['student_id', 'kind', 'percent'])->groupBy('student_id');

        // học sinh đã được lập hóa đơn có khoản BHYT -> mặc định coi là đóng qua trường
        $invoices = DB::table('sm_invoices as i')
            ->join('sm_invoice_lines as l', 'l.invoice_id', '=', 'i.id')
            ->join('sm_fee_items as f', 'f.id', '=', 'l.fee_item_id')
            ->where('f.code', 'BHYT')->where('i.school_year_id', $c->school_year_id)->where('i.status', 'issued')
            ->groupBy('i.student_id')->selectRaw('i.student_id, MIN(i.id) invoice_id')->pluck('invoice_id', 'student_id');

        $created = 0; $withGroup = 0; $withInvoice = 0;
        $batch = [];
        $flush = function () use (&$batch) {
            if ($batch) { DB::table('sm_bhyt_enrollments')->insert($batch); $batch = []; }
        };
        foreach ($students as $s) {
            if (isset($existing[$s->student_id])) continue;
            $group = $defaultGroup;
            foreach ($waivers[$s->student_id] ?? [] as $w) {
                if (isset($byKind[$w->kind])) { $group = $byKind[$w->kind]; $withGroup++; break; }
            }
            $invId = $invoices[$s->student_id] ?? null;
            $participation = $invId ? 'school' : 'pending';
            if ($invId) $withInvoice++;
            $batch[] = [
                'campaign_id' => $id, 'student_id' => $s->student_id, 'school_year_id' => $c->school_year_id, 'class_id' => $s->class_id,
                'group_id' => $group?->id, 'participation' => $participation, 'months' => $c->months,
                'premium' => $participation === 'school' ? $this->premiumFor($c, $group, (int) $c->months) : 0,
                'invoice_id' => $invId, 'card_status' => 'none', 'created_by' => $actor, 'created_at' => now(),
            ];
            $created++;
            if (count($batch) >= 200) $flush();
        }
        $flush();
        if ($created === 0) $this->fail('Tất cả học sinh đã có hồ sơ trong đợt này.');
        $this->log('campaign.generate', ['campaign_id' => $id, 'detail' => compact('created', 'withGroup', 'withInvoice')], $actor);
        $this->notify('BHYT: ' . $c->name, "Đã tạo $created hồ sơ BHYT cho đợt {$c->code}.", $actor);
        return compact('created', 'withGroup', 'withInvoice');
    }

    // ------------------------------------------------------------------ bộ nạp hồ sơ (có tính tiền đã đóng)
    private function rows(int $cid): Collection
    {
        $s = $this->settingsMap();
        $today = strtotime(date('Y-m-d'));

        $rows = DB::table('sm_bhyt_enrollments as e')
            ->join('sm_students as st', 'st.id', '=', 'e.student_id')
            ->leftJoin('sm_classes as c', 'c.id', '=', 'e.class_id')
            ->leftJoin('sm_bhyt_groups as g', 'g.id', '=', 'e.group_id')
            ->leftJoin('sm_invoices as i', 'i.id', '=', 'e.invoice_id')
            ->where('e.campaign_id', $cid)
            ->orderBy('c.grade')->orderBy('c.name')->orderBy('st.full_name')
            ->get([
                'e.*', 'st.code as student_code', 'st.full_name', 'st.gender', 'st.birth_date',
                'c.name as class_name', 'c.grade', 'g.label as group_label', 'g.code as group_code', 'g.student_pay_percent',
                'i.code as invoice_code', 'i.total as invoice_total', 'i.status as invoice_status',
            ]);

        $direct = DB::table('sm_bhyt_payments')->where('campaign_id', $cid)->where('status', 'confirmed')
            ->groupBy('enrollment_id')->selectRaw('enrollment_id, SUM(amount) amt')->pluck('amt', 'enrollment_id');

        $invPaid = collect();
        foreach ($rows->pluck('invoice_id')->filter()->unique()->chunk(1000) as $chunk) {
            $invPaid = $invPaid->union(
                DB::table('sm_payments')->whereIn('invoice_id', $chunk->all())->where('status', 'confirmed')
                    ->groupBy('invoice_id')->selectRaw('invoice_id, SUM(amount) amt')->pluck('amt', 'invoice_id')
            );
        }

        $invBhyt = collect();
        foreach ($rows->pluck('invoice_id')->filter()->unique()->chunk(1000) as $chunk) {
            $invBhyt = $invBhyt->union(
                DB::table('sm_invoice_lines as l')->join('sm_fee_items as f', 'f.id', '=', 'l.fee_item_id')
                    ->where('f.code', 'BHYT')->whereIn('l.invoice_id', $chunk->all())
                    ->groupBy('l.invoice_id')->selectRaw('l.invoice_id as invoice_id, SUM(l.amount) as amt')->pluck('amt', 'invoice_id')
            );
        }

        return $rows->map(function ($r) use ($direct, $invPaid, $invBhyt, $s, $today) {
            $premium = (int) $r->premium;
            $directPaid = (int) ($direct[$r->id] ?? 0);

            $invoiceShare = 0;
            $invoiceOk = $r->invoice_id && $r->invoice_status === 'issued' && (int) $r->invoice_total > 0;
            if ($invoiceOk && $premium > 0) {
                $ratio = min(1, ((int) ($invPaid[$r->invoice_id] ?? 0)) / (int) $r->invoice_total);
                $invoiceShare = (int) round($premium * $ratio);
            }
            $paid = min($premium, $directPaid + $invoiceShare);

            if ($r->participation !== 'school') $pay = 'na';
            elseif ($premium === 0) $pay = 'exempt';
            elseif ($paid >= $premium) $pay = 'paid';
            elseif ($paid > 0) $pay = 'partial';
            else $pay = 'unpaid';

            $missing = [];
            if ($r->participation === 'school') {
                if (strlen((string) $r->citizen_id) < 9) $missing[] = 'citizen_id';
                if (empty($r->hospital_code)) $missing[] = 'hospital_code';
            }

            $days = null; $cardState = 'none';
            if ($r->card_to) {
                $days = intdiv(strtotime($r->card_to) - $today, 86400);
                $cardState = $days < 0 ? 'expired' : ($days <= $s['card_warn_days'] ? 'expiring' : 'valid');
            }

            $r->direct_paid = $directPaid;
            $r->invoice_share = $invoiceShare;
            $r->paid = $paid;
            $r->due = max(0, $premium - $paid);
            $r->pay_status = $pay;
            $r->missing = $missing;
            $r->card_days_left = $days;
            $r->card_state = $cardState;
            // số tiền BHYT đang nằm trong hóa đơn đầu năm so với số tiền phải đóng theo hồ sơ
            $r->invoice_bhyt = $invoiceOk ? (int) ($invBhyt[$r->invoice_id] ?? 0) : 0;
            $r->invoice_diff = $r->invoice_bhyt - $premium;
            $r->invoice_mismatch = $invoiceOk && $r->invoice_bhyt > 0 && $r->participation !== 'pending' && $r->invoice_bhyt !== $premium;
            $r->ready = $r->participation === 'school' && in_array($pay, ['paid', 'exempt'], true)
                && !$r->submission_id && $r->card_status === 'none';
            return $r;
        });
    }

    private function pageOf(Collection $all, array $f, int $default = 30): array
    {
        $per = max(5, min(200, (int) ($f['per_page'] ?? $default)));
        $page = max(1, (int) ($f['page'] ?? 1));
        $total = $all->count();
        return [
            'data' => $all->forPage($page, $per)->values(),
            'total' => $total, 'page' => $page, 'per_page' => $per, 'last_page' => max(1, (int) ceil($total / $per)),
        ];
    }

    private function norm(string $s): string
    {
        $s = mb_strtolower(trim($s));
        $s = preg_replace('/[àáạảãâầấậẩẫăằắặẳẵ]/u', 'a', $s);
        $s = preg_replace('/[èéẹẻẽêềếệểễ]/u', 'e', $s);
        $s = preg_replace('/[ìíịỉĩ]/u', 'i', $s);
        $s = preg_replace('/[òóọỏõôồốộổỗơờớợởỡ]/u', 'o', $s);
        $s = preg_replace('/[ùúụủũưừứựửữ]/u', 'u', $s);
        $s = preg_replace('/[ỳýỵỷỹ]/u', 'y', $s);
        return str_replace('đ', 'd', $s);
    }

    private function filterRows(Collection $all, array $f): Collection
    {
        $q = isset($f['q']) ? $this->norm((string) $f['q']) : '';
        return $all->filter(function ($r) use ($f, $q) {
            if ($q !== '' && !str_contains($this->norm($r->full_name . ' ' . $r->student_code . ' ' . $r->class_name . ' ' . $r->card_no . ' ' . $r->citizen_id), $q)) return false;
            if (!empty($f['class_id']) && (int) $r->class_id !== (int) $f['class_id']) return false;
            if (!empty($f['grade']) && (int) $r->grade !== (int) $f['grade']) return false;
            if (!empty($f['participation']) && $r->participation !== $f['participation']) return false;
            if (!empty($f['pay_status']) && $r->pay_status !== $f['pay_status']) return false;
            if (!empty($f['card_status']) && $r->card_status !== $f['card_status']) return false;
            if (!empty($f['group_id']) && (int) $r->group_id !== (int) $f['group_id']) return false;
            if (!empty($f['missing']) && empty($r->missing)) return false;
            if (!empty($f['ready']) && !$r->ready) return false;
            if (!empty($f['mismatch']) && !$r->invoice_mismatch) return false;
            return true;
        })->values();
    }

    // ------------------------------------------------------------------ thống kê
    public function stats(int $cid): array
    {
        $c = $this->campaign($cid);
        $rows = $this->rows($cid);
        $total = $rows->count();

        $cnt = fn ($key, $val) => $rows->where($key, $val)->count();
        $school = $rows->where('participation', 'school');
        $expected = (int) $school->sum('premium');
        $collected = (int) $school->sum('paid');

        $covered = $school->filter(fn ($r) => in_array($r->pay_status, ['paid', 'exempt'], true))->count() + $cnt('participation', 'other');

        $byClass = $rows->groupBy('class_id')->map(function ($g) {
            $f = $g->first();
            $sch = $g->where('participation', 'school');
            $paidOrEx = $sch->filter(fn ($r) => in_array($r->pay_status, ['paid', 'exempt'], true))->count();
            $oth = $g->where('participation', 'other')->count();
            return [
                'class_id' => $f->class_id, 'class_name' => $f->class_name ?? '—', 'grade' => (int) $f->grade, 'total' => $g->count(),
                'school' => $sch->count(), 'other' => $oth, 'declined' => $g->where('participation', 'declined')->count(),
                'pending' => $g->where('participation', 'pending')->count(), 'paid' => $paidOrEx,
                'covered' => $paidOrEx + $oth, 'due' => (int) $sch->sum('due'),
                'rate' => $g->count() ? round(($paidOrEx + $oth) * 100 / $g->count(), 1) : 0,
            ];
        })->sortBy([['grade', 'asc'], ['class_name', 'asc']])->values();

        $byGrade = $byClass->groupBy('grade')->map(function ($g, $grade) {
            $t = $g->sum('total'); $cv = $g->sum('covered');
            return ['grade' => (int) $grade, 'total' => $t, 'covered' => $cv, 'due' => $g->sum('due'), 'rate' => $t ? round($cv * 100 / $t, 1) : 0];
        })->values();

        $days = DB::table('sm_bhyt_payments')->where('campaign_id', $cid)->where('status', 'confirmed')
            ->where('paid_at', '>=', date('Y-m-d', strtotime('-13 days')))
            ->groupByRaw('DATE(paid_at)')->orderByRaw('DATE(paid_at)')
            ->selectRaw('DATE(paid_at) d, SUM(amount) amt, COUNT(*) n')->get()->keyBy('d');
        $daily = [];
        for ($i = 13; $i >= 0; $i--) {
            $d = date('Y-m-d', strtotime("-$i days"));
            $daily[] = ['date' => $d, 'amount' => (int) ($days[$d]->amt ?? 0), 'count' => (int) ($days[$d]->n ?? 0)];
        }

        return [
            'campaign' => (array) $c,
            'total' => $total,
            'participation' => [
                'school' => $cnt('participation', 'school'), 'other' => $cnt('participation', 'other'),
                'declined' => $cnt('participation', 'declined'), 'pending' => $cnt('participation', 'pending'),
            ],
            'pay' => [
                'paid' => $cnt('pay_status', 'paid'), 'partial' => $cnt('pay_status', 'partial'),
                'unpaid' => $cnt('pay_status', 'unpaid'), 'exempt' => $cnt('pay_status', 'exempt'),
            ],
            'money' => ['expected' => $expected, 'collected' => $collected, 'outstanding' => max(0, $expected - $collected)],
            'covered' => $covered,
            'coverage_rate' => $total ? round($covered * 100 / $total, 1) : 0,
            'cards' => [
                'ready' => $rows->where('ready', true)->count(),
                'submitted' => $cnt('card_status', 'submitted'), 'issued' => $cnt('card_status', 'issued'), 'handed' => $cnt('card_status', 'handed'),
                'expiring' => $rows->where('card_state', 'expiring')->count(), 'expired' => $rows->where('card_state', 'expired')->count(),
            ],
            'alerts' => [
                'missing_info' => $rows->filter(fn ($r) => !empty($r->missing))->count(),
                'invoice_mismatch' => $rows->where('invoice_mismatch', true)->count(),
                'pending' => $cnt('participation', 'pending'),
                'unpaid' => $cnt('pay_status', 'unpaid') + $cnt('pay_status', 'partial'),
            ],
            'by_class' => $byClass, 'by_grade' => $byGrade, 'daily' => $daily,
            'recent_payments' => DB::table('sm_bhyt_payments as p')->join('sm_students as s', 's.id', '=', 'p.student_id')
                ->where('p.campaign_id', $cid)->where('p.status', 'confirmed')->orderByDesc('p.id')->limit(7)
                ->get(['p.id', 'p.receipt_code', 'p.amount', 'p.method', 'p.paid_at', 's.full_name', 's.code as student_code']),
            'recent_logs' => DB::table('sm_bhyt_logs')->where('campaign_id', $cid)->orderByDesc('id')->limit(7)->get(['id', 'action', 'actor', 'detail', 'created_at']),
        ];
    }

    // ------------------------------------------------------------------ hồ sơ học sinh
    public function listEnrollments(array $f): array
    {
        $cid = (int) ($f['campaign_id'] ?? 0);
        if (!$cid) $this->fail('Thiếu đợt tham gia BHYT.');
        $this->campaign($cid);
        $all = $this->filterRows($this->rows($cid), $f);
        $page = $this->pageOf($all, $f);
        $page['summary'] = [
            'premium' => (int) $all->sum('premium'), 'paid' => (int) $all->sum('paid'), 'due' => (int) $all->sum('due'),
        ];
        return $page;
    }

    public function showEnrollment(int $id): array
    {
        $e = DB::table('sm_bhyt_enrollments')->where('id', $id)->first();
        if (!$e) $this->fail('Không tìm thấy hồ sơ BHYT.');
        $row = $this->rows((int) $e->campaign_id)->firstWhere('id', $id);

        $suggested = null;
        $w = DB::table('sm_fee_waivers as w')->join('sm_bhyt_groups as g', 'g.waiver_kind', '=', 'w.kind')
            ->where('w.student_id', $e->student_id)->where('w.school_year_id', $e->school_year_id)->where('w.status', 'active')
            ->first(['g.id', 'g.label', 'w.label as waiver_label']);
        if ($w) $suggested = ['group_id' => $w->id, 'group_label' => $w->label, 'because' => $w->waiver_label];

        return [
            'enrollment' => $row,
            'payments' => DB::table('sm_bhyt_payments')->where('enrollment_id', $id)->orderByDesc('id')->get(),
            'history' => DB::table('sm_bhyt_logs')->where('enrollment_id', $id)->orderByDesc('id')->limit(40)->get(),
            'previous' => DB::table('sm_bhyt_enrollments as e2')->join('sm_bhyt_campaigns as c', 'c.id', '=', 'e2.campaign_id')
                ->where('e2.student_id', $e->student_id)->where('e2.id', '<>', $id)->orderByDesc('e2.id')->limit(6)
                ->get(['e2.id', 'c.code', 'c.name', 'e2.participation', 'e2.card_no', 'e2.card_from', 'e2.card_to', 'e2.card_status']),
            'suggested_group' => $suggested,
            'submission' => $e->submission_id ? DB::table('sm_bhyt_submissions')->where('id', $e->submission_id)->first(['id', 'code', 'status']) : null,
        ];
    }

    public function studentHistory(int $studentId): array
    {
        return DB::table('sm_bhyt_enrollments as e')->join('sm_bhyt_campaigns as c', 'c.id', '=', 'e.campaign_id')
            ->join('sm_school_years as y', 'y.id', '=', 'c.school_year_id')
            ->where('e.student_id', $studentId)->orderByDesc('e.id')
            ->get(['e.id', 'c.code', 'c.name', 'y.label as year_label', 'e.participation', 'e.premium', 'e.card_status', 'e.card_no', 'e.card_from', 'e.card_to'])->all();
    }

    private function applyEnrollment(object $e, object $c, array $d, string $actor): array
    {
        $new = [];
        $groups = DB::table('sm_bhyt_groups')->get()->keyBy('id');

        $participation = $d['participation'] ?? $e->participation;
        if (!in_array($participation, self::PARTICIPATION, true)) $this->fail('Hình thức tham gia không hợp lệ.');
        $groupId = array_key_exists('group_id', $d) ? ($d['group_id'] ?: null) : $e->group_id;
        if ($groupId && !isset($groups[$groupId])) $this->fail('Nhóm đối tượng không tồn tại.');

        $hasDirect = DB::table('sm_bhyt_payments')->where('enrollment_id', $e->id)->where('status', 'confirmed')->exists();
        if ($participation !== 'school' && $e->participation === 'school') {
            if ($hasDirect) $this->fail('Học sinh đã có phiếu thu BHYT. Hãy hủy phiếu thu (hoặc hoàn trả) trước khi đổi hình thức tham gia.');
            if ($e->submission_id) $this->fail('Hồ sơ đang nằm trong bảng kê nộp BHXH. Hãy gỡ khỏi bảng kê trước.');
        }
        if ($e->submission_id && $groupId != $e->group_id) $this->fail('Hồ sơ đang nằm trong bảng kê nộp BHXH nên không thể đổi nhóm đối tượng.');

        $otherSource = array_key_exists('other_source', $d) ? trim((string) $d['other_source']) : (string) $e->other_source;
        $otherCard = array_key_exists('other_card_no', $d) ? trim((string) $d['other_card_no']) : (string) $e->other_card_no;
        if ($participation === 'other' && $otherSource === '' && $otherCard === '') {
            $this->fail('Học sinh đã có thẻ BHYT từ nguồn khác: hãy nhập số thẻ hoặc nguồn tham gia.');
        }
        if ($participation === 'declined' && $otherSource === '') {
            $this->fail('Hãy ghi lý do học sinh không tham gia BHYT.');
        }

        foreach (['citizen_id', 'hospital_code', 'hospital_name', 'other_card_no', 'other_card_to', 'other_source', 'note'] as $k) {
            if (array_key_exists($k, $d)) $new[$k] = ($d[$k] === '' ? null : $d[$k]);
        }
        if (isset($new['citizen_id']) && !preg_match('/^\d{9,12}$/', (string) $new['citizen_id'])) $this->fail('Số định danh/CCCD phải gồm 9 đến 12 chữ số.');
        if (isset($new['other_card_no'])) $new['other_card_no'] = strtoupper((string) $new['other_card_no']);

        $months = isset($d['months']) ? (int) $d['months'] : (int) $e->months;
        if (!in_array($months, self::MONTHS, true)) $this->fail('Số tháng thẻ chỉ có thể là 3, 6, 9 hoặc 12.');
        if ($e->submission_id && $months !== (int) $e->months) $this->fail('Hồ sơ đang nằm trong bảng kê nên không thể đổi số tháng.');

        $new['participation'] = $participation;
        $new['group_id'] = $groupId;
        $new['months'] = $months;
        $new['premium'] = $participation === 'school' ? $this->premiumFor($c, $groups[$groupId] ?? null, $months) : 0;
        $new['updated_by'] = $actor;
        return $new;
    }

    public function updateEnrollment(int $id, array $d, string $actor): array
    {
        $e = DB::table('sm_bhyt_enrollments')->where('id', $id)->first();
        if (!$e) $this->fail('Không tìm thấy hồ sơ BHYT.');
        $c = $this->campaign((int) $e->campaign_id);
        $new = $this->applyEnrollment($e, $c, $d, $actor);
        DB::table('sm_bhyt_enrollments')->where('id', $id)->update($new);

        $diff = [];
        foreach ($new as $k => $v) if ((string) $v !== (string) ($e->$k ?? '') && $k !== 'updated_by') $diff[$k] = ['from' => $e->$k ?? null, 'to' => $v];
        if ($diff) $this->log('enrollment.update', ['campaign_id' => $e->campaign_id, 'enrollment_id' => $id, 'student_id' => $e->student_id, 'detail' => $diff], $actor);
        return ['id' => $id, 'premium' => $new['premium']];
    }

    public function bulkEnrollments(array $ids, string $action, $value, ?string $reason, string $actor): array
    {
        $ok = 0; $errors = [];
        $rows = DB::table('sm_bhyt_enrollments as e')->join('sm_students as s', 's.id', '=', 'e.student_id')
            ->whereIn('e.id', $ids)->get(['e.*', 's.full_name']);
        foreach ($rows as $e) {
            try {
                $c = $this->campaign((int) $e->campaign_id);
                if ($action === 'set_participation') {
                    $d = ['participation' => $value];
                    if ($value === 'declined') $d['other_source'] = $reason ?: ($e->other_source ?: '');
                    if ($value === 'other') $d['other_source'] = $reason ?: ($e->other_source ?: '');
                } elseif ($action === 'set_group') {
                    $d = ['group_id' => (int) $value];
                } else {
                    $this->fail('Thao tác hàng loạt không hợp lệ.');
                }
                $new = $this->applyEnrollment($e, $c, $d, $actor);
                DB::table('sm_bhyt_enrollments')->where('id', $e->id)->update($new);
                $this->log('enrollment.bulk', ['campaign_id' => $e->campaign_id, 'enrollment_id' => $e->id, 'student_id' => $e->student_id, 'detail' => ['action' => $action, 'value' => $value]], $actor);
                $ok++;
            } catch (DomainException $ex) {
                $errors[] = $e->full_name . ': ' . $ex->getMessage();
            }
        }
        return ['updated' => $ok, 'errors' => $errors];
    }

    /** Gán nơi khám chữa bệnh ban đầu cho nhiều học sinh cùng lúc. */
    public function bulkHospital(array $ids, string $code, string $name, string $actor): array
    {
        $code = trim($code);
        if (!preg_match('/^[0-9A-Za-z\-]{3,12}$/', $code)) $this->fail('Mã nơi khám chữa bệnh gồm 3 đến 12 ký tự chữ, số hoặc dấu gạch ngang.');
        $n = DB::table('sm_bhyt_enrollments')->whereIn('id', $ids)->update(['hospital_code' => $code, 'hospital_name' => trim($name) ?: null, 'updated_by' => $actor]);
        $this->log('enrollment.hospital', ['detail' => ['count' => $n, 'code' => $code, 'name' => $name]], $actor);
        return ['updated' => $n];
    }

    /** Nhập số định danh + nơi KCB theo danh sách (dán từ Excel): mỗi dòng gồm mã học sinh. */
    public function importInfo(int $cid, array $lines, string $actor): array
    {
        $this->campaign($cid);
        $map = DB::table('sm_bhyt_enrollments as e')->join('sm_students as s', 's.id', '=', 'e.student_id')
            ->where('e.campaign_id', $cid)->get(['e.id', 'e.student_id', 's.code as student_code', 's.full_name'])->keyBy('student_code');
        $ok = 0; $errors = [];
        foreach ($lines as $i => $ln) {
            $n = $i + 1;
            $e = $map[trim((string) ($ln['student_code'] ?? ''))] ?? null;
            if (!$e) { $errors[] = "Dòng $n: không tìm thấy mã học sinh '" . ($ln['student_code'] ?? '') . "'."; continue; }
            $upd = [];
            if (isset($ln['citizen_id']) && trim((string) $ln['citizen_id']) !== '') {
                $cid12 = preg_replace('/\D/', '', (string) $ln['citizen_id']);
                if (!preg_match('/^\d{9,12}$/', $cid12)) { $errors[] = "Dòng $n ({$e->full_name}): số định danh phải gồm 9 đến 12 chữ số."; continue; }
                $upd['citizen_id'] = $cid12;
            }
            if (isset($ln['hospital_code']) && trim((string) $ln['hospital_code']) !== '') {
                if (!preg_match('/^[0-9A-Za-z\-]{3,12}$/', trim($ln['hospital_code']))) { $errors[] = "Dòng $n ({$e->full_name}): mã nơi KCB không hợp lệ."; continue; }
                $upd['hospital_code'] = trim($ln['hospital_code']);
            }
            if (!empty($ln['hospital_name'])) $upd['hospital_name'] = mb_substr(trim($ln['hospital_name']), 0, 120);
            if (!$upd) { $errors[] = "Dòng $n ({$e->full_name}): không có thông tin nào để cập nhật."; continue; }
            DB::table('sm_bhyt_enrollments')->where('id', $e->id)->update($upd + ['updated_by' => $actor]);
            $ok++;
        }
        $this->log('enrollment.import', ['campaign_id' => $cid, 'detail' => ['updated' => $ok, 'errors' => count($errors)]], $actor);
        return ['updated' => $ok, 'errors' => $errors];
    }

    // ------------------------------------------------------------------ thu tiền
    public function searchStudents(int $cid, string $q): array
    {
        $this->campaign($cid);
        $q = trim($q);
        if (mb_strlen($q) < 2) return [];
        $rows = $this->filterRows($this->rows($cid), ['q' => $q, 'participation' => 'school']);
        return $rows->take(12)->map(fn ($r) => [
            'enrollment_id' => $r->id, 'student_id' => $r->student_id, 'student_code' => $r->student_code, 'full_name' => $r->full_name,
            'class_name' => $r->class_name, 'premium' => $r->premium, 'paid' => $r->paid, 'due' => $r->due, 'pay_status' => $r->pay_status,
        ])->all();
    }

    public function listPayments(array $f): array
    {
        $q = DB::table('sm_bhyt_payments as p')->join('sm_students as s', 's.id', '=', 'p.student_id')
            ->leftJoin('sm_bhyt_enrollments as e', 'e.id', '=', 'p.enrollment_id')->leftJoin('sm_classes as c', 'c.id', '=', 'e.class_id')
            ->where('p.campaign_id', (int) ($f['campaign_id'] ?? 0));
        if (!empty($f['status'])) $q->where('p.status', $f['status']);
        if (!empty($f['method'])) $q->where('p.method', $f['method']);
        if (!empty($f['from'])) $q->where('p.paid_at', '>=', $f['from'] . ' 00:00:00');
        if (!empty($f['to'])) $q->where('p.paid_at', '<=', $f['to'] . ' 23:59:59');
        if (!empty($f['q'])) {
            $like = '%' . trim($f['q']) . '%';
            $q->where(fn ($x) => $x->where('s.full_name', 'like', $like)->orWhere('s.code', 'like', $like)->orWhere('p.receipt_code', 'like', $like)->orWhere('p.reference', 'like', $like));
        }
        $sum = (clone $q)->where('p.status', 'confirmed')->sum('p.amount');
        $per = max(5, min(100, (int) ($f['per_page'] ?? 20)));
        $page = max(1, (int) ($f['page'] ?? 1));
        $total = (clone $q)->count();
        $data = $q->orderByDesc('p.id')->forPage($page, $per)->get(['p.*', 's.full_name', 's.code as student_code', 'c.name as class_name']);
        return ['data' => $data, 'total' => $total, 'page' => $page, 'per_page' => $per, 'last_page' => max(1, (int) ceil($total / $per)), 'summary' => ['amount' => (int) $sum]];
    }

    public function collect(array $d, string $actor): array
    {
        return DB::transaction(function () use ($d, $actor) {
            $e = DB::table('sm_bhyt_enrollments')->where('id', $d['enrollment_id'])->lockForUpdate()->first();
            if (!$e) $this->fail('Không tìm thấy hồ sơ BHYT.');
            $c = $this->campaign((int) $e->campaign_id);
            if ($c->status !== 'open') $this->fail('Đợt này chưa mở thu hoặc đã chốt. Hãy mở đợt ở tab "Đợt tham gia".');
            if ($e->participation !== 'school') $this->fail('Học sinh này không tham gia BHYT qua trường.');
            if (!in_array($d['method'], self::METHODS, true)) $this->fail('Phương thức thanh toán không hợp lệ.');

            $row = $this->rows((int) $e->campaign_id)->firstWhere('id', $e->id);
            $amount = (int) $d['amount'];
            if ($row->due <= 0) $this->fail('Học sinh đã đóng đủ BHYT, không cần thu thêm.');
            if ($amount > $row->due) $this->fail('Số tiền vượt quá số còn phải đóng (' . number_format($row->due, 0, ',', '.') . ' ₫).');
            if ($d['method'] === 'bank_transfer' && empty($d['reference'])) $this->fail('Thu chuyển khoản cần nhập mã giao dịch.');

            $prefix = 'PB' . date('ymd') . '-';
            $n = DB::table('sm_bhyt_payments')->where('receipt_code', 'like', $prefix . '%')->count() + 1;
            do {
                $code = $prefix . str_pad((string) $n++, 4, '0', STR_PAD_LEFT);
            } while (DB::table('sm_bhyt_payments')->where('receipt_code', $code)->exists());

            $pid = DB::table('sm_bhyt_payments')->insertGetId([
                'receipt_code' => $code, 'enrollment_id' => $e->id, 'campaign_id' => $e->campaign_id, 'student_id' => $e->student_id,
                'amount' => $amount, 'method' => $d['method'], 'reference' => $d['reference'] ?? null, 'payer_note' => $d['payer_note'] ?? null,
                'status' => 'confirmed', 'paid_at' => now(), 'created_by' => $actor, 'created_at' => now(),
            ]);
            $this->log('payment.create', ['campaign_id' => $e->campaign_id, 'enrollment_id' => $e->id, 'student_id' => $e->student_id, 'detail' => ['receipt' => $code, 'amount' => $amount, 'method' => $d['method']]], $actor);
            return ['id' => $pid, 'receipt_code' => $code, 'due_after' => $row->due - $amount, 'student' => $row->full_name];
        });
    }

    public function cancelPayment(int $id, string $reason, string $actor): array
    {
        return DB::transaction(function () use ($id, $reason, $actor) {
            $p = DB::table('sm_bhyt_payments')->where('id', $id)->lockForUpdate()->first();
            if (!$p) $this->fail('Không tìm thấy phiếu thu.');
            if ($p->status !== 'confirmed') $this->fail('Phiếu thu này đã bị hủy trước đó.');
            $e = DB::table('sm_bhyt_enrollments')->where('id', $p->enrollment_id)->first();
            if ($e && $e->submission_id) $this->fail('Hồ sơ đang nằm trong bảng kê nộp BHXH. Hãy gỡ khỏi bảng kê trước khi hủy phiếu thu.');
            DB::table('sm_bhyt_payments')->where('id', $id)->update([
                'status' => 'cancelled', 'cancelled_at' => now(), 'cancelled_by' => $actor, 'cancel_reason' => $reason,
            ]);
            $this->log('payment.cancel', ['campaign_id' => $p->campaign_id, 'enrollment_id' => $p->enrollment_id, 'student_id' => $p->student_id, 'detail' => ['receipt' => $p->receipt_code, 'amount' => $p->amount, 'reason' => $reason]], $actor);
            $this->notify('BHYT: hủy phiếu thu', "Phiếu {$p->receipt_code} ({$p->amount} ₫) đã bị hủy. Lý do: $reason", $actor, 'high');
            return ['id' => $id];
        });
    }

    // ------------------------------------------------------------------ bảng kê nộp BHXH
    public function eligible(int $cid): array
    {
        $this->campaign($cid);
        $rows = $this->rows($cid);
        $ready = $rows->where('ready', true);
        $complete = $ready->filter(fn ($r) => empty($r->missing));
        $pick = fn ($r) => [
            'id' => $r->id, 'student_code' => $r->student_code, 'full_name' => $r->full_name, 'class_name' => $r->class_name,
            'premium' => $r->premium, 'missing' => $r->missing, 'pay_status' => $r->pay_status,
        ];
        return [
            'ready' => $ready->count(), 'complete' => $complete->count(), 'incomplete' => $ready->count() - $complete->count(),
            'amount_complete' => (int) $complete->sum('premium'), 'amount_all' => (int) $ready->sum('premium'),
            'list' => $ready->take(300)->map($pick)->values(),
        ];
    }

    public function listSubmissions(int $cid): Collection
    {
        return DB::table('sm_bhyt_submissions')->where('campaign_id', $cid)->orderByDesc('id')->get();
    }

    public function showSubmission(int $id): array
    {
        $s = DB::table('sm_bhyt_submissions')->where('id', $id)->first();
        if (!$s) $this->fail('Không tìm thấy bảng kê.');
        $items = $this->rows((int) $s->campaign_id)->where('submission_id', $id)->values();
        return ['submission' => $s, 'items' => $items];
    }

    public function createSubmission(array $d, string $actor): array
    {
        return DB::transaction(function () use ($d, $actor) {
            $cid = (int) $d['campaign_id'];
            $c = $this->campaign($cid);
            $rows = $this->rows($cid)->where('ready', true);
            if (!empty($d['enrollment_ids'])) $rows = $rows->whereIn('id', $d['enrollment_ids']);
            elseif (empty($d['include_incomplete'])) $rows = $rows->filter(fn ($r) => empty($r->missing));
            if (!empty($d['enrollment_ids']) && empty($d['include_incomplete'])) {
                $bad = $rows->filter(fn ($r) => !empty($r->missing))->count();
                if ($bad) $this->fail("Có $bad hồ sơ còn thiếu số định danh hoặc mã nơi khám chữa bệnh. Hãy bổ sung hoặc bật tùy chọn cho phép hồ sơ thiếu thông tin.");
            }
            if ($rows->isEmpty()) $this->fail('Không có hồ sơ nào đủ điều kiện (đã đóng đủ, chưa vào bảng kê, đủ thông tin).');

            $total = (int) $rows->sum('premium');
            $retain = (int) round($total * (float) $this->setting('bhyt_retain_percent', '0') / 100);
            $seq = DB::table('sm_bhyt_submissions')->where('campaign_id', $cid)->count() + 1;
            do {
                $code = 'DS' . $this->yy((int) $c->school_year_id) . '-' . str_pad((string) $seq++, 2, '0', STR_PAD_LEFT);
            } while (DB::table('sm_bhyt_submissions')->where('code', $code)->exists());

            $sid = DB::table('sm_bhyt_submissions')->insertGetId([
                'code' => $code, 'campaign_id' => $cid, 'name' => trim($d['name'] ?? '') ?: ('Danh sách nộp BHXH ' . $code),
                'student_count' => $rows->count(), 'total_amount' => $total, 'retained_amount' => $retain, 'remit_amount' => $total - $retain,
                'status' => 'draft', 'note' => $d['note'] ?? null, 'created_by' => $actor, 'created_at' => now(),
            ]);
            DB::table('sm_bhyt_enrollments')->whereIn('id', $rows->pluck('id')->all())->update(['submission_id' => $sid, 'updated_by' => $actor]);
            $this->log('submission.create', ['campaign_id' => $cid, 'detail' => ['code' => $code, 'count' => $rows->count(), 'total' => $total]], $actor);
            return ['id' => $sid, 'code' => $code, 'count' => $rows->count(), 'total' => $total];
        });
    }

    private function submission(int $id): object
    {
        $s = DB::table('sm_bhyt_submissions')->where('id', $id)->first();
        if (!$s) $this->fail('Không tìm thấy bảng kê.');
        return $s;
    }

    private function recomputeSubmission(int $id): void
    {
        $s = $this->submission($id);
        $row = DB::table('sm_bhyt_enrollments')->where('submission_id', $id)->selectRaw('COUNT(*) n, COALESCE(SUM(premium),0) t')->first();
        $retain = (int) round($row->t * (float) $this->setting('bhyt_retain_percent', '0') / 100);
        DB::table('sm_bhyt_submissions')->where('id', $id)->update([
            'student_count' => (int) $row->n, 'total_amount' => (int) $row->t, 'retained_amount' => $retain, 'remit_amount' => (int) $row->t - $retain,
        ]);
    }

    public function removeFromSubmission(int $id, int $enrollmentId, string $actor): array
    {
        $s = $this->submission($id);
        if ($s->status !== 'draft') $this->fail('Chỉ chỉnh được bảng kê ở trạng thái nháp.');
        $n = DB::table('sm_bhyt_enrollments')->where('id', $enrollmentId)->where('submission_id', $id)->update(['submission_id' => null]);
        if (!$n) $this->fail('Hồ sơ không thuộc bảng kê này.');
        $this->recomputeSubmission($id);
        $this->log('submission.remove', ['campaign_id' => $s->campaign_id, 'enrollment_id' => $enrollmentId, 'detail' => ['code' => $s->code]], $actor);
        return ['id' => $id];
    }

    public function sendSubmission(int $id, ?string $ref, string $actor): array
    {
        return DB::transaction(function () use ($id, $ref, $actor) {
            $s = $this->submission($id);
            if ($s->status !== 'draft') $this->fail('Bảng kê này đã được nộp.');
            if ((int) $s->student_count === 0) $this->fail('Bảng kê chưa có học sinh nào.');
            DB::table('sm_bhyt_submissions')->where('id', $id)->update([
                'status' => 'submitted', 'submitted_at' => now(), 'submitted_by' => $actor, 'bhxh_ref' => $ref ?: $s->bhxh_ref,
            ]);
            DB::table('sm_bhyt_enrollments')->where('submission_id', $id)->update(['card_status' => 'submitted']);
            $this->log('submission.send', ['campaign_id' => $s->campaign_id, 'detail' => ['code' => $s->code, 'count' => $s->student_count, 'remit' => $s->remit_amount]], $actor);
            $this->notify('BHYT: đã nộp danh sách', "Bảng kê {$s->code} ({$s->student_count} học sinh) đã nộp BHXH, số tiền chuyển " . number_format($s->remit_amount, 0, ',', '.') . ' ₫.', $actor);
            return ['id' => $id, 'status' => 'submitted'];
        });
    }

    public function confirmSubmission(int $id, string $ref, string $actor): array
    {
        $s = $this->submission($id);
        if ($s->status !== 'submitted') $this->fail('Chỉ xác nhận được bảng kê đã nộp BHXH.');
        DB::table('sm_bhyt_submissions')->where('id', $id)->update(['status' => 'confirmed', 'confirmed_at' => now(), 'bhxh_ref' => $ref]);
        $this->log('submission.confirm', ['campaign_id' => $s->campaign_id, 'detail' => ['code' => $s->code, 'ref' => $ref]], $actor);
        return ['id' => $id, 'status' => 'confirmed'];
    }

    public function deleteSubmission(int $id, string $actor): array
    {
        $s = $this->submission($id);
        if ($s->status !== 'draft') $this->fail('Chỉ xóa được bảng kê ở trạng thái nháp.');
        DB::transaction(function () use ($id, $s, $actor) {
            DB::table('sm_bhyt_enrollments')->where('submission_id', $id)->update(['submission_id' => null]);
            DB::table('sm_bhyt_submissions')->where('id', $id)->delete();
            $this->log('submission.delete', ['campaign_id' => $s->campaign_id, 'detail' => ['code' => $s->code]], $actor);
        });
        return ['id' => $id];
    }

    // ------------------------------------------------------------------ thẻ BHYT
    public function listCards(array $f): array
    {
        $cid = (int) ($f['campaign_id'] ?? 0);
        $this->campaign($cid);
        $rows = $this->rows($cid)->filter(fn ($r) => $r->participation === 'school' && $r->card_status !== 'none' || $r->participation === 'other');
        $filter = $f['filter'] ?? 'all';
        $rows = match ($filter) {
            'waiting' => $rows->where('card_status', 'submitted'),
            'issued' => $rows->where('card_status', 'issued'),
            'handed' => $rows->where('card_status', 'handed'),
            'expiring' => $rows->where('card_state', 'expiring'),
            'expired' => $rows->where('card_state', 'expired'),
            default => $rows,
        };
        $rows = $this->filterRows($rows->values(), ['q' => $f['q'] ?? '', 'class_id' => $f['class_id'] ?? null]);
        $all = $this->rows($cid);
        $page = $this->pageOf($rows, $f);
        $page['counts'] = [
            'waiting' => $all->where('card_status', 'submitted')->count(), 'issued' => $all->where('card_status', 'issued')->count(),
            'handed' => $all->where('card_status', 'handed')->count(), 'expiring' => $all->where('card_state', 'expiring')->count(),
            'expired' => $all->where('card_state', 'expired')->count(),
        ];
        return $page;
    }

    /** Nhập số thẻ do BHXH cấp: mỗi dòng có enrollment_id hoặc student_code. */
    public function issueCards(int $cid, array $items, string $actor): array
    {
        $c = $this->campaign($cid);
        $byCode = DB::table('sm_bhyt_enrollments as e')->join('sm_students as s', 's.id', '=', 'e.student_id')
            ->where('e.campaign_id', $cid)->get(['e.*', 's.code as student_code', 's.full_name'])->keyBy('student_code');
        $byId = $byCode->keyBy('id');

        $ok = 0; $errors = []; $seen = [];
        foreach ($items as $i => $it) {
            $line = $i + 1;
            $e = !empty($it['enrollment_id']) ? ($byId[(int) $it['enrollment_id']] ?? null) : ($byCode[trim((string) ($it['student_code'] ?? ''))] ?? null);
            if (!$e) { $errors[] = "Dòng $line: không tìm thấy học sinh."; continue; }
            $no = strtoupper(preg_replace('/\s+/', '', (string) ($it['card_no'] ?? '')));
            if (!preg_match(self::CARD_REGEX, $no)) { $errors[] = "Dòng $line ({$e->full_name}): số thẻ phải gồm 2 chữ cái và 13 chữ số."; continue; }
            if ($e->participation !== 'school' || !in_array($e->card_status, ['submitted', 'issued'], true)) {
                $errors[] = "Dòng $line ({$e->full_name}): hồ sơ chưa nằm trong bảng kê đã nộp BHXH."; continue;
            }
            if (isset($seen[$no]) || DB::table('sm_bhyt_enrollments')->where('card_no', $no)->where('id', '<>', $e->id)->exists()) {
                $errors[] = "Dòng $line ({$e->full_name}): số thẻ $no đã được gán cho học sinh khác."; continue;
            }
            $from = $it['card_from'] ?? $c->card_from;
            $to = $it['card_to'] ?? $c->card_to;
            if (!$from || !$to) { $errors[] = "Dòng $line ({$e->full_name}): thiếu thời hạn thẻ (hãy nhập ngày hoặc đặt thời hạn thẻ cho đợt)."; continue; }
            if ($to < $from) { $errors[] = "Dòng $line ({$e->full_name}): hạn thẻ phải sau ngày bắt đầu."; continue; }
            $seen[$no] = true;
            DB::table('sm_bhyt_enrollments')->where('id', $e->id)->update([
                'card_no' => $no, 'card_from' => $from, 'card_to' => $to, 'card_status' => 'issued', 'updated_by' => $actor,
            ]);
            $this->log('card.issue', ['campaign_id' => $cid, 'enrollment_id' => $e->id, 'student_id' => $e->student_id, 'detail' => ['card_no' => $no, 'from' => $from, 'to' => $to]], $actor);
            $ok++;
        }
        if ($ok) $this->notify('BHYT: nhận thẻ từ BHXH', "Đã ghi nhận $ok thẻ BHYT cho đợt {$c->code}.", $actor);
        return ['updated' => $ok, 'errors' => $errors];
    }

    public function handover(array $ids, string $actor): array
    {
        $rows = DB::table('sm_bhyt_enrollments')->whereIn('id', $ids)->where('card_status', 'issued')->get(['id', 'campaign_id', 'student_id']);
        foreach ($rows as $r) {
            DB::table('sm_bhyt_enrollments')->where('id', $r->id)->update(['card_status' => 'handed', 'handed_at' => now(), 'handed_by' => $actor]);
            $this->log('card.handover', ['campaign_id' => $r->campaign_id, 'enrollment_id' => $r->id, 'student_id' => $r->student_id], $actor);
        }
        $skipped = count($ids) - $rows->count();
        return ['handed' => $rows->count(), 'skipped' => $skipped];
    }

    // ------------------------------------------------------------------ nhắc phụ huynh (nối với module Nhắc nợ)
    private function reminderTargets(int $cid, string $target): Collection
    {
        $rows = $this->rows($cid);
        return match ($target) {
            'unpaid' => $rows->filter(fn ($r) => $r->participation === 'school' && in_array($r->pay_status, ['unpaid', 'partial'], true)),
            'pending' => $rows->where('participation', 'pending'),
            'missing' => $rows->filter(fn ($r) => !empty($r->missing)),
            default => collect(),
        };
    }

    public function reminderPreview(int $cid, string $target): array
    {
        $this->campaign($cid);
        $list = $this->reminderTargets($cid, $target);
        return [
            'count' => $list->count(), 'amount' => (int) $list->sum('due'),
            'sample' => $list->take(5)->map(fn ($r) => ['full_name' => $r->full_name, 'class_name' => $r->class_name, 'due' => $r->due])->values(),
        ];
    }

    public function remind(int $cid, string $target, string $subject, string $body, string $actor): array
    {
        $c = $this->campaign($cid);
        $list = $this->reminderTargets($cid, $target)->take(800);
        if ($list->isEmpty()) $this->fail('Không có học sinh nào thuộc nhóm cần nhắc.');
        return DB::transaction(function () use ($c, $cid, $target, $subject, $body, $actor, $list) {
            $name = 'BHYT ' . $c->code . ' – ' . ['unpaid' => 'nhắc đóng tiền', 'pending' => 'nhắc đăng ký', 'missing' => 'nhắc bổ sung thông tin'][$target];
            $bid = DB::table('sm_reminder_batches')->insertGetId([
                'name' => mb_substr($name, 0, 120), 'template_id' => null, 'level' => 1, 'channel' => 'inapp',
                'subject' => mb_substr($subject, 0, 120), 'body' => mb_substr($body, 0, 1500), 'note' => 'Tạo từ module Bảo hiểm y tế',
                'cancelled' => 0, 'created_by' => $actor, 'created_at' => now(),
            ]);
            $rows = [];
            foreach ($list as $r) {
                $vars = ['{ten_hoc_sinh}' => $r->full_name, '{lop}' => (string) $r->class_name, '{so_tien}' => number_format($r->due, 0, ',', '.') . ' ₫', '{ten_dot}' => $c->name];
                $rows[] = [
                    'batch_id' => $bid, 'student_id' => $r->student_id, 'level' => 1, 'channel' => 'inapp',
                    'subject' => mb_substr(strtr($subject, $vars), 0, 120), 'body' => mb_substr(strtr($body, $vars), 0, 1500),
                    'debt_amount' => (int) $r->due, 'overdue_days' => 0, 'status' => 'queued', 'created_by' => $actor, 'created_at' => now(),
                ];
            }
            foreach (array_chunk($rows, 200) as $chunk) DB::table('sm_reminders')->insert($chunk);
            $this->log('reminder.create', ['campaign_id' => $cid, 'detail' => ['target' => $target, 'count' => count($rows), 'batch_id' => $bid]], $actor);
            return ['batch_id' => $bid, 'count' => count($rows)];
        });
    }

    // ------------------------------------------------------------------ nhóm đối tượng
    public function saveGroup(array $d, ?int $id, string $actor): array
    {
        $code = strtoupper(trim($d['code']));
        $dup = DB::table('sm_bhyt_groups')->where('code', $code)->when($id, fn ($q) => $q->where('id', '<>', $id))->exists();
        if ($dup) $this->fail("Mã nhóm $code đã tồn tại.");
        $row = [
            'code' => $code, 'label' => trim($d['label']), 'description' => $d['description'] ?? null,
            'student_pay_percent' => (int) $d['student_pay_percent'], 'proof_docs' => $d['proof_docs'] ?? null,
            'waiver_kind' => ($d['waiver_kind'] ?? null) ?: null, 'sort_order' => (int) ($d['sort_order'] ?? 0),
        ];
        if ($id) {
            DB::table('sm_bhyt_groups')->where('id', $id)->update($row);
            $this->log('group.update', ['detail' => $row], $actor);
            return ['id' => $id];
        }
        $newId = DB::table('sm_bhyt_groups')->insertGetId($row + ['is_active' => 1, 'created_at' => now()]);
        $this->log('group.create', ['detail' => $row], $actor);
        return ['id' => $newId];
    }

    public function toggleGroup(int $id, string $actor): array
    {
        $g = DB::table('sm_bhyt_groups')->where('id', $id)->first();
        if (!$g) $this->fail('Không tìm thấy nhóm đối tượng.');
        $v = $g->is_active ? 0 : 1;
        DB::table('sm_bhyt_groups')->where('id', $id)->update(['is_active' => $v]);
        $this->log('group.toggle', ['detail' => ['code' => $g->code, 'active' => $v]], $actor);
        return ['is_active' => $v];
    }

    // ------------------------------------------------------------------ nhật ký + xuất file
    public function logs(array $f): array
    {
        $q = DB::table('sm_bhyt_logs as l')->leftJoin('sm_students as s', 's.id', '=', 'l.student_id');
        if (!empty($f['campaign_id'])) $q->where(fn ($x) => $x->where('l.campaign_id', (int) $f['campaign_id'])->orWhereNull('l.campaign_id'));
        if (!empty($f['action'])) $q->where('l.action', 'like', $f['action'] . '%');
        if (!empty($f['q'])) {
            $like = '%' . trim($f['q']) . '%';
            $q->where(fn ($x) => $x->where('l.actor', 'like', $like)->orWhere('s.full_name', 'like', $like)->orWhere('s.code', 'like', $like));
        }
        $per = max(10, min(100, (int) ($f['per_page'] ?? 30)));
        $page = max(1, (int) ($f['page'] ?? 1));
        $total = (clone $q)->count();
        $data = $q->orderByDesc('l.id')->forPage($page, $per)->get(['l.id', 'l.action', 'l.actor', 'l.detail', 'l.ip', 'l.created_at', 's.full_name', 's.code as student_code']);
        return ['data' => $data, 'total' => $total, 'page' => $page, 'per_page' => $per, 'last_page' => max(1, (int) ceil($total / $per))];
    }

    private const PART = ['pending' => 'Chưa quyết định', 'school' => 'Đóng qua trường', 'other' => 'Có thẻ nguồn khác', 'declined' => 'Không tham gia'];
    private const PAY = ['na' => '—', 'paid' => 'Đã đóng đủ', 'partial' => 'Đóng một phần', 'unpaid' => 'Chưa đóng', 'exempt' => 'Ngân sách đóng'];
    private const CARD = ['none' => 'Chưa nộp danh sách', 'submitted' => 'Chờ BHXH cấp thẻ', 'issued' => 'Đã có thẻ', 'handed' => 'Đã giao học sinh'];

    /** @return array{0: string[], 1: array<int, array>} */
    public function exportRows(string $what, int $cid, ?int $id = null): array
    {
        $this->campaign($cid);
        if ($what === 'payments') {
            $rows = DB::table('sm_bhyt_payments as p')->join('sm_students as s', 's.id', '=', 'p.student_id')
                ->leftJoin('sm_bhyt_enrollments as e', 'e.id', '=', 'p.enrollment_id')->leftJoin('sm_classes as c', 'c.id', '=', 'e.class_id')
                ->where('p.campaign_id', $cid)->orderBy('p.id')
                ->get(['p.receipt_code', 's.code as sc', 's.full_name', 'c.name as cn', 'p.amount', 'p.method', 'p.reference', 'p.status', 'p.paid_at', 'p.created_by']);
            return [['Số phiếu', 'Mã học sinh', 'Họ tên', 'Lớp', 'Số tiền', 'Phương thức', 'Mã giao dịch', 'Trạng thái', 'Thời gian thu', 'Người thu'],
                $rows->map(fn ($r) => [$r->receipt_code, $r->sc, $r->full_name, $r->cn, $r->amount, $r->method, $r->reference, $r->status === 'confirmed' ? 'Hiệu lực' : 'Đã hủy', $r->paid_at, $r->created_by])->all()];
        }
        if ($what === 'submission') {
            $sub = $this->submission((int) $id);
            $items = $this->rows((int) $sub->campaign_id)->where('submission_id', $sub->id)->values();
            return [['STT', 'Mã học sinh', 'Họ tên', 'Giới tính', 'Ngày sinh', 'Số định danh / CCCD', 'Lớp', 'Mã nơi KCB', 'Nơi KCB ban đầu', 'Số tháng', 'Số tiền'],
                $items->map(fn ($r, $i) => [$i + 1, $r->student_code, $r->full_name, $r->gender, $r->birth_date, "\t" . $r->citizen_id, $r->class_name, $r->hospital_code, $r->hospital_name, $r->months, $r->premium])->all()];
        }
        $rows = $this->rows($cid);
        return [['Mã học sinh', 'Họ tên', 'Lớp', 'Nhóm đối tượng', 'Hình thức tham gia', 'Số tháng', 'Phải đóng', 'Đã đóng', 'Còn thiếu', 'Tình trạng đóng', 'Số định danh', 'Mã KCB', 'Trạng thái thẻ', 'Số thẻ', 'Thẻ từ', 'Thẻ đến', 'Ghi chú'],
            $rows->map(fn ($r) => [$r->student_code, $r->full_name, $r->class_name, $r->group_label, self::PART[$r->participation] ?? $r->participation, $r->months, $r->premium, $r->paid, $r->due,
                self::PAY[$r->pay_status] ?? '', "\t" . $r->citizen_id, $r->hospital_code, self::CARD[$r->card_status] ?? '', $r->card_no, $r->card_from, $r->card_to, $r->note])->all()];
    }
}
