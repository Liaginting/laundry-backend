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
  OrderService,
  CreateOrderDto,
  PayQrisDto,
  VerifyPaymentDto,
  DelayCompensationDto,
  UpdateOrderStatusDto,
} from './order.service';
import { JwtGuard } from '../auth/jwt/jwt.guard';

@Controller(['orders', 'api/orders'])
@UseGuards(JwtGuard)
export class OrderController {
  constructor(private readonly orderService: OrderService) {}

  // ============================================
  // BUAT PESANAN (ALAMAT NEMPEL + ONGKIR GMAPS)
  // ============================================
  @Post()
  async createOrder(@Req() req: Request, @Body() body: CreateOrderDto) {
    const user = (req as any).user;
    return this.orderService.createOrder(
      Number(user.tenantId),
      Number(user.sub),
      body,
    );
  }

  // ============================================
  // DASHBOARD ADMIN & MONITORING SLA
  // ============================================
  @Get('admin/dashboard')
  async getAdminDashboard(@Req() req: Request) {
    const user = (req as any).user;
    return this.orderService.getAdminDashboard(Number(user.tenantId));
  }

  // ============================================
  // TAMPILKAN SEMUA PESANAN
  // ============================================
  @Get()
  async findAll(@Req() req: Request) {
    const user = (req as any).user;
    return this.orderService.findAll(Number(user.tenantId));
  }

  // ============================================
  // TAMPILKAN DETAIL PESANAN
  // ============================================
  @Get(':id')
  async findOne(@Req() req: Request, @Param('id') id: string) {
    const user = (req as any).user;
    return this.orderService.findOne(Number(user.tenantId), Number(id));
  }

  // ============================================
  // PEMBAYARAN QRIS DIISI OLEH PELANGGAN
  // ============================================
  @Post(':id/pay-qris')
  async payQris(
    @Req() req: Request,
    @Param('id') id: string,
    @Body() body: PayQrisDto,
  ) {
    const user = (req as any).user;
    return this.orderService.payQris(
      Number(user.tenantId),
      Number(id),
      body,
    );
  }

  // ============================================
  // VERIFIKASI PEMBAYARAN OLEH ADMIN / KASIR
  // ============================================
  @Post(':id/verify-payment')
  async verifyPayment(
    @Req() req: Request,
    @Param('id') id: string,
    @Body() body: VerifyPaymentDto,
  ) {
    const user = (req as any).user;
    return this.orderService.verifyPayment(
      Number(user.tenantId),
      Number(id),
      body,
    );
  }

  // ============================================
  // UPDATE STATUS PENGERJAAN (HARUS BAYAR DULU)
  // ============================================
  @Patch(':id/status')
  async updateStatus(
    @Req() req: Request,
    @Param('id') id: string,
    @Body() body: UpdateOrderStatusDto,
  ) {
    const user = (req as any).user;
    return this.orderService.updateStatus(
      Number(user.tenantId),
      Number(id),
      body.status,
    );
  }

  // ============================================
  // KOMPENSASI KETERLAMBATAN (> 2 HARI / OVERDUE)
  // ============================================
  @Post(':id/apply-delay-compensation')
  async applyDelayCompensation(
    @Req() req: Request,
    @Param('id') id: string,
    @Body() body: DelayCompensationDto,
  ) {
    const user = (req as any).user;
    return this.orderService.applyDelayCompensation(
      Number(user.tenantId),
      Number(id),
      body,
    );
  }
}
