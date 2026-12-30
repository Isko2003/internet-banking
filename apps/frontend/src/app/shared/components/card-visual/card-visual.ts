import { Component, Input } from '@angular/core';
import { Card } from '../../../core/models/card.model';
import { Balance } from '../balance/balance';

@Component({
  selector: 'app-card-visual',
  imports: [Balance],
  templateUrl: './card-visual.html',
  styleUrl: './card-visual.css',
})
export class CardVisual {
  @Input({ required: true }) card!: Card;
}
