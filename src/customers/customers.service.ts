import {
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

export class CreateCustomerDto {
  nama!: string;
  noTelepon!: string;
  alamat?: string;
  latitude?: number;
  longitude?: number;
  catatanAlamat?: string;
}

export class UpdateCustomerDto {
  nama?: string;
  noTelepon?: string;
  alamat?: string;
  latitude?: number;
  longitude?: number;
  catatanAlamat?: string;
}

@Injectable()
export class CustomersService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(tenantId: number) {
    return this.prisma.customer.findMany({
      where: {
        tenantId,
      },
      orderBy: {
        createdAt: 'desc',
      },
    });
  }

  async create(tenantId: number, data: CreateCustomerDto) {
    return this.prisma.customer.create({
      data: {
        tenantId,
        nama: data.nama,
        noTelepon: data.noTelepon,
        alamat: data.alamat,
        latitude: data.latitude ? Number(data.latitude) : null,
        longitude: data.longitude ? Number(data.longitude) : null,
        catatanAlamat: data.catatanAlamat,
      },
    });
  }

  async findOne(tenantId: number, id: number) {
    const customer = await this.prisma.customer.findFirst({
      where: {
        id,
        tenantId,
      },
      include: {
        orders: {
          orderBy: {
            createdAt: 'desc',
          },
          take: 5,
          include: {
            details: {
              include: {
                service: true,
              },
            },
          },
        },
      },
    });

    if (!customer) {
      throw new NotFoundException('Pelanggan tidak ditemukan');
    }

    return customer;
  }

  async update(tenantId: number, id: number, data: UpdateCustomerDto) {
    await this.findOne(tenantId, id);

    return this.prisma.customer.update({
      where: {
        id,
      },
      data: {
        ...(data.nama && { nama: data.nama }),
        ...(data.noTelepon && { noTelepon: data.noTelepon }),
        ...(data.alamat !== undefined && { alamat: data.alamat }),
        ...(data.latitude !== undefined && {
          latitude: data.latitude ? Number(data.latitude) : null,
        }),
        ...(data.longitude !== undefined && {
          longitude: data.longitude ? Number(data.longitude) : null,
        }),
        ...(data.catatanAlamat !== undefined && {
          catatanAlamat: data.catatanAlamat,
        }),
      },
    });
  }

  /**
   * DASHBOARD PELANGGAN
   * Menampilkan ringkasan akun, alamat tersimpan, order aktif, estimasi selesai, dan riwayat pesanan.
   */
  async getDashboard(tenantId: number, customerId: number) {
    const customer = await this.prisma.customer.findFirst({
      where: {
        id: customerId,
        tenantId,
      },
    });

    if (!customer) {
      throw new NotFoundException('Pelanggan tidak ditemukan');
    }

    // Ambil semua pesanan milik pelanggan
    const allOrders = await this.prisma.order.findMany({
      where: {
        tenantId,
        customerId,
      },
      include: {
        details: {
          include: {
            service: true,
          },
        },
        parfum: true,
        klaim: true,
      },
      orderBy: {
        createdAt: 'desc',
      },
    });

    const now = new Date();

    // Format dan pisahkan pesanan aktif dan pesanan selesai
    const pesananAktif = allOrders
      .filter((o) => !['SELESAI', 'DIBATALKAN'].includes(o.status))
      .map((order) => {
        let sisaWaktuStr = 'Belum dimulai';
        let isOverdue = order.isOverdue;

        if (order.estimasiSelesaiAt) {
          const target = new Date(order.estimasiSelesaiAt);
          const diffMs = target.getTime() - now.getTime();

          if (diffMs <= 0) {
            isOverdue = true;
            const overdueHours = Math.abs(Math.floor(diffMs / (1000 * 60 * 60)));
            sisaWaktuStr = `Terlambat ${overdueHours} jam (Overdue)`;
          } else {
            const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
            const diffDays = Math.floor(diffHours / 24);
            const remainingHours = diffHours % 24;

            if (diffDays > 0) {
              sisaWaktuStr = `${diffDays} hari ${remainingHours} jam lagi`;
            } else {
              sisaWaktuStr = `${remainingHours} jam lagi`;
            }
          }
        }

        return {
          ...order,
          isOverdue,
          sisaWaktu: sisaWaktuStr,
          petunjukQRIS:
            order.statusPembayaran === 'BELUM_DIBAYAR'
              ? 'Silakan isi konfirmasi pembayaran QRIS agar pesanan Anda dapat langsung diproses'
              : order.statusPembayaran === 'MENUNGGU_VERIFIKASI'
                ? 'Pembayaran QRIS sedang diverifikasi kasir/admin'
                : 'Lunas - Pesanan sedang diproses',
        };
      });

    const riwayatPesanan = allOrders.filter((o) =>
      ['SELESAI', 'DIBATALKAN'].includes(o.status),
    );

    // Ambil daftar klaim pakaian hilang / rusak milik pelanggan
    const klaimList = await this.prisma.klaimKehilangan.findMany({
      where: {
        tenantId,
        customerId,
      },
      include: {
        order: {
          select: {
            nomorPesanan: true,
            createdAt: true,
          },
        },
      },
      orderBy: {
        createdAt: 'desc',
      },
    });

    const totalPengeluaran = allOrders
      .filter((o) => o.statusPembayaran === 'LUNAS')
      .reduce((acc, curr) => acc + curr.totalHarga, 0);

    return {
      customer: {
        id: customer.id,
        nama: customer.nama,
        noTelepon: customer.noTelepon,
        alamatNempel: {
          alamat: customer.alamat || 'Belum diisi',
          latitude: customer.latitude,
          longitude: customer.longitude,
          catatanAlamat: customer.catatanAlamat || '-',
        },
      },
      ringkasan: {
        totalPesanan: allOrders.length,
        pesananAktif: pesananAktif.length,
        pesananSelesai: riwayatPesanan.length,
        totalPengeluaran,
        totalKlaim: klaimList.length,
      },
      pesananAktif,
      riwayatPesanan,
      klaimKehilangan: klaimList,
    };
  }
}
