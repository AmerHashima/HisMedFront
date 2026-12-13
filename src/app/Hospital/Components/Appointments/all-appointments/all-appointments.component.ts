// import { Component, computed, effect, inject, signal } from '@angular/core';
// import { ReusableMaterialTableComponent } from 'src/app/common/angular-material-reusable-table/angular-material-reusable-table.component';
// import { AppotntmentFormComponent } from '../appotntment-form/appotntment-form.component';
// import { BreadcrumbService } from 'src/app/shared/services/breadcrumb.service';
// import { AppointmentStore } from 'src/app/Hospital/Store/Appointment/appointment.store';
// import { toSignal } from '@angular/core/rxjs-interop';
// import { PageEvent } from '@angular/material/paginator';
// import { Sort } from '@angular/material/sort';

// @Component({
//   selector: 'app-all-appointments',
//   imports: [ReusableMaterialTableComponent, AppotntmentFormComponent],
//   templateUrl: './all-appointments.component.html',
//   styleUrl: './all-appointments.component.scss'
// })
// export class AllAppointmentsComponent {
//   private breadcrumb = inject(BreadcrumbService);
//   private store = inject(AppointmentStore);
//   appointments = computed(() => this.store.items());
//   total = computed(() => this.store.total());
//   pageSize = computed(() => this.store.pageSize());
//   loading = computed(() => this.store.loading());
//   hidden = signal<boolean>(false);
//   oid: string = '';
//   columns = [
//     { field: 'patientMRN', header: 'Patient Mrn', type: 'text' },
//     { field: 'patientName', header: 'Patient Name', type: 'text' },
//     { field: 'doctorName', header: 'Doctor Name', type: 'text' },
//     { field: 'specialtyName', header: 'Specialty Name', type: 'text' },
//     { field: 'appointmentDate', header: 'Appointment Date', type: 'text' },
//     { field: 'appointmentType', header: 'Appointment Type', type: 'text' },
//     { field: 'branchName', header: 'Branch Name', type: 'text' },
//     { field: 'actions', header: 'Actions', type: 'buttons' }
//   ];


//   breadcrumbClick = toSignal(this.breadcrumb.breadcrumbClick$, { initialValue: null });

//   constructor() {
//     effect(() => {
//       const crumb = this.breadcrumbClick();
//       if (!crumb) return;

//       if (crumb.label === 'Appointments') {
//         this.hidden.set(false);
//         this.oid = '';
//         this.breadcrumb.resetToRoute();
//       }
//     });
//   }

//   ngOnInit() {
//     this.breadcrumb.resetToRoute();
//   }
//   // 🔹 table event handlers
//   onPageChange(event: PageEvent) {
//     console.log('pagination', event);
//     // this.store.setPage(event.pageIndex + 1, event.pageSize);
//   }

//   onFilterChange(value: string) {
//     console.log('filter', value);
//     this.store.setSearch(value);
//   }

//   onSortChange(sort: Sort) {
//     console.log('sort', sort);
//     this.store.setSort(sort);
//   }

//   handleEdit(row: any) {
//     this.oid = row.oid;
//     this.toggleHidden();
//     this.breadcrumb.setBreadcrumbs([
//       { label: 'Appointments', url: '/hospital/appointments' },
//       { label: 'Edit Appointment', url: '' }
//     ]);
//   }

//   handleDelete(row: any) {
//     // this.store.deleteDoctor(row.oid)
//   }

//   handleSingleUserNavigation(row: any) {
//     this.oid = row.oid;
//     this.toggleHidden();
//     this.breadcrumb.setBreadcrumbs([
//       { label: 'Appointments', url: '/hospital/appointments' },
//       { label: 'Appointment Details', url: '' }
//     ]);
//   }
//   handleAddNew() {
//     this.toggleHidden();
//     this.breadcrumb.setBreadcrumbs([
//       { label: 'Appointments', url: '/hospital/appointments' },
//       { label: 'Add Appointment', url: '' }
//     ]);
//   }
//   toggleHidden() {
//     this.hidden.update(state => !state);
//   }
//   onCancal() {
//     this.hidden.set(false);
//     this.oid = "";
//     this.store.clearSelectedItem();
//     this.breadcrumb.resetToRoute();
//   }
// }


import { Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { ReusableMaterialTableComponent } from 'src/app/common/angular-material-reusable-table/angular-material-reusable-table.component';
import { AppotntmentFormComponent } from '../appotntment-form/appotntment-form.component';
import { BreadcrumbService } from 'src/app/shared/services/breadcrumb.service';
import { AppointmentStore } from 'src/app/Hospital/Store/Appointment/appointment.store';
import { PageEvent } from '@angular/material/paginator';
import { Sort } from '@angular/material/sort';

@Component({
  selector: 'app-all-appointments',
  standalone: true,
  imports: [ReusableMaterialTableComponent, AppotntmentFormComponent],
  templateUrl: './all-appointments.component.html',
  styleUrl: './all-appointments.component.scss'
})
export class AllAppointmentsComponent {

  // 🔹 inject
  private breadcrumb = inject(BreadcrumbService);
  private store = inject(AppointmentStore);
  private route = inject(ActivatedRoute);
  private router = inject(Router);

  // 🔹 state
  appointments = computed(() => {
    const search = this.store.search().trim().toLowerCase();
    const filtered = search
      ? this.store.items().filter(item => Object.values(item).some(value => String(value ?? '').toLowerCase().includes(search)))
      : this.store.items();
    const start = (this.store.page() - 1) * this.store.pageSize();
    return filtered.slice(start, start + this.store.pageSize());
  });
  total = computed(() => {
    const search = this.store.search().trim().toLowerCase();
    return search
      ? this.store.items().filter(item => Object.values(item).some(value => String(value ?? '').toLowerCase().includes(search))).length
      : this.store.items().length;
  });
  pageSize = computed(() => this.store.pageSize());
  loading = computed(() => this.store.loading());

  hidden = signal<boolean>(false);
  oid: string = '';

  // 🔹 columns
  columns = [
    { field: 'patientMRN', header: 'Patient MRN', type: 'text' },
    { field: 'patientName', header: 'Patient Name', type: 'text' },
    { field: 'doctorName', header: 'Doctor Name', type: 'text' },
    { field: 'specialtyName', header: 'Specialty Name', type: 'text', translate: true },
    { field: 'appointmentDate', header: 'Appointment Date', type: 'date', format: 'medium' },
    { field: 'appointmentType', header: 'Appointment Type', type: 'text', translate: true },
    { field: 'branchName', header: 'Branch Name', type: 'text', translate: true },
    { field: 'actions', header: 'Actions', type: 'buttons' }
  ];

  constructor() { }

  // 🔥 ROUTE → STATE
  ngOnInit() {
    this.breadcrumb.resetToRoute();
    this.store.loadAppointments();

    this.route.queryParams.subscribe(params => {
      console.log('QUERY PARAMS:', params);

      const mode = params['mode'];
      const id = params['id'];

      if (!mode) {
        this.hidden.set(false);
        this.oid = '';
        return;
      }

      if (mode === 'create') {
        this.hidden.set(true);
        this.oid = '';
        return;
      }

      if (mode === 'edit') {
        this.hidden.set(true);
        this.oid = id || '';
        return;
      }
    });
  }

  // 🔹 table events
  onPageChange(event: PageEvent) {
    this.store.setPage(event.pageIndex + 1, event.pageSize);
  }

  onFilterChange(value: string) {
    this.store.setSearch(value);
  }

  onSortChange(sort: Sort) {
    this.store.setSort(sort);
  }

  // 🔥 navigation (URL controls UI)

  handleAddNew() {
    this.router.navigate(['/hospital/appointments'], {
      queryParams: { mode: 'create' }
    });
  }

  handleEdit(row: any) {
    this.router.navigate(['/hospital/appointments'], {
      queryParams: { mode: 'edit', id: row.oid }
    });
  }

  handleSingleUserNavigation(row: any) {
    this.router.navigate(['/hospital/appointments'], {
      queryParams: { mode: 'edit', id: row.oid }
    });
  }

  handleDelete(row: any) {
    // implement if needed
  }

  onCancal() {
    this.router.navigate(['/hospital/appointments']);
  }
}
