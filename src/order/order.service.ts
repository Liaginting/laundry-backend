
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
  opsiPengambilan?: string;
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

export class PayCashierDto {
  metodePembayaran!: string;
  nominalDibayar!: number;
}

export class VerifyPaymentDto {
  disetujui!: boolean;
  catatan?: string;
}

export class DelayCompensationDto {
  persentaseDiskon?: number;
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
  // BUAT PESANAN
  // ============================================================
  async createOrder(
    tenantId: number,
    userId: number,
    data: CreateOrderDto,
    role: string,
    customerId: number,
  ) {
    const normalizedRole = role.toUpperCase();

    if (!['ADMIN', 'STAFF', 'CUSTOMER'].includes(normalizedRole)) {
      throw new BadRequestException('Role pengguna tidak valid');
    }

    const finalCustomerId = Number(customerId);

    if (!Number.isInteger(finalCustomerId) || finalCustomerId <= 0) {
      throw new BadRequestException('ID pelanggan tidak valid');
    }

    const customer = await this.prisma.customer.findFirst({
      where: {
        id: finalCustomerId,
        tenantId,
        ...(normalizedRole === 'CUSTOMER' ? { userId } : {}),
      },
    });

    if (!customer) {
      throw new NotFoundException('Customer tidak ditemukan');
    }

    const tenant = await this.prisma.tenant.findUnique({
      where: { id: tenantId },
    });

    if (!tenant) {
      throw new NotFoundException('Tenant laundry tidak ditemukan');
    }

    if (!data.details || data.details.length === 0) {
      throw new BadRequestException(
        'Minimal harus ada satu layanan dalam pesanan',
      );
    }

    const serviceIds = data.details.map((detail) =>
      Number(detail.serviceId),
    );

    if (
      serviceIds.some(
        (id) => !Number.isInteger(id) || id <= 0,
      )
    ) {
      throw new BadRequestException('ID layanan tidak valid');
    }

    const uniqueServiceIds = [...new Set(serviceIds)];

    const services = await this.prisma.service.findMany({
      where: {
        id: { in: uniqueServiceIds },
        tenantId,
      },
    });

    if (services.length !== uniqueServiceIds.length) {
      throw new BadRequestException(
        'Salah satu layanan tidak ditemukan',
      );
    }

    let subtotalLayanan = 0;
    let maxEstimasiJam = 48;

    const orderDetails = data.details.map((detail) => {
      const service = services.find(
        (item) => item.id === Number(detail.serviceId),
      );

      if (!service) {
        throw new BadRequestException(
          `Service ${detail.serviceId} tidak ditemukan`,
        );
      }

      const jumlah = Number(detail.jumlah);

      if (!Number.isFinite(jumlah) || jumlah <= 0) {
        throw new BadRequestException(
          'Jumlah layanan harus lebih dari 0',
        );
      }

      const subtotal = service.harga * jumlah;
      subtotalLayanan += subtotal;

      const durasiJam =
        service.satuanWaktu?.toUpperCase() === 'JAM'
          ? service.estimasiWaktu
          : service.estimasiWaktu * 24;

      if (durasiJam > maxEstimasiJam) {
        maxEstimasiJam = durasiJam;
      }

      return {
        serviceId: service.id,
        jumlah,
        harga: service.harga,
        subtotal,
      };
    });

    const opsiPengambilan = (
      data.opsiPengambilan || 'AMBIL_SENDIRI'
    ).toUpperCase();

    const opsiValid = [
      'AMBIL_SENDIRI',
      'DIANTAR',
      'DIJEMPUT',
      'ANTAR_JEMPUT',
    ];

    if (!opsiValid.includes(opsiPengambilan)) {
      throw new BadRequestException(
        'Opsi pengambilan tidak valid',
      );
    }

    const membutuhkanAlamat = [
      'DIANTAR',
      'DIJEMPUT',
      'ANTAR_JEMPUT',
    ].includes(opsiPengambilan);

    const alamatInput = data.alamatPengantaran?.trim();

    const alamatFinal =
      alamatInput || customer.alamat || '';

    if (membutuhkanAlamat && !alamatFinal) {
      throw new BadRequestException(
        'Alamat diperlukan untuk layanan antar atau jemput',
      );
    }

    const latFinal =
      data.alamatLatitude !== undefined
        ? Number(data.alamatLatitude)
        : customer.latitude;

    const lngFinal =
      data.alamatLongitude !== undefined
        ? Number(data.alamatLongitude)
        : customer.longitude;

    let jarakKm = 0;
    let biayaPengantaran = 0;
    let biayaPenjemputan = 0;
    let totalBiayaAntarJemput = 0;

    if (membutuhkanAlamat) {
      const tenantOrigin =
        tenant.latitude != null && tenant.longitude != null
          ? {
              latitude: tenant.latitude,
              longitude: tenant.longitude,
            }
          : tenant.alamat || 'Lokasi Laundry';

      const customerDest =
        latFinal != null &&
        lngFinal != null &&
        Number.isFinite(Number(latFinal)) &&
        Number.isFinite(Number(lngFinal))
          ? {
              latitude: Number(latFinal),
              longitude: Number(lngFinal),
            }
          : alamatFinal;

      jarakKm = await this.deliveryService.calculateDistanceKm(
        tenantOrigin,
        customerDest,
      );

      const deliveryCost =
        this.deliveryService.calculateDeliveryCost(
          opsiPengambilan,
          jarakKm,
          tenant.tarifPerKm || 2500,
        );

      biayaPengantaran = deliveryCost.biayaPengantaran;
      biayaPenjemputan = deliveryCost.biayaPenjemputan;
      totalBiayaAntarJemput =
        deliveryCost.totalBiayaAntarJemput;
    }

    const totalHarga =
      subtotalLayanan + totalBiayaAntarJemput;

    const estimasiSelesaiAt = new Date(
      Date.now() + maxEstimasiJam * 60 * 60 * 1000,
    );

    const nomorPesanan =
      await this.generateOrderNumber(tenantId);

    const qrisString = this.generateQrisString(
      tenant.namaLaundry,
      nomorPesanan,
      totalHarga,
    );

    const order = await this.prisma.order.create({
      data: {
        tenantId,
        customerId: finalCustomerId,
        userId,
        nomorPesanan,
        status: 'MENUNGGU_PEMBAYARAN',
        statusPembayaran: 'BELUM_DIBAYAR',
        metodePembayaran: 'QRIS',
        qrisString,
        opsiPengambilan,
        alamatPengantaran:
          alamatFinal || 'Alamat Toko (Ambil di tempat)',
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
        biayaPengantaran: order.biayaPengantaran,
        biayaPenjemputan: order.biayaPenjemputan,
        jarakKm: order.jarakKm,
        statusPembayaran: order.statusPembayaran,
      },
      order: this.formatOrderResponse(order),
    };
  }

  // ============================================================
  // PEMBAYARAN QRIS LAMA
  // ============================================================
  async payQris(
    tenantId: number,
    orderId: number,
    data: PayQrisDto,
    customerId: number,
  ) {
    const order = await this.prisma.order.findFirst({
      where: {
        id: orderId,
        tenantId,
        customerId,
      },
    });

    if (!order) {
      throw new NotFoundException('Pesanan tidak ditemukan');
    }

    if (order.status === 'DIBATALKAN') {
      throw new BadRequestException(
        'Pesanan yang dibatalkan tidak dapat dibayar',
      );
    }

    if (order.statusPembayaran === 'LUNAS') {
      throw new BadRequestException(
        'Pesanan ini sudah berstatus LUNAS',
      );
    }

    if (order.statusPembayaran === 'MENUNGGU_VERIFIKASI') {
      throw new BadRequestException(
        'Pembayaran sebelumnya masih menunggu verifikasi admin/kasir.',
      );
    }

    const nominal = Number(data.nominalDibayar);

    if (!Number.isSafeInteger(nominal) || nominal <= 0) {
      throw new BadRequestException(
        'Nominal pembayaran harus berupa angka bulat lebih dari 0',
      );
    }

    if (nominal < order.totalHarga) {
      throw new BadRequestException(
        `Nominal pembayaran kurang dari total tagihan Rp ${order.totalHarga.toLocaleString('id-ID')}`,
      );
    }

    if (!data.buktiPembayaran?.trim()) {
      throw new BadRequestException(
        'Bukti pembayaran wajib disertakan',
      );
    }

    const updated = await this.prisma.order.update({
      where: { id: orderId },
      data: {
        statusPembayaran: 'MENUNGGU_VERIFIKASI',
        nominalDibayar: nominal,
        buktiPembayaran: data.buktiPembayaran,
        catatanPembayaran:
          data.catatanPembayaran ||
          `Pelanggan mengirim pembayaran QRIS sebesar Rp ${nominal.toLocaleString('id-ID')}`,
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
        'Konfirmasi pembayaran QRIS berhasil dikirim. Menunggu verifikasi admin/kasir.',
      order: this.formatOrderResponse(updated),
    };
  }

  // ============================================================
  // UPLOAD BUKTI PEMBAYARAN QRIS PELANGGAN
  // ============================================================
  async uploadPaymentProof(
    tenantId: number,
    orderId: number,
    customerId: number,
    data: {
      nominalDibayar: number;
      catatanPembayaran?: string;
    },
    buktiPembayaran: string,
  ) {
    const order = await this.prisma.order.findFirst({
      where: {
        id: orderId,
        tenantId,
        customerId,
      },
    });

    if (!order) {
      throw new NotFoundException('Pesanan tidak ditemukan');
    }

    if (order.status === 'DIBATALKAN') {
      throw new BadRequestException(
        'Pesanan yang dibatalkan tidak dapat dibayar',
      );
    }

    if (order.statusPembayaran === 'LUNAS') {
      throw new BadRequestException(
        'Pesanan ini sudah berstatus LUNAS',
      );
    }

    if (order.statusPembayaran === 'MENUNGGU_VERIFIKASI') {
      throw new BadRequestException(
        'Bukti pembayaran sebelumnya masih menunggu verifikasi',
      );
    }

    if (!buktiPembayaran) {
      throw new BadRequestException(
        'Bukti pembayaran wajib diunggah',
      );
    }

    const nominal = Number(data.nominalDibayar);

    if (!Number.isSafeInteger(nominal) || nominal <= 0) {
      throw new BadRequestException(
        'Nominal pembayaran harus berupa angka bulat lebih dari 0',
      );
    }

    if (nominal < order.totalHarga) {
      throw new BadRequestException(
        `Nominal pembayaran kurang. Total tagihan Rp ${order.totalHarga.toLocaleString('id-ID')}`,
      );
    }

    const updated = await this.prisma.order.update({
      where: {
        id: orderId,
      },
      data: {
        metodePembayaran: 'QRIS',
        statusPembayaran: 'MENUNGGU_VERIFIKASI',
        nominalDibayar: nominal,
        buktiPembayaran,
        catatanPembayaran:
          data.catatanPembayaran?.trim() ||
          'Pelanggan telah mengunggah bukti pembayaran QRIS.',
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
        'Bukti pembayaran berhasil dikirim. Silakan menunggu verifikasi admin/kasir.',
      order: this.formatOrderResponse(updated),
    };
  }

  // ============================================================
  // PEMBAYARAN LANGSUNG DI KASIR (TUNAI / QRIS)
  // ============================================================
  async payCashier(
    tenantId: number,
    orderId: number,
    data: PayCashierDto,
  ) {
    const metode = String(data.metodePembayaran || '').toUpperCase();
    const nominal = Number(data.nominalDibayar);

    if (!['TUNAI', 'QRIS'].includes(metode)) {
      throw new BadRequestException(
        'Metode pembayaran hanya boleh TUNAI atau QRIS.',
      );
    }

    if (!Number.isSafeInteger(nominal) || nominal <= 0) {
      throw new BadRequestException(
        'Nominal pembayaran harus berupa angka bulat lebih dari 0.',
      );
    }

    const order = await this.prisma.order.findFirst({
      where: {
        id: orderId,
        tenantId,
      },
    });

    if (!order) {
      throw new NotFoundException('Pesanan tidak ditemukan.');
    }

    if (order.statusPembayaran === 'LUNAS') {
      throw new BadRequestException(
        'Pesanan ini sudah dibayar lunas.',
      );
    }

    if (order.status === 'DIBATALKAN') {
      throw new BadRequestException(
        'Pesanan yang dibatalkan tidak dapat dibayar.',
      );
    }

    if (order.statusPembayaran === 'MENUNGGU_VERIFIKASI') {
      throw new BadRequestException(
        'Pesanan memiliki pembayaran online yang menunggu verifikasi. Selesaikan verifikasi terlebih dahulu.',
      );
    }

    if (nominal < order.totalHarga) {
      throw new BadRequestException(
        `Nominal pembayaran kurang. Total tagihan Rp ${order.totalHarga.toLocaleString('id-ID')}.`,
      );
    }

    const updated = await this.prisma.order.update({
      where: {
        id: orderId,
      },
      data: {
        metodePembayaran: metode,
        nominalDibayar: nominal,
        statusPembayaran: 'LUNAS',
        status: 'DIPROSES',
        dibayarPada: new Date(),
        catatanPembayaran:
          metode === 'TUNAI'
            ? 'Pembayaran tunai diterima dan dikonfirmasi oleh kasir.'
            : 'Pembayaran QRIS telah diperiksa dan dikonfirmasi oleh kasir.',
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
      message: `Pembayaran ${metode} berhasil dikonfirmasi. Pesanan sekarang berstatus DIPROSES.`,
      kembalian:
        metode === 'TUNAI'
          ? nominal - order.totalHarga
          : 0,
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
      where: {
        id: orderId,
        tenantId,
      },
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

    if (order.statusPembayaran !== 'MENUNGGU_VERIFIKASI') {
      throw new BadRequestException(
        'Pesanan belum memiliki pembayaran yang menunggu verifikasi.',
      );
    }

    if (data.disetujui === true) {
      let maxEstimasiJam = 48;

      for (const detail of order.details) {
        const jam =
          detail.service.satuanWaktu?.toUpperCase() === 'JAM'
            ? detail.service.estimasiWaktu
            : detail.service.estimasiWaktu * 24;

        if (jam > maxEstimasiJam) {
          maxEstimasiJam = jam;
        }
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
            data.catatan ||
            'Pembayaran QRIS telah diverifikasi valid oleh Admin/Kasir.',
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
    }

    const updated = await this.prisma.order.update({
      where: { id: orderId },
      data: {
        statusPembayaran: 'BELUM_DIBAYAR',
        buktiPembayaran: null,
        nominalDibayar: 0,
        catatanPembayaran:
          data.catatan ||
          'Pembayaran QRIS ditolak/tidak valid. Harap bayar ulang.',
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
        'Pembayaran ditolak. Pelanggan diminta mengisi ulang pembayaran.',
      order: this.formatOrderResponse(updated),
    };
  }

  // ============================================================
  // UPDATE STATUS PENGERJAAN LAUNDRY
  // ============================================================
  async updateStatus(
    tenantId: number,
    orderId: number,
    data: UpdateOrderStatusDto | string,
  ) {
    const normStatus = (
      typeof data === 'string' ? data : data.status
    )?.toUpperCase();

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

    if (!normStatus || !allowedStatuses.includes(normStatus)) {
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
        `Harus bayar dulu! Pesanan ini masih berstatus pembayaran '${order.statusPembayaran}'. Pembayaran harus LUNAS sebelum cucian diproses.`,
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
  // KOMPENSASI KETERLAMBATAN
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

    let diskonNominal = 0;

    if (dto.nominalDiskon && dto.nominalDiskon > 0) {
      diskonNominal = dto.nominalDiskon;
    } else {
      const persentase = dto.persentaseDiskon || 20;

      diskonNominal = Math.round(
        (order.subtotalLayanan * persentase) / 100,
      );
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

    const ordersHariIni = allOrders.filter(
      (o) => o.createdAt >= todayStart,
    );

    const pendingPembayaran = allOrders.filter(
      (o) => o.statusPembayaran === 'BELUM_DIBAYAR',
    );

    const pendingVerifikasi = allOrders.filter(
      (o) => o.statusPembayaran === 'MENUNGGU_VERIFIKASI',
    );

    const sedangCuci = allOrders.filter((o) =>
      ['DIPROSES', 'SEDANG_DICUCI', 'SEDANG_DISETRIKA'].includes(
        o.status,
      ),
    );

    const overdueOrders = allOrders.filter((o) => {
      if (['SELESAI', 'DIBATALKAN'].includes(o.status)) {
        return false;
      }

      if (o.isOverdue) return true;

      if (
        o.estimasiSelesaiAt &&
        new Date(o.estimasiSelesaiAt) < now
      ) {
        return true;
      }

      const ageHours =
        (now.getTime() - new Date(o.createdAt).getTime()) /
        (1000 * 60 * 60);

      return ageHours >= 48;
    });

    const totalKlaim =
      await this.prisma.klaimKehilangan.count({
        where: { tenantId },
      });

    const klaimPerluTindakan =
      await this.prisma.klaimKehilangan.findMany({
        where: {
          tenantId,
          status: {
            in: ['DIAJUKAN', 'DIPERIKSA'],
          },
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
        klaimMenungguPenyelesaian:
          klaimPerluTindakan.length,
        pendapatanHariIni,
        pendapatanTotal,
      },
      perluPerhatianSegera: {
        verifikasiQris: pendingVerifikasi.map((o) =>
          this.formatOrderResponse(o),
        ),
        pesananTerlambatLebih2Hari: overdueOrders.map((o) =>
          this.formatOrderResponse(o),
        ),
        klaimBajuHilang: klaimPerluTindakan,
      },
    };
  }

  // ============================================================
  // TAMPILKAN PESANAN
  // ============================================================
  async findAll(
    tenantId: number,
    role?: string,
    customerId?: number,
  ) {
    const normalizedRole = role?.toUpperCase();

    if (
      normalizedRole === 'CUSTOMER' &&
      (!customerId || !Number.isInteger(customerId))
    ) {
      throw new NotFoundException(
        'Profil pelanggan tidak ditemukan',
      );
    }

    const orders = await this.prisma.order.findMany({
      where: {
        tenantId,
        ...(normalizedRole === 'CUSTOMER' ? { customerId } : {}),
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
      orderBy: {
        createdAt: 'desc',
      },
    });

    return orders.map((o) => this.formatOrderResponse(o));
  }

  // ============================================================
  // TAMPILKAN DETAIL PESANAN
  // ============================================================
  async findOne(
    tenantId: number,
    id: number,
    role?: string,
    customerId?: number,
  ) {
    const normalizedRole = role?.toUpperCase();

    const order = await this.prisma.order.findFirst({
      where: {
        id,
        tenantId,
        ...(normalizedRole === 'CUSTOMER' ? { customerId } : {}),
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
  private async generateOrderNumber(
    tenantId: number,
  ): Promise<string> {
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
    const cleanName = namaLaundry
      .replace(/[^a-zA-Z0-9 ]/g, '')
      .toUpperCase();

    return `00020101021226500016ID.CO.QRIS.WWW01189360099900000000020215${nomorPesanan}520458125303360540${amount}5802ID59${cleanName.length < 10 ? '0' + cleanName.length : cleanName.length}${cleanName}6007JAKARTA6304ABCD`;
  }

  // ============================================================
  // FORMAT ORDER RESPONSE
  // ============================================================
  private formatOrderResponse(order: any) {
    const now = new Date();

    let isOverdue = order.isOverdue || false;
    let sisaWaktuStr = 'Belum dimulai';

    if (order.estimasiSelesaiAt) {
      const target = new Date(order.estimasiSelesaiAt);
      const diffMs = target.getTime() - now.getTime();

      if (
        diffMs <= 0 &&
        !['SELESAI', 'DIBATALKAN'].includes(order.status)
      ) {
        isOverdue = true;

        const overdueHours = Math.abs(
          Math.floor(diffMs / (1000 * 60 * 60)),
        );

        sisaWaktuStr =
          `Terlambat ${overdueHours} jam (Overdue SLA)`;
      } else if (
        !['SELESAI', 'DIBATALKAN'].includes(order.status)
      ) {
        const diffHours = Math.floor(
          diffMs / (1000 * 60 * 60),
        );

        const diffDays = Math.floor(diffHours / 24);
        const remHours = diffHours % 24;

        sisaWaktuStr =
          diffDays > 0
            ? `${diffDays} hari ${remHours} jam lagi`
            : `${remHours} jam lagi`;
      } else {
        sisaWaktuStr =
          order.status === 'SELESAI'
            ? 'Selesai'
            : 'Dibatalkan';
      }
    }

    return {
      ...order,
      isOverdue,
      sisaWaktu: sisaWaktuStr,
    };
  }
}
