import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { Request } from 'express';
import { ServiceService, CreateServiceDto, UpdateServiceDto } from './service.service';
import { JwtGuard } from '../auth/jwt/jwt.guard';

@Controller('api/services')
@UseGuards(JwtGuard)
export class ServiceController {
  constructor(private readonly serviceService: ServiceService) {}

  // =========================
  // GET SEMUA LAYANAN (DENGAN OPSIONAL FILTER KATEGORI)
  // =========================
  @Get()
  findAll(@Req() req: Request, @Query('kategori') kategori?: string) {
    const user = (req as any).user;
    return this.serviceService.findAll(Number(user.tenantId), kategori);
  }

  // =========================
  // GET LAYANAN DIKELOMPOKKAN BERDASARKAN KATEGORI
  // =========================
  @Get('categories')
  getCategories(@Req() req: Request) {
    const user = (req as any).user;
    return this.serviceService.getCategories(Number(user.tenantId));
  }

  // =========================
  // TAMBAH LAYANAN BARU
  // =========================
  @Post()
  create(@Req() req: Request, @Body() body: CreateServiceDto) {
    const user = (req as any).user;
    return this.serviceService.create(Number(user.tenantId), body);
  }

  // =========================
  // SEED DEFAULT SERVICES
  // =========================
  @Post('seed-defaults')
  seedDefaults(@Req() req: Request) {
    const user = (req as any).user;
    return this.serviceService.seedDefaultServices(Number(user.tenantId));
  }

  // =========================
  // GET LAYANAN BY ID
  // =========================
  @Get(':id')
  findOne(@Req() req: Request, @Param('id') id: string) {
    const user = (req as any).user;
    return this.serviceService.findOne(Number(user.tenantId), Number(id));
  }

  // =========================
  // UPDATE LAYANAN
  // =========================
  @Patch(':id')
  update(
    @Req() req: Request,
    @Param('id') id: string,
    @Body() body: UpdateServiceDto,
  ) {
    const user = (req as any).user;
    return this.serviceService.update(
      Number(user.tenantId),
      Number(id),
      body,
    );
  }

  // =========================
  // HAPUS LAYANAN
  // =========================
  @Delete(':id')
  remove(@Req() req: Request, @Param('id') id: string) {
    const user = (req as any).user;
    return this.serviceService.remove(Number(user.tenantId), Number(id));
  }
}
