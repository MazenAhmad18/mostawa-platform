import type { Attempt, Course, Enrollment, Lesson, Question, Quiz, User } from './types';

export const course: Course = {
    id: 'c1',
    name: 'قواعد البيانات',
    code: 'DB-201',
    teacherId: 'u-teacher',
    term: 'الفصل الأول ٢٠٢٦ / ٢٠٢٧',
};

export const lessons: Lesson[] = [
    { id: 'l1', courseId: 'c1', orderNo: 1, title: 'مقدمة في قواعد البيانات', durationMin: 20 },
    { id: 'l2', courseId: 'c1', orderNo: 2, title: 'نماذج البيانات ومستويات التجريد', durationMin: 25 },
    { id: 'l3', courseId: 'c1', orderNo: 3, title: 'التطبيع حتى الصورة الثالثة', durationMin: 30 },
    { id: 'l4', courseId: 'c1', orderNo: 4, title: 'المفاتيح والقيود', durationMin: 18 },
    { id: 'l5', courseId: 'c1', orderNo: 5, title: 'المخططات والكيانات', durationMin: 22 },
    { id: 'l6', courseId: 'c1', orderNo: 6, title: 'لغة SQL والاستعلامات', durationMin: 28 },
    { id: 'l7', courseId: 'c1', orderNo: 7, title: 'التطبيع خطوة بخطوة', durationMin: 24 },
    { id: 'l8', courseId: 'c1', orderNo: 8, title: 'الاعتماد الجزئي والمتعدي', durationMin: 26 },
];

export const quizzes: Quiz[] = [
    { id: 'q1', courseId: 'c1', orderNo: 1, title: 'اختبار الوحدة ١: مقدمة قواعد البيانات', passScore: 68, timeLimitMin: 10, maxAttempts: 3, lessonIds: ['l1', 'l2'], published: true, openToAll: false },
    { id: 'q2', courseId: 'c1', orderNo: 2, title: 'اختبار الوحدة ٢: نماذج البيانات', passScore: 68, timeLimitMin: 10, maxAttempts: 3, lessonIds: ['l2', 'l4'], published: true, openToAll: false },
    { id: 'q3', courseId: 'c1', orderNo: 3, title: 'اختبار الوحدة ٣: التطبيع (Normalization)', passScore: 68, timeLimitMin: 10, maxAttempts: 3, lessonIds: ['l3', 'l7', 'l8'], published: true, openToAll: false },
    { id: 'q4', courseId: 'c1', orderNo: 4, title: 'اختبار الوحدة ٤: لغة SQL', passScore: 68, timeLimitMin: 10, maxAttempts: 3, lessonIds: ['l6'], published: true, openToAll: false },
    { id: 'q5', courseId: 'c1', orderNo: 5, title: 'اختبار الوحدة ٥: المخططات والكيانات', passScore: 68, timeLimitMin: 10, maxAttempts: 3, lessonIds: ['l4', 'l5'], published: true, openToAll: false },
];

type Raw = { lesson: string; topic: string; text: string; options: string[]; correct: number; why: string };

