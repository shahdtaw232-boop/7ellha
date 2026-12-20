import { doc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase.ts';

// One-click explicit Admin setup for the Egyptian educational taxonomy structure.
// NOTE: Does NOT create any fake textbooks — only real Egyptian systems, grades, departments, years, categories, and subjects.
export async function initializeEgyptianCatalog(): Promise<void> {
  const batch = writeBatch(db);
  const now = serverTimestamp();

  const systems = [
    {
      id: 'sys_general',
      nameAr: 'الثانوية العامة',
      code: 'general-secondary',
      description: 'التعليم الثانوي العام المصري بشعبتيه العلمية والأدبية.',
      sortOrder: 1,
    },
    {
      id: 'sys_industrial',
      nameAr: 'الثانوي الفني الصناعي',
      code: 'industrial-tech',
      description: 'التعليم الفني الصناعي نظام 3 و5 سنوات بتخصصات الكهرباء والميكانيكا والإلكترونيات.',
      sortOrder: 2,
    },
    {
      id: 'sys_commercial',
      nameAr: 'الثانوي الفني التجاري',
      code: 'commercial-tech',
      description: 'التعليم الفني التجاري وتخصصات المحاسبة والتسويق والتأمينات والإدارة.',
      sortOrder: 3,
    },
    {
      id: 'sys_agricultural',
      nameAr: 'الثانوي الفني الزراعي',
      code: 'agricultural-tech',
      description: 'التعليم الفني الزراعي وتخصصات الإنتاج النباتي والحيواني والصناعات الغذائية.',
      sortOrder: 4,
    },
    {
      id: 'sys_applied',
      nameAr: 'التعليم التطبيقي والمهني',
      code: 'applied-vocational',
      description: 'مدارس التكنولوجيا التطبيقية والتعليم المزدوج والتدريب المهني المتخصص.',
      sortOrder: 5,
    },
  ];

  for (const s of systems) {
    batch.set(doc(db, 'educationSystems', s.id), { ...s, createdAt: now, updatedAt: now }, { merge: true });
  }

  const grades = [
    { id: 'gr_gen_1', nameAr: 'الصف الأول الثانوي', systemId: 'sys_general', level: 10 },
    { id: 'gr_gen_2', nameAr: 'الصف الثاني الثانوي', systemId: 'sys_general', level: 11 },
    { id: 'gr_gen_3', nameAr: 'الصف الثالث الثانوي', systemId: 'sys_general', level: 12 },
    { id: 'gr_ind_1', nameAr: 'الصف الأول الصناعي', systemId: 'sys_industrial', level: 10 },
    { id: 'gr_ind_2', nameAr: 'الصف الثاني الصناعي', systemId: 'sys_industrial', level: 11 },
    { id: 'gr_ind_3', nameAr: 'الصف الثالث الصناعي', systemId: 'sys_industrial', level: 12 },
    { id: 'gr_com_1', nameAr: 'الصف الأول التجاري', systemId: 'sys_commercial', level: 10 },
    { id: 'gr_com_2', nameAr: 'الصف الثاني التجاري', systemId: 'sys_commercial', level: 11 },
    { id: 'gr_com_3', nameAr: 'الصف الثالث التجاري', systemId: 'sys_commercial', level: 12 },
    { id: 'gr_agr_1', nameAr: 'الصف الأول الزراعي', systemId: 'sys_agricultural', level: 10 },
    { id: 'gr_agr_2', nameAr: 'الصف الثاني الزراعي', systemId: 'sys_agricultural', level: 11 },
    { id: 'gr_agr_3', nameAr: 'الصف الثالث الزراعي', systemId: 'sys_agricultural', level: 12 },
    { id: 'gr_app_1', nameAr: 'المستوى الأول التطبيقي', systemId: 'sys_applied', level: 10 },
    { id: 'gr_app_2', nameAr: 'المستوى الثاني التطبيقي', systemId: 'sys_applied', level: 11 },
    { id: 'gr_app_3', nameAr: 'المستوى الثالث التطبيقي', systemId: 'sys_applied', level: 12 },
  ];

  for (const g of grades) {
    batch.set(doc(db, 'grades', g.id), { ...g, createdAt: now, updatedAt: now }, { merge: true });
  }

  const specializations = [
    { id: 'sp_gen_sci', nameAr: 'علمي علوم', systemId: 'sys_general', description: 'شعبة الأحياء والجيولوجيا والكيمياء والفيزياء' },
    { id: 'sp_gen_math', nameAr: 'علمي رياضة', systemId: 'sys_general', description: 'شعبة الرياضيات البحتة والتطبيقية والفيزياء' },
    { id: 'sp_gen_lit', nameAr: 'أدبي', systemId: 'sys_general', description: 'شعبة التاريخ والجغرافيا وعلم النفس والفلسفة' },
    { id: 'sp_ind_elec', nameAr: 'كهرباء وإلكترونيات', systemId: 'sys_industrial', description: 'قسم التركيبات والمعدات الكهربية والإلكترونيات' },
    { id: 'sp_ind_mech', nameAr: 'ميكانيكا وإنتاج', systemId: 'sys_industrial', description: 'قسم التشغيل والصيانة الميكانيكية' },
    { id: 'sp_ind_auto', nameAr: 'سيارات ومعدات', systemId: 'sys_industrial', description: 'قسم صيانة وإصلاح السيارات' },
    { id: 'sp_com_acc', nameAr: 'محاسبة وتسويق', systemId: 'sys_commercial', description: 'شعبة المحاسبة المالية والتسويق' },
    { id: 'sp_agr_prod', nameAr: 'إنتاج نباتي وحيواني', systemId: 'sys_agricultural', description: 'تخصص البساتين والمحاصيل والإنتاج الحيواني' },
    { id: 'sp_app_it', nameAr: 'تكنولوجيا المعلومات والميكاترونيات', systemId: 'sys_applied', description: 'برامج الجدارات والتكنولوجيا التطبيقية' },
  ];

  for (const sp of specializations) {
    batch.set(doc(db, 'specializations', sp.id), { ...sp, createdAt: now, updatedAt: now }, { merge: true });
  }

  const years = [
    { id: 'yr_2025_2026', label: '2025/2026', isCurrent: false },
    { id: 'yr_2026_2027', label: '2026/2027', isCurrent: true },
  ];

  for (const y of years) {
    batch.set(doc(db, 'academicYears', y.id), { ...y, createdAt: now, updatedAt: now }, { merge: true });
  }

  const categories = [
    { id: 'cat_textbook', nameAr: 'كتاب دراسي', code: 'textbook' },
    { id: 'cat_summary', nameAr: 'ملخص ومذكرة', code: 'summary' },
    { id: 'cat_exam', nameAr: 'امتحانات ونماذج', code: 'exam' },
    { id: 'cat_practical', nameAr: 'دليل عملي وتدريب', code: 'practical' },
    { id: 'cat_video', nameAr: 'شرح مرئي (فيديو)', code: 'video' },
  ];

  for (const c of categories) {
    batch.set(doc(db, 'resourceCategories', c.id), { ...c, createdAt: now }, { merge: true });
  }

  const subjects = [
    { id: 'sub_arabic', nameAr: 'اللغة العربية', systemId: 'sys_general' },
    { id: 'sub_physics', nameAr: 'الفيزياء', systemId: 'sys_general' },
    { id: 'sub_chemistry', nameAr: 'الكيمياء', systemId: 'sys_general' },
    { id: 'sub_math', nameAr: 'الرياضيات', systemId: 'sys_general' },
    { id: 'sub_biology', nameAr: 'الأحياء', systemId: 'sys_general' },
    { id: 'sub_elec_fund', nameAr: 'أساسيات الكهرباء', systemId: 'sys_industrial' },
    { id: 'sub_tech_draw', nameAr: 'الرسم الفني', systemId: 'sys_industrial' },
    { id: 'sub_electronics', nameAr: 'الدوائر الإلكترونية', systemId: 'sys_industrial' },
    { id: 'sub_accounting', nameAr: 'المحاسبة المالية', systemId: 'sys_commercial' },
    { id: 'sub_marketing', nameAr: 'مبادئ التسويق', systemId: 'sys_commercial' },
    { id: 'sub_crops', nameAr: 'إنتاج المحاصيل', systemId: 'sys_agricultural' },
    { id: 'sub_prog_app', nameAr: 'تطبيقات الحاسب والبرمجة', systemId: 'sys_applied' },
  ];

  for (const sub of subjects) {
    batch.set(doc(db, 'subjects', sub.id), { ...sub, createdAt: now, updatedAt: now }, { merge: true });
  }

  const schools = [
    { id: 'sch_public_gen', nameAr: 'مدرسة ثانوية عامة حكومية', systemId: 'sys_general', schoolType: 'حكومي', governorate: 'القاهرة' },
    { id: 'sch_tech_ind', nameAr: 'مدرسة صناعية متقدمة (نظام 3/5 سنوات)', systemId: 'sys_industrial', schoolType: 'فني صناعي', governorate: 'الجيزة' },
    { id: 'sch_tech_com', nameAr: 'مدرسة فنية تجارية', systemId: 'sys_commercial', schoolType: 'فني تجاري', governorate: 'الإسكندرية' },
    { id: 'sch_applied_tech', nameAr: 'مدرسة تكنولوجيا تطبيقية', systemId: 'sys_applied', schoolType: 'تطبيقي', governorate: 'القاهرة' },
  ];

  for (const sch of schools) {
    batch.set(doc(db, 'schools', sch.id), { ...sch, createdAt: now, updatedAt: now }, { merge: true });
  }

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'educationSystems');
  }
}
