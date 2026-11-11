import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { Request } from 'express';
import {
  CustomersService,
  CreateCustomerDto,
  UpdateCustomerDto,
} from './customers.service';
import { JwtGuard } from '../auth/jwt/jwt.guard';

@Controller('api/customers')
@UseGuards(JwtGuard)
export class CustomersController {
  constructor(private readonly customersService: CustomersService) {}

  @Get()
  findAll(@Req() req: Request) {
    const user = (req as any).user;
    return this.customersService.findAll(Number(user.tenantId));
  }

  @Post()
  create(@Req() req: Request, @Body() body: CreateCustomerDto) {
    const user = (req as any).user;
    return this.customersService.create(Number(user.tenantId), body);
  }

  @Get(':id')
  findOne(@Req() req: Request, @Param('id') id: string) {
    const user = (req as any).user;
    return this.customersService.findOne(Number(user.tenantId), Number(id));
  }

  @Patch(':id')
  update(
    @Req() req: Request,
    @Param('id') id: string,
    @Body() body: UpdateCustomerDto,
  ) {
    const user = (req as any).user;
    return this.customersService.update(
      Number(user.tenantId),
      Number(id),
      body,
    );
  }

  /**
   * DASHBOARD PELANGGAN
   * Menampilkan profil + alamat nempel, pesanan aktif, estimasi selesai, QRIS & riwayat pesanan.
   */
  @Get(':id/dashboard')
  getDashboard(@Req() req: Request, @Param('id') id: string) {
    const user = (req as any).user;
    return this.customersService.getDashboard(
      Number(user.tenantId),
      Number(id),
    );
  }
}
