
"use client";

import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { useParams, useRouter } from "next/navigation";

type Customer = {
  id: number;
  nama: string;
  noTelepon: string;
  alamat?: string;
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

type OrderDetail = {
  id: number;
  jumlah: number;
  harga: number;
  subtotal: number;
  service: Service;
};

type Order = {
  id: number;
  nomorPesanan: string;
  status: string;
  statusPembayaran?: string;
  metodePembayaran?: string;
  nominalDibayar?: number;
  buktiPembayaran?: string;
  catatanPembayaran?: string;
  opsiPengambilan: string;
  alamatPengantaran?: string;
  totalHarga: number;
  totalBiayaAntarJemput?: number;
  jarakKm?: number;
  catatan?: string;
  createdAt: string;
  estimasiSelesaiAt?: string;
  sisaWaktu?: string;
  isOverdue?: boolean;
  customer: Customer;
  details: OrderDetail[];
};

const API_URL = "http://localhost:3000";
const QRIS_IMAGE_URL = process.env.NEXT_PUBLIC_QRIS_IMAGE_URL;

type MetodePembayaran = "TUNAI" | "QRIS";

export default function DetailPesananPage() {
  const router = useRouter();
  const params = useParams();

  const orderId = params.id;

  const [order, setOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(true);
  const [updating, setUpdating] = useState(false);
  const [paying, setPaying] = useState(false);
  const [verifying, setVerifying] = useState(false);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [showPaymentForm, setShowPaymentForm] = useState(false);
  const [metodePembayaran, setMetodePembayaran] =
    useState<MetodePembayaran>("TUNAI");
  const [nominalDibayar, setNominalDibayar] = useState("");

  useEffect(() => {
    fetchOrder();
  }, [orderId]);

  // ============================================================
  // AMBIL DETAIL PESANAN
  // ============================================================

  async function fetchOrder() {
    try {
      setLoading(true);
      setError("");

      const token = localStorage.getItem("accessToken");

      if (!token) {
        router.push("/login-kasir");
        return;
      }

      const response = await fetch(
        `${API_URL}/orders/${orderId}`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
          cache: "no-store",
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.message || "Gagal mengambil detail pesanan"
        );
      }

      setOrder(data);
      setNominalDibayar(String(data.totalHarga ?? ""));
    } catch (err) {
      console.error(err);

      setError(
        err instanceof Error
          ? err.message
          : "Terjadi kesalahan"
      );
    } finally {
      setLoading(false);
    }
  }

  // ============================================================
  // UPDATE STATUS PESANAN
  // ============================================================

  async function updateStatus(nextStatus: string) {
    try {
      setUpdating(true);
      setError("");
      setSuccess("");

      const token = localStorage.getItem("accessToken");

      if (!token) {
        router.push("/login-kasir");
        return;
      }

      const response = await fetch(
        `${API_URL}/orders/${orderId}/status`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            status: nextStatus,
          }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.message || "Gagal mengubah status pesanan"
        );
      }

      setSuccess("Status pesanan berhasil diperbarui.");
      await fetchOrder();
    } catch (err) {
      console.error(err);

      setError(
        err instanceof Error
          ? err.message
          : "Terjadi kesalahan"
      );
    } finally {
      setUpdating(false);
    }
  }

  // ============================================================
  // PEMBAYARAN LANGSUNG OLEH KASIR
  // ============================================================

  async function submitCashierPayment(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();

    if (!order) return;

    try {
      setPaying(true);
      setError("");
      setSuccess("");

      const token = localStorage.getItem("accessToken");

      if (!token) {
        router.push("/login-kasir");
        return;
      }

      const nominal = Number(nominalDibayar);

      if (!Number.isFinite(nominal) || nominal <= 0) {
        throw new Error("Masukkan nominal pembayaran yang valid.");
      }

      if (nominal < order.totalHarga) {
        throw new Error("Nominal pembayaran masih kurang dari total tagihan.");
      }

      if (metodePembayaran === "QRIS") {
        const confirmed = window.confirm(
          "Pastikan pembayaran QRIS sudah masuk ke rekening atau aplikasi merchant laundry. Apakah pembayaran benar-benar sudah diterima?"
        );

        if (!confirmed) {
          return;
        }
      }

      const response = await fetch(
        `${API_URL}/orders/${orderId}/pay-cashier`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            metodePembayaran,
            nominalDibayar: nominal,
          }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.message || "Gagal mengonfirmasi pembayaran."
        );
      }

      const kembalian =
        metodePembayaran === "TUNAI"
          ? Number(data.kembalian ?? nominal - order.totalHarga)
          : 0;

      setSuccess(
        metodePembayaran === "TUNAI"
          ? `Pembayaran tunai berhasil. Kembalian: ${formatRupiah(kembalian)}`
          : "Pembayaran QRIS berhasil dikonfirmasi."
      );

      setShowPaymentForm(false);
      await fetchOrder();
    } catch (err) {
      console.error(err);

      setError(
        err instanceof Error
          ? err.message
          : "Terjadi kesalahan saat memproses pembayaran."
      );
    } finally {
      setPaying(false);
    }
  }

  // ============================================================
  // VERIFIKASI QRIS ONLINE DARI PELANGGAN
  // ============================================================

  async function verifyOnlinePayment(disetujui: boolean) {
    if (!order) return;

    const confirmation = window.confirm(
      disetujui
        ? "Pastikan pembayaran pelanggan sudah diterima. Setujui pembayaran ini?"
        : "Apakah kamu yakin ingin menolak pembayaran pelanggan ini?"
    );

    if (!confirmation) return;

    try {
      setVerifying(true);
      setError("");
      setSuccess("");

      const token = localStorage.getItem("accessToken");

      if (!token) {
        router.push("/login-kasir");
        return;
      }

      const response = await fetch(
        `${API_URL}/orders/${orderId}/verify-payment`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            disetujui,
            catatan: disetujui
              ? "Pembayaran QRIS pelanggan telah diperiksa dan diterima oleh kasir."
              : "Pembayaran QRIS pelanggan ditolak oleh kasir.",
          }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.message || "Gagal memverifikasi pembayaran."
        );
      }

      setSuccess(data.message || "Verifikasi pembayaran berhasil.");
      await fetchOrder();
    } catch (err) {
      console.error(err);

      setError(
        err instanceof Error
          ? err.message
          : "Terjadi kesalahan saat verifikasi pembayaran."
      );
    } finally {
      setVerifying(false);
    }
  }

  // ============================================================
  // FORMAT RUPIAH
  // ============================================================

  function formatRupiah(value: number) {
    return new Intl.NumberFormat("id-ID", {
      style: "currency",
      currency: "IDR",
      maximumFractionDigits: 0,
    }).format(value || 0);
  }

  // ============================================================
  // FORMAT TANGGAL
  // ============================================================

  function formatTanggal(date: string) {
    return new Date(date).toLocaleString("id-ID", {
      day: "2-digit",
      month: "long",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  }

  // ============================================================
  // STATUS PEMBAYARAN
  // ============================================================

  function getPaymentStatus() {
    return order?.statusPembayaran || "BELUM_DIBAYAR";
  }

  function getPaymentLabel(status: string) {
    switch (status) {
      case "BELUM_DIBAYAR":
        return "Belum Dibayar";
      case "MENUNGGU_VERIFIKASI":
        return "Menunggu Verifikasi";
      case "LUNAS":
        return "Lunas";
      default:
        return status;
    }
  }

  function getPaymentClass(status: string) {
    switch (status) {
      case "BELUM_DIBAYAR":
        return "bg-red-50 text-red-600";
      case "MENUNGGU_VERIFIKASI":
        return "bg-yellow-50 text-yellow-700";
      case "LUNAS":
        return "bg-green-50 text-green-600";
      default:
        return "bg-gray-100 text-gray-600";
    }
  }

  // ============================================================
  // STATUS PESANAN
  // ============================================================

  function getStatusLabel(status: string) {
    switch (status) {
      case "MENUNGGU_PEMBAYARAN":
        return "Menunggu Pembayaran";
      case "MENUNGGU":
        return "Menunggu";
      case "DIPROSES":
        return "Diproses";
      case "SEDANG_DICUCI":
        return "Sedang Dicuci";
      case "SEDANG_DISETRIKA":
        return "Sedang Disetrika";
      case "SIAP_DIAMBIL":
        return "Siap Diambil";
      case "SEDANG_DIANTAR":
        return "Sedang Diantar";
      case "SELESAI":
        return "Selesai";
      case "DIBATALKAN":
        return "Dibatalkan";
      default:
        return status;
    }
  }

  function getStatusClass(status: string) {
    switch (status) {
      case "MENUNGGU_PEMBAYARAN":
      case "MENUNGGU":
        return "bg-yellow-50 text-yellow-600";
      case "DIPROSES":
      case "SEDANG_DICUCI":
      case "SEDANG_DISETRIKA":
        return "bg-blue-50 text-blue-600";
      case "SIAP_DIAMBIL":
        return "bg-green-50 text-green-600";
      case "SELESAI":
        return "bg-gray-100 text-gray-600";
      case "DIBATALKAN":
        return "bg-red-50 text-red-600";
      default:
        return "bg-gray-100 text-gray-600";
    }
  }

  // ============================================================
  // TOMBOL STATUS PESANAN
  // ============================================================

  function renderStatusButton() {
    if (!order) return null;

    const paymentStatus = getPaymentStatus();

    if (paymentStatus !== "LUNAS") {
      return (
        <div className="rounded-xl bg-yellow-50 border border-yellow-200 p-4">
          <p className="font-semibold text-yellow-800">
            Pesanan belum dapat diproses
          </p>
          <p className="text-sm text-yellow-700 mt-1">
            Selesaikan pembayaran atau verifikasi pembayaran pelanggan terlebih dahulu.
          </p>
        </div>
      );
    }

    if (order.status === "MENUNGGU_PEMBAYARAN" || order.status === "MENUNGGU") {
      return (
        <button
          onClick={() => updateStatus("DIPROSES")}
          disabled={updating}
          className="w-full bg-blue-600 hover:bg-blue-700 text-white px-6 py-3 rounded-xl font-semibold transition disabled:bg-blue-300"
        >
          {updating ? "Memproses..." : "Mulai Proses Pesanan"}
        </button>
      );
    }

    if (order.status === "DIPROSES") {
      return (
        <button
          onClick={() => updateStatus("SIAP_DIAMBIL")}
          disabled={updating}
          className="w-full bg-green-600 hover:bg-green-700 text-white px-6 py-3 rounded-xl font-semibold transition disabled:bg-green-300"
        >
          {updating ? "Memproses..." : "Tandai Siap Diambil"}
        </button>
      );
    }

    if (order.status === "SIAP_DIAMBIL") {
      return (
        <button
          onClick={() => updateStatus("SELESAI")}
          disabled={updating}
          className="w-full bg-gray-700 hover:bg-gray-800 text-white px-6 py-3 rounded-xl font-semibold transition disabled:bg-gray-400"
        >
          {updating ? "Memproses..." : "Tandai Selesai"}
        </button>
      );
    }

    if (order.status === "SELESAI") {
      return (
        <div className="rounded-xl bg-gray-50 border border-gray-200 p-4 text-center">
          <p className="font-semibold text-gray-700">
            Pesanan sudah selesai
          </p>
          <p className="text-sm text-gray-500 mt-1">
            Tidak ada perubahan status lagi.
          </p>
        </div>
      );
    }

    if (order.status === "DIBATALKAN") {
      return (
        <div className="rounded-xl bg-red-50 border border-red-200 p-4 text-center">
          <p className="font-semibold text-red-700">
            Pesanan dibatalkan
          </p>
        </div>
      );
    }

    return null;
  }

  const paymentStatus = getPaymentStatus();

  const canPay =
    paymentStatus === "BELUM_DIBAYAR" &&
    order?.status !== "DIBATALKAN";

  const kembalianPreview =
    Number(nominalDibayar || 0) - (order?.totalHarga || 0);

  // ============================================================
  // LOADING
  // ============================================================

  if (loading) {
    return (
      <main className="min-h-screen bg-[#F5F9FF] flex items-center justify-center">
        <p className="text-gray-500">Memuat detail pesanan...</p>
      </main>
    );
  }

  // ============================================================
  // PESANAN TIDAK DITEMUKAN
  // ============================================================

  if (!order) {
    return (
      <main className="min-h-screen bg-[#F5F9FF]">
        <header className="bg-white border-b border-gray-200">
          <div className="max-w-6xl mx-auto px-6 py-4">
            <button
              onClick={() => router.push("/dashboard-kasir/pesanan")}
              className="border border-gray-300 text-gray-600 hover:bg-gray-50 px-4 py-2 rounded-xl text-sm font-medium transition"
            >
              Kembali
            </button>
          </div>
        </header>

        <div className="max-w-3xl mx-auto px-6 py-10">
          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-8 text-center">
            <div className="text-4xl mb-4">⚠️</div>
            <h2 className="text-xl font-bold text-gray-900">
              Pesanan tidak ditemukan
            </h2>
            <p className="text-gray-500 mt-2">
              {error || "Data pesanan tidak tersedia."}
            </p>
          </div>
        </div>
      </main>
    );
  }

  // ============================================================
  // HALAMAN DETAIL
  // ============================================================

  return (
    <main className="min-h-screen bg-[#F5F9FF]">
      {/* HEADER */}
      <header className="bg-white border-b border-gray-200">
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 bg-blue-100 rounded-xl flex items-center justify-center">
              <span className="text-2xl">🧺</span>
            </div>
            <div>
              <h1 className="font-bold text-gray-900 text-lg">
                WashFlow
              </h1>
              <p className="text-xs text-gray-500">
                Detail Pesanan
              </p>
            </div>
          </div>

          <button
            onClick={() => router.push("/dashboard-kasir/pesanan")}
            className="border border-gray-300 text-gray-600 hover:bg-gray-50 px-4 py-2 rounded-xl text-sm font-medium transition"
          >
            Kembali
          </button>
        </div>
      </header>

      <div className="max-w-4xl mx-auto px-6 py-8">
        {/* TITLE */}
        <div className="mb-8">
          <p className="text-sm text-gray-500">Nomor Pesanan</p>

          <div className="flex flex-wrap items-center gap-3 mt-1">
            <h2 className="text-3xl font-bold text-gray-900">
              {order.nomorPesanan}
            </h2>
            <span
              className={`px-3 py-1 rounded-full text-sm font-medium ${getStatusClass(
                order.status
              )}`}
            >
              {getStatusLabel(order.status)}
            </span>
          </div>

          <p className="text-gray-500 mt-2">
            Dibuat pada {formatTanggal(order.createdAt)}
          </p>
        </div>

        {/* NOTIFIKASI */}
        {error && (
          <div className="mb-6 rounded-xl bg-red-50 border border-red-100 p-4 text-sm text-red-600">
            {error}
          </div>
        )}

        {success && (
          <div className="mb-6 rounded-xl bg-green-50 border border-green-100 p-4 text-sm text-green-700">
            {success}
          </div>
        )}

        {/* STATUS PEMBAYARAN */}
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6 mb-6">
          <div className="flex flex-wrap justify-between items-center gap-3 mb-4">
            <h3 className="text-lg font-bold text-gray-900">
              Status Pembayaran
            </h3>

            <span
              className={`px-3 py-1 rounded-full text-sm font-semibold ${getPaymentClass(
                paymentStatus
              )}`}
            >
              {getPaymentLabel(paymentStatus)}
            </span>
          </div>

          <div className="flex justify-between items-center border-t border-gray-100 pt-4">
            <p className="text-gray-500">
              Total yang harus dibayar
            </p>
            <p className="text-xl font-bold text-blue-600">
              {formatRupiah(order.totalHarga)}
            </p>
          </div>

          {order.nominalDibayar !== undefined && (
            <div className="flex justify-between items-center mt-3">
              <p className="text-sm text-gray-500">
                Nominal dibayarkan
              </p>
              <p className="font-semibold text-gray-800">
                {formatRupiah(order.nominalDibayar)}
              </p>
            </div>
          )}

          {order.metodePembayaran && (
            <div className="flex justify-between items-center mt-3">
              <p className="text-sm text-gray-500">
                Metode pembayaran
              </p>
              <p className="font-semibold text-gray-800">
                {order.metodePembayaran === "TUNAI"
                  ? "Tunai"
                  : order.metodePembayaran}
              </p>
            </div>
          )}

          {/* PEMBAYARAN LANGSUNG KASIR */}
          {canPay && (
            <div className="mt-5">
              {!showPaymentForm ? (
                <button
                  onClick={() => {
                    setShowPaymentForm(true);
                    setNominalDibayar(String(order.totalHarga));
                  }}
                  className="w-full bg-blue-600 hover:bg-blue-700 text-white px-6 py-3 rounded-xl font-semibold transition"
                >
                  Terima Pembayaran
                </button>
              ) : (
                <form
                  onSubmit={submitCashierPayment}
                  className="border border-blue-100 bg-blue-50/50 rounded-xl p-5 space-y-4"
                >
                  <h4 className="font-bold text-gray-900">
                    Pembayaran di Kasir
                  </h4>

                  <p className="text-sm text-gray-600">
                    Pilih metode pembayaran yang digunakan pelanggan.
                  </p>

                  {/* PILIH METODE */}
                  <div className="grid grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => setMetodePembayaran("TUNAI")}
                      className={`rounded-xl border p-4 text-center transition ${
                        metodePembayaran === "TUNAI"
                          ? "border-blue-600 bg-blue-100 text-blue-700"
                          : "border-gray-200 bg-white text-gray-700 hover:bg-gray-50"
                      }`}
                    >
                      <span className="text-2xl block mb-2">💵</span>
                      <span className="font-semibold">Tunai</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setMetodePembayaran("QRIS")}
                      className={`rounded-xl border p-4 text-center transition ${
                        metodePembayaran === "QRIS"
                          ? "border-blue-600 bg-blue-100 text-blue-700"
                          : "border-gray-200 bg-white text-gray-700 hover:bg-gray-50"
                      }`}
                    >
                      <span className="text-2xl block mb-2">📱</span>
                      <span className="font-semibold">QRIS</span>
                    </button>
                  </div>

                  {/* TAMPILAN QRIS */}
                  {metodePembayaran === "QRIS" && (
                    <div className="bg-white rounded-xl border border-gray-200 p-4 text-center">
                      {QRIS_IMAGE_URL ? (
                        <img
                          src={QRIS_IMAGE_URL}
                          alt="QRIS WashFlow"
                          className="max-w-[260px] w-full mx-auto object-contain"
                        />
                      ) : (
                        <div className="py-6">
                          <p className="text-4xl mb-3">📱</p>
                          <p className="font-semibold text-gray-800">
                            QRIS belum dikonfigurasi
                          </p>
                          <p className="text-sm text-gray-500 mt-2">
                            Atur NEXT_PUBLIC_QRIS_IMAGE_URL pada file environment frontend.
                          </p>
                        </div>
                      )}

                      <p className="text-sm text-gray-500 mt-3">
                        Total pembayaran
                      </p>
                      <p className="text-2xl font-bold text-blue-600">
                        {formatRupiah(order.totalHarga)}
                      </p>

                      <div className="mt-4 rounded-lg bg-yellow-50 border border-yellow-200 p-3 text-left">
                        <p className="text-sm font-semibold text-yellow-800">
                          Perhatian untuk kasir
                        </p>
                        <p className="text-xs text-yellow-700 mt-1">
                          Pastikan transaksi benar-benar masuk melalui aplikasi merchant atau rekening laundry. Jangan hanya mengandalkan screenshot atau tampilan sukses di HP pelanggan.
                        </p>
                      </div>
                    </div>
                  )}

                  {/* NOMINAL PEMBAYARAN */}
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      {metodePembayaran === "TUNAI"
                        ? "Nominal Uang yang Diterima"
                        : "Nominal Pembayaran QRIS"}
                    </label>

                    <input
                      type="number"
                      min={order.totalHarga}
                      step="1"
                      value={nominalDibayar}
                      onChange={(e) =>
                        setNominalDibayar(e.target.value)
                      }
                      required
                      className="w-full border border-gray-300 rounded-xl px-4 py-3 outline-none focus:ring-2 focus:ring-blue-500"
                      placeholder="Masukkan nominal pembayaran"
                    />
                  </div>

                  {/* KEMBALIAN TUNAI */}
                  {metodePembayaran === "TUNAI" && (
                    <div className="rounded-xl bg-white border border-gray-200 p-4">
                      <div className="flex justify-between text-sm">
                        <span className="text-gray-500">
                          Total tagihan
                        </span>
                        <span className="font-semibold text-gray-800">
                          {formatRupiah(order.totalHarga)}
                        </span>
                      </div>

                      <div className="flex justify-between text-sm mt-2">
                        <span className="text-gray-500">
                          Uang diterima
                        </span>
                        <span className="font-semibold text-gray-800">
                          {formatRupiah(Number(nominalDibayar || 0))}
                        </span>
                      </div>

                      <div className="border-t border-gray-100 mt-3 pt-3 flex justify-between">
                        <span className="font-semibold text-gray-800">
                          Kembalian
                        </span>
                        <span
                          className={`font-bold text-lg ${
                            kembalianPreview < 0
                              ? "text-red-600"
                              : "text-green-600"
                          }`}
                        >
                          {formatRupiah(Math.max(0, kembalianPreview))}
                        </span>
                      </div>

                      {kembalianPreview < 0 && (
                        <p className="text-xs text-red-600 mt-2">
                          Uang yang diterima masih kurang.
                        </p>
                      )}
                    </div>
                  )}

                  <div className="flex flex-col sm:flex-row gap-3">
                    <button
                      type="button"
                      onClick={() => setShowPaymentForm(false)}
                      disabled={paying}
                      className="flex-1 border border-gray-300 text-gray-700 hover:bg-gray-100 px-5 py-3 rounded-xl font-semibold disabled:opacity-50"
                    >
                      Batal
                    </button>

                    <button
                      type="submit"
                      disabled={
                        paying ||
                        Number(nominalDibayar) < order.totalHarga
                      }
                      className="flex-1 bg-blue-600 hover:bg-blue-700 text-white px-5 py-3 rounded-xl font-semibold disabled:bg-blue-300"
                    >
                      {paying
                        ? "Memproses Pembayaran..."
                        : metodePembayaran === "TUNAI"
                        ? "Konfirmasi Pembayaran Tunai"
                        : "Konfirmasi QRIS Diterima"}
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}

          {/* QRIS ONLINE MENUNGGU VERIFIKASI */}
          {paymentStatus === "MENUNGGU_VERIFIKASI" && (
            <div className="mt-5 rounded-xl bg-yellow-50 border border-yellow-200 p-4">
              <p className="font-semibold text-yellow-800">
                Pembayaran pelanggan menunggu verifikasi
              </p>

              <p className="text-sm text-yellow-700 mt-1">
                Periksa transaksi QRIS yang masuk. Jika pembayaran sudah diterima, setujui pembayaran di bawah ini.
              </p>

              {order.buktiPembayaran && (
                <div className="mt-4">
                  <p className="text-sm font-semibold text-yellow-900 mb-2">
                    Bukti pembayaran pelanggan
                  </p>

                  {order.buktiPembayaran.startsWith("data:image/") ||
                  order.buktiPembayaran.startsWith("http") ? (
                    <a
                      href={order.buktiPembayaran}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <img
                        src={order.buktiPembayaran}
                        alt="Bukti pembayaran pelanggan"
                        className="max-w-xs w-full rounded-xl border border-gray-200"
                      />
                    </a>
                  ) : (
                    <p className="text-sm text-gray-600">
                      Bukti pembayaran telah tersimpan.
                    </p>
                  )}
                </div>
              )}

              {order.catatanPembayaran && (
                <p className="text-sm text-yellow-800 mt-3">
                  Catatan pelanggan: {order.catatanPembayaran}
                </p>
              )}

              <div className="flex flex-col sm:flex-row gap-3 mt-4">
                <button
                  onClick={() => verifyOnlinePayment(false)}
                  disabled={verifying}
                  className="flex-1 bg-red-600 hover:bg-red-700 text-white px-5 py-3 rounded-xl font-semibold disabled:opacity-50"
                >
                  Tolak Pembayaran
                </button>

                <button
                  onClick={() => verifyOnlinePayment(true)}
                  disabled={verifying}
                  className="flex-1 bg-green-600 hover:bg-green-700 text-white px-5 py-3 rounded-xl font-semibold disabled:opacity-50"
                >
                  {verifying ? "Memverifikasi..." : "Setujui Pembayaran"}
                </button>
              </div>
            </div>
          )}

          {/* LUNAS */}
          {paymentStatus === "LUNAS" && (
            <div className="mt-5 rounded-xl bg-green-50 border border-green-200 p-4">
              <p className="font-semibold text-green-800">
                ✓ Pembayaran sudah lunas
              </p>
              <p className="text-sm text-green-700 mt-1">
                Pembayaran telah dikonfirmasi. Pesanan dapat dilanjutkan ke proses laundry.
              </p>
            </div>
          )}
        </div>

        {/* STATUS PESANAN */}
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6 mb-6">
          <h3 className="text-lg font-bold text-gray-900 mb-4">
            Status Pesanan
          </h3>
          {renderStatusButton()}
        </div>

        {/* ESTIMASI SELESAI */}
        {(order.estimasiSelesaiAt || order.sisaWaktu || order.isOverdue) && (
          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6 mb-6">
            <h3 className="text-lg font-bold text-gray-900 mb-4">
              Estimasi Penyelesaian
            </h3>

            {order.estimasiSelesaiAt && (
              <p className="text-sm text-gray-600">
                Estimasi selesai:{" "}
                <span className="font-semibold text-gray-900">
                  {formatTanggal(order.estimasiSelesaiAt)}
                </span>
              </p>
            )}

            {order.sisaWaktu && (
              <p className="text-sm text-gray-600 mt-2">
                Sisa waktu:{" "}
                <span className="font-semibold text-gray-900">
                  {order.sisaWaktu}
                </span>
              </p>
            )}

            {order.isOverdue && (
              <div className="mt-4 rounded-xl bg-red-50 border border-red-200 p-4">
                <p className="font-semibold text-red-700">
                  Pesanan terlambat
                </p>
                <p className="text-sm text-red-600 mt-1">
                  Pesanan telah melewati estimasi waktu penyelesaian.
                </p>
              </div>
            )}
          </div>
        )}

        {/* DATA PELANGGAN */}
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6 mb-6">
          <h3 className="text-lg font-bold text-gray-900 mb-5">
            Data Pelanggan
          </h3>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div>
              <p className="text-sm text-gray-500">Nama</p>
              <p className="font-semibold text-gray-900 mt-1">
                {order.customer?.nama || "-"}
              </p>
            </div>

            <div>
              <p className="text-sm text-gray-500">
                Nomor Telepon
              </p>
              <p className="font-semibold text-gray-900 mt-1">
                {order.customer?.noTelepon || "-"}
              </p>
            </div>

            {order.customer?.alamat && (
              <div className="md:col-span-2">
                <p className="text-sm text-gray-500">Alamat</p>
                <p className="font-semibold text-gray-900 mt-1">
                  {order.customer.alamat}
                </p>
              </div>
            )}
          </div>
        </div>

        {/* DETAIL LAYANAN */}
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6 mb-6">
          <h3 className="text-lg font-bold text-gray-900 mb-5">
            Detail Layanan
          </h3>

          <div className="space-y-4">
            {order.details?.map((detail) => (
              <div
                key={detail.id}
                className="border border-gray-200 rounded-xl p-4"
              >
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <h4 className="font-semibold text-gray-900">
                      {detail.service?.namaLayanan || "Layanan"}
                    </h4>

                    <p className="text-sm text-gray-500 mt-1">
                      {detail.service?.tipe} • {detail.service?.satuan}
                    </p>

                    <p className="text-sm text-gray-500 mt-1">
                      {detail.jumlah} {detail.service?.satuan} ×{" "}
                      {formatRupiah(detail.harga)}
                    </p>
                  </div>

                  <p className="font-semibold text-gray-900">
                    {formatRupiah(detail.subtotal)}
                  </p>
                </div>
              </div>
            ))}
          </div>

          <div className="border-t border-gray-200 mt-6 pt-5 flex items-center justify-between">
            <p className="font-bold text-gray-900">Total</p>
            <p className="text-xl font-bold text-blue-600">
              {formatRupiah(order.totalHarga)}
            </p>
          </div>

          {order.totalBiayaAntarJemput !== undefined &&
            order.totalBiayaAntarJemput > 0 && (
              <div className="flex justify-between mt-3 text-sm">
                <p className="text-gray-500">
                  Biaya antar/jemput
                </p>
                <p className="font-semibold text-gray-800">
                  {formatRupiah(order.totalBiayaAntarJemput)}
                </p>
              </div>
            )}

          {order.jarakKm !== undefined && (
            <div className="flex justify-between mt-2 text-sm">
              <p className="text-gray-500">Jarak pengantaran</p>
              <p className="font-semibold text-gray-800">
                {order.jarakKm} km
              </p>
            </div>
          )}
        </div>

        {/* PENGAMBILAN */}
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6 mb-6">
          <h3 className="text-lg font-bold text-gray-900 mb-5">
            Pengambilan Pesanan
          </h3>

          <div className="space-y-4">
            <div>
              <p className="text-sm text-gray-500">
                Opsi Pengambilan
              </p>
              <p className="font-semibold text-gray-900 mt-1">
                {order.opsiPengambilan === "AMBIL_SENDIRI"
                  ? "Ambil Sendiri"
                  : order.opsiPengambilan === "DIANTAR"
                  ? "Diantar"
                  : order.opsiPengambilan === "DIJEMPUT"
                  ? "Dijemput"
                  : order.opsiPengambilan === "ANTAR_JEMPUT"
                  ? "Antar Jemput"
                  : order.opsiPengambilan || "-"}
              </p>
            </div>

            {order.alamatPengantaran && (
              <div>
                <p className="text-sm text-gray-500">
                  Alamat Pengantaran
                </p>
                <p className="font-semibold text-gray-900 mt-1">
                  {order.alamatPengantaran}
                </p>
              </div>
            )}
          </div>
        </div>

        {/* CATATAN PESANAN */}
        {order.catatan && (
          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6 mb-6">
            <h3 className="text-lg font-bold text-gray-900 mb-3">
              Catatan Pesanan
            </h3>
            <p className="text-gray-600 leading-relaxed">
              {order.catatan}
            </p>
          </div>
        )}

        {/* BUKTI PEMBAYARAN */}
        {order.buktiPembayaran && paymentStatus !== "MENUNGGU_VERIFIKASI" && (
          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6 mb-6">
            <h3 className="text-lg font-bold text-gray-900 mb-3">
              Bukti Pembayaran
            </h3>

            {order.buktiPembayaran.startsWith("data:image/") ||
            order.buktiPembayaran.startsWith("http") ? (
              <a
                href={order.buktiPembayaran}
                target="_blank"
                rel="noopener noreferrer"
              >
                <img
                  src={order.buktiPembayaran}
                  alt="Bukti pembayaran"
                  className="max-w-sm w-full rounded-xl border border-gray-200"
                />
              </a>
            ) : (
              <p className="text-sm text-gray-600">
                Bukti pembayaran telah tersimpan.
              </p>
            )}

            {order.catatanPembayaran && (
              <p className="text-sm text-gray-600 mt-3">
                Catatan: {order.catatanPembayaran}
              </p>
            )}
          </div>
        )}
      </div>
    </main>
  );
}
