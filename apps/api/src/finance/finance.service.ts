import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { randomUUID } from 'crypto';
import { AuditService } from '../audit/audit.service';
import { AuthenticatedUser } from '../auth/decorators/current-user.decorator';
import { PolicyService } from '../auth/policy/policy.service';
import {
  FeeCategory,
  InvoiceStatus,
  PaymentMethod,
  PaymentStatus,
  RoleType,
  TransactionStatus,
} from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { KonnectTunisiaProvider } from '../payments/providers/konnect.provider';
import { PaymentProviderAdapter } from '../payments/providers/payment-provider.interface';

@Injectable()
export class FinanceService {
  private readonly paymentProvider: PaymentProviderAdapter;

  constructor(
    private readonly prisma: PrismaService,
    private readonly policyService: PolicyService,
    private readonly auditService: AuditService,
  ) {
    this.paymentProvider = new KonnectTunisiaProvider();
  }

  listFeeTypes() {
    return this.prisma.feeType.findMany({ orderBy: { category: 'asc' } });
  }

  createFeeType(dto: {
    code: string;
    nameAr: string;
    nameFr: string;
    category: FeeCategory;
    defaultAmount: number;
    isRecurring?: boolean;
  }) {
    return this.prisma.feeType.create({ data: dto });
  }

  async createDiscount(
    dto: {
      studentId: string;
      academicYearId: string;
      name: string;
      percentage?: number;
      fixedAmount?: number;
      reason: string;
    },
    actorId: string,
  ) {
    const discount = await this.prisma.discount.create({ data: dto });
    await this.auditService.log({
      actorId,
      action: 'DISCOUNT_CREATED',
      entity: 'Discount',
      entityId: discount.id,
      newValue: dto,
    });
    return discount;
  }

  async createScholarship(
    dto: {
      studentId: string;
      academicYearId: string;
      title: string;
      percentage: number;
      notes?: string;
    },
    actorId: string,
  ) {
    const scholarship = await this.prisma.scholarship.create({ data: dto });
    await this.auditService.log({
      actorId,
      action: 'SCHOLARSHIP_CREATED',
      entity: 'Scholarship',
      entityId: scholarship.id,
      newValue: dto,
    });
    return scholarship;
  }

  async listInvoices(
    user: AuthenticatedUser,
    filters: { studentId?: string; status?: InvoiceStatus },
  ) {
    const where: Record<string, unknown> = {};
    if (filters.status) where.status = filters.status;

    if (user.roles.includes(RoleType.PARENT)) {
      const childIds = await this.policyService.getLinkedStudentIdsForParent(user);
      if (filters.studentId && !childIds.includes(filters.studentId)) {
        throw new ForbiddenException('Access denied to unrelated student invoices');
      }
      where.studentId = filters.studentId ?? { in: childIds };
    } else if (user.roles.includes(RoleType.STUDENT)) {
      where.studentId = user.studentId ?? '__none__';
    } else if (filters.studentId) {
      where.studentId = filters.studentId;
    }

    return this.prisma.invoice.findMany({
      where,
      include: {
        student: { select: { id: true, studentCode: true, firstNameAr: true, lastNameAr: true, firstNameFr: true, lastNameFr: true } },
        academicYear: true,
        items: { include: { feeType: true } },
        payments: { include: { receipt: true }, orderBy: { paidAt: 'desc' } },
      },
      orderBy: { issueDate: 'desc' },
    });
  }

  async createInvoice(
    dto: {
      studentId: string;
      academicYearId: string;
      dueDate: string;
      notes?: string;
      items: Array<{ feeTypeId: string; description: string; quantity: number; unitPrice: number }>;
    },
    actorId: string,
  ) {
    if (!dto.items || dto.items.length === 0) {
      throw new BadRequestException('Invoice must contain at least one item');
    }

    const subtotal = dto.items.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0);

    const [discounts, scholarships] = await Promise.all([
      this.prisma.discount.findMany({ where: { studentId: dto.studentId, academicYearId: dto.academicYearId } }),
      this.prisma.scholarship.findMany({ where: { studentId: dto.studentId, academicYearId: dto.academicYearId } }),
    ]);

    let discountTotal = 0;
    for (const d of discounts) {
      if (d.fixedAmount) discountTotal += Number(d.fixedAmount);
      if (d.percentage) discountTotal += (subtotal * Number(d.percentage)) / 100;
    }
    for (const s of scholarships) {
      discountTotal += (subtotal * Number(s.percentage)) / 100;
    }
    discountTotal = Math.min(subtotal, Number(discountTotal.toFixed(3)));
    const totalAmount = Number((subtotal - discountTotal).toFixed(3));

    const count = await this.prisma.invoice.count();
    const invoiceNumber = `INV-${new Date().getFullYear()}-${String(count + 1).padStart(4, '0')}`;

