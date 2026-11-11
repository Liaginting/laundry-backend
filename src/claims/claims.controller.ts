import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { Request } from 'express';
import {
  ClaimsService,
  CreateClaimDto,
  ResolveClaimDto,
} from './claims.service';
import { JwtGuard } from '../auth/jwt/jwt.guard';

@Controller('api/claims')
@UseGuards(JwtGuard)
export class ClaimsController {
  constructor(private readonly claimsService: ClaimsService) {}

  // ============================================
  // AJUKAN KLAIM BAJU HILANG / RUSAK
  // ============================================
  @Post()
  createClaim(@Req() req: Request, @Body() body: CreateClaimDto) {
    const user = (req as any).user;
    return this.claimsService.createClaim(Number(user.tenantId), body);
  }

  // ============================================
  // SEMUA KLAIM (ADMIN)
  // ============================================
  @Get()
  findAll(@Req() req: Request, @Query('status') status?: string) {
    const user = (req as any).user;
    return this.claimsService.findAll(Number(user.tenantId), status);
  }

  // ============================================
  // KLAIM BERDASARKAN PELANGGAN
  // ============================================
  @Get('customer/:customerId')
  findByCustomer(
    @Req() req: Request,
    @Param('customerId') customerId: string,
  ) {
    const user = (req as any).user;
    return this.claimsService.findByCustomer(
      Number(user.tenantId),
      Number(customerId),
    );
  }

  // ============================================
  // DETAIL KLAIM
  // ============================================
  @Get(':id')
  findOne(@Req() req: Request, @Param('id') id: string) {
    const user = (req as any).user;
    return this.claimsService.findOne(Number(user.tenantId), Number(id));
  }

  // ============================================
  // PROSES / SELESAIKAN KLAIM (ADMIN)
  // ============================================
  @Patch(':id/resolve')
  resolveClaim(
    @Req() req: Request,
    @Param('id') id: string,
    @Body() body: ResolveClaimDto,
  ) {
    const user = (req as any).user;
    return this.claimsService.resolveClaim(
      Number(user.tenantId),
      Number(id),
      body,
    );
  }
}
