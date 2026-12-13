import { Component, input } from '@angular/core';

import { TranslatePipe } from 'src/app/shared/i18n/t.pipe';

@Component({
  selector: 'app-button',
  imports: [TranslatePipe],
  templateUrl: './button.component.html',
  styleUrl: './button.component.scss'
})
export class ButtonComponent {
  btnLabel = input<string>('');
  buttonType = input<string>('button');
  disabled = input<boolean>(false);
  mainBtn = input<boolean>(true);

}
