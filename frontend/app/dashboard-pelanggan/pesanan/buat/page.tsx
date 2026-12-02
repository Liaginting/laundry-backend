
"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";

const API_URL = "http://localhost:3000/api";

type User = {
  id: number;
  tenantId: number;
  customerId: number;
  nama: string;
  role: string;
};

type Service = {
  id: number;
  namaLayanan: string;
  tipe: string;
  harga: number;
  satuan: string;
  estimasiWaktu: number;
  satuanWaktu: string;
};

type SelectedService = {
  serviceId: number;
  jumlah: number;
};

type CustomerAddress = {
  alamat?: string;
  latitude?: number;
  longitude?: number;
  catatanAlamat?: string;
};

const formatRupiah = (value: number) =>
  new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(value || 0);

export default function BuatPesananPelangganPage() {
  const router = useRouter();

  const [services, setServices] = useState<Service[]>([]);
  const [selectedServices, setSelectedServices] = useState<SelectedService[]>([]);
  const [alamat, setAlamat] = useState("");
  const [catatanAlamat, setCatatanAlamat] = useState("");
  const [catatan, setCatatan] = useState("");
  const [opsiPengambilan, setOpsiPengambilan] = useState("AMBIL_SENDIRI");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [customerAddress, setCustomerAddress] = useState<CustomerAddress | null>(null);
  const [user, setUser] = useState<User | null>(null);

  const fetchData = useCallback(async () => {
    const token = localStorage.getItem("accessToken");
    const storedUser = localStorage.getItem("user");

    if (!token || !storedUser) {
      router.push("/login-pelanggan");
      return;
    }

    try {
      setLoading(true);
      setError("");

      const userData: User = JSON.parse(storedUser);

      if (userData.role !== "CUSTOMER" || !userData.customerId) {
        router.push("/login-pelanggan");
        return;
      }

      setUser(userData);

      const headers = {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      };

      const [serviceResponse, customerResponse] = await Promise.all([
        fetch(`${API_URL}/services`, { headers, cache: "no-store" }),
        fetch(`${API_URL}/customers/${userData.customerId}/dashboard`, {
          headers,
          cache: "no-store",
        }),
      ]);

      if (
        serviceResponse.status === 401 ||
        serviceResponse.status === 403 ||
        customerResponse.status === 401 ||
        customerResponse.status === 403
      ) {
        localStorage.removeItem("accessToken");
        localStorage.removeItem("user");
        router.push("/login-pelanggan");
        return;
      }

      if (!serviceResponse.ok) {
        throw new Error("Gagal mengambil daftar layanan laundry.");
      }

      if (!customerResponse.ok) {
        throw new Error("Gagal mengambil informasi pelanggan.");
      }

      const serviceData = await serviceResponse.json();
      const customerData = await customerResponse.json();

      setServices(
        Array.isArray(serviceData) ? serviceData : serviceData.data || []
      );

      const savedAddress = customerData.customer?.alamatNempel || {};

      setCustomerAddress(savedAddress);
      setAlamat(savedAddress.alamat || "");
      setCatatanAlamat(savedAddress.catatanAlamat || "");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Terjadi kesalahan saat mengambil data."
      );
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  function toggleService(serviceId: number) {
    setSelectedServices((previous) => {
      const exists = previous.some((item) => item.serviceId === serviceId);

      if (exists) {
        return previous.filter((item) => item.serviceId !== serviceId);
      }

      return [...previous, { serviceId, jumlah: 1 }];
    });
  }

  function updateQuantity(serviceId: number, jumlah: number) {
    setSelectedServices((previous) =>
      previous.map((item) =>
        item.serviceId === serviceId
          ? { ...item, jumlah: Math.max(0.1, jumlah) }
          : item
      )
    );
  }

  const totalHarga = selectedServices.reduce((total, item) => {
    const service = services.find((service) => service.id === item.serviceId);
    return total + (service ? service.harga * item.jumlah : 0);
  }, 0);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();

    const token = localStorage.getItem("accessToken");

    if (!token || !user) {
      router.push("/login-pelanggan");
      return;
    }

    if (selectedServices.length === 0) {
      setError("Silakan pilih minimal satu layanan laundry.");
      return;
    }

    if (
      (opsiPengambilan === "DIJEMPUT" || opsiPengambilan === "DIANTAR") &&
      !alamat.trim()
    ) {
      setError("Alamat harus diisi untuk layanan pengantaran atau penjemputan.");
      return;
    }

    try {
      setSubmitting(true);
      setError("");

      const payload = {
        opsiPengambilan,
        alamatPengantaran: alamat.trim() || undefined,
        alamatLatitude: customerAddress?.latitude,
        alamatLongitude: customerAddress?.longitude,
        catatan: catatan.trim() || undefined,
        details: selectedServices.map((item) => ({
          serviceId: item.serviceId,
          jumlah: item.jumlah,
        })),
      };

      const response = await fetch(`${API_URL}/orders`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      });

      const result = await response.json();

      if (response.status === 401 || response.status === 403) {
        localStorage.removeItem("accessToken");
        localStorage.removeItem("user");
        router.push("/login-pelanggan");
        return;
      }

      if (!response.ok) {
        throw new Error(result.message || "Gagal membuat pesanan laundry.");
      }

      // Pastikan ID pesanan berhasil diterima dari backend.
      if (!result.order?.id) {
        throw new Error("Pesanan berhasil diproses, tetapi ID pesanan tidak ditemukan.");
      }

      // Langsung arahkan pelanggan ke halaman pembayaran.
      router.push(
        `/dashboard-pelanggan/pesanan/${result.order.id}/pembayaran`
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Terjadi kesalahan saat membuat pesanan."
      );
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return (
      <main className="min-h-screen bg-[#F5F9FF] flex items-center justify-center">
        <p className="text-gray-500">Memuat data pemesanan...</p>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#F5F9FF]">
      <header className="bg-white border-b border-gray-200">
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 bg-blue-100 rounded-xl flex items-center justify-center text-2xl">
              🧺
            </div>
            <div>
              <h1 className="font-bold text-gray-900 text-lg">WashFlow</h1>
              <p className="text-xs text-gray-500">Buat Pesanan Laundry</p>
            </div>
          </div>

          <button
            onClick={() => router.push("/dashboard-pelanggan")}
            className="text-sm text-gray-600 hover:text-blue-600 font-medium"
          >
            ← Kembali ke Dashboard
          </button>
        </div>
      </header>

      <div className="max-w-6xl mx-auto px-6 py-8">
        <div className="mb-8">
          <h2 className="text-3xl font-bold text-gray-900">
            Buat Pesanan Laundry
          </h2>
          <p className="text-gray-500 mt-2">
            Pilih layanan dan lengkapi informasi pesanan Anda.
          </p>
        </div>

        {error && (
          <div className="mb-6 bg-red-50 border border-red-200 text-red-700 rounded-xl p-4 text-sm">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit}>
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 space-y-6">
              <section className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6">
                <div className="mb-5">
                  <h3 className="font-bold text-gray-900 text-lg">
                    1. Pilih Layanan
                  </h3>
                  <p className="text-sm text-gray-500 mt-1">
                    Anda dapat memilih lebih dari satu layanan.
                  </p>
                </div>

                {services.length === 0 ? (
                  <div className="text-center py-8">
                    <p className="text-3xl mb-3">🫧</p>
                    <p className="text-sm text-gray-500">
                      Belum ada layanan laundry tersedia.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {services.map((service) => {
                      const selected = selectedServices.find(
                        (item) => item.serviceId === service.id
                      );

                      return (
                        <div
                          key={service.id}
                          className={`border rounded-xl p-4 transition ${
                            selected
                              ? "border-blue-500 bg-blue-50"
                              : "border-gray-200 hover:border-blue-300"
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-4">
                            <label className="flex items-center gap-3 flex-1 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={!!selected}
                                onChange={() => toggleService(service.id)}
                                className="w-5 h-5 accent-blue-600"
                              />
                              <div>
                                <p className="font-semibold text-gray-900">
                                  {service.namaLayanan}
                                </p>
                                <p className="text-xs text-gray-500 mt-1">
                                  {service.tipe} · Estimasi {service.estimasiWaktu}{" "}
                                  {service.satuanWaktu}
                                </p>
                                <p className="text-sm text-blue-600 font-semibold mt-2">
                                  {formatRupiah(service.harga)} / {service.satuan}
                                </p>
                              </div>
                            </label>

                            {selected && (
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateQuantity(service.id, selected.jumlah - 1)
                                  }
                                  disabled={selected.jumlah <= 0.1}
                                  className="w-8 h-8 rounded-lg border border-gray-300 hover:bg-gray-100 disabled:opacity-40"
                                >
                                  −
                                </button>
                                <input
                                  type="number"
                                  min="0.1"
                                  step="0.1"
                                  value={selected.jumlah}
                                  onChange={(e) =>
                                    updateQuantity(service.id, Number(e.target.value))
                                  }
                                  className="w-16 border border-gray-300 rounded-lg text-center py-1.5 text-sm text-gray-900"
                                />
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateQuantity(service.id, selected.jumlah + 1)
                                  }
                                  className="w-8 h-8 rounded-lg border border-gray-300 hover:bg-gray-100"
                                >
                                  +
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>

              <section className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6">
                <h3 className="font-bold text-gray-900 text-lg mb-2">
                  2. Opsi Pengambilan
                </h3>
                <p className="text-sm text-gray-500 mb-5">
                  Pilih cara penyerahan cucian Anda.
                </p>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  {[
                    {
                      value: "AMBIL_SENDIRI",
                      icon: "🏪",
                      title: "Antar Sendiri",
                      description: "Datang langsung ke laundry",
                    },
                    {
                      value: "DIJEMPUT",
                      icon: "🛵",
                      title: "Dijemput",
                      description: "Cucian dijemput dari alamat",
                    },
                    {
                      value: "DIANTAR",
                      icon: "🚚",
                      title: "Diantar",
                      description: "Pesanan diantar setelah selesai",
                    },
                  ].map((option) => (
                    <button
                      key={option.value}
                      type="button"
                      onClick={() => setOpsiPengambilan(option.value)}
                      className={`text-left rounded-xl border p-4 transition ${
                        opsiPengambilan === option.value
                          ? "border-blue-500 bg-blue-50"
                          : "border-gray-200 hover:border-blue-300"
                      }`}
                    >
                      <div className="text-2xl mb-2">{option.icon}</div>
                      <p className="font-semibold text-gray-900 text-sm">
                        {option.title}
                      </p>
                      <p className="text-xs text-gray-500 mt-1">
                        {option.description}
                      </p>
                      {opsiPengambilan === option.value && (
                        <p className="text-xs text-blue-600 font-semibold mt-3">
                          ✓ Dipilih
                        </p>
                      )}
                    </button>
                  ))}
                </div>
              </section>

              {opsiPengambilan !== "AMBIL_SENDIRI" && (
                <section className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6">
                  <h3 className="font-bold text-gray-900 text-lg mb-2">
                    3. Alamat
                  </h3>
                  <p className="text-sm text-gray-500 mb-5">
                    {opsiPengambilan === "DIJEMPUT"
                      ? "Alamat untuk penjemputan cucian."
                      : "Alamat tujuan pengantaran pesanan."}
                  </p>

                  <div className="mb-4">
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Alamat Lengkap
                    </label>
                    <textarea
                      value={alamat}
                      onChange={(e) => setAlamat(e.target.value)}
                      rows={3}
                      required
                      placeholder="Masukkan alamat lengkap..."
                      className="w-full border border-gray-300 rounded-xl px-4 py-3 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Catatan Alamat
                    </label>
                    <input
                      value={catatanAlamat}
                      onChange={(e) => setCatatanAlamat(e.target.value)}
                      placeholder="Contoh: Rumah pagar hitam, dekat minimarket"
                      className="w-full border border-gray-300 rounded-xl px-4 py-3 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                </section>
              )}

              <section className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6">
                <h3 className="font-bold text-gray-900 text-lg mb-2">
                  4. Catatan Pesanan
                </h3>
                <p className="text-sm text-gray-500 mb-4">
                  Tambahkan informasi khusus jika diperlukan.
                </p>
                <textarea
                  value={catatan}
                  onChange={(e) => setCatatan(e.target.value)}
                  rows={3}
                  placeholder="Contoh: Pisahkan pakaian putih dan berwarna..."
                  className="w-full border border-gray-300 rounded-xl px-4 py-3 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </section>
            </div>

            <div className="lg:col-span-1">
              <section className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6 sticky top-6">
                <h3 className="font-bold text-gray-900 text-lg mb-5">
                  Ringkasan Pesanan
                </h3>

                <div className="space-y-4">
                  {selectedServices.length === 0 ? (
                    <p className="text-sm text-gray-400 text-center py-5">
                      Belum ada layanan dipilih.
                    </p>
                  ) : (
                    selectedServices.map((item) => {
                      const service = services.find(
                        (s) => s.id === item.serviceId
                      );

                      if (!service) return null;

                      return (
                        <div
                          key={item.serviceId}
                          className="flex justify-between gap-3"
                        >
                          <div>
                            <p className="text-sm font-semibold text-gray-800">
                              {service.namaLayanan}
                            </p>
                            <p className="text-xs text-gray-500">
                              {item.jumlah} {service.satuan} ×{" "}
                              {formatRupiah(service.harga)}
                            </p>
                          </div>
                          <p className="text-sm font-semibold text-gray-900 whitespace-nowrap">
                            {formatRupiah(service.harga * item.jumlah)}
                          </p>
                        </div>
                      );
                    })
                  )}
                </div>

                <div className="border-t border-gray-200 my-5" />

                <div className="flex justify-between items-center mb-2">
                  <span className="text-sm text-gray-500">Jumlah layanan</span>
                  <span className="text-sm font-semibold text-gray-900">
                    {selectedServices.length}
                  </span>
                </div>

                <div className="flex justify-between items-center">
                  <span className="font-semibold text-gray-900">
                    Estimasi Total
                  </span>
                  <span className="text-xl font-bold text-blue-600">
                    {formatRupiah(totalHarga)}
                  </span>
                </div>

                <p className="text-xs text-gray-400 mt-3">
                  Total akhir dapat menyesuaikan biaya tambahan yang dihitung
                  oleh sistem laundry.
                </p>

                <button
                  type="submit"
                  disabled={
                    submitting ||
                    selectedServices.length === 0 ||
                    services.length === 0
                  }
                  className="w-full mt-6 bg-blue-600 hover:bg-blue-700 disabled:bg-gray-300 disabled:cursor-not-allowed text-white rounded-xl py-3 font-semibold text-sm transition"
                >
                  {submitting ? "Memproses Pesanan..." : "Buat Pesanan"}
                </button>

                <button
                  type="button"
                  onClick={() => router.push("/dashboard-pelanggan")}
                  className="w-full mt-3 border border-gray-300 text-gray-600 rounded-xl py-3 font-medium text-sm hover:bg-gray-50 transition"
                >
                  Batal
                </button>
              </section>
            </div>
          </div>
        </form>
      </div>
    </main>
  );
}
