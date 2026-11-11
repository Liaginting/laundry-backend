import { Injectable, Logger } from '@nestjs/common';

export interface LocationCoordinates {
  latitude: number;
  longitude: number;
}

export interface DeliveryCalculationResult {
  jarakKm: number;
  tarifPerKm: number;
  opsiPengambilan: string;
  biayaPengantaran: number;
  biayaPenjemputan: number;
  totalBiayaAntarJemput: number;
  catatanRute?: string;
}

@Injectable()
export class DeliveryService {
  private readonly logger = new Logger(DeliveryService.name);

  /**
   * Menghitung jarak (KM) antara 2 titik koordinat.
   * Menggunakan Google Maps Distance Matrix API bila GOOGLE_MAPS_API_KEY tersedia,
   * atau Fallback ke formula Haversine (geodesic distance).
   */
  async calculateDistanceKm(
    origin: LocationCoordinates | string,
    destination: LocationCoordinates | string,
  ): Promise<number> {
    const apiKey = process.env.GOOGLE_MAPS_API_KEY;

    // 1. Coba gunakan Google Maps Distance Matrix API bila API Key dikonfigurasi
    if (apiKey && apiKey.trim() !== '') {
      try {
        const originStr =
          typeof origin === 'string'
            ? encodeURIComponent(origin)
            : `${origin.latitude},${origin.longitude}`;
        const destStr =
          typeof destination === 'string'
            ? encodeURIComponent(destination)
            : `${destination.latitude},${destination.longitude}`;

        const url = `https://maps.googleapis.com/maps/api/distancematrix/json?origins=${originStr}&destinations=${destStr}&key=${apiKey}&mode=driving`;
        const res = await fetch(url);
        const data = await res.json();

        if (
          data.status === 'OK' &&
          data.rows?.[0]?.elements?.[0]?.status === 'OK'
        ) {
          const distanceMeters = data.rows[0].elements[0].distance.value;
          const distanceKm = Math.round((distanceMeters / 1000) * 10) / 10;
          return distanceKm > 0.1 ? distanceKm : 0.5;
        }
      } catch (err: any) {
        this.logger.warn(
          `Gagal memanggil Google Maps API, beralih ke fallback koordinat: ${err?.message || err}`,
        );
      }
    }

    // 2. Fallback: Hitung dengan Haversine formula jika berupa koordinat angka
    if (
      typeof origin === 'object' &&
      typeof destination === 'object' &&
      origin.latitude &&
      origin.longitude &&
      destination.latitude &&
      destination.longitude
    ) {
      return this.haversineDistanceKm(origin, destination);
    }

    // 3. Fallback default jika koordinat belum diisi lengkap (estimasi rute dalam kota = 2.5 KM)
    return 2.5;
  }

  /**
   * Formula Haversine untuk kalkulasi jarak radius bumi berdasarkan lat/long
   */
  haversineDistanceKm(
    coord1: LocationCoordinates,
    coord2: LocationCoordinates,
  ): number {
    const R = 6371; // Radius bumi dalam KM
    const dLat = this.deg2rad(coord2.latitude - coord1.latitude);
    const dLon = this.deg2rad(coord2.longitude - coord1.longitude);

    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(this.deg2rad(coord1.latitude)) *
        Math.cos(this.deg2rad(coord2.latitude)) *
        Math.sin(dLon / 2) *
        Math.sin(dLon / 2);

    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    const distance = R * c;

    // Pembulatan 1 desimal
    const rounded = Math.round(distance * 10) / 10;
    return rounded > 0.1 ? rounded : 0.5;
  }

  private deg2rad(deg: number): number {
    return deg * (Math.PI / 180);
  }

  /**
   * Menghitung rincian biaya antar / jemput berdasarkan opsi yang dipilih:
   * - AMBIL_SENDIRI: 0
   * - DIANTAR: tarifPerKm * jarakKm
   * - DIJEMPUT: tarifPerKm * jarakKm
   * - ANTAR_JEMPUT: 2 * (tarifPerKm * jarakKm)
   */
  calculateDeliveryCost(
    opsiPengambilan: string,
    jarakKm: number,
    tarifPerKm: number = 2500,
  ): DeliveryCalculationResult {
    const normOption = (opsiPengambilan || 'AMBIL_SENDIRI').toUpperCase();
    const effectiveKm = Math.max(1, Math.ceil(jarakKm)); // Minimal dihitung 1 km
    const singleTripCost = effectiveKm * tarifPerKm;

    let biayaPengantaran = 0;
    let biayaPenjemputan = 0;

    switch (normOption) {
      case 'DIANTAR':
        biayaPengantaran = singleTripCost;
        break;
      case 'DIJEMPUT':
        biayaPenjemputan = singleTripCost;
        break;
      case 'ANTAR_JEMPUT':
        biayaPenjemputan = singleTripCost;
        biayaPengantaran = singleTripCost;
        break;
      case 'AMBIL_SENDIRI':
      default:
        // Tidak ada biaya tambahan antar jemput
        break;
    }

    const totalBiayaAntarJemput = biayaPengantaran + biayaPenjemputan;

    return {
      jarakKm,
      tarifPerKm,
      opsiPengambilan: normOption,
      biayaPengantaran,
      biayaPenjemputan,
      totalBiayaAntarJemput,
      catatanRute: `${jarakKm} km (${tarifPerKm}/km)`,
    };
  }
}
