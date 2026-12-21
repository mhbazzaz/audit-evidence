export function scopedWhere<T extends Record<string, unknown>>(
  organizationId: string,
  where: T = {} as T,
): T & { organizationId: string } {
  return { ...where, organizationId };
}
