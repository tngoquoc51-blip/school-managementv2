---
name: php-laravel
description: Build web apps and APIs with PHP and Laravel (Eloquent, migrations, validation, auth, queues). Use whenever the user mentions PHP, Laravel, Eloquent, artisan, Blade, Composer, or XAMPP-style web projects.
---

# PHP Laravel

## Setup
`composer create-project laravel/laravel app`, copy `.env.example` to `.env`, `php artisan key:generate`.

## Conventions
- Schema changes only via migrations; seed with seeders and factories.
- Validate with Form Requests, not inside controllers. Keep controllers thin; put logic in Service/Action classes.
- Eloquent: define relationships; prevent N+1 with `with()`; use `fillable`, never `$guarded = []` on user input; paginate lists.
- Auth: Laravel Sanctum for SPA/mobile APIs; policies/gates for authorization.
- APIs: API Resources for response shape; consistent error format; route model binding.
- Security: CSRF on web forms, escape output (`{{ }}`), never build SQL by string concatenation, store files outside public unless intended.
- Queues for slow work (email, exports); scheduler for cron tasks.

## Verify
`php artisan test`, `./vendor/bin/pint`, `php artisan route:list`.
