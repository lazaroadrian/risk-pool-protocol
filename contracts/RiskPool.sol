// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

/**
 * @title RiskPool
 * @notice Decentralized medical insurance protocol with parametric claims,
 *         on-chain governance, and Chainlink-compatible oracle integration
 */
contract RiskPool is Ownable, ReentrancyGuard {
    using SafeERC20 for IERC20;

    // --- Enums ---
    enum PolicyStatus { Active, Expired, Claimed, Cancelled }
    enum ClaimStatus { Pending, Approved, Rejected, Paid }
    enum VoteType { Approve, Reject }

    // --- Structs ---
    struct Policy {
        address member;
        uint256 premiumAmount;
        uint256 coverageAmount;
        uint256 startDate;
        uint256 endDate;
        uint256 lastPremiumPaid;
        PolicyStatus status;
        string coverageType;
    }

    struct Claim {
        uint256 policyId;
        address claimant;
        uint256 amount;
        string description;
        bytes32 attestationHash;
        ClaimStatus status;
        uint256 votesFor;
        uint256 votesAgainst;
        uint256 votingDeadline;
        uint256 createdAt;
    }

    struct RiskParameters {
        uint256 minPremium;
        uint256 maxCoverage;
        uint256 premiumRatio; // basis points (e.g., 500 = 5%)
        uint256 minReserveRatio; // basis points (e.g., 2000 = 20%)
        uint256 votingPeriod;
        uint256 quorumPercentage; // basis points
    }

    // --- State ---
    IERC20 public premiumToken; // USDC/USDT
    address public priceFeed; // Chainlink price feed

    uint256 public totalPoolValue;
    uint256 public totalCoverage;
    uint256 public totalMembers;
    uint256 private _nextPolicyId;
    uint256 private _nextClaimId;

    RiskParameters public riskParams;

    mapping(uint256 => Policy) public policies;
    mapping(uint256 => Claim) public claims;
    mapping(address => uint256[]) public memberPolicies;
    mapping(uint256 => mapping(address => bool)) public hasVoted;
    mapping(address => uint256) public memberStake; // for weighted voting

    // --- Events ---
    event PolicyCreated(uint256 indexed policyId, address indexed member, uint256 premium, uint256 coverage);
    event PremiumPaid(uint256 indexed policyId, uint256 amount, uint256 timestamp);
    event ClaimSubmitted(uint256 indexed claimId, uint256 indexed policyId, uint256 amount);
    event ClaimVoted(uint256 indexed claimId, address indexed voter, VoteType vote, uint256 weight);
    event ClaimResolved(uint256 indexed claimId, ClaimStatus status);
    event ClaimPaid(uint256 indexed claimId, address indexed claimant, uint256 amount);
    event RiskParametersUpdated(uint256 minPremium, uint256 maxCoverage, uint256 premiumRatio);
    event ReserveRebalanced(uint256 totalPool, uint256 totalCoverage, uint256 reserveRatio);

    constructor(address _premiumToken, address _priceFeed) Ownable(msg.sender) {
        premiumToken = IERC20(_premiumToken);
        priceFeed = _priceFeed;

        riskParams = RiskParameters({
            minPremium: 10 * 1e6, // 10 USDC
            maxCoverage: 100000 * 1e6, // 100k USDC
            premiumRatio: 500, // 5%
            minReserveRatio: 2000, // 20%
            votingPeriod: 7 days,
            quorumPercentage: 3000 // 30%
        });
    }

    // --- Policy Management ---

    function enrollPolicy(
        uint256 premiumAmount,
        uint256 coverageAmount,
        uint256 duration,
        string calldata coverageType
    ) external nonReentrant returns (uint256) {
        require(premiumAmount >= riskParams.minPremium, "Premium below minimum");
        require(coverageAmount <= riskParams.maxCoverage, "Coverage exceeds maximum");
        require(coverageAmount > 0 && duration > 0, "Invalid parameters");

        // Verify premium is adequate for coverage
        uint256 requiredPremium = (coverageAmount * riskParams.premiumRatio) / 10000;
        require(premiumAmount >= requiredPremium, "Premium insufficient for coverage");

        // Check reserve ratio allows new coverage
        uint256 newTotalCoverage = totalCoverage + coverageAmount;
        if (totalPoolValue > 0) {
            uint256 reserveRatio = (totalPoolValue * 10000) / newTotalCoverage;
            require(reserveRatio >= riskParams.minReserveRatio, "Pool reserves insufficient");
        }

        uint256 policyId = _nextPolicyId++;
        policies[policyId] = Policy({
            member: msg.sender,
            premiumAmount: premiumAmount,
            coverageAmount: coverageAmount,
            startDate: block.timestamp,
            endDate: block.timestamp + duration,
            lastPremiumPaid: block.timestamp,
            status: PolicyStatus.Active,
            coverageType: coverageType
        });

        memberPolicies[msg.sender].push(policyId);
        totalCoverage += coverageAmount;
        totalMembers++;

        // Collect first premium
        premiumToken.safeTransferFrom(msg.sender, address(this), premiumAmount);
        totalPoolValue += premiumAmount;
        memberStake[msg.sender] += premiumAmount;

        emit PolicyCreated(policyId, msg.sender, premiumAmount, coverageAmount);
        emit PremiumPaid(policyId, premiumAmount, block.timestamp);

        return policyId;
    }

    function payPremium(uint256 policyId) external nonReentrant {
        Policy storage policy = policies[policyId];
        require(policy.member == msg.sender, "Not policy owner");
        require(policy.status == PolicyStatus.Active, "Policy not active");
        require(policy.endDate > block.timestamp, "Policy expired");

        premiumToken.safeTransferFrom(msg.sender, address(this), policy.premiumAmount);
        policy.lastPremiumPaid = block.timestamp;
        totalPoolValue += policy.premiumAmount;
        memberStake[msg.sender] += policy.premiumAmount;

        emit PremiumPaid(policyId, policy.premiumAmount, block.timestamp);
    }

    // --- Claims ---

    function submitClaim(
        uint256 policyId,
        uint256 amount,
        string calldata description,
        bytes32 attestationHash
    ) external nonReentrant returns (uint256) {
        Policy storage policy = policies[policyId];
        require(policy.member == msg.sender, "Not policy owner");
        require(policy.status == PolicyStatus.Active, "Policy not active");
        require(amount <= policy.coverageAmount, "Exceeds coverage");
        require(amount <= totalPoolValue, "Exceeds pool reserves");

        uint256 claimId = _nextClaimId++;
        claims[claimId] = Claim({
            policyId: policyId,
            claimant: msg.sender,
            amount: amount,
            description: description,
            attestationHash: attestationHash,
            status: ClaimStatus.Pending,
            votesFor: 0,
            votesAgainst: 0,
            votingDeadline: block.timestamp + riskParams.votingPeriod,
            createdAt: block.timestamp
        });

        emit ClaimSubmitted(claimId, policyId, amount);
        return claimId;
    }

    function voteClaim(uint256 claimId, VoteType vote) external {
        Claim storage claim = claims[claimId];
        require(claim.status == ClaimStatus.Pending, "Claim not pending");
        require(block.timestamp < claim.votingDeadline, "Voting ended");
        require(!hasVoted[claimId][msg.sender], "Already voted");
        require(memberStake[msg.sender] > 0, "Must be a pool member");

        hasVoted[claimId][msg.sender] = true;
        uint256 weight = memberStake[msg.sender];

        if (vote == VoteType.Approve) {
            claim.votesFor += weight;
        } else {
            claim.votesAgainst += weight;
        }

        emit ClaimVoted(claimId, msg.sender, vote, weight);
    }

    function resolveClaim(uint256 claimId) external nonReentrant {
        Claim storage claim = claims[claimId];
        require(claim.status == ClaimStatus.Pending, "Already resolved");
        require(block.timestamp >= claim.votingDeadline, "Voting still active");

        uint256 totalVotes = claim.votesFor + claim.votesAgainst;
        uint256 quorum = (totalPoolValue * riskParams.quorumPercentage) / 10000;

        if (totalVotes < quorum) {
            claim.status = ClaimStatus.Rejected;
            emit ClaimResolved(claimId, ClaimStatus.Rejected);
            return;
        }

        if (claim.votesFor > claim.votesAgainst) {
            claim.status = ClaimStatus.Approved;
            _executePayout(claimId);
        } else {
            claim.status = ClaimStatus.Rejected;
        }

        emit ClaimResolved(claimId, claim.status);
    }

    function _executePayout(uint256 claimId) internal {
        Claim storage claim = claims[claimId];
        require(claim.amount <= totalPoolValue, "Insufficient reserves");

        claim.status = ClaimStatus.Paid;
        totalPoolValue -= claim.amount;

        Policy storage policy = policies[claim.policyId];
        policy.status = PolicyStatus.Claimed;
        totalCoverage -= policy.coverageAmount;

        premiumToken.safeTransfer(claim.claimant, claim.amount);

        emit ClaimPaid(claimId, claim.claimant, claim.amount);
        emit ReserveRebalanced(totalPoolValue, totalCoverage, getReserveRatio());
    }

    // --- Views ---

    function getReserveRatio() public view returns (uint256) {
        if (totalCoverage == 0) return 10000;
        return (totalPoolValue * 10000) / totalCoverage;
    }

    function getMemberPolicies(address member) external view returns (uint256[] memory) {
        return memberPolicies[member];
    }

    function getPoolStats() external view returns (
        uint256 pool, uint256 coverage, uint256 members, uint256 reserveRatio
    ) {
        return (totalPoolValue, totalCoverage, totalMembers, getReserveRatio());
    }

    // --- Admin ---

    function updateRiskParameters(
        uint256 _minPremium,
        uint256 _maxCoverage,
        uint256 _premiumRatio,
        uint256 _minReserveRatio,
        uint256 _votingPeriod,
        uint256 _quorumPercentage
    ) external onlyOwner {
        riskParams = RiskParameters({
            minPremium: _minPremium,
            maxCoverage: _maxCoverage,
            premiumRatio: _premiumRatio,
            minReserveRatio: _minReserveRatio,
            votingPeriod: _votingPeriod,
            quorumPercentage: _quorumPercentage
        });

        emit RiskParametersUpdated(_minPremium, _maxCoverage, _premiumRatio);
    }

    function setPriceFeed(address _priceFeed) external onlyOwner {
        priceFeed = _priceFeed;
    }
}
