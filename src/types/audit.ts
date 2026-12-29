export type AuditCategory = 'marks' | 'students' | 'exams' | 'users' | 'schools' | 'settings';

export type AuditAction =
  | 'marks_updated'
  | 'marks_cleared'
  | 'remark_updated'
  | 'student_added'
  | 'student_updated'
  | 'student_deleted'
  | 'subject_changed'
  | 'exam_status_changed'
  | 'user_created'
  | 'user_updated'
  | 'user_deleted'
  | 'password_changed'
  | 'school_created'
  | 'school_updated'
  | 'school_deleted'
  | 'school_restored'
  | 'settings_updated';

export interface AuditLogEntry {
  id: string;
  schoolId: string | null;
  schoolName?: string;
  timestamp: string;
  actorId: string;
  actorName: string;
  actorUsername: string;
  actorRole: string;
  category: AuditCategory;
  action: AuditAction;
  summary: string;
  details?: string[];
  offlineSynced?: boolean;
}

export interface CloudSyncStatus {
  pendingCloudSync: boolean;
  pendingChangesCount: number;
  lastMutationAt: string | null;
  lastMutationReason: string;
  lastCloudSyncAt: string | null;
}
