import { Body, Controller, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { IsDateString, IsEnum, IsInt, IsNumber, IsOptional, IsString } from 'class-validator';
import { AuthenticatedUser, CurrentUser } from '../auth/decorators/current-user.decorator';
import { RequirePermissions } from '../auth/decorators/permissions.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import { BoardingStatus, TripDirection, TripStatus, VehicleStatus } from '../generated/prisma/client';
import { TransportService } from './transport.service';

class CreateVehicleDto {
  @IsString() plateNumber!: string;
  @IsString() model!: string;
  @IsInt() capacity!: number;
  @IsOptional() @IsString() gpsDeviceId?: string;
}

class CreateRouteDto {
  @IsString() code!: string;
  @IsString() nameAr!: string;
  @IsString() nameFr!: string;
  @IsOptional() @IsString() vehicleId?: string;
  @IsOptional() @IsString() driverId?: string;
}

class CreateStopDto {
  @IsString() nameAr!: string;
  @IsString() nameFr!: string;
  @IsInt() orderIndex!: number;
  @IsString() pickupTime!: string;
  @IsOptional() @IsString() dropoffTime?: string;
  @IsOptional() @IsNumber() latitude?: number;
  @IsOptional() @IsNumber() longitude?: number;
}

class SubscribeTransportDto {
  @IsString() studentId!: string;
  @IsString() routeId!: string;
  @IsString() stopId!: string;
  @IsString() academicYearId!: string;
}

class CreateTripDto {
  @IsString() routeId!: string;
  @IsString() vehicleId!: string;
  @IsString() driverId!: string;
  @IsDateString() tripDate!: string;
  @IsEnum(TripDirection) direction!: TripDirection;
}

class UpdateTripStatusDto {
  @IsEnum(TripStatus) status!: TripStatus;
}

class BoardingDto {
  @IsString() studentId!: string;
  @IsEnum(BoardingStatus) status!: BoardingStatus;
}

class GpsPingDto {
  @IsNumber() latitude!: number;
  @IsNumber() longitude!: number;
  @IsOptional() @IsNumber() speedKmh?: number;
  @IsString() source!: string;
}

class MaintenanceDto {
  @IsString() title!: string;
  @IsOptional() @IsString() description?: string;
  @IsOptional() @IsNumber() cost?: number;
  @IsDateString() serviceDate!: string;
}

@ApiTags('transport')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('transport')
export class TransportController {
  constructor(private readonly transportService: TransportService) {}

  @Get('vehicles')
  @RequirePermissions('transport.read')
  listVehicles() {
    return this.transportService.listVehicles();
  }

  @Post('vehicles')
  @RequirePermissions('transport.manage')
  createVehicle(@Body() dto: CreateVehicleDto) {
    return this.transportService.createVehicle(dto);
  }

  @Patch('vehicles/:id/status')
  @RequirePermissions('transport.manage')
  updateVehicleStatus(@Param('id') id: string, @Body('status') status: VehicleStatus) {
    return this.transportService.updateVehicleStatus(id, status);
  }

  @Post('vehicles/:id/maintenance')
  @RequirePermissions('transport.manage')
  addMaintenance(@Param('id') vehicleId: string, @Body() dto: MaintenanceDto) {
    return this.transportService.addMaintenance({ vehicleId, ...dto });
  }

  @Get('drivers')
  @RequirePermissions('transport.read')
  listDrivers() {
    return this.transportService.listDrivers();
  }

  @Get('routes')
  @RequirePermissions('transport.read')
  listRoutes(@CurrentUser() user: AuthenticatedUser) {
    return this.transportService.listRoutes(user);
  }

  @Post('routes')
  @RequirePermissions('transport.manage')
  createRoute(@Body() dto: CreateRouteDto) {
    return this.transportService.createRoute(dto);
  }

  @Post('routes/:routeId/stops')
  @RequirePermissions('transport.manage')
  addStop(@Param('routeId') routeId: string, @Body() dto: CreateStopDto) {
    return this.transportService.addStop({ routeId, ...dto });
  }

  @Post('subscriptions')
  @RequirePermissions('transport.manage')
  subscribeStudent(@Body() dto: SubscribeTransportDto) {
    return this.transportService.subscribeStudent(dto);
  }

  @Get('trips')
  @RequirePermissions('transport.read')
  listTrips(@CurrentUser() user: AuthenticatedUser, @Query('date') date?: string) {
    return this.transportService.listTrips(user, date);
  }

  @Post('trips')
  @RequirePermissions('transport.manage')
  createTrip(@Body() dto: CreateTripDto) {
    return this.transportService.createTrip(dto);
  }

  @Patch('trips/:id/status')
  @RequirePermissions('transport.trip_update')
  updateTripStatus(
    @Param('id') id: string,
    @Body() dto: UpdateTripStatusDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.transportService.updateTripStatus(id, dto.status, actor.id);
  }

  @Post('trips/:id/boarding')
  @RequirePermissions('transport.trip_update')
  markBoarding(@Param('id') tripId: string, @Body() dto: BoardingDto) {
    return this.transportService.markBoarding(tripId, dto.studentId, dto.status);
  }

  @Post('trips/:id/gps')
  @RequirePermissions('transport.trip_update')
  recordGps(@Param('id') tripId: string, @Body() dto: GpsPingDto) {
    return this.transportService.recordGpsPosition({ tripId, ...dto });
  }

  @Get('trips/:id/tracking')
  @RequirePermissions('transport.track')
  getTracking(@CurrentUser() user: AuthenticatedUser, @Param('id') tripId: string) {
    return this.transportService.getTripLiveTracking(user, tripId);
  }
}
