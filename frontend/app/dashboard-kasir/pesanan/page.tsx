
"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";

type Customer = {
  id: number;
  nama: string;
  noTelepon: string;
};

type Order = {
  id: number;
  nomorPesanan: string;
  status: string;
  statusPembayaran?: string;
  totalHarga: number;
  createdAt: string;
  estimasiSelesaiAt?: string;
  sisaWaktu?: string;
  isOverdue?: boolean;
  customer?: Customer;
};

type FilterStatus =
  | "SEMUA"
  | "MENUNGGU_PEMBAYARAN"
  | "MENUNGGU_VERIFIKASI"
  | "DIPROSES"
  | "SEDANG_DICUCI"
  | "SEDANG_DISETRIKA"
  | "SIAP_DIAMBIL"
  | "SEDANG_DIANTAR"
  | "SELESAI"
  | "DIBATALKAN";

const STATUS_OPTIONS: { value: FilterStatus; label: string }[] = [
  { value: "SEMUA", label: "Semua Pesanan" },
  { value: "MENUNGGU_PEMBAYARAN", label: "Menunggu Pembayaran" },
  { value: "MENUNGGU_VERIFIKASI", label: "Menunggu Verifikasi" },
  { value: "DIPROSES", label: "Diproses" },
  { value: "SEDANG_DICUCI", label: "Sedang Dicuci" },
  { value: "SEDANG_DISETRIKA", label: "Sedang Disetrika" },
  { value: "SIAP_DIAMBIL", label: "Siap Diambil" },
  { value: "SEDANG_DIANTAR", label: "Sedang Diantar" },
  { value: "SELESAI", label: "Selesai" },
  { value: "DIBATALKAN", label: "Dibatalkan" },
];

const formatRupiah = (value: number) =>
  new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(Number(value || 0));

const formatTanggal = (value: string) =>
  new Date(value).toLocaleString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

const getStatusLabel = (status: string) => {
  const labels: Record<string, string> = {
    MENUNGGU: "Menunggu",
    MENUNGGU_PEMBAYARAN: "Menunggu Pembayaran",
    MENUNGGU_VERIFIKASI: "Menunggu Verifikasi",
    DIPROSES: "Diproses",
    SEDANG_DICUCI: "Sedang Dicuci",
    SEDANG_DISETRIKA: "Sedang Disetrika",
    SIAP_DIAMBIL: "Siap Diambil",
    SEDANG_DIANTAR: "Sedang Diantar",
    SELESAI: "Selesai",
    DIBATALKAN: "Dibatalkan",
  };

  return labels[status] || status;
};

const getStatusClass = (status: string) => {
  const classes: Record<string, string> = {
    MENUNGGU: "bg-yellow-100 text-yellow-700",
    MENUNGGU_PEMBAYARAN: "bg-orange-100 text-orange-700",
    MENUNGGU_VERIFIKASI: "bg-purple-100 text-purple-700",
    DIPROSES: "bg-blue-100 text-blue-700",
    SEDANG_DICUCI: "bg-cyan-100 text-cyan-700",
    SEDANG_DISETRIKA: "bg-indigo-100 text-indigo-700",
    SIAP_DIAMBIL: "bg-green-100 text-green-700",
    SEDANG_DIANTAR: "bg-teal-100 text-teal-700",
    SELESAI: "bg-gray-100 text-gray-700",
    DIBATALKAN: "bg-red-100 text-red-700",
  };

  return classes[status] || "bg-gray-100 text-gray-700";
};

const getPaymentLabel = (status?: string) => {
  const labels: Record<string, string> = {
    BELUM_DIBAYAR: "Belum Dibayar",
    MENUNGGU_VERIFIKASI: "Menunggu Verifikasi",
    LUNAS: "Lunas",
  };

  return labels[status || "BELUM_DIBAYAR"] || status || "Belum Dibayar";
};

