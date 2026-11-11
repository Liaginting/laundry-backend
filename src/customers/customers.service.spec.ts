import { Test, TestingModule } from '@nestjs/testing';
import { CustomersService } from './customers.service';
import { PrismaService } from '../prisma/prisma.service';

describe('CustomersService', () => {
  let service: CustomersService;
  let prismaMock: any;

  beforeEach(async () => {
    prismaMock = {
      customer: {
        findMany: jest.fn(),
        create: jest.fn(),
        findFirst: jest.fn(),
        update: jest.fn(),
      },
      order: {
        findMany: jest.fn(),
      },
      klaimKehilangan: {
        findMany: jest.fn(),
      },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CustomersService,
        {
          provide: PrismaService,
          useValue: prismaMock,
        },
      ],
    }).compile();

    service = module.get<CustomersService>(CustomersService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('create and update with attached address', () => {
    it('should save customer with address and geolocation coordinates', async () => {
      prismaMock.customer.create.mockImplementation((args: any) =>
        Promise.resolve({ id: 1, ...args.data }),
      );

      const res = await service.create(1, {
        nama: 'Siti Aminah',
        noTelepon: '081399887766',
        alamat: 'Jl. Sudirman No 12, Bandung',
        latitude: -6.917464,
        longitude: 107.619122,
        catatanAlamat: 'Pagar hijau depan minimarket',
      });

      expect(res.nama).toBe('Siti Aminah');
      expect(res.alamat).toBe('Jl. Sudirman No 12, Bandung');
      expect(res.latitude).toBe(-6.917464);
    });
  });

  describe('getDashboard', () => {
    it('should return complete customer dashboard with address, active orders, and claims', async () => {
      prismaMock.customer.findFirst.mockResolvedValue({
        id: 1,
        nama: 'Siti Aminah',
        noTelepon: '081399887766',
        alamat: 'Jl. Sudirman No 12, Bandung',
        latitude: -6.917464,
        longitude: 107.619122,
        catatanAlamat: 'Pagar hijau depan minimarket',
      });

      prismaMock.order.findMany.mockResolvedValue([
        {
          id: 10,
          status: 'DIPROSES',
          statusPembayaran: 'LUNAS',
          totalHarga: 45000,
          estimasiSelesaiAt: new Date(Date.now() + 24 * 60 * 60 * 1000), // besok
          details: [],
          klaim: [],
        },
      ]);

      prismaMock.klaimKehilangan.findMany.mockResolvedValue([]);

      const dashboard = await service.getDashboard(1, 1);

      expect(dashboard.customer.alamatNempel.alamat).toBe(
        'Jl. Sudirman No 12, Bandung',
      );
      expect(dashboard.ringkasan.pesananAktif).toBe(1);
      expect(dashboard.pesananAktif[0].sisaWaktu).toBeDefined();
    });
  });
});
