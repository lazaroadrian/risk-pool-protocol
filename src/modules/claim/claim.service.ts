import { Injectable } from '@nestjs/common';
import prisma from '../../common/prisma';
import { ClaimStatus, Prisma } from '@prisma/client';

@Injectable()
export class ClaimService {
  async submitClaim(data: {
    onChainId: number;
    policyId: string;
    amount: number;
    description: string;
    attestationHash: string;
    votingDeadline: Date;
    txHash?: string;
  }) {
    return prisma.claim.create({
      data: {
        onChainId: data.onChainId,
        policyId: data.policyId,
        amount: new Prisma.Decimal(data.amount),
        description: data.description,
        attestationHash: data.attestationHash,
        votingDeadline: data.votingDeadline,
        txHash: data.txHash,
      },
    });
  }

  async getClaim(id: string) {
    return prisma.claim.findUnique({
      where: { id },
      include: { policy: { include: { member: true } }, votes: true },
    });
  }

  async listClaims(options: { status?: ClaimStatus; page: number; limit: number }) {
    const where: Prisma.ClaimWhereInput = {
      ...(options.status ? { status: options.status } : {}),
    };

    const [data, total] = await Promise.all([
      prisma.claim.findMany({
        where,
        include: {
          policy: { select: { coverageType: true, member: { select: { walletAddress: true } } } },
        },
        orderBy: { createdAt: 'desc' },
        skip: (options.page - 1) * options.limit,
        take: options.limit,
      }),
      prisma.claim.count({ where }),
    ]);

    return { data, total };
  }

  async recordVote(claimId: string, voter: string, voteType: string, weight: number, txHash?: string) {
    await prisma.claimVote.create({
      data: {
        claimId,
        voter: voter.toLowerCase(),
        voteType,
        weight: new Prisma.Decimal(weight),
        txHash,
      },
    });

    // Update vote counts
    if (voteType === 'APPROVE') {
      await prisma.claim.update({
        where: { id: claimId },
        data: { votesFor: { increment: 1 } },
      });
    } else {
      await prisma.claim.update({
        where: { id: claimId },
        data: { votesAgainst: { increment: 1 } },
      });
    }
  }

  async resolveClaim(claimId: string, status: ClaimStatus) {
    return prisma.claim.update({
      where: { id: claimId },
      data: { status, resolvedAt: new Date() },
    });
  }

  async getClaimHistory(policyId: string) {
    return prisma.claim.findMany({
      where: { policyId },
      include: { votes: true },
      orderBy: { createdAt: 'desc' },
    });
  }
}
