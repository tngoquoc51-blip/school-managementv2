-- =====================================================================
-- Cầu giao nhận thông báo Giáo vụ → cổng học sinh / giáo viên / GVCN
-- Chạy trong HeidiSQL (database school_db) – chạy lại nhiều lần vẫn an toàn.
-- =====================================================================
SET NAMES utf8mb4;

-- 1 dòng cho mỗi thông báo (sm_nt_notices) đã được giao tới các cổng
CREATE TABLE IF NOT EXISTS `sm_av_notice_delivery` (
                                                       `id` bigint unsigned NOT NULL AUTO_INCREMENT,
                                                       `notice_id` bigint unsigned NOT NULL COMMENT 'sm_nt_notices.id',
                                                       `students` int unsigned NOT NULL DEFAULT 0 COMMENT 'số học sinh đã nhận (cổng học sinh)',
                                                       `teachers` int unsigned NOT NULL DEFAULT 0 COMMENT 'số giáo viên đã nhận (cổng giáo viên)',
                                                       `nt_item_id` int unsigned DEFAULT NULL COMMENT 'sm_nt_items.id – hộp thư cổng giáo viên',
                                                       `notif_id` bigint unsigned DEFAULT NULL COMMENT 'sm_notifications.id – hộp thư GVCN / cán bộ',
                                                       `archived` tinyint(1) NOT NULL DEFAULT 0,
    `last_reminded_at` datetime DEFAULT NULL,
    `delivered_at` datetime NOT NULL,
    PRIMARY KEY (`id`),
    UNIQUE KEY `uq_av_delivery_notice` (`notice_id`)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Thông báo Giáo vụ → các thông báo từng lớp trong cổng học sinh (sm_hr_notices)
CREATE TABLE IF NOT EXISTS `sm_av_notice_hr_map` (
                                                     `id` bigint unsigned NOT NULL AUTO_INCREMENT,
                                                     `notice_id` bigint unsigned NOT NULL COMMENT 'sm_nt_notices.id',
                                                     `hr_notice_id` bigint unsigned NOT NULL COMMENT 'sm_hr_notices.id',
                                                     PRIMARY KEY (`id`),
    UNIQUE KEY `uq_av_map` (`notice_id`,`hr_notice_id`),
    KEY `idx_av_map_hr` (`hr_notice_id`)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
