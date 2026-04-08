import { Controller, Get, Post, Body, Param, Query, HttpException, HttpStatus } from '@nestjs/common';
import { PolicyService } from './policy.service';
import { PolicyStatus } from '@prisma/client';

@Controller('policies')
export class PolicyController {
  constructor(private readonly policyService: PolicyService) {}

  @Post()
  async createPolicy(@Body() body: {
    onChainId: number;
    walletAddress: string;
    premiumAmount: number;
    coverageAmount: number;
    coverageType: string;
    durationDays: number;
    txHash?: string;
  }) {
    const startDate = new Date();
    const endDate = new Date(Date.now() + body.durationDays * 24 * 3600000);

    const policy = await this.policyService.createPolicy({
      ...body,
      startDate,
      endDate,
    });

    return { data: policy };
  }

  @Get()
  async listPolicies(
    @Query('status') status?: PolicyStatus,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const result = await this.policyService.listPolicies({
      status,
      page: Math.max(1, parseInt(page || '1', 10)),
      limit: Math.min(100, parseInt(limit || '20', 10)),
    });

    return {
      data: result.data,
      pagination: { total: result.total, page: parseInt(page || '1', 10) },
    };
  }

  @Get('member/:address')
  async getMemberPolicies(@Param('address') address: string) {
    const policies = await this.policyService.getMemberPolicies(address);
    return { data: policies };
  }

  @Get(':id')
  async getPolicy(@Param('id') id: string) {
    const policy = await this.policyService.getPolicy(id);
    if (!policy) throw new HttpException('Policy not found', HttpStatus.NOT_FOUND);
    return { data: policy };
  }

  @Post(':id/premium')
  async payPremium(
    @Param('id') id: string,
    @Body() body: { amount: number; txHash?: string },
  ) {
    const payment = await this.policyService.recordPremiumPayment(id, body.amount, body.txHash);
    return { data: payment };
  }
}
