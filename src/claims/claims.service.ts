import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

export class CreateClaimDto {
  orderId!: number;
  customerId?: number;
  namaBarang!: string;
  kategoriBarang?: string; // ATASAN, BAWAHAN, GAUN_JAS, BED_COVER, SEPATU, LAINNYA
  deskripsi!: string;
  fotoBukti?: string;
  estimasiNilai?: number;
}

export class ResolveClaimDto {
  status!: 'DISETUJUI' | 'DITOLAK' | 'DIGANTI_RUGI' | 'DIPERIKSA';
  nominalKompensasi?: number;
  catatanPenyelesaian?: string;
}

@Injectable()
export class ClaimsService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Pelanggan atau Kasir mengajukan klaim baju hilang / rusak pada pesanan
   */
  async createClaim(
    tenantId: number,
    data: CreateClaimDto,
    fallbackCustomerId?: number,
  ) {
    // 1. Cek pesanan
    const order = await this.prisma.order.findFirst({
      where: {
        id: data.orderId,
        tenantId,
      },
      include: {
        customer: true,
        details: {
          include: {
            service: true,
          },
        },
      },
    });

    if (!order) {
      throw new NotFoundException('Pesanan tidak ditemukan');
    }

    const customerId = data.customerId || fallbackCustomerId || order.customerId;

    // 2. Kalkulasi batas rekomendasi kompensasi standar (hingga 10x biaya cuci satuan / layanan)
    const baseServicePrice =
      order.details.length > 0 ? order.details[0].harga : 15000;
    const estimasiKompensasiMaksimal = baseServicePrice * 10;

    return this.prisma.klaimKehilangan.create({
      data: {
        tenantId,
        orderId: data.orderId,
        customerId,
        namaBarang: data.namaBarang,
        kategoriBarang: data.kategoriBarang || 'SATUAN',
        deskripsi: data.deskripsi,
        fotoBukti: data.fotoBukti,
        estimasiNilai: data.estimasiNilai || null,
        status: 'DIAJUKAN',
        nominalKompensasi: 0,
        catatanPenyelesaian: `Estimasi batas ganti rugi standar kebijakan laundry: maksimal Rp ${estimasiKompensasiMaksimal.toLocaleString('id-ID')} (10x biaya layanan). Menunggu peninjauan admin.`,
      },
      include: {
        order: {
          select: {
            nomorPesanan: true,
            status: true,
            totalHarga: true,
          },
        },
        customer: {
          select: {
            nama: true,
            noTelepon: true,
          },
        },
      },
    });
  }

  /**
   * Mengambil semua klaim untuk admin/staff
   */
  async findAll(tenantId: number, status?: string) {
    const where: any = { tenantId };
    if (status) {
      where.status = status.toUpperCase();
    }

    return this.prisma.klaimKehilangan.findMany({
      where,
      include: {
        order: {
          select: {
            nomorPesanan: true,
            status: true,
            totalHarga: true,
            createdAt: true,
          },
        },
        customer: {
          select: {
            nama: true,
            noTelepon: true,
            alamat: true,
          },
        },
      },
      orderBy: {
        createdAt: 'desc',
      },
    });
  }

  /**
   * Detail satu klaim
   */
  async findOne(tenantId: number, id: number) {
    const claim = await this.prisma.klaimKehilangan.findFirst({
      where: {
        id,
        tenantId,
      },
      include: {
        order: {
          include: {
            details: {
              include: {
                service: true,
              },
            },
          },
        },
        customer: true,
      },
    });

    if (!claim) {
      throw new NotFoundException('Klaim kehilangan tidak ditemukan');
    }

    return claim;
  }

  /**
   * Daftar klaim milik customer tertentu
   */
  async findByCustomer(tenantId: number, customerId: number) {
    return this.prisma.klaimKehilangan.findMany({
      where: {
        tenantId,
        customerId,
      },
      include: {
        order: {
          select: {
            nomorPesanan: true,
            status: true,
            createdAt: true,
          },
        },
      },
      orderBy: {
        createdAt: 'desc',
      },
    });
  }

  /**
   * Admin memproses dan menyelesaikan klaim kehilangan / ganti rugi
   */
  async resolveClaim(tenantId: number, id: number, dto: ResolveClaimDto) {
    const claim = await this.findOne(tenantId, id);

    const validStatuses = [
      'DIPERIKSA',
      'DISETUJUI',
      'DITOLAK',
      'DIGANTI_RUGI',
    ];

    if (!validStatuses.includes(dto.status)) {
      throw new BadRequestException('Status klaim tidak valid');
    }

    const updated = await this.prisma.klaimKehilangan.update({
      where: { id: claim.id },
      data: {
        status: dto.status,
        ...(dto.nominalKompensasi !== undefined && {
          nominalKompensasi: Number(dto.nominalKompensasi),
        }),
        ...(dto.catatanPenyelesaian !== undefined && {
          catatanPenyelesaian: dto.catatanPenyelesaian,
        }),
      },
      include: {
        order: {
          select: {
            nomorPesanan: true,
          },
        },
        customer: {
          select: {
            nama: true,
            noTelepon: true,
          },
        },
      },
    });

    return {
      message: `Status klaim berhasil diperbarui menjadi ${dto.status}`,
      claim: updated,
    };
  }
}
