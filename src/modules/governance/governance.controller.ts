import { Controller, Get, Post, Body, Param, Query, HttpException, HttpStatus } from '@nestjs/common';
import { GovernanceService } from './governance.service';

@Controller('governance')
export class GovernanceController {
  constructor(private readonly governanceService: GovernanceService) {}

  @Get('parameters')
  getParameters() {
    return this.governanceService.getParameters();
  }

  @Get('health')
  async getPoolHealth() {
    return this.governanceService.getPoolHealth();
  }

  @Post('proposals')
  createProposal(
    @Body() body: { proposer: string; parameterName: string; proposedValue: number },
  ) {
    try {
      return this.governanceService.createProposal(body.proposer, body.parameterName, body.proposedValue);
    } catch (err) {
      throw new HttpException(err.message, HttpStatus.BAD_REQUEST);
    }
  }

  @Get('proposals')
  listProposals(@Query('status') status?: string) {
    return this.governanceService.listProposals(status);
  }

  @Get('proposals/:id')
  getProposal(@Param('id') id: string) {
    const proposal = this.governanceService.getProposal(id);
    if (!proposal) {
      throw new HttpException('Proposal not found', HttpStatus.NOT_FOUND);
    }
    return proposal;
  }

  @Post('proposals/:id/vote')
  voteOnProposal(
    @Param('id') id: string,
    @Body() body: { voter: string; support: boolean; weight: number },
  ) {
    try {
      return this.governanceService.voteOnProposal(id, body.voter, body.support, body.weight);
    } catch (err) {
      throw new HttpException(err.message, HttpStatus.BAD_REQUEST);
    }
  }

  @Post('proposals/:id/resolve')
  resolveProposal(@Param('id') id: string) {
    try {
      return this.governanceService.resolveProposal(id);
    } catch (err) {
      throw new HttpException(err.message, HttpStatus.BAD_REQUEST);
    }
  }
}