const bank: Record<string, Raw[]> = {
    q1: [
        { lesson: 'l1', topic: 'مفهوم قاعدة البيانات', text: 'أي تعريف يصف قاعدة البيانات وصفاً أدق؟', options: ['مجموعة بيانات منظمة تُخزَّن إلكترونياً ويمكن استرجاعها وتعديلها', 'ملف نصي واحد يُحفظ على جهاز الطالب', 'جدول واحد داخل برنامج جداول حسابية', 'نسخة ورقية من سجلات الكلية'], correct: 0, why: 'قاعدة البيانات مجموعة بيانات منظمة مخزّنة إلكترونياً ويمكن استرجاعها وتعديلها، وده اللي بيفرقها عن ملف نصي أو جدول ورقي.' },
        { lesson: 'l1', topic: 'مكونات نظام إدارة قواعد البيانات', text: 'أي مما يلي ليس من مكونات نظام إدارة قواعد البيانات (DBMS)؟', options: ['محرك تنفيذ الاستعلامات', 'قاموس البيانات', 'برنامج تشغيل نظام ويندوز', 'لغة تعريف البيانات'], correct: 2, why: 'برنامج تشغيل ويندوز نظام تشغيل عام وليس مكوّناً من مكونات نظام إدارة قواعد البيانات؛ المكونات هي محرك الاستعلامات وقاموس البيانات ولغات التعريف والمعالجة.' },
        { lesson: 'l2', topic: 'مستويات التجريد', text: 'المستوى الذي يصف البيانات كما يراها المستخدم النهائي يسمى:', options: ['المستوى الخارجي', 'المستوى الداخلي', 'المستوى المفاهيمي', 'مستوى التخزين الفيزيائي'], correct: 0, why: 'المستوى الخارجي هو اللي بيشوفه المستخدم النهائي، والمفاهيمي بيوصف البنية كلها، والداخلي بيوصف طريقة التخزين.' },
        { lesson: 'l2', topic: 'استقلالية البيانات', text: 'استقلالية البيانات تعني:', options: ['إمكانية تغيير طريقة التخزين دون تغيير التطبيقات', 'منع مشاركة البيانات بين المستخدمين', 'تشفير جميع الحقول في كل جدول', 'الاعتماد على لغة SQL وحدها'], correct: 0, why: 'استقلالية البيانات معناها إنك تقدر تغيّر طريقة التخزين أو تنظيم الملفات من غير ما تعيد كتابة التطبيقات اللي بتستخدم البيانات.' },
        { lesson: 'l1', topic: 'أهمية القيود', text: 'ما الفائدة الأساسية من فرض القيود داخل قاعدة البيانات؟', options: ['منع البيانات غير الصحيحة قبل حفظها', 'زيادة سرعة الطباعة', 'تقليل حجم الملفات على القرص', 'إلغاء الحاجة إلى النسخ الاحتياطي'], correct: 0, why: 'القيود بتتنفذ جوه قاعدة البيانات نفسها، فبتمنع الصف الغلط قبل ما يتخزن مش بعد ما يظهر في التقارير.' },
    ],
    q2: [
        { lesson: 'l2', topic: 'النموذج العلاقي', text: 'النموذج الذي يمثل البيانات في صورة جداول وعلاقات بينها هو:', options: ['النموذج العلاقي', 'النموذج الهرمي', 'النموذج الشبكي', 'نموذج الكائنات'], correct: 0, why: 'النموذج العلاقي بيمثل البيانات كجداول (علاقات) وكل صف فيه سجل، وعليه اتبنت لغة SQL.' },
        { lesson: 'l2', topic: 'بنية الجدول', text: 'في النموذج العلاقي يمثل الصف الواحد:', options: ['سجلاً واحداً يمثل كياناً', 'حقلاً واحداً من حقول الجدول', 'الجدول بأكمله', 'العلاقة بين جدولين'], correct: 0, why: 'الصف = سجل واحد يمثل كياناً، والعمود = خاصية، ومجموع الصفوف بيكوّن الجدول.' },
        { lesson: 'l4', topic: 'المفتاح الأساسي', text: 'المفتاح الأساسي (Primary Key) يجب أن يكون:', options: ['فريداً وغير فارغ في كل صف', 'قابلاً للتكرار بين الصفوف', 'فارغاً في بعض الصفوف', 'مشفّراً دائماً'], correct: 0, why: 'المفتاح الأساسي لازم يكون فريد وغير فارغ عشان يحدد كل صف تحديداً واحداً وميتكررش.' },
        { lesson: 'l4', topic: 'المفتاح الأجنبي', text: 'يُستخدم المفتاح الأجنبي (Foreign Key) في:', options: ['ربط جدول بجدول آخر وفرض السلامة المرجعية', 'تشفير بيانات الجدول', 'ترتيب الصفوف تلقائياً', 'تسريع الطباعة'], correct: 0, why: 'المفتاح الأجنبي بيشاور على مفتاح أساسي في جدول تاني، وهو اللي بيفرض السلامة المرجعية بين الجدولين.' },
        { lesson: 'l2', topic: 'أنواع العلاقات', text: 'أي مما يلي مثال على علاقة متعدد إلى متعدد؟', options: ['الطلاب والمقررات', 'الطالب ورقمه الجامعي', 'الفاتورة وبنودها', 'الموظف وقسمه'], correct: 0, why: 'الطالب بيدرس أكثر من مقرر والمقرر بيدرسه أكثر من طالب، فدي علاقة متعدد إلى متعدد ومحتاجة جدول ربط.' },
    ],
    q3: [
        { lesson: 'l3', topic: 'الصورة الثانية (2NF)', text: 'أي صورة تطبيع تمنع الاعتماد الجزئي على جزء من المفتاح المركب؟', options: ['الصورة الثانية (2NF)', 'الصورة الأولى (1NF)', 'الصورة الثالثة (3NF)', 'لا حاجة لأي صورة في هذه الحالة'], correct: 0, why: 'الصورة الثانية (2NF) بتشيل الاعتماد الجزئي: مفيش عمود غير مفتاحي يعتمد على جزء من المفتاح المركب بس.' },
        { lesson: 'l8', topic: 'الاعتماد المتعدي (Transitive Dependency)', text: 'حذف الاعتماد المتعدي بين الحقول يحقق:', options: ['الصورة الثالثة (3NF)', 'الصورة الأولى (1NF)', 'الصورة الثانية (2NF)', 'لا علاقة للتطبيع بهذا النوع من الاعتماد'], correct: 0, why: 'الصورة الثالثة (3NF) بتشيل الاعتماد المتعدي: مفيش عمود غير مفتاحي يعتمد على عمود غير مفتاحي تاني.' },
        { lesson: 'l7', topic: 'التطبيع خطوة بخطوة', text: 'الخطوة الأولى في تطبيع الجدول هي:', options: ['إزالة المجموعات المتكررة وجعل كل خلية قيمة واحدة', 'حذف جميع المفاتيح الأجنبية', 'تقسيم الجدول إلى ملفين نصيين', 'إنشاء فهرس لكل عمود'], correct: 0, why: 'الخطوة الأولى هي الصورة الأولى: كل خلية قيمة واحدة ذرية ومفيش مجموعات متكررة.' },
        { lesson: 'l3', topic: 'الصورة الأولى (1NF)', text: 'الجدول في الصورة الأولى يجب أن:', options: ['تحتوي كل خلية فيه على قيمة ذرية واحدة', 'يحتوي عموداً لكل شهر من السنة', 'يخلو من المفاتيح الأساسية', 'يُقسم إلى جدولين على الأقل'], correct: 0, why: '1NF بتشترط قيمة ذرية في كل خلية، فمينفعش عمود فيه أكتر من قيمة ولا عمود لكل شهر.' },
        { lesson: 'l8', topic: 'المفاتيح المركبة', text: 'المفتاح المركب (Composite Key) هو:', options: ['مفتاح يتكون من أكثر من عمود معاً', 'مفتاح مشفّر بكلمة سر', 'عمودان لهما القيمة نفسها', 'مفتاح أساسي موجود في جدولين'], correct: 0, why: 'المفتاح المركب بيتكوّن من عمودين أو أكتر مع بعض، ومجموعهم هو اللي بيميز الصف.' },
    ],
    q4: [
        { lesson: 'l6', topic: 'أمر SELECT', text: 'أي أمر يُستخدم لاسترجاع البيانات من جدول؟', options: ['SELECT', 'UPDATE', 'DELETE', 'ALTER'], correct: 0, why: 'SELECT هي أمر الاسترجاع، أما UPDATE وDELETE فبيعدلوا أو يمسحوا، وALTER بيغيّر بنية الجدول.' },
        { lesson: 'l6', topic: 'شرط WHERE', text: 'أي بند يحدد الصفوف التي تعود بها نتيجة الاستعلام؟', options: ['WHERE', 'ORDER BY', 'GROUP BY', 'FROM'], correct: 0, why: 'WHERE بيفلتر الصفوف قبل ما النتيجة ترجع، أما ORDER BY بيرتب وGROUP BY بيجمّع.' },
        { lesson: 'l6', topic: 'الدوال التجميعية', text: 'أي دالة تُرجع عدد الصفوف؟', options: ['COUNT()', 'SUM()', 'AVG()', 'MAX()'], correct: 0, why: 'COUNT() بترجع عدد الصفوف، وSUM وAVG وMAX بتحسب على قيم عمود معين.' },
        { lesson: 'l6', topic: 'الربط بين الجداول', text: 'أي بند يُستخدم لربط جدولين في استعلام واحد؟', options: ['JOIN', 'LIKE', 'LIMIT', 'DISTINCT'], correct: 0, why: 'JOIN بيربط جدولين على شرط مشترك، فبتقدر تجيب بيانات من الجدولين في استعلام واحد.' },
        { lesson: 'l6', topic: 'إضافة البيانات', text: 'أي أمر يُستخدم لإضافة صف جديد إلى جدول؟', options: ['INSERT INTO', 'CREATE TABLE', 'DROP TABLE', 'SELECT INTO'], correct: 0, why: 'INSERT INTO بتضيف صف جديد، وCREATE TABLE بتنشئ جدول، وDROP TABLE بتمسحه.' },
    ],
    q5: [
        { lesson: 'l5', topic: 'عناصر مخطط الكيانات', text: 'في مخطط الكيانات (ERD) يمثل المستطيل:', options: ['كياناً', 'علاقة', 'خاصية', 'مفتاحاً أجنبياً'], correct: 0, why: 'المستطيل في مخطط الكيانات بيمثل كياناً، والمعيّن علاقة، والبيضاوي خاصية.' },
        { lesson: 'l5', topic: 'عناصر مخطط الكيانات', text: 'الشكل المعيّن (Diamond) في مخطط الكيانات يمثل:', options: ['علاقة بين كيانين', 'كياناً', 'خاصية', 'جدولاً مؤقتاً'], correct: 0, why: 'المعيّن بيمثل العلاقة بين كيانين، وبيتكتب عليه نوع العلاقة (1:1 أو 1:N أو M:N).' },
        { lesson: 'l5', topic: 'عناصر مخطط الكيانات', text: 'الشكل البيضاوي في مخطط الكيانات يمثل:', options: ['خاصية (Attribute)', 'كياناً', 'علاقة', 'مفتاحاً أساسياً'], correct: 0, why: 'البيضاوي بيمثل خاصية للكيان، والمفتاح الأساسي بيتحط تحته خط في المخطط.' },
        { lesson: 'l4', topic: 'السلامة المرجعية', text: 'قيد السلامة المرجعية يمنع:', options: ['حذف أب له أبناء مرتبطون به', 'إضافة صف جديد إلى الجدول', 'تعديل قيمة في عمود نصي', 'إنشاء فهرس على المفتاح الأساسي'], correct: 0, why: 'السلامة المرجعية بتمنع حذف أب ليه أبناء مرتبطين بيه، أو بتفرض حذف متتابع لو ده متعرّف.' },
        { lesson: 'l4', topic: 'المفاتيح والقيود', text: 'أي قيد يمنع تكرار القيمة في عمود معين؟', options: ['UNIQUE', 'NOT NULL', 'CHECK', 'DEFAULT'], correct: 0, why: 'UNIQUE بيمنع تكرار القيمة في العمود، وNOT NULL بيمنع الفراغ، وCHECK بيفرض شرط، وDEFAULT بيحط قيمة افتراضية.' },
    ],
};