    const invoice = await this.prisma.invoice.create({
      data: {
        invoiceNumber,
        studentId: dto.studentId,
        academicYearId: dto.academicYearId,
        dueDate: new Date(dto.dueDate),
        subtotal,
        discountTotal,
        totalAmount,
        paidAmount: 0,
        balanceDue: totalAmount,
        status: totalAmount === 0 ? InvoiceStatus.PAID : InvoiceStatus.ISSUED,
        notes: dto.notes,
        items: {
          create: dto.items.map((item) => ({
            feeTypeId: item.feeTypeId,
            description: item.description,
            quantity: item.quantity,
            unitPrice: item.unitPrice,
            lineTotal: Number((item.quantity * item.unitPrice).toFixed(3)),
          })),
        },
      },
      include: { items: true },
    });

    await this.auditService.log({
      actorId,
      action: 'INVOICE_CREATED',
      entity: 'Invoice',
      entityId: invoice.id,
      newValue: { invoiceNumber, totalAmount },
    });

    return invoice;
  }

  async recordManualPayment(
    dto: {
      invoiceId: string;
      amount: number;
      method: PaymentMethod;
      reference?: string;
      notes?: string;
    },
    actorId: string,
  ) {
    if (dto.method === PaymentMethod.ONLINE) {
      throw new BadRequestException('Online payments must be verified through the payment gateway webhook');
    }
    if (dto.amount <= 0) {
      throw new BadRequestException('Payment amount must be positive');
    }

    return this.applyPaymentTransaction({
      invoiceId: dto.invoiceId,
      amount: dto.amount,
      method: dto.method,
      reference: dto.reference,
      notes: dto.notes,
      actorId,
    });
  }

  async initiateOnlinePayment(user: AuthenticatedUser, invoiceId: string) {
    const invoice = await this.prisma.invoice.findUnique({
      where: { id: invoiceId },
      include: { student: true },
    });
    if (!invoice) throw new NotFoundException('Invoice not found');

    await this.policyService.assertCanAccessStudent(user, invoice.studentId);

    const balance = Number(invoice.balanceDue);
    if (balance <= 0 || invoice.status === InvoiceStatus.PAID) {
      throw new BadRequestException('Invoice is already paid');
    }

    const txId = randomUUID();
    const idempotencyKey = `online_${invoice.id}_${txId}`;

    const initResult = await this.paymentProvider.initiatePayment({
      transactionId: txId,
      invoiceNumber: invoice.invoiceNumber,
      amountTnd: balance,
      payerEmail: user.email,
      payerName: `${user.firstName} ${user.lastName}`,
      webhookUrl: `${process.env.APP_PUBLIC_URL ?? 'http://localhost:3000'}/api/v1/payments/webhook/konnect`,
      successUrl: `${process.env.FRONTEND_URL ?? 'http://localhost:5173'}/parent/finance?status=success`,
      failUrl: `${process.env.FRONTEND_URL ?? 'http://localhost:5173'}/parent/finance?status=failed`,
    });

    const txRecord = await this.prisma.paymentTransaction.create({
      data: {
        id: txId,
        invoiceId: invoice.id,
        provider: initResult.provider,
        providerSessionId: initResult.providerSessionId,
        idempotencyKey,
        amount: balance,
        currency: 'TND',
        status: TransactionStatus.PENDING,
      },
    });

    return {
      transactionId: txRecord.id,
      provider: initResult.provider,
      checkoutUrl: initResult.checkoutUrl,
    };
  }

  async handlePaymentWebhook(
    provider: string,
    rawBody: string,
    headers: Record<string, string | string[] | undefined>,
    parsedBody: Record<string, unknown>,
  ) {
    if (provider !== this.paymentProvider.name) {
      throw new BadRequestException(`Unsupported payment provider: ${provider}`);
    }

    const verification = this.paymentProvider.verifyWebhook(rawBody, headers, parsedBody);
    if (!verification.valid) {
      throw new UnauthorizedException('Invalid payment webhook signature');
    }

    const txRecord = await this.prisma.paymentTransaction.findUnique({
      where: { providerSessionId: verification.providerSessionId },
    });
    if (!txRecord) {
      throw new NotFoundException('Payment transaction not found');
    }

    // Prevent duplicate webhook processing!
    if (txRecord.status === TransactionStatus.SUCCEEDED || txRecord.paymentId) {
      return { processed: false, duplicate: true, message: 'Duplicate webhook safely ignored' };
    }

    if (verification.status === 'FAILED') {
      await this.prisma.paymentTransaction.update({
        where: { id: txRecord.id },
        data: { status: TransactionStatus.FAILED, webhookVerified: true, rawMetadata: verification.rawPayload as object },
      });
      return { processed: true, status: 'FAILED' };
    }

    const payment = await this.applyPaymentTransaction({
      invoiceId: txRecord.invoiceId,
      amount: Number(txRecord.amount),
      method: PaymentMethod.ONLINE,
      reference: verification.providerRef,
      notes: `Verified online payment via ${provider}`,
      actorId: null,
      transactionId: txRecord.id,
      providerRef: verification.providerRef,
      rawMetadata: verification.rawPayload,
    });

    return { processed: true, duplicate: false, paymentId: payment.payment.id, receiptNumber: payment.receipt.receiptNumber };
  }

  private async applyPaymentTransaction(params: {
    invoiceId: string;
    amount: number;
    method: PaymentMethod;
    reference?: string;
    notes?: string;
    actorId: string | null;
    transactionId?: string;
    providerRef?: string;
    rawMetadata?: Record<string, unknown>;
  }) {
    const result = await this.prisma.$transaction(async (tx) => {
      const invoice = await tx.invoice.findUnique({
        where: { id: params.invoiceId },
        include: { student: true },
      });
      if (!invoice) throw new NotFoundException('Invoice not found');

      const currentBalance = Number(invoice.balanceDue);
      if (params.amount > currentBalance + 0.001) {
        throw new BadRequestException(`Payment amount (${params.amount}) exceeds remaining balance (${currentBalance})`);
      }

      const newPaid = Number((Number(invoice.paidAmount) + params.amount).toFixed(3));
      const newBalance = Math.max(0, Number((Number(invoice.totalAmount) - newPaid).toFixed(3)));
      const newStatus = newBalance === 0 ? InvoiceStatus.PAID : InvoiceStatus.PARTIALLY_PAID;

      await tx.invoice.update({
        where: { id: invoice.id },
        data: { paidAmount: newPaid, balanceDue: newBalance, status: newStatus },
      });

      const payment = await tx.payment.create({
        data: {
          invoiceId: invoice.id,
          amount: params.amount,
          method: params.method,
          status: PaymentStatus.CONFIRMED,
          reference: params.reference,
          notes: params.notes,
          recordedById: params.actorId,
        },
      });

      const receiptCount = await tx.paymentReceipt.count();
      const receiptNumber = `REC-${new Date().getFullYear()}-${String(receiptCount + 1).padStart(4, '0')}`;
      const receipt = await tx.paymentReceipt.create({
        data: {
          paymentId: payment.id,
          receiptNumber,
          snapshot: {
            invoiceNumber: invoice.invoiceNumber,
            studentCode: invoice.student.studentCode,
            studentNameFr: `${invoice.student.firstNameFr} ${invoice.student.lastNameFr}`,
            studentNameAr: `${invoice.student.firstNameAr} ${invoice.student.lastNameAr}`,
            amount: params.amount,
            currency: 'TND',
            method: params.method,
            remainingBalance: newBalance,
          },
        },
      });

      if (params.transactionId) {
        await tx.paymentTransaction.update({
          where: { id: params.transactionId },
          data: {
            paymentId: payment.id,
            providerRef: params.providerRef,
            status: TransactionStatus.SUCCEEDED,
            webhookVerified: true,
            rawMetadata: params.rawMetadata as object | undefined,
          },
        });
      }

      return { payment, receipt, invoiceStatus: newStatus, balanceDue: newBalance };
    });

    await this.auditService.log({
      actorId: params.actorId,
      action: 'PAYMENT_RECORDED',
      entity: 'Payment',
      entityId: result.payment.id,
      newValue: {
        invoiceId: params.invoiceId,
        amount: params.amount,
        method: params.method,
        receiptNumber: result.receipt.receiptNumber,
      },
    });

    return result;
  }

  async getReceipt(user: AuthenticatedUser, paymentId: string) {
    const payment = await this.prisma.payment.findUnique({
      where: { id: paymentId },
      include: { invoice: true, receipt: true },
    });
    if (!payment || !payment.receipt) throw new NotFoundException('Payment receipt not found');

    await this.policyService.assertCanAccessStudent(user, payment.invoice.studentId);
    return payment.receipt;
  }

  async getFinancialSummary() {
    const [invoicesAgg, paymentsByMethod] = await Promise.all([
      this.prisma.invoice.aggregate({
        _sum: { totalAmount: true, paidAmount: true, balanceDue: true },
        _count: { id: true },
      }),
      this.prisma.payment.groupBy({
        by: ['method'],
        _sum: { amount: true },
        _count: { id: true },
      }),
    ]);

    return {
      totalInvoiced: Number(invoicesAgg._sum.totalAmount ?? 0),
      totalCollected: Number(invoicesAgg._sum.paidAmount ?? 0),
      totalOutstanding: Number(invoicesAgg._sum.balanceDue ?? 0),
      invoiceCount: invoicesAgg._count.id,
      paymentsByMethod,
    };
  }
}
