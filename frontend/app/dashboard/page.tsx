
"use client";

import { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";

type User = {
  id: number;
  tenantId: number;
  nama: string;
  email?: string;
  role: string;
};

type Order = {
  id: number;
  nomorPesanan: string;
  status: string;
  statusPembayaran: string;
  totalHarga: number;
  customer?: {
    nama: string;
  };
  isOverdue?: boolean;
  sisaWaktu?: string;
};

type Klaim = {
  id: number;
  namaBarang?: string;
  status: string;
  order?: {
    nomorPesanan: string;
  };
  customer?: {
    nama: string;
    noTelepon?: string;
  };
};

type Statistik = {
  totalPesanan: number;
  pesananHariIni: number;
  menungguPembayaran: number;
  menungguVerifikasiQris: number;
  sedangDicuci: number;
  pesananTerlambat: number;
  klaimBajuHilang: number;
  klaimMenungguPenyelesaian: number;
  pendapatanHariIni: number;
  pendapatanTotal: number;
};

type DashboardData = {
  statistik: Statistik;
  perluPerhatianSegera: {
    verifikasiQris: Order[];
    pesananTerlambatLebih2Hari: Order[];
    klaimBajuHilang: Klaim[];
  };
};

const API_URL = "http://localhost:3000";

const formatRupiah = (value: number) =>
  new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(value || 0);

export default function DashboardPage() {
  const router = useRouter();

  const [user, setUser] = useState<User | null>(null);
  const [dashboard, setDashboard] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const fetchDashboard = useCallback(async () => {
    const token = localStorage.getItem("accessToken");

    if (!token) {
      router.push("/login");
      return;
    }

    try {
      setLoading(true);
      setError("");

      const response = await fetch(
        `${API_URL}/orders/admin/dashboard`,
        {
          method: "GET",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
          cache: "no-store",
        }
      );

      if (response.status === 401 || response.status === 403) {
        localStorage.removeItem("accessToken");
        localStorage.removeItem("user");
        router.push("/login");
        return;
      }

      if (!response.ok) {
        throw new Error("Gagal mengambil data dashboard admin.");
      }

      const result: DashboardData = await response.json();
      setDashboard(result);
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
      fetchDashboard();
    }
  }, [user, fetchDashboard]);

  function handleLogout() {
    localStorage.removeItem("accessToken");
    localStorage.removeItem("user");
    router.push("/");
  }

  if (!user) {
    return (
      <main className="min-h-screen bg-[#F5F9FF] flex items-center justify-center">
        <p className="text-gray-500">Memuat dashboard...</p>
      </main>
    );
  }

  const stats = dashboard?.statistik;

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
                Dashboard Admin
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
              onClick={handleLogout}
              className="border border-gray-300 text-gray-600 hover:bg-gray-50 px-4 py-2 rounded-xl text-sm font-medium transition"
            >
              Keluar
            </button>
          </div>
        </div>
      </header>

      <div className="max-w-7xl mx-auto px-6 py-8">
        {/* WELCOME */}
        <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-3xl font-bold text-gray-900">
              Selamat datang, {user.nama} 👋
            </h2>
            <p className="text-gray-500 mt-2">
              Kelola operasional laundry Anda dengan mudah.
            </p>
          </div>

          <button
            onClick={fetchDashboard}
            disabled={loading}
            className="bg-blue-600 text-white px-5 py-2.5 rounded-xl text-sm font-medium hover:bg-blue-700 disabled:opacity-50 transition"
          >
            {loading ? "Memuat..." : "↻ Refresh Data"}
          </button>
        </div>

        {/* ERROR */}
        {error && (
          <div className="bg-red-50 border border-red-200 text-red-700 p-4 rounded-xl mb-6">
            <p className="font-semibold">Gagal memuat dashboard</p>
            <p className="text-sm mt-1">{error}</p>
          </div>
        )}

        {/* STATISTICS */}
        <h3 className="text-xl font-bold text-gray-900 mb-5">
          Ringkasan Operasional
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5 mb-8">
          <StatCard
            title="Pesanan Hari Ini"
            value={loading ? "..." : stats?.pesananHariIni ?? 0}
            icon="🧾"
            color="blue"
            description={`Total seluruh pesanan: ${stats?.totalPesanan ?? 0}`}
          />

          <StatCard
            title="Menunggu Verifikasi"
            value={loading ? "..." : stats?.menungguVerifikasiQris ?? 0}
            icon="💳"
            color="orange"
            description="Pembayaran QRIS"
          />

          <StatCard
            title="Sedang Dicuci"
            value={loading ? "..." : stats?.sedangDicuci ?? 0}
            icon="🫧"
            color="purple"
            description="Pesanan dalam proses"
          />

          <StatCard
            title="Pendapatan Hari Ini"
            value={loading ? "..." : formatRupiah(stats?.pendapatanHariIni ?? 0)}
            icon="💰"
            color="green"
            description={`Total: ${formatRupiah(stats?.pendapatanTotal ?? 0)}`}
          />

          <StatCard
            title="Menunggu Pembayaran"
            value={loading ? "..." : stats?.menungguPembayaran ?? 0}
            icon="⏳"
            color="orange"
            description="Belum melakukan pembayaran"
          />

          <StatCard
            title="Pesanan Terlambat"
            value={loading ? "..." : stats?.pesananTerlambat ?? 0}
            icon="⚠️"
            color="red"
            description="Melewati estimasi selesai"
          />

          <StatCard
            title="Total Klaim"
            value={loading ? "..." : stats?.klaimBajuHilang ?? 0}
            icon="📦"
            color="cyan"
            description="Klaim pakaian hilang/rusak"
          />

          <StatCard
            title="Klaim Perlu Tindakan"
            value={loading ? "..." : stats?.klaimMenungguPenyelesaian ?? 0}
            icon="📋"
            color="red"
            description="Menunggu penanganan admin"
          />
        </div>

        {/* PERHATIAN SEGERA */}
        {dashboard && (
          <section className="mb-8">
            <h3 className="text-xl font-bold text-gray-900 mb-5">
              ⚡ Perlu Perhatian Segera
            </h3>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {/* VERIFIKASI QRIS */}
              <div className="bg-white rounded-2xl p-6 border border-gray-100 shadow-sm">
                <div className="flex justify-between items-center mb-4">
                  <h4 className="font-bold text-gray-900">
                    💳 Verifikasi QRIS
                  </h4>
                  <span className="bg-orange-100 text-orange-700 px-3 py-1 rounded-full text-xs font-semibold">
                    {dashboard.perluPerhatianSegera.verifikasiQris.length} menunggu
                  </span>
                </div>

                {dashboard.perluPerhatianSegera.verifikasiQris.length === 0 ? (
                  <p className="text-sm text-gray-400 py-4">
                    Tidak ada pembayaran yang menunggu verifikasi.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {dashboard.perluPerhatianSegera.verifikasiQris.map((order) => (
                      <div
                        key={order.id}
                        className="border border-gray-100 rounded-xl p-4 flex justify-between items-center gap-3"
                      >
                        <div>
                          <p className="font-semibold text-gray-800 text-sm">
                            {order.nomorPesanan}
                          </p>
                          <p className="text-xs text-gray-500 mt-1">
                            {order.customer?.nama ?? "Pelanggan"}
                          </p>
                          <p className="text-sm font-semibold text-blue-600 mt-1">
                            {formatRupiah(order.totalHarga)}
                          </p>
                        </div>
                        <button
                          onClick={() => router.push("/dashboard/pesanan")}
                          className="text-sm text-blue-600 hover:underline whitespace-nowrap"
                        >
                          Lihat pesanan →
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* PESANAN TERLAMBAT */}
              <div className="bg-white rounded-2xl p-6 border border-gray-100 shadow-sm">
                <div className="flex justify-between items-center mb-4">
                  <h4 className="font-bold text-gray-900">
                    ⚠️ Pesanan Terlambat
                  </h4>
                  <span className="bg-red-100 text-red-700 px-3 py-1 rounded-full text-xs font-semibold">
                    {dashboard.perluPerhatianSegera.pesananTerlambatLebih2Hari.length} terlambat
                  </span>
                </div>

                {dashboard.perluPerhatianSegera.pesananTerlambatLebih2Hari.length === 0 ? (
                  <p className="text-sm text-gray-400 py-4">
                    Tidak ada pesanan terlambat.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {dashboard.perluPerhatianSegera.pesananTerlambatLebih2Hari.map((order) => (
                      <div
                        key={order.id}
                        className="border border-gray-100 rounded-xl p-4 flex justify-between items-center gap-3"
                      >
                        <div>
                          <p className="font-semibold text-gray-800 text-sm">
                            {order.nomorPesanan}
                          </p>
                          <p className="text-xs text-gray-500 mt-1">
                            {order.customer?.nama ?? "Pelanggan"}
                          </p>
                          <p className="text-xs text-red-600 mt-1">
                            {order.sisaWaktu ?? "Melewati estimasi"}
                          </p>
                        </div>
                        <button
                          onClick={() => router.push("/dashboard/pesanan")}
                          className="text-sm text-blue-600 hover:underline whitespace-nowrap"
                        >
                          Lihat pesanan →
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* KLAIM */}
              <div className="bg-white rounded-2xl p-6 border border-gray-100 shadow-sm lg:col-span-2">
                <div className="flex justify-between items-center mb-4">
                  <h4 className="font-bold text-gray-900">
                    📦 Klaim Pakaian Hilang / Rusak
                  </h4>
                  <span className="bg-yellow-100 text-yellow-700 px-3 py-1 rounded-full text-xs font-semibold">
                    {dashboard.perluPerhatianSegera.klaimBajuHilang.length} perlu tindakan
                  </span>
                </div>

                {dashboard.perluPerhatianSegera.klaimBajuHilang.length === 0 ? (
                  <p className="text-sm text-gray-400 py-4">
                    Tidak ada klaim yang menunggu penanganan.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="text-left text-gray-500 border-b">
                          <th className="py-3">Pesanan</th>
                          <th className="py-3">Pelanggan</th>
                          <th className="py-3">Barang</th>
                          <th className="py-3">Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {dashboard.perluPerhatianSegera.klaimBajuHilang.map((klaim) => (
                          <tr key={klaim.id} className="border-b last:border-0">
                            <td className="py-3">
                              {klaim.order?.nomorPesanan ?? "-"}
                            </td>
                            <td className="py-3">
                              {klaim.customer?.nama ?? "-"}
                            </td>
                            <td className="py-3">
                              {klaim.namaBarang ?? "-"}
                            </td>
                            <td className="py-3">
                              <span className="bg-yellow-100 text-yellow-700 px-2 py-1 rounded-full text-xs">
                                {klaim.status}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          </section>
        )}

        {/* MENU UTAMA */}
        <section className="mb-8">
          <h3 className="text-xl font-bold text-gray-900 mb-5">
            Menu Utama
          </h3>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            <MenuCard
              icon="🧾"
              title="Pesanan"
              description="Kelola pesanan dan verifikasi pembayaran"
              color="blue"
              onClick={() => router.push("/dashboard/pesanan")}
            />

            <MenuCard
              icon="👥"
              title="Pelanggan"
              description="Kelola data pelanggan"
              color="green"
              onClick={() => router.push("/dashboard/pelanggan")}
            />

            <MenuCard
              icon="🧼"
              title="Layanan"
              description="Kelola layanan dan kategori harga"
              color="purple"
              onClick={() => router.push("/dashboard/layanan")}
            />

            <MenuCard
              icon="👤"
              title="Kasir"
              description="Kelola akun kasir"
              color="orange"
              onClick={() => router.push("/dashboard/kasir")}
            />

            <MenuCard
              icon="🧴"
              title="Bahan Laundry"
              description="Kelola stok deterjen, parfum, dan pelembut"
              color="cyan"
              onClick={() => router.push("/dashboard/bahan-laundry")}
            />

            <MenuCard
              icon="📊"
              title="Laporan"
              description="Lihat laporan transaksi"
              color="yellow"
              onClick={() => router.push("/dashboard/laporan")}
            />
          </div>
        </section>

        {/* INFO */}
        <div className="bg-white rounded-2xl border border-gray-100 p-6">
          <h3 className="font-bold text-gray-900 mb-2">
            Akses Admin
          </h3>
          <p className="text-sm text-gray-500 leading-relaxed">
            Sebagai Admin, Anda dapat mengelola layanan, pelanggan,
            pesanan, kasir, bahan laundry, dan laporan. Anda juga dapat
            memantau pembayaran QRIS, keterlambatan cucian, serta klaim
            pakaian hilang atau rusak.
          </p>
        </div>
      </div>
    </main>
  );
}

function StatCard({
  title,
  value,
  icon,
  color,
  description,
}: {
  title: string;
  value: string | number;
  icon: string;
  color: string;
  description: string;
}) {
  const colors: Record<string, string> = {
    blue: "bg-blue-100",
    green: "bg-green-100",
    purple: "bg-purple-100",
    orange: "bg-orange-100",
    red: "bg-red-100",
    cyan: "bg-cyan-100",
    yellow: "bg-yellow-100",
  };

  return (
    <div className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100">
      <div className="flex justify-between items-start">
        <p className="text-sm text-gray-500">{title}</p>
        <div className={`${colors[color] || colors.blue} w-10 h-10 rounded-xl flex items-center justify-center text-xl`}>
          {icon}
        </div>
      </div>
      <p className="text-2xl font-bold text-gray-900 mt-3">
        {value}
      </p>
      <p className="text-xs text-gray-400 mt-2">
        {description}
      </p>
    </div>
  );
}

function MenuCard({
  icon,
  title,
  description,
  color,
  onClick,
}: {
  icon: string;
  title: string;
  description: string;
  color: string;
  onClick: () => void;
}) {
  const colors: Record<string, string> = {
    blue: "bg-blue-100",
    green: "bg-green-100",
    purple: "bg-purple-100",
    orange: "bg-orange-100",
    cyan: "bg-cyan-100",
    yellow: "bg-yellow-100",
  };

  return (
    <button
      onClick={onClick}
      className="bg-white rounded-2xl p-6 text-left border border-gray-100 shadow-sm hover:shadow-md hover:border-blue-200 transition"
    >
      <div className={`${colors[color] || colors.blue} w-12 h-12 rounded-xl flex items-center justify-center mb-4 text-2xl`}>
        {icon}
      </div>
      <h4 className="font-bold text-gray-900">{title}</h4>
      <p className="text-sm text-gray-500 mt-1">{description}</p>
    </button>
  );
}
