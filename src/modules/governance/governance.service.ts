import { Injectable } from '@nestjs/common';
import { getOnChainPoolStats } from '../../common/blockchain';

interface RiskParameters {
  minimumPremiumRate: number;     // basis points
  reserveRatioTarget: number;     // basis points (e.g. 15000 = 150%)
  votingQuorum: number;           // basis points (e.g. 5000 = 50%)
  claimVotingPeriodDays: number;
  maxCoveragePerPolicy: number;   // in wei
}

interface GovernanceProposal {
  id: string;
  proposer: string;
  parameterName: string;
  currentValue: number;
  proposedValue: number;
  votesFor: number;
  votesAgainst: number;
  deadline: Date;
  status: 'ACTIVE' | 'PASSED' | 'REJECTED' | 'EXECUTED';
  createdAt: Date;
}

@Injectable()
export class GovernanceService {
  private proposals: Map<string, GovernanceProposal> = new Map();
  private proposalCounter = 0;

  private parameters: RiskParameters = {
    minimumPremiumRate: 500,        // 5%
    reserveRatioTarget: 15000,      // 150%
    votingQuorum: 5000,             // 50%
    claimVotingPeriodDays: 7,
    maxCoveragePerPolicy: 100,      // 100 ETH equivalent
  };

  getParameters(): RiskParameters {
    return { ...this.parameters };
  }

  createProposal(proposer: string, parameterName: string, proposedValue: number): GovernanceProposal {
    if (!(parameterName in this.parameters)) {
      throw new Error(`Unknown parameter: ${parameterName}`);
    }

    const id = `GOV-${++this.proposalCounter}`;
    const deadline = new Date();
    deadline.setDate(deadline.getDate() + 14); // 14-day voting period

    const proposal: GovernanceProposal = {
      id,
      proposer: proposer.toLowerCase(),
      parameterName,
      currentValue: this.parameters[parameterName as keyof RiskParameters],
      proposedValue,
      votesFor: 0,
      votesAgainst: 0,
      deadline,
      status: 'ACTIVE',
      createdAt: new Date(),
    };

    this.proposals.set(id, proposal);
    return proposal;
  }

  voteOnProposal(proposalId: string, voter: string, support: boolean, weight: number) {
    const proposal = this.proposals.get(proposalId);
    if (!proposal) throw new Error('Proposal not found');
    if (proposal.status !== 'ACTIVE') throw new Error('Proposal is not active');
    if (new Date() > proposal.deadline) throw new Error('Voting period ended');

    if (support) {
      proposal.votesFor += weight;
    } else {
      proposal.votesAgainst += weight;
    }

    return proposal;
  }

  resolveProposal(proposalId: string): GovernanceProposal {
    const proposal = this.proposals.get(proposalId);
    if (!proposal) throw new Error('Proposal not found');
    if (proposal.status !== 'ACTIVE') throw new Error('Proposal already resolved');

    const totalVotes = proposal.votesFor + proposal.votesAgainst;
    const quorumMet = totalVotes > 0; // simplified quorum check

    if (quorumMet && proposal.votesFor > proposal.votesAgainst) {
      proposal.status = 'PASSED';
      // Apply the parameter change
      (this.parameters as Record<string, number>)[proposal.parameterName] = proposal.proposedValue;
      proposal.status = 'EXECUTED';
    } else {
      proposal.status = 'REJECTED';
    }

    return proposal;
  }

  getProposal(id: string) {
    return this.proposals.get(id) || null;
  }

  listProposals(status?: string) {
    const all = Array.from(this.proposals.values());
    if (status) {
      return all.filter((p) => p.status === status);
    }
    return all.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  }

  async getPoolHealth() {
    const onChain = await getOnChainPoolStats();
    const reserveRatio = onChain.totalCoverage > 0
      ? (Number(onChain.totalPremiums) / Number(onChain.totalCoverage)) * 10000
      : 0;

    return {
      totalMembers: onChain.totalMembers,
      totalPremiums: onChain.totalPremiums.toString(),
      totalCoverage: onChain.totalCoverage.toString(),
      reserveRatio: Math.round(reserveRatio),
      reserveRatioTarget: this.parameters.reserveRatioTarget,
      isHealthy: reserveRatio >= this.parameters.reserveRatioTarget,
    };
  }
}
