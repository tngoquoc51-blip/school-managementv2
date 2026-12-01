<?php

namespace Modules\ApprovalDelegation\Services;

/** Người đang gọi API. sid = id trong sm_staff_accounts (nhân sự) nếu xác định được. */
class Actor
{
    public function __construct(
        public int $id,
        public string $name,
        public array $roles,
        public ?int $sid = null,
        public string $kind = 'staff'
    ) {}

    public function hasRole(string $r): bool { return in_array($r, $this->roles, true); }
    public function hasAnyRole(array $rs): bool { return (bool) array_intersect($rs, $this->roles); }
}
