import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Min,
  ValidateNested,
} from 'class-validator';
import { Request } from 'express';
import { AuthenticatedUser, CurrentUser } from '../auth/decorators/current-user.decorator';
import { Public, RequirePermissions } from '../auth/decorators/permissions.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import { FeeCategory, InvoiceStatus, PaymentMethod } from '../generated/prisma/client';
import { FinanceService } from './finance.service';

class CreateFeeTypeDto {
  @IsString() code!: string;
  @IsString() nameAr!: string;
  @IsString() nameFr!: string;
  @IsEnum(FeeCategory) category!: FeeCategory;
  @IsNumber() @Min(0) defaultAmount!: number;
  @IsOptional() @IsBoolean() isRecurring?: boolean;
}

class InvoiceItemInput {
  @IsString() feeTypeId!: string;
  @IsString() description!: string;
  @IsInt() @Min(1) quantity!: number;
  @IsNumber() @Min(0) unitPrice!: number;
}

class CreateInvoiceDto {
  @IsString() studentId!: string;
  @IsString() academicYearId!: string;
  @IsDateString() dueDate!: string;
  @IsOptional() @IsString() notes?: string;
  @IsArray() @ValidateNested({ each: true }) @Type(() => InvoiceItemInput)
  items!: InvoiceItemInput[];
}

class RecordPaymentDto {
  @IsString() invoiceId!: string;
  @IsNumber() @Min(0.001) amount!: number;
  @IsEnum(PaymentMethod) method!: PaymentMethod;
  @IsOptional() @IsString() reference?: string;
  @IsOptional() @IsString() notes?: string;
}

class CreateDiscountDto {
  @IsString() studentId!: string;
  @IsString() academicYearId!: string;
  @IsString() name!: string;
  @IsOptional() @IsNumber() percentage?: number;
  @IsOptional() @IsNumber() fixedAmount?: number;
  @IsString() reason!: string;
}

class CreateScholarshipDto {
  @IsString() studentId!: string;
  @IsString() academicYearId!: string;
  @IsString() title!: string;
  @IsNumber() percentage!: number;
  @IsOptional() @IsString() notes?: string;
}

@ApiTags('finance')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller()
export class FinanceController {
  constructor(private readonly financeService: FinanceService) {}

  @Get('finance/fee-types')
  @RequirePermissions('finance.read')
  listFeeTypes() {
    return this.financeService.listFeeTypes();
  }

  @Post('finance/fee-types')
  @RequirePermissions('finance.manage_fees')
  createFeeType(@Body() dto: CreateFeeTypeDto) {
    return this.financeService.createFeeType(dto);
  }

  @Post('finance/discounts')
  @RequirePermissions('finance.manage_fees')
  createDiscount(@Body() dto: CreateDiscountDto, @CurrentUser() actor: AuthenticatedUser) {
    return this.financeService.createDiscount(dto, actor.id);
  }

  @Post('finance/scholarships')
  @RequirePermissions('finance.manage_fees')
  createScholarship(@Body() dto: CreateScholarshipDto, @CurrentUser() actor: AuthenticatedUser) {
    return this.financeService.createScholarship(dto, actor.id);
  }

  @Get('finance/summary')
  @RequirePermissions('finance.read')
  getSummary() {
    return this.financeService.getFinancialSummary();
  }

  @Get('invoices')
  @RequirePermissions('finance.read')
  listInvoices(
    @CurrentUser() user: AuthenticatedUser,
    @Query('studentId') studentId?: string,
    @Query('status') status?: InvoiceStatus,
  ) {
    return this.financeService.listInvoices(user, { studentId, status });
  }

  @Post('invoices')
  @RequirePermissions('finance.create_invoice')
  createInvoice(@Body() dto: CreateInvoiceDto, @CurrentUser() actor: AuthenticatedUser) {
    return this.financeService.createInvoice(dto, actor.id);
  }

  @Post('payments')
  @RequirePermissions('finance.record_payment')
  recordPayment(@Body() dto: RecordPaymentDto, @CurrentUser() actor: AuthenticatedUser) {
    return this.financeService.recordManualPayment(dto, actor.id);
  }

  @Post('invoices/:id/pay-online')
  @RequirePermissions('finance.pay_online')
  initiateOnline(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.financeService.initiateOnlinePayment(user, id);
  }

  @Get('payments/:id/receipt')
  @RequirePermissions('finance.read')
  getReceipt(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.financeService.getReceipt(user, id);
  }

  @Public()
  @Post('payments/webhook/:provider')
  @HttpCode(HttpStatus.OK)
  handleWebhook(
    @Param('provider') provider: string,
    @Req() req: Request & { rawBody?: Buffer },
    @Headers() headers: Record<string, string | string[] | undefined>,
    @Body() body: Record<string, unknown>,
  ) {
    const rawBody = req.rawBody ? req.rawBody.toString('utf8') : JSON.stringify(body);
    return this.financeService.handlePaymentWebhook(provider, rawBody, headers, body);
  }
}
