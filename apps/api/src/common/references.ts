import { BadRequestException, NotFoundException } from '@nestjs/common';
import { isUUID } from 'class-validator';

// Validate before building nested Prisma writes. An undefined ID would omit a filter.
export function referenceIds(ids: string[]) {
  if (!Array.isArray(ids) || ids.some(id => !isUUID(id))) {
    throw new BadRequestException('Expected an array of UUIDs');
  }
  return [...new Set(ids.map(id => id.toLowerCase()))];
}

export async function requireReferences(ids: string[], count: (ids: string[]) => Promise<number>) {
  const unique = referenceIds(ids);
  if (unique.length !== ids.length) throw new BadRequestException('Duplicate references');
  if (unique.length && await count(unique) !== unique.length) {
    throw new NotFoundException('Referenced record not found');
  }
}
