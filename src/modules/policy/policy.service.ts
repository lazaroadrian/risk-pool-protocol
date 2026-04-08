import { Injectable } from '@nestjs/common';
import prisma from '../../common/prisma';
import { PolicyStatus, Prisma } from '@prisma/client';

@Injectable()
export class PolicyService {
  async createPolicy(data: {
    onChainId: number;
    walletAddress: string;
    premiumAmount: number;
    coverageAmount: number;
    coverageType: string;
    startDate: Date;
    endDate: Date;
    txHash?: string;
  }) {
    const member = await prisma.member.upsert({
      where: { walletAddress: data.walletAddress.toLowerCase() },
      update: { totalPremiums: { increment: data.premiumAmount } },
      create: {
        walletAddress: data.walletAddress.toLowerCase(),
        totalPremiums: new Prisma.Decimal(data.premiumAmount),
      },
    });

    return prisma.policy.create({
      data: {
        onChainId: data.onChainId,
        memberId: member.id,
        premiumAmount: new Prisma.Decimal(data.premiumAmount),
        coverageAmount: new Prisma.Decimal(data.coverageAmount),
        coverageType: data.coverageType,
        startDate: data.startDate,
        endDate: data.endDate,
        txHash: data.txHash,
      },
    });
  }

  async getPolicy(id: string) {
    return prisma.policy.findUnique({
      where: { id },
      include: { member: true, claims: true, premiums: { orderBy: { paidAt: 'desc' } } },
    });
  }

  async getPolicyByChainId(onChainId: number) {
    return prisma.policy.findUnique({
      where: { onChainId },
      include: { member: true, claims: true },
    });
  }

  async getMemberPolicies(walletAddress: string) {
    const member = await prisma.member.findUnique({
      where: { walletAddress: walletAddress.toLowerCase() },
    });
    if (!member) return [];

    return prisma.policy.findMany({
      where: { memberId: member.id },
      include: { claims: true, premiums: { take: 5, orderBy: { paidAt: 'desc' } } },
      orderBy: { createdAt: 'desc' },
    });
  }

  async recordPremiumPayment(policyId: string, amount: number, txHash?: string) {
    return prisma.premiumPayment.create({
      data: {
        policyId,
        amount: new Prisma.Decimal(amount),
        txHash,
        paidAt: new Date(),
      },
    });
  }

  async listPolicies(options: {
    status?: PolicyStatus;
    page: number;
    limit: number;
  }) {
    const where: Prisma.PolicyWhereInput = {
      ...(options.status ? { status: options.status } : {}),
    };

    const [data, total] = await Promise.all([
      prisma.policy.findMany({
        where,
        include: { member: { select: { walletAddress: true } } },
        orderBy: { createdAt: 'desc' },
        skip: (options.page - 1) * options.limit,
        take: options.limit,
      }),
      prisma.policy.count({ where }),
    ]);

    return { data, total };
  }
}
