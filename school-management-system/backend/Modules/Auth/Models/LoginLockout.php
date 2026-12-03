<?php

namespace Modules\Auth\Models;

use Illuminate\Database\Eloquent\Model;

class LoginLockout extends Model
{
    protected $guarded = [];

    protected $casts = [
        'is_permanent'    => 'boolean',
        'locked_until'    => 'datetime',
        'last_attempt_at' => 'datetime',
    ];
}
