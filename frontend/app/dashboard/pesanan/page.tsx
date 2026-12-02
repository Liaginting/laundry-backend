
"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";

type OrderDetail = {
  id: number;
  jumlah: number;
  harga: number;
  subtotal: number;
  service?: {
    nama: string;
    satuan?: string;
  };
};

type Order = {
  id: number;
  nomorPesanan: string;
  status: string;
  statusPembayaran?: string;
  metodePembayaran?: string;
  totalHarga: number;
  subtotalLayanan?: number;
  createdAt: string;
  estimasiSelesaiAt?: string;
  sisaWaktu?: string;
  isOverdue?: boolean;
  nominalDibayar?: number;
  buktiPembayaran?: string;
  catatanPembayaran?: string;
  opsiPengambilan?: string;
  alamatPengantaran?: string;
  jarakKm?: number;
  totalBiayaAntarJemput?: number;
  diskonKompensasi?: number;
  keteranganKeterlambatan?: string;
  customer?: {
    nama: string;
    noTelepon: string;
  };
  user?: {
    nama: string;
  };
  details?: OrderDetail[];
};

type FilterType =
  | "SEMUA"
  | "MENUNGGU_PEMBAYARAN"
  | "MENUNGGU_VERIFIKASI"
  | "DIPROSES"
  | "SEDANG_DICUCI"
  | "SEDANG_DISETRIKA"
  | "SIAP_DIAMBIL"
  | "SELESAI";

const API_URL = "http://localhost:3000";

const STATUS_OPTIONS = [
  { value: "DIPROSES", label: "Diproses" },
  { value: "SEDANG_DICUCI", label: "Sedang Dicuci" },
  { value: "SEDANG_DISETRIKA", label: "Sedang Disetrika" },
  { value: "SIAP_DIAMBIL", label: "Siap Diambil" },
  { value: "SEDANG_DIANTAR", label: "Sedang Diantar" },
  { value: "SELESAI", label: "Selesai" },
  { value: "DIBATALKAN", label: "Dibatalkan" },
];

