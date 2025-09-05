import { Component, Input, ViewChild, ElementRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { GraphemesService } from '../../services/graphemes/graphemes.service';
import { ThemeService } from '../../services/theme.service';

@Component({
  selector: 'app-add-menu',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './add-menu.component.html',
  styleUrl: './add-menu.component.scss',
})
export class AddMenuComponent {
  @Input({required: true}) type!: 'handconf' | 'faceexp' | 'location' | 'movement' | 'attach' | 'plane';
  @Input() width: string = '250px';
  @Input() height: string = '750px';
  @Input({required: true}) onAdd!: (id: number, type: 'handconf' | 'faceexp' | 'location' | 'movement' | 'attach' | 'plane') => void;
  @ViewChild('addMenu') addMenu!: ElementRef;

  constructor(private graphemesService: GraphemesService, protected themeService: ThemeService) { }

  protected graphemes: { id: number, src: string }[] = [];
  protected menuStyle: { 'width': string, 'height': string } = { 'width': 'auto', 'height': 'auto' };

  ngOnInit() {
    if (this.type === 'handconf') {
      this.graphemes = this.graphemesService.getHandconfGraphemes();
    } else if (this.type === 'faceexp') {
      GraphemesService.faceexpAddList.forEach((location, index) => {
        this.graphemes.push({ id: index, src: location.icon });
      });
    } else if (this.type === 'location') {
      GraphemesService.locationAddList.forEach((location, index) => {
        this.graphemes.push({ id: index, src: location.icon });
      });
    } else if (this.type === 'attach') {
      this.graphemes = this.graphemesService.getAttachs();
    } else if (this.type === 'movement') {
      this.graphemes = this.graphemesService.getMovementGraphemes();
    } else {
      throw new Error('Invalid add menu type: ' + this.type);
    }

    this.menuStyle = {
      'width': `${this.width}`,
      'height': `calc(${this.height} - 1rem)` // Subtract 1rem to account for the menu padding
    }
  }
}
