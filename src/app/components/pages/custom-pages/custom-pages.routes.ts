import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';

const routes: Routes = [
  {
      path: '',
      children: [
          {
              // The real HIS sign-in lives at /login (AuthenticationComponent)
              path: 'signin', redirectTo: '/login', pathMatch: 'full'
          },
          {
              path: 'sign-up', title:"Valex - Sign Up",
              loadComponent: () => import('./sign-up/sign-up.component').then(m => m.SignUpComponent)
          },
          {
              path: 'forgot-password', title:"Valex - Forgot Password",
              loadComponent: () => import('./forgot-password/forgot-password.component').then(m => m.ForgotPasswordComponent)
          },
          {
            path: 'error404', title:"Valex - Error 404",
            loadComponent: () => import('./error404/error404.component').then(m => m.Error404Component)
          },
         
      ],
  }
];

@NgModule({
  imports: [RouterModule.forChild(routes)],
  exports: [RouterModule]
})
export class CustomPagesRoutingModule { 
  static routes=routes
}
