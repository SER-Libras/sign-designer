import { TestBed } from '@angular/core/testing';
import { AddTypeMenu } from './add-type-menu';

describe('AddTypeMenu', () => {
  it('should emit plane directly when clicking Plano', () => {
    const fixture = TestBed.createComponent(AddTypeMenu);
    let emitted: { category: string, id: number } | undefined;
    fixture.componentInstance.itemSelected.subscribe((value) => {
      emitted = value;
    });
    fixture.detectChanges();

    const buttons: HTMLButtonElement[] = Array.from(
      fixture.nativeElement.querySelectorAll('button.add-type-item'),
    );
    const planeButton = buttons.find((button) => button.textContent?.includes('Plano'));
    expect(planeButton).toBeTruthy();

    planeButton!.click();
    expect(emitted).toEqual({ category: 'plane', id: -1 });
  });
});