export const questions: Question[] = quizzes.flatMap((quiz) =>
    (bank[quiz.id] || []).map((raw, index) => {
        const id = `${quiz.id}-q${index + 1}`;
        // Rotate the options per question so the correct answer is not always in the same position.
        const shift = (index + quiz.orderNo) % raw.options.length;
        const texts = raw.options.map((_, optionIndex) => raw.options[(optionIndex + shift) % raw.options.length]);
        const correctIndex = (raw.correct - shift + raw.options.length) % raw.options.length;
        return {
            id,
            quizId: quiz.id,
            lessonId: raw.lesson,
            topic: raw.topic,
            text: raw.text,
            options: texts.map((text, optionIndex) => ({ id: `${id}-o${optionIndex + 1}`, text })),
            correctOptionId: `${id}-o${correctIndex + 1}`,
            explanation: raw.why,
        };
    })
);

const teacher: User = {
    id: 'u-teacher',
    name: 'د. محمد مسعد',
    email: 'mosad@std.asu.edu.eg',
    password: 'mostawa2026',
    role: 'teacher',
    title: 'أستاذ مساعد',
    department: 'قسم نظم المعلومات',
    status: 'active',
    createdAt: '2026-09-01T09:00:00.000Z',
};

type SeedStudent = {
    id: string; name: string; email: string; studentNo: string; status: 'active' | 'pending' | 'rejected';
    requestedDaysAgo: number; note?: string;
};

