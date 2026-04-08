import { Controller, Get, Query } from '@nestjs/common';
import { DashboardService } from './dashboard.service';

@Controller('dashboard')
export class DashboardController {
  constructor(private readonly dashboardService: DashboardService) {}

  @Get('overview')
  async getOverview() {
    return this.dashboardService.getOverview();
  }

  @Get('solvency')
  async getSolvency() {
    return this.dashboardService.getSolvencyMetrics();
  }

  @Get('snapshots')
  async getSnapshots(@Query('days') days = '30') {
    return this.dashboardService.getSnapshots(parseInt(days, 10));
  }

  @Get('claims/analytics')
  async getClaimAnalytics() {
    return this.dashboardService.getClaimAnalytics();
  }
}
