
"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";

const API_URL = "http://localhost:3000/api";

type Tenant = {
  id: number;
  namaLaundry: string;
  alamat?: string;
};

export default function RegisterPelangganPage() {
  const router = useRouter();

  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [loadingTenants, setLoadingTenants] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const [form, setForm] = useState({
    tenantId: "",
    nama: "",
    noTelepon: "",
    email: "",
    password: "",
    alamat: "",
    catatanAlamat: "",
  });

  useEffect(() => {
    const fetchTenants = async () => {
      try {
        const response = await fetch(`${API_URL}/tenants`);
        if (!response.ok) {
          throw new Error("Gagal mengambil daftar laundry.");
        }

        const data = await response.json();
        setTenants(Array.isArray(data) ? data : []);
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : "Gagal mengambil daftar laundry."
        );
      } finally {
        setLoadingTenants(false);
      }
    };

    fetchTenants();
  }, []);

  const handleChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>
  ) => {
    setForm({
      ...form,
      [e.target.name]: e.target.value,
    });
  };

  const handleRegister = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError("");

    if (!form.tenantId) {
      setError("Silakan pilih laundry terlebih dahulu.");
      return;
    }

    if (form.password.length < 6) {
      setError("Password minimal 6 karakter.");
      return;
    }

    setLoading(true);

    try {
      // 1. Registrasi akun pelanggan
      const registerResponse = await fetch(
        `${API_URL}/auth/register-customer`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            tenantId: Number(form.tenantId),
            nama: form.nama,
            noTelepon: form.noTelepon,
            email: form.email,
            password: form.password,
            alamat: form.alamat,
            catatanAlamat: form.catatanAlamat,
          }),
        }
      );

      const registerData = await registerResponse.json();

      if (!registerResponse.ok) {
        throw new Error(
          registerData.message || "Registrasi gagal."
        );
      }

      // 2. Login otomatis setelah registrasi
      const loginResponse = await fetch(
        `${API_URL}/auth/login-customer`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            email: form.email,
            password: form.password,
          }),
        }
      );

      const loginData = await loginResponse.json();

      console.log("LOGIN RESPONSE:", loginData);

      if (!loginResponse.ok) {
        throw new Error(
          "Akun berhasil dibuat, tetapi login gagal. Silakan login manual."
        );
      }

      if (
        !loginData.accessToken ||
        !loginData.user ||
        !loginData.user.customerId
      ) {
        throw new Error(
          "Akun berhasil dibuat, tetapi data login belum lengkap."
        );
      }

      // 3. Simpan sesi pelanggan
      localStorage.setItem("accessToken", loginData.accessToken);
      localStorage.setItem("user", JSON.stringify(loginData.user));

      // 4. Masuk dashboard
      router.push("/dashboard-pelanggan");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Terjadi kesalahan saat registrasi."
      );
    } finally {
      setLoading(false);
    }
  };

  const inputClass =
    "w-full px-4 py-3 border border-gray-200 rounded-xl text-gray-900 outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500";

  return (
    <main className="min-h-screen bg-[#F5F9FF] flex items-center justify-center p-5">
      <div className="w-full max-w-lg py-8">

        {/* Logo */}
        <div className="text-center mb-7">
          <div className="inline-flex items-center justify-center w-16 h-16 bg-blue-100 rounded-2xl text-3xl mb-3">
            🧺
          </div>

          <h1 className="text-3xl font-bold text-gray-900">
            WashFlow
          </h1>

          <p className="text-gray-500 mt-2">
            Buat akun pelanggan baru
          </p>
        </div>

        {/* Form */}
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-7">
          <h2 className="text-xl font-bold text-gray-900 mb-2">
            Registrasi Pelanggan
          </h2>

          <p className="text-sm text-gray-500 mb-6">
            Lengkapi data berikut untuk mulai menggunakan layanan laundry.
          </p>

          <form onSubmit={handleRegister} className="space-y-4">

            {/* Pilih Laundry */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Pilih Laundry
              </label>

              <select
                name="tenantId"
                value={form.tenantId}
                onChange={handleChange}
                required
                disabled={loadingTenants}
                className={inputClass}
              >
                <option value="">
                  {loadingTenants
                    ? "Memuat daftar laundry..."
                    : "Pilih laundry"}
                </option>

                {tenants.map((tenant) => (
                  <option key={tenant.id} value={tenant.id}>
                    {tenant.namaLaundry}
                  </option>
                ))}
              </select>

              {!loadingTenants && tenants.length === 0 && (
                <p className="text-xs text-red-500 mt-2">
                  Belum ada laundry yang tersedia.
                </p>
              )}
            </div>

            {/* Nama */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Nama Lengkap
              </label>

              <input
                name="nama"
                value={form.nama}
                onChange={handleChange}
                placeholder="Masukkan nama lengkap"
                required
                className={inputClass}
              />
            </div>

            {/* Telepon */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Nomor Telepon
              </label>

              <input
                name="noTelepon"
                type="tel"
                value={form.noTelepon}
                onChange={handleChange}
                placeholder="Contoh: 081234567890"
                required
                className={inputClass}
              />
            </div>

            {/* Email */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Email
              </label>

              <input
                name="email"
                type="email"
                value={form.email}
                onChange={handleChange}
                placeholder="nama@email.com"
                autoComplete="email"
                required
                className={inputClass}
              />
            </div>

            {/* Password */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Password
              </label>

              <div className="relative">
                <input
                  name="password"
                  type={showPassword ? "text" : "password"}
                  value={form.password}
                  onChange={handleChange}
                  placeholder="Minimal 6 karakter"
                  autoComplete="new-password"
                  minLength={6}
                  required
                  className={`${inputClass} pr-20`}
                />

                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-4 top-1/2 -translate-y-1/2 text-sm text-blue-600"
                >
                  {showPassword ? "Sembunyikan" : "Lihat"}
                </button>
              </div>
            </div>

            {/* Alamat */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Alamat
              </label>

              <textarea
                name="alamat"
                value={form.alamat}
                onChange={handleChange}
                placeholder="Masukkan alamat lengkap"
                rows={3}
                className={inputClass}
              />
            </div>

            {/* Catatan alamat */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Catatan Alamat (Opsional)
              </label>

              <input
                name="catatanAlamat"
                value={form.catatanAlamat}
                onChange={handleChange}
                placeholder="Contoh: Rumah pagar hitam"
                className={inputClass}
              />
            </div>

            {/* Error */}
            {error && (
              <div className="bg-red-50 border border-red-200 text-red-600 text-sm rounded-xl p-3">
                {error}
              </div>
            )}

            {/* Submit */}
            <button
              type="submit"
              disabled={loading || loadingTenants || tenants.length === 0}
              className="w-full bg-blue-600 hover:bg-blue-700 disabled:bg-blue-300 text-white font-semibold py-3 rounded-xl transition-colors"
            >
              {loading ? "Memproses..." : "Daftar dan Masuk"}
            </button>
          </form>

          <div className="text-center mt-6 text-sm text-gray-500">
            Sudah punya akun?{" "}
            <Link
              href="/login-pelanggan"
              className="text-blue-600 font-semibold hover:underline"
            >
              Login di sini
            </Link>
          </div>
        </div>

        <p className="text-center text-xs text-gray-400 mt-6">
          © 2026 WashFlow. Sistem Manajemen Laundry.
        </p>
      </div>
    </main>
  );
}
