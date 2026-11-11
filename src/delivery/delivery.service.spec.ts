import { DeliveryService } from './delivery.service';

describe('DeliveryService', () => {
  let service: DeliveryService;

  beforeEach(() => {
    service = new DeliveryService();
  });

  describe('haversineDistanceKm', () => {
    it('should accurately calculate distance between two coordinates', () => {
      // Jarak Monas Jakarta ke Bundaran HI (~2.3 km)
      const monas = { latitude: -6.175392, longitude: 106.827153 };
      const bundaranHi = { latitude: -6.195325, longitude: 106.823126 };

      const dist = service.haversineDistanceKm(monas, bundaranHi);
      expect(dist).toBeGreaterThan(1.5);
      expect(dist).toBeLessThan(3.0);
    });
  });

  describe('calculateDeliveryCost', () => {
    it('should return 0 for AMBIL_SENDIRI', () => {
      const result = service.calculateDeliveryCost('AMBIL_SENDIRI', 5.0, 2500);
      expect(result.biayaPengantaran).toBe(0);
      expect(result.biayaPenjemputan).toBe(0);
      expect(result.totalBiayaAntarJemput).toBe(0);
    });

    it('should calculate cost for DIANTAR (delivery only)', () => {
      const result = service.calculateDeliveryCost('DIANTAR', 4.0, 2500);
      expect(result.biayaPengantaran).toBe(10000); // 4 * 2500
      expect(result.biayaPenjemputan).toBe(0);
      expect(result.totalBiayaAntarJemput).toBe(10000);
    });

    it('should calculate cost for DIJEMPUT (pickup only)', () => {
      const result = service.calculateDeliveryCost('DIJEMPUT', 3.0, 3000);
      expect(result.biayaPengantaran).toBe(0);
      expect(result.biayaPenjemputan).toBe(9000); // 3 * 3000
      expect(result.totalBiayaAntarJemput).toBe(9000);
    });

    it('should calculate double cost for ANTAR_JEMPUT (pickup and delivery)', () => {
      const result = service.calculateDeliveryCost('ANTAR_JEMPUT', 4.0, 2500);
      expect(result.biayaPengantaran).toBe(10000);
      expect(result.biayaPenjemputan).toBe(10000);
      expect(result.totalBiayaAntarJemput).toBe(20000);
    });
  });
});
