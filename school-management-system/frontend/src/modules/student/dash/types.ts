/** Dữ liệu lấy từ GET /api/v1/hs/home/dashboard (xem Modules/StudentDash/Controllers/HomeController.php). */
export interface SectionProps {
    d: any;                          // toàn bộ dữ liệu trang chủ
    reload: () => void;              // tải lại sau khi có thay đổi
    openSubject?: (id: number) => void;
    onLeave?: () => void;            // mở form xin nghỉ
    onGoal?: () => void;
    onSim?: () => void;
    onTodo?: (todo?: any) => void;
    onStudy?: () => void;
}