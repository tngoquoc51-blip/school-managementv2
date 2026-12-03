<?php

/**
 * Ma trận phân quyền theo MODULE cho toàn bộ API.
 *  - read  : GET / HEAD
 *  - write : POST / PUT / PATCH / DELETE
 * super_admin luôn được phép. Module không khai báo => bị từ chối (deny by default).
 */

$leaders  = ['principal', 'vice_principal'];
$office   = ['academic', 'giao_vu'];
$teaching = ['teacher', 'homeroom_teacher', 'department_head'];
$students = ['student', 'parent'];
$support  = ['accountant', 'librarian', 'medical', 'supervisor', 'staff'];

return [
    'modules' => [
        'user' => [
            'read'  => [],
            'write' => [],
        ],
        'student' => [
            'read'  => [...$leaders, ...$office, ...$teaching],
            'write' => $office,
        ],
        'teacher' => [
            'read'  => [...$leaders, ...$office, 'department_head'],
            'write' => $office,
        ],
        'academic' => [
            'read'  => [...$leaders, ...$office, ...$teaching, ...$students],
            'write' => $office,
        ],
        'attendance' => [
            'read'  => [...$leaders, ...$office, ...$teaching, 'supervisor', ...$students],
            'write' => [...$office, 'teacher', 'homeroom_teacher', 'supervisor'],
        ],
        'exam' => [
            'read'  => [...$leaders, ...$office, ...$teaching, ...$students],
            'write' => [...$office, 'teacher', 'department_head'],
        ],
        'finance' => [
            'read'  => [...$leaders, 'accountant', ...$office, ...$students],
            'write' => ['accountant'],
        ],
        'library' => [
            'read'  => [...$leaders, ...$office, ...$teaching, ...$students, ...$support],
            'write' => ['librarian'],
        ],
        'notification' => [
            'read'  => [...$leaders, ...$office, ...$teaching, ...$students, ...$support],
            'write' => [...$leaders, ...$office, 'homeroom_teacher'],
        ],
        'report' => [
            'read'  => [...$leaders, ...$office, 'department_head', 'accountant'],
            'write' => [...$leaders, ...$office],
        ],
        'system' => [
            'read'  => [...$leaders, ...$office, ...$teaching, ...$students, ...$support],
            'write' => [],
        ],
    ],
];
