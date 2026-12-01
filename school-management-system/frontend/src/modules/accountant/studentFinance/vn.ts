// Đặt tại: frontend/src/modules/accountant/studentFinance/vn.ts
// Đọc số tiền thành chữ tiếng Việt, dùng cho phiếu thu. VD: 1.530.000 → "Một triệu năm trăm ba mươi nghìn đồng chẵn."
const D = ['không', 'một', 'hai', 'ba', 'bốn', 'năm', 'sáu', 'bảy', 'tám', 'chín'];

function readTriple(n: number, full: boolean): string {
    const h = Math.floor(n / 100), t = Math.floor((n % 100) / 10), u = n % 10;
    const out: string[] = [];
    if (h > 0 || full) out.push(D[h] + ' trăm');
    if (t > 1) { out.push(D[t] + ' mươi'); if (u === 1) out.push('mốt'); else if (u === 5) out.push('lăm'); else if (u > 0) out.push(D[u]); }
    else if (t === 1) { out.push('mười'); if (u === 5) out.push('lăm'); else if (u > 0) out.push(D[u]); }
    else if (u > 0) { if (h > 0 || full) out.push('lẻ'); out.push(D[u]); }
    return out.join(' ');
}

export function moneyToWords(amount: number): string {
    let n = Math.round(Math.abs(amount));
    if (n === 0) return 'Không đồng.';
    const units = ['', ' nghìn', ' triệu', ' tỷ', ' nghìn tỷ'];
    const groups: number[] = [];
    while (n > 0) { groups.push(n % 1000); n = Math.floor(n / 1000); }
    const parts: string[] = [];
    for (let i = groups.length - 1; i >= 0; i--) {
        if (groups[i] === 0) continue;
        const full = i < groups.length - 1; // các nhóm sau nhóm đầu phải đọc đủ "không trăm"
        parts.push(readTriple(groups[i], full) + units[i]);
    }
    const s = parts.join(' ').replace(/\s+/g, ' ').trim();
    return s.charAt(0).toUpperCase() + s.slice(1) + ' đồng chẵn.';
}