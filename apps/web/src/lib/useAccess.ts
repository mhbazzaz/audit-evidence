import { useQuery } from '@tanstack/react-query';
import { api } from './api';
import { can, type Me, type PermissionCode } from './access';

export function useAccess() {
  const me = useQuery({
    queryKey: ['me'],
    queryFn: () => api<Me>('/auth/me'),
  });
  const permissions = me.data?.permissions;
  return {
    me,
    ready: me.isSuccess && Array.isArray(permissions),
    permissions: permissions ?? [],
    can: (code: PermissionCode | PermissionCode[]) => can(permissions, code),
  };
}
