import { useCallback, useEffect, useState } from 'react';
import { collection, getDocs, limit, orderBy, query, where } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase.ts';
import type {
  AcademicYear,
  EducationalResource,
  EducationSystem,
  Grade,
  PlatformCatalog,
  ResourceCategory,
  School,
  Specialization,
  Subject,
} from '../types.ts';

const EMPTY_CATALOG: PlatformCatalog = {
  systems: [],
  schools: [],
  grades: [],
  specializations: [],
  academicYears: [],
  subjects: [],
  categories: [],
};

export function useCatalog(isAdmin: boolean) {
  const [catalog, setCatalog] = useState<PlatformCatalog>(EMPTY_CATALOG);
  const [resources, setResources] = useState<EducationalResource[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [sysSnap, schSnap, grSnap, spSnap, yrSnap, subSnap, catSnap] = await Promise.all([
        getDocs(query(collection(db, 'educationSystems'), orderBy('sortOrder', 'asc'), limit(50))),
        getDocs(query(collection(db, 'schools'), limit(100))),
        getDocs(query(collection(db, 'grades'), orderBy('level', 'asc'), limit(100))),
        getDocs(query(collection(db, 'specializations'), limit(100))),
        getDocs(query(collection(db, 'academicYears'), limit(30))),
        getDocs(query(collection(db, 'subjects'), limit(150))),
        getDocs(query(collection(db, 'resourceCategories'), limit(30))),
      ]);

      setCatalog({
        systems: sysSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<EducationSystem, 'id'>) })),
        schools: schSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<School, 'id'>) })),
        grades: grSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Grade, 'id'>) })),
        specializations: spSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Specialization, 'id'>) })),
        academicYears: yrSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AcademicYear, 'id'>) })),
        subjects: subSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Subject, 'id'>) })),
        categories: catSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ResourceCategory, 'id'>) })),
      });

      const resQuery = isAdmin
        ? query(collection(db, 'resources'), limit(150))
        : query(collection(db, 'resources'), where('published', '==', true), limit(150));

      const resSnap = await getDocs(resQuery);
      const list = resSnap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<EducationalResource, 'id'>),
      }));
      setResources(list);
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.LIST, 'catalog/resources');
      } catch {
        setError('تعذّر تحميل بيانات المكتبة التعليمية حالياً. يرجى إعادة المحاولة.');
      }
    } finally {
      setLoading(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  return { catalog, resources, loading, error, refresh: loadAll };
}
