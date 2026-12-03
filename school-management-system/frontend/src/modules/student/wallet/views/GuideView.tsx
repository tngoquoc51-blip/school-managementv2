'use client';

import s from '../wallet.module.css';
import { Card } from '../ui';

export default function GuideView() {
    return (
        <div className={s.grid2}>
            <Card title="Cách nạp tiền vào ví" icon="wallet">
                <ol className={s.steps}>
                    <li><b>Chọn số tiền</b> ở tab Nạp tiền (hoặc nhập số khác) rồi chọn MoMo hoặc VNPay.</li>
                    <li><b>Bấm Thanh toán</b>, hệ thống chuyển bạn sang cổng thanh toán. Làm theo hướng dẫn trên cổng.</li>
                    <li><b>Quay lại trang này</b>: số dư tự cập nhật. Nếu chưa thấy, vào Nạp tiền và bấm “Kiểm tra lại”.</li>
                </ol>
            </Card>
            <Card title="Cách đóng học phí bằng ví" icon="receipt">
                <ol className={s.steps}>
                    <li>Vào tab <b>Đóng học phí</b>, chọn hóa đơn cần đóng.</li>
                    <li>Nhập số tiền (đóng đủ hoặc một phần) và bấm đóng. Số dư ví bị trừ ngay.</li>
                    <li>Hệ thống tạo <b>phiếu thu</b> và ghi nhận vào hóa đơn, kế toán thấy ngay trong sổ thu.</li>
                </ol>
            </Card>
            <Card title="Câu hỏi thường gặp" icon="info">
                <ul className={s.list}>
                    <li><span><b>Đã thanh toán nhưng chưa thấy tiền?</b><small>Cổng đôi khi báo chậm vài phút. Bấm “Kiểm tra lại” ở giao dịch chờ. Nếu quá 30 phút, gửi mã giao dịch cho phòng Kế toán.</small></span></li>
                    <li><span><b>Có rút tiền ví về tài khoản được không?</b><small>Không. Tiền trong ví chỉ dùng đóng học phí; hoàn trả do phòng Kế toán xử lý.</small></span></li>
                    <li><span><b>Đóng nhầm hoặc cần hoàn tiền?</b><small>Liên hệ phòng Kế toán, yêu cầu hoàn trả sẽ được cộng lại vào ví.</small></span></li>
                </ul>
            </Card>
            <Card title="An toàn" icon="shield">
                <ul className={s.list}>
                    <li><span>Hệ thống chỉ cộng tiền khi cổng thanh toán gửi xác nhận có chữ ký hợp lệ và đúng số tiền.</span></li>
                    <li><span>Không chia sẻ mật khẩu hoặc mã OTP cho bất kỳ ai, kể cả người nhận là nhân viên nhà trường.</span></li>
                    <li><span>Mọi thao tác đều được ghi lại trong lịch sử ví.</span></li>
                </ul>
            </Card>
        </div>
    );
}