import { Controller, Get } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Public } from './auth/decorators/permissions.decorator';

@ApiTags('health')
@Controller('health')
export class AppController {
  @Public()
  @Get()
  health() {
    return {
      status: 'ok',
      service: 'EduManager API',
      version: '1.0.0',
      timestamp: new Date().toISOString(),
    };
  }
}
