import { Component, Input } from '@angular/core';
import { ObjectItemService } from '@app/services/object-item-services/object-item.service';
import { ObjectItem } from '@common/interfaces/object.interface';

@Component({
  selector: 'app-object-item',
  imports: [],
  templateUrl: './object-item.component.html',
  styleUrl: './object-item.component.scss'
})
export class ObjectItemComponent {
  @Input() objectItem!: ObjectItem;

  constructor(private objectItemService: ObjectItemService) {}

  get objectImage(): string {
    return this.objectItemService.getObjectImage(this.objectItem.type);
  }
}

