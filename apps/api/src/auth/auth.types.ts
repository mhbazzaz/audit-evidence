export interface AuthUser {
  id: string;
  organizationId: string;
  email: string;
  displayName: string;
  permissions: string[];
  roles: string[];
  clearanceRank?: number;
  primaryUnitId?: string | null;
}
