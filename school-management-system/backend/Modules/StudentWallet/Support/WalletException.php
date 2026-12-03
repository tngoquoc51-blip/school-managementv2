<?php

namespace Modules\StudentWallet\Support;

use RuntimeException;

class WalletException extends RuntimeException
{
    public function __construct(string $message, public int $status = 422, public array $errors = [])
    {
        parent::__construct($message);
    }
}
