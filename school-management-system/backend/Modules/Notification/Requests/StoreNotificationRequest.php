<?php

namespace Modules\Notification\Requests;

use Illuminate\Foundation\Http\FormRequest;

class StoreNotificationRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'type'    => 'required|in:info,warning,success,danger',
            'title'   => 'required|string|max:255',
            'message' => 'nullable|string',
            'data'    => 'nullable|array',
            'user_id' => 'nullable|exists:users,id',
        ];
    }
}
