import { query } from './db';
import { HttpError } from './http';
import type { SessionUser } from './auth';

const newId = (prefix: string) => `${prefix}-${crypto.randomUUID()}`;

const cleanBody = (body: unknown) => {
    const text = String(body ?? '').replace(/\r\n/g, '\n').trim();
    if (!text) throw new HttpError(400, 'اكتب نص الإعلان الأول.');
    if (text.length > 2000) throw new HttpError(400, 'الإعلان طويل زيادة عن اللازم (٢٠٠٠ حرف كحد أقصى).');
    return text;
};

const log = async (actorId: string, action: string, detail: unknown) => {
    await query('insert into audit_log (id, actor_id, action, detail) values ($1,$2,$3,$4)',
        [newId('log'), actorId, action, JSON.stringify(detail)]);
};

/** The class a post belongs to: the one asked for, else the teacher's own class. */
async function courseFor(teacherId: string, courseId?: string): Promise<string> {
    if (courseId) {
        const found = (await query('select id from courses where id = $1', [courseId])).rows;
        if (found.length) return String(found[0].id);
    }
    const mine = (await query('select id from courses where teacher_id = $1 order by id limit 1', [teacherId])).rows;
    if (mine.length) return String(mine[0].id);
    const any = (await query('select id from courses order by id limit 1')).rows;
    if (!any.length) throw new HttpError(400, 'مفيش مقرر مسجّل لسه.');
    return String(any[0].id);
}

export async function postAnnouncement(user: SessionUser, body: unknown, courseId?: string) {
    if (user.role !== 'teacher') throw new HttpError(403, 'نشر الإعلانات للمعلم فقط');
    const text = cleanBody(body);
    const course = await courseFor(user.id, courseId);
    const id = newId('n');
    await query('insert into announcements (id, course_id, author_id, body) values ($1,$2,$3,$4)',
        [id, course, user.id, text]);
    await log(user.id, 'announcement.create', { id, course });
    return { id };
}

export async function editAnnouncement(user: SessionUser, id: string, body: unknown) {
    if (user.role !== 'teacher') throw new HttpError(403, 'تعديل الإعلانات للمعلم فقط');
    const text = cleanBody(body);
    const rows = (await query(
        'update announcements set body = $1, edited_at = now() where id = $2 and author_id = $3 returning id',
        [text, id, user.id])).rows;
    if (!rows.length) throw new HttpError(404, 'الإعلان مش موجود أو مش بتاعك.');
    await log(user.id, 'announcement.update', { id });
}

export async function removeAnnouncement(user: SessionUser, id: string) {
    if (user.role !== 'teacher') throw new HttpError(403, 'حذف الإعلانات للمعلم فقط');
    const rows = (await query('delete from announcements where id = $1 and author_id = $2 returning id',
        [id, user.id])).rows;
    if (!rows.length) throw new HttpError(404, 'الإعلان مش موجود أو مش بتاعك.');
    await log(user.id, 'announcement.delete', { id });
}

/** Marks every post in the student's class as read, so the marker clears on the next visit. */
export async function markAnnouncementsRead(user: SessionUser) {
    await query(
        `insert into announcement_reads (announcement_id, user_id)
         select a.id, $1 from announcements a
          where a.course_id in (select course_id from enrollments where student_id = $1 and status = 'approved')
         on conflict (announcement_id, user_id) do nothing`, [user.id]);
}
