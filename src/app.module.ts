import { Module } from '@nestjs/common';
import { ScheduleModule } from '@nestjs/schedule';
import { PolicyModule } from './modules/policy/policy.module';
import { ClaimModule } from './modules/claim/claim.module';
import { GovernanceModule } from './modules/governance/governance.module';
import { DashboardModule } from './modules/dashboard/dashboard.module';

@Module({
  imports: [
    ScheduleModule.forRoot(),
    PolicyModule,
    ClaimModule,
    GovernanceModule,
    DashboardModule,
  ],
})
export class AppModule {}
