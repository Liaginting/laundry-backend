import {
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

export class CreateServiceDto {
  namaLayanan!: string;
  kategori?: string; // KILOAN, SATUAN, BED_COVER, SEPATU_TAS, KARPET_GORDYN, EXPRESS
  tipe?: string;     // REGULER, KILAT, EXPRESS
  harga!: number;
  satuan?: string;   // KG, PCS, PASANG, METER
  estimasiWaktu?: number;
  satuanWaktu?: string; // HARI, JAM
  deskripsi?: string;
}

export class UpdateServiceDto {
  namaLayanan?: string;
  kategori?: string;
  tipe?: string;
  harga?: number;
  satuan?: string;
  estimasiWaktu?: number;
  satuanWaktu?: string;
  deskripsi?: string;
}

@Injectable()
export class ServiceService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(tenantId: number, kategori?: string) {
    const whereClause: any = { tenantId };
    if (kategori) {
      whereClause.kategori = kategori.toUpperCase();
    }

    return this.prisma.service.findMany({
      where: whereClause,
      orderBy: [
        { kategori: 'asc' },
        { harga: 'asc' },
      ],
    });
  }

  async getCategories(tenantId: number) {
    const services = await this.prisma.service.findMany({
      where: { tenantId },
      orderBy: [
        { kategori: 'asc' },
        { harga: 'asc' },
      ],
    });

    const grouped: Record<string, typeof services> = {};

    for (const item of services) {
      const kat = item.kategori || 'LAINNYA';
      if (!grouped[kat]) {
        grouped[kat] = [];
      }
      grouped[kat].push(item);
    }

    return {
      kategoriTersedia: Object.keys(grouped),
      katalogLayanan: grouped,
    };
  }

  async create(tenantId: number, data: CreateServiceDto) {
    return this.prisma.service.create({
      data: {
        tenantId,
        namaLayanan: data.namaLayanan,
        kategori: data.kategori ? data.kategori.toUpperCase() : 'KILOAN',
        tipe: data.tipe ?? 'REGULER',
        harga: Number(data.harga),
        satuan: data.satuan ? data.satuan.toUpperCase() : 'KG',
        estimasiWaktu: data.estimasiWaktu ? Number(data.estimasiWaktu) : 2,
        satuanWaktu: data.satuanWaktu ? data.satuanWaktu.toUpperCase() : 'HARI',
        deskripsi: data.deskripsi,
      },
    });
  }

  async findOne(tenantId: number, id: number) {
    const service = await this.prisma.service.findFirst({
      where: {
        id,
        tenantId,
      },
    });

    if (!service) {
      throw new NotFoundException('Layanan tidak ditemukan');
    }

    return service;
  }

  async update(tenantId: number, id: number, data: Partial<CreateServiceDto>) {
    await this.findOne(tenantId, id);

    return this.prisma.service.update({
      where: { id },
      data: {
        ...(data.namaLayanan && { namaLayanan: data.namaLayanan }),
        ...(data.kategori && { kategori: data.kategori.toUpperCase() }),
        ...(data.tipe && { tipe: data.tipe }),
        ...(data.harga !== undefined && { harga: Number(data.harga) }),
        ...(data.satuan && { satuan: data.satuan.toUpperCase() }),
        ...(data.estimasiWaktu !== undefined && {
          estimasiWaktu: Number(data.estimasiWaktu),
        }),
        ...(data.satuanWaktu && {
          satuanWaktu: data.satuanWaktu.toUpperCase(),
        }),
        ...(data.deskripsi !== undefined && { deskripsi: data.deskripsi }),
      },
    });
  }

  async remove(tenantId: number, id: number) {
    const service = await this.prisma.service.findFirst({
      where: {
        id,
        tenantId,
      },
    });

    if (!service) {
      throw new NotFoundException('Layanan tidak ditemukan');
    }

    return this.prisma.service.delete({
      where: {
        id: service.id,
      },
    });
  }

  /**
   * Mengisi paket layanan standar jika tenant baru belum memiliki layanan.
   */
  async seedDefaultServices(tenantId: number) {
    const defaultServices = [
      // Kategori Kiloan
      {
        namaLayanan: 'Cuci Komplit Reguler',
        kategori: 'KILOAN',
        tipe: 'REGULER',
        harga: 7000,
        satuan: 'KG',
        estimasiWaktu: 2,
        satuanWaktu: 'HARI',
        deskripsi: 'Cuci bersih, pengeringan, setrika rapi, dan parfum.',
      },
      {
        namaLayanan: 'Cuci Komplit Express 1 Hari',
        kategori: 'EXPRESS',
        tipe: 'EXPRESS',
        harga: 12000,
        satuan: 'KG',
        estimasiWaktu: 1,
        satuanWaktu: 'HARI',
        deskripsi: 'Selesai dalam 24 jam dengan prioritas pengerjaan.',
      },
      {
        namaLayanan: 'Cuci Kering Saja',
        kategori: 'KILOAN',
        tipe: 'REGULER',
        harga: 5000,
        satuan: 'KG',
        estimasiWaktu: 1,
        satuanWaktu: 'HARI',
        deskripsi: 'Cuci dan kering lipat tanpa setrika.',
      },
      {
        namaLayanan: 'Setrika Saja',
        kategori: 'KILOAN',
        tipe: 'REGULER',
        harga: 5000,
        satuan: 'KG',
        estimasiWaktu: 1,
        satuanWaktu: 'HARI',
        deskripsi: 'Setrika uap rapi bergaransi licin.',
      },
      // Kategori Satuan
      {
        namaLayanan: 'Kemeja / Blus',
        kategori: 'SATUAN',
        tipe: 'SATUAN',
        harga: 15000,
        satuan: 'PCS',
        estimasiWaktu: 2,
        satuanWaktu: 'HARI',
        deskripsi: 'Perawatan khusus kemeja kerja/pesta dan gantungan baju.',
      },
      {
        namaLayanan: 'Jas / Blazer Pria & Wanita',
        kategori: 'SATUAN',
        tipe: 'SATUAN',
        harga: 35000,
        satuan: 'PCS',
        estimasiWaktu: 3,
        satuanWaktu: 'HARI',
        deskripsi: 'Dry clean khusus jas, pelindung dust cover & hanger premium.',
      },
      {
        namaLayanan: 'Celana Panjang Jeans / Bahan',
        kategori: 'SATUAN',
        tipe: 'SATUAN',
        harga: 15000,
        satuan: 'PCS',
        estimasiWaktu: 2,
        satuanWaktu: 'HARI',
        deskripsi: 'Cuci satuan menjaga keaslian serat kain.',
      },
      // Kategori Bed Cover & Perlengkapan Rumah
      {
        namaLayanan: 'Bed Cover King Size',
        kategori: 'BED_COVER',
        tipe: 'SATUAN',
        harga: 30000,
        satuan: 'PCS',
        estimasiWaktu: 2,
        satuanWaktu: 'HARI',
        deskripsi: 'Cuci bersih tungau, harum dan kemasan plastik vakum/tas.',
      },
      {
        namaLayanan: 'Bed Cover Single Size',
        kategori: 'BED_COVER',
        tipe: 'SATUAN',
        harga: 22000,
        satuan: 'PCS',
        estimasiWaktu: 2,
        satuanWaktu: 'HARI',
        deskripsi: 'Cuci bersih wangi dan higienis.',
      },
      // Kategori Sepatu & Tas
      {
        namaLayanan: 'Cuci Sepatu Sneaker Reguler',
        kategori: 'SEPATU_TAS',
        tipe: 'SATUAN',
        harga: 30000,
        satuan: 'PASANG',
        estimasiWaktu: 2,
        satuanWaktu: 'HARI',
        deskripsi: 'Deep cleaning upper, midsole, dan outsole sepatu.',
      },
      {
        namaLayanan: 'Cuci Tas Ransel / Backpack',
        kategori: 'SEPATU_TAS',
        tipe: 'SATUAN',
        harga: 25000,
        satuan: 'PCS',
        estimasiWaktu: 2,
        satuanWaktu: 'HARI',
        deskripsi: 'Pembersihan noda dan bau pada kompartemen tas.',
      },
    ];

    const results = [];
    for (const s of defaultServices) {
      const created = await this.prisma.service.create({
        data: {
          tenantId,
          ...s,
        },
      });
      results.push(created);
    }
    return results;
  }
}
