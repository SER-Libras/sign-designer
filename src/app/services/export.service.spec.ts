import { TestBed } from '@angular/core/testing';

import { ExportService } from './export.service';

describe('ExportService', () => {
  let service: ExportService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(ExportService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('should replace CSS color variables with standalone hex colors on export', () => {
    const input = '<svg><path style="stroke:var(--color-stroke);fill:none"/><circle style="fill:var(--color-movement)"/></svg>';
    const resolved = service.resolveExportColors(input);
    expect(resolved).toContain('stroke:#000000');
    expect(resolved).toContain('fill:#ff0000');
    expect(resolved).not.toContain('var(--color-');
  });
});
