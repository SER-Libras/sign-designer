import { Component, inject } from '@angular/core';
import { TransformService } from '../../../../services/transform/transform';

/**
 * Renders transient transformation guides: X/Y axis constraint lines,
 * dashed rotation radius line, and custom SVG rotation cursor.
 */
@Component({
  selector: 'app-rotation-gizmo',
  templateUrl: './rotation-gizmo.html',
  styleUrl: './rotation-gizmo.scss',
})
export class RotationGizmo {
  protected readonly transformService = inject(TransformService);
}
