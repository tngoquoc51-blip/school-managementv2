<?php

namespace Modules\TeacherReport\Services;

/** Người đang gọi API: tài khoản nhân viên (StaffToken) hoặc user Sanctum. Cùng giao diện hasRole/hasAnyRole. */
class Actor
{
    public function __construct(
        public int $id,
        public string $name,
        public array $roles,
        public ?int $teacher_id = null,
        public string $kind = 'staff'
    ) {}

    public function hasRole(string $r): bool
    {
        return in_array($r, $this->roles, true);
    }

    public function hasAnyRole(array $rs): bool
    {
        return (bool) array_intersect($rs, $this->roles);
    }
}
