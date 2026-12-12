import { Injectable } from '@angular/core';
import { forkJoin, map, Observable } from 'rxjs';
import { ApiResponse, ApiSearchResponse } from 'src/app/common/Models/api-response';
import ApiService from 'src/app/shared/services/api.service';
import { RequestWrapper } from 'src/app/common/Models/request';
import { APIAppointment, Appointment } from '../models/appointment';
import { I18nService } from 'src/app/shared/i18n/i18n.service';

@Injectable({
  providedIn: 'root'
})
export class AppointmentService {

  constructor(private apiService: ApiService, private i18n: I18nService) { }

  getAppointments(): Observable<APIAppointment[]> {
    return forkJoin({
      appointments: this.apiService.get<ApiResponse<APIAppointment[]>>('Appointment'),
      patients: this.apiService.get<ApiResponse<any[]>>('Patient'),
      doctors: this.apiService.get<ApiResponse<any[]>>('Doctor'),
    }).pipe(map(({ appointments, patients, doctors }) => {
      const patientById = new Map((patients.data ?? []).map(p => [p.oid, p]));
      const doctorById = new Map((doctors.data ?? []).map(d => [d.oid, d]));
      return (appointments.data ?? []).map(a => {
        const patient: any = patientById.get(a.patientId);
        const doctor: any = doctorById.get(a.doctorId);
        const patientEn = patient?.fullNameEn || [patient?.firstNameEn, patient?.lastNameEn].filter(Boolean).join(' ');
        const patientAr = patient?.fullNameAr || [patient?.firstNameAr, patient?.lastNameAr].filter(Boolean).join(' ');
        const doctorEn = doctor?.fullNameEn || [doctor?.firstNameEn, doctor?.lastNameEn].filter(Boolean).join(' ');
        const doctorAr = doctor?.fullNameAr || [doctor?.firstNameAr, doctor?.lastNameAr].filter(Boolean).join(' ');
        return {
          ...a,
          patientName: a.patientName || this.i18n.pick(patientEn, patientAr),
          patientMRN: a.patientMRN || patient?.mrn || '',
          doctorName: a.doctorName || this.i18n.pick(doctorEn, doctorAr),
          specialtyName: a.specialtyName || this.i18n.pick(doctor?.specialtyNameEn, doctor?.specialtyNameAr),
          branchName: a.branchName || doctor?.branchName || '',
        };
      });
    }));
  }

  createAppointment(body: Appointment): Observable<APIAppointment> {
    return this.apiService
      .post<ApiResponse<APIAppointment>>('Appointment', body)
      .pipe(
        map((response: ApiResponse<APIAppointment>) => response.data)
      );
  }

  getAppointment(id: string): Observable<APIAppointment> {
    return this.apiService
      .getSingle<ApiResponse<APIAppointment>>('Appointment', id)
      .pipe(
        map((response: ApiResponse<APIAppointment>) => response.data)
      );
  }

  updateAppointment(id: string, body: Appointment): Observable<APIAppointment> {
    return this.apiService
      .put<ApiResponse<APIAppointment>>('Appointment', id, body)
      .pipe(
        map((response: ApiResponse<APIAppointment>) => response.data)
      );
  }

  cancalAppointment(){

  }


  // search(body: RequestWrapper): Observable<{ appointments: APIAppointment[]; total: number }> {
  //   return this.apiService
  //     .query<ApiSearchResponse<APIAppointment>>('Appointment/query', body)
  //     .pipe(
  //       map((response: ApiSearchResponse<APIAppointment>) => {
  //         if (!response.success) {
  //           const msg = response.errors?.join(', ') || response.message || 'API failed to query appointments';
  //           throw new Error(msg);
  //         }
  //         return {
  //           appointments: response.data.data ?? [],
  //           total: response.data.totalPages ?? 0,
  //         };
  //       })
  //     );
  // }
}
