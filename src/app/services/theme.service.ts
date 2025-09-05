import { Injectable } from '@angular/core';
import { MediaMatcher, BreakpointObserver } from '@angular/cdk/layout';

@Injectable({
  providedIn: 'root'
})
export class ThemeService {
  public theme: 'light' | 'dark' = 'dark';

  constructor(private mediaMatcher: MediaMatcher, private breakpointObserver: BreakpointObserver) {
    this.theme = this.mediaMatcher.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';

    this.breakpointObserver.observe(['(prefers-color-scheme: dark)']).subscribe(result => {
      if (result.matches) {
        this.theme = 'dark';
      } else {
        this.theme = 'light';
      }
    });
  }
}
