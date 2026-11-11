import { Test, TestingModule } from '@nestjs/testing';
import { ClaimsService } from './claims.service';
import { PrismaService } from '../prisma/prisma.service';

describe('ClaimsService', () => {
  let service: ClaimsService;
  let prismaMock: any;

  beforeEach(async () => {
    prismaMock = {
      order: {
        findFirst: jest.fn(),
      },
      klaimKehilangan: {
        create: jest.fn(),
        findMany: jest.fn(),
        findFirst: jest.fn(),
        update: jest.fn(),
      },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ClaimsService,
        {
          provide: PrismaService,
          useValue: prismaMock,
        },
      ],
    }).compile();

    service = module.get<ClaimsService>(ClaimsService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('createClaim', () => {
    it('should create claim for lost/damaged clothes with laundry compensation policy note', async () => {
      prismaMock.order.findFirst.mockResolvedValue({
        id: 1,
        tenantId: 1,
        customerId: 10,
        details: [{ harga: 20000 }],
      });

      prismaMock.klaimKehilangan.create.mockImplementation((args: any) =>
        Promise.resolve({
          id: 1,
          ...args.data,
        }),
      );

      const result = await service.createClaim(1, {
        orderId: 1,
        namaBarang: 'Kemeja Formal Putih',
        kategoriBarang: 'SATUAN',
        deskripsi: 'Kemeja hilang saat pengantaran',
        estimasiNilai: 150000,
      });

      expect(prismaMock.klaimKehilangan.create).toHaveBeenCalled();
      expect(result.namaBarang).toBe('Kemeja Formal Putih');
      expect(result.status).toBe('DIAJUKAN');
      expect(result.catatanPenyelesaian).toContain('10x biaya layanan');
    });
  });

  describe('resolveClaim', () => {
    it('should allow admin to resolve claim with approved compensation amount', async () => {
      prismaMock.klaimKehilangan.findFirst.mockResolvedValue({
        id: 1,
        tenantId: 1,
        status: 'DIAJUKAN',
      });

      prismaMock.klaimKehilangan.update.mockResolvedValue({
        id: 1,
        status: 'DISETUJUI',
        nominalKompensasi: 120000,
        catatanPenyelesaian: 'Klaim disetujui, dana diganti tunai/transfer',
      });

      const res = await service.resolveClaim(1, 1, {
        status: 'DISETUJUI',
        nominalKompensasi: 120000,
        catatanPenyelesaian: 'Klaim disetujui, dana diganti tunai/transfer',
      });

      expect(res.claim.status).toBe('DISETUJUI');
      expect(res.claim.nominalKompensasi).toBe(120000);
    });
  });
});
