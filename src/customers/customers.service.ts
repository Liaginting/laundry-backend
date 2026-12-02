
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
      where: { tenantId },
      orderBy: { createdAt: 'desc' },
    });
  }

  async create(tenantId: number, data: CreateCustomerDto) {
    return this.prisma.customer.create({
      data: {
        tenantId,
        nama: data.nama,
        noTelepon: data.noTelepon,
        alamat: data.alamat,
        latitude:
          data.latitude !== undefined && data.latitude !== null
            ? Number(data.latitude)
            : null,
        longitude:
          data.longitude !== undefined && data.longitude !== null
            ? Number(data.longitude)
            : null,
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
          orderBy: { createdAt: 'desc' },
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

  async update(
    tenantId: number,
    id: number,
    data: UpdateCustomerDto,
  ) {
    await this.findOne(tenantId, id);

    return this.prisma.customer.update({
      where: { id },
      data: {
        ...(data.nama && { nama: data.nama }),
        ...(data.noTelepon && { noTelepon: data.noTelepon }),
        ...(data.alamat !== undefined && {
          alamat: data.alamat,
        }),
        ...(data.latitude !== undefined && {
          latitude:
            data.latitude !== null && data.latitude !== undefined
              ? Number(data.latitude)
              : null,
        }),
        ...(data.longitude !== undefined && {
          longitude:
            data.longitude !== null && data.longitude !== undefined
              ? Number(data.longitude)
              : null,
        }),
        ...(data.catatanAlamat !== undefined && {
          catatanAlamat: data.catatanAlamat,
        }),
      },
    });
  }

  /**
   * DASHBOARD PELANGGAN
   * Menampilkan ringkasan akun, pesanan aktif,
   * pesanan selesai, pesanan dibatalkan, dan klaim.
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

    // Ambil semua pesanan terbaru milik pelanggan.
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

    // Pesanan yang masih aktif.
    const pesananAktif = allOrders
      .filter(
        (order) =>
          !['SELESAI', 'DIBATALKAN'].includes(order.status),
      )
      .map((order) => {
        let sisaWaktuStr = 'Belum dimulai';
        let isOverdue = order.isOverdue;

        if (order.estimasiSelesaiAt) {
          const target = new Date(order.estimasiSelesaiAt);
          const diffMs = target.getTime() - now.getTime();

          if (diffMs <= 0) {
            isOverdue = true;

            const overdueHours = Math.abs(
              Math.floor(diffMs / (1000 * 60 * 60)),
            );

            sisaWaktuStr = `Terlambat ${overdueHours} jam (Overdue)`;
          } else {
            const diffHours = Math.floor(
              diffMs / (1000 * 60 * 60),
            );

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

    // Hanya status SELESAI yang dihitung sebagai pesanan selesai.
    const pesananSelesai = allOrders.filter(
      (order) => order.status === 'SELESAI',
    );

    // Pesanan yang dibatalkan dipisahkan.
    const pesananDibatalkan = allOrders.filter(
      (order) => order.status === 'DIBATALKAN',
    );

    // Riwayat tetap mencakup pesanan selesai dan dibatalkan.
    const riwayatPesanan = [
      ...pesananSelesai,
      ...pesananDibatalkan,
    ].sort(
      (a, b) =>
        new Date(b.createdAt).getTime() -
        new Date(a.createdAt).getTime(),
    );

    // Ambil daftar klaim pakaian hilang/rusak.
    const klaimList =
      await this.prisma.klaimKehilangan.findMany({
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

    // Pengeluaran hanya dihitung dari pesanan yang sudah lunas.
    const totalPengeluaran = allOrders
      .filter(
        (order) => order.statusPembayaran === 'LUNAS',
      )
      .reduce(
        (total, order) => total + order.totalHarga,
        0,
      );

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
        pesananSelesai: pesananSelesai.length,
        totalPengeluaran,
        totalKlaim: klaimList.length,
      },

      pesananAktif,
      pesananSelesai,
      pesananDibatalkan,
      riwayatPesanan,
      klaimKehilangan: klaimList,
    };
  }
}
