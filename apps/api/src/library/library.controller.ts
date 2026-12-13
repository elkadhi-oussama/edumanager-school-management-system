import { Body, Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { IsArray, IsDateString, IsEnum, IsOptional, IsString } from 'class-validator';
import { AuthenticatedUser, CurrentUser } from '../auth/decorators/current-user.decorator';
import { RequirePermissions } from '../auth/decorators/permissions.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import { BookCopyStatus } from '../generated/prisma/client';
import { LibraryService } from './library.service';

class CreateCategoryDto {
  @IsString() nameAr!: string;
  @IsString() nameFr!: string;
}

class CreateBookDto {
  @IsOptional() @IsString() isbn?: string;
  @IsString() titleAr!: string;
  @IsString() titleFr!: string;
  @IsString() author!: string;
  @IsOptional() @IsString() publisher?: string;
  @IsString() categoryId!: string;
  @IsOptional() @IsString() subjectId?: string;
  @IsOptional() @IsString() gradeLevelId?: string;
  @IsOptional() @IsArray() @IsString({ each: true }) barcodes?: string[];
}

class BorrowDto {
  @IsString() copyId!: string;
  @IsString() studentId!: string;
  @IsDateString() dueDate!: string;
}

class ReturnDto {
  @IsOptional() @IsEnum(BookCopyStatus) copyStatus?: BookCopyStatus;
}

@ApiTags('library')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('library')
export class LibraryController {
  constructor(private readonly libraryService: LibraryService) {}

  @Get('categories')
  @RequirePermissions('library.read')
  listCategories() {
    return this.libraryService.listCategories();
  }

  @Post('categories')
  @RequirePermissions('library.manage')
  createCategory(@Body() dto: CreateCategoryDto) {
    return this.libraryService.createCategory(dto);
  }

  @Get('books')
  @RequirePermissions('library.read')
  listBooks(@Query('search') search?: string) {
    return this.libraryService.listBooks(search);
  }

  @Post('books')
  @RequirePermissions('library.manage')
  createBook(@Body() dto: CreateBookDto) {
    return this.libraryService.createBook(dto);
  }

  @Post('books/:bookId/copies')
  @RequirePermissions('library.manage')
  addCopy(
    @Param('bookId') bookId: string,
    @Body('barcode') barcode: string,
    @Body('shelfCode') shelfCode?: string,
  ) {
    return this.libraryService.addCopy(bookId, barcode, shelfCode);
  }

  @Get('loans')
  @RequirePermissions('library.read')
  listLoans(@Query('studentId') studentId?: string) {
    return this.libraryService.listLoans(studentId);
  }

  @Post('loans/borrow')
  @RequirePermissions('library.borrow')
  borrow(@Body() dto: BorrowDto, @CurrentUser() actor: AuthenticatedUser) {
    return this.libraryService.borrowCopy(dto, actor.id);
  }

  @Post('loans/:id/return')
  @RequirePermissions('library.borrow')
  returnLoan(
    @Param('id') id: string,
    @Body() dto: ReturnDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.libraryService.returnLoan(id, dto.copyStatus, actor.id);
  }
}
