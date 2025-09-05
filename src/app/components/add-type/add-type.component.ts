import { ChangeDetectorRef, Component, ElementRef, Input, Renderer2, ViewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { AddMenuComponent } from "../add-menu/add-menu.component";
import { ThemeService } from '../../services/theme.service';

@Component({
  selector: 'app-add-type',
  standalone: true,
  imports: [CommonModule, AddMenuComponent],
  templateUrl: './add-type.component.html',
  styleUrl: './add-type.component.scss'
})

export class AddTypeComponent {
  @Input() width: string = '250px';
  @Input({required: true}) onAdd!: (id: number, type: 'handconf' | 'faceexp' | 'location' | 'movement' | 'attach' | 'plane') => void;
  @ViewChild('addTypeMenu') addTypeMenu!: ElementRef;


  constructor(protected themeService: ThemeService, private cdr: ChangeDetectorRef, private renderer2: Renderer2) { }

  ngOnInit() {
    this.addTypeMenuStyle.width = this.width;
  }

  protected addType: string = '';
  protected addTypeMenuStyle: { 'width': string } = { 'width': 'auto' };
  protected addMenuStyle: { 'top': string, 'left': string, 'right': string } = { 'top': 'auto', 'left': 'auto', 'right': 'auto' };
  protected addMenuWidth: number = 250;
  protected addMenuHeight: number = 750;

  protected readonly types: { name: string, addType: 'handconf' | 'faceexp' | 'location' | 'movement' | 'plane', iconSrc: string, hasSubMenu: boolean }[] = [
    {
      name: 'Locação',
      addType: 'location',
      iconSrc: '/params/location/02.svg',
      hasSubMenu: true
    },
    {
      name: 'Configuração de Mão',
      addType: 'handconf',
      iconSrc: '/params/handconf/13.svg',
      hasSubMenu: true
    },
    {
      name: 'Movimento',
      addType: 'movement',
      iconSrc: '/params/movement/07.svg',
      hasSubMenu: true
    },
    {
      name: 'Plano',
      addType: 'plane',
      iconSrc: '/params/planeCompiled.svg',
      hasSubMenu: false
    },
    {
      name: 'Expressão Facial',
      addType: 'faceexp',
      iconSrc: '/params/precomposed/faceexp/02.svg',
      hasSubMenu: true
    }
  ];

  private previousAddType: string = '';
  private mouseOverTimeout: number = -1;

  private setSubMenu(addType: string) {
    const menuItemIndex = this.types.findIndex(type => type.addType === addType);
    
    this.addType = addType;
    this.previousAddType = addType;
    
    if (menuItemIndex === 0) {
      this.addMenuStyle['top'] = '-1rem';
    } else {
      this.addMenuStyle['top'] =  '-1.25rem';
    }
    
    const addTypeMenuRect = this.addTypeMenu.nativeElement.getBoundingClientRect();
    // Set the submenu to the right of the menu item if there is enough space.
    if (addTypeMenuRect.right + this.addMenuWidth <= window.innerWidth) {
      this.addMenuStyle['right'] = 'auto';
      this.addMenuStyle['left'] = `${addTypeMenuRect.width}px`;
    // Set the submenu to the left of the menu item if there is not enough space on the right but there is enough space
    // on the left.
    } else if (addTypeMenuRect.left - this.addMenuWidth > 0) {
      this.addMenuStyle['right'] = '0';
      this.addMenuStyle['left'] = 'auto';
    // Set the submenu to the end of the screen if there is not enough space on the right or left.
    }  else {
      this.addMenuStyle['right'] = `${addTypeMenuRect.left - window.innerWidth}px`;
      this.addMenuStyle['left'] = 'auto';
    }
    
    this.cdr.detectChanges();
  }

  protected clickHandler(event: any, addType: 'handconf' | 'faceexp' | 'location' | 'movement' | 'plane') {
    if (addType != 'plane') {
      // Set the height of the submenu so that it goes to the bottom of the screen.
      const targetTop = event.target.closest(".add-type-item").getBoundingClientRect().top;
      this.addMenuHeight = window.innerHeight - targetTop;
  
      this.setSubMenu(addType);
    } else {
      this.onAdd(-1, 'plane');
    }
    
  }

  protected mouseOverHandler(event: any, addType: 'handconf' | 'faceexp' | 'location' | 'movement' | 'plane' | '') {       
    // Set the height of the submenu so that it goes to the bottom of the screen.
    const targetTop = event.target.closest(".add-type-item").getBoundingClientRect().top;
    this.addMenuHeight = window.innerHeight - targetTop;

    if (this.mouseOverTimeout !== -1) {
      clearTimeout(this.mouseOverTimeout);
    }
     
    if (this.previousAddType !== addType && addType !== '') {
      // Delay the menu change so that the user has some time to move the mouse over other items without the menu
      // changing to their submenu.
      this.mouseOverTimeout = window.setTimeout(() => this.setSubMenu(addType), 50);
    }
  }
}