const getPaymentClass = (status?: string) => {
  const classes: Record<string, string> = {
    BELUM_DIBAYAR: "bg-orange-100 text-orange-700",
    MENUNGGU_VERIFIKASI: "bg-purple-100 text-purple-700",
    LUNAS: "bg-green-100 text-green-700",
  };

  return classes[status || "BELUM_DIBAYAR"] || "bg-gray-100 text-gray-700";
};

export default function PesananKasirPage() {
  const router = useRouter();

  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const [statusFilter, setStatusFilter] =
    useState<FilterStatus>("SEMUA");
  const [paymentFilter, setPaymentFilter] = useState("SEMUA");
  const [search, setSearch] = useState("");

  const fetchOrders = async (isRefresh = false) => {
    const token = localStorage.getItem("accessToken");

    if (!token) {
      router.replace("/login-kasir");
      return;
    }

    if (isRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }

    setError("");

    try {
      const response = await fetch("http://localhost:3000/orders", {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      if (response.status === 401 || response.status === 403) {
        localStorage.removeItem("accessToken");
        localStorage.removeItem("user");
        router.replace("/login-kasir");
        return;
      }

      if (!response.ok) {
        throw new Error("Gagal mengambil data pesanan.");
      }

      const result = await response.json();

      const orderData = Array.isArray(result)
        ? result
        : Array.isArray(result.data)
          ? result.data
          : [];

      setOrders(orderData);
    } catch (err) {
      console.error(err);
      setError(
        err instanceof Error
          ? err.message
          : "Terjadi kesalahan saat mengambil data pesanan."
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const status = params.get("status");

    if (
      status &&
      STATUS_OPTIONS.some((option) => option.value === status)
    ) {
      setStatusFilter(status as FilterStatus);
    }

    fetchOrders();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const filteredOrders = useMemo(() => {
    return orders.filter((order) => {
      const cocokStatus =
        statusFilter === "SEMUA" || order.status === statusFilter;

      const cocokPembayaran =
        paymentFilter === "SEMUA" ||
        (order.statusPembayaran || "BELUM_DIBAYAR") === paymentFilter;

      const keyword = search.toLowerCase();

      const cocokPencarian =
        !keyword ||
        order.nomorPesanan?.toLowerCase().includes(keyword) ||
        order.customer?.nama?.toLowerCase().includes(keyword) ||
        order.customer?.noTelepon?.toLowerCase().includes(keyword);

      return cocokStatus && cocokPembayaran && cocokPencarian;
    });
  }, [orders, statusFilter, paymentFilter, search]);

  const totalPesanan = orders.length;

  const menungguVerifikasi = orders.filter(
    (order) => order.statusPembayaran === "MENUNGGU_VERIFIKASI"
  ).length;

  const pesananDiproses = orders.filter((order) =>
    ["DIPROSES", "SEDANG_DICUCI", "SEDANG_DISETRIKA"].includes(
      order.status
    )
  ).length;

  const pesananTerlambat = orders.filter(
    (order) => order.isOverdue === true
  ).length;

  const handleStatusFilter = (value: FilterStatus) => {
    setStatusFilter(value);

    const params = new URLSearchParams(window.location.search);

    if (value === "SEMUA") {
      params.delete("status");
    } else {
      params.set("status", value);
    }

    const query = params.toString();

    router.replace(
      query
        ? `/dashboard-kasir/pesanan?${query}`
        : "/dashboard-kasir/pesanan"
    );
  };

  return (
    <div className="min-h-screen bg-[#F5F9FF]">
      {/* HEADER */}
      <header className="border-b border-gray-200 bg-white px-6 py-4">
        <div className="mx-auto flex max-w-7xl items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-100 text-2xl">
              🧺
            </div>

            <div>
              <h1 className="text-lg font-bold text-gray-800">
                WashFlow
              </h1>
              <p className="text-xs text-gray-500">
                Manajemen Pesanan Kasir
              </p>
            </div>
          </div>

          <button
            onClick={() => router.push("/dashboard-kasir")}
            className="rounded-lg border border-gray-200 px-4 py-2 text-sm font-semibold text-gray-600 hover:bg-gray-50"
          >
            Kembali ke Dashboard
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-6 py-8">
        {/* TITLE */}
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-2xl font-bold text-gray-800">
              Daftar Pesanan
            </h2>
            <p className="mt-1 text-sm text-gray-500">
              Kelola pesanan dan pantau pembayaran pelanggan.
            </p>
          </div>

          <div className="flex gap-2">
            <button
              onClick={() => fetchOrders(true)}
              disabled={refreshing}
              className="rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-sm font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50"
            >
              {refreshing ? "Memuat..." : "↻ Refresh"}
            </button>

            <button
              onClick={() =>
                router.push("/dashboard-kasir/pesanan/buat")
              }
              className="rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-blue-700"
            >
              + Buat Pesanan
            </button>
          </div>
        </div>

        {/* SUMMARY */}
        <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
            <p className="text-sm text-gray-500">Total Pesanan</p>
            <p className="mt-2 text-3xl font-bold text-gray-800">
              {totalPesanan}
            </p>
            <p className="mt-1 text-xs text-gray-400">
              Semua pesanan
            </p>
          </div>

          <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
            <p className="text-sm text-gray-500">
              Menunggu Verifikasi
            </p>
            <p className="mt-2 text-3xl font-bold text-purple-600">
              {menungguVerifikasi}
            </p>
            <p className="mt-1 text-xs text-gray-400">
              Pembayaran QRIS
            </p>
          </div>

          <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
            <p className="text-sm text-gray-500">Sedang Diproses</p>
            <p className="mt-2 text-3xl font-bold text-blue-600">
              {pesananDiproses}
            </p>
            <p className="mt-1 text-xs text-gray-400">
              Proses pengerjaan laundry
            </p>
          </div>

          <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
            <p className="text-sm text-gray-500">Pesanan Terlambat</p>
            <p className="mt-2 text-3xl font-bold text-red-600">
              {pesananTerlambat}
            </p>
            <p className="mt-1 text-xs text-gray-400">
              Melewati estimasi selesai
            </p>
          </div>
        </div>

        {/* FILTER */}
        <div className="mb-5 rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
          <h3 className="mb-4 font-semibold text-gray-800">
            Filter Pesanan
          </h3>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div>
              <label className="mb-2 block text-sm font-medium text-gray-600">
                Status Laundry
              </label>

              <select
                value={statusFilter}
                onChange={(e) =>
                  handleStatusFilter(e.target.value as FilterStatus)
                }
                className="w-full rounded-xl border border-gray-200 bg-white px-4 py-3 text-sm text-gray-700 outline-none focus:border-blue-500"
              >
                {STATUS_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-2 block text-sm font-medium text-gray-600">
                Status Pembayaran
              </label>

              <select
                value={paymentFilter}
                onChange={(e) => setPaymentFilter(e.target.value)}
                className="w-full rounded-xl border border-gray-200 bg-white px-4 py-3 text-sm text-gray-700 outline-none focus:border-blue-500"
              >
                <option value="SEMUA">Semua Pembayaran</option>
                <option value="BELUM_DIBAYAR">Belum Dibayar</option>
                <option value="MENUNGGU_VERIFIKASI">
                  Menunggu Verifikasi
                </option>
                <option value="LUNAS">Lunas</option>
              </select>
            </div>

            <div>
              <label className="mb-2 block text-sm font-medium text-gray-600">
                Cari Pesanan
              </label>

              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Nomor pesanan / nama / telepon..."
                className="w-full rounded-xl border border-gray-200 px-4 py-3 text-sm outline-none focus:border-blue-500"
              />
            </div>
          </div>
        </div>

        {/* TABLE */}
        <div className="overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-sm">
          <div className="flex items-center justify-between border-b border-gray-100 px-5 py-4">
            <div>
              <h3 className="font-bold text-gray-800">
                Data Pesanan
              </h3>
              <p className="mt-1 text-xs text-gray-500">
                Menampilkan {filteredOrders.length} dari {orders.length} pesanan
              </p>
            </div>
          </div>

          {loading ? (
            <div className="p-12 text-center text-sm text-gray-500">
              Memuat data pesanan...
            </div>
          ) : error ? (
            <div className="p-10 text-center">
              <p className="mb-3 text-sm text-red-600">{error}</p>
              <button
                onClick={() => fetchOrders()}
                className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
              >
                Coba Lagi
              </button>
            </div>
          ) : filteredOrders.length === 0 ? (
            <div className="p-12 text-center">
              <div className="mb-3 text-4xl">📋</div>
              <p className="font-semibold text-gray-700">
                Pesanan tidak ditemukan
              </p>
              <p className="mt-1 text-sm text-gray-400">
                Coba ubah filter atau kata kunci pencarian.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[1050px] text-left">
                <thead className="bg-gray-50 text-xs uppercase text-gray-500">
                  <tr>
                    <th className="px-5 py-4">Nomor Pesanan</th>
                    <th className="px-5 py-4">Pelanggan</th>
                    <th className="px-5 py-4">Tanggal</th>
                    <th className="px-5 py-4">Total</th>
                    <th className="px-5 py-4">Pembayaran</th>
                    <th className="px-5 py-4">Status Laundry</th>
                    <th className="px-5 py-4">Estimasi</th>
                    <th className="px-5 py-4 text-center">Aksi</th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-gray-100">
                  {filteredOrders.map((order) => (
                    <tr
                      key={order.id}
                      className="transition hover:bg-blue-50/40"
                    >
                      <td className="px-5 py-4">
                        <p className="font-semibold text-gray-800">
                          {order.nomorPesanan}
                        </p>
                        {order.isOverdue && (
                          <span className="mt-1 inline-block text-xs font-semibold text-red-600">
                            Terlambat
                          </span>
                        )}
                      </td>

                      <td className="px-5 py-4">
                        <p className="font-medium text-gray-700">
                          {order.customer?.nama || "-"}
                        </p>
                        <p className="mt-1 text-xs text-gray-400">
                          {order.customer?.noTelepon || "-"}
                        </p>
                      </td>

                      <td className="px-5 py-4 text-sm text-gray-600">
                        {formatTanggal(order.createdAt)}
                      </td>

                      <td className="px-5 py-4 text-sm font-semibold text-gray-800">
                        {formatRupiah(order.totalHarga)}
                      </td>

                      <td className="px-5 py-4">
                        <span
                          className={`inline-block rounded-full px-3 py-1 text-xs font-semibold ${getPaymentClass(
                            order.statusPembayaran
                          )}`}
                        >
                          {getPaymentLabel(order.statusPembayaran)}
                        </span>
                      </td>

                      <td className="px-5 py-4">
                        <span
                          className={`inline-block rounded-full px-3 py-1 text-xs font-semibold ${getStatusClass(
                            order.status
                          )}`}
                        >
                          {getStatusLabel(order.status)}
                        </span>
                      </td>

                      <td className="px-5 py-4 text-sm">
                        {order.isOverdue ? (
                          <span className="font-semibold text-red-600">
                            Terlambat
                          </span>
                        ) : order.sisaWaktu ? (
                          <span className="text-gray-600">
                            {order.sisaWaktu}
                          </span>
                        ) : order.estimasiSelesaiAt ? (
                          <span className="text-gray-600">
                            {formatTanggal(order.estimasiSelesaiAt)}
                          </span>
                        ) : (
                          <span className="text-gray-400">-</span>
                        )}
                      </td>

                      <td className="px-5 py-4 text-center">
                        <button
                          onClick={() =>
                            router.push(
                              `/dashboard-kasir/pesanan/${order.id}`
                            )
                          }
                          className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
                        >
                          Detail
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
