import { Component, ElementRef, OnInit } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from 'src/app/shared/i18n/t.pipe';

@Component({
    selector: 'app-error404',
    standalone:true,
    templateUrl: './error404.component.html',
    styleUrls: ['./error404.component.scss'],
    imports: [TranslatePipe, RouterLink]
})
export class Error404Component implements OnInit {
  constructor(private elementRef: ElementRef) {}

  ngOnInit(): void {
    if (localStorage.getItem('valexHeader') == 'light') {
      document.querySelector('html')?.setAttribute('data-theme-mode', 'light');
    } else if (localStorage.getItem('valexHeader') == 'dark') {
      document.querySelector('html')?.setAttribute('data-theme-mode', 'dark');
    }
  }
  ngOnDestroy(): void {
    if (localStorage.getItem('valexHeader') == 'light') {
      document.querySelector('html')?.setAttribute('data-theme-mode', 'light');
    } else if (localStorage.getItem('valexHeader') == 'dark') {
      document.querySelector('html')?.setAttribute('data-theme-mode', 'dark');
    }
  }
}
