import { Component } from '@angular/core';
import { PageHeaderComponent } from '@app/components/page-header/page-header.component';
import { VisibleMapsComponent } from '@app/components/visible-maps-list/visible-maps-list';

@Component({
    selector: 'app-creation-page',

    imports: [VisibleMapsComponent, PageHeaderComponent],

    templateUrl: './creation-page.component.html',
    styleUrl: './creation-page.component.scss',
})
export class CreationPageComponent {}
