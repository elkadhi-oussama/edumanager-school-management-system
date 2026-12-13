import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AcademicsModule } from './academics/academics.module';
import { AppController } from './app.controller';
import { AttendanceModule } from './attendance/attendance.module';
import { AuditModule } from './audit/audit.module';
import { AuthModule } from './auth/auth.module';
import { CsrfGuard } from './auth/guards/csrf.guard';
import { CafeteriaModule } from './cafeteria/cafeteria.module';
import { CommunicationModule } from './communication/communication.module';
import { DisciplineModule } from './discipline/discipline.module';
import { ElearningModule } from './elearning/elearning.module';
import { FinanceModule } from './finance/finance.module';
import { GradingModule } from './grading/grading.module';
import { LibraryModule } from './library/library.module';
import { ParentsModule } from './parents/parents.module';
import { PrismaModule } from './prisma/prisma.module';
import { RedisModule } from './redis/redis.module';
import { ReportsModule } from './reports/reports.module';
import { RolesModule } from './roles/roles.module';
import { SchoolSettingsModule } from './school-settings/school-settings.module';
import { StaffModule } from './staff/staff.module';
import { StorageModule } from './storage/storage.module';
import { StudentsModule } from './students/students.module';
import { TeachersModule } from './teachers/teachers.module';
import { TimetableModule } from './timetable/timetable.module';
import { TransportModule } from './transport/transport.module';
import { UsersModule } from './users/users.module';
import { resolve } from 'node:path';

@Module({
  imports: [
    ConfigModule.forRoot({
  isGlobal: true,
  envFilePath: resolve(__dirname, '../../../.env'),
}),
    ThrottlerModule.forRoot([
      {
        ttl: 60000,
        limit: 120,
      },
    ]),
    PrismaModule,
    RedisModule,
    StorageModule,
    AuditModule,
    AuthModule,
    UsersModule,
    RolesModule,
    SchoolSettingsModule,
    StudentsModule,
    ParentsModule,
    TeachersModule,
    StaffModule,
    AcademicsModule,
    AttendanceModule,
    GradingModule,
    TimetableModule,
    FinanceModule,
    TransportModule,
    LibraryModule,
    CafeteriaModule,
    DisciplineModule,
    ElearningModule,
    CommunicationModule,
    ReportsModule,
  ],
  controllers: [AppController],
  providers: [
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: CsrfGuard },
  ],
})
export class AppModule {}