const seedStudents: SeedStudent[] = [
    { id: 'u-mazen', name: 'مازن أحمد', email: 'mazen.ahmad@std.asu.edu.eg', studentNo: '20240123', status: 'active', requestedDaysAgo: 40 },
    { id: 'u-sara', name: 'اسراء محمد', email: 'esraa.mohamed@std.asu.edu.eg', studentNo: '20240211', status: 'active', requestedDaysAgo: 39 },
    { id: 'u-ahmed', name: 'يوسف السيد', email: 'youssef.elsayed@std.asu.edu.eg', studentNo: '20240227', status: 'active', requestedDaysAgo: 38 },
    { id: 'u-menna', name: 'يوسف فؤاد', email: 'youssef.fouad@std.asu.edu.eg', studentNo: '20240233', status: 'active', requestedDaysAgo: 38 },
    { id: 'u-karim', name: 'مرام حسين', email: 'maram.hussein@std.asu.edu.eg', studentNo: '20240240', status: 'active', requestedDaysAgo: 37 },
    { id: 'u-nourhan', name: 'نورهان حسن', email: 'nourhan.hassan@std.asu.edu.eg', studentNo: '20240311', status: 'pending', requestedDaysAgo: 1 },
    { id: 'u-omar', name: 'عمر خالد', email: 'omar.khaled@std.asu.edu.eg', studentNo: '20240318', status: 'pending', requestedDaysAgo: 1 },
    { id: 'u-heba', name: 'هبة الله سيد', email: 'heba.sayed@std.asu.edu.eg', studentNo: '20240322', status: 'pending', requestedDaysAgo: 2 },
    { id: 'u-youssef', name: 'يوسف إبراهيم', email: 'youssef.ibrahim@std.asu.edu.eg', studentNo: '20240330', status: 'pending', requestedDaysAgo: 2 },
    { id: 'u-reem', name: 'ريم أشرف', email: 'reem.ashraf@std.asu.edu.eg', studentNo: '20240335', status: 'pending', requestedDaysAgo: 3 },
];

