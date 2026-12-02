
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

const API_URL = "http://localhost:3000/api";
const REFRESH_INTERVAL = 10000;

type User = {
  id: number;
  tenantId: number;
  customerId: number;
  nama: string;
  role: string;
};

type Customer = {
  id: number;
  nama: string;
  noTelepon: string;
  alamatNempel?: {
    alamat?: string;
    latitude?: number | null;
    longitude?: number | null;
    catatanAlamat?: string;
  };
};

type OrderDetail = {
  id?: number;
  jumlah?: number;
  subtotal?: number;
  service?: {
    namaLayanan?: string;
    tipe?: string;
  };
};

type Order = {
  id: number;
  nomorPesanan: string;
  status: string;
  statusPembayaran?: string;
  metodePembayaran?: string;
  totalHarga?: number;
  createdAt: string;
  estimasiSelesaiAt?: string | null;
  isOverdue?: boolean;
  sisaWaktu?: string;
  petunjukQRIS?: string;
  details?: OrderDetail[];
};

type Claim = {
  id: number;
  status?: string;
  jenisKlaim?: string;
  deskripsi?: string;
  keterangan?: string;
  nominalKompensasi?: number;
  createdAt: string;
  order?: {
    nomorPesanan?: string;
    createdAt?: string;
  };
};

type DashboardData = {
  customer: Customer;
  ringkasan: {
    totalPesanan: number;
    pesananAktif: number;
    pesananSelesai: number;
    totalPengeluaran: number;
    totalKlaim: number;
  };
  pesananAktif: Order[];
  pesananSelesai: Order[];
  pesananDibatalkan: Order[];
  riwayatPesanan: Order[];
  klaimKehilangan: Claim[];
};

function formatRupiah(value?: number) {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(value || 0);
}

