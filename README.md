# Risk Pool Protocol

Decentralized mutual insurance protocol built on Ethereum. Members pool premiums to cover medical expenses, with on-chain claim submission and weighted governance voting.

## Architecture

```
┌─────────────────────────────────────────────────────┐
│                   Smart Contract                     │
│  RiskPool.sol (Solidity 0.8.24)                     │
│  - Policy enrollment & premium collection           │
│  - Claim submission with attestation hashes          │
│  - Weighted voting (stake-based governance)          │
│  - Automatic claim resolution & payout              │
│  - Reserve ratio monitoring                         │
└──────────────────────┬──────────────────────────────┘
                       │ Ethers.js v6
┌──────────────────────┴──────────────────────────────┐
│                  Backend (NestJS)                     │
│                                                      │
│  ┌─────────────┐  ┌──────────────┐  ┌────────────┐ │
│  │   Policy     │  │    Claim     │  │ Governance │ │
│  │   Module     │  │    Module    │  │   Module   │ │
│  ├─────────────┤  ├──────────────┤  ├────────────┤ │
│  │ Enrollment  │  │ Submission   │  │ Parameter  │ │
│  │ Premiums    │  │ Voting       │  │ Proposals  │ │
│  │ Coverage    │  │ Resolution   │  │ Execution  │ │
│  └─────────────┘  └──────────────┘  └────────────┘ │
│                                                      │
│  ┌──────────────────────────────────────────────┐   │
│  │              Dashboard Module                 │   │
│  │  Pool overview · Solvency metrics · Snapshots │   │
│  │  Claim analytics · Hourly cron snapshots      │   │
│  └──────────────────────────────────────────────┘   │
│                                                      │
│  Database: PostgreSQL + Prisma ORM                   │
└─────────────────────────────────────────────────────┘
```

## Smart Contract

**RiskPool.sol** implements:

- **Policy Management**: Members enroll with coverage type, amount, and duration. Premiums are collected and tracked on-chain.
- **Claim Processing**: Members submit claims with attestation hashes (off-chain evidence). Claims enter a voting period where other members vote.
- **Weighted Governance**: Voting power is proportional to premium contributions. Prevents plutocratic attacks while rewarding committed members.
- **Automatic Resolution**: After the voting deadline, claims are resolved based on weighted votes. Approved claims trigger automatic ETH payouts.
- **Reserve Monitoring**: On-chain tracking of total premiums, coverage, and payouts for solvency analysis.

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Smart Contract | Solidity 0.8.24, OpenZeppelin, Hardhat |
| Backend | NestJS, TypeScript |
| Database | PostgreSQL, Prisma ORM |
| Blockchain | Ethers.js v6 |
| Scheduling | @nestjs/schedule (cron jobs) |

## API Endpoints

### Policy Module
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/policies` | Enroll new policy |
| GET | `/policies` | List all policies |
| GET | `/policies/:id` | Get policy details |
| GET | `/policies/member/:address` | Get member policies |
| POST | `/policies/:id/premium` | Record premium payment |

### Claim Module
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/claims` | Submit new claim |
| GET | `/claims` | List claims (filter by status) |
| GET | `/claims/:id` | Get claim details with votes |
| GET | `/claims/policy/:policyId` | Claim history for policy |
| POST | `/claims/:id/vote` | Vote on active claim |
| POST | `/claims/:id/resolve` | Resolve claim after deadline |

### Governance Module
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/governance/parameters` | Current risk parameters |
| GET | `/governance/health` | Pool health metrics |
| POST | `/governance/proposals` | Create parameter change proposal |
| GET | `/governance/proposals` | List proposals |
| POST | `/governance/proposals/:id/vote` | Vote on proposal |
| POST | `/governance/proposals/:id/resolve` | Execute proposal |

### Dashboard Module
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/dashboard/overview` | Pool overview stats |
| GET | `/dashboard/solvency` | Solvency & reserve metrics |
| GET | `/dashboard/snapshots` | Historical pool snapshots |
| GET | `/dashboard/claims/analytics` | Claim approval analytics |

## Setup

```bash
# Install dependencies
npm install

# Configure environment
cp .env.example .env
# Edit .env with your database URL and RPC endpoint

# Setup database
npx prisma generate
npx prisma db push

# Compile contracts
npx hardhat compile

# Deploy contract (local)
npx hardhat node
npx hardhat run scripts/deploy.ts --network localhost

# Run server
npm run start:dev
```

## Database Schema

- **Member**: Wallet address, join date, premium total, active status
- **Policy**: Coverage type, amount, duration, premium rate, status
- **PremiumPayment**: Payment records linked to policies
- **Claim**: On-chain ID, amount, description, attestation hash, voting deadline, vote counts
- **ClaimVote**: Individual votes with voter address, weight, and type
- **PoolSnapshot**: Hourly snapshots of pool metrics for historical analysis

## License

MIT
