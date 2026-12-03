<?php

namespace Modules\Auth\Models;

use Illuminate\Database\Eloquent\Model;

class LoginAttempt extends Model
{
    public $timestamps = false;
    protected $guarded = [];

    protected $casts = [
        'success'    => 'boolean',
        'created_at' => 'datetime',
    ];
}
