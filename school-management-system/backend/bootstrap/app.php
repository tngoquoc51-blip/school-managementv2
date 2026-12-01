<?php

use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        api: __DIR__.'/../routes/api.php',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
    )
    ->withMiddleware(function (Middleware $middleware) {
        // API không bao giờ redirect về trang login
        $middleware->redirectGuestsTo(fn () => null);

        // Nhật ký hệ thống
        $middleware->appendToGroup('api', \App\Http\Middleware\AuditApiRequests::class);

        // Nhật ký BGH
        $middleware->appendToGroup('api', \Modules\Logs\Middleware\AuditAll::class);

        // Giám sát hệ thống
        $middleware->appendToGroup('api', \App\Http\Middleware\RequestMonitor::class);

        // Chế độ bảo trì
        $middleware->appendToGroup('api', \Modules\Setting\Middleware\MaintenanceGuard::class);
    })
    ->withExceptions(function (Exceptions $exceptions) {
        // API luôn trả JSON khi lỗi
        $exceptions->shouldRenderJsonWhen(
            fn ($request, $e) => $request->is('api/*') || $request->expectsJson()
        );
    })
    ->create();
