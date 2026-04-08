import { Injectable } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import prisma from '../../common/prisma';
import { getOnChainPoolStats } from '../../common/blockchain';
import { Prisma } from '@prisma/client';

@Injectable()
export class DashboardService {
  async getOverview() {
    const [totalPolicies, activePolicies, totalClaims, pendingClaims, totalMembers] =
      await Promise.all([
        prisma.policy.count(),
        prisma.policy.count({ where: { status: 'ACTIVE' } }),
        prisma.claim.count(),
        prisma.claim.count({ where: { status: 'VOTING' } }),
        prisma.member.count(),
      ]);

    const premiumSum = await prisma.premiumPayment.aggregate({
      _sum: { amount: true },
    });

    const claimPayouts = await prisma.claim.aggregate({
      _sum: { amount: true },
      where: { status: 'APPROVED' },
    });

    const onChain = await getOnChainPoolStats();

    return {
      totalMembers,
      totalPolicies,
      activePolicies,
      totalClaims,
      pendingClaims,
      totalPremiumsCollected: premiumSum._sum.amount?.toString() || '0',
      totalClaimsPaidOut: claimPayouts._sum.amount?.toString() || '0',
      onChain: {
        totalMembers: onChain.totalMembers,
        totalPremiums: onChain.totalPremiums.toString(),
        totalCoverage: onChain.totalCoverage.toString(),
      },
    };
  }

  async getSolvencyMetrics() {
    const onChain = await getOnChainPoolStats();

    const totalPremiums = Number(onChain.totalPremiums);
    const totalCoverage = Number(onChain.totalCoverage);

    const approvedClaims = await prisma.claim.aggregate({
      _sum: { amount: true },
      where: { status: 'APPROVED' },
    });
    const totalPayouts = Number(approvedClaims._sum.amount || 0);

    const availableReserves = totalPremiums - totalPayouts;
    const reserveRatio = totalCoverage > 0 ? (availableReserves / totalCoverage) * 100 : 0;
    const lossRatio = totalPremiums > 0 ? (totalPayouts / totalPremiums) * 100 : 0;

    return {
      totalPremiums: totalPremiums.toFixed(4),
      totalCoverage: totalCoverage.toFixed(4),
      totalPayouts: totalPayouts.toFixed(4),
      availableReserves: availableReserves.toFixed(4),
      reserveRatio: reserveRatio.toFixed(2),
      lossRatio: lossRatio.toFixed(2),
      status: reserveRatio > 150 ? 'HEALTHY' : reserveRatio > 100 ? 'WARNING' : 'CRITICAL',
    };
  }

  async getSnapshots(days = 30) {
    const since = new Date();
    since.setDate(since.getDate() - days);

    return prisma.poolSnapshot.findMany({
      where: { timestamp: { gte: since } },
      orderBy: { timestamp: 'asc' },
    });
  }

  @Cron(CronExpression.EVERY_HOUR)
  async takeSnapshot() {
    const onChain = await getOnChainPoolStats();

    const approvedClaims = await prisma.claim.aggregate({
      _sum: { amount: true },
      where: { status: 'APPROVED' },
    });

    const totalPayouts = Number(approvedClaims._sum.amount || 0);
    const totalPremiums = Number(onChain.totalPremiums);
    const totalCoverage = Number(onChain.totalCoverage);
    const availableReserves = totalPremiums - totalPayouts;
    const reserveRatio = totalCoverage > 0 ? (availableReserves / totalCoverage) * 100 : 0;

    await prisma.poolSnapshot.create({
      data: {
        totalMembers: onChain.totalMembers,
        totalPremiums: new Prisma.Decimal(totalPremiums),
        totalCoverage: new Prisma.Decimal(totalCoverage),
        totalPayouts: new Prisma.Decimal(totalPayouts),
        reserveRatio: new Prisma.Decimal(reserveRatio),
      },
    });
  }

  async getClaimAnalytics() {
    const [total, approved, rejected, voting] = await Promise.all([
      prisma.claim.count(),
      prisma.claim.count({ where: { status: 'APPROVED' } }),
      prisma.claim.count({ where: { status: 'REJECTED' } }),
      prisma.claim.count({ where: { status: 'VOTING' } }),
    ]);

    return {
      total,
      approved,
      rejected,
      voting,
      approvalRate: total > 0 ? ((approved / total) * 100).toFixed(2) : '0',
    };
  }
}
