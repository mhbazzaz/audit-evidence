export function scopedWhere<T extends Record<string, unknown>>(
  organizationId: string,
  where: T = {} as T,
): T & { organizationId: string } {
  return { ...where, organizationId };
}

export function assertSameTenant(resourceOrgId: string, actorOrgId: string): void {
  if (resourceOrgId !== actorOrgId) {
    const error = new Error('Not found');
    (error as Error & { status: number }).status = 404;
    throw error;
  }
}
