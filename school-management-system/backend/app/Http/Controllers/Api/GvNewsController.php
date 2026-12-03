<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/**
 * Module Tin tức & Sự kiện (cổng Giáo vụ): /api/gv/website/news-hub/*
 * Dữ liệu: sm_news, sm_news_logs, sm_news_revisions, sm_news_registrations, sm_web_settings,
 * liên kết sm_students + sm_classes (đăng ký sự kiện), sm_hr_notices + sm_nt_items (đẩy thông báo sang cổng học sinh và giáo viên).
 * Cần chạy database/sql/2026_12_01_news_module.sql trước.
 *
 * Trạng thái bài viết (suy ra từ cột, không lưu riêng nên website công khai vẫn chạy như cũ):
 *   trash = deleted_at có giá trị | draft = is_published 0 | scheduled = is_published 1 và published_at ở tương lai | published = còn lại.
 */
class GvNewsController extends Controller
{
    private const KINDS = ['news', 'event'];
    private const STATES = ['published', 'scheduled', 'draft', 'trash'];
    private const REG_STATUS = ['registered' => 'Đã đăng ký', 'attended' => 'Đã tham dự', 'cancelled' => 'Đã hủy'];
    private const DEFAULT_CATS = ['Thông báo', 'Tuyển sinh', 'Hoạt động', 'Học tập', 'Sự kiện', 'Khác'];

    // ------------------------------------------------------------ tiện ích
    private function db() { return DB::connection(); }

    private function fail(string $msg, int $code = 422, array $errors = [])
    {
        $b = ['message' => $msg];
        if ($errors) $b['errors'] = $errors;
        return response()->json($b, $code);
    }

    private function ok($data = null, string $msg = 'OK', int $code = 200)
    {
        return response()->json(['message' => $msg, 'data' => $data], $code);
    }

    private function actor(Request $r): string
    {
        $s = $r->attributes->get('sm_staff');
        return mb_substr((string) ($s['name'] ?? $s['username'] ?? 'Giáo vụ'), 0, 80);
    }

    private function now(): string { return now()->format('Y-m-d H:i:s'); }

    /** Biểu thức SQL suy ra trạng thái bài viết. */
    private function stateSql(): string
    {
        $n = $this->now();
        return "CASE WHEN deleted_at IS NOT NULL THEN 'trash' WHEN is_published = 0 THEN 'draft' WHEN published_at > '$n' THEN 'scheduled' ELSE 'published' END";
    }

    private function log(?int $newsId, string $action, Request $r, ?string $title = null, ?string $detail = null): void
    {
        $this->db()->insert('INSERT INTO sm_news_logs (news_id, action, title, detail, actor, created_at) VALUES (?,?,?,?,?,?)', [
            $newsId, $action, $title ? mb_substr($title, 0, 200) : null, $detail ? mb_substr($detail, 0, 255) : null, $this->actor($r), $this->now(),
        ]);
    }

    private function setting(string $k, string $default = ''): string
    {
        $row = $this->db()->selectOne('SELECT v FROM sm_web_settings WHERE k = ?', [$k]);
        return $row ? (string) $row->v : $default;
    }

    private function categories(): array
    {
        $c = json_decode($this->setting('news_categories', ''), true);
        return is_array($c) && $c ? array_values($c) : self::DEFAULT_CATS;
    }

    /** Năm học hiện tại (sm_school_years.is_current = 1). */
    private function yearId(): int
    {
        $y = $this->db()->selectOne('SELECT id FROM sm_school_years WHERE is_current = 1 ORDER BY id DESC LIMIT 1');
        return $y ? (int) $y->id : 0;
    }

    /** Học sinh đang học kèm lớp của năm học hiện tại (liên kết qua sm_enrollments). */
    private function studentSql(): string
    {
        return "SELECT s.id, s.code, s.full_name, c.name class_name FROM sm_students s
                LEFT JOIN sm_enrollments e ON e.student_id = s.id AND e.school_year_id = " . $this->yearId() . "
                LEFT JOIN sm_classes c ON c.id = e.class_id WHERE s.status = 'active'";
    }

    private function like(string $q): string
    {
        return '%' . str_replace(['\\', '%', '_'], ['\\\\', '\\%', '\\_'], $q) . '%';
    }

    /** Chuyển bất kỳ chuỗi (có dấu tiếng Việt, khoảng trắng, ký tự lạ) thành đường dẫn: chữ thường không dấu, nối bằng "-". */
    private function slugBase(string $text): string
    {
        $map = ['a' => 'àáạảãâầấậẩẫăằắặẳẵ', 'e' => 'èéẹẻẽêềếệểễ', 'i' => 'ìíịỉĩ', 'o' => 'òóọỏõôồốộổỗơờớợởỡ', 'u' => 'ùúụủũưừứựửữ', 'y' => 'ỳýỵỷỹ', 'd' => 'đ'];
        $s = mb_strtolower($text, 'UTF-8');
        foreach ($map as $to => $chars) foreach (preg_split('//u', $chars, -1, PREG_SPLIT_NO_EMPTY) as $ch) $s = str_replace($ch, $to, $s);
        $s = preg_replace('/[^a-z0-9]+/', '-', $s) ?? '';
        return trim(substr($s, 0, 120), '-');
    }

    /** Bảo đảm đường dẫn không trùng bài khác: trùng thì tự thêm -2, -3... */
    private function uniqueSlug(string $base, ?int $exceptId = null): string
    {
        $base = $base !== '' ? $base : 'bai-viet';
        $slug = $base; $i = 2;
        while ($this->db()->selectOne('SELECT id FROM sm_news WHERE slug = ?' . ($exceptId ? ' AND id <> ' . (int) $exceptId : ''), [$slug])) $slug = $base . '-' . $i++;
        return $slug;
    }

    private function slugify(string $title, ?int $exceptId = null): string
    {
        return $this->uniqueSlug($this->slugBase($title), $exceptId);
    }

