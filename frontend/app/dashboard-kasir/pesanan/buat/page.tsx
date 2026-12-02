"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

interface Customer {
  id: number;
  nama: string;
  noTelepon: string;
}

interface Service {
  id: number;
  namaLayanan: string;
  tipe: string;
  harga: number;
  satuan: string;
  estimasiWaktu: number;
  satuanWaktu: string;
}

interface OrderDetail {
  serviceId: string;
  jumlah: number;
}

interface PaymentInstructions {
  metode: string;
  qrisString: string;
  totalHarusDibayar: number;
  subtotalLayanan: number;
  ongkirAntarJemput: number;
  jarakKm: number;
}

interface CreatedOrder {
  id: number;
  nomorPesanan: string;
  status: string;
  statusPembayaran: string;
  totalHarga: number;
}

type PickupOption =
  | "AMBIL_SENDIRI"
  | "DIANTAR"
  | "DIJEMPUT"
  | "ANTAR_JEMPUT";

type PaymentMethod = "TUNAI" | "QRIS";

const API_URL = "http://localhost:3000";
const QRIS_IMAGE_URL = process.env.NEXT_PUBLIC_QRIS_IMAGE_URL;

const formatRupiah = (value: number) =>
  `Rp ${Number(value || 0).toLocaleString("id-ID")}`;

