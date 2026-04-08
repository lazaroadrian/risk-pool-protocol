import { ethers } from 'hardhat';

async function main() {
  const [deployer] = await ethers.getSigners();
  console.log('Deploying RiskPool with account:', deployer.address);

  const balance = await ethers.provider.getBalance(deployer.address);
  console.log('Account balance:', ethers.formatEther(balance), 'ETH');

  const RiskPool = await ethers.getContractFactory('RiskPool');

  // Constructor: minimumPremium (0.01 ETH), votingPeriod (7 days)
  const minimumPremium = ethers.parseEther('0.01');
  const votingPeriod = 7 * 24 * 60 * 60; // 7 days in seconds

  const riskPool = await RiskPool.deploy(minimumPremium, votingPeriod);
  await riskPool.waitForDeployment();

  const address = await riskPool.getAddress();
  console.log('RiskPool deployed to:', address);
  console.log('Minimum Premium:', ethers.formatEther(minimumPremium), 'ETH');
  console.log('Voting Period:', votingPeriod / 86400, 'days');

  // Verify deployment
  const owner = await riskPool.owner();
  console.log('Contract owner:', owner);
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
