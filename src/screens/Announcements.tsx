import React, { useEffect, useState } from 'react';
import { useStore } from '../store';
import { formatDate } from '../logic';
import { Icon, Pill } from '../ui';

function when(iso: string, edited?: string) {
    return `${formatDate(iso)}${edited ? ' · عُدّل' : ''}`;
}

/** The class feed a student reads: newest first, with a marker for anything posted since their last visit. */
export function StudentAnnouncements() {
    const { state, markAnnouncementsRead } = useStore();
    const posts = state.announcements;
    // The marker belongs to this visit: it is captured before the read receipt goes in,
    // so a post stays marked «جديد» while the student is reading it and is plain next time.
    const [unread] = useState(() => new Set(posts.filter((post) => !post.readAt).map((post) => post.id)));
    const [sent, setSent] = useState(false);

    useEffect(() => {
        if (sent || !unread.size) return;
        setSent(true);
        void markAnnouncementsRead();
    }, [sent, unread, markAnnouncementsRead]);

    return <section className="ms-card ms-card--announce">
        <div className="ms-card__head">
            <div>
                <div className="ms-eyebrow">من المعلم</div>
                <h2 className="ms-h2">إعلانات المقرر</h2>
            </div>
            {unread.size ? <Pill tone="good" icon="mail">{`${unread.size} جديد`}</Pill> : null}
        </div>
        <div className="ms-announce">
            {posts.map((post) => {
                const isNew = unread.has(post.id);
                return <article className={`ms-announce__item ${isNew ? 'is-new' : ''}`} key={post.id}>
                    {isNew ? <span className="ms-announce__dot" aria-hidden /> : null}
                    <div className="ms-announce__content">
                        <div className="ms-announce__meta">
                            <b>{state.users.find((user) => user.id === post.authorId)?.name || 'المعلم'}</b>
                            <span>·</span>
                            <span>{when(post.createdAt, post.editedAt)}</span>
                            {isNew ? <span className="ms-announce__new">جديد</span> : null}
                        </div>
                        <div className="ms-announce__body">{post.body}</div>
                    </div>
                </article>;
            })}
            {!posts.length ? <div className="ms-empty">مفيش إعلانات لسه. أول ما المعلم ينشر حاجة هتلاقيها هنا.</div> : null}
        </div>
    </section>;
}

/** The teacher's side: write a post, then edit or delete any post in the class feed. */
export function TeacherAnnouncements() {
    const { state, postAnnouncement, editAnnouncement, deleteAnnouncement } = useStore();
    const [draft, setDraft] = useState('');
    const [editingId, setEditingId] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const posts = state.announcements;

    const startEdit = (id: string, body: string) => {
        setEditingId(id);
        setDraft(body);
        setError(null);
    };

    const cancel = () => {
        setEditingId(null);
        setDraft('');
        setError(null);
    };

    const submit = async (event: React.FormEvent) => {
        event.preventDefault();
        if (busy) return;
        setBusy(true);
        setError(null);
        const result = editingId
            ? await editAnnouncement(editingId, draft)
            : await postAnnouncement(draft);
        setBusy(false);
        if (!result.ok) {
            setError(result.error || 'مش قادر أنشر الإعلان دلوقتي.');
            return;
        }
        setEditingId(null);
        setDraft('');
    };

    return <section className="ms-card ms-card--announce">
        <div className="ms-card__head">
            <div>
                <div className="ms-eyebrow">لكل الطلاب</div>
                <h2 className="ms-h2">إعلانات المقرر</h2>
            </div>
            <span className="ms-muted ms-small">{posts.length ? `${posts.length} منشور` : 'مفيش منشورات'}</span>
        </div>

        <form className="ms-compose" onSubmit={submit}>
            <label className="ms-field ms-field--wide">
                <span>{editingId ? 'تعديل الإعلان' : 'إعلان جديد'}</span>
                <textarea
                    value={draft}
                    onChange={(event) => setDraft(event.target.value)}
                    placeholder="اكتب إعلان للفصل…"
                    rows={3}
                />
            </label>
            {error ? <div className="ms-error">{error}</div> : null}
            <div className="ms-compose__actions">
                <button type="submit" className="ms-btn ms-btn--primary ms-btn--sm" disabled={busy || !draft.trim()}>
                    <Icon name={editingId ? 'check' : 'plus'} size={15} /> {editingId ? 'حفظ التعديل' : 'نشر الإعلان'}
                </button>
                {editingId ? <button type="button" className="ms-btn ms-btn--outline ms-btn--sm" onClick={cancel}>إلغاء</button> : null}
            </div>
        </form>

        <div className="ms-announce">
            {posts.map((post) => <article className="ms-announce__item" key={post.id}>
                <div className="ms-announce__content">
                    <div className="ms-announce__meta">
                        <b>{state.users.find((user) => user.id === post.authorId)?.name || 'المعلم'}</b>
                        <span>·</span>
                        <span>{when(post.createdAt, post.editedAt)}</span>
                    </div>
                    <div className="ms-announce__body">{post.body}</div>
                </div>
                <div className="ms-announce__actions">
                    <button type="button" className="ms-btn ms-btn--soft ms-btn--sm" onClick={() => startEdit(post.id, post.body)}>
                        <Icon name="edit" size={14} /> تعديل
                    </button>
                    <button type="button" className="ms-btn ms-btn--outline ms-btn--sm"
                        onClick={() => { if (window.confirm('تحذف الإعلان ده؟')) void deleteAnnouncement(post.id); }}>
                        <Icon name="trash" size={14} /> حذف
                    </button>
                </div>
            </article>)}
            {!posts.length ? <div className="ms-empty">لسه مفيش إعلانات. اكتب أول إعلان فوق.</div> : null}
        </div>
    </section>;
}
