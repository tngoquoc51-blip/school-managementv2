<?php

namespace Modules\Notification\Resources;

use Illuminate\Http\Resources\Json\JsonResource;

class NotificationResource extends JsonResource
{
    public function toArray($request): array
    {
        return [
            'id'         => $this->id,
            'type'       => $this->type,
            'title'      => $this->title,
            'message'    => $this->message,
            'data'       => $this->data,
            'read_at'    => $this->read_at?->toDateTimeString(),
            'is_read'    => !is_null($this->read_at),
            'created_at' => $this->created_at->toDateTimeString(),
            'time_ago'   => $this->created_at->diffForHumans(),
        ];
    }
}
