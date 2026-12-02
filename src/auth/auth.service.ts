
import {
  Injectable,
  UnauthorizedException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
  ) {}

  // =========================
  // LOGIN MANAGER
  // =========================
  async login(email: string, password: string) {
    const user = await this.prisma.user.findUnique({
      where: { email },
    });

    if (!user) {
      throw new UnauthorizedException(
        'Email atau password salah',
      );
    }

    const passwordValid = await bcrypt.compare(
      password,
      user.password,
    );

    if (!passwordValid) {
      throw new UnauthorizedException(
        'Email atau password salah',
      );
    }

    const payload = {
      sub: user.id,
      tenantId: user.tenantId,
      role: user.role,
      email: user.email,
    };

    const accessToken =
      await this.jwtService.signAsync(payload);

    return {
      message: 'Login berhasil',
      accessToken,
      user: {
        id: user.id,
        tenantId: user.tenantId,
        nama: user.nama,
        email: user.email,
        role: user.role,
      },
    };
  }

  // =========================
  // LOGIN KASIR
  // =========================
  async loginCashier(
    kodeKasir: string,
    password: string,
  ) {
    const user = await this.prisma.user.findUnique({
      where: {
        kodeKasir,
      },
    });

    if (!user || user.role !== 'STAFF') {
      throw new UnauthorizedException(
        'Kode kasir atau password salah',
      );
    }

    const passwordValid = await bcrypt.compare(
      password,
      user.password,
    );

    if (!passwordValid) {
      throw new UnauthorizedException(
        'Kode kasir atau password salah',
      );
    }

    const payload = {
      sub: user.id,
      tenantId: user.tenantId,
      role: user.role,
      kodeKasir: user.kodeKasir,
    };

    const accessToken =
      await this.jwtService.signAsync(payload);

    return {
      message: 'Login kasir berhasil',
      accessToken,
      user: {
        id: user.id,
        tenantId: user.tenantId,
        nama: user.nama,
        role: user.role,
        kodeKasir: user.kodeKasir,
      },
    };
  }

  // =========================
  // REGISTER LAUNDRY + MANAGER
  // =========================
  async register(data: {
    namaLaundry: string;
    alamat?: string;
    noTelepon?: string;
    namaAdmin: string;
    email: string;
    password: string;
  }) {
    const existingUser =
      await this.prisma.user.findUnique({
        where: {
          email: data.email,
        },
      });

    if (existingUser) {
      throw new UnauthorizedException(
        'Email sudah terdaftar',
      );
    }

    const hashedPassword = await bcrypt.hash(
      data.password,
      10,
    );

    const result = await this.prisma.$transaction(
      async (tx) => {
        const tenant = await tx.tenant.create({
          data: {
            namaLaundry: data.namaLaundry,
            alamat: data.alamat,
            noTelepon: data.noTelepon,
            email: data.email,
          },
        });

        const user = await tx.user.create({
          data: {
            tenantId: tenant.id,
            nama: data.namaAdmin,
            email: data.email,
            password: hashedPassword,
            role: 'ADMIN',
          },
        });

        return {
          tenant,
          user,
        };
      },
    );

    return {
      message: 'Pendaftaran laundry berhasil',
      tenant: {
        id: result.tenant.id,
        namaLaundry: result.tenant.namaLaundry,
      },
      user: {
        id: result.user.id,
        nama: result.user.nama,
        email: result.user.email,
        role: result.user.role,
      },
    };
  }

  // =========================
  // REGISTER PELANGGAN
  // =========================
  async registerCustomer(data: {
    tenantId: number;
    nama: string;
    noTelepon: string;
    email: string;
    password: string;
    alamat?: string;
    catatanAlamat?: string;
  }) {
    const tenantId = Number(data.tenantId);
    const email = data.email.trim().toLowerCase();

    // Periksa laundry yang dipilih
    const tenant = await this.prisma.tenant.findUnique({
      where: {
        id: tenantId,
      },
    });

    if (!tenant) {
      throw new NotFoundException(
        'Laundry yang dipilih tidak ditemukan',
      );
    }

    // Email harus unik karena User.email bersifat unique
    const existingUser =
      await this.prisma.user.findUnique({
        where: {
          email,
        },
      });

    if (existingUser) {
      throw new ConflictException(
        'Email sudah terdaftar. Silakan gunakan email lain.',
      );
    }

    const hashedPassword = await bcrypt.hash(
      data.password,
      10,
    );

    // Buat akun dan profil pelanggan sekaligus
    const result = await this.prisma.$transaction(
      async (tx) => {
        const user = await tx.user.create({
          data: {
            tenantId,
            nama: data.nama.trim(),
            email,
            password: hashedPassword,
            role: 'CUSTOMER',
          },
        });

        const customer = await tx.customer.create({
          data: {
            tenantId,
            userId: user.id,
            nama: data.nama.trim(),
            noTelepon: data.noTelepon.trim(),
            alamat: data.alamat?.trim() || null,
            catatanAlamat:
              data.catatanAlamat?.trim() || null,
          },
        });

        return {
          user,
          customer,
        };
      },
    );

    return {
      message: 'Registrasi pelanggan berhasil',
      user: {
        id: result.user.id,
        nama: result.user.nama,
        email: result.user.email,
        role: result.user.role,
        tenantId: result.user.tenantId,
      },
      customer: {
        id: result.customer.id,
        nama: result.customer.nama,
        noTelepon: result.customer.noTelepon,
        alamat: result.customer.alamat,
      },
    };
  }

  // =========================
  // LOGIN PELANGGAN
  // =========================
  async loginCustomer(
    email: string,
    password: string,
  ) {
    const normalizedEmail = email.trim().toLowerCase();

    const user = await this.prisma.user.findUnique({
      where: {
        email: normalizedEmail,
      },
      include: {
        customer: true,
      },
    });

    if (
      !user ||
      user.role !== 'CUSTOMER' ||
      !user.customer
    ) {
      throw new UnauthorizedException(
        'Email atau password salah',
      );
    }

    const passwordValid = await bcrypt.compare(
      password,
      user.password,
    );

    if (!passwordValid) {
      throw new UnauthorizedException(
        'Email atau password salah',
      );
    }

    const payload = {
      sub: user.id,
      customerId: user.customer.id,
      tenantId: user.tenantId,
      role: 'CUSTOMER',
      email: user.email,
    };

    const accessToken =
      await this.jwtService.signAsync(payload);

    return {
      message: 'Login pelanggan berhasil',
      accessToken,
      user: {
        id: user.id,
        customerId: user.customer.id,
        tenantId: user.tenantId,
        nama: user.nama,
        email: user.email,
        role: user.role,
      },
    };
  }
}
