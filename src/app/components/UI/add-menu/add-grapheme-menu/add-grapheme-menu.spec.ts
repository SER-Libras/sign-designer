import { TestBed } from '@angular/core/testing';
import { AddGraphemeMenu } from './add-grapheme-menu';

describe('AddGraphemeMenu', () => {
  it('should render handconf catalog items and emit selection', () => {
    const fixture = TestBed.createComponent(AddGraphemeMenu);
    fixture.componentRef.setInput('category', 'handconf');
    let emitted: { category: string, id: number } | undefined;
    fixture.componentInstance.itemSelected.subscribe((value) => {
      emitted = value;
    });
    fixture.detectChanges();

    const firstButton: HTMLButtonElement = fixture.nativeElement.querySelector('button[role="menuitem"]');
    expect(firstButton).toBeTruthy();
    firstButton.click();
    expect(emitted).toEqual({ category: 'handconf', id: 1 });
  });
});