export const users: User[] = [
    teacher,
    ...seedStudents.map((student, index) => ({
        id: student.id,
        name: student.name,
        email: student.email,
        password: 'mostawa2026',
        role: 'student' as const,
        studentNo: student.studentNo,
        group: index % 2 === 0 ? 'المجموعة أ' : 'المجموعة ب',
        status: student.status,
        createdAt: daysAgo(student.requestedDaysAgo),
    })),
];

export const enrollments: Enrollment[] = seedStudents.map((student) => ({
    id: `e-${student.id}`,
    studentId: student.id,
    courseId: 'c1',
    status: student.status === 'active' ? 'approved' : student.status === 'rejected' ? 'rejected' : 'pending',
    requestedAt: daysAgo(student.requestedDaysAgo),
    decidedAt: student.status === 'active' ? daysAgo(student.requestedDaysAgo - 0.5) : undefined,
    decidedBy: student.status === 'active' ? 'د. محمد مسعد' : undefined,
    decisionNote: student.note,
}));

function daysAgo(days: number): string {
    const base = Date.UTC(2026, 11, 12, 9, 0, 0);
    return new Date(base - days * 86400000).toISOString();
}

function makeAttempt(studentId: string, quizId: string, attemptNo: number, correctIndexes: number[], daysBack: number, minutes: number): Attempt {
    const quiz = quizzes.find((item) => item.id === quizId)!;
    const quizQuestions = questions.filter((item) => item.quizId === quizId);
    const answers = quizQuestions.map((question, index) => {
        const isCorrect = correctIndexes.includes(index);
        const optionId = isCorrect
            ? question.correctOptionId
            : question.options.find((option) => option.id !== question.correctOptionId)!.id;
        return { questionId: question.id, optionId, correct: isCorrect };
    });
    const correctCount = answers.filter((answer) => answer.correct).length;
    const score = Math.round((correctCount / quizQuestions.length) * 100);
    const started = daysAgo(daysBack);
    return {
        id: `a-${studentId}-${quizId}-${attemptNo}`,
        studentId,
        quizId,
        attemptNo,
        startedAt: started,
        submittedAt: started,
        score,
        passed: score >= quiz.passScore,
        status: 'submitted',
        durationSec: minutes * 60,
        answers,
    };
}

