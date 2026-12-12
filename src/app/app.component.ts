// src\app\app.component.ts
import { Component } from '@angular/core';
import { fromEvent } from 'rxjs';
import { SharedModule } from './shared/shared.module';
import { RouterOutlet } from '@angular/router';
import { AppStateService } from './shared/services/app-state.service';
import { I18nService } from './shared/i18n/i18n.service';

@Component({
  selector: 'app-root',
  standalone: true,
  templateUrl: './app.component.html',
  styleUrls: ['./app.component.scss'],
  imports: [SharedModule, RouterOutlet]
})

export class AppComponent {
  title = 'valex';
  public isSpinner = true;

  constructor(private appState: AppStateService, private i18n: I18nService) {
    this.appState.updateState();
    // Language (and with it RTL/LTR) wins over the template's stored direction.
    this.i18n.reapply();
  }

  ngOnInit() {
    // this.isSpinner = false
    fromEvent(window, 'load').subscribe(() => { document.querySelector('#glb-loader')?.classList.remove('loaderShow'); });
  }
}