    // ------------------------------------------------------------ tổng quan
    public function overview()
    {
        $n = $this->now();
        $c = $this->db()->selectOne("SELECT
            SUM(deleted_at IS NULL) total,
            SUM(deleted_at IS NULL AND is_published = 1 AND published_at <= '$n') published,
            SUM(deleted_at IS NULL AND is_published = 1 AND published_at > '$n') scheduled,
            SUM(deleted_at IS NULL AND is_published = 0) draft,
            SUM(deleted_at IS NOT NULL) trash,
            SUM(deleted_at IS NULL AND is_featured = 1) featured,
            SUM(deleted_at IS NULL AND kind = 'event') events,
            COALESCE(SUM(CASE WHEN deleted_at IS NULL THEN views END), 0) views
            FROM sm_news");
        $today = date('Y-m-d');
        $upcoming = $this->db()->select("SELECT n.id, n.title, n.event_date, n.event_place, n.reg_open, n.reg_limit,
                (SELECT COUNT(*) FROM sm_news_registrations g WHERE g.news_id = n.id AND g.status <> 'cancelled') regs
            FROM sm_news n WHERE n.deleted_at IS NULL AND n.is_published = 1 AND n.kind = 'event' AND n.event_date >= ?
            ORDER BY n.event_date ASC LIMIT 6", [$today]);
        $month = $this->db()->select("SELECT DATE_FORMAT(published_at, '%Y-%m') m, COUNT(*) posts, COALESCE(SUM(views),0) views
            FROM sm_news WHERE deleted_at IS NULL AND is_published = 1 AND published_at >= ? AND published_at <= '$n'
            GROUP BY m ORDER BY m", [date('Y-m-01', strtotime('-5 months'))]);
        $cats = $this->db()->select("SELECT category, COUNT(*) posts, COALESCE(SUM(views),0) views FROM sm_news WHERE deleted_at IS NULL GROUP BY category ORDER BY posts DESC");
        $top = $this->db()->select("SELECT id, title, category, views, published_at FROM sm_news WHERE deleted_at IS NULL AND is_published = 1 AND published_at <= '$n' ORDER BY views DESC, id DESC LIMIT 5");
        $sched = $this->db()->select("SELECT id, title, published_at FROM sm_news WHERE deleted_at IS NULL AND is_published = 1 AND published_at > '$n' ORDER BY published_at ASC LIMIT 5");
        $drafts = $this->db()->select("SELECT id, title, COALESCE(updated_at, created_at) updated_at FROM sm_news WHERE deleted_at IS NULL AND is_published = 0 ORDER BY COALESCE(updated_at, created_at) DESC LIMIT 5");
        $soon = $this->db()->select("SELECT n.id, n.title, n.event_date, n.reg_open,
                (SELECT COUNT(*) FROM sm_news_registrations g WHERE g.news_id = n.id AND g.status <> 'cancelled') regs
            FROM sm_news n WHERE n.deleted_at IS NULL AND n.is_published = 1 AND n.kind = 'event' AND n.event_date BETWEEN ? AND ? ORDER BY n.event_date", [$today, date('Y-m-d', strtotime('+7 days'))]);
        $logs = $this->db()->select('SELECT id, news_id, action, title, detail, actor, created_at FROM sm_news_logs ORDER BY id DESC LIMIT 8');
        $aud = $this->db()->selectOne("SELECT (SELECT COUNT(*) FROM sm_students WHERE status = 'active') students, (SELECT COUNT(*) FROM sm_teachers) teachers");
        return $this->ok([
            'counts' => array_map('intval', (array) $c), 'upcoming' => $upcoming, 'by_month' => $month, 'by_category' => $cats,
            'top' => $top, 'scheduled' => $sched, 'drafts' => $drafts, 'soon' => $soon, 'logs' => $logs,
            'audience' => ['students' => (int) ($aud->students ?? 0), 'teachers' => (int) ($aud->teachers ?? 0)],
            'categories' => $this->categories(),
        ]);
    }

    // ------------------------------------------------------------ danh sách bài viết
    public function posts(Request $r)
    {
        $st = $this->stateSql();
        $w = ['1=1']; $p = [];
        $state = (string) $r->query('state', '');
        if ($state === 'trash') $w[] = 'deleted_at IS NOT NULL';
        else {
            $w[] = 'deleted_at IS NULL';
            if (in_array($state, ['published', 'scheduled', 'draft'], true)) $w[] = "($st) = '$state'";
        }
        $k = (string) $r->query('kind', '');
        if (in_array($k, self::KINDS, true)) { $w[] = 'kind = ?'; $p[] = $k; }
        $cat = trim((string) $r->query('category', ''));
        if ($cat !== '') { $w[] = 'category = ?'; $p[] = $cat; }
        if ($r->query('featured') === '1') $w[] = 'is_featured = 1';
        $q = trim((string) $r->query('q', ''));
        if ($q !== '') { $w[] = '(title LIKE ? OR summary LIKE ? OR tags LIKE ?)'; $l = $this->like($q); array_push($p, $l, $l, $l); }
        $where = implode(' AND ', $w);
        $order = ['new' => 'published_at DESC, id DESC', 'old' => 'published_at ASC, id ASC', 'views' => 'views DESC, id DESC', 'title' => 'title ASC', 'updated' => 'COALESCE(updated_at, created_at) DESC'][(string) $r->query('sort', 'new')] ?? 'published_at DESC, id DESC';
        $per = min(50, max(5, (int) $r->query('per', (int) $this->setting('news_per_page', '15'))));
        $page = max(1, (int) $r->query('page', 1));
        $total = (int) $this->db()->selectOne("SELECT COUNT(*) n FROM sm_news WHERE $where", $p)->n;
        $rows = $this->db()->select("SELECT id, slug, kind, category, tags, author, title, summary, tone, cover, event_date, event_place, reg_open, reg_limit,
                is_published, is_featured, audience, views, published_at, updated_at, updated_by, deleted_at, notified_at, ($st) state,
                (SELECT COUNT(*) FROM sm_news_registrations g WHERE g.news_id = sm_news.id AND g.status <> 'cancelled') regs
            FROM sm_news WHERE $where ORDER BY $order LIMIT $per OFFSET " . (($page - 1) * $per), $p);
        $tabs = $this->db()->selectOne("SELECT SUM(deleted_at IS NULL) `all`, SUM(($st) = 'published') published, SUM(($st) = 'scheduled') scheduled, SUM(($st) = 'draft') draft, SUM(deleted_at IS NOT NULL) trash FROM sm_news");
        return $this->ok(['items' => $rows, 'total' => $total, 'page' => $page, 'pages' => max(1, (int) ceil($total / $per)), 'per' => $per, 'tabs' => array_map('intval', (array) $tabs), 'categories' => $this->categories()]);
    }

    public function post(int $id)
    {
        $row = $this->db()->selectOne('SELECT *, (' . $this->stateSql() . ') state FROM sm_news WHERE id = ?', [$id]);
        if (!$row) return $this->fail('Không tìm thấy bài viết.', 404);
        $row->regs = (int) $this->db()->selectOne("SELECT COUNT(*) n FROM sm_news_registrations WHERE news_id = ? AND status <> 'cancelled'", [$id])->n;
        return $this->ok($row);
    }

    // ------------------------------------------------------------ kiểm tra dữ liệu
    private function input(Request $r, ?int $exceptId = null): array
    {
        $d = [
            'kind' => (string) $r->input('kind', 'news'),
            'category' => trim((string) $r->input('category', 'Thông báo')),
            'tags' => trim((string) $r->input('tags', '')),
            'author' => trim((string) $r->input('author', '')),
            'title' => trim((string) $r->input('title', '')),
            'slug' => trim((string) $r->input('slug', '')),
            'summary' => trim((string) $r->input('summary', '')),
            'seo_desc' => trim((string) $r->input('seo_desc', '')),
            'body' => trim((string) $r->input('body', '')),
            'tone' => (string) $r->input('tone', 'a'),
            'cover' => trim((string) $r->input('cover', '')),
            'event_date' => trim((string) $r->input('event_date', '')),
            'event_place' => trim((string) $r->input('event_place', '')),
            'reg_open' => $r->boolean('reg_open', false) ? 1 : 0,
            'reg_limit' => $r->input('reg_limit'),
            'is_featured' => $r->boolean('is_featured', false) ? 1 : 0,
            'audience' => (string) $r->input('audience', 'public'),
            'state' => (string) $r->input('state', 'published'),
            'published_at' => trim((string) $r->input('published_at', '')),
        ];
        $e = [];
        // Tự điền những ô còn thiếu từ ô khác để người soạn không bị chặn vì thiếu sót nhỏ
        $one = fn (string $t, int $n) => trim(mb_substr(preg_replace('/\s+/u', ' ', $t) ?? '', 0, $n));
        if (mb_strlen($d['title']) < 5) $d['title'] = $one($d['summary'] !== '' ? $d['summary'] : $d['body'], 120);
        if (mb_strlen($d['summary']) < 10) $d['summary'] = $one($d['body'] !== '' ? $d['body'] : $d['title'], 300);
        if (mb_strlen($d['body']) < 20) $d['body'] = mb_strlen($d['summary']) >= 10 ? $d['summary'] : $d['title'];
        if (mb_strlen($d['title']) > 200) $d['title'] = $one($d['title'], 200);
        if (mb_strlen($d['summary']) > 400) $d['summary'] = $one($d['summary'], 400);
        if (mb_strlen($d['seo_desc']) > 200) $d['seo_desc'] = $one($d['seo_desc'], 200);
        if (mb_strlen($d['author']) > 80) $d['author'] = mb_substr($d['author'], 0, 80);
        if (mb_strlen($d['category']) < 2) $d['category'] = $d['kind'] === 'event' ? 'Sự kiện' : 'Thông báo';
        if (mb_strlen($d['category']) > 40) $d['category'] = mb_substr($d['category'], 0, 40);
        if (!in_array($d['kind'], self::KINDS, true)) $d['kind'] = 'news';
        if (mb_strlen($d['title']) < 5) $e['title'] = 'Hãy nhập tiêu đề hoặc tóm tắt cho bài viết.';
        if ($d['slug'] !== '') $d['slug'] = $this->uniqueSlug($this->slugBase($d['slug']), $exceptId);   // gõ có dấu/khoảng trắng vẫn được, tự chuyển đổi
        if (!in_array($d['tone'], ['a', 'b', 'c', 'd'], true)) $d['tone'] = 'a';
        if (!in_array($d['audience'], ['public', 'internal'], true)) $d['audience'] = 'public';
        if ($d['cover'] !== '' && !preg_match('#^(/[A-Za-z0-9._\-/]+|https?://\S+)$#', $d['cover'])) $e['cover'] = 'Đường dẫn ảnh dạng /images/ten-anh.jpg.';
        // thẻ: tối đa 8 thẻ, mỗi thẻ ≤ 24 ký tự
        $tags = array_values(array_unique(array_filter(array_map(fn ($t) => mb_substr(trim($t), 0, 24), explode(',', $d['tags'])))));
        if (count($tags) > 8) $e['tags'] = 'Tối đa 8 thẻ.';
        $d['tags'] = implode(',', array_slice($tags, 0, 8));
        if ($d['kind'] === 'event') {
            $t = strtotime($d['event_date']);
            if (!$t || date('Y-m-d', $t) !== $d['event_date']) $e['event_date'] = 'Sự kiện cần có ngày diễn ra hợp lệ.';
            if (mb_strlen($d['event_place']) > 120) $e['event_place'] = 'Địa điểm tối đa 120 ký tự.';
            $lim = $d['reg_limit'];
            if ($lim === null || $lim === '') $d['reg_limit'] = null;
            elseif (!is_numeric($lim) || (int) $lim < 1 || (int) $lim > 5000) $e['reg_limit'] = 'Số chỗ từ 1 đến 5000.';
            else $d['reg_limit'] = (int) $lim;
        } else { $d['event_date'] = ''; $d['event_place'] = ''; $d['reg_open'] = 0; $d['reg_limit'] = null; }

        // trạng thái đăng
        if (!in_array($d['state'], ['draft', 'published', 'scheduled'], true)) $d['state'] = 'published';
        $now = time();
        $pt = $d['published_at'] !== '' ? strtotime(str_replace('T', ' ', $d['published_at'])) : $now;
        if (!$pt) { $e['published_at'] = 'Ngày đăng không hợp lệ.'; $pt = $now; }
        if ($d['state'] === 'scheduled' && $pt <= $now) $e['published_at'] = 'Hẹn giờ cần chọn thời điểm ở tương lai.';
        if ($d['state'] === 'published' && $pt > $now) $pt = $now;   // đăng ngay thì lấy giờ hiện tại
        $d['is_published'] = $d['state'] === 'draft' ? 0 : 1;
        $d['published_at'] = date('Y-m-d H:i:s', $pt);
        return [$d, $e];
    }

    public function store(Request $r)
    {
        [$d, $e] = $this->input($r);
        if ($e) return $this->fail('Vui lòng kiểm tra lại các ô được đánh dấu.', 422, $e);
        $author = $d['author'] !== '' ? $d['author'] : $this->setting('news_author_default', $this->actor($r));
        $this->db()->insert('INSERT INTO sm_news (slug, kind, category, tags, author, title, summary, seo_desc, body, tone, cover, event_date, event_place, reg_open, reg_limit, is_published, is_featured, audience, published_at, created_by, created_at, updated_at, updated_by) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)', [
            $d['slug'] !== '' ? $d['slug'] : $this->slugify($d['title']), $d['kind'], $d['category'], $d['tags'] ?: null, $author, $d['title'], $d['summary'], $d['seo_desc'] ?: null, $d['body'], $d['tone'], $d['cover'] ?: null,
            $d['event_date'] ?: null, $d['event_place'] ?: null, $d['reg_open'], $d['reg_limit'], $d['is_published'], $d['is_featured'], $d['audience'], $d['published_at'],
            $this->actor($r), $this->now(), $this->now(), $this->actor($r),
        ]);
        $id = (int) $this->db()->getPdo()->lastInsertId();
        $this->log($id, 'create', $r, $d['title'], $d['state'] === 'draft' ? 'Lưu nháp' : ($d['state'] === 'scheduled' ? 'Hẹn đăng ' . $d['published_at'] : 'Đăng bài'));
        return $this->ok(['id' => $id], $d['state'] === 'draft' ? 'Đã lưu nháp.' : ($d['state'] === 'scheduled' ? 'Đã hẹn giờ đăng bài.' : 'Đã đăng bài.'), 201);
    }

    public function update(Request $r, int $id)
    {
        $old = $this->db()->selectOne('SELECT * FROM sm_news WHERE id = ?', [$id]);
        if (!$old) return $this->fail('Không tìm thấy bài viết.', 404);
        [$d, $e] = $this->input($r, $id);
        if ($e) return $this->fail('Vui lòng kiểm tra lại các ô được đánh dấu.', 422, $e);
        if ($old->title !== $d['title'] || $old->summary !== $d['summary'] || $old->body !== $d['body']) {
            $this->db()->insert('INSERT INTO sm_news_revisions (news_id, title, summary, body, actor, created_at) VALUES (?,?,?,?,?,?)', [$id, $old->title, $old->summary, $old->body, $this->actor($r), $this->now()]);
            $this->db()->delete('DELETE FROM sm_news_revisions WHERE news_id = ? AND id NOT IN (SELECT id FROM (SELECT id FROM sm_news_revisions WHERE news_id = ? ORDER BY id DESC LIMIT 20) t)', [$id, $id]);
        }
        $this->db()->update('UPDATE sm_news SET slug=?, kind=?, category=?, tags=?, author=?, title=?, summary=?, seo_desc=?, body=?, tone=?, cover=?, event_date=?, event_place=?, reg_open=?, reg_limit=?, is_published=?, is_featured=?, audience=?, published_at=?, updated_at=?, updated_by=? WHERE id=?', [
            $d['slug'] !== '' ? $d['slug'] : $old->slug, $d['kind'], $d['category'], $d['tags'] ?: null, $d['author'] !== '' ? $d['author'] : $old->author, $d['title'], $d['summary'], $d['seo_desc'] ?: null, $d['body'], $d['tone'], $d['cover'] ?: null,
            $d['event_date'] ?: null, $d['event_place'] ?: null, $d['reg_open'], $d['reg_limit'], $d['is_published'], $d['is_featured'], $d['audience'], $d['published_at'], $this->now(), $this->actor($r), $id,
        ]);
        $this->log($id, 'update', $r, $d['title'], 'Chỉnh sửa bài viết');
        return $this->ok(['id' => $id], 'Đã lưu bài viết.');
    }

    // ------------------------------------------------------------ thao tác nhanh
    /** Đổi trạng thái: publish | draft | schedule (kèm published_at). */
    public function setState(Request $r, int $id)
    {
        $row = $this->db()->selectOne('SELECT id, title FROM sm_news WHERE id = ? AND deleted_at IS NULL', [$id]);
        if (!$row) return $this->fail('Không tìm thấy bài viết.', 404);
        $to = (string) $r->input('to', '');
        if ($to === 'draft') {
            $this->db()->update('UPDATE sm_news SET is_published = 0, updated_at = ?, updated_by = ? WHERE id = ?', [$this->now(), $this->actor($r), $id]);
            $this->log($id, 'unpublish', $r, $row->title, 'Chuyển về nháp (ẩn khỏi website)');
            return $this->ok(null, 'Đã ẩn bài khỏi website.');
        }
        if ($to === 'publish') {
            $this->db()->update('UPDATE sm_news SET is_published = 1, published_at = ?, updated_at = ?, updated_by = ? WHERE id = ?', [$this->now(), $this->now(), $this->actor($r), $id]);
            $this->log($id, 'publish', $r, $row->title, 'Đăng ngay');
            return $this->ok(null, 'Đã đăng bài.');
        }
        if ($to === 'schedule') {
            $t = strtotime(str_replace('T', ' ', (string) $r->input('published_at', '')));
            if (!$t || $t <= time()) return $this->fail('Hẹn giờ cần chọn thời điểm ở tương lai.', 422, ['published_at' => 'Chọn thời điểm ở tương lai.']);
            $at = date('Y-m-d H:i:s', $t);
            $this->db()->update('UPDATE sm_news SET is_published = 1, published_at = ?, updated_at = ?, updated_by = ? WHERE id = ?', [$at, $this->now(), $this->actor($r), $id]);
            $this->log($id, 'schedule', $r, $row->title, 'Hẹn đăng lúc ' . $at);
            return $this->ok(null, 'Đã hẹn giờ đăng bài.');
        }
        return $this->fail('Thao tác không hợp lệ.');
    }

    public function feature(Request $r, int $id)
    {
        $row = $this->db()->selectOne('SELECT id, title, is_featured FROM sm_news WHERE id = ? AND deleted_at IS NULL', [$id]);
        if (!$row) return $this->fail('Không tìm thấy bài viết.', 404);
        $v = $row->is_featured ? 0 : 1;
        $this->db()->update('UPDATE sm_news SET is_featured = ?, updated_at = ?, updated_by = ? WHERE id = ?', [$v, $this->now(), $this->actor($r), $id]);
        $this->log($id, $v ? 'feature' : 'unfeature', $r, $row->title);
        return $this->ok(['is_featured' => $v], $v ? 'Đã đặt làm tin nổi bật.' : 'Đã bỏ nổi bật.');
    }

    public function duplicate(Request $r, int $id)
    {
        $o = $this->db()->selectOne('SELECT * FROM sm_news WHERE id = ?', [$id]);
        if (!$o) return $this->fail('Không tìm thấy bài viết.', 404);
        $title = mb_substr('Bản sao: ' . $o->title, 0, 200);
        $this->db()->insert('INSERT INTO sm_news (slug, kind, category, tags, author, title, summary, seo_desc, body, tone, cover, event_date, event_place, reg_open, reg_limit, is_published, is_featured, audience, published_at, created_by, created_at, updated_at, updated_by) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,0,0,?,?,?,?,?,?)', [
            $this->slugify($title), $o->kind, $o->category, $o->tags, $o->author, $title, $o->summary, $o->seo_desc, $o->body, $o->tone, $o->cover, $o->event_date, $o->event_place, 0, $o->reg_limit,
            $o->audience, $this->now(), $this->actor($r), $this->now(), $this->now(), $this->actor($r),
        ]);
        $nid = (int) $this->db()->getPdo()->lastInsertId();
        $this->log($nid, 'duplicate', $r, $title, 'Nhân bản từ bài #' . $id);
        return $this->ok(['id' => $nid], 'Đã tạo bản sao ở dạng nháp.', 201);
    }

    /** Chuyển vào thùng rác (xóa mềm). */
    public function trash(Request $r, int $id)
    {
        $row = $this->db()->selectOne('SELECT id, title FROM sm_news WHERE id = ? AND deleted_at IS NULL', [$id]);
        if (!$row) return $this->fail('Không tìm thấy bài viết.', 404);
        $this->db()->update('UPDATE sm_news SET deleted_at = ?, is_featured = 0 WHERE id = ?', [$this->now(), $id]);
        $this->log($id, 'trash', $r, $row->title, 'Chuyển vào thùng rác');
        return $this->ok(null, 'Đã chuyển vào thùng rác.');
    }

    public function restore(Request $r, int $id)
    {
        $row = $this->db()->selectOne('SELECT id, title FROM sm_news WHERE id = ? AND deleted_at IS NOT NULL', [$id]);
        if (!$row) return $this->fail('Không tìm thấy bài trong thùng rác.', 404);
        $this->db()->update('UPDATE sm_news SET deleted_at = NULL, is_published = 0, updated_at = ? WHERE id = ?', [$this->now(), $id]);
        $this->log($id, 'restore', $r, $row->title, 'Khôi phục (ở dạng nháp)');
        return $this->ok(null, 'Đã khôi phục bài viết (dạng nháp).');
    }

    /** Xóa vĩnh viễn: chỉ áp dụng với bài đã nằm trong thùng rác. */
    public function purge(Request $r, int $id)
    {
        $row = $this->db()->selectOne('SELECT id, title FROM sm_news WHERE id = ? AND deleted_at IS NOT NULL', [$id]);
        if (!$row) return $this->fail('Chỉ xóa vĩnh viễn được bài đang ở thùng rác.', 404);
        $this->db()->delete('DELETE FROM sm_news WHERE id = ?', [$id]);
        $this->log(null, 'purge', $r, $row->title, 'Xóa vĩnh viễn bài #' . $id);
        return $this->ok(null, 'Đã xóa vĩnh viễn.');
    }

    /** Thao tác hàng loạt: publish | draft | feature | unfeature | trash | restore | purge. */
    public function bulk(Request $r)
    {
        $ids = array_values(array_unique(array_filter(array_map('intval', (array) $r->input('ids', [])))));
        $act = (string) $r->input('action', '');
        if (!$ids) return $this->fail('Chưa chọn bài viết nào.');
        if (count($ids) > 100) return $this->fail('Mỗi lần tối đa 100 bài.');
        $in = implode(',', array_fill(0, count($ids), '?'));
        $now = $this->now(); $who = $this->actor($r);
        $n = match ($act) {
            'publish'   => $this->db()->update("UPDATE sm_news SET is_published = 1, published_at = IF(published_at > ?, published_at, ?), updated_at = ?, updated_by = ? WHERE deleted_at IS NULL AND is_published = 0 AND id IN ($in)", array_merge([$now, $now, $now, $who], $ids)),
            'draft'     => $this->db()->update("UPDATE sm_news SET is_published = 0, updated_at = ?, updated_by = ? WHERE deleted_at IS NULL AND id IN ($in)", array_merge([$now, $who], $ids)),
            'feature'   => $this->db()->update("UPDATE sm_news SET is_featured = 1 WHERE deleted_at IS NULL AND id IN ($in)", $ids),
            'unfeature' => $this->db()->update("UPDATE sm_news SET is_featured = 0 WHERE id IN ($in)", $ids),
            'trash'     => $this->db()->update("UPDATE sm_news SET deleted_at = ?, is_featured = 0 WHERE deleted_at IS NULL AND id IN ($in)", array_merge([$now], $ids)),
            'restore'   => $this->db()->update("UPDATE sm_news SET deleted_at = NULL, is_published = 0, updated_at = ? WHERE deleted_at IS NOT NULL AND id IN ($in)", array_merge([$now], $ids)),
            'purge'     => $this->db()->delete("DELETE FROM sm_news WHERE deleted_at IS NOT NULL AND id IN ($in)", $ids),
            default     => -1,
        };
        if ($n === -1) return $this->fail('Thao tác không hợp lệ.');
        $this->log(null, 'bulk_' . $act, $r, null, "$n bài trong " . count($ids) . ' bài đã chọn');
        return $this->ok(['affected' => $n], "Đã áp dụng cho $n bài.");
    }

    // ------------------------------------------------------------ lịch sử phiên bản
    public function revisions(int $id)
    {
        $rows = $this->db()->select('SELECT id, title, summary, body, actor, created_at FROM sm_news_revisions WHERE news_id = ? ORDER BY id DESC LIMIT 20', [$id]);
        return $this->ok(['items' => $rows]);
    }

    public function revisionRestore(Request $r, int $id, int $rid)
    {
        $rev = $this->db()->selectOne('SELECT * FROM sm_news_revisions WHERE id = ? AND news_id = ?', [$rid, $id]);
        $cur = $this->db()->selectOne('SELECT title, summary, body FROM sm_news WHERE id = ?', [$id]);
        if (!$rev || !$cur) return $this->fail('Không tìm thấy phiên bản.', 404);
        $this->db()->insert('INSERT INTO sm_news_revisions (news_id, title, summary, body, actor, created_at) VALUES (?,?,?,?,?,?)', [$id, $cur->title, $cur->summary, $cur->body, $this->actor($r), $this->now()]);
        $this->db()->update('UPDATE sm_news SET title = ?, summary = ?, body = ?, updated_at = ?, updated_by = ? WHERE id = ?', [$rev->title, $rev->summary, $rev->body, $this->now(), $this->actor($r), $id]);
        $this->log($id, 'revert', $r, $rev->title, 'Khôi phục phiên bản ' . $rev->created_at);
        return $this->ok(null, 'Đã khôi phục phiên bản cũ.');
    }

    // ------------------------------------------------------------ đẩy thông báo vào cổng học sinh / giáo viên
    /**
     * Gửi thông báo về bài viết:
     *  - Học sinh: tạo thông báo lớp trong sm_hr_notices (+ người nhận sm_hr_notice_recipients) → hiện ở /student/notifications.
     *    class_id để trống = mọi lớp của năm học hiện tại; có class_id = chỉ lớp đó.
     *  - Giáo viên: tạo 1 dòng sm_nt_items (audience 'all') → hiện ở Hộp thư /teacher/notifications.
     * Chỉ chọn "Giáo viên" thì không đụng tới phía học sinh, và ngược lại.
     */
    public function notify(Request $r, int $id)
    {
        $row = $this->db()->selectOne('SELECT id, slug, title, summary, kind, event_date, event_place FROM sm_news WHERE id = ? AND deleted_at IS NULL', [$id]);
        if (!$row) return $this->fail('Không tìm thấy bài viết.', 404);
        $aud = (string) $r->input('audience', 'student');
        if (!in_array($aud, ['student', 'teacher', 'all'], true)) return $this->fail('Đối tượng nhận không hợp lệ.');
        $urgent = $r->boolean('urgent', false);
        $classId = (int) $r->input('class_id', 0);
        $isEv = $row->kind === 'event';
        $extra = $isEv && $row->event_date ? "\nThời gian: " . date('d/m/Y', strtotime($row->event_date)) . ($row->event_place ? ' · ' . $row->event_place : '') : '';
        $body = $row->summary . $extra . "\nXem chi tiết trên website trường: /tin-tuc/" . $row->slug;
        $title = ($isEv ? 'Nhà trường – Sự kiện: ' : 'Nhà trường – Tin mới: ') . $row->title;
        $now = $this->now(); $yid = $this->yearId();
        $pdo = $this->db()->getPdo();
        $sentStudents = 0; $sentClasses = 0; $sentTeachers = false;

        $pdo->beginTransaction();
        try {
            if (in_array($aud, ['student', 'all'], true)) {
                $q = 'SELECT c.id, c.homeroom_teacher_id FROM sm_classes c WHERE c.status = \'active\' AND c.school_year_id = ?';
                $args = [$yid];
                if ($classId) { $q .= ' AND c.id = ?'; $args[] = $classId; }
                $classes = $this->db()->select($q, $args);
                if (!$classes && $aud === 'student') { $pdo->rollBack(); return $this->fail('Không tìm thấy lớp để gửi.', 404); }
                foreach ($classes as $c) {
                    if (!$c->homeroom_teacher_id) continue; // sm_hr_notices bắt buộc có giáo viên chủ nhiệm
                    $sids = array_column($this->db()->select("SELECT e.student_id FROM sm_enrollments e JOIN sm_students s ON s.id = e.student_id AND s.status = 'active' WHERE e.class_id = ? AND e.school_year_id = ?", [$c->id, $yid]), 'student_id');
                    if (!$sids) continue;
                    $this->db()->insert('INSERT INTO sm_hr_notices (school_year_id, class_id, teacher_id, title, body, category, priority, audience, require_ack, status, pinned, archived, sent_at, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,0,?,0,0,?,?,?)', [
                        $yid, $c->id, $c->homeroom_teacher_id, mb_substr($title, 0, 160), $body, $isEv ? 'event' : 'general', $urgent ? 'important' : 'normal', 'class', 'sent', $now, $now, $now,
                    ]);
                    $nid = (int) $pdo->lastInsertId();
                    foreach (array_chunk($sids, 200) as $chunk) {
                        $ph = implode(',', array_fill(0, count($chunk), '(?,?,?)'));
                        $vals = [];
                        foreach ($chunk as $sid) array_push($vals, $nid, $sid, $now);
                        $this->db()->insert("INSERT INTO sm_hr_notice_recipients (notice_id, student_id, created_at) VALUES $ph", $vals);
                    }
                    $sentStudents += count($sids); $sentClasses++;
                }
                if ($aud === 'student' && $sentStudents === 0) { $pdo->rollBack(); return $this->fail('Lớp chưa có học sinh hoặc chưa có giáo viên chủ nhiệm nên không gửi được.'); }
            }
            if (in_array($aud, ['teacher', 'all'], true)) {
                $this->db()->insert('INSERT INTO sm_nt_items (kind, priority, title, body, link, audience, sender_id, sender_name, sender_role, pinned, status, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,0,?,?,?)', [
                    $isEv ? 'event' : 'announcement', $urgent ? 'high' : 'normal', mb_substr($title, 0, 200), $body, null, 'all',
                    (int) ($r->attributes->get('sm_staff')['id'] ?? 0) ?: null, 'Phòng Giáo vụ', 'academic', 'active', $now, $now,
                ]);
                $sentTeachers = true;
            }
            $this->db()->update('UPDATE sm_news SET notified_at = ? WHERE id = ?', [$now, $id]);
            $pdo->commit();
        } catch (\Throwable $e) {
            if ($pdo->inTransaction()) $pdo->rollBack();
            return $this->fail('Không gửi được thông báo: ' . $e->getMessage(), 500);
        }
        $parts = [];
        if ($sentStudents) $parts[] = "$sentStudents học sinh ($sentClasses lớp)";
        if ($sentTeachers) $parts[] = 'toàn bộ giáo viên';
        $this->log($id, 'notify', $r, $row->title, 'Gửi thông báo tới ' . implode(' và ', $parts));
        return $this->ok(['students' => $sentStudents, 'classes' => $sentClasses, 'teachers' => $sentTeachers], 'Đã gửi thông báo tới ' . implode(' và ', $parts) . '.');
    }

    // ------------------------------------------------------------ lịch sự kiện
    public function calendar(Request $r)
    {
        $m = (string) $r->query('month', date('Y-m'));
        if (!preg_match('/^\d{4}-\d{2}$/', $m)) $m = date('Y-m');
        $from = $m . '-01'; $to = date('Y-m-t', strtotime($from));
        $rows = $this->db()->select("SELECT n.id, n.title, n.category, n.event_date, n.event_place, n.reg_open, n.reg_limit, n.is_published, (" . $this->stateSql() . ") state,
                (SELECT COUNT(*) FROM sm_news_registrations g WHERE g.news_id = n.id AND g.status <> 'cancelled') regs
            FROM sm_news n WHERE n.deleted_at IS NULL AND n.kind = 'event' AND n.event_date BETWEEN ? AND ? ORDER BY n.event_date, n.id", [$from, $to]);
        return $this->ok(['month' => $m, 'items' => $rows]);
    }

    // ------------------------------------------------------------ đăng ký tham gia sự kiện
    private function eventOr404(int $id)
    {
        return $this->db()->selectOne("SELECT id, title, reg_limit, reg_open, event_date FROM sm_news WHERE id = ? AND kind = 'event' AND deleted_at IS NULL", [$id]);
    }

    private function activeRegs(int $id): int
    {
        return (int) $this->db()->selectOne("SELECT COUNT(*) n FROM sm_news_registrations WHERE news_id = ? AND status <> 'cancelled'", [$id])->n;
    }

    public function regs(Request $r, int $id)
    {
        $ev = $this->eventOr404($id);
        if (!$ev) return $this->fail('Không tìm thấy sự kiện.', 404);
        $w = ['news_id = ?']; $p = [$id];
        $s = (string) $r->query('status', '');
        if (isset(self::REG_STATUS[$s])) { $w[] = 'status = ?'; $p[] = $s; }
        $q = trim((string) $r->query('q', ''));
        if ($q !== '') { $w[] = '(full_name LIKE ? OR student_code LIKE ? OR class_name LIKE ?)'; $l = $this->like($q); array_push($p, $l, $l, $l); }
        $rows = $this->db()->select('SELECT id, student_code, full_name, class_name, status, note, created_by, created_at FROM sm_news_registrations WHERE ' . implode(' AND ', $w) . ' ORDER BY class_name, full_name LIMIT 1000', $p);
        $cnt = $this->db()->selectOne("SELECT COUNT(*) total, SUM(status = 'registered') registered, SUM(status = 'attended') attended, SUM(status = 'cancelled') cancelled FROM sm_news_registrations WHERE news_id = ?", [$id]);
        $byClass = $this->db()->select("SELECT COALESCE(class_name, '—') class_name, COUNT(*) n FROM sm_news_registrations WHERE news_id = ? AND status <> 'cancelled' GROUP BY class_name ORDER BY n DESC LIMIT 12", [$id]);
        return $this->ok(['event' => $ev, 'items' => $rows, 'counts' => array_map('intval', (array) $cnt), 'by_class' => $byClass, 'statuses' => self::REG_STATUS]);
    }

    /** Thêm một học sinh (student_code) hoặc cả lớp (class_id) vào danh sách tham gia. */
    public function regAdd(Request $r, int $id)
    {
        $ev = $this->eventOr404($id);
        if (!$ev) return $this->fail('Không tìm thấy sự kiện.', 404);
        $students = [];
        if ($r->filled('class_id')) {
            $students = $this->db()->select($this->studentSql() . ' AND e.class_id = ? ORDER BY s.full_name', [(int) $r->input('class_id')]);
            if (!$students) return $this->fail('Lớp này chưa có học sinh.');
        } else {
            $code = trim((string) $r->input('student_code', ''));
            if ($code === '') return $this->fail('Nhập mã học sinh hoặc chọn lớp.', 422, ['student_code' => 'Nhập mã học sinh.']);
            $s = $this->db()->selectOne($this->studentSql() . ' AND s.code = ?', [$code]);
            if (!$s) return $this->fail('Không tìm thấy học sinh có mã này.', 404, ['student_code' => 'Không có học sinh mã ' . $code]);
            $students = [$s];
        }
        $left = $ev->reg_limit ? max(0, (int) $ev->reg_limit - $this->activeRegs($id)) : PHP_INT_MAX;
        $added = 0; $dup = 0; $full = 0;
        foreach ($students as $s) {
            if ($this->db()->selectOne('SELECT id FROM sm_news_registrations WHERE news_id = ? AND student_code = ?', [$id, $s->code])) { $dup++; continue; }
            if ($left <= 0) { $full++; continue; }
            $this->db()->insert('INSERT INTO sm_news_registrations (news_id, student_id, student_code, full_name, class_name, status, note, created_by, created_at) VALUES (?,?,?,?,?,?,?,?,?)',
                [$id, $s->id, $s->code, $s->full_name, $s->class_name, 'registered', mb_substr(trim((string) $r->input('note', '')), 0, 200) ?: null, $this->actor($r), $this->now()]);
            $added++; $left--;
        }
        if (!$added && $full) return $this->fail('Sự kiện đã hết chỗ.');
        if (!$added && $dup) return $this->fail('Học sinh đã có trong danh sách.');
        $this->log($id, 'reg_add', $r, $ev->title, "Thêm $added học sinh" . ($dup ? ", bỏ qua $dup đã có" : '') . ($full ? ", $full không đủ chỗ" : ''));
        return $this->ok(['added' => $added, 'duplicated' => $dup, 'full' => $full], "Đã thêm $added học sinh" . ($dup ? " ($dup đã có trong danh sách)" : '') . ($full ? " ($full không đủ chỗ)" : '') . '.');
    }

    public function regUpdate(Request $r, int $id, int $rid)
    {
        $st = (string) $r->input('status', '');
        if (!isset(self::REG_STATUS[$st])) return $this->fail('Trạng thái không hợp lệ.');
        $reg = $this->db()->selectOne('SELECT id, full_name FROM sm_news_registrations WHERE id = ? AND news_id = ?', [$rid, $id]);
        if (!$reg) return $this->fail('Không tìm thấy đăng ký.', 404);
        $this->db()->update('UPDATE sm_news_registrations SET status = ? WHERE id = ?', [$st, $rid]);
        return $this->ok(null, 'Đã cập nhật: ' . $reg->full_name . ' · ' . self::REG_STATUS[$st]);
    }

    /** Điểm danh hàng loạt: đánh dấu "đã tham dự" cho các đăng ký được chọn. */
    public function regBulk(Request $r, int $id)
    {
        $ids = array_values(array_unique(array_filter(array_map('intval', (array) $r->input('ids', [])))));
        $st = (string) $r->input('status', '');
        if (!$ids || !isset(self::REG_STATUS[$st])) return $this->fail('Dữ liệu không hợp lệ.');
        $in = implode(',', array_fill(0, count($ids), '?'));
        $n = $this->db()->update("UPDATE sm_news_registrations SET status = ? WHERE news_id = ? AND id IN ($in)", array_merge([$st, $id], $ids));
        return $this->ok(['affected' => $n], "Đã cập nhật $n học sinh.");
    }

    public function regDelete(Request $r, int $id, int $rid)
    {
        $n = $this->db()->delete('DELETE FROM sm_news_registrations WHERE id = ? AND news_id = ?', [$rid, $id]);
        return $n ? $this->ok(null, 'Đã xóa khỏi danh sách.') : $this->fail('Không tìm thấy đăng ký.', 404);
    }

    /** Dữ liệu cho ô chọn: lớp học đang hoạt động + tìm học sinh theo mã/tên. */
    public function lookup(Request $r)
    {
        $q = trim((string) $r->query('q', ''));
        $classes = $this->db()->select("SELECT c.id, c.name, c.grade, (SELECT COUNT(*) FROM sm_enrollments e JOIN sm_students s ON s.id = e.student_id AND s.status = 'active' WHERE e.class_id = c.id) students FROM sm_classes c WHERE c.status = 'active' AND c.school_year_id = ? ORDER BY c.grade, c.name", [$this->yearId()]);
        $students = [];
        if (mb_strlen($q) >= 2) {
            $l = $this->like($q);
            $students = $this->db()->select($this->studentSql() . ' AND (s.code LIKE ? OR s.full_name LIKE ?) ORDER BY s.full_name LIMIT 8', [$l, $l]);
        }
        return $this->ok(['classes' => $classes, 'students' => $students]);
    }

    // ------------------------------------------------------------ nhật ký
    public function logs(Request $r)
    {
        $w = ['1=1']; $p = [];
        $a = trim((string) $r->query('action', ''));
        if ($a !== '') { $w[] = 'action = ?'; $p[] = $a; }
        $q = trim((string) $r->query('q', ''));
        if ($q !== '') { $w[] = '(title LIKE ? OR actor LIKE ? OR detail LIKE ?)'; $l = $this->like($q); array_push($p, $l, $l, $l); }
        $where = implode(' AND ', $w);
        $per = 20; $page = max(1, (int) $r->query('page', 1));
        $total = (int) $this->db()->selectOne("SELECT COUNT(*) n FROM sm_news_logs WHERE $where", $p)->n;
        $rows = $this->db()->select("SELECT id, news_id, action, title, detail, actor, created_at FROM sm_news_logs WHERE $where ORDER BY id DESC LIMIT $per OFFSET " . (($page - 1) * $per), $p);
        $acts = array_column($this->db()->select('SELECT DISTINCT action FROM sm_news_logs ORDER BY action'), 'action');
        return $this->ok(['items' => $rows, 'total' => $total, 'page' => $page, 'pages' => max(1, (int) ceil($total / $per)), 'actions' => $acts]);
    }

    // ------------------------------------------------------------ cài đặt
    public function settings()
    {
        return $this->ok([
            'categories' => $this->categories(),
            'author_default' => $this->setting('news_author_default', ''),
            'notify_default' => $this->setting('news_notify_default', '0') === '1',
            'per_page' => (int) $this->setting('news_per_page', '15'),
        ]);
    }

    public function settingsUpdate(Request $r)
    {
        $cats = array_values(array_unique(array_filter(array_map(fn ($c) => trim((string) $c), (array) $r->input('categories', [])))));
        $e = [];
        if (count($cats) < 2 || count($cats) > 12) $e['categories'] = 'Cần từ 2 đến 12 chuyên mục.';
        foreach ($cats as $c) if (mb_strlen($c) < 2 || mb_strlen($c) > 40) { $e['categories'] = 'Tên chuyên mục từ 2 đến 40 ký tự.'; break; }
        $json = json_encode($cats, JSON_UNESCAPED_UNICODE);
        if (!$e && mb_strlen($json) > 500) $e['categories'] = 'Danh sách chuyên mục quá dài, hãy rút ngắn tên.';
        $author = trim((string) $r->input('author_default', ''));
        if (mb_strlen($author) > 80) $e['author_default'] = 'Tối đa 80 ký tự.';
        $per = (int) $r->input('per_page', 15);
        if ($per < 5 || $per > 50) $e['per_page'] = 'Từ 5 đến 50 bài mỗi trang.';
        if ($e) return $this->fail('Vui lòng kiểm tra lại các ô được đánh dấu.', 422, $e);
        $put = fn (string $k, string $v) => $this->db()->statement('INSERT INTO sm_web_settings (k, v) VALUES (?, ?) ON DUPLICATE KEY UPDATE v = VALUES(v)', [$k, $v]);
        $put('news_categories', $json);
        $put('news_author_default', $author);
        $put('news_notify_default', $r->boolean('notify_default', false) ? '1' : '0');
        $put('news_per_page', (string) $per);
        $this->log(null, 'settings', $r, null, 'Cập nhật cài đặt Tin tức & Sự kiện');
        return $this->ok(null, 'Đã lưu cài đặt.');
    }
}
