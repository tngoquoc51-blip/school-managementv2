import api from '@/services/api';
import { cfg } from '@/services/teacherAttendance';

/** GVCN (cn0001–cn0018) xem lịch thi lớp chủ nhiệm: GET /api/v1/gv/homeroom/exams */
export const homeroomExams = {
    get: (): Promise<any> => api.get('/gv/homeroom/exams', cfg()).then((r: any) => r.data?.data),
    duties: (): Promise<any> => api.get('/gv/teacher/exams/duties', cfg()).then((r: any) => r.data?.data),
};