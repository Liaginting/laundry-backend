
import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Get,
  Param,
  Patch,
  Post,
  Req,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';

import { FileInterceptor } from '@nestjs/platform-express';
import type { Request } from 'express';

import {
  existsSync,
  mkdirSync,
} from 'fs';

import {
  extname,
  join,
} from 'path';

import { randomUUID } from 'crypto';

import {
  OrderService,
  CreateOrderDto,
  PayQrisDto,
  VerifyPaymentDto,
  DelayCompensationDto,
  UpdateOrderStatusDto,
  PayCashierDto,
} from './order.service';

import { JwtGuard } from '../auth/jwt/jwt.guard';

// Menggunakan require agar tidak bergantung pada import deklarasi Multer
const multer = require('multer');

const uploadPath = join(
  process.cwd(),
  'uploads',
  'bukti-pembayaran',
);

if (!existsSync(uploadPath)) {
  mkdirSync(uploadPath, { recursive: true });
}

@Controller(['orders', 'api/orders'])
@UseGuards(JwtGuard)
export class OrderController {
  constructor(
    private readonly orderService: OrderService,
  ) {}

  // ============================================================
  // AMBIL DATA USER DARI TOKEN
  // ============================================================
  private getUser(req: Request): any {
    return (req as any).user;
  }

  // ============================================================
  // BUAT PESANAN
  // ============================================================
  @Post()
  async createOrder(
    @Req() req: Request,
    @Body() body: CreateOrderDto,
  ) {
    const user = this.getUser(req);
    const role = String(user.role).toUpperCase();

    const customerId =
      role === 'CUSTOMER'
        ? Number(user.customerId)
        : Number(body.customerId);

    return this.orderService.createOrder(
      Number(user.tenantId),
      Number(user.sub),
      body,
      role,
      customerId,
    );
  }

  // ============================================================
  // DASHBOARD ADMIN
  // ============================================================
  @Get('admin/dashboard')
  async getAdminDashboard(
    @Req() req: Request,
  ) {
    const user = this.getUser(req);
    const role = String(user.role).toUpperCase();

    if (!['ADMIN', 'STAFF'].includes(role)) {
      throw new ForbiddenException(
        'Hanya admin atau kasir yang dapat mengakses dashboard ini',
      );
    }

    return this.orderService.getAdminDashboard(
      Number(user.tenantId),
    );
  }

  // ============================================================
  // TAMPILKAN SEMUA PESANAN
  // ============================================================
  @Get()
  async findAll(
    @Req() req: Request,
  ) {
    const user = this.getUser(req);

    return this.orderService.findAll(
      Number(user.tenantId),
      String(user.role).toUpperCase(),
      user.customerId
        ? Number(user.customerId)
        : undefined,
    );
  }

  // ============================================================
  // DETAIL PESANAN
  // ============================================================
  @Get(':id')
  async findOne(
    @Req() req: Request,
    @Param('id') id: string,
  ) {
    const user = this.getUser(req);

    return this.orderService.findOne(
      Number(user.tenantId),
      Number(id),
      String(user.role).toUpperCase(),
      user.customerId
        ? Number(user.customerId)
        : undefined,
    );
  }

  // ============================================================
  // PEMBAYARAN QRIS LAMA
  // ============================================================
  @Post(':id/pay-qris')
  async payQris(
    @Req() req: Request,
    @Param('id') id: string,
    @Body() body: PayQrisDto,
  ) {
    const user = this.getUser(req);
    const role = String(user.role).toUpperCase();

    if (role !== 'CUSTOMER') {
      throw new ForbiddenException(
        'Endpoint ini hanya dapat digunakan pelanggan',
      );
    }

    if (!user.customerId) {
      throw new ForbiddenException(
        'Profil pelanggan tidak ditemukan',
      );
    }

    return this.orderService.payQris(
      Number(user.tenantId),
      Number(id),
      body,
      Number(user.customerId),
    );
  }

