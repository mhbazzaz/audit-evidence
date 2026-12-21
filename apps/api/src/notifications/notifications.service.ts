import { Injectable } from '@nestjs/common';
import { PrismaService } from '../common/prisma.service';
import { translateNotificationTitle, type Locale } from '../common/locale';

@Injectable()
export class NotificationsService {
  constructor(private readonly prisma: PrismaService) {}

  async notify(input: {
    organizationId: string;
    userId: string;
    title: string;
    body: string;
    href?: string;
  }) {
    return this.prisma.notification.create({ data: input });
  }

  async list(organizationId: string, userId: string, locale: Locale = 'en') {
    const rows = await this.prisma.notification.findMany({
      where: { organizationId, userId },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    return rows.map((row) => ({ ...row, title: translateNotificationTitle(row.title, locale) }));
  }

  async markRead(organizationId: string, userId: string, id: string) {
    await this.prisma.notification.updateMany({
      where: { id, organizationId, userId },
      data: { status: 'READ' },
    });
    return { ok: true };
  }
}
