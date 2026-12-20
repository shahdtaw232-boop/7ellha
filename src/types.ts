export type UserRole = 'student' | 'admin';

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  role: 'student';
  educationSystemId?: string;
  gradeId?: string;
  specializationId?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface EducationSystem {
  id: string;
  nameAr: string;
  code: string;
  description: string;
  sortOrder: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface School {
  id: string;
  nameAr: string;
  systemId: string;
  schoolType: string;
  governorate?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Grade {
  id: string;
  nameAr: string;
  systemId: string;
  level: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Specialization {
  id: string;
  nameAr: string;
  systemId: string;
  description?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AcademicYear {
  id: string;
  label: string;
  isCurrent: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Subject {
  id: string;
  nameAr: string;
  systemId: string;
  gradeId?: string;
  specializationId?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ResourceCategory {
  id: string;
  nameAr: string;
  code: string;
  createdAt?: unknown;
}

export type ResourceTerm = 'first' | 'second' | 'full';
export type ResourceKind = 'pdf' | 'image' | 'text' | 'video';

export interface EducationalResource {
  id: string;
  title: string;
  description?: string;
  systemId: string;
  schoolId?: string;
  gradeId: string;
  specializationId?: string;
  academicYearId: string;
  subjectId: string;
  categoryId: string;
  term: ResourceTerm;
  resourceKind: ResourceKind;
  fileId?: string;
  fileName?: string;
  mimeType?: string;
  sizeBytes?: number;
  pageCount?: number;
  indexedChunks?: number;
  videoUrl?: string;
  published: boolean;
  verifiedSource: boolean;
  uploadedBy: string;
  downloadCount: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface FavoriteRecord {
  id: string;
  userId: string;
  resourceId: string;
  resourceTitle: string;
  createdAt?: unknown;
}

export interface FinanceTransaction {
  id: string;
  userId: string;
  type: 'income' | 'expense';
  amount: number;
  category: string;
  description?: string;
  date: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface TaskItem {
  id: string;
  userId: string;
  title: string;
  notes?: string;
  dueDate?: string;
  priority: 'low' | 'medium' | 'high';
  completed: boolean;
  category?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PrivateDocument {
  id: string;
  userId: string;
  fileId: string;
  fileName: string;
  mimeType: string;
  sizeBytes?: number;
  extractedText: string;
  summary: string;
  keyPoints?: string;
  createdAt?: unknown;
}

export interface RAGCitation {
  resourceId: string;
  title: string;
  subjectName: string;
  pageNumber: number;
  sectionTitle: string;
  snippet: string;
}

export interface ShoppingSource {
  url: string;
  title: string;
}

export interface HomeRepairResponse {
  severity: 'low' | 'medium' | 'high';
  requiresTechnician: boolean;
  safetyWarning: string;
  possibleCauses: string[];
  steps: string[];
  toolsNeeded: string[];
}

export interface CentralRouterResponse {
  targetPage: PageId;
  targetLabel: string;
  explanation: string;
  suggestedQuery: string;
}

export type PageId =
  | 'home'
  | 'library'
  | 'ai-edu'
  | 'finance'
  | 'shopping'
  | 'home-repair'
  | 'documents'
  | 'organizer'
  | 'favorites'
  | 'profile'
  | 'admin'
  | 'auth';

export interface PlatformCatalog {
  systems: EducationSystem[];
  schools: School[];
  grades: Grade[];
  specializations: Specialization[];
  academicYears: AcademicYear[];
  subjects: Subject[];
  categories: ResourceCategory[];
}
