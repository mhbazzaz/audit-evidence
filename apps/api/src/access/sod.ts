import { ForbiddenException } from '@nestjs/common';
import { PrismaService } from '../common/prisma.service';
import { AuthUser } from '../auth/auth.types';

export async function assertIndependentReview(
  prisma: PrismaService,
  user: AuthUser,
  input: { ownerId: string; submittedById?: string | null },
) {
  const principals = [input.ownerId, input.submittedById].filter((id): id is string => Boolean(id));
  if (!principals.includes(user.id)) return;
  throw new ForbiddenException('Reviewers cannot approve their own submissions');
}
