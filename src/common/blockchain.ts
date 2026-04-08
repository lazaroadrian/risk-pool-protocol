import { ethers } from 'ethers';

const RISK_POOL_ABI = [
  'function enrollPolicy(uint256 premiumAmount, uint256 coverageAmount, uint256 duration, string coverageType) returns (uint256)',
  'function payPremium(uint256 policyId)',
  'function submitClaim(uint256 policyId, uint256 amount, string description, bytes32 attestationHash) returns (uint256)',
  'function voteClaim(uint256 claimId, uint8 vote)',
  'function resolveClaim(uint256 claimId)',
  'function getPoolStats() view returns (uint256 pool, uint256 coverage, uint256 members, uint256 reserveRatio)',
  'function getReserveRatio() view returns (uint256)',
  'function policies(uint256) view returns (address member, uint256 premiumAmount, uint256 coverageAmount, uint256 startDate, uint256 endDate, uint256 lastPremiumPaid, uint8 status, string coverageType)',
  'function claims(uint256) view returns (uint256 policyId, address claimant, uint256 amount, string description, bytes32 attestationHash, uint8 status, uint256 votesFor, uint256 votesAgainst, uint256 votingDeadline, uint256 createdAt)',
  'function getMemberPolicies(address member) view returns (uint256[])',
  'event PolicyCreated(uint256 indexed policyId, address indexed member, uint256 premium, uint256 coverage)',
  'event PremiumPaid(uint256 indexed policyId, uint256 amount, uint256 timestamp)',
  'event ClaimSubmitted(uint256 indexed claimId, uint256 indexed policyId, uint256 amount)',
  'event ClaimVoted(uint256 indexed claimId, address indexed voter, uint8 vote, uint256 weight)',
  'event ClaimResolved(uint256 indexed claimId, uint8 status)',
  'event ClaimPaid(uint256 indexed claimId, address indexed claimant, uint256 amount)',
];

const provider = new ethers.JsonRpcProvider(process.env.ETH_RPC_URL || 'https://eth.llamarpc.com');

export function getRiskPoolContract(): ethers.Contract | null {
  const address = process.env.RISK_POOL_CONTRACT;
  if (!address) return null;
  return new ethers.Contract(address, RISK_POOL_ABI, provider);
}

export async function getOnChainPoolStats() {
  const contract = getRiskPoolContract();
  if (!contract) return getMockPoolStats();

  try {
    const [pool, coverage, members, reserveRatio] = await contract.getPoolStats();
    return {
      totalPoolUsd: Number(pool) / 1e6,
      totalCoverage: Number(coverage) / 1e6,
      memberCount: Number(members),
      reserveRatio: Number(reserveRatio) / 100,
    };
  } catch {
    return getMockPoolStats();
  }
}

export async function getOnChainPolicy(policyId: number) {
  const contract = getRiskPoolContract();
  if (!contract) return getMockPolicy(policyId);

  try {
    const p = await contract.policies(policyId);
    return {
      member: p.member,
      premiumAmount: Number(p.premiumAmount) / 1e6,
      coverageAmount: Number(p.coverageAmount) / 1e6,
      startDate: new Date(Number(p.startDate) * 1000),
      endDate: new Date(Number(p.endDate) * 1000),
      status: ['Active', 'Expired', 'Claimed', 'Cancelled'][Number(p.status)],
      coverageType: p.coverageType,
    };
  } catch {
    return getMockPolicy(policyId);
  }
}

export async function getOnChainClaim(claimId: number) {
  const contract = getRiskPoolContract();
  if (!contract) return getMockClaim(claimId);

  try {
    const c = await contract.claims(claimId);
    return {
      policyId: Number(c.policyId),
      claimant: c.claimant,
      amount: Number(c.amount) / 1e6,
      description: c.description,
      status: ['Pending', 'Approved', 'Rejected', 'Paid'][Number(c.status)],
      votesFor: Number(c.votesFor) / 1e6,
      votesAgainst: Number(c.votesAgainst) / 1e6,
      votingDeadline: new Date(Number(c.votingDeadline) * 1000),
    };
  } catch {
    return getMockClaim(claimId);
  }
}

function getMockPoolStats() {
  return {
    totalPoolUsd: 485000,
    totalCoverage: 1250000,
    memberCount: 127,
    reserveRatio: 38.8,
  };
}

function getMockPolicy(policyId: number) {
  return {
    member: '0x1234567890abcdef1234567890abcdef12345678',
    premiumAmount: 250,
    coverageAmount: 5000,
    startDate: new Date(Date.now() - 90 * 24 * 3600000),
    endDate: new Date(Date.now() + 275 * 24 * 3600000),
    status: 'Active',
    coverageType: 'General Health',
  };
}

function getMockClaim(claimId: number) {
  return {
    policyId: 0,
    claimant: '0x1234567890abcdef1234567890abcdef12345678',
    amount: 2500,
    description: 'Emergency medical procedure',
    status: 'Pending',
    votesFor: 15000,
    votesAgainst: 3000,
    votingDeadline: new Date(Date.now() + 5 * 24 * 3600000),
  };
}
