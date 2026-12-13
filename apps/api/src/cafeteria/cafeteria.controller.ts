import {
  BadRequestException,
  Body,
  Controller,
  Get,
  NotFoundException,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsArray, IsDateString, IsEnum, IsInt, IsNumber, IsOptional, IsString, Min, ValidateNested } from 'class-validator';
import { AuthenticatedUser, CurrentUser } from '../auth/decorators/current-user.decorator';
import { RequirePermissions } from '../auth/decorators/permissions.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import { PolicyService } from '../auth/policy/policy.service';
import { DayOfWeek, MealType, OrderStatus, StockMovementType } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';

class CreateMealDto {
  @IsString() nameAr!: string;
  @IsString() nameFr!: string;
  @IsEnum(MealType) mealType!: MealType;
  @IsNumber() @Min(0) price!: number;
  @IsOptional() @IsArray() @IsString({ each: true }) allergens?: string[];
}

class CreateMenuDto {
  @IsDateString() weekStart!: string;
  @IsDateString() weekEnd!: string;
  @IsString() titleAr!: string;
  @IsString() titleFr!: string;
  @IsArray() items!: Array<{ mealId: string; dayOfWeek: DayOfWeek }>;
}

class OrderItemInput {
  @IsString() mealId!: string;
  @IsInt() @Min(1) quantity!: number;
}

class CreateOrderDto {
  @IsString() studentId!: string;
  @IsDateString() serviceDate!: string;
  @IsArray() @ValidateNested({ each: true }) @Type(() => OrderItemInput)
  items!: OrderItemInput[];
}

class StockMovementDto {
  @IsEnum(StockMovementType) movementType!: StockMovementType;
  @IsNumber() quantity!: number;
  @IsOptional() @IsString() reason?: string;
}

class DietaryDto {
  @IsString() studentId!: string;
  @IsString() allergy!: string;
  @IsString() severity!: string;
  @IsOptional() @IsString() notes?: string;
}

@ApiTags('cafeteria')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('cafeteria')
export class CafeteriaController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly policyService: PolicyService,
  ) {}

  @Get('meals')
  @RequirePermissions('cafeteria.read')
  listMeals() {
    return this.prisma.meal.findMany({ where: { isActive: true }, orderBy: { mealType: 'asc' } });
  }

  @Post('meals')
  @RequirePermissions('cafeteria.manage')
  createMeal(@Body() dto: CreateMealDto) {
    return this.prisma.meal.create({ data: { ...dto, allergens: dto.allergens ?? [] } });
  }

  @Get('menus')
  @RequirePermissions('cafeteria.read')
  listMenus() {
    return this.prisma.menu.findMany({
      include: { items: { include: { meal: true } } },
      orderBy: { weekStart: 'desc' },
    });
  }

  @Post('menus')
  @RequirePermissions('cafeteria.manage')
  createMenu(@Body() dto: CreateMenuDto) {
    return this.prisma.menu.create({
      data: {
        weekStart: new Date(dto.weekStart),
        weekEnd: new Date(dto.weekEnd),
        titleAr: dto.titleAr,
        titleFr: dto.titleFr,
        items: { create: dto.items },
      },
      include: { items: { include: { meal: true } } },
    });
  }

  @Get('orders')
  @RequirePermissions('cafeteria.read')
  async listOrders(@CurrentUser() user: AuthenticatedUser, @Query('studentId') studentId?: string) {
    if (studentId) {
      await this.policyService.assertCanAccessStudent(user, studentId);
    }
    return this.prisma.cafeteriaOrder.findMany({
      where: studentId ? { studentId } : undefined,
      include: {
        student: { select: { id: true, firstNameFr: true, lastNameFr: true } },
        items: { include: { meal: true } },
      },
      orderBy: { serviceDate: 'desc' },
      take: 100,
    });
  }

  @Post('orders')
  @RequirePermissions('cafeteria.order')
  async createOrder(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateOrderDto) {
    await this.policyService.assertCanAccessStudent(user, dto.studentId);
    const mealIds = dto.items.map((i) => i.mealId);
    const meals = await this.prisma.meal.findMany({ where: { id: { in: mealIds } } });
    const mealMap = new Map(meals.map((m) => [m.id, m]));

    let total = 0;
    const orderItems = dto.items.map((item) => {
      const meal = mealMap.get(item.mealId);
      if (!meal) throw new NotFoundException(`Meal ${item.mealId} not found`);
      const price = Number(meal.price);
      total += price * item.quantity;
      return { mealId: item.mealId, quantity: item.quantity, unitPrice: price };
    });

    return this.prisma.cafeteriaOrder.create({
      data: {
        studentId: dto.studentId,
        serviceDate: new Date(dto.serviceDate),
        totalAmount: Number(total.toFixed(3)),
        items: { create: orderItems },
      },
      include: { items: { include: { meal: true } } },
    });
  }

  @Patch('orders/:id/serve')
  @RequirePermissions('cafeteria.manage')
  markServed(@Param('id') id: string) {
    return this.prisma.cafeteriaOrder.update({
      where: { id },
      data: { status: OrderStatus.SERVED, servedAt: new Date() },
    });
  }

  @Get('inventory')
  @RequirePermissions('cafeteria.manage')
  listInventory() {
    return this.prisma.cafeteriaInventory.findMany({
      include: { movements: { orderBy: { createdAt: 'desc' }, take: 5 } },
    });
  }

  @Post('inventory')
  @RequirePermissions('cafeteria.manage')
  createInventoryItem(
    @Body() dto: { itemNameAr: string; itemNameFr: string; unit: string; quantity: number; reorderLevel: number },
  ) {
    return this.prisma.cafeteriaInventory.create({ data: dto });
  }

  @Post('inventory/:id/movements')
  @RequirePermissions('cafeteria.manage')
  async recordStockMovement(
    @Param('id') inventoryId: string,
    @Body() dto: StockMovementDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const item = await tx.cafeteriaInventory.findUnique({ where: { id: inventoryId } });
      if (!item) throw new NotFoundException('Inventory item not found');

      const delta = dto.movementType === StockMovementType.IN ? dto.quantity : -dto.quantity;
      const nextQty = Number(item.quantity) + delta;
      if (nextQty < 0) throw new BadRequestException('Insufficient inventory quantity');

      await tx.cafeteriaInventory.update({ where: { id: inventoryId }, data: { quantity: nextQty } });
      return tx.cafeteriaStockMovement.create({
        data: {
          inventoryId,
          movementType: dto.movementType,
          quantity: dto.quantity,
          reason: dto.reason,
          movedById: actor.id,
        },
      });
    });
  }

  @Get('dietary/:studentId')
  async getDietary(@CurrentUser() user: AuthenticatedUser, @Param('studentId') studentId: string) {
    await this.policyService.assertCanAccessDietary(user, studentId);
    return this.prisma.dietaryRequirement.findMany({ where: { studentId } });
  }

  @Post('dietary')
  @RequirePermissions('cafeteria.manage')
  addDietary(@Body() dto: DietaryDto) {
    return this.prisma.dietaryRequirement.create({ data: dto });
  }
}