export default function PesananAdminPage() {
  const router = useRouter();

  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [filter, setFilter] = useState<FilterType>("SEMUA");

  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [nextStatus, setNextStatus] = useState("");
  const [catatan, setCatatan] = useState("");
  const [persentaseDiskon, setPersentaseDiskon] = useState("20");
  const [actionLoading, setActionLoading] = useState(false);

  // ==========================================
  // CEK LOGIN ADMIN
  // ==========================================

  useEffect(() => {
    const token = localStorage.getItem("accessToken");
    const userData = localStorage.getItem("user");

    if (!token || !userData) {
      router.replace("/login");
      return;
    }

    try {
      const user = JSON.parse(userData);

      if (user.role !== "ADMIN") {
        router.replace("/dashboard-kasir");
      }
    } catch {
      router.replace("/login");
    }
  }, [router]);

  // ==========================================
  // AMBIL DATA PESANAN
  // ==========================================

  const fetchOrders = useCallback(async (showRefresh = false) => {
    const token = localStorage.getItem("accessToken");

    if (!token) {
      router.replace("/login");
      return;
    }

    if (showRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }

    setError("");

    try {
      const response = await fetch(`${API_URL}/orders`, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
        cache: "no-store",
      });

      const result = await response.json().catch(() => null);

      if (!response.ok) {
        throw new Error(
          result?.message || "Gagal mengambil data pesanan."
        );
      }

      const data = Array.isArray(result)
        ? result
        : Array.isArray(result?.data)
          ? result.data
          : [];

      setOrders(data);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Terjadi kesalahan saat mengambil pesanan."
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [router]);

  useEffect(() => {
    fetchOrders();
  }, [fetchOrders]);

  // ==========================================
  // HELPER
  // ==========================================

  function getToken() {
    return localStorage.getItem("accessToken");
  }

  function formatRupiah(value?: number) {
    return new Intl.NumberFormat("id-ID", {
      style: "currency",
      currency: "IDR",
      maximumFractionDigits: 0,
    }).format(Number(value || 0));
  }

  function formatTanggal(value?: string) {
    if (!value) return "-";

    return new Date(value).toLocaleString("id-ID", {
      dateStyle: "medium",
      timeStyle: "short",
    });
  }

  function getStatusColor(status?: string) {
    switch (status) {
      case "MENUNGGU_PEMBAYARAN":
      case "BELUM_DIBAYAR":
        return "bg-yellow-100 text-yellow-700";

      case "MENUNGGU_VERIFIKASI":
        return "bg-orange-100 text-orange-700";

      case "DIPROSES":
      case "SEDANG_DICUCI":
      case "SEDANG_DISETRIKA":
        return "bg-blue-100 text-blue-700";

      case "SIAP_DIAMBIL":
        return "bg-green-100 text-green-700";

      case "SELESAI":
      case "LUNAS":
        return "bg-emerald-100 text-emerald-700";

      case "DIBATALKAN":
        return "bg-red-100 text-red-700";

      default:
        return "bg-gray-100 text-gray-600";
    }
  }

  function getStatusLabel(status?: string) {
    return status?.replaceAll("_", " ") || "-";
  }

  function openDetail(order: Order) {
    setSelectedOrder(order);
    setNextStatus(order.status);
    setCatatan("");
    setPersentaseDiskon("20");
    setNotice("");
  }

  function closeDetail() {
    if (actionLoading) return;

    setSelectedOrder(null);
    setCatatan("");
    setNotice("");
  }

  // ==========================================
  // VERIFIKASI PEMBAYARAN QRIS
  // ==========================================

  async function handleVerifyPayment(disetujui: boolean) {
    if (!selectedOrder) return;

    const token = getToken();

    if (!token) {
      router.replace("/login");
      return;
    }

    const konfirmasi = disetujui
      ? "Verifikasi pembayaran ini sebagai LUNAS?"
      : "Tolak pembayaran ini? Pelanggan harus melakukan pembayaran ulang.";

    if (!window.confirm(konfirmasi)) return;

    setActionLoading(true);
    setNotice("");

    try {
      const response = await fetch(
        `${API_URL}/orders/${selectedOrder.id}/verify-payment`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            disetujui,
            catatan: catatan.trim() || undefined,
          }),
        }
      );

      const result = await response.json().catch(() => null);

      if (!response.ok) {
        throw new Error(
          result?.message || "Gagal memverifikasi pembayaran."
        );
      }

      setNotice(result?.message || "Pembayaran berhasil diperbarui.");

      await fetchOrders(true);

      const updatedOrder = result?.order;

      if (updatedOrder) {
        setSelectedOrder(updatedOrder);
        setNextStatus(updatedOrder.status);
      } else {
        setSelectedOrder(null);
      }

      setCatatan("");
    } catch (err) {
      alert(
        err instanceof Error
          ? err.message
          : "Terjadi kesalahan."
      );
    } finally {
      setActionLoading(false);
    }
  }

  // ==========================================
  // UPDATE STATUS PENGERJAAN
  // ==========================================

  async function handleUpdateStatus() {
    if (!selectedOrder || !nextStatus) return;

    const token = getToken();

    if (!token) {
      router.replace("/login");
      return;
    }

    if (
      nextStatus !== "DIBATALKAN" &&
      selectedOrder.statusPembayaran !== "LUNAS"
    ) {
      alert("Pesanan harus lunas sebelum diproses.");
      return;
    }

    if (!window.confirm(`Ubah status pesanan menjadi ${getStatusLabel(nextStatus)}?`)) {
      return;
    }

    setActionLoading(true);

    try {
      const response = await fetch(
        `${API_URL}/orders/${selectedOrder.id}/status`,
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

      const result = await response.json().catch(() => null);

      if (!response.ok) {
        throw new Error(
          result?.message || "Gagal memperbarui status pesanan."
        );
      }

      setNotice("Status pesanan berhasil diperbarui.");

      await fetchOrders(true);

      setSelectedOrder(
        result?.order || result
      );
    } catch (err) {
      alert(
        err instanceof Error
          ? err.message
          : "Terjadi kesalahan."
      );
    } finally {
      setActionLoading(false);
    }
  }

  // ==========================================
  // KOMPENSASI KETERLAMBATAN
  // ==========================================

  async function handleCompensation() {
    if (!selectedOrder) return;

    const token = getToken();

    if (!token) {
      router.replace("/login");
      return;
    }

    const diskon = Number(persentaseDiskon);

    if (diskon <= 0 || diskon > 100) {
      alert("Persentase diskon harus antara 1 sampai 100.");
      return;
    }

    if (
      !window.confirm(
        `Berikan kompensasi diskon ${diskon}% untuk pesanan ${selectedOrder.nomorPesanan}?`
      )
    ) {
      return;
    }

    setActionLoading(true);

    try {
      const response = await fetch(
        `${API_URL}/orders/${selectedOrder.id}/apply-delay-compensation`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            persentaseDiskon: diskon,
            keterangan:
              catatan.trim() || undefined,
          }),
        }
      );

      const result = await response.json().catch(() => null);

      if (!response.ok) {
        throw new Error(
          result?.message || "Gagal memberikan kompensasi."
        );
      }

      setNotice(
        `${result?.message || "Kompensasi berhasil diberikan"} ${
          result?.diskonDiberikan !== undefined
            ? `Diskon: ${formatRupiah(result.diskonDiberikan)}`
            : ""
        }`
      );

      await fetchOrders(true);

      if (result?.order) {
        setSelectedOrder(result.order);
      }

      setCatatan("");
    } catch (err) {
      alert(
        err instanceof Error
          ? err.message
          : "Terjadi kesalahan."
      );
    } finally {
      setActionLoading(false);
    }
  }

  // ==========================================
  // FILTER PESANAN
  // ==========================================

  const filteredOrders =
    filter === "SEMUA"
      ? orders
      : filter === "MENUNGGU_PEMBAYARAN"
        ? orders.filter(
            (order) =>
              order.statusPembayaran === "BELUM_DIBAYAR"
          )
        : filter === "MENUNGGU_VERIFIKASI"
          ? orders.filter(
              (order) =>
                order.statusPembayaran === "MENUNGGU_VERIFIKASI"
            )
          : orders.filter(
              (order) => order.status === filter
            );

  const filters: { label: string; value: FilterType }[] = [
    { label: "Semua", value: "SEMUA" },
    { label: "Menunggu Pembayaran", value: "MENUNGGU_PEMBAYARAN" },
    { label: "Verifikasi QRIS", value: "MENUNGGU_VERIFIKASI" },
    { label: "Diproses", value: "DIPROSES" },
    { label: "Sedang Dicuci", value: "SEDANG_DICUCI" },
    { label: "Disetrika", value: "SEDANG_DISETRIKA" },
    { label: "Siap Diambil", value: "SIAP_DIAMBIL" },
    { label: "Selesai", value: "SELESAI" },
  ];

  // ==========================================
  // TAMPILAN
  // ==========================================

  return (
    <main className="min-h-screen bg-gray-50 p-6 text-gray-800">
      <div className="mx-auto max-w-7xl">

        <button
          onClick={() => router.push("/dashboard")}
          className="mb-5 text-sm font-medium text-blue-600 hover:underline"
        >
          ← Kembali
        </button>

        {/* HEADER */}

        <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold">
              Kelola Pesanan
            </h1>

            <p className="mt-1 text-sm text-gray-500">
              Kelola pesanan, pembayaran, dan proses laundry.
            </p>
          </div>

          <div className="flex gap-2">
            <button
              onClick={() => fetchOrders(true)}
              disabled={refreshing}
              className="rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-semibold hover:bg-gray-100 disabled:opacity-50"
            >
              {refreshing ? "Memuat..." : "↻ Refresh"}
            </button>

            <button
              onClick={() =>
                router.push("/dashboard-kasir/pesanan/buat")
              }
              className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
            >
              + Buat Pesanan
            </button>
          </div>
        </div>

        {/* RINGKASAN */}

        <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border bg-white p-5">
            <p className="text-sm text-gray-500">
              Total Pesanan
            </p>
            <p className="mt-2 text-2xl font-bold">
              {orders.length}
            </p>
          </div>

          <div className="rounded-xl border bg-white p-5">
            <p className="text-sm text-gray-500">
              Menunggu Verifikasi
            </p>
            <p className="mt-2 text-2xl font-bold text-orange-600">
              {
                orders.filter(
                  (o) =>
                    o.statusPembayaran === "MENUNGGU_VERIFIKASI"
                ).length
              }
            </p>
          </div>

          <div className="rounded-xl border bg-white p-5">
            <p className="text-sm text-gray-500">
              Sedang Diproses
            </p>
            <p className="mt-2 text-2xl font-bold text-blue-600">
              {
                orders.filter((o) =>
                  [
                    "DIPROSES",
                    "SEDANG_DICUCI",
                    "SEDANG_DISETRIKA",
                  ].includes(o.status)
                ).length
              }
            </p>
          </div>

          <div className="rounded-xl border bg-white p-5">
            <p className="text-sm text-gray-500">
              Pesanan Terlambat
            </p>
            <p className="mt-2 text-2xl font-bold text-red-600">
              {orders.filter((o) => o.isOverdue).length}
            </p>
          </div>
        </div>

        {/* FILTER */}

        <div className="mb-5 flex flex-wrap gap-2">
          {filters.map((item) => (
            <button
              key={item.value}
              onClick={() => setFilter(item.value)}
              className={`rounded-lg border px-4 py-2 text-sm ${
                filter === item.value
                  ? "border-blue-600 bg-blue-600 text-white"
                  : "border-gray-200 bg-white hover:bg-gray-100"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {/* TABEL */}

        <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white">

          {loading ? (
            <p className="p-6 text-gray-500">
              Memuat data pesanan...
            </p>
          ) : error ? (
            <div className="p-6">
              <p className="text-red-600">{error}</p>

              <button
                onClick={() => fetchOrders()}
                className="mt-3 text-sm text-blue-600 hover:underline"
              >
                Coba lagi
              </button>
            </div>
          ) : filteredOrders.length === 0 ? (
            <p className="p-6 text-gray-500">
              Belum ada pesanan untuk kategori ini.
            </p>
          ) : (
            <table className="w-full text-left text-sm">
              <thead className="bg-gray-100 text-gray-600">
                <tr>
                  <th className="px-5 py-3">No. Pesanan</th>
                  <th className="px-5 py-3">Pelanggan</th>
                  <th className="px-5 py-3">Tanggal</th>
                  <th className="px-5 py-3">Total</th>
                  <th className="px-5 py-3">Pembayaran</th>
                  <th className="px-5 py-3">Status Laundry</th>
                  <th className="px-5 py-3">Estimasi</th>
                  <th className="px-5 py-3">Aksi</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-gray-100">
                {filteredOrders.map((order) => (
                  <tr
                    key={order.id}
                    className="hover:bg-gray-50"
                  >
                    <td className="whitespace-nowrap px-5 py-4 font-medium">
                      {order.nomorPesanan}
                    </td>

                    <td className="px-5 py-4">
                      {order.customer?.nama ?? "-"}

                      <div className="text-xs text-gray-500">
                        {order.customer?.noTelepon ?? ""}
                      </div>
                    </td>

                    <td className="whitespace-nowrap px-5 py-4">
                      {new Date(order.createdAt).toLocaleDateString("id-ID")}
                    </td>

                    <td className="whitespace-nowrap px-5 py-4">
                      {formatRupiah(order.totalHarga)}
                    </td>

                    <td className="whitespace-nowrap px-5 py-4">
                      <span
                        className={`rounded-full px-2 py-1 text-xs font-medium ${getStatusColor(
                          order.statusPembayaran
                        )}`}
                      >
                        {getStatusLabel(order.statusPembayaran)}
                      </span>
                    </td>

                    <td className="whitespace-nowrap px-5 py-4">
                      <span
                        className={`rounded-full px-2 py-1 text-xs font-medium ${getStatusColor(
                          order.status
                        )}`}
                      >
                        {getStatusLabel(order.status)}
                      </span>
                    </td>

                    <td className="whitespace-nowrap px-5 py-4">
                      <span
                        className={
                          order.isOverdue
                            ? "font-medium text-red-600"
                            : "text-gray-600"
                        }
                      >
                        {order.sisaWaktu || "-"}
                      </span>
                    </td>

                    <td className="whitespace-nowrap px-5 py-4">
                      <button
                        onClick={() => openDetail(order)}
                        className="font-medium text-blue-600 hover:underline"
                      >
                        Kelola
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        <p className="mt-3 text-sm text-gray-500">
          Menampilkan {filteredOrders.length} dari {orders.length} pesanan.
        </p>
      </div>

      {/* ==========================================
          MODAL DETAIL PESANAN
      ========================================== */}

      {selectedOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/50 p-4">
          <div className="my-6 w-full max-w-3xl rounded-2xl bg-white shadow-xl">

            {/* MODAL HEADER */}

            <div className="flex items-center justify-between border-b p-5">
              <div>
                <h2 className="text-xl font-bold">
                  Detail Pesanan
                </h2>

                <p className="text-sm text-gray-500">
                  {selectedOrder.nomorPesanan}
                </p>
              </div>

              <button
                onClick={closeDetail}
                className="text-2xl text-gray-400 hover:text-gray-700"
              >
                ×
              </button>
            </div>

            <div className="max-h-[75vh] space-y-6 overflow-y-auto p-5">

              {notice && (
                <div className="rounded-lg bg-green-50 p-3 text-sm text-green-700">
                  {notice}
                </div>
              )}

              {/* INFORMASI PELANGGAN */}

              <section>
                <h3 className="mb-3 font-semibold">
                  Informasi Pelanggan
                </h3>

                <div className="grid grid-cols-1 gap-3 rounded-xl bg-gray-50 p-4 sm:grid-cols-2">
                  <div>
                    <p className="text-xs text-gray-500">
                      Nama Pelanggan
                    </p>
                    <p className="font-medium">
                      {selectedOrder.customer?.nama || "-"}
                    </p>
                  </div>

                  <div>
                    <p className="text-xs text-gray-500">
                      Nomor Telepon
                    </p>
                    <p className="font-medium">
                      {selectedOrder.customer?.noTelepon || "-"}
                    </p>
                  </div>

                  <div>
                    <p className="text-xs text-gray-500">
                      Kasir
                    </p>
                    <p className="font-medium">
                      {selectedOrder.user?.nama || "-"}
                    </p>
                  </div>

                  <div>
                    <p className="text-xs text-gray-500">
                      Tanggal Pesanan
                    </p>
                    <p className="font-medium">
                      {formatTanggal(selectedOrder.createdAt)}
                    </p>
                  </div>
                </div>
              </section>

              {/* DETAIL LAYANAN */}

              <section>
                <h3 className="mb-3 font-semibold">
                  Detail Layanan
                </h3>

                <div className="overflow-x-auto rounded-xl border">
                  <table className="w-full text-sm">
                    <thead className="bg-gray-50">
                      <tr>
                        <th className="px-4 py-3 text-left">Layanan</th>
                        <th className="px-4 py-3 text-center">Jumlah</th>
                        <th className="px-4 py-3 text-right">Subtotal</th>
                      </tr>
                    </thead>

                    <tbody className="divide-y">
                      {selectedOrder.details?.map((detail) => (
                        <tr key={detail.id}>
                          <td className="px-4 py-3">
                            {detail.service?.nama || "Layanan"}
                          </td>

                          <td className="px-4 py-3 text-center">
                            {detail.jumlah}
                          </td>

                          <td className="px-4 py-3 text-right">
                            {formatRupiah(detail.subtotal)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="mt-3 space-y-2 rounded-xl bg-gray-50 p-4 text-sm">
                  <div className="flex justify-between">
                    <span>Subtotal Layanan</span>
                    <span>
                      {formatRupiah(selectedOrder.subtotalLayanan)}
                    </span>
                  </div>

                  <div className="flex justify-between">
                    <span>Ongkos Antar-Jemput</span>
                    <span>
                      {formatRupiah(selectedOrder.totalBiayaAntarJemput)}
                    </span>
                  </div>

                  <div className="flex justify-between border-t pt-2 font-bold">
                    <span>Total Tagihan</span>
                    <span>
                      {formatRupiah(selectedOrder.totalHarga)}
                    </span>
                  </div>
                </div>
              </section>

              {/* PENGAMBILAN */}

              <section>
                <h3 className="mb-3 font-semibold">
                  Informasi Pengambilan
                </h3>

                <div className="rounded-xl bg-gray-50 p-4 text-sm">
                  <p>
                    <span className="text-gray-500">Opsi: </span>
                    <strong>
                      {getStatusLabel(selectedOrder.opsiPengambilan)}
                    </strong>
                  </p>

                  <p className="mt-2">
                    <span className="text-gray-500">Alamat: </span>
                    {selectedOrder.alamatPengantaran || "-"}
                  </p>

                  <p className="mt-2">
                    <span className="text-gray-500">Jarak: </span>
                    {selectedOrder.jarakKm ?? 0} km
                  </p>
                </div>
              </section>

              {/* STATUS PEMBAYARAN */}

              <section>
                <h3 className="mb-3 font-semibold">
                  Pembayaran QRIS
                </h3>

                <div className="rounded-xl border p-4">
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm text-gray-500">
                      Status Pembayaran
                    </span>

                    <span
                      className={`rounded-full px-3 py-1 text-xs font-semibold ${getStatusColor(
                        selectedOrder.statusPembayaran
                      )}`}
                    >
                      {getStatusLabel(selectedOrder.statusPembayaran)}
                    </span>
                  </div>

                  <div className="space-y-2 text-sm">
                    <p>
                      Nominal dibayar:{" "}
                      <strong>
                        {formatRupiah(selectedOrder.nominalDibayar)}
                      </strong>
                    </p>

                    <p>
                      Metode:{" "}
                      {selectedOrder.metodePembayaran || "QRIS"}
                    </p>

                    <p>
                      Catatan:{" "}
                      {selectedOrder.catatanPembayaran || "-"}
                    </p>
                  </div>

                  {selectedOrder.buktiPembayaran && (
                    <div className="mt-4">
                      <p className="mb-2 text-sm font-medium">
                        Bukti Pembayaran
                      </p>

                      {selectedOrder.buktiPembayaran.startsWith("http") ? (
                        <a
                          href={selectedOrder.buktiPembayaran}
                          target="_blank"
                          rel="noreferrer"
                          className="text-sm font-medium text-blue-600 hover:underline"
                        >
                          Lihat Bukti Pembayaran ↗
                        </a>
                      ) : (
                        <p className="break-all rounded-lg bg-gray-50 p-3 text-xs text-gray-600">
                          {selectedOrder.buktiPembayaran}
                        </p>
                      )}
                    </div>
                  )}

                  {selectedOrder.statusPembayaran === "MENUNGGU_VERIFIKASI" && (
                    <div className="mt-4 border-t pt-4">
                      <label className="mb-2 block text-sm font-medium">
                        Catatan Verifikasi
                      </label>

                      <textarea
                        value={catatan}
                        onChange={(e) => setCatatan(e.target.value)}
                        placeholder="Tambahkan catatan jika diperlukan..."
                        className="w-full rounded-lg border p-3 text-sm outline-none focus:border-blue-500"
                        rows={2}
                      />

                      <div className="mt-3 flex flex-wrap gap-2">
                        <button
                          onClick={() => handleVerifyPayment(true)}
                          disabled={actionLoading}
                          className="rounded-lg bg-green-600 px-4 py-2 text-sm font-semibold text-white hover:bg-green-700 disabled:opacity-50"
                        >
                          Verifikasi Pembayaran
                        </button>

                        <button
                          onClick={() => handleVerifyPayment(false)}
                          disabled={actionLoading}
                          className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-50"
                        >
                          Tolak Pembayaran
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </section>

              {/* UPDATE STATUS LAUNDRY */}

              <section>
                <h3 className="mb-3 font-semibold">
                  Status Pengerjaan Laundry
                </h3>

                <div className="rounded-xl border p-4">
                  <p className="mb-3 text-sm">
                    Status saat ini:{" "}
                    <strong>
                      {getStatusLabel(selectedOrder.status)}
                    </strong>
                  </p>

                  <p className="mb-3 text-sm">
                    Estimasi selesai:{" "}
                    {formatTanggal(selectedOrder.estimasiSelesaiAt)}
                  </p>

                  <p className={`mb-4 text-sm font-medium ${
                    selectedOrder.isOverdue
                      ? "text-red-600"
                      : "text-blue-600"
                  }`}>
                    {selectedOrder.sisaWaktu || "Belum ada informasi estimasi"}
                  </p>

                  {selectedOrder.isOverdue && (
                    <p className="mb-3 rounded-lg bg-red-50 p-3 text-sm text-red-700">
                      Pesanan ini terdeteksi terlambat dan memerlukan perhatian.
                    </p>
                  )}

                  {selectedOrder.status !== "SELESAI" &&
                    selectedOrder.status !== "DIBATALKAN" && (
                      <>
                        <label className="mb-2 block text-sm font-medium">
                          Ubah Status
                        </label>

                        <select
                          value={nextStatus}
                          onChange={(e) => setNextStatus(e.target.value)}
                          className="w-full rounded-lg border p-3 text-sm outline-none focus:border-blue-500"
                        >
                          {!STATUS_OPTIONS.some(
                            (item) => item.value === nextStatus
                          ) && (
                            <option value={nextStatus}>
                              {getStatusLabel(nextStatus)}
                            </option>
                          )}

                          {STATUS_OPTIONS.map((item) => (
                            <option
                              key={item.value}
                              value={item.value}
                            >
                              {item.label}
                            </option>
                          ))}
                        </select>

                        <button
                          onClick={handleUpdateStatus}
                          disabled={
                            actionLoading ||
                            selectedOrder.statusPembayaran !== "LUNAS" ||
                            nextStatus === selectedOrder.status
                          }
                          className="mt-3 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          Simpan Status
                        </button>

                        {selectedOrder.statusPembayaran !== "LUNAS" && (
                          <p className="mt-2 text-xs text-red-600">
                            Pembayaran harus LUNAS sebelum pesanan diproses.
                          </p>
                        )}
                      </>
                    )}
                </div>
              </section>

              {/* KOMPENSASI KETERLAMBATAN */}

              <section>
                <h3 className="mb-3 font-semibold">
                  Kompensasi Keterlambatan
                </h3>

                <div className="rounded-xl border border-orange-200 bg-orange-50/50 p-4">
                  {selectedOrder.diskonKompensasi ? (
                    <div className="mb-3 rounded-lg bg-green-50 p-3 text-sm text-green-700">
                      Kompensasi sudah diberikan sebesar{" "}
                      <strong>
                        {formatRupiah(selectedOrder.diskonKompensasi)}
                      </strong>
                      .
                      <p className="mt-1">
                        {selectedOrder.keteranganKeterlambatan || ""}
                      </p>
                    </div>
                  ) : (
                    <>
                      <p className="mb-3 text-sm text-gray-600">
                        Berikan potongan harga sebagai kompensasi
                        jika pesanan mengalami keterlambatan.
                      </p>

                      <label className="mb-2 block text-sm font-medium">
                        Persentase Diskon (%)
                      </label>

                      <input
                        type="number"
                        min="1"
                        max="100"
                        value={persentaseDiskon}
                        onChange={(e) =>
                          setPersentaseDiskon(e.target.value)
                        }
                        className="w-full rounded-lg border bg-white p-3 text-sm outline-none focus:border-orange-500"
                      />

                      <label className="mb-2 mt-3 block text-sm font-medium">
                        Keterangan
                      </label>

                      <textarea
                        value={catatan}
                        onChange={(e) => setCatatan(e.target.value)}
                        placeholder="Contoh: Kompensasi keterlambatan pengerjaan."
                        rows={2}
                        className="w-full rounded-lg border bg-white p-3 text-sm outline-none focus:border-orange-500"
                      />

                      <button
                        onClick={handleCompensation}
                        disabled={actionLoading}
                        className="mt-3 rounded-lg bg-orange-600 px-4 py-2 text-sm font-semibold text-white hover:bg-orange-700 disabled:opacity-50"
                      >
                        Berikan Kompensasi
                      </button>

                      <p className="mt-2 text-xs text-gray-500">
                        Backend menggunakan diskon default 20% jika
                        persentase tidak diisi.
                      </p>
                    </>
                  )}
                </div>
              </section>
            </div>

            {/* MODAL FOOTER */}

            <div className="flex justify-end border-t p-5">
              <button
                onClick={closeDetail}
                disabled={actionLoading}
                className="rounded-lg border px-5 py-2 text-sm font-semibold hover:bg-gray-50 disabled:opacity-50"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
