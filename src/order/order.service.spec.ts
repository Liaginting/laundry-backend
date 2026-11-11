import { Test, TestingModule } from '@nestjs/testing';
import { OrderService } from './order.service';
import { PrismaService } from '../prisma/prisma.service';
import { DeliveryService } from '../delivery/delivery.service';
import { BadRequestException } from '@nestjs/common';

describe('OrderService', () => {
  let service: OrderService;
  let prismaMock: any;
  let deliveryMock: any;

  beforeEach(async () => {
    prismaMock = {
      customer: {
        findFirst: jest.fn(),
      },
      tenant: {
        findUnique: jest.fn(),
      },
      service: {
        findMany: jest.fn(),
      },
      order: {
        create: jest.fn(),
        findFirst: jest.fn(),
        findMany: jest.fn(),
        update: jest.fn(),
        count: jest.fn(),
      },
      klaimKehilangan: {
        count: jest.fn(),
        findMany: jest.fn(),
      },
    };

    deliveryMock = {
      calculateDistanceKm: jest.fn().mockResolvedValue(3.5),
      calculateDeliveryCost: jest.fn().mockReturnValue({
        jarakKm: 3.5,
        tarifPerKm: 2500,
        opsiPengambilan: 'DIANTAR',
        biayaPengantaran: 10000,
        biayaPenjemputan: 0,
        totalBiayaAntarJemput: 10000,
      }),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        OrderService,
        {
          provide: PrismaService,
          useValue: prismaMock,
        },
        {
          provide: DeliveryService,
          useValue: deliveryMock,
        },
      ],
    }).compile();

    service = module.get<OrderService>(OrderService);
  });

  describe('createOrder', () => {
    it('should use customer saved address (alamat nempel) and calculate delivery cost', async () => {
      prismaMock.customer.findFirst.mockResolvedValue({
        id: 10,
        nama: 'Budi Santoso',
        noTelepon: '08123456789',
        alamat: 'Jl. Merdeka No. 45, Jakarta',
        latitude: -6.18,
        longitude: 106.82,
      });

      prismaMock.tenant.findUnique.mockResolvedValue({
        id: 1,
        namaLaundry: 'Berkah Laundry',
        tarifPerKm: 2500,
        latitude: -6.17,
        longitude: 106.82,
      });

      prismaMock.service.findMany.mockResolvedValue([
        {
          id: 1,
          namaLayanan: 'Cuci Kiloan Reguler',
          harga: 8000,
          estimasiWaktu: 2,
          satuanWaktu: 'HARI',
        },
      ]);

      prismaMock.order.count.mockResolvedValue(0);

      prismaMock.order.create.mockImplementation((args: any) =>
        Promise.resolve({
          id: 101,
          ...args.data,
          customer: { nama: 'Budi Santoso' },
          user: { nama: 'Kasir 1' },
          details: [],
        }),
      );

      const res = await service.createOrder(1, 1, {
        customerId: 10,
        opsiPengambilan: 'DIANTAR',
        details: [{ serviceId: 1, jumlah: 3 }], // 3 kg = 24.000
      });

      expect(prismaMock.order.create).toHaveBeenCalled();
      const createData = prismaMock.order.create.mock.calls[0][0].data;

      // Alamat nempel dari customer
      expect(createData.alamatPengantaran).toBe('Jl. Merdeka No. 45, Jakarta');
      // Ongkir dihitung
      expect(createData.totalBiayaAntarJemput).toBe(10000);
      // Status awal pre-payment
      expect(createData.status).toBe('MENUNGGU_PEMBAYARAN');
      expect(createData.statusPembayaran).toBe('BELUM_DIBAYAR');
      // Total tagihan = 24000 + 10000 = 34000
      expect(createData.totalHarga).toBe(34000);
      // QRIS string generated
      expect(createData.qrisString).toBeDefined();
    });
  });

  describe('payQris (Pelanggan mengisi pembayaran QRIS)', () => {
    it('should reject payment if nominal is less than total price', async () => {
      prismaMock.order.findFirst.mockResolvedValue({
        id: 101,
        tenantId: 1,
        totalHarga: 50000,
        statusPembayaran: 'BELUM_DIBAYAR',
      });

      await expect(
        service.payQris(1, 101, {
          nominalDibayar: 40000, // kurang
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('should set status to MENUNGGU_VERIFIKASI when nominal is valid', async () => {
      prismaMock.order.findFirst.mockResolvedValue({
        id: 101,
        tenantId: 1,
        totalHarga: 50000,
        statusPembayaran: 'BELUM_DIBAYAR',
      });

      prismaMock.order.update.mockResolvedValue({
        id: 101,
        statusPembayaran: 'MENUNGGU_VERIFIKASI',
        nominalDibayar: 50000,
        buktiPembayaran: 'TRX-QRIS-9988',
        details: [],
      });

      const res = await service.payQris(1, 101, {
        nominalDibayar: 50000,
        buktiPembayaran: 'TRX-QRIS-9988',
      });

      expect(res.order.statusPembayaran).toBe('MENUNGGU_VERIFIKASI');
    });
  });

  describe('Harus Bayar Dulu System Guard', () => {
    it('should throw BadRequestException if staff tries to process order before payment is LUNAS', async () => {
      prismaMock.order.findFirst.mockResolvedValue({
        id: 101,
        tenantId: 1,
        status: 'MENUNGGU_PEMBAYARAN',
        statusPembayaran: 'BELUM_DIBAYAR', // Belum lunas
      });

      await expect(
        service.updateStatus(1, 101, 'DIPROSES'),
      ).rejects.toThrow('Harus bayar dulu');
    });

    it('should allow status update when order is LUNAS', async () => {
      prismaMock.order.findFirst.mockResolvedValue({
        id: 101,
        tenantId: 1,
        status: 'DIPROSES',
        statusPembayaran: 'LUNAS',
      });

      prismaMock.order.update.mockResolvedValue({
        id: 101,
        status: 'SEDANG_DICUCI',
        statusPembayaran: 'LUNAS',
        details: [],
      });

      const res = await service.updateStatus(1, 101, 'SEDANG_DICUCI');
      expect(res.status).toBe('SEDANG_DICUCI');
    });
  });

  describe('Keterlambatan > 2 Hari (SLA Overdue & Delay Compensation)', () => {
    it('should apply compensation discount and prioritize late order', async () => {
      prismaMock.order.findFirst.mockResolvedValue({
        id: 101,
        tenantId: 1,
        subtotalLayanan: 50000,
        totalHarga: 50000,
      });

      prismaMock.order.update.mockImplementation((args: any) =>
        Promise.resolve({
          id: 101,
          ...args.data,
          details: [],
        }),
      );

      const res = await service.applyDelayCompensation(1, 101, {
        persentaseDiskon: 20, // 20% dari 50000 = 10000
      });

      expect(res.diskonDiberikan).toBe(10000);
      expect(res.totalHargaBaru).toBe(40000);
      expect(res.order.isOverdue).toBe(true);
    });
  });
});
