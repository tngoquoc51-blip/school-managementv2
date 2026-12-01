'use client';
import { Cls, Hub } from '../_lib/api';

export default function ClassesTab({ hub, onOpen }: { hub: Hub; onOpen: (c: Cls) => void }) {
    return (
        <div className="sh-grades">
            {[10, 11, 12].map((g) => {
                const list = hub.classes.filter((c) => c.grade === g);
                const main = list.filter((c) => !c.reserve);
                return (
                    <section key={g}>
                        <h2 className="sh-gh">Khối {g} <small>{main.reduce((a, c) => a + c.students, 0)}/{main.reduce((a, c) => a + c.capacity, 0)} học sinh lớp chính · {list.filter((c) => c.reserve).reduce((a, c) => a + c.students, 0)} ở lớp dự phòng</small></h2>
                        <div className="sh-cg">
                            {list.map((c) => {
                                const pct = Math.min(100, Math.round((c.students / c.capacity) * 100));
                                const full = c.students >= c.capacity;
                                return (
                                    <div key={c.id} className="sh-card" onClick={() => onOpen(c)} role="button" tabIndex={0}>
                                        {c.reserve ? <span className="sh-tag">Dự phòng</span> : full ? <span className="sh-tag full">Đủ chỗ</span> : null}
                                        <h3>{c.name}</h3>
                                        <small>{c.reserve ? 'Nhận học sinh vượt chỉ tiêu' : c.teacher ? `GVCN: ${c.teacher}` : 'Chưa có GVCN'}</small>
                                        <div className="sh-bar2"><i className={c.reserve ? 'res' : full ? 'full' : ''} style={{ width: pct + '%' }} /></div>
                                        <div className="sh-cnt"><span>{c.students}/{c.capacity} học sinh</span><span>còn {Math.max(0, c.capacity - c.students)} chỗ</span></div>
                                    </div>
                                );
                            })}
                        </div>
                    </section>
                );
            })}
        </div>
    );
}