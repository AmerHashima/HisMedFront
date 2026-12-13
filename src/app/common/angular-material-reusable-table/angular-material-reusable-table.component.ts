import { Component, Input, ViewChild, AfterViewInit, Output, EventEmitter, effect, inject } from '@angular/core';
import { ButtonComponent } from 'src/app/common/button/button.component';
import { CommonModule } from '@angular/common'; // <-- Needed for *ngIf and *ngFor
import { MatTableModule } from '@angular/material/table';
import { MatPaginatorModule } from '@angular/material/paginator';
import { MatSortModule } from '@angular/material/sort';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatPaginator, MatPaginatorIntl } from '@angular/material/paginator';
import { MatSort } from '@angular/material/sort';
import { TranslatePipe } from 'src/app/shared/i18n/t.pipe';
import { I18nService } from 'src/app/shared/i18n/i18n.service';
// import { MatTableDataSource } from '@angular/material/table';
@Component({
  selector: 'app-reusable-material-table',
  imports: [
    CommonModule,
    MatTableModule,
    MatPaginatorModule,
    MatSortModule,
    MatFormFieldModule,
    MatInputModule,
    MatButtonModule,
    MatIconModule,
    ButtonComponent,
    TranslatePipe
  ],
  standalone: true,
  templateUrl: './angular-material-reusable-table.component.html',
  styleUrl: './angular-material-reusable-table.component.scss'
})

export class ReusableMaterialTableComponent implements AfterViewInit {
  private readonly i18n = inject(I18nService);
  private readonly paginatorIntl = inject(MatPaginatorIntl);
  @Input() columns: any[] = [];
  @Input() data: any[] = [];

  @Input() totalCount = 0;
  @Input() pageSize = 10;
  @Input() pageSizeOptions: number[] = [10, 20, 50];

  @Input() showPaginator = true;
  @Input() showFilter = true;
  @Input() stickyHeader = false;
  @Input() title = '';

  @Output() editRow = new EventEmitter<any>();
  @Output() deleteRow = new EventEmitter<any>();

  @Output() filterChange = new EventEmitter<string>();
  @Output() pageChange = new EventEmitter<any>();
  @Output() sortChange = new EventEmitter<any>();
  @Output() onFirstCellClickChange = new EventEmitter<any>();
  @Output() onAddNewChange=new EventEmitter<any>();
  @Output() onAddNewDeatilsChange = new EventEmitter<any>();
  @ViewChild(MatPaginator) paginator!: MatPaginator;
  @ViewChild(MatSort) sort!: MatSort;

  constructor() {
    effect(() => {
      this.i18n.lang();
      this.paginatorIntl.itemsPerPageLabel = this.i18n.t('Items per page:');
      this.paginatorIntl.nextPageLabel = this.i18n.t('Next page');
      this.paginatorIntl.previousPageLabel = this.i18n.t('Previous page');
      this.paginatorIntl.firstPageLabel = this.i18n.t('First page');
      this.paginatorIntl.lastPageLabel = this.i18n.t('Last page');
      this.paginatorIntl.getRangeLabel = (page, pageSize, length) => {
        if (!length || !pageSize) return `0 ${this.i18n.t('of')} ${length}`;
        const start = page * pageSize;
        const end = Math.min(start + pageSize, length);
        return `${start + 1}–${end} ${this.i18n.t('of')} ${length}`;
      };
      this.paginatorIntl.changes.next();
    });
  }

  ngAfterViewInit(): void {
    if (this.sort) {
      this.sort.sortChange.subscribe(sort => {
        this.sortChange.emit(sort);
      });
    }
  }

  onFilter(event: Event) {
    const value = (event.target as HTMLInputElement).value.trim();
    this.filterChange.emit(value);
  }

  onFirstCellClick(row: any, rowIndex: number, colIndex: number) {
    this.onFirstCellClickChange.emit(row);
  }


  get columnKeys(): string[] {
    return this.columns.map(c => c.field);
  }

  onEdit(row: any) {
    this.editRow.emit(row);
  }

  onDelete(row: any) {
    this.deleteRow.emit(row);
  }
  onAddNew(){
    this.onAddNewChange.emit();
  }

  onAddDetails(){
  this.onAddNewDeatilsChange.emit();
  }

  /**
   * Arabic variant of a cell: `nameEn` (or plain `doctorName`) reads `nameAr` (`doctorNameAr`) when the row has
   * one and the table does not already list it as its own column; columns flagged `translate: true` (status, type, gender…) go through the dictionary.
   */
  private localizedValue(row: any, col: any): any {
    const value = row[col.field];
    if (!this.i18n.isAr()) return value;
    const arField = col.field.replace(/En$/, '') + 'Ar';
    if (row[arField] && !this.columns.some(c => c.field === arField)) return row[arField];
    return col.translate && typeof value === 'string' ? this.i18n.t(value) : value;
  }

  getCellValue(row: any, col: any): any {
    const value = this.localizedValue(row, col);
    if (col.formatter) {
      return col.formatter(value, row);
    }
    return value ?? '-';
  }

  formatDate(value: string | Date | null | undefined, format?: string): string {
    const options: Intl.DateTimeFormatOptions = format === 'medium'
      ? { year: 'numeric', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }
      : { year: 'numeric', month: 'short', day: 'numeric' };
    return this.i18n.date(value, options) || '-';
  }

  getBadgeLabel(value: boolean, col: any): string {
    return this.i18n.t(value ? col.badge?.trueLabel : col.badge?.falseLabel);
  }

  getBadgeClass(value: boolean, col: any): string {
    return value ? col.badge?.trueClass : col.badge?.falseClass;
  }
}