function formatTanggal(value?: string) {
  if (!value) return "-";

  return new Date(value).toLocaleString("id-ID", {
    day: "2-digit",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function StatusBadge({ status }: { status?: string }) {
  const currentStatus = (status || "TIDAK DIKETAHUI").toUpperCase();

  let style = "bg-gray-100 text-gray-600";
  let icon = "●";

  if (currentStatus === "SELESAI" || currentStatus === "LUNAS") {
    style = "bg-green-100 text-green-700";
    icon = "✓";
  } else if (
    currentStatus === "DIBATALKAN" ||
    currentStatus === "BATAL" ||
    currentStatus.includes("TOLAK")
  ) {
    style = "bg-red-100 text-red-700";
    icon = "✕";
  } else if (
    currentStatus.includes("MENUNGGU") ||
    currentStatus.includes("BELUM")
  ) {
    style = "bg-yellow-100 text-yellow-700";
    icon = "◷";
  } else if (
    currentStatus.includes("PROSES") ||
    currentStatus.includes("CUCI") ||
    currentStatus.includes("SIAP")
  ) {
    style = "bg-blue-100 text-blue-700";
    icon = "●";
  }

  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold ${style}`}>
      <span>{icon}</span>
      {currentStatus.replaceAll("_", " ")}
    </span>
  );
}

function EmptyState({
  message,
  icon = "📭",
}: {
  message: string;
  icon?: string;
}) {
  return (
    <div className="flex flex-col items-center justify-center py-10 text-center">
      <div className="mb-3 text-4xl">{icon}</div>
      <p className="text-sm text-gray-500">{message}</p>
    </div>
  );
}

function StatCard({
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
  return (
    <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-sm text-gray-500">{title}</p>
          <h3 className="mt-2 text-2xl font-bold text-gray-800">{value}</h3>
        </div>
        <div className={`flex h-12 w-12 items-center justify-center rounded-xl text-2xl ${color}`}>
          {icon}
        </div>
      </div>
    </div>
  );
}

function InfoItem({
  label,
  value,
}: {
  label: string;
  value?: string | number | null;
}) {
  return (
    <div>
      <p className="text-xs text-gray-400">{label}</p>
      <p className="mt-1 break-words text-sm font-medium text-gray-700">
        {value || "-"}
      </p>
    </div>
  );
}

export default function DashboardPelanggan() {
  const router = useRouter();

  const [dashboard, setDashboard] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

  // Menyimpan data autentikasi tanpa membuat fungsi fetch berubah.
  const tokenRef = useRef<string | null>(null);
  const userRef = useRef<User | null>(null);
  const requestRef = useRef(false);
  const mountedRef = useRef(false);

  const fetchDashboard = useCallback(async (silent = false) => {
    if (requestRef.current) return;

    const token = tokenRef.current;
    const user = userRef.current;

    if (!token || !user?.customerId) {
      router.replace("/login-pelanggan");
      return;
    }

    requestRef.current = true;

    if (silent) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }

    try {
      const response = await fetch(
        `${API_URL}/customers/${user.customerId}/dashboard`,
        {
          method: "GET",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
          cache: "no-store",
        },
      );

      if (response.status === 401 || response.status === 403) {
        localStorage.removeItem("accessToken");
        localStorage.removeItem("user");
        router.replace("/login-pelanggan");
        return;
      }

      if (!response.ok) {
        throw new Error("Gagal mengambil data dashboard pelanggan.");
      }

      const result: DashboardData = await response.json();

      if (!mountedRef.current) return;

      setDashboard(result);
      setLastUpdated(new Date());
      setError("");
    } catch (err) {
      console.error("Dashboard pelanggan:", err);

      if (mountedRef.current && !silent) {
        setError(
          err instanceof Error
            ? err.message
            : "Terjadi kesalahan saat mengambil data.",
        );
      }
    } finally {
      requestRef.current = false;

      if (mountedRef.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, [router]);

  useEffect(() => {
    mountedRef.current = true;

    const token = localStorage.getItem("accessToken");
    const userData = localStorage.getItem("user");

    if (!token || !userData) {
      router.replace("/login-pelanggan");
      return;
    }

    try {
      tokenRef.current = token;
      userRef.current = JSON.parse(userData) as User;
    } catch {
      localStorage.removeItem("accessToken");
      localStorage.removeItem("user");
      router.replace("/login-pelanggan");
      return;
    }

    fetchDashboard(false);

    const interval = window.setInterval(() => {
      fetchDashboard(true);
    }, REFRESH_INTERVAL);

    return () => {
      mountedRef.current = false;
      window.clearInterval(interval);
    };
  }, [fetchDashboard, router]);

  const handleLogout = () => {
    localStorage.removeItem("accessToken");
    localStorage.removeItem("user");
    router.replace("/login-pelanggan");
  };

  const handleRefresh = () => {
    fetchDashboard(true);
  };

  if (loading && !dashboard) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F5F9FF]">
        <div className="text-center">
          <div className="mx-auto mb-4 h-12 w-12 animate-spin rounded-full border-4 border-blue-100 border-t-blue-600" />
          <p className="font-medium text-gray-600">
            Memuat dashboard pelanggan...
          </p>
        </div>
      </div>
    );
  }

  if (!dashboard) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F5F9FF] p-5">
        <div className="w-full max-w-md rounded-2xl bg-white p-8 text-center shadow-sm">
          <div className="mb-3 text-4xl">⚠️</div>
          <h2 className="text-lg font-bold text-gray-800">
            Data Tidak Dapat Dimuat
          </h2>
          <p className="mt-2 text-sm text-gray-500">
            {error || "Silakan coba kembali."}
          </p>
          <button
            onClick={() => fetchDashboard(false)}
            className="mt-5 rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white hover:bg-blue-700"
          >
            Coba Lagi
          </button>
        </div>
      </div>
    );
  }

  const customer = dashboard.customer;
  const ringkasan = dashboard.ringkasan;

  const pesananAktif = dashboard.pesananAktif || [];

  const pesananSelesai =
    dashboard.pesananSelesai ||
    (dashboard.riwayatPesanan || []).filter(
      (order) => order.status === "SELESAI",
    );

  const pesananDibatalkan =
    dashboard.pesananDibatalkan ||
    (dashboard.riwayatPesanan || []).filter(
      (order) => order.status === "DIBATALKAN",
    );

  const riwayatPesanan = dashboard.riwayatPesanan || [];
  const klaimList = dashboard.klaimKehilangan || [];

  return (
    <div className="min-h-screen bg-[#F5F9FF]">
      {/* HEADER */}
      <header className="sticky top-0 z-30 border-b border-gray-100 bg-white shadow-sm">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-5 py-4 lg:px-8">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-600 text-2xl">
              🧺
            </div>
            <div>
              <h1 className="text-xl font-extrabold text-blue-700">WashFlow</h1>
              <p className="text-xs text-gray-400">Dashboard Pelanggan</p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="hidden text-right sm:block">
              <p className="text-sm font-semibold text-gray-700">{customer.nama}</p>
              <p className="text-xs text-gray-400">Pelanggan</p>
            </div>
            <button
              onClick={handleLogout}
              className="rounded-xl border border-red-100 px-4 py-2 text-sm font-semibold text-red-600 transition hover:bg-red-50"
            >
              Keluar
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-7 px-5 py-8 lg:px-8">
        {/* WELCOME */}
        <section className="flex flex-col justify-between gap-4 rounded-2xl bg-gradient-to-r from-blue-600 to-blue-500 p-6 text-white shadow-sm sm:flex-row sm:items-center">
          <div>
            <p className="text-sm text-blue-100">Selamat datang kembali!</p>
            <h2 className="mt-1 text-2xl font-bold">
              Halo, {customer.nama} 👋
            </h2>
            <p className="mt-2 text-sm text-blue-100">
              Pantau pesanan laundry kamu dengan mudah di sini.
            </p>
          </div>

          <div className="flex flex-col items-start gap-2 sm:items-end">
            <button
              onClick={handleRefresh}
              disabled={refreshing}
              className="rounded-xl bg-white px-5 py-3 text-sm font-semibold text-blue-700 transition hover:bg-blue-50 disabled:opacity-60"
            >
              {refreshing ? "Memperbarui..." : "↻ Refresh Data"}
            </button>

            <p className="text-xs text-blue-100">
              {lastUpdated
                ? `Terakhir diperbarui ${lastUpdated.toLocaleTimeString("id-ID")}`
                : "Memuat data..."}
            </p>
            <p className="text-xs text-blue-100">
              Pembaruan otomatis setiap 10 detik
            </p>
          </div>
        </section>

        {error && (
          <div className="rounded-xl border border-yellow-200 bg-yellow-50 p-4 text-sm text-yellow-800">
            {error}
          </div>
        )}

        {/* RINGKASAN */}
        <section>
          <div className="mb-4">
            <h2 className="text-lg font-bold text-gray-800">Ringkasan Pesanan</h2>
            <p className="mt-1 text-sm text-gray-500">
              Informasi aktivitas laundry kamu.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <StatCard title="Total Pesanan" value={ringkasan.totalPesanan} icon="🧺" color="bg-blue-50" />
            <StatCard title="Pesanan Aktif" value={pesananAktif.length} icon="⏳" color="bg-yellow-50" />
            <StatCard title="Pesanan Selesai" value={pesananSelesai.length} icon="✅" color="bg-green-50" />
            <StatCard title="Dibatalkan" value={pesananDibatalkan.length} icon="❌" color="bg-red-50" />
            <StatCard title="Total Pengeluaran" value={formatRupiah(ringkasan.totalPengeluaran)} icon="💰" color="bg-purple-50" />
          </div>
        </section>

        {/* PROFIL */}
        <section className="rounded-2xl border border-gray-100 bg-white p-6 shadow-sm">
          <div className="mb-5 flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-50 text-xl">
              👤
            </div>
            <div>
              <h2 className="font-bold text-gray-800">Informasi Pelanggan</h2>
              <p className="text-xs text-gray-400">Informasi akun dan alamat kamu</p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            <InfoItem label="Nama Lengkap" value={customer.nama} />
            <InfoItem label="Nomor Telepon" value={customer.noTelepon} />
            <InfoItem label="Alamat" value={customer.alamatNempel?.alamat} />
            <InfoItem label="Catatan Alamat" value={customer.alamatNempel?.catatanAlamat} />
            <InfoItem label="Total Klaim" value={`${ringkasan.totalKlaim} klaim`} />
          </div>
        </section>

        {/* PESANAN AKTIF */}
        <section className="rounded-2xl border border-gray-100 bg-white p-6 shadow-sm">
          <div className="mb-5 flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
            <div>
              <h2 className="text-lg font-bold text-gray-800">Pesanan Sedang Diproses</h2>
              <p className="mt-1 text-sm text-gray-500">
                Pantau perkembangan pesanan laundry kamu.
              </p>
            </div>
            <span className="w-fit rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700">
              {pesananAktif.length} pesanan aktif
            </span>
          </div>

          {pesananAktif.length === 0 ? (
            <EmptyState icon="🧺" message="Belum ada pesanan yang sedang diproses." />
          ) : (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {pesananAktif.map((order) => (
                <div key={order.id} className="rounded-xl border border-gray-100 p-5 transition hover:border-blue-200">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="text-xs text-gray-400">Nomor Pesanan</p>
                      <h3 className="mt-1 font-bold text-blue-700">{order.nomorPesanan}</h3>
                    </div>
                    <StatusBadge status={order.status} />
                  </div>

                  <div className="my-4 border-t border-gray-100" />

                  <div className="space-y-3">
                    <InfoItem label="Tanggal Pesanan" value={formatTanggal(order.createdAt)} />
                    <InfoItem
                      label="Estimasi Selesai"
                      value={order.estimasiSelesaiAt ? formatTanggal(order.estimasiSelesaiAt) : "Belum ditentukan"}
                    />

                    <div>
                      <p className="text-xs text-gray-400">Layanan</p>
                      <div className="mt-1 space-y-1">
                        {order.details?.length ? (
                          order.details.map((detail, index) => (
                            <p key={detail.id || index} className="text-sm font-medium text-gray-700">
                              • {detail.service?.namaLayanan || "Layanan laundry"}
                              {detail.jumlah !== undefined ? ` (${detail.jumlah})` : ""}
                            </p>
                          ))
                        ) : (
                          <p className="text-sm text-gray-500">-</p>
                        )}
                      </div>
                    </div>

                    <InfoItem label="Total Harga" value={formatRupiah(order.totalHarga)} />
                    <InfoItem label="Status Pembayaran" value={order.statusPembayaran?.replaceAll("_", " ")} />
                    <InfoItem label="Metode Pembayaran" value={order.metodePembayaran} />

                    <div className="rounded-xl bg-blue-50 p-3">
                      <p className="text-xs font-semibold text-blue-700">⏱ Estimasi Waktu</p>
                      <p className="mt-1 text-sm text-blue-800">{order.sisaWaktu || "Belum dimulai"}</p>
                    </div>

                    {order.isOverdue && (
                      <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                        ⚠️ Pesanan melewati estimasi waktu penyelesaian.
                      </div>
                    )}

                    {order.petunjukQRIS && (
                      <div className="rounded-xl border border-yellow-200 bg-yellow-50 p-3">
                        <p className="text-xs font-semibold text-yellow-800">Informasi Pembayaran</p>
                        <p className="mt-1 text-sm text-yellow-800">{order.petunjukQRIS}</p>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* PESANAN SELESAI */}
        <section className="rounded-2xl border border-gray-100 bg-white p-6 shadow-sm">
          <div className="mb-5">
            <h2 className="text-lg font-bold text-gray-800">Pesanan Selesai</h2>
            <p className="mt-1 text-sm text-gray-500">
              Daftar laundry yang sudah selesai dikerjakan oleh kasir.
            </p>
          </div>

          {pesananSelesai.length === 0 ? (
            <EmptyState icon="✅" message="Belum ada pesanan yang selesai." />
          ) : (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {pesananSelesai.map((order) => (
                <div key={order.id} className="rounded-xl border border-green-100 bg-green-50/40 p-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="text-xs text-gray-400">Nomor Pesanan</p>
                      <h3 className="mt-1 font-bold text-gray-800">{order.nomorPesanan}</h3>
                    </div>
                    <StatusBadge status={order.status} />
                  </div>

                  <div className="my-4 border-t border-green-100" />

                  <div className="grid grid-cols-2 gap-4">
                    <InfoItem label="Tanggal Pesanan" value={formatTanggal(order.createdAt)} />
                    <InfoItem label="Total Harga" value={formatRupiah(order.totalHarga)} />
                  </div>

                  <div className="mt-4 rounded-xl bg-green-100 p-3">
                    <p className="text-sm font-semibold text-green-800">
                      ✓ Pesanan telah selesai dikerjakan!
                    </p>
                    <p className="mt-1 text-xs text-green-700">
                      Silakan lakukan pengambilan pesanan sesuai informasi dari pihak laundry.
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* RIWAYAT */}
        <section className="rounded-2xl border border-gray-100 bg-white p-6 shadow-sm">
          <div className="mb-5">
            <h2 className="text-lg font-bold text-gray-800">Riwayat Pesanan</h2>
            <p className="mt-1 text-sm text-gray-500">
              Seluruh pesanan yang sudah selesai maupun dibatalkan.
            </p>
          </div>

          {riwayatPesanan.length === 0 ? (
            <EmptyState message="Belum ada riwayat pesanan." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[650px] text-left text-sm">
                <thead>
                  <tr className="border-b border-gray-100 text-xs uppercase text-gray-400">
                    <th className="px-4 py-3">No.</th>
                    <th className="px-4 py-3">Nomor Pesanan</th>
                    <th className="px-4 py-3">Tanggal</th>
                    <th className="px-4 py-3">Total Harga</th>
                    <th className="px-4 py-3">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {riwayatPesanan.map((order, index) => (
                    <tr key={order.id} className="border-b border-gray-50 last:border-0 hover:bg-gray-50">
                      <td className="px-4 py-4 text-gray-500">{index + 1}</td>
                      <td className="px-4 py-4 font-semibold text-blue-700">{order.nomorPesanan}</td>
                      <td className="px-4 py-4 text-gray-600">{formatTanggal(order.createdAt)}</td>
                      <td className="px-4 py-4 font-medium text-gray-700">{formatRupiah(order.totalHarga)}</td>
                      <td className="px-4 py-4"><StatusBadge status={order.status} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* KLAIM */}
        <section className="rounded-2xl border border-gray-100 bg-white p-6 shadow-sm">
          <div className="mb-5 flex items-center justify-between">
            <div>
              <h2 className="text-lg font-bold text-gray-800">Klaim Kehilangan / Kerusakan</h2>
              <p className="mt-1 text-sm text-gray-500">
                Informasi klaim terkait pesanan kamu.
              </p>
            </div>
            <div className="rounded-xl bg-orange-50 px-4 py-2 text-sm font-semibold text-orange-700">
              {klaimList.length} Klaim
            </div>
          </div>

          {klaimList.length === 0 ? (
            <EmptyState icon="📋" message="Belum ada klaim kehilangan atau kerusakan." />
          ) : (
            <div className="space-y-4">
              {klaimList.map((claim) => (
                <div key={claim.id} className="rounded-xl border border-gray-100 p-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="text-xs text-gray-400">Nomor Pesanan</p>
                      <p className="mt-1 font-bold text-blue-700">
                        {claim.order?.nomorPesanan || "-"}
                      </p>
                    </div>
                    <StatusBadge status={claim.status} />
                  </div>

                  <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <InfoItem label="Jenis Klaim" value={claim.jenisKlaim} />
                    <InfoItem label="Tanggal Klaim" value={formatTanggal(claim.createdAt)} />
                    <InfoItem label="Keterangan" value={claim.deskripsi || claim.keterangan} />
                    <InfoItem label="Nominal Kompensasi" value={formatRupiah(claim.nominalKompensasi)} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <footer className="pb-5 pt-2 text-center">
          <p className="text-xs text-gray-400">
            © {new Date().getFullYear()} WashFlow. Kelola laundry dengan lebih mudah.
          </p>
        </footer>
      </main>
    </div>
  );
}
