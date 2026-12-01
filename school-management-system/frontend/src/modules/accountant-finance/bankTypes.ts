export interface StmtSummary {
    lines: number; credit: number; debit: number; matched: number; unmatched: number; ignored: number;
    credit_matched: number; credit_unmatched: number; debit_matched: number; debit_unmatched: number;
    diff_total: number; diff_lines: number; rate: number;
}
export interface Statement {
    id: number; code: string; bank_name: string; account_no: string | null; period_from: string | null; period_to: string | null;
    closing_balance: number | null; note: string | null; status: 'open' | 'closed';
    imported_by: string; imported_at: string; closed_by: string | null; closed_at: string | null; close_note: string | null;
    summary?: StmtSummary;
}
export interface BankOverview {
    statements: { total: number; open: number; closed: number };
    lines: { total: number; unmatched: number; matched: number; ignored: number; credit_unmatched: number; debit_unmatched: number; diff_lines: number; rate: number };
    credit_month: number;
    payments_missing: { count: number; amount: number };
    payments_pending: number;
    daily: { date: string; label: string; credit: number; matched: number }[];
    recent: Statement[];
}
export interface BankPayLite {
    id: number; receipt_code: string; amount: number; status: string; student_id: number; student_code: string; student_name: string;
    class_name: string | null; invoice_code: string;
}
export interface BankRefundLite { id: number; code: string; amount: number; student_id: number; student_code: string; student_name: string }
export interface BankLine {
    id: number; statement_id: number; statement_code: string; statement_status: 'open' | 'closed';
    txn_date: string; txn_ref: string | null; description: string | null; credit: number; debit: number; balance: number | null;
    direction: 'credit' | 'debit'; status: 'unmatched' | 'matched' | 'ignored'; match_type: 'auto' | 'manual' | null;
    diff_amount: number; match_note: string | null; matched_by: string | null; matched_at: string | null; ignore_reason: string | null;
    payment: BankPayLite | null; refund: BankRefundLite | null;
}
export interface Paged { total: number; page: number; per_page: number; last_page: number }
export interface LineList { items: BankLine[]; meta: Paged; summary: StmtSummary | null }
export interface Candidate {
    kind: 'payment' | 'refund'; score: number; strong: boolean; why: string[]; diff: number;
    payment?: BankPayment; refund?: BankRefundLite;
}
export interface CandidateRes { line: { id: number; txn_date: string; txn_ref: string | null; description: string | null; credit: number; debit: number; status: string }; items: Candidate[] }
export interface BankPayment {
    id: number; receipt_code: string; reference: string | null; amount: number; method: string; status: string; paid_at: string;
    invoice_id: number; invoice_code: string; student_id: number; student_code: string; student_name: string; class_name: string | null;
    reconciled: boolean; reconciled_by: string | null; reconciled_at: string | null; recon_note: string | null;
}
export interface PayList { items: BankPayment[]; meta: Paged; amount: number }
export interface BankLog { id: number; statement_id: number | null; statement_code: string | null; line_id: number | null; action: string; action_label: string; detail: string | null; actor: string; created_at: string }
export interface LogList { items: BankLog[]; meta: Paged }
export interface ImportRow { date: string; ref: string; description: string; credit: number; debit: number; balance?: number | null }
export interface ImportResult { id: number; code: string; imported: number; duplicates: number; invalid: number; errors: string[]; auto: { checked: number; matched: number } | null }