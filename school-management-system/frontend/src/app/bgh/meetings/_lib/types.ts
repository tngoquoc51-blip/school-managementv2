export type Dict = Record<string, string>;

export interface StaffOpt { id: number; name: string; role: string; role_label: string }
export interface RoomOpt { id: number; name: string; building: string | null; capacity: number; room_type: string }
export interface Options {
    types: Dict; statuses: Dict; priorities: Dict; modes: Dict; recurrences: Dict; attendee_roles: Dict; rsvp: Dict; attendance: Dict; action_statuses: Dict;
    transitions: Record<string, string[]>;
    agenda_templates: Record<string, [string, number][]>;
    staff: StaffOpt[]; rooms: RoomOpt[]; departments: string[]; plans: { id: number; code: string; title: string }[]; school_year: string;
}

export interface Meeting {
    id: number; code: string; title: string; type: string; status: string; priority: string; mode: string;
    starts_at: string; ends_at: string; location: string | null; room_id: number | null; room_name: string | null; online_url: string | null;
    department: string | null; plan_id: number | null; organizer_name: string | null; chair_name: string | null; secretary_name: string | null;
    description: string | null; minutes_status: string; has_minutes: boolean; recurrence: string; series_id: string | null; remind_minutes: number; cancel_reason: string | null;
    attendee_count: number; accepted_count: number; declined_count: number; present_count: number; agenda_count: number; agenda_minutes: number;
    action_total: number; action_open: number;
}
export interface Attendee { id: number; staff_id: number | null; name: string; position: string | null; role: string; rsvp: string; attendance: string; checked_in_at: string | null; note: string | null }
export interface AgendaItem { id: number; position: number; title: string; presenter: string | null; duration_min: number; note: string | null; status: string }
export interface ActionItem {
    id: number; meeting_id: number; title: string; assignee_id: number | null; assignee_name: string | null; due_date: string | null; priority: string; status: string; note: string | null;
    meeting_title?: string; meeting_code?: string; meeting_at?: string;
}
export interface Activity { id: number; type: string; message: string; user_name: string | null; created_at: string; title?: string; meeting_id?: number }
export interface Detail extends Meeting {
    minutes: string | null; conclusion: string | null; plan: { id: number; code: string; title: string } | null;
    attendees: Attendee[]; agenda: AgendaItem[]; actions: ActionItem[]; activities: Activity[]; allowed: string[]; series_total: number;
}
export interface Stats {
    today: number; week: number; upcoming7: number; ongoing: number; minutes_missing: number; actions_open: number; actions_overdue: number; attendance_rate: number | null;
    by_type: Record<string, number>; by_status: Record<string, number>; trend: { label: string; count: number }[]; next: Meeting | null; recent: Activity[];
}
export interface ListMeta { current_page: number; last_page: number; total: number; summary: Record<string, number> }
export interface Conflicts { room: { id: number; code: string; title: string; starts_at: string; ends_at: string; room_name: string }[]; people: { id: number; title: string; name: string; starts_at: string }[]; has: boolean }

export interface FormAttendee { staff_id: number | null; name: string; position?: string | null; role: string }
export interface FormAgenda { title: string; presenter: string; duration_min: number; note?: string; status?: string }
export interface FormState {
    title: string; type: string; priority: string; mode: string; date: string; start: string; end: string; location: string; room_id: string; online_url: string;
    department: string; plan_id: string; chair_name: string; secretary_name: string; description: string; remind_minutes: number; recurrence: string; repeat_count: number; notify: boolean;
    attendees: FormAttendee[]; agenda: FormAgenda[];
}
export interface Filters { q: string; type: string; status: string; department: string }