export default function PesananPage() {
  const router = useRouter();

  const [customers, setCustomers] = useState<Customer[]>([]);
  const [services, setServices] = useState<Service[]>([]);

  const [customerId, setCustomerId] = useState("");

  const [details, setDetails] = useState<OrderDetail[]>([
    { serviceId: "", jumlah: 1 },
  ]);

  const [opsiPengambilan, setOpsiPengambilan] =
    useState<PickupOption>("AMBIL_SENDIRI");

  const [metodePembayaran, setMetodePembayaran] =
    useState<PaymentMethod>("TUNAI");

  const [alamatPengantaran, setAlamatPengantaran] = useState("");
  const [alamatLatitude, setAlamatLatitude] = useState("");
  const [alamatLongitude, setAlamatLongitude] = useState("");
  const [catatan, setCatatan] = useState("");

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [paying, setPaying] = useState(false);
  const [error, setError] = useState("");

  const [createdOrder, setCreatedOrder] =
    useState<CreatedOrder | null>(null);

  const [paymentInstructions, setPaymentInstructions] =
    useState<PaymentInstructions | null>(null);

  const [nominalDibayar, setNominalDibayar] = useState("");

  const [paymentCompleted, setPaymentCompleted] = useState(false);
  const [paymentMessage, setPaymentMessage] = useState("");
  const [kembalian, setKembalian] = useState(0);

  useEffect(() => {
    fetchData();
  }, []);

  async function fetchData() {
    try {
      const token = localStorage.getItem("accessToken");

      if (!token) {
        router.push("/login-kasir");
        return;
      }

      const [customerResponse, serviceResponse] =
        await Promise.all([
          fetch(`${API_URL}/api/customers`, {
            headers: {
              Authorization: `Bearer ${token}`,
            },
          }),

          fetch(`${API_URL}/api/services`, {
            headers: {
              Authorization: `Bearer ${token}`,
            },
          }),
        ]);

      if (!customerResponse.ok) {
        throw new Error("Gagal mengambil data pelanggan.");
      }

      if (!serviceResponse.ok) {
        throw new Error("Gagal mengambil data layanan.");
      }

      const customerData = await customerResponse.json();
      const serviceData = await serviceResponse.json();

      setCustomers(
        Array.isArray(customerData)
          ? customerData
          : customerData.data || []
      );

      setServices(
        Array.isArray(serviceData)
          ? serviceData
          : serviceData.data || []
      );
    } catch (err) {
      console.error(err);

      setError(
        err instanceof Error
          ? err.message
          : "Terjadi kesalahan saat mengambil data."
      );
    } finally {
      setLoading(false);
    }
  }

  function updateDetail(
    index: number,
    field: keyof OrderDetail,
    value: string | number
  ) {
    setDetails((current) =>
      current.map((detail, i) =>
        i === index
          ? { ...detail, [field]: value }
          : detail
      )
    );
  }

  function addDetail() {
    setDetails((current) => [
      ...current,
      { serviceId: "", jumlah: 1 },
    ]);
  }

  function removeDetail(index: number) {
    if (details.length === 1) return;

    setDetails((current) =>
      current.filter((_, i) => i !== index)
    );
  }

  function getSubtotal(detail: OrderDetail) {
    const service = services.find(
      (item) => item.id === Number(detail.serviceId)
    );

    if (!service) return 0;

    return service.harga * detail.jumlah;
  }

  const subtotalLayanan = details.reduce(
    (total, detail) => total + getSubtotal(detail),
    0
  );

  const membutuhkanAlamat =
    opsiPengambilan !== "AMBIL_SENDIRI";

  const totalTagihan =
    paymentInstructions?.totalHarusDibayar || 0;

  const nominal = Number(nominalDibayar || 0);

  const kembalianPreview =
    metodePembayaran === "TUNAI"
      ? Math.max(0, nominal - totalTagihan)
      : 0;

  function getErrorMessage(data: any, fallback: string) {
    if (Array.isArray(data?.message)) {
      return data.message.join(", ");
    }

    return data?.message || fallback;
  }

  // =====================================================
  // BUAT PESANAN
  // =====================================================
  async function handleSubmit() {
    try {
      setError("");

      const token = localStorage.getItem("accessToken");

      if (!token) {
        router.push("/login-kasir");
        return;
      }

      if (!customerId) {
        setError("Silakan pilih pelanggan terlebih dahulu.");
        return;
      }

      const validDetails = details.filter(
        (detail) => detail.serviceId
      );

      if (validDetails.length === 0) {
        setError("Silakan pilih minimal satu layanan.");
        return;
      }

      if (
        validDetails.some(
          (detail) =>
            !Number.isFinite(Number(detail.jumlah)) ||
            Number(detail.jumlah) <= 0
        )
      ) {
        setError("Jumlah layanan harus lebih dari 0.");
        return;
      }

      if (
        validDetails.some(
          (detail) =>
            !services.some(
              (service) =>
                service.id === Number(detail.serviceId)
            )
        )
      ) {
        setError("Terdapat layanan yang tidak valid.");
        return;
      }

      if (membutuhkanAlamat && !alamatPengantaran.trim()) {
        setError(
          "Alamat pelanggan wajib diisi untuk layanan antar/jemput."
        );
        return;
      }

      const hasLatitude = alamatLatitude.trim() !== "";
      const hasLongitude = alamatLongitude.trim() !== "";

      if (hasLatitude !== hasLongitude) {
        setError(
          "Isi latitude dan longitude secara lengkap, atau kosongkan keduanya."
        );
        return;
      }

      if (hasLatitude && hasLongitude) {
        const lat = Number(alamatLatitude);
        const lng = Number(alamatLongitude);

        if (
          !Number.isFinite(lat) ||
          !Number.isFinite(lng) ||
          lat < -90 ||
          lat > 90 ||
          lng < -180 ||
          lng > 180
        ) {
          setError(
            "Koordinat latitude atau longitude tidak valid."
          );
          return;
        }
      }

      setSaving(true);

      const requestBody = {
        customerId: Number(customerId),
        opsiPengambilan,

        alamatPengantaran: membutuhkanAlamat
          ? alamatPengantaran.trim()
          : undefined,

        alamatLatitude:
          membutuhkanAlamat && hasLatitude
            ? Number(alamatLatitude)
            : undefined,

        alamatLongitude:
          membutuhkanAlamat && hasLongitude
            ? Number(alamatLongitude)
            : undefined,

        catatan: catatan.trim() || undefined,

        details: validDetails.map((detail) => ({
          serviceId: Number(detail.serviceId),
          jumlah: Number(detail.jumlah),
        })),
      };

      const response = await fetch(`${API_URL}/orders`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(requestBody),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          getErrorMessage(data, "Gagal membuat pesanan.")
        );
      }

      if (!data.order?.id || !data.petunjukPembayaran) {
        throw new Error(
          "Informasi pesanan dari server tidak lengkap."
        );
      }

      setCreatedOrder(data.order);
      setPaymentInstructions(data.petunjukPembayaran);

      // QRIS dibayar sesuai total tagihan.
      // Tunai bisa diisi sesuai uang yang diterima.
      setNominalDibayar(
        String(data.petunjukPembayaran.totalHarusDibayar)
      );

      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      console.error(err);

      setError(
        err instanceof Error
          ? err.message
          : "Terjadi kesalahan saat membuat pesanan."
      );
    } finally {
      setSaving(false);
    }
  }

  // =====================================================
  // PEMBAYARAN LANGSUNG DI KASIR
  // =====================================================
  async function handlePayment() {
    try {
      setError("");

      const token = localStorage.getItem("accessToken");

      if (!token) {
        router.push("/login-kasir");
        return;
      }

      if (!createdOrder || !paymentInstructions) {
        setError("Informasi pesanan tidak ditemukan.");
        return;
      }

      const jumlahBayar =
        metodePembayaran === "QRIS"
          ? totalTagihan
          : Number(nominalDibayar);

      if (
        !Number.isSafeInteger(jumlahBayar) ||
        jumlahBayar <= 0
      ) {
        setError("Nominal pembayaran tidak valid.");
        return;
      }

      if (jumlahBayar < totalTagihan) {
        setError(
          "Nominal pembayaran tidak boleh kurang dari total tagihan."
        );
        return;
      }

      setPaying(true);

      const response = await fetch(
        `${API_URL}/orders/${createdOrder.id}/pay-cashier`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            metodePembayaran,
            nominalDibayar: jumlahBayar,
          }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          getErrorMessage(data, "Gagal mengonfirmasi pembayaran.")
        );
      }

      setKembalian(data.kembalian || 0);
      setPaymentMessage(
        data.message || "Pembayaran berhasil dikonfirmasi."
      );
      setPaymentCompleted(true);

      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      console.error(err);

      setError(
        err instanceof Error
          ? err.message
          : "Terjadi kesalahan saat melakukan pembayaran."
      );
    } finally {
      setPaying(false);
    }
  }

  // =====================================================
  // TAMPILAN SETELAH PEMBAYARAN BERHASIL
  // =====================================================
  if (paymentCompleted && createdOrder) {
    return (
      <main className="min-h-screen bg-[#F5F9FF]">
        <header className="bg-white border-b border-gray-200">
          <div className="max-w-6xl mx-auto px-6 py-4 flex items-center gap-3">
            <div className="w-11 h-11 bg-blue-100 rounded-xl flex items-center justify-center">
              <span className="text-2xl">🧺</span>
            </div>

            <div>
              <h1 className="font-bold text-gray-900 text-lg">
                WashFlow
              </h1>
              <p className="text-xs text-gray-500">
                Pembayaran Pesanan
              </p>
            </div>
          </div>
        </header>

        <div className="max-w-xl mx-auto px-6 py-16">
          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-8 text-center">
            <div className="w-20 h-20 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-5">
              <span className="text-4xl">✓</span>
            </div>

            <h2 className="text-2xl font-bold text-gray-900">
              Pembayaran Berhasil!
            </h2>

            <p className="text-gray-500 mt-3">
              {paymentMessage}
            </p>

            <div className="mt-7 rounded-xl bg-blue-50 p-5 text-left">
              <p className="text-sm text-blue-700">
                Nomor Pesanan
              </p>

              <p className="text-xl font-bold text-blue-900 mt-1">
                {createdOrder.nomorPesanan}
              </p>

              <div className="border-t border-blue-100 my-4" />

              <div className="flex justify-between gap-3">
                <span className="text-sm text-gray-600">
                  Metode Pembayaran
                </span>
                <span className="font-semibold text-gray-900">
                  {metodePembayaran}
                </span>
              </div>

              <div className="flex justify-between gap-3 mt-3">
                <span className="text-sm text-gray-600">
                  Total Tagihan
                </span>
                <span className="font-bold text-gray-900">
                  {formatRupiah(totalTagihan)}
                </span>
              </div>

              {metodePembayaran === "TUNAI" && (
                <>
                  <div className="flex justify-between gap-3 mt-3">
                    <span className="text-sm text-gray-600">
                      Uang Diterima
                    </span>
                    <span className="font-semibold text-gray-900">
                      {formatRupiah(Number(nominalDibayar))}
                    </span>
                  </div>

                  <div className="flex justify-between gap-3 mt-3">
                    <span className="text-sm text-gray-600">
                      Kembalian
                    </span>
                    <span className="font-bold text-green-700">
                      {formatRupiah(kembalian)}
                    </span>
                  </div>
                </>
              )}

              <div className="flex justify-between gap-3 mt-3">
                <span className="text-sm text-gray-600">
                  Status Pembayaran
                </span>
                <span className="font-semibold text-green-700">
                  LUNAS
                </span>
              </div>

              <div className="flex justify-between gap-3 mt-3">
                <span className="text-sm text-gray-600">
                  Status Pesanan
                </span>
                <span className="font-semibold text-blue-700">
                  DIPROSES
                </span>
              </div>
            </div>

            <p className="text-sm text-gray-500 mt-6">
              Pesanan berhasil dibuat dan pembayaran telah dikonfirmasi.
              Laundry dapat langsung diproses.
            </p>

            <button
              onClick={() =>
                router.push("/dashboard-kasir/pesanan")
              }
              className="w-full mt-7 rounded-xl bg-blue-600 px-6 py-3 font-semibold text-white hover:bg-blue-700 transition"
            >
              Kembali ke Daftar Pesanan
            </button>
          </div>
        </div>
      </main>
    );
  }

  // =====================================================
  // TAMPILAN PEMBAYARAN SETELAH PESANAN DIBUAT
  // =====================================================
  if (createdOrder && paymentInstructions) {
    return (
      <main className="min-h-screen bg-[#F5F9FF]">
        <header className="bg-white border-b border-gray-200">
          <div className="max-w-6xl mx-auto px-6 py-4 flex items-center gap-3">
            <div className="w-11 h-11 bg-blue-100 rounded-xl flex items-center justify-center">
              <span className="text-2xl">🧺</span>
            </div>

            <div>
              <h1 className="font-bold text-gray-900 text-lg">
                WashFlow
              </h1>
              <p className="text-xs text-gray-500">
                Pembayaran Pesanan
              </p>
            </div>
          </div>
        </header>

        <div className="max-w-2xl mx-auto px-6 py-10">
          <div className="text-center mb-8">
            <div className="w-16 h-16 rounded-full bg-green-100 flex items-center justify-center mx-auto mb-4">
              <span className="text-3xl">✓</span>
            </div>

            <h2 className="text-3xl font-bold text-gray-900">
              Pesanan Berhasil Dibuat
            </h2>

            <p className="text-gray-500 mt-2">
              Silakan selesaikan pembayaran di kasir.
            </p>
          </div>

          {error && (
            <div className="mb-6 rounded-xl bg-red-50 border border-red-100 p-4 text-sm text-red-600">
              {error}
            </div>
          )}

          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6">
            <div className="flex justify-between items-center gap-3">
              <div>
                <p className="text-sm text-gray-500">
                  Nomor Pesanan
                </p>
                <p className="text-xl font-bold text-gray-900 mt-1">
                  {createdOrder.nomorPesanan}
                </p>
              </div>

              <span className="rounded-full bg-yellow-50 px-3 py-1 text-xs font-semibold text-yellow-700">
                Menunggu Pembayaran
              </span>
            </div>

            <div className="border-t border-gray-100 my-5" />

            <h3 className="font-bold text-gray-900 mb-4">
              Rincian Tagihan
            </h3>

            <div className="space-y-3 text-sm">
              <div className="flex justify-between gap-3">
                <span className="text-gray-500">
                  Subtotal Layanan
                </span>
                <span className="font-medium text-gray-900">
                  {formatRupiah(paymentInstructions.subtotalLayanan)}
                </span>
              </div>

              <div className="flex justify-between gap-3">
                <span className="text-gray-500">
                  Jarak Antar-Jemput
                </span>
                <span className="font-medium text-gray-900">
                  {paymentInstructions.jarakKm} km
                </span>
              </div>

              <div className="flex justify-between gap-3">
                <span className="text-gray-500">
                  Biaya Antar-Jemput
                </span>
                <span className="font-medium text-gray-900">
                  {formatRupiah(paymentInstructions.ongkirAntarJemput)}
                </span>
              </div>

              <div className="border-t border-gray-100 pt-4 flex justify-between items-center gap-3">
                <span className="font-bold text-gray-900">
                  Total Pembayaran
                </span>
                <span className="text-xl font-bold text-blue-600">
                  {formatRupiah(totalTagihan)}
                </span>
              </div>
            </div>
          </div>

          {/* METODE PEMBAYARAN */}
          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6 mt-6">
            <h3 className="text-xl font-bold text-gray-900">
              Pembayaran {metodePembayaran}
            </h3>

            {metodePembayaran === "TUNAI" ? (
              <div className="mt-5 space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Uang Diterima dari Pelanggan
                  </label>

                  <input
                    type="number"
                    min={totalTagihan}
                    value={nominalDibayar}
                    onChange={(e) =>
                      setNominalDibayar(e.target.value)
                    }
                    placeholder="Masukkan nominal uang"
                    className="w-full rounded-xl border border-gray-300 p-3 outline-none focus:border-blue-500"
                  />
                </div>

                <div className="rounded-xl bg-blue-50 p-4">
                  <div className="flex justify-between gap-3">
                    <span className="text-sm text-blue-800">
                      Total Tagihan
                    </span>
                    <span className="font-semibold text-blue-900">
                      {formatRupiah(totalTagihan)}
                    </span>
                  </div>

                  <div className="flex justify-between gap-3 mt-3">
                    <span className="text-sm text-blue-800">
                      Uang Diterima
                    </span>
                    <span className="font-semibold text-blue-900">
                      {formatRupiah(nominal)}
                    </span>
                  </div>

                  <div className="border-t border-blue-200 my-3" />

                  <div className="flex justify-between gap-3">
                    <span className="font-bold text-blue-900">
                      Kembalian
                    </span>
                    <span className="text-xl font-bold text-blue-700">
                      {formatRupiah(kembalianPreview)}
                    </span>
                  </div>
                </div>
              </div>
            ) : (
              <div className="mt-5">
                <p className="text-sm text-gray-500 mb-4">
                  Silakan minta pelanggan memindai QRIS laundry.
                  Setelah itu, periksa transaksi masuk melalui aplikasi
                  merchant sebelum mengonfirmasi pembayaran.
                </p>

                {QRIS_IMAGE_URL ? (
                  <div className="rounded-xl border border-gray-200 p-5 text-center">
                    <img
                      src={QRIS_IMAGE_URL}
                      alt="QRIS Laundry"
                      className="w-64 h-64 object-contain mx-auto"
                    />

                    <p className="text-sm font-semibold text-gray-800 mt-3">
                      Scan QRIS untuk membayar
                    </p>

                    <p className="text-xl font-bold text-blue-600 mt-2">
                      {formatRupiah(totalTagihan)}
                    </p>
                  </div>
                ) : (
                  <div className="rounded-xl bg-yellow-50 border border-yellow-200 p-4">
                    <p className="font-semibold text-yellow-800">
                      Gambar QRIS belum dikonfigurasi
                    </p>
                    <p className="text-sm text-yellow-700 mt-2">
                      Atur NEXT_PUBLIC_QRIS_IMAGE_URL pada file .env.local
                      frontend dengan URL gambar QRIS laundry.
                    </p>
                  </div>
                )}

                <div className="rounded-xl bg-blue-50 p-4 mt-4">
                  <p className="text-sm font-semibold text-blue-900">
                    Total yang harus dibayar
                  </p>
                  <p className="text-2xl font-bold text-blue-700 mt-1">
                    {formatRupiah(totalTagihan)}
                  </p>
                </div>

                <div className="rounded-xl bg-yellow-50 border border-yellow-100 p-4 mt-4">
                  <p className="text-sm text-yellow-800">
                    <strong>Perhatian:</strong> Jangan konfirmasi hanya
                    berdasarkan screenshot pelanggan. Pastikan dana
                    benar-benar sudah masuk ke aplikasi merchant laundry.
                  </p>
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={handlePayment}
              disabled={
                paying ||
                (metodePembayaran === "TUNAI" &&
                  (!Number.isSafeInteger(nominal) ||
                    nominal < totalTagihan))
              }
              className="w-full mt-6 rounded-xl bg-blue-600 px-6 py-3 font-semibold text-white hover:bg-blue-700 transition disabled:bg-blue-300"
            >
              {paying
                ? "Memproses Pembayaran..."
                : "Konfirmasi Pembayaran"}
            </button>

            <p className="text-xs text-gray-400 text-center mt-3">
              Dengan menekan tombol ini, kasir mengonfirmasi bahwa
              pembayaran telah diterima.
            </p>
          </div>
        </div>
      </main>
    );
  }

  // =====================================================
  // FORM PEMBUATAN PESANAN
  // =====================================================
  return (
    <main className="min-h-screen bg-[#F5F9FF]">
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
                Buat Pesanan Laundry
              </p>
            </div>
          </div>

          <button
            onClick={() =>
              router.push("/dashboard-kasir/pesanan")
            }
            className="border border-gray-300 text-gray-600 hover:bg-gray-50 px-4 py-2 rounded-xl text-sm font-medium transition"
          >
            Kembali
          </button>
        </div>
      </header>

      <div className="max-w-3xl mx-auto px-6 py-10">
        <div className="text-center mb-8">
          <h2 className="text-3xl font-bold text-gray-900">
            Buat Pesanan
          </h2>

          <p className="text-gray-500 mt-2">
            Masukkan data pelanggan dan layanan laundry.
          </p>
        </div>

        {error && (
          <div className="mb-6 rounded-xl bg-red-50 border border-red-100 p-4 text-sm text-red-600">
            {error}
          </div>
        )}

        {loading ? (
          <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-8 text-center">
            <p className="text-gray-500">Memuat data...</p>
          </div>
        ) : (
          <div className="space-y-6">
            {/* DATA PELANGGAN */}
            <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6">
              <h3 className="text-xl font-bold text-gray-900 mb-5">
                Data Pelanggan
              </h3>

              <label className="block text-sm font-medium text-gray-700 mb-2">
                Pilih Pelanggan
              </label>

              <select
                value={customerId}
                onChange={(e) => setCustomerId(e.target.value)}
                className="w-full rounded-xl border border-gray-300 bg-white p-3 outline-none focus:border-blue-500"
              >
                <option value="">
                  -- Pilih Pelanggan --
                </option>

                {customers.map((customer) => (
                  <option key={customer.id} value={customer.id}>
                    {customer.nama} - {customer.noTelepon}
                  </option>
                ))}
              </select>

              {customers.length === 0 && (
                <p className="text-sm text-orange-600 mt-3">
                  Belum ada data pelanggan. Tambahkan pelanggan
                  terlebih dahulu.
                </p>
              )}
            </div>

            {/* LAYANAN */}
            <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6">
              <div className="flex items-center justify-between mb-5">
                <div>
                  <h3 className="text-xl font-bold text-gray-900">
                    Layanan Laundry
                  </h3>

                  <p className="text-sm text-gray-500 mt-1">
                    Tambahkan satu atau lebih layanan.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={addDetail}
                  className="rounded-xl bg-blue-50 px-4 py-2 text-sm font-semibold text-blue-600 hover:bg-blue-100 transition"
                >
                  + Tambah Layanan
                </button>
              </div>

              {services.length === 0 && (
                <p className="text-sm text-orange-600 mb-4">
                  Belum ada layanan yang tersedia.
                </p>
              )}

              <div className="space-y-4">
                {details.map((detail, index) => {
                  const selectedService = services.find(
                    (service) =>
                      service.id === Number(detail.serviceId)
                  );

                  const subtotal = getSubtotal(detail);

                  return (
                    <div
                      key={index}
                      className="rounded-xl border border-gray-200 p-4"
                    >
                      <div className="flex items-center justify-between mb-4">
                        <p className="font-semibold text-gray-800">
                          Layanan {index + 1}
                        </p>

                        {details.length > 1 && (
                          <button
                            type="button"
                            onClick={() => removeDetail(index)}
                            className="text-sm font-medium text-red-500 hover:text-red-700"
                          >
                            Hapus
                          </button>
                        )}
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        <div className="md:col-span-2">
                          <label className="block text-sm font-medium text-gray-700 mb-2">
                            Pilih Layanan
                          </label>

                          <select
                            value={detail.serviceId}
                            onChange={(e) =>
                              updateDetail(
                                index,
                                "serviceId",
                                e.target.value
                              )
                            }
                            className="w-full rounded-xl border border-gray-300 bg-white p-3 outline-none focus:border-blue-500"
                          >
                            <option value="">
                              -- Pilih Layanan --
                            </option>

                            {services.map((service) => (
                              <option
                                key={service.id}
                                value={service.id}
                              >
                                {service.namaLayanan} - {service.tipe} -{" "}
                                {formatRupiah(service.harga)} / {service.satuan}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label className="block text-sm font-medium text-gray-700 mb-2">
                            Jumlah
                          </label>

                          <input
                            type="number"
                            min="1"
                            value={detail.jumlah}
                            onChange={(e) =>
                              updateDetail(
                                index,
                                "jumlah",
                                Number(e.target.value)
                              )
                            }
                            className="w-full rounded-xl border border-gray-300 p-3 outline-none focus:border-blue-500"
                          />
                        </div>
                      </div>

                      {selectedService && (
                        <div className="mt-4 rounded-xl bg-blue-50 p-4">
                          <div className="flex flex-wrap items-center justify-between gap-3">
                            <div>
                              <p className="font-semibold text-blue-900">
                                {selectedService.namaLayanan}
                              </p>

                              <p className="text-sm text-blue-700 mt-1">
                                Tipe: {selectedService.tipe} • Estimasi:{" "}
                                {selectedService.estimasiWaktu}{" "}
                                {selectedService.satuanWaktu}
                              </p>
                            </div>

                            <div className="text-right">
                              <p className="text-sm text-blue-700">
                                Subtotal
                              </p>

                              <p className="font-bold text-blue-900">
                                {formatRupiah(subtotal)}
                              </p>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              <div className="mt-5 pt-4 border-t border-gray-100 flex justify-between gap-3">
                <span className="text-gray-600">
                  Perkiraan subtotal layanan
                </span>
                <span className="font-bold text-gray-900">
                  {formatRupiah(subtotalLayanan)}
                </span>
              </div>
            </div>

            {/* PENGAMBILAN */}
            <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6">
              <h3 className="text-xl font-bold text-gray-900 mb-2">
                Pengambilan Laundry
              </h3>

              <p className="text-sm text-gray-500 mb-5">
                Pilih cara pengambilan atau pengiriman laundry.
              </p>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {[
                  {
                    value: "AMBIL_SENDIRI",
                    title: "Ambil Sendiri",
                    description: "Pelanggan mengambil laundry di toko.",
                    icon: "🏪",
                  },
                  {
                    value: "DIANTAR",
                    title: "Diantar",
                    description: "Laundry diantar ke alamat pelanggan.",
                    icon: "🛵",
                  },
                  {
                    value: "DIJEMPUT",
                    title: "Dijemput",
                    description: "Laundry dijemput dari alamat pelanggan.",
                    icon: "📦",
                  },
                  {
                    value: "ANTAR_JEMPUT",
                    title: "Antar Jemput",
                    description: "Laundry dijemput dan diantar kembali.",
                    icon: "🚚",
                  },
                ].map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() =>
                      setOpsiPengambilan(option.value as PickupOption)
                    }
                    className={`rounded-xl border p-4 text-left transition ${
                      opsiPengambilan === option.value
                        ? "border-blue-500 bg-blue-50"
                        : "border-gray-200 hover:bg-gray-50"
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <span className="text-2xl">
                        {option.icon}
                      </span>

                      <div>
                        <p className="font-semibold text-gray-900">
                          {option.title}
                        </p>

                        <p className="text-sm text-gray-500 mt-1">
                          {option.description}
                        </p>
                      </div>
                    </div>
                  </button>
                ))}
              </div>

              {membutuhkanAlamat && (
                <div className="mt-6 space-y-4 border-t border-gray-100 pt-5">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Alamat Pelanggan *
                    </label>

                    <textarea
                      value={alamatPengantaran}
                      onChange={(e) =>
                        setAlamatPengantaran(e.target.value)
                      }
                      rows={3}
                      placeholder="Masukkan alamat lengkap pelanggan..."
                      className="w-full rounded-xl border border-gray-300 p-3 outline-none focus:border-blue-500 resize-none"
                    />
                  </div>

                  <div>
                    <h4 className="font-semibold text-gray-800">
                      Koordinat Lokasi (Opsional)
                    </h4>

                    <p className="text-xs text-gray-500 mt-1 mb-3">
                      Masukkan koordinat latitude dan longitude agar
                      perhitungan jarak lebih akurat. Jika tidak diisi,
                      backend dapat menggunakan alamat atau estimasi jarak.
                    </p>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-2">
                          Latitude
                        </label>

                        <input
                          type="number"
                          step="any"
                          value={alamatLatitude}
                          onChange={(e) =>
                            setAlamatLatitude(e.target.value)
                          }
                          placeholder="Contoh: -8.650000"
                          className="w-full rounded-xl border border-gray-300 p-3 outline-none focus:border-blue-500"
                        />
                      </div>

                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-2">
                          Longitude
                        </label>

                        <input
                          type="number"
                          step="any"
                          value={alamatLongitude}
                          onChange={(e) =>
                            setAlamatLongitude(e.target.value)
                          }
                          placeholder="Contoh: 115.216000"
                          className="w-full rounded-xl border border-gray-300 p-3 outline-none focus:border-blue-500"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="rounded-xl bg-yellow-50 border border-yellow-100 p-4">
                    <p className="text-sm text-yellow-800">
                      <strong>Informasi biaya:</strong> Ongkir akan
                      dihitung otomatis oleh backend berdasarkan jarak
                      dan tarif laundry. Total final ditampilkan setelah
                      pesanan berhasil dibuat.
                    </p>
                  </div>
                </div>
              )}
            </div>

            {/* METODE PEMBAYARAN */}
            <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6">
              <h3 className="text-xl font-bold text-gray-900 mb-2">
                Metode Pembayaran
              </h3>

              <p className="text-sm text-gray-500 mb-5">
                Pilih metode pembayaran yang digunakan pelanggan.
              </p>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <button
                  type="button"
                  onClick={() => setMetodePembayaran("TUNAI")}
                  className={`rounded-xl border-2 p-5 text-left transition ${
                    metodePembayaran === "TUNAI"
                      ? "border-blue-500 bg-blue-50"
                      : "border-gray-200 hover:bg-gray-50"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-3xl">💵</span>

                    {metodePembayaran === "TUNAI" && (
                      <span className="text-blue-600 font-bold">
                        ✓ Dipilih
                      </span>
                    )}
                  </div>

                  <p className="font-bold text-gray-900 mt-3">
                    Tunai
                  </p>

                  <p className="text-sm text-gray-500 mt-1">
                    Pelanggan membayar menggunakan uang tunai.
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setMetodePembayaran("QRIS")}
                  className={`rounded-xl border-2 p-5 text-left transition ${
                    metodePembayaran === "QRIS"
                      ? "border-blue-500 bg-blue-50"
                      : "border-gray-200 hover:bg-gray-50"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-3xl">📱</span>

                    {metodePembayaran === "QRIS" && (
                      <span className="text-blue-600 font-bold">
                        ✓ Dipilih
                      </span>
                    )}
                  </div>

                  <p className="font-bold text-gray-900 mt-3">
                    QRIS
                  </p>

                  <p className="text-sm text-gray-500 mt-1">
                    Pelanggan scan QRIS dan kasir mengecek transaksi.
                  </p>
                </button>
              </div>
            </div>

            {/* CATATAN */}
            <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6">
              <h3 className="text-xl font-bold text-gray-900 mb-5">
                Catatan Pesanan
              </h3>

              <textarea
                value={catatan}
                onChange={(e) => setCatatan(e.target.value)}
                rows={4}
                placeholder="Contoh: Jangan gunakan pewangi..."
                className="w-full rounded-xl border border-gray-300 p-3 outline-none focus:border-blue-500 resize-none"
              />
            </div>

            {/* TOTAL DAN SUBMIT */}
            <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6">
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-5">
                <div>
                  <p className="text-sm text-gray-500">
                    Perkiraan Subtotal Layanan
                  </p>

                  <p className="text-3xl font-bold text-gray-900 mt-1">
                    {formatRupiah(subtotalLayanan)}
                  </p>

                  <p className="text-xs text-gray-500 mt-2">
                    Belum termasuk ongkir. Total final dihitung backend.
                  </p>

                  <p className="text-sm font-semibold text-blue-600 mt-3">
                    Pembayaran: {metodePembayaran}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleSubmit}
                  disabled={
                    saving ||
                    customers.length === 0 ||
                    services.length === 0
                  }
                  className="w-full sm:w-auto rounded-xl bg-blue-600 px-7 py-3 font-semibold text-white hover:bg-blue-700 transition disabled:bg-blue-300"
                >
                  {saving ? "Menyimpan..." : "Buat Pesanan"}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}