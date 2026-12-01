<?php

namespace Modules\TeacherGrade\Exceptions;

use RuntimeException;

/** Lỗi nghiệp vụ có mã HTTP (403 không có quyền, 404, 409 xung đột, 422 sai dữ liệu, 423 đang khóa). */
class GradeException extends RuntimeException
{
    public function __construct(string $message, public int $status = 422, public array $extra = [])
    {
        parent::__construct($message);
    }
}