  // ============================================================
  // UPLOAD BUKTI PEMBAYARAN QRIS
  // ============================================================
  @Post(':id/upload-payment-proof')
  @UseInterceptors(
    FileInterceptor('buktiPembayaran', {
      storage: multer.diskStorage({
        destination: uploadPath,

        filename: (
          _req: Request,
          file: {
            mimetype: string;
            originalname: string;
          },
          callback: (
            error: Error | null,
            filename: string,
          ) => void,
        ) => {
          const extensions: Record<string, string> = {
            'image/jpeg': '.jpg',
            'image/png': '.png',
          };

          const extension =
            extensions[file.mimetype] ||
            extname(file.originalname);

          callback(
            null,
            `${Date.now()}-${randomUUID()}${extension}`,
          );
        },
      }),

      limits: {
        fileSize: 5 * 1024 * 1024,
      },

      fileFilter: (
        _req: Request,
        file: {
          mimetype: string;
          originalname: string;
        },
        callback: (
          error: Error | null,
          acceptFile: boolean,
        ) => void,
      ) => {
        const allowedTypes = [
          'image/jpeg',
          'image/png',
        ];

        if (!allowedTypes.includes(file.mimetype)) {
          return callback(
            new BadRequestException(
              'Format bukti pembayaran harus JPG, JPEG, atau PNG',
            ),
            false,
          );
        }

        callback(null, true);
      },
    }),
  )
  async uploadPaymentProof(
    @Req() req: Request,
    @Param('id') id: string,
    @UploadedFile() file: any,
    @Body('nominalDibayar') nominalDibayar: string,
    @Body('catatanPembayaran') catatanPembayaran?: string,
  ) {
    const user = this.getUser(req);
    const role = String(user.role).toUpperCase();

    if (role !== 'CUSTOMER') {
      throw new ForbiddenException(
        'Hanya pelanggan yang dapat mengunggah bukti pembayaran',
      );
    }

    if (!user.customerId) {
      throw new ForbiddenException(
        'Profil pelanggan tidak ditemukan',
      );
    }

    if (!file) {
      throw new BadRequestException(
        'Bukti pembayaran wajib diunggah',
      );
    }

    const filePath =
      `/uploads/bukti-pembayaran/${file.filename}`;

    return this.orderService.uploadPaymentProof(
      Number(user.tenantId),
      Number(id),
      Number(user.customerId),
      {
        nominalDibayar: Number(nominalDibayar),
        catatanPembayaran,
      },
      filePath,
    );
  }

  // ============================================================
  // PEMBAYARAN LANGSUNG DI KASIR
  // ============================================================
  @Post(':id/pay-cashier')
  async payCashier(
    @Req() req: Request,
    @Param('id') id: string,
    @Body() body: PayCashierDto,
  ) {
    const user = this.getUser(req);
    const role = String(user.role).toUpperCase();

    if (!['ADMIN', 'STAFF'].includes(role)) {
      throw new ForbiddenException(
        'Hanya admin atau kasir yang dapat mengonfirmasi pembayaran',
      );
    }

    return this.orderService.payCashier(
      Number(user.tenantId),
      Number(id),
      body,
    );
  }

  // ============================================================
  // VERIFIKASI PEMBAYARAN QRIS
  // ============================================================
  @Post(':id/verify-payment')
  async verifyPayment(
    @Req() req: Request,
    @Param('id') id: string,
    @Body() body: VerifyPaymentDto,
  ) {
    const user = this.getUser(req);
    const role = String(user.role).toUpperCase();

    if (!['ADMIN', 'STAFF'].includes(role)) {
      throw new ForbiddenException(
        'Hanya admin atau kasir yang dapat memverifikasi pembayaran',
      );
    }

    return this.orderService.verifyPayment(
      Number(user.tenantId),
      Number(id),
      body,
    );
  }

  // ============================================================
  // UPDATE STATUS PESANAN
  // ============================================================
  @Patch(':id/status')
  async updateStatus(
    @Req() req: Request,
    @Param('id') id: string,
    @Body() body: UpdateOrderStatusDto,
  ) {
    const user = this.getUser(req);
    const role = String(user.role).toUpperCase();

    if (!['ADMIN', 'STAFF'].includes(role)) {
      throw new ForbiddenException(
        'Hanya admin atau kasir yang dapat mengubah status pesanan',
      );
    }

    return this.orderService.updateStatus(
      Number(user.tenantId),
      Number(id),
      body,
    );
  }

  // ============================================================
  // KOMPENSASI KETERLAMBATAN
  // ============================================================
  @Post(':id/apply-delay-compensation')
  async applyDelayCompensation(
    @Req() req: Request,
    @Param('id') id: string,
    @Body() body: DelayCompensationDto,
  ) {
    const user = this.getUser(req);
    const role = String(user.role).toUpperCase();

    if (!['ADMIN', 'STAFF'].includes(role)) {
      throw new ForbiddenException(
        'Hanya admin atau kasir yang dapat memberikan kompensasi',
      );
    }

    return this.orderService.applyDelayCompensation(
      Number(user.tenantId),
      Number(id),
      body,
    );
  }
}
