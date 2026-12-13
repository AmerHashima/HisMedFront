import { Component, OnInit } from '@angular/core';
import { TranslatePipe } from 'src/app/shared/i18n/t.pipe';

@Component({
    selector: 'app-footer',
    standalone:true,
    imports: [TranslatePipe],
    templateUrl: './footer.component.html',
    styleUrls: ['./footer.component.scss']
})
export class FooterComponent implements OnInit {

  constructor() { }

  ngOnInit(): void {
  }

}
