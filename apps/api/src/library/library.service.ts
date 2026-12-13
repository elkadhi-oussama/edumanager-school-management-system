import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { AuditService } from '../audit/audit.service';
import { BookCopyStatus, LoanStatus } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class LibraryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  listCategories() {
    return this.prisma.bookCategory.findMany();
  }

  createCategory(dto: { nameAr: string; nameFr: string }) {
    return this.prisma.bookCategory.create({ data: dto });
  }

  listBooks(search?: string) {
    return this.prisma.book.findMany({
      where: {
        deletedAt: null,
        ...(search
          ? {
              OR: [
                { titleFr: { contains: search, mode: 'insensitive' } },
                { titleAr: { contains: search, mode: 'insensitive' } },
                { author: { contains: search, mode: 'insensitive' } },
                { isbn: { contains: search, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      include: {
        category: true,
        subject: true,
        gradeLevel: true,
        copies: true,
      },
      orderBy: { titleFr: 'asc' },
    });
  }

  createBook(dto: {
    isbn?: string;
    titleAr: string;
    titleFr: string;
    author: string;
    publisher?: string;
    categoryId: string;
    subjectId?: string;
    gradeLevelId?: string;
    barcodes?: string[];
  }) {
    return this.prisma.book.create({
      data: {
        isbn: dto.isbn,
        titleAr: dto.titleAr,
        titleFr: dto.titleFr,
        author: dto.author,
        publisher: dto.publisher,
        categoryId: dto.categoryId,
        subjectId: dto.subjectId,
        gradeLevelId: dto.gradeLevelId,
        copies: dto.barcodes ? { create: dto.barcodes.map((barcode) => ({ barcode })) } : undefined,
      },
      include: { copies: true },
    });
  }

  addCopy(bookId: string, barcode: string, shelfCode?: string) {
    return this.prisma.bookCopy.create({ data: { bookId, barcode, shelfCode } });
  }

  async borrowCopy(dto: { copyId: string; studentId: string; dueDate: string }, actorId: string) {
    const loan = await this.prisma.$transaction(async (tx) => {
      const copy = await tx.bookCopy.findUnique({ where: { id: dto.copyId } });
      if (!copy) throw new NotFoundException('Book copy not found');
      if (copy.status !== BookCopyStatus.AVAILABLE) {
        throw new BadRequestException(`Book copy is currently ${copy.status}`);
      }

      await tx.bookCopy.update({ where: { id: copy.id }, data: { status: BookCopyStatus.BORROWED } });

      return tx.bookLoan.create({
        data: {
          copyId: copy.id,
          studentId: dto.studentId,
          dueDate: new Date(dto.dueDate),
          status: LoanStatus.ACTIVE,
          history: { create: { event: 'BORROWED' } },
        },
        include: { copy: { include: { book: true } }, student: true },
      });
    });

    await this.auditService.log({
      actorId,
      action: 'BOOK_BORROWED',
      entity: 'BookLoan',
      entityId: loan.id,
      newValue: dto,
    });
    return loan;
  }

  async returnLoan(loanId: string, copyStatus: BookCopyStatus = BookCopyStatus.AVAILABLE, actorId: string) {
    const updated = await this.prisma.$transaction(async (tx) => {
      const loan = await tx.bookLoan.findUnique({ where: { id: loanId } });
      if (!loan) throw new NotFoundException('Loan not found');
      if (loan.status === LoanStatus.RETURNED) {
        throw new BadRequestException('Loan is already returned');
      }

      const nextCopyStatus =
        copyStatus === BookCopyStatus.DAMAGED || copyStatus === BookCopyStatus.LOST
          ? copyStatus
          : BookCopyStatus.AVAILABLE;

      await tx.bookCopy.update({ where: { id: loan.copyId }, data: { status: nextCopyStatus } });

      const nextLoanStatus = nextCopyStatus === BookCopyStatus.LOST ? LoanStatus.LOST : LoanStatus.RETURNED;
      const result = await tx.bookLoan.update({
        where: { id: loan.id },
        data: {
          status: nextLoanStatus,
          returnedAt: new Date(),
          history: { create: { event: `RETURNED_${nextCopyStatus}` } },
        },
      });

      if (nextCopyStatus === BookCopyStatus.DAMAGED || nextCopyStatus === BookCopyStatus.LOST) {
        await tx.libraryFine.create({
          data: {
            loanId: loan.id,
            studentId: loan.studentId,
            amount: nextCopyStatus === BookCopyStatus.LOST ? 35 : 15,
            reason: `Book copy ${nextCopyStatus}`,
          },
        });
      }

      return result;
    });

    await this.auditService.log({
      actorId,
      action: 'BOOK_RETURNED',
      entity: 'BookLoan',
      entityId: loanId,
      newValue: { copyStatus },
    });
    return updated;
  }

  listLoans(studentId?: string) {
    return this.prisma.bookLoan.findMany({
      where: studentId ? { studentId } : undefined,
      include: {
        copy: { include: { book: true } },
        student: { select: { id: true, studentCode: true, firstNameFr: true, lastNameFr: true } },
        fines: true,
      },
      orderBy: { borrowedAt: 'desc' },
    });
  }
}
