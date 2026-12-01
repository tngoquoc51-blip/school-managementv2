export interface Category { id: number; code: string; name: string; kind: 'fixed' | 'tool' | 'supply'; useful_life_months: number; color: string; is_active: number | boolean; asset_count?: number }
export interface Supplier { id: number; code: string; name: string; tax_code?: string; contact?: string; phone?: string; email?: string; address?: string; note?: string; is_active: number | boolean; asset_count?: number; total_spent?: number }
export interface Room { id: number; code: string; name: string; building?: string; room_type?: string }
export interface Dept { id: number; code: string; name: string }
export interface Teacher { id: number; code: string; full_name: string }
export interface Meta { categories: Category[]; suppliers: Pick<Supplier, 'id' | 'code' | 'name'>[]; rooms: Room[]; departments: Dept[]; teachers: Teacher[]; statuses: Record<string, string> }
export interface Asset {
    id: number; code: string; name: string; category_id: number; category_name: string; category_color: string; category_kind: string;
    brand?: string; model?: string; serial_no?: string; origin?: string; supplier_id?: number | null; supplier_name?: string;
    purchase_date?: string | null; purchase_cost: number; useful_life_months: number; salvage_value: number; depreciation_start?: string | null;
    accumulated_depr: number; book_value: number; monthly_depr: number; status: string; condition_state: string;
    room_id?: number | null; room_name?: string; room_building?: string; department_id?: number | null; department_name?: string;
    custodian_id?: number | null; custodian_name?: string; warranty_until?: string | null; funding_source: string; voucher_no?: string; note?: string; created_by?: string;
}
export interface Alert { level: 'high' | 'medium' | 'info'; tab: string; title: string; detail: string }
export type TabId = 'overview' | 'assets' | 'supplies' | 'maintenance' | 'depreciation' | 'stocktake' | 'procurement' | 'catalog' | 'logs';
export interface TabProps { meta: Meta; go: (tab: TabId, opts?: Record<string, any>) => void; reloadMeta: () => void; bump: () => void; version: number; preset?: Record<string, any> }