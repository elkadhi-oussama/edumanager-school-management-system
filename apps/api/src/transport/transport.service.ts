import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AuditService } from '../audit/audit.service';
import { AuthenticatedUser } from '../auth/decorators/current-user.decorator';
import { PolicyService } from '../auth/policy/policy.service';
import {
  BoardingStatus,
  RoleType,
  TripDirection,
  TripStatus,
  VehicleStatus,
} from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class TransportService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly policyService: PolicyService,
    private readonly auditService: AuditService,
  ) {}

  listVehicles() {
    return this.prisma.vehicle.findMany({
      include: { maintenance: { orderBy: { serviceDate: 'desc' }, take: 5 }, routes: true },
      orderBy: { plateNumber: 'asc' },
    });
  }

  createVehicle(dto: { plateNumber: string; model: string; capacity: number; gpsDeviceId?: string }) {
    return this.prisma.vehicle.create({ data: dto });
  }

  addMaintenance(dto: { vehicleId: string; title: string; description?: string; cost?: number; serviceDate: string }) {
    return this.prisma.vehicleMaintenance.create({
      data: {
        vehicleId: dto.vehicleId,
        title: dto.title,
        description: dto.description,
        cost: dto.cost,
        serviceDate: new Date(dto.serviceDate),
      },
    });
  }

  updateVehicleStatus(id: string, status: VehicleStatus) {
    return this.prisma.vehicle.update({ where: { id }, data: { status } });
  }

  listDrivers() {
    return this.prisma.driver.findMany({
      include: { staff: { select: { id: true, firstNameAr: true, lastNameAr: true, firstNameFr: true, lastNameFr: true, phone: true } } },
    });
  }

  async listRoutes(user: AuthenticatedUser) {
    if (user.roles.includes(RoleType.PARENT)) {
      const childIds = await this.policyService.getLinkedStudentIdsForParent(user);
      return this.prisma.transportRoute.findMany({
        where: { studentTransports: { some: { studentId: { in: childIds }, isActive: true } } },
        include: {
          vehicle: true,
          driver: { include: { staff: true } },
          stops: { orderBy: { orderIndex: 'asc' } },
          studentTransports: { where: { studentId: { in: childIds } }, include: { stop: true, student: true } },
        },
      });
    }

    return this.prisma.transportRoute.findMany({
      include: {
        vehicle: true,
        driver: { include: { staff: true } },
        stops: { orderBy: { orderIndex: 'asc' } },
        _count: { select: { studentTransports: true } },
      },
      orderBy: { code: 'asc' },
    });
  }

  createRoute(dto: { code: string; nameAr: string; nameFr: string; vehicleId?: string; driverId?: string }) {
    return this.prisma.transportRoute.create({ data: dto });
  }

  addStop(dto: {
    routeId: string;
    nameAr: string;
    nameFr: string;
    orderIndex: number;
    pickupTime: string;
    dropoffTime?: string;
    latitude?: number;
    longitude?: number;
  }) {
    return this.prisma.routeStop.create({ data: dto });
  }

  subscribeStudent(dto: { studentId: string; routeId: string; stopId: string; academicYearId: string }) {
    return this.prisma.studentTransport.upsert({
      where: { studentId_academicYearId: { studentId: dto.studentId, academicYearId: dto.academicYearId } },
      update: { routeId: dto.routeId, stopId: dto.stopId, isActive: true },
      create: dto,
    });
  }

  listTrips(user: AuthenticatedUser, date?: string) {
    const where: Record<string, unknown> = {};
    if (date) where.tripDate = new Date(date);

    return this.prisma.transportTrip.findMany({
      where,
      include: {
        route: { include: { stops: { orderBy: { orderIndex: 'asc' } } } },
        vehicle: true,
        driver: { include: { staff: true } },
        attendances: { include: { student: { select: { id: true, firstNameFr: true, lastNameFr: true } } } },
      },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
  }

  async createTrip(dto: { routeId: string; vehicleId: string; driverId: string; tripDate: string; direction: TripDirection }) {
    const route = await this.prisma.transportRoute.findUnique({
      where: { id: dto.routeId },
      include: { stops: true },
    });
    if (!route) throw new NotFoundException('Route not found');

    return this.prisma.transportTrip.create({
      data: {
        routeId: dto.routeId,
        vehicleId: dto.vehicleId,
        driverId: dto.driverId,
        tripDate: new Date(dto.tripDate),
        direction: dto.direction,
        tripStops: { create: route.stops.map((s) => ({ stopId: s.id })) },
      },
      include: { tripStops: true },
    });
  }

  async updateTripStatus(tripId: string, status: TripStatus, actorId: string) {
    const existing = await this.prisma.transportTrip.findUnique({ where: { id: tripId } });
    if (!existing) throw new NotFoundException('Trip not found');

    const updated = await this.prisma.transportTrip.update({
      where: { id: tripId },
      data: {
        status,
        startedAt: status === TripStatus.IN_PROGRESS && !existing.startedAt ? new Date() : existing.startedAt,
        endedAt: status === TripStatus.COMPLETED ? new Date() : existing.endedAt,
      },
    });

    await this.auditService.log({
      actorId,
      action: 'TRIP_STATUS_UPDATED',
      entity: 'TransportTrip',
      entityId: tripId,
      oldValue: { status: existing.status },
      newValue: { status },
    });
    return updated;
  }

  markBoarding(tripId: string, studentId: string, status: BoardingStatus) {
    return this.prisma.tripAttendance.upsert({
      where: { tripId_studentId: { tripId, studentId } },
      update: { status, markedAt: new Date() },
      create: { tripId, studentId, status },
    });
  }

  async recordGpsPosition(dto: {
    tripId: string;
    latitude: number;
    longitude: number;
    speedKmh?: number;
    source: string;
  }) {
    const trip = await this.prisma.transportTrip.findUnique({ where: { id: dto.tripId } });
    if (!trip) throw new NotFoundException('Trip not found');

    // Security requirement: track vehicles ONLY during authorized IN_PROGRESS school trips
    if (trip.status !== TripStatus.IN_PROGRESS) {
      throw new BadRequestException('GPS tracking is only permitted while a school trip is IN_PROGRESS');
    }

    return this.prisma.vehicleLocation.create({
      data: {
        vehicleId: trip.vehicleId,
        tripId: trip.id,
        latitude: dto.latitude,
        longitude: dto.longitude,
        speedKmh: dto.speedKmh,
        source: dto.source,
      },
    });
  }

  async getTripLiveTracking(user: AuthenticatedUser, tripId: string) {
    const trip = await this.prisma.transportTrip.findUnique({
      where: { id: tripId },
      include: { route: true, vehicle: true },
    });
    if (!trip) throw new NotFoundException('Trip not found');

    if (user.roles.includes(RoleType.PARENT)) {
      const childIds = await this.policyService.getLinkedStudentIdsForParent(user);
      const sub = await this.prisma.studentTransport.findFirst({
        where: { routeId: trip.routeId, studentId: { in: childIds }, isActive: true },
      });
      if (!sub) {
        throw new ForbiddenException('Parents may only track buses assigned to their children');
      }
    }

    const gpsConfigured = (process.env.GPS_PROVIDER ?? 'unconfigured') !== 'unconfigured';
    const lastLocation = await this.prisma.vehicleLocation.findFirst({
      where: { tripId: trip.id },
      orderBy: { recordedAt: 'desc' },
    });

    if (!lastLocation) {
      return {
        tripId: trip.id,
        status: trip.status,
        vehicle: trip.vehicle,
        liveTrackingAvailable: false,
        gpsProviderConfigured: gpsConfigured,
        message: gpsConfigured
          ? 'No GPS update received yet for this trip'
          : 'Live GPS tracking is unavailable: GPS hardware/provider is not configured',
        lastKnownLocation: null,
      };
    }

    return {
      tripId: trip.id,
      status: trip.status,
      vehicle: trip.vehicle,
      liveTrackingAvailable: true,
      gpsProviderConfigured: gpsConfigured,
      lastKnownLocation: lastLocation,
    };
  }
}
