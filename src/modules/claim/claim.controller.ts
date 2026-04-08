import { Controller, Get, Post, Body, Param, Query, HttpException, HttpStatus } from '@nestjs/common';
import { ClaimService } from './claim.service';
import { ClaimStatus } from '@prisma/client';

@Controller('claims')
export class ClaimController {
  constructor(private readonly claimService: ClaimService) {}

  @Post()
  async submitClaim(
    @Body()
    body: {
      onChainId: number;
      policyId: string;
      amount: number;
      description: string;
      attestationHash: string;
      votingDeadlineDays: number;
      txHash?: string;
    },
  ) {
    const deadline = new Date();
    deadline.setDate(deadline.getDate() + body.votingDeadlineDays);

    return this.claimService.submitClaim({
      onChainId: body.onChainId,
      policyId: body.policyId,
      amount: body.amount,
      description: body.description,
      attestationHash: body.attestationHash,
      votingDeadline: deadline,
      txHash: body.txHash,
    });
  }

  @Get()
  async listClaims(
    @Query('status') status?: ClaimStatus,
    @Query('page') page = '1',
    @Query('limit') limit = '20',
  ) {
    return this.claimService.listClaims({
      status,
      page: parseInt(page, 10),
      limit: Math.min(parseInt(limit, 10), 100),
    });
  }

  @Get(':id')
  async getClaim(@Param('id') id: string) {
    const claim = await this.claimService.getClaim(id);
    if (!claim) {
      throw new HttpException('Claim not found', HttpStatus.NOT_FOUND);
    }
    return claim;
  }

  @Get('policy/:policyId')
  async getClaimHistory(@Param('policyId') policyId: string) {
    return this.claimService.getClaimHistory(policyId);
  }

  @Post(':id/vote')
  async voteClaim(
    @Param('id') id: string,
    @Body() body: { voter: string; voteType: 'APPROVE' | 'REJECT'; weight: number; txHash?: string },
  ) {
    const claim = await this.claimService.getClaim(id);
    if (!claim) {
      throw new HttpException('Claim not found', HttpStatus.NOT_FOUND);
    }
    if (claim.status !== 'VOTING') {
      throw new HttpException('Claim is not in voting phase', HttpStatus.BAD_REQUEST);
    }
    if (new Date() > claim.votingDeadline) {
      throw new HttpException('Voting deadline has passed', HttpStatus.BAD_REQUEST);
    }

    await this.claimService.recordVote(id, body.voter, body.voteType, body.weight, body.txHash);
    return { success: true };
  }

  @Post(':id/resolve')
  async resolveClaim(
    @Param('id') id: string,
    @Body() body: { status: 'APPROVED' | 'REJECTED' },
  ) {
    const claim = await this.claimService.getClaim(id);
    if (!claim) {
      throw new HttpException('Claim not found', HttpStatus.NOT_FOUND);
    }

    return this.claimService.resolveClaim(id, body.status as ClaimStatus);
  }
}
