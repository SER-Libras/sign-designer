import { TestBed } from '@angular/core/testing';
import { type AddMenuCategory } from '../../../../services/grapheme-specs/grapheme.interface';
import { AddGraphemeMenu } from './add-grapheme-menu';

describe('AddGraphemeMenu', () => {
  it('should render items with localized aria-labels for all five categories and emit selection', () => {
    const cases: readonly { category: Exclude<AddMenuCategory, 'plane'>, labelPrefix: string }[] = [
      { category: 'handconf', labelPrefix: 'Adicionar configuração de mão ' },
      { category: 'movement', labelPrefix: 'Adicionar movimento ' },
      { category: 'attach', labelPrefix: 'Adicionar anexo ' },
      { category: 'location', labelPrefix: 'Adicionar locação ' },
      { category: 'faceexp', labelPrefix: 'Adicionar expressão facial ' },
    ];

    for (const testCase of cases) {
      const fixture = TestBed.createComponent(AddGraphemeMenu);
      fixture.componentRef.setInput('category', testCase.category);

      let emitted: { category: AddMenuCategory, id: number } | undefined;
      fixture.componentInstance.itemSelected.subscribe((value) => {
        emitted = value;
      });
      fixture.detectChanges();

      const buttons: HTMLButtonElement[] = Array.from(fixture.nativeElement.querySelectorAll('button'));
      expect(buttons.length).toBeGreaterThan(0);
      expect(buttons[0].getAttribute('aria-label')?.startsWith(testCase.labelPrefix)).toBe(true);

      buttons[0].click();
      expect(emitted?.category).toBe(testCase.category);
    }
  });
});
