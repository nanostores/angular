import { $counter, decrease, increase } from "../stores/counter";
import { Component, inject } from "@angular/core";
import { AsyncPipe } from "@angular/common";
import { NanostoresService } from "@nanostores/angular";

@Component({
  selector: "app-counter",
  imports: [AsyncPipe],
  templateUrl: "./counter.component.html",
  styleUrl: "./counter.component.css",
})
export class CounterComponent {
  private nanostores = inject(NanostoresService);

  counter$ = this.nanostores.useStore($counter);
  increase = increase;
  decrease = decrease;
}
