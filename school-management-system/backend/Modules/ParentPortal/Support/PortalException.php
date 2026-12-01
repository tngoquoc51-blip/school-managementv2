<?php

namespace Modules\ParentPortal\Support;

use RuntimeException;

/** Lỗi nghiệp vụ có mã HTTP, controller sẽ đổi thành JSON. */
class PortalException extends RuntimeException
{
    public function __construct(string $message, public int $status = 422, public array $errors = [])
    {
        parent::__construct($message);
    }
}
