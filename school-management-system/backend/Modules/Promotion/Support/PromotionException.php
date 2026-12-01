<?php

namespace Modules\Promotion\Support;

use RuntimeException;

class PromotionException extends RuntimeException
{
    public function __construct(string $message, public int $status = 422, public array $errors = [])
    {
        parent::__construct($message);
    }
}
