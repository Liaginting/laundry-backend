
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";

const API_URL = "http://localhost:3000";

type User = {
  id: number;
  tenantId: number;
  nama: string;
  role: string;
};

type Order = {
  id: number;
  nomorPesanan: string;
  status: string;
  statusPembayaran: string;
  metodePembayaran?: string | null;
  totalHarga: number;
  createdAt: string;
  dibayarPada?: string | null;
  customer?: {
    nama: string;
  };
  user?: {
    nama: string;
    kodeKasir?: string;
  };
};

const formatRupiah = (value: number) =>
  new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(value || 0);

const formatTanggal = (value?: string | null) => {
  if (!value) return "-";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "-";

  return date.toLocaleString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
};

function getLocalDate() {
  const date = new Date();
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

export default function LaporanPage() {
  const router = useRouter();

  const [user, setUser] = useState<User | null>(null);
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [tanggalMulai, setTanggalMulai] = useState("");
  const [tanggalAkhir, setTanggalAkhir] = useState("");
  const [filterPembayaran, setFilterPembayaran] = useState("SEMUA");
  const [pencarian, setPencarian] = useState("");

  const fetchOrders = useCallback(async () => {
    const token = localStorage.getItem("accessToken");

    if (!token) {
      router.push("/login");
      return;
    }

    try {
      setLoading(true);
      setError("");

      const response = await fetch(`${API_URL}/orders`, {
        method: "GET",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        cache: "no-store",
      });

      if (response.status === 401 || response.status === 403) {
        localStorage.removeItem("accessToken");
        localStorage.removeItem("user");
        router.push("/login");
        return;
      }

      if (!response.ok) {
        throw new Error("Gagal mengambil data transaksi.");
      }

      const result = await response.json();

      setOrders(Array.isArray(result) ? result : result.data ?? []);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Terjadi kesalahan saat mengambil laporan."
      );
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    const token = localStorage.getItem("accessToken");
    const storedUser = localStorage.getItem("user");

    if (!token || !storedUser) {
      router.push("/login");
      return;
    }

    try {
      const userData: User = JSON.parse(storedUser);

      if (userData.role !== "ADMIN") {
        router.push("/dashboard-kasir");
        return;
      }

      setUser(userData);
    } catch {
      localStorage.removeItem("accessToken");
      localStorage.removeItem("user");
      router.push("/login");
    }
  }, [router]);

  useEffect(() => {
    if (user) {
      fetchOrders();
    }
  }, [user, fetchOrders]);

  const filteredOrders = useMemo(() => {
    return orders.filter((order) => {
      const tanggalOrder = order.createdAt
        ? new Date(order.createdAt)
        : null;

      if (!tanggalOrder || Number.isNaN(tanggalOrder.getTime())) {
        return false;
      }

      if (tanggalMulai) {
        const mulai = new Date(`${tanggalMulai}T00:00:00`);

        if (tanggalOrder < mulai) return false;
      }

      if (tanggalAkhir) {
        const akhir = new Date(`${tanggalAkhir}T23:59:59.999`);

        if (tanggalOrder > akhir) return false;
      }

      if (
        filterPembayaran !== "SEMUA" &&
        order.statusPembayaran !== filterPembayaran
      ) {
        return false;
      }

      if (pencarian.trim()) {
        const keyword = pencarian.toLowerCase();

        const cocokNomor = order.nomorPesanan
          ?.toLowerCase()
          .includes(keyword);

        const cocokPelanggan = order.customer?.nama
          ?.toLowerCase()
          .includes(keyword);

        if (!cocokNomor && !cocokPelanggan) {
          return false;
        }
      }

      return true;
    });
  }, [
    orders,
    tanggalMulai,
    tanggalAkhir,
    filterPembayaran,
    pencarian,
  ]);

  const totalPendapatan = filteredOrders
    .filter((order) => order.statusPembayaran === "LUNAS")
    .reduce((total, order) => total + Number(order.totalHarga || 0), 0);

  const transaksiLunas = filteredOrders.filter(
    (order) => order.statusPembayaran === "LUNAS"
  ).length;

  const transaksiBelumLunas = filteredOrders.filter(
    (order) => order.statusPembayaran !== "LUNAS"
  ).length;

  const handleReset = () => {
    setTanggalMulai("");
    setTanggalAkhir("");
    setFilterPembayaran("SEMUA");
    setPencarian("");
  };

  const handleExport = () => {
    if (filteredOrders.length === 0) {
      alert("Tidak ada transaksi untuk diekspor.");
      return;
    }

    const headers = [
      "Nomor Pesanan",
      "Nama Pelanggan",
      "Tanggal Pesanan",
      "Tanggal Pembayaran",
      "Total Harga",
      "Metode Pembayaran",
      "Status Pembayaran",
      "Status Pesanan",
    ];

    const rows = filteredOrders.map((order) => [
      order.nomorPesanan,
      order.customer?.nama ?? "-",
      formatTanggal(order.createdAt),
      formatTanggal(order.dibayarPada),
      order.totalHarga,
      order.metodePembayaran ?? "-",
      order.statusPembayaran,
      order.status,
    ]);

    const csvContent = [
      headers,
      ...rows,
    ]
      .map((row) =>
        row
          .map((value) => `"${String(value ?? "").replace(/"/g, '""')}"`)
          .join(",")
      )
      .join("\n");

    const blob = new Blob(["\uFEFF" + csvContent], {
      type: "text/csv;charset=utf-8;",
    });

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = `laporan-transaksi-${getLocalDate()}.csv`;
    link.click();

    URL.revokeObjectURL(url);
  };

  if (!user) {
    return (
      <main className="min-h-screen bg-[#F5F9FF] flex items-center justify-center">
        <p className="text-gray-500">Memuat laporan...</p>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#F5F9FF]">
      {/* HEADER */}
      <header className="bg-white border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 bg-blue-100 rounded-xl flex items-center justify-center">
              <span className="text-2xl">🧺</span>
            </div>

            <div>
              <h1 className="font-bold text-gray-900 text-lg">
                WashFlow
              </h1>
              <p className="text-xs text-gray-500">
                Laporan Transaksi
              </p>
            </div>
          </div>

          <div className="flex items-center gap-4">
            <div className="text-right">
              <p className="text-sm font-semibold text-gray-900">
                {user.nama}
              </p>
              <p className="text-xs text-blue-600">Admin</p>
            </div>

            <button
              onClick={() => router.push("/dashboard")}
              className="border border-gray-300 text-gray-600 hover:bg-gray-50 px-4 py-2 rounded-xl text-sm font-medium"
            >
              ← Dashboard
            </button>
          </div>
        </div>
      </header>

      <div className="max-w-7xl mx-auto px-6 py-8">
        {/* JUDUL */}
        <div className="mb-8 flex flex-wrap justify-between items-center gap-4">
          <div>
            <h2 className="text-3xl font-bold text-gray-900">
              Laporan Transaksi
            </h2>
            <p className="text-gray-500 mt-2">
              Pantau pendapatan dan riwayat transaksi laundry.
            </p>
          </div>

          <button
            onClick={fetchOrders}
            disabled={loading}
            className="bg-blue-600 text-white px-5 py-2.5 rounded-xl text-sm font-medium hover:bg-blue-700 disabled:opacity-50"
          >
            {loading ? "Memuat..." : "↻ Refresh Data"}
          </button>
        </div>

        {/* ERROR */}
        {error && (
          <div className="bg-red-50 border border-red-200 text-red-700 p-4 rounded-xl mb-6">
            {error}
          </div>
        )}

        {/* RINGKASAN */}
        <h3 className="text-xl font-bold text-gray-900 mb-5">
          Ringkasan Transaksi
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5 mb-8">
          <SummaryCard
            title="Total Transaksi"
            value={loading ? "..." : filteredOrders.length}
            icon="🧾"
            color="blue"
          />

          <SummaryCard
            title="Transaksi Lunas"
            value={loading ? "..." : transaksiLunas}
            icon="✅"
            color="green"
          />

          <SummaryCard
            title="Belum Lunas"
            value={loading ? "..." : transaksiBelumLunas}
            icon="⏳"
            color="orange"
          />

          <SummaryCard
            title="Total Pendapatan"
            value={loading ? "..." : formatRupiah(totalPendapatan)}
            icon="💰"
            color="purple"
          />
        </div>

        {/* FILTER */}
        <section className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6 mb-8">
          <div className="flex flex-wrap justify-between items-center gap-3 mb-5">
            <div>
              <h3 className="font-bold text-gray-900 text-lg">
                Filter Laporan
              </h3>
              <p className="text-sm text-gray-500 mt-1">
                Pilih periode dan status pembayaran transaksi.
              </p>
            </div>

            <button
              onClick={handleReset}
              className="text-sm text-blue-600 hover:underline font-medium"
            >
              Reset Filter
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Tanggal Mulai
              </label>
              <input
                type="date"
                value={tanggalMulai}
                onChange={(e) => setTanggalMulai(e.target.value)}
                className="w-full border border-gray-300 rounded-xl px-4 py-3 text-sm text-gray-700 outline-none focus:ring-2 focus:ring-blue-200"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Tanggal Akhir
              </label>
              <input
                type="date"
                value={tanggalAkhir}
                min={tanggalMulai || undefined}
                onChange={(e) => setTanggalAkhir(e.target.value)}
                className="w-full border border-gray-300 rounded-xl px-4 py-3 text-sm text-gray-700 outline-none focus:ring-2 focus:ring-blue-200"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Status Pembayaran
              </label>
              <select
                value={filterPembayaran}
                onChange={(e) => setFilterPembayaran(e.target.value)}
                className="w-full border border-gray-300 rounded-xl px-4 py-3 text-sm text-gray-700 outline-none focus:ring-2 focus:ring-blue-200"
              >
                <option value="SEMUA">Semua Status</option>
                <option value="LUNAS">Lunas</option>
                <option value="BELUM_DIBAYAR">Belum Dibayar</option>
                <option value="MENUNGGU_VERIFIKASI">
                  Menunggu Verifikasi
                </option>
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Cari Transaksi
              </label>
              <input
                type="text"
                value={pencarian}
                onChange={(e) => setPencarian(e.target.value)}
                placeholder="Nomor pesanan / pelanggan"
                className="w-full border border-gray-300 rounded-xl px-4 py-3 text-sm text-gray-700 outline-none focus:ring-2 focus:ring-blue-200"
              />
            </div>
          </div>
        </section>

        {/* TABEL TRANSAKSI */}
        <section className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
          <div className="p-6 flex flex-wrap justify-between items-center gap-3 border-b border-gray-100">
            <div>
              <h3 className="font-bold text-gray-900 text-lg">
                Riwayat Transaksi
              </h3>
              <p className="text-sm text-gray-500 mt-1">
                Menampilkan {filteredOrders.length} transaksi.
              </p>
            </div>

            <button
              onClick={handleExport}
              disabled={loading || filteredOrders.length === 0}
              className="bg-green-600 text-white px-5 py-2.5 rounded-xl text-sm font-medium hover:bg-green-700 disabled:opacity-50"
            >
              ↓ Export CSV
            </button>
          </div>

          {loading ? (
            <div className="py-16 text-center text-gray-500">
              Memuat data transaksi...
            </div>
          ) : filteredOrders.length === 0 ? (
            <div className="py-16 text-center">
              <div className="text-5xl mb-3">🧾</div>
              <p className="font-semibold text-gray-700">
                Tidak ada transaksi ditemukan
              </p>
              <p className="text-sm text-gray-400 mt-1">
                Coba ubah filter atau periode tanggal.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-gray-50">
                  <tr className="text-left text-gray-500">
                    <th className="px-6 py-4 font-semibold">No.</th>
                    <th className="px-6 py-4 font-semibold">Pesanan</th>
                    <th className="px-6 py-4 font-semibold">Pelanggan</th>
                    <th className="px-6 py-4 font-semibold">Tanggal</th>
                    <th className="px-6 py-4 font-semibold">Total</th>
                    <th className="px-6 py-4 font-semibold">Pembayaran</th>
                    <th className="px-6 py-4 font-semibold">Status Bayar</th>
                    <th className="px-6 py-4 font-semibold">Status Pesanan</th>
                  </tr>
                </thead>

                <tbody>
                  {filteredOrders.map((order, index) => (
                    <tr
                      key={order.id}
                      className="border-t border-gray-100 hover:bg-blue-50/40"
                    >
                      <td className="px-6 py-4 text-gray-500">
                        {index + 1}
                      </td>

                      <td className="px-6 py-4 font-semibold text-gray-800">
                        {order.nomorPesanan}
                      </td>

                      <td className="px-6 py-4 text-gray-700">
                        {order.customer?.nama ?? "-"}
                      </td>

                      <td className="px-6 py-4 text-gray-600 whitespace-nowrap">
                        {formatTanggal(order.createdAt)}
                      </td>

                      <td className="px-6 py-4 font-semibold text-gray-800 whitespace-nowrap">
                        {formatRupiah(Number(order.totalHarga || 0))}
                      </td>

                      <td className="px-6 py-4 text-gray-600">
                        {order.metodePembayaran ?? "-"}
                      </td>

                      <td className="px-6 py-4">
                        <PaymentBadge status={order.statusPembayaran} />
                      </td>

                      <td className="px-6 py-4">
                        <span className="inline-block bg-blue-50 text-blue-700 px-3 py-1 rounded-full text-xs font-medium">
                          {(order.status || "-").replace(/_/g, " ")}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="border-t border-gray-100 px-6 py-4 flex flex-wrap justify-between gap-2">
            <p className="text-xs text-gray-400">
              Pendapatan hanya menghitung transaksi dengan status pembayaran LUNAS.
            </p>
            <p className="text-sm font-semibold text-gray-700">
              Pendapatan: {formatRupiah(totalPendapatan)}
            </p>
          </div>
        </section>
      </div>
    </main>
  );
}

function SummaryCard({
  title,
  value,
  icon,
  color,
}: {
  title: string;
  value: string | number;
  icon: string;
  color: string;
}) {
  const colors: Record<string, string> = {
    blue: "bg-blue-100",
    green: "bg-green-100",
    orange: "bg-orange-100",
    purple: "bg-purple-100",
  };

  return (
    <div className="bg-white rounded-2xl p-6 border border-gray-100 shadow-sm">
      <div className="flex justify-between items-center">
        <p className="text-sm text-gray-500">{title}</p>
        <div
          className={`${colors[color]} w-11 h-11 rounded-xl flex items-center justify-center text-xl`}
        >
          {icon}
        </div>
      </div>

      <p className="text-2xl font-bold text-gray-900 mt-4">
        {value}
      </p>
    </div>
  );
}

function PaymentBadge({ status }: { status: string }) {
  const isPaid = status === "LUNAS";
  const isWaiting = status === "MENUNGGU_VERIFIKASI";

  const className = isPaid
    ? "bg-green-100 text-green-700"
    : isWaiting
      ? "bg-orange-100 text-orange-700"
      : "bg-red-100 text-red-700";

  const label = isPaid
    ? "Lunas"
    : isWaiting
      ? "Menunggu Verifikasi"
      : "Belum Dibayar";

  return (
    <span
      className={`inline-block px-3 py-1 rounded-full text-xs font-medium whitespace-nowrap ${className}`}
    >
      {label}
    </span>
  );
}
