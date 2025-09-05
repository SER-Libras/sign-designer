import { TestBed } from '@angular/core/testing';

import { GraphemesService } from './graphemes.service';

describe('GraphemesService', () => {
  let service: GraphemesService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(GraphemesService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });
});