export const attempts: Attempt[] = [
    makeAttempt('u-mazen', 'q1', 1, [0, 1, 3], 18, 9),
    makeAttempt('u-mazen', 'q1', 2, [0, 1, 2, 3], 12, 8),
    makeAttempt('u-mazen', 'q2', 1, [0, 1, 2, 3, 4], 9, 7),
    makeAttempt('u-mazen', 'q3', 1, [0, 2], 4, 9),
    makeAttempt('u-mazen', 'q3', 2, [0, 1, 4], 2, 8),
    makeAttempt('u-menna', 'q1', 1, [0, 1, 2, 3, 4], 15, 6),
    makeAttempt('u-menna', 'q2', 1, [0, 1, 2, 4], 13, 7),
    makeAttempt('u-menna', 'q3', 1, [0, 1, 2, 3], 10, 8),
    makeAttempt('u-menna', 'q4', 1, [0, 1, 3, 4], 6, 9),
    makeAttempt('u-sara', 'q1', 1, [0, 1, 2, 3], 14, 9),
    makeAttempt('u-sara', 'q2', 1, [0, 1, 2], 11, 10),
    makeAttempt('u-sara', 'q3', 1, [0, 1, 2, 4], 5, 8),
    makeAttempt('u-karim', 'q1', 1, [0, 1, 2], 13, 10),
    makeAttempt('u-karim', 'q2', 1, [0, 1, 3], 12, 9),
    makeAttempt('u-karim', 'q3', 1, [0, 2, 3], 7, 10),
    makeAttempt('u-ahmed', 'q1', 1, [0, 1, 2], 16, 10),
    makeAttempt('u-ahmed', 'q2', 1, [0, 3], 11, 10),
];

export const demoCredentials = {
    student: { email: 'mazen.ahmad@std.asu.edu.eg', password: 'mostawa2026' },
    teacher: { email: 'mosad@std.asu.edu.eg', password: 'mostawa2026' },
};
