
"use client";

import { useEffect, useState, FormEvent, ChangeEvent } from "react";
import { useParams, useRouter } from "next/navigation";

const API_URL = "http://localhost:3000/api";

type Order = {
  id: number;
  nomorPesanan: string;
  status: string;
  statusPembayaran: string;
  metodePembayaran: string;
  subtotalLayanan: number;
  biayaPengantaran: number;
  biayaPenjemputan: number;
  totalBiayaAntarJemput: number;
  diskonKompensasi: number;
  totalHarga: number;
  nominalDibayar: number;
  qrisString?: string;
  buktiPembayaran?: string;
  catatanPembayaran?: string;
  opsiPengambilan?: string;
  details?: {
    id: number;
    jumlah: number;
    harga: number;
    subtotal: number;
    service?: {
      namaLayanan: string;
    };
  }[];
};

export default function PembayaranPage() {
  const params = useParams();
  const router = useRouter();

  const orderId = params.id;

  const [order, setOrder] = useState<Order | null>(null);
  const [nominal, setNominal] = useState("");
  const [catatan, setCatatan] = useState("");
  const [file, setFile] = useState<File | null>(null);

  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const formatRupiah = (value: number) => {
    return new Intl.NumberFormat("id-ID", {
      style: "currency",
      currency: "IDR",
      maximumFractionDigits: 0,
    }).format(value || 0);
  };

  const getToken = () => {
    if (typeof window === "undefined") return null;
    return localStorage.getItem("accessToken");
  };

  const loadOrder = async () => {
    try {
      setLoading(true);
      setError("");

      const token = getToken();

      if (!token) {
        router.push("/login-pelanggan");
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

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.message || "Gagal mengambil data pesanan"
        );
      }

      const data = result.order || result;

      setOrder(data);
      setNominal(String(data.totalHarga || 0));
    } catch (err: any) {
      setError(err.message || "Terjadi kesalahan");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (orderId) {
      loadOrder();
    }
  }, [orderId]);

  const handleFileChange = (
    e: ChangeEvent<HTMLInputElement>
  ) => {
    const selectedFile = e.target.files?.[0];

    if (!selectedFile) return;

    if (!["image/jpeg", "image/png"].includes(selectedFile.type)) {
      setError("File harus berupa JPG, JPEG, atau PNG.");
      setFile(null);
      e.target.value = "";
      return;
    }

    if (selectedFile.size > 5 * 1024 * 1024) {
      setError("Ukuran file maksimal 5 MB.");
      setFile(null);
      e.target.value = "";
      return;
    }

    setError("");
    setFile(selectedFile);
  };

  const handleUpload = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    if (!file) {
      setError("Silakan pilih bukti pembayaran terlebih dahulu.");
      return;
    }

    const nominalNumber = Number(nominal);

    if (
      !Number.isSafeInteger(nominalNumber) ||
      nominalNumber <= 0
    ) {
      setError("Masukkan nominal pembayaran yang valid.");
      return;
    }

    if (nominalNumber < (order?.totalHarga || 0)) {
      setError("Nominal pembayaran tidak boleh kurang dari total tagihan.");
      return;
    }

    try {
      setUploading(true);
      setError("");
      setSuccess("");

      const token = getToken();

      if (!token) {
        router.push("/login-pelanggan");
        return;
      }

      const formData = new FormData();

      formData.append("buktiPembayaran", file);
      formData.append("nominalDibayar", String(nominalNumber));

      if (catatan.trim()) {
        formData.append("catatanPembayaran", catatan.trim());
      }

      const response = await fetch(
        `${API_URL}/orders/${orderId}/upload-payment-proof`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
          },
          body: formData,
        }
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.message || "Gagal mengunggah bukti pembayaran"
        );
      }

      setSuccess(
        result.message ||
          "Bukti pembayaran berhasil dikirim."
      );

      await loadOrder();
    } catch (err: any) {
      setError(err.message || "Gagal mengirim pembayaran.");
    } finally {
      setUploading(false);
    }
  };

  if (loading) {
    return (
      <main className="min-h-screen flex items-center justify-center bg-[#F5F9FF]">
        <p className="text-gray-600">Memuat data pembayaran...</p>
      </main>
    );
  }

  if (!order) {
    return (
      <main className="min-h-screen bg-[#F5F9FF] p-6">
        <div className="max-w-xl mx-auto bg-white rounded-2xl p-6 shadow-sm">
          <p className="text-red-600">
            {error || "Pesanan tidak ditemukan."}
          </p>
          <button
            onClick={() => router.push("/dashboard-pelanggan")}
            className="mt-4 bg-blue-600 text-white px-5 py-2 rounded-lg"
          >
            Kembali ke Dashboard
          </button>
        </div>
      </main>
    );
  }

  const sudahLunas = order.statusPembayaran === "LUNAS";
  const menungguVerifikasi =
    order.statusPembayaran === "MENUNGGU_VERIFIKASI";

  return (
    <main className="min-h-screen bg-[#F5F9FF] px-4 py-8">
      <div className="max-w-3xl mx-auto">
        <button
          onClick={() => router.push("/dashboard-pelanggan")}
          className="mb-6 text-blue-600 hover:text-blue-800 font-medium"
        >
          ← Kembali ke Dashboard
        </button>

        <div className="mb-6">
          <h1 className="text-2xl font-bold text-gray-800">
            Pembayaran Pesanan
          </h1>
          <p className="text-gray-500 mt-1">
            Selesaikan pembayaran pesanan laundry kamu.
          </p>
        </div>

        {error && (
          <div className="mb-5 p-4 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm">
            {error}
          </div>
        )}

        {success && (
          <div className="mb-5 p-4 rounded-xl bg-green-50 border border-green-200 text-green-700 text-sm">
            {success}
          </div>
        )}

        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6 mb-5">
          <div className="flex justify-between items-start gap-3">
            <div>
              <p className="text-sm text-gray-500">
                Nomor Pesanan
              </p>
              <h2 className="text-xl font-bold text-gray-800">
                {order.nomorPesanan}
              </h2>
            </div>

            <span className="text-xs font-semibold rounded-full px-3 py-2 bg-blue-50 text-blue-700">
              {order.statusPembayaran?.replaceAll("_", " ")}
            </span>
          </div>

          <div className="border-t my-5" />

          <h3 className="font-semibold text-gray-800 mb-4">
            Rincian Pesanan
          </h3>

          <div className="space-y-3">
            {order.details?.map((detail, index) => (
              <div
                key={detail.id || index}
                className="flex justify-between gap-3 text-sm"
              >
                <div>
                  <p className="font-medium text-gray-700">
                    {detail.service?.namaLayanan || "Layanan Laundry"}
                  </p>
                  <p className="text-gray-500">
                    {detail.jumlah} × {formatRupiah(detail.harga)}
                  </p>
                </div>

                <p className="font-medium text-gray-800">
                  {formatRupiah(detail.subtotal)}
                </p>
              </div>
            ))}
          </div>

          <div className="border-t my-5" />

          <div className="space-y-3 text-sm">
            <div className="flex justify-between">
              <span className="text-gray-600">
                Subtotal layanan
              </span>
              <span className="font-medium text-gray-800">
                {formatRupiah(order.subtotalLayanan)}
              </span>
            </div>

            {order.biayaPengantaran > 0 && (
              <div className="flex justify-between">
                <span className="text-gray-600">
                  Biaya pengantaran
                </span>
                <span className="font-medium">
                  {formatRupiah(order.biayaPengantaran)}
                </span>
              </div>
            )}

            {order.biayaPenjemputan > 0 && (
              <div className="flex justify-between">
                <span className="text-gray-600">
                  Biaya penjemputan
                </span>
                <span className="font-medium">
                  {formatRupiah(order.biayaPenjemputan)}
                </span>
              </div>
            )}

            {order.diskonKompensasi > 0 && (
              <div className="flex justify-between text-green-600">
                <span>Diskon kompensasi</span>
                <span>
                  -{formatRupiah(order.diskonKompensasi)}
                </span>
              </div>
            )}
          </div>

          <div className="border-t my-5" />

          <div className="flex justify-between items-center">
            <span className="font-bold text-gray-800">
              Total Pembayaran
            </span>
            <span className="text-xl font-bold text-blue-600">
              {formatRupiah(order.totalHarga)}
            </span>
          </div>
        </div>

        {sudahLunas ? (
          <div className="bg-green-50 border border-green-200 rounded-2xl p-6">
            <h3 className="font-bold text-green-800 text-lg">
              Pembayaran Sudah Lunas
            </h3>
            <p className="text-green-700 text-sm mt-2">
              Pembayaran pesanan ini sudah dikonfirmasi. Pesanan dapat diproses oleh pihak laundry.
            </p>
            <button
              onClick={() => router.push("/dashboard-pelanggan")}
              className="mt-5 bg-green-600 hover:bg-green-700 text-white rounded-xl px-5 py-3 font-semibold"
            >
              Lihat Pesanan Saya
            </button>
          </div>
        ) : menungguVerifikasi ? (
          <div className="bg-yellow-50 border border-yellow-200 rounded-2xl p-6">
            <h3 className="font-bold text-yellow-800 text-lg">
              Menunggu Verifikasi Pembayaran
            </h3>
            <p className="text-yellow-700 text-sm mt-2">
              Bukti pembayaran sudah dikirim. Silakan tunggu admin atau kasir memeriksa pembayaran kamu.
            </p>
            <button
              onClick={() => router.push("/dashboard-pelanggan")}
              className="mt-5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl px-5 py-3 font-semibold"
            >
              Kembali ke Dashboard
            </button>
          </div>
        ) : (
          <>
            <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6 mb-5">
              <h3 className="font-bold text-gray-800 text-lg">
                Pembayaran QRIS
              </h3>

              <p className="text-sm text-gray-500 mt-2">
                Total yang harus dibayarkan:
              </p>

              <p className="text-2xl font-bold text-blue-600 mt-1">
                {formatRupiah(order.totalHarga)}
              </p>

              <div className="mt-5 rounded-xl bg-yellow-50 border border-yellow-200 p-4">
                <p className="font-semibold text-yellow-800 text-sm">
                  Informasi QRIS
                </p>
                <p className="text-yellow-700 text-sm mt-2">
                  QRIS yang saat ini dihasilkan backend masih berupa simulasi, bukan kode QRIS merchant yang valid. Jangan gunakan string di bawah ini untuk transaksi sungguhan.
                </p>
                {order.qrisString && (
                  <p className="mt-3 text-xs text-gray-500 break-all">
                    Referensi simulasi: {order.qrisString}
                  </p>
                )}
              </div>

              <p className="text-sm text-gray-600 mt-5">
                Silakan lakukan pembayaran menggunakan QRIS merchant laundry yang valid. Setelah membayar, unggah bukti transaksi di bawah ini.
              </p>
            </div>

            <form
              onSubmit={handleUpload}
              className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6"
            >
              <h3 className="font-bold text-gray-800 text-lg mb-5">
                Konfirmasi Pembayaran
              </h3>

              <div className="mb-5">
                <label className="block text-sm font-semibold text-gray-700 mb-2">
                  Nominal yang Dibayarkan
                </label>
                <input
                  type="number"
                  min={order.totalHarga}
                  value={nominal}
                  onChange={(e) => setNominal(e.target.value)}
                  required
                  className="w-full border border-gray-300 rounded-xl px-4 py-3 outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder="Masukkan nominal pembayaran"
                />
                <p className="text-xs text-gray-500 mt-2">
                  Minimal {formatRupiah(order.totalHarga)}
                </p>
              </div>

              <div className="mb-5">
                <label className="block text-sm font-semibold text-gray-700 mb-2">
                  Bukti Pembayaran
                </label>

                <input
                  type="file"
                  accept="image/png,image/jpeg"
                  onChange={handleFileChange}
                  required
                  className="w-full border border-gray-300 rounded-xl p-3 text-sm"
                />

                <p className="text-xs text-gray-500 mt-2">
                  Format JPG atau PNG. Maksimal 5 MB.
                </p>

                {file && (
                  <p className="text-sm text-green-600 mt-2">
                    File dipilih: {file.name}
                  </p>
                )}

                {file && (
                  <img
                    src={URL.createObjectURL(file)}
                    alt="Preview bukti pembayaran"
                    className="mt-4 max-h-64 rounded-xl border object-contain"
                  />
                )}
              </div>

              <div className="mb-6">
                <label className="block text-sm font-semibold text-gray-700 mb-2">
                  Catatan Pembayaran (Opsional)
                </label>
                <textarea
                  value={catatan}
                  onChange={(e) => setCatatan(e.target.value)}
                  rows={3}
                  placeholder="Tambahkan catatan jika diperlukan..."
                  className="w-full border border-gray-300 rounded-xl px-4 py-3 outline-none focus:ring-2 focus:ring-blue-500 resize-none"
                />
              </div>

              <button
                type="submit"
                disabled={uploading || !file}
                className="w-full bg-blue-600 hover:bg-blue-700 disabled:bg-blue-300 text-white font-semibold rounded-xl py-3 transition"
              >
                {uploading
                  ? "Mengirim Bukti Pembayaran..."
                  : "Kirim Bukti Pembayaran"}
              </button>
            </form>
          </>
        )}
      </div>
    </main>
  );
}
