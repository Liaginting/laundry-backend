import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { DeliveryService } from '../delivery/delivery.service';

export class CreateOrderItemDto {
  serviceId!: number;
  jumlah!: number;
}

export class CreateOrderDto {
  customerId!: number;
  opsiPengambilan?: string; // AMBIL_SENDIRI, DIANTAR, DIJEMPUT, ANTAR_JEMPUT
  alamatPengantaran?: string;
  alamatLatitude?: number;
  alamatLongitude?: number;
  parfumId?: number;
  catatan?: string;
  details!: CreateOrderItemDto[];
}

export class PayQrisDto {
  nominalDibayar!: number;
  buktiPembayaran?: string;
  catatanPembayaran?: string;
}

export class VerifyPaymentDto {
  disetujui!: boolean;
  catatan?: string;
}

export class DelayCompensationDto {
  persentaseDiskon?: number; // e.g. 20 (20%)
  nominalDiskon?: number;
  keterangan?: string;
}

export class UpdateOrderStatusDto {
  status!: string;
}

@Injectable()
export class OrderService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly deliveryService: DeliveryService,
  ) {}

  // ============================================================
  // BUAT PESANAN (PRE-PAYMENT & ALAMAT NEMPEL & ONGKIR GMAPS)
  // ============================================================
  async createOrder(tenantId: number, userId: number, data: CreateOrderDto) {
    // 1. Cek pelanggan & ambil data alamat nempel
    const customer = await this.prisma.customer.findFirst({
      where: {
        id: data.customerId,
        tenantId,
      },
    });

    if (!customer) {
      throw new NotFoundException('Customer tidak ditemukan');
    }

    // 2. Cek tenant untuk info tarif per KM & lokasi laundry
    const tenant = await this.prisma.tenant.findUnique({
      where: { id: tenantId },
    });

    if (!tenant) {
      throw new NotFoundException('Tenant laundry tidak ditemukan');
    }

    // 3. Minimal harus ada satu layanan
    if (!data.details || data.details.length === 0) {
      throw new BadRequestException(
        'Minimal harus ada satu layanan dalam pesanan',
      );
    }

    // 4. Ambil semua ID layanan dan validasi
    const serviceIds = data.details.map((detail) => detail.serviceId);
    const services = await this.prisma.service.findMany({
      where: {
        id: { in: serviceIds },
        tenantId,
      },
    });

    if (services.length !== serviceIds.length) {
      throw new BadRequestException('Salah satu layanan tidak ditemukan');
    }

    // 5. Hitung subtotal layanan & estimasi durasi pengerjaan
    let subtotalLayanan = 0;
    let maxEstimasiJam = 48; // default 2 hari (48 jam)

    const orderDetails = data.details.map((detail) => {
      const service = services.find((item) => item.id === detail.serviceId);
      if (!service) {
        throw new BadRequestException(
          `Service ${detail.serviceId} tidak ditemukan`,
        );
      }

      if (detail.jumlah <= 0) {
        throw new BadRequestException('Jumlah layanan harus lebih dari 0');
      }

      const subtotal = service.harga * detail.jumlah;
      subtotalLayanan += subtotal;

      // Konversi estimasi waktu layanan ke jam untuk mencari max duration
      const durasiJam =
        service.satuanWaktu?.toUpperCase() === 'JAM'
          ? service.estimasiWaktu
          : service.estimasiWaktu * 24;

      if (durasiJam > maxEstimasiJam) {
        maxEstimasiJam = durasiJam;
      }

      return {
        serviceId: service.id,
        jumlah: detail.jumlah,
        harga: service.harga,
        subtotal,
      };
    });

    // 6. Alamat nempel di data pengguna (gunakan alamat pesanan jika ada, jika tidak pakai alamat profil customer)
    const alamatFinal =
      data.alamatPengantaran?.trim() || customer.alamat || 'Alamat Toko (Ambil di tempat)';
    const latFinal =
      data.alamatLatitude !== undefined
        ? Number(data.alamatLatitude)
        : customer.latitude;
    const lngFinal =
      data.alamatLongitude !== undefined
        ? Number(data.alamatLongitude)
        : customer.longitude;

    // 7. Hitung jarak dan ongkir antar-jemput via Google Maps / Haversine
    const opsiPengambilan = (
      data.opsiPengambilan || 'AMBIL_SENDIRI'
    ).toUpperCase();

    let jarakKm = 0;
    let biayaPengantaran = 0;
    let biayaPenjemputan = 0;
    let totalBiayaAntarJemput = 0;

    if (opsiPengambilan !== 'AMBIL_SENDIRI') {
      const tenantOrigin =
        tenant.latitude && tenant.longitude
          ? { latitude: tenant.latitude, longitude: tenant.longitude }
          : tenant.alamat || 'Lokasi Laundry';

      const customerDest =
        latFinal && lngFinal
          ? { latitude: latFinal, longitude: lngFinal }
          : alamatFinal;

      jarakKm = await this.deliveryService.calculateDistanceKm(
        tenantOrigin,
        customerDest,
      );

      const deliveryCost = this.deliveryService.calculateDeliveryCost(
        opsiPengambilan,
        jarakKm,
        tenant.tarifPerKm || 2500,
      );

      biayaPengantaran = deliveryCost.biayaPengantaran;
      biayaPenjemputan = deliveryCost.biayaPenjemputan;
      totalBiayaAntarJemput = deliveryCost.totalBiayaAntarJemput;
    }

    // 8. Total harga keseluruhan (Layanan + Ongkir Antar Jemput)
    const totalHarga = subtotalLayanan + totalBiayaAntarJemput;

    // 9. Estimasi Waktu Selesai (Target Selesai = Waktu Order + Durasi Layanan)
    const estimasiSelesaiAt = new Date(
      Date.now() + maxEstimasiJam * 60 * 60 * 1000,
    );

    // 10. Generate dynamic QRIS string untuk pelanggan
    const nomorPesanan = await this.generateOrderNumber(tenantId);
    const qrisString = this.generateQrisString(
      tenant.namaLaundry,
      nomorPesanan,
      totalHarga,
    );

    // 11. Simpan order dengan status awal MENUNGGU_PEMBAYARAN (Harus bayar dulu)
    const order = await this.prisma.order.create({
      data: {
        tenantId,
        customerId: data.customerId,
        userId,
        nomorPesanan,
        status: 'MENUNGGU_PEMBAYARAN',
        statusPembayaran: 'BELUM_DIBAYAR',
        metodePembayaran: 'QRIS',
        qrisString,
        opsiPengambilan,
        alamatPengantaran: alamatFinal,
        alamatLatitude: latFinal,
        alamatLongitude: lngFinal,
        jarakKm,
        biayaPengantaran,
        biayaPenjemputan,
        totalBiayaAntarJemput,
        subtotalLayanan,
        diskonKompensasi: 0,
        totalHarga,
        estimasiSelesaiAt,
        isOverdue: false,
        catatan: data.catatan,
        parfumId: data.parfumId,
        details: {
          create: orderDetails,
        },
      },
      include: {
        customer: true,
        user: {
          select: {
            id: true,
            nama: true,
            kodeKasir: true,
          },
        },
        details: {
          include: {
            service: true,
          },
        },
      },
    });

    return {
      message:
        'Pesanan berhasil dibuat. Silakan lakukan pembayaran via QRIS sebelum cucian diproses.',
      petunjukPembayaran: {
        metode: 'QRIS',
        qrisString: order.qrisString,
        totalHarusDibayar: order.totalHarga,
        subtotalLayanan: order.subtotalLayanan,
        ongkirAntarJemput: order.totalBiayaAntarJemput,
        jarakKm: order.jarakKm,
        statusPembayaran: order.statusPembayaran,
      },
      order: this.formatOrderResponse(order),
    };
  }

  // ============================================================
  // PEMBAYARAN QRIS DIISI OLEH PELANGGAN
  // ============================================================
  async payQris(tenantId: number, orderId: number, data: PayQrisDto) {
    const order = await this.prisma.order.findFirst({
      where: { id: orderId, tenantId },
    });

    if (!order) {
      throw new NotFoundException('Pesanan tidak ditemukan');
    }

    if (order.statusPembayaran === 'LUNAS') {
      throw new BadRequestException('Pesanan ini sudah berstatus LUNAS');
    }

    // Validasi nominal bayar tidak boleh kurang dari total tagihan
    if (data.nominalDibayar < order.totalHarga) {
      throw new BadRequestException(
        `Nominal pembayaran (Rp ${data.nominalDibayar.toLocaleString('id-ID')}) kurang dari total tagihan (Rp ${order.totalHarga.toLocaleString('id-ID')}). Harap bayar sesuai nominal.`,
      );
    }

    const updated = await this.prisma.order.update({
      where: { id: orderId },
      data: {
        statusPembayaran: 'MENUNGGU_VERIFIKASI',
        nominalDibayar: data.nominalDibayar,
        buktiPembayaran: data.buktiPembayaran || 'QRIS-PAYMENT-CONFIRMED-BY-USER',
        catatanPembayaran:
          data.catatanPembayaran ||
          `Pelanggan telah mengisi pembayaran QRIS sebesar Rp ${data.nominalDibayar.toLocaleString('id-ID')}`,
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

    return {
      message:
        'Konfirmasi pembayaran QRIS berhasil dikirim! Menunggu verifikasi admin/kasir untuk mulai proses cuci.',
      order: this.formatOrderResponse(updated),
    };
  }

  // ============================================================
  // VERIFIKASI PEMBAYARAN OLEH ADMIN / KASIR
  // ============================================================
  async verifyPayment(
    tenantId: number,
    orderId: number,
    data: VerifyPaymentDto,
  ) {
    const order = await this.prisma.order.findFirst({
      where: { id: orderId, tenantId },
      include: {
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

    if (data.disetujui) {
      // Hitung ulang estimasi selesai mulai dari pembayaran diterima
      let maxEstimasiJam = 48;
      for (const d of order.details) {
        const jam =
          d.service.satuanWaktu?.toUpperCase() === 'JAM'
            ? d.service.estimasiWaktu
            : d.service.estimasiWaktu * 24;
        if (jam > maxEstimasiJam) maxEstimasiJam = jam;
      }

      const estimasiSelesaiAt = new Date(
        Date.now() + maxEstimasiJam * 60 * 60 * 1000,
      );

      const updated = await this.prisma.order.update({
        where: { id: orderId },
        data: {
          statusPembayaran: 'LUNAS',
          status: 'DIPROSES',
          dibayarPada: new Date(),
          estimasiSelesaiAt,
          catatanPembayaran:
            data.catatan || 'Pembayaran QRIS telah diverifikasi valid oleh Admin.',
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

      return {
        message:
          'Pembayaran QRIS berhasil diverifikasi LUNAS. Status pesanan sekarang DIPROSES.',
        order: this.formatOrderResponse(updated),
      };
    } else {
      // Ditolak
      const updated = await this.prisma.order.update({
        where: { id: orderId },
        data: {
          statusPembayaran: 'BELUM_DIBAYAR',
          catatanPembayaran:
            data.catatan || 'Pembayaran QRIS ditolak/tidak valid. Harap bayar ulang.',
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

      return {
        message: 'Pembayaran ditolak. Pelanggan diminta mengisi ulang.',
        order: this.formatOrderResponse(updated),
      };
    }
  }

  // ============================================================
  // UPDATE STATUS PENGERJAAN LAUNDRY (HARUS BAYAR DULU GUARD)
  // ============================================================
  async updateStatus(tenantId: number, orderId: number, status: string) {
    const normStatus = status.toUpperCase();

    const allowedStatuses = [
      'MENUNGGU_PEMBAYARAN',
      'DIPROSES',
      'SEDANG_DICUCI',
      'SEDANG_DISETRIKA',
      'SIAP_DIAMBIL',
      'SEDANG_DIANTAR',
      'SELESAI',
      'DIBATALKAN',
    ];

    if (!allowedStatuses.includes(normStatus)) {
      throw new BadRequestException('Status pesanan tidak valid');
    }

    const order = await this.prisma.order.findFirst({
      where: {
        id: orderId,
        tenantId,
      },
    });

    if (!order) {
      throw new NotFoundException('Pesanan tidak ditemukan');
    }

    // SYARAT MUTLAK: HARUS BAYAR DULU SISTEMNYA!
    // Tidak boleh diproses cuci bila belum lunas
    const processingStatuses = [
      'DIPROSES',
      'SEDANG_DICUCI',
      'SEDANG_DISETRIKA',
      'SIAP_DIAMBIL',
      'SEDANG_DIANTAR',
      'SELESAI',
    ];

    if (
      processingStatuses.includes(normStatus) &&
      order.statusPembayaran !== 'LUNAS'
    ) {
      throw new BadRequestException(
        `Harus bayar dulu! Pesanan ini masih berstatus pembayaran '${order.statusPembayaran}'. Pembayaran QRIS harus LUNAS sebelum cucian diproses.`,
      );
    }

    const updatedOrder = await this.prisma.order.update({
      where: { id: orderId },
      data: {
        status: normStatus,
      },
      include: {
        customer: true,
        user: {
          select: {
            id: true,
            nama: true,
            kodeKasir: true,
          },
        },
        details: {
          include: {
            service: true,
          },
        },
      },
    });

    return this.formatOrderResponse(updatedOrder);
  }

  // ============================================================
  // PENANGANAN KETERLAMBATAN (> 2 HARI / OVERDUE SLA)
  // ============================================================
  async applyDelayCompensation(
    tenantId: number,
    orderId: number,
    dto: DelayCompensationDto,
  ) {
    const order = await this.prisma.order.findFirst({
      where: { id: orderId, tenantId },
    });

    if (!order) {
      throw new NotFoundException('Pesanan tidak ditemukan');
    }

    // Hitung nominal diskon kompensasi (default 20% jika pesanan lebih dari 2 hari / overdue)
    let diskonNominal = 0;
    if (dto.nominalDiskon && dto.nominalDiskon > 0) {
      diskonNominal = dto.nominalDiskon;
    } else {
      const persentase = dto.persentaseDiskon || 20;
      diskonNominal = Math.round((order.subtotalLayanan * persentase) / 100);
    }

    const hargaSetelahKompensasi = Math.max(
      0,
      order.totalHarga - diskonNominal,
    );

    const updated = await this.prisma.order.update({
      where: { id: orderId },
      data: {
        isOverdue: true,
        diskonKompensasi: diskonNominal,
        totalHarga: hargaSetelahKompensasi,
        keteranganKeterlambatan:
          dto.keterangan ||
          `Kompensasi keterlambatan pengerjaan melebihi SLA (> 2 hari): diskon Rp ${diskonNominal.toLocaleString('id-ID')}. Pesanan dialihkan ke PRIORITAS TINGGI.`,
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

    return {
      message:
        'Kompensasi keterlambatan berhasil diterapkan. Pesanan diprioritaskan!',
      diskonDiberikan: diskonNominal,
      totalHargaBaru: hargaSetelahKompensasi,
      order: this.formatOrderResponse(updated),
    };
  }

  // ============================================================
  // DASHBOARD ADMIN & RINGKASAN MONITORING
  // ============================================================
  async getAdminDashboard(tenantId: number) {
    const allOrders = await this.prisma.order.findMany({
      where: { tenantId },
      include: {
        customer: true,
        details: {
          include: {
            service: true,
          },
        },
        klaim: true,
      },
      orderBy: { createdAt: 'desc' },
    });

    const now = new Date();
    const todayStart = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate(),
    );

    // Filter & hitung metrik
    const ordersHariIni = allOrders.filter((o) => o.createdAt >= todayStart);
    const pendingPembayaran = allOrders.filter(
      (o) => o.statusPembayaran === 'BELUM_DIBAYAR',
    );
    const pendingVerifikasi = allOrders.filter(
      (o) => o.statusPembayaran === 'MENUNGGU_VERIFIKASI',
    );
    const sedangCuci = allOrders.filter((o) =>
      ['DIPROSES', 'SEDANG_DICUCI', 'SEDANG_DISETRIKA'].includes(o.status),
    );

    // Deteksi keterlambatan (> 2 hari atau lewat estimasiSelesaiAt)
    const overdueOrders = allOrders.filter((o) => {
      if (['SELESAI', 'DIBATALKAN'].includes(o.status)) return false;
      if (o.isOverdue) return true;
      if (o.estimasiSelesaiAt && new Date(o.estimasiSelesaiAt) < now) return true;
      // Jika order sudah berumur > 2 hari (48 jam) dan belum selesai
      const ageHours = (now.getTime() - new Date(o.createdAt).getTime()) / (1000 * 60 * 60);
      return ageHours >= 48;
    });

    // Klaim baju hilang / rusak
    const totalKlaim = await this.prisma.klaimKehilangan.count({
      where: { tenantId },
    });
    const klaimPerluTindakan = await this.prisma.klaimKehilangan.findMany({
      where: {
        tenantId,
        status: { in: ['DIAJUKAN', 'DIPERIKSA'] },
      },
      include: {
        order: { select: { nomorPesanan: true } },
        customer: { select: { nama: true, noTelepon: true } },
      },
    });

    const pendapatanHariIni = ordersHariIni
      .filter((o) => o.statusPembayaran === 'LUNAS')
      .reduce((acc, curr) => acc + curr.totalHarga, 0);

    const pendapatanTotal = allOrders
      .filter((o) => o.statusPembayaran === 'LUNAS')
      .reduce((acc, curr) => acc + curr.totalHarga, 0);

    return {
      statistik: {
        totalPesanan: allOrders.length,
        pesananHariIni: ordersHariIni.length,
        menungguPembayaran: pendingPembayaran.length,
        menungguVerifikasiQris: pendingVerifikasi.length,
        sedangDicuci: sedangCuci.length,
        pesananTerlambat: overdueOrders.length,
        klaimBajuHilang: totalKlaim,
        klaimMenungguPenyelesaian: klaimPerluTindakan.length,
        pendapatanHariIni,
        pendapatanTotal,
      },
      perluPerhatianSegera: {
        verifikasiQris: pendingVerifikasi.map((o) => this.formatOrderResponse(o)),
        pesananTerlambatLebih2Hari: overdueOrders.map((o) =>
          this.formatOrderResponse(o),
        ),
        klaimBajuHilang: klaimPerluTindakan,
      },
    };
  }

  // ============================================================
  // TAMPILKAN SEMUA PESANAN
  // ============================================================
  async findAll(tenantId: number) {
    const orders = await this.prisma.order.findMany({
      where: { tenantId },
      include: {
        customer: true,
        user: {
          select: {
            id: true,
            nama: true,
            kodeKasir: true,
          },
        },
        details: {
          include: {
            service: true,
          },
        },
        klaim: true,
      },
      orderBy: {
        createdAt: 'desc',
      },
    });

    return orders.map((o) => this.formatOrderResponse(o));
  }

  // ============================================================
  // TAMPILKAN DETAIL PESANAN
  // ============================================================
  async findOne(tenantId: number, id: number) {
    const order = await this.prisma.order.findFirst({
      where: {
        id,
        tenantId,
      },
      include: {
        customer: true,
        user: {
          select: {
            id: true,
            nama: true,
            kodeKasir: true,
          },
        },
        details: {
          include: {
            service: true,
          },
        },
        klaim: true,
      },
    });

    if (!order) {
      throw new NotFoundException('Pesanan tidak ditemukan');
    }

    return this.formatOrderResponse(order);
  }

  // ============================================================
  // GENERATE NOMOR PESANAN
  // ============================================================
  private async generateOrderNumber(tenantId: number): Promise<string> {
    const count = await this.prisma.order.count({
      where: { tenantId },
    });
    const nextNumber = count + 1;
    return `ORD-${String(nextNumber).padStart(4, '0')}`;
  }

  // ============================================================
  // SIMULASI QRIS STRING
  // ============================================================
  private generateQrisString(
    namaLaundry: string,
    nomorPesanan: string,
    amount: number,
  ): string {
    const cleanName = namaLaundry.replace(/[^a-zA-Z0-9 ]/g, '').toUpperCase();
    return `00020101021226500016ID.CO.QRIS.WWW01189360099900000000020215${nomorPesanan}520458125303360540${amount}5802ID59${cleanName.length < 10 ? '0' + cleanName.length : cleanName.length}${cleanName}6007JAKARTA6304ABCD`;
  }

  // ============================================================
  // FORMAT ORDER RESPONSE DENGAN ESTIMASI SISA WAKTU & STATUS OVERDUE
  // ============================================================
  private formatOrderResponse(order: any) {
    const now = new Date();
    let isOverdue = order.isOverdue || false;
    let sisaWaktuStr = 'Belum dimulai';

    if (order.estimasiSelesaiAt) {
      const target = new Date(order.estimasiSelesaiAt);
      const diffMs = target.getTime() - now.getTime();

      if (diffMs <= 0 && !['SELESAI', 'DIBATALKAN'].includes(order.status)) {
        isOverdue = true;
        const overdueHours = Math.abs(Math.floor(diffMs / (1000 * 60 * 60)));
        sisaWaktuStr = `Terlambat ${overdueHours} jam (Overdue SLA)`;
      } else if (!['SELESAI', 'DIBATALKAN'].includes(order.status)) {
        const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
        const diffDays = Math.floor(diffHours / 24);
        const remHours = diffHours % 24;
        sisaWaktuStr =
          diffDays > 0
            ? `${diffDays} hari ${remHours} jam lagi`
            : `${remHours} jam lagi`;
      } else {
        sisaWaktuStr = order.status === 'SELESAI' ? 'Selesai' : 'Dibatalkan';
      }
    }

    return {
      ...order,
      isOverdue,
      sisaWaktu: sisaWaktuStr,
    };
  }
}
