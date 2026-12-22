import { Component, OnInit, ViewChild, ViewChildren, ElementRef, HostListener, Renderer2, ChangeDetectorRef, QueryList, isDevMode, Inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import interact from 'interactjs';
import { GraphemesService } from './services/graphemes/graphemes.service';
import { ExportService } from './services/export.service';
import { UndoService, Action } from './services/undo.service';
import { HandconfGrapheme } from './services/graphemes/models/handconf.model';
import { LocationGrapheme } from './services/graphemes/models/location.model';
import { HeadGrapheme } from './services/graphemes/models/head.model';
import { MovementGrapheme } from './services/graphemes/models/movement.model';
import { PlaneGrapheme } from './services/graphemes/models/plane.model';
import { CommonModule } from '@angular/common';
import { AddTypeComponent } from './components/add-type/add-type.component';
import { AddMenuComponent } from './components/add-menu/add-menu.component';
import { ThemeService } from './services/theme.service';
import { ShortcutsService } from './services/shortcuts.service';

@Component({
    selector: 'app-root',
    imports: [RouterOutlet, CommonModule, AddTypeComponent, AddMenuComponent],
    templateUrl: './app.component.html',
    styleUrl: './app.component.scss'
})
export class AppComponent implements OnInit { 
  private static readonly HOLD_THRESHOLD_MS: number = 500;
  private static readonly MAX_SCALE: number = 1000.0;
  private static readonly MIN_SCALE: number = 0.001;
  private static readonly MIN_PANEL_SIZE: number = 10;
  private static readonly ROTATION_CURSOR_SIZE_PX: number = 49;
  private static readonly UNROTATABLE_ERROR_MESSAGE: string = 'Only handconf, movement, and plane graphemes can be rotated.'
  private static readonly UNFLIPPABLE_ERROR_MESSAGE: string = 'Only handconf and movement graphemes can be flipped.'
  private static readonly INVALID_FIELD_ERROR_MESSAGE: string = 'Invalid layer field input.';

  protected readonly LIGHT_THEME_FILL_COLOR: string = '#000000';
  protected readonly LIGHT_THEME_OUTLINE_COLOR: string = '#ffffff';
  protected readonly DARK_THEME_FILL_COLOR: string = '#e5e5e5';
  protected readonly DARK_THEME_OUTLINE_COLOR: string = '#121212';

  @ViewChild('designerCanvas') designerCanvas!: ElementRef;
  @ViewChild('addGraphemeButton') addGraphemeButton!: ElementRef;
  @ViewChild('addTypeMenu') addTypeMenu!: ElementRef;
  @ViewChild('addAttachMenu') addAttachMenu!: ElementRef;
  @ViewChild('mainSelectionBoundingBox') mainSelectionBoundingBox!: ElementRef;
  @ViewChild('addAttachToolbarButton') addAttachToolbarButton!: ElementRef;
  @ViewChildren('panelLayerAddAttachButton') panelLayerAddAttachButtons!: QueryList<ElementRef>;
  @HostListener('window:resize')
  onResize() {
    this.renderUI();
    
    // Adapt the canvas to the view when the window is resized.
    // Changes are detected so that the changes from renderUI are applied to the DOM before the adaptCanvasToView and
    // panCanvasCenterTo run since they observe the size of the canvas in the DOM.
    this.cdr.detectChanges();
    
    this.adaptCanvasToView();
    this.panCanvasCenterTo(this.canvasCenterX, this.canvasCenterY);
    
    this.renderAllGraphemes();

    if (this.rotating) {
      this.renderRotationIndicators();
    }
  }

  protected mainSelection: number = -1;
  protected attachSelection: number = -1;
  protected selectedGraphemes: number[] = [];
  private scale: number = 1;
  private canvasViewOffsetX: number = 0;
  private canvasViewOffsetY: number = 0;
  private canvasCenterX: number = NaN;
  private canvasCenterY: number = NaN;
  private preferredPanelSize: number = NaN;
  protected panelHidden: boolean = false;
  protected rotating: boolean = false;
  protected showRotationCursor: boolean = false;
  private actions: Action[] = [];
  protected addGraphemeMenuOpen: boolean = false;
  private addGraphemeMenuInteraction: 'keyboard' | 'button' = 'button';
  private addMenuX: number = NaN;
  private addMenuY: number = NaN;
  protected addAttachMenuOpen: boolean = false;
  protected draggingLayerField: boolean = false;
  protected addAttachMenuHeight: number = NaN;

  // TEMPORARY: To be replaced by the proper setting when settings are implemented.
  private allowCursorReplacement: boolean = true;

  constructor(protected graphemesService: GraphemesService, private undoService: UndoService, private exportService: ExportService, protected themeService: ThemeService, private shortcutsService: ShortcutsService, private renderer2: Renderer2, private cdr: ChangeDetectorRef) { }

  ngOnInit() {
    if (typeof document !== 'undefined') { // Don't run client code on the server.
      if (window.innerHeight > window.innerWidth) {
        this.preferredPanelSize = window.innerHeight * 0.4;
      } else {
        this.preferredPanelSize = window.innerWidth * 0.3;
      }
      
      this.renderUI();
      this.adaptCanvasToView();
      
      this.graphemesService.addHandconfGrapheme(13, 0, 0);
      this.selectOnlyLastGrapheme();

      this.lookAtGrapheme(this.mainSelection, false);
      
      this.renderAllGraphemes();
      
      // Prevent the context menu from appearing when right clicking on the canvas.
      this.unlisteners.push(this.renderer2.listen('window', 'contextmenu', (event) => {
        event.preventDefault();
        event.stopPropagation();
      }));
      
      let dragging: boolean = false;
      let moveResidue: {x: number, y: number};
      let scaleCenter: {x: number, y: number} = {x: NaN, y: NaN};

      interact('.draggable')
      .draggable({
        listeners: {
          start: (event) => {
            dragging = true;
            moveResidue = {x: 0.0, y: 0.0};

            const currentInteraction = parseInt(event.target.getAttribute('index'));
            if (!this.graphemesService.graphemes[currentInteraction].locked) {
              // If the grapheme is in the selection keep it selected an make it the main selection. If not, only do
              // this if ctrl or shift are pressed.
              if (this.selectedGraphemes.includes(currentInteraction) || event.ctrlKey || event.metaKey || event.shiftKey) {
                this.selectMultipleGraphemes(currentInteraction, false);
              // If the grapheme is not in the selection, select only it unless ctrl is selected.
              } else {
                this.selectOnlyOneGrapheme(currentInteraction);
              }

              this.actions = [];

              // Create a undo action with the original position of the moves of all the selected graphemes.
              this.selectedGraphemes.forEach(selectedGrapheme => {
                if (!this.graphemesService.graphemes[selectedGrapheme].locked) {
                  this.actions.push({
                    index: selectedGrapheme,
                    type: 'move',
                    data: {
                      fromX: this.graphemesService.graphemes[selectedGrapheme].x,
                      fromY: this.graphemesService.graphemes[selectedGrapheme].y,
                      toX: NaN,
                      toY: NaN
                    }
                  });
                }
              });
            }
          },
          move: (event) => {
            const currentInteraction = parseInt(event.target.getAttribute('index'));

            const dx = event.dx / this.scale + moveResidue.x;
            const dy = event.dy / this.scale + moveResidue.y;

            const roundedDx = Math.round(dx);
            const roundedDy = Math.round(dy);

            moveResidue.x = dx - roundedDx;
            moveResidue.y = dy - roundedDy;

            // If the grapheme is not locked, move it.
            if (!this.graphemesService.graphemes[currentInteraction].locked) {
              this.selectedGraphemes.forEach((selectedGrapheme, index) => {
                if (!this.graphemesService.graphemes[selectedGrapheme].locked) {
                  this.graphemesService.graphemes[selectedGrapheme].moveRelative(roundedDx, roundedDy);
                  this.renderGrapheme(selectedGrapheme);
                } else {
                  this.deselectGrapheme(selectedGrapheme);
                }
              });
            // If the grapheme is locked, pan the canvas instead.
            } else {
              this.panCanvas(event.dx / this.scale, event.dy / this.scale);
              
              this.renderAllGraphemes();
            }
          },
          end: (event) => {
            dragging = false;

            // Put the final position in the undo action.
            this.actions.forEach(action => {
              if ('fromX' in action.data && 'fromY' in action.data) {
                action.data.toX = this.graphemesService.graphemes[action.index].x;
                action.data.toY = this.graphemesService.graphemes[action.index].y;
              }
            });

            this.undoService.push(this.actions);
            this.actions = [];
          }
        }
      })
      .on('tap', (event) => {
        if (!this.keyboardTransformMode) {
          // Only handle the tap event if it is not fired in conjunction with a hold event.
          if (event.dt < AppComponent.HOLD_THRESHOLD_MS) {
            const currentInteraction = parseInt(event.target.getAttribute('index'));
            let previousSelection: number = -1;

            // Add the current grapheme to selection if ctrl or shift are pressed.
            if (event.ctrlKey || event.metaKey || event.shiftKey) {
              previousSelection = this.mainSelection;
              this.selectMultipleGraphemes(currentInteraction);
              // Select only the current grapheme if it is not selected.
            } else {
              previousSelection = this.mainSelection;
              this.selectOnlyOneGrapheme(currentInteraction);
            }

            if (event.target.closest('.attach') !== null) {
              // Only select an attach if the head grapheme it belong to is already selected.
              if (previousSelection === this.mainSelection) {
                const attachId = parseInt(event.target.closest('.attach').getAttribute('attachId'));
                
                // Select the attach if the user clicks on an attach.
                if (this.attachSelection !== attachId || this.mainSelection !== currentInteraction) {
                  this.attachSelection = attachId;
                // Deselect the attach selection if the user clicks on the same attach again.
                } else {
                  this.attachSelection = -1;
                }
                
                this.renderGrapheme(currentInteraction);
              } else {
                this.attachSelection = -1;
                this.renderGrapheme(currentInteraction);
              }
            } else {
              // Deselect the attach selection if the user clicks on a grapheme that is not an attach.
              this.attachSelection = -1;
              this.renderGrapheme(currentInteraction);
            }
          }
        }

        event.stopPropagation();
      })
      .on('hold', (event) => {
        // Add the grapheme to the selection when the user holds over it.
        const currentInteraction = parseInt(event.target.getAttribute('index'));
        this.selectMultipleGraphemes(currentInteraction);

        event.stopPropagation();
        event.preventDefault();
      }).gesturable({
        listeners: {
          // Zoom with pinch gesture and pan with two fingers.
          move: (event) => {
            if (!dragging) {
              this.panCanvas(event.dx / this.scale, event.dy / this.scale);
              this.zoomClientCoordinates(1 + event.ds, event.clientX, event.clientY);
              
              this.renderAllGraphemes();
            }
          }
        }
      })

      let rotationCenter: {x: number, y: number} = {x: 0, y: 0};
      let initialCursorAngle: number = 0.0;
      let angleDelta: number = 0.0;

      interact('.rotation-handle')
      .draggable({
        listeners: {
          start: (event) => {
            dragging = true;
            this.rotating = true;

            // HACK: For some reason interactjs does not expose the pointerType property in the event, so it is accessed
            // through the private _interaction property instead.
            if (!(event._interaction.pointerType === 'touch')) {
              this.useRotationCursor();
            }

            this.actions = [];
            
            // Create an undo action with the original rotation of all the selected graphemes.
            this.selectedGraphemes.forEach(selectedGrapheme => {
              const selectedGraphemeInstance = this.graphemesService.graphemes[selectedGrapheme];
              
              if ((selectedGraphemeInstance.rotatable) && !selectedGraphemeInstance.locked) {
                this.actions.push({
                  index: selectedGrapheme,
                  type: 'changeAngle',
                  data: {
                    oldAngle: this.graphemesService.graphemes[selectedGrapheme].rotation,
                    newAngle: NaN
                  }
                });
              }
            });

            rotationCenter = this.graphemeCoordinatesToClientCoordinates(this.graphemesService.graphemes[this.mainSelection].x, this.graphemesService.graphemes[this.mainSelection].y);

            /*
            Calculate the initial angle from the cursor to the center so that the transformation can be the delta between
            that angle and the angle formed by dragging the rotation handle. This avoids a jump in the rotation as
            movement starts since the initial angle between the cursor and the center is usually not 0.
            */
            initialCursorAngle = Math.atan2(event.clientY - rotationCenter.y, event.clientX - rotationCenter.x) * 180 / Math.PI;

            this.renderRotationIndicators();

            this.rotationSnapKeyDownUnlistener = this.renderer2.listen('document', 'keydown', (event) => {
              this.keyDownRotationHandler(event, initialCursorAngle, rotationCenter);
            });

            this.rotationSnapKeyUpUnlistener = this.renderer2.listen('document', 'keyup', (event) => {
              this.keyUpRotationHandler(event, initialCursorAngle, rotationCenter);
            });

            event.stopPropagation();
          },
          move: (event) => {
            let angle: number = Math.atan2(event.clientY - rotationCenter.y, event.clientX - rotationCenter.x) * 180 / Math.PI;
            let snapAngle = NaN;
            
            angleDelta = angle - initialCursorAngle;

            if (event.ctrlKey || event.metaKey) {
              snapAngle = 5;
            } else if (event.shiftKey) {
              snapAngle = 45;
            } else if (event.altKey) {
              snapAngle = 90;
            }

            this.actions.forEach(action => {
              if ('oldAngle' in action.data && !this.graphemesService.graphemes[action.index].locked) {
                let newAngle: number;
                
                if (!isNaN(snapAngle)) {
                  newAngle = Math.round((action.data.oldAngle + angleDelta) / snapAngle) * snapAngle;
                } else {
                  newAngle = action.data.oldAngle + angleDelta;
                }
                
                if (this.graphemesService.graphemes[action.index] instanceof HandconfGrapheme) {
                  (this.graphemesService.graphemes[action.index] as HandconfGrapheme).setRotation(newAngle);
                } else if (this.graphemesService.graphemes[action.index] instanceof MovementGrapheme) {
                  (this.graphemesService.graphemes[action.index] as MovementGrapheme).setRotation(newAngle);
                } else if (this.graphemesService.graphemes[action.index] instanceof PlaneGrapheme) {
                  (this.graphemesService.graphemes[action.index] as PlaneGrapheme).setRotation(newAngle);
                } else {
                  throw new Error(AppComponent.UNROTATABLE_ERROR_MESSAGE);
                }
              }
              
              this.renderGrapheme(action.index);
            });

            this.renderRotationIndicators();

            event.stopPropagation();
          },
          end: (event) => {
            dragging = false;
            this.rotating = false;
            
            // HACK: For some reason interactjs does not expose the pointerType property in the event, so it is accessed
            // through the private _interaction property instead.
            if (!(event._interaction.pointerType === 'touch')) {
              this.resetRotationCursor();
            }

            this.actions.forEach(action => {
              if ('oldAngle' in action.data) {
                action.data.newAngle = (this.graphemesService.graphemes[action.index]).rotation;
              }
            });

            this.undoService.push(this.actions);
            this.actions = [];
            this.rotationSnapKeyDownUnlistener?.();
            this.rotationSnapKeyUpUnlistener?.();

            event.stopPropagation();
          }
        }
      })
      .on('tap', (event) => {
        // Only handle the tap event if it is not fired in conjunction with a hold event.
        if (event.dt < AppComponent.HOLD_THRESHOLD_MS) {
          this.actions = [];
          
          this.selectedGraphemes.forEach(selectedGrapheme => {
            if (this.graphemesService.graphemes[selectedGrapheme].rotatable) {
              // Rotate all selected graphemes that are not locked to snap to the nearest 5 or 45 degree angle.
              if (!this.graphemesService.graphemes[selectedGrapheme].locked) {
                const originalAngle = this.graphemesService.graphemes[selectedGrapheme].rotation;

                let snapAngle = NaN;

                // Snap to 45 degrees if shift is pressed.
                if (event.shiftKey) {
                  snapAngle = 45;
                // Snap to 5 degrees otherwise.
                } else {
                  snapAngle = 5;
                }

                // Rotate the grapheme clockwise to snap to the nearest 5 or 45 degree angle.
                const newAngle = Math.floor((originalAngle + snapAngle) / snapAngle) * snapAngle;
                
                if (this.graphemesService.graphemes[selectedGrapheme] instanceof HandconfGrapheme) {
                  (this.graphemesService.graphemes[selectedGrapheme] as HandconfGrapheme).setRotation(newAngle);
                } else if (this.graphemesService.graphemes[selectedGrapheme] instanceof MovementGrapheme) {
                  (this.graphemesService.graphemes[selectedGrapheme] as MovementGrapheme).setRotation(newAngle);
                } else if (this.graphemesService.graphemes[selectedGrapheme] instanceof PlaneGrapheme) {
                  (this.graphemesService.graphemes[selectedGrapheme] as PlaneGrapheme).setRotation(newAngle);
                } else {
                  throw new Error(AppComponent.UNROTATABLE_ERROR_MESSAGE);
                }
                
                this.renderGrapheme(selectedGrapheme);
                
                this.actions.push({
                  index: selectedGrapheme,
                  type: 'changeAngle',
                  data: {
                    oldAngle: originalAngle,
                    newAngle: newAngle
                  }
                });
              }
            }
          });

          this.undoService.push(this.actions);
          this.actions = [];
        }

        event.stopPropagation();
      })
      .on('hold', (event) => {
        this.actions = [];
        
        this.selectedGraphemes.forEach(selectedGrapheme => {
          if (this.graphemesService.graphemes[selectedGrapheme].rotatable) {
            // Rotate all selected graphemes that are not locked to snap to the nearest 45 degree angle.
            if (!this.graphemesService.graphemes[selectedGrapheme].locked) {
              const originalAngle = this.graphemesService.graphemes[selectedGrapheme].rotation;

              // Rotate the grapheme clockwise to snap to the nearest 45 degree angle.
              const newAngle = Math.floor((originalAngle + 45) / 45) * 45;
              
              if (this.graphemesService.graphemes[selectedGrapheme] instanceof HandconfGrapheme) {
                (this.graphemesService.graphemes[selectedGrapheme] as HandconfGrapheme).setRotation(newAngle);
              } else if (this.graphemesService.graphemes[selectedGrapheme] instanceof MovementGrapheme) {
                (this.graphemesService.graphemes[selectedGrapheme] as MovementGrapheme).setRotation(newAngle);
              } else if (this.graphemesService.graphemes[selectedGrapheme] instanceof PlaneGrapheme) {
                (this.graphemesService.graphemes[selectedGrapheme] as PlaneGrapheme).setRotation(newAngle);
              } else {
                throw new Error(AppComponent.UNROTATABLE_ERROR_MESSAGE);
              }
              
              this.renderGrapheme(selectedGrapheme);
              
              this.actions.push({
                index: selectedGrapheme,
                type: 'changeAngle',
                data: {
                  oldAngle: originalAngle,
                  newAngle: newAngle
                }
              });
            }
          }
        });

        this.undoService.push(this.actions);
        this.actions = [];
      })
      .styleCursor(false);
      
      interact('.flip-button')
      .on('tap', (event) => {
        this.flipSelectedGraphemesWithUndo();

        this.renderAllGraphemes();
        event.stopPropagation();
      })
      .styleCursor(false);

      interact('.lock-button')
      .on('tap', (event) => {
        this.actions = [];

        // Set the lock state of the main selection to the opposite of its current lock state, this will drive the lock state of all selected graphemes.
        const newLock = this.graphemesService.graphemes[this.mainSelection].toggleLocked();
        
        this.renderGrapheme(this.mainSelection);
        
        this.actions.push({
          index: this.mainSelection,
          type: 'lock',
          data: {
            newLock: newLock
          }
        });

        // Set the lock state of all selected graphemes to the same lock state as the main selection.
        this.selectedGraphemes.forEach(selectedGrapheme => {
          if (!(selectedGrapheme === this.mainSelection)) {
            this.graphemesService.graphemes[selectedGrapheme].setLocked(newLock);
            this.renderGrapheme(selectedGrapheme);
            
            this.actions.push({
              index: selectedGrapheme,
              type: 'lock',
              data: {
                newLock: newLock
              }
            });
          }
        });

        this.undoService.push(this.actions);
        this.actions = [];

        event.stopPropagation();
      })
      .styleCursor(false);

      interact('.duplicate-button')
      .on('tap', (event) => {
        this.duplicateSelectedGraphemesWithUndo();
        this.renderAllGraphemes();

        event.stopPropagation();
      })
      .styleCursor(false);

      interact('.delete-button')
      .on('tap', (event) => {
        this.actions = [];

        // Delete all selected graphemes that are not locked.
        this.selectedGraphemes.forEach(selectedGrapheme => {
          if (!this.graphemesService.graphemes[selectedGrapheme].locked) {
            this.graphemesService.deleteGrapheme(selectedGrapheme);

            this.actions.push({
              type: 'delete',
              index: selectedGrapheme,
              data: {
                replacedBy: -1
              }
            });
            
            this.deselectGrapheme(selectedGrapheme);
            this.designerCanvas.nativeElement.focus();
          }
        });

        this.undoService.push(this.actions);
        this.actions = [];
      })
      .styleCursor(false);

      interact('.add-attach-button')
      .on('tap', (event) => {        
        if (!this.addAttachMenuOpen) {
          const addAttachToolbarButtonRect = this.addAttachToolbarButton.nativeElement.getBoundingClientRect();
          this.openAddAttachMenu(addAttachToolbarButtonRect.right, addAttachToolbarButtonRect.top);
        } else {
          this.closeAddAttachMenu();
        }
        
        event.stopPropagation();
        this.cdr.detectChanges();
      })
      .styleCursor(false);
      
      interact('.delete-attach-button')
      .on('tap', (event) => {
        this.removeAttachWithUndo(this.mainSelection, this.attachSelection);

        this.attachSelection = -1;

        this.renderMainSelection();

        event.stopPropagation();
      })
      .styleCursor(false);

      interact('.designer-canvas')
      .draggable({
        listeners: {
          move: (event) => {
            if (!dragging && !this.keyboardTransformMode) {
              this.panCanvas(event.dx / this.scale, event.dy / this.scale);
  
              this.renderAllGraphemes();
            }
          }
        }
      }).on('tap', (event) => {
        if (!this.keyboardTransformMode) {
          // Deselect the currently selected grapheme when the user clicks outside any grapheme into the canvas.
          this.selectOnlyOneGrapheme(-1);

          window.focus();
        }
      }).gesturable({
        listeners: {
          // Zoom with pinch gesture and pan with two fingers.
          move: (event) => {
            if (!dragging) {
              this.panCanvas(event.dx / this.scale, event.dy / this.scale);
              this.zoomClientCoordinates(1 + event.ds, event.clientX, event.clientY);
              
              this.renderAllGraphemes();
            }
          }
        }
      }).styleCursor(false);

      let originalPreferredPanelSize: number = NaN;

      interact('.panel-resize-border')
      .draggable({
        listeners: {
          start: (event) => {
            dragging = true;
            originalPreferredPanelSize = this.preferredPanelSize;
          },
          move: (event) => {
            this.preferredPanelSize -= this.panelMode === 'portrait' ? event.dy : event.dx;

            if (this.preferredPanelSize <= AppComponent.MIN_PANEL_SIZE) {
              this.panelHidden = true;
            } else {
              this.panelHidden = false;
            }

            if (this.preferredPanelSize > (this.panelMode === 'portrait' ? window.innerHeight : window.innerWidth) - AppComponent.MIN_PANEL_SIZE) {
              this.preferredPanelSize = (this.panelMode === 'portrait' ? window.innerHeight : window.innerWidth) - AppComponent.MIN_PANEL_SIZE;
            }

            this.renderUI();
            this.renderAllGraphemes();
          },
          end: (event) => {
            dragging = false;

            if (this.panelHidden) {
              this.preferredPanelSize = originalPreferredPanelSize;
              this.renderUI();
            }
          }
        }
      })
      .on('tap', (event) => {
        this.hidePanel();
      })
      .styleCursor(false);

      interact('.panel-layer')
      .on('tap', (event) => {
        if (!this.keyboardTransformMode) {
          // Only handle the tap event if it is not fired in conjunction with a hold event.
          if (event.dt < AppComponent.HOLD_THRESHOLD_MS) {
            const currentInteraction = parseInt(event.target.closest('.panel-layer').getAttribute('index'));

            // Add the current grapheme to selection if ctrl is pressed.
            if (event.ctrlKey || event.metaKey) {
              this.selectMultipleGraphemes(currentInteraction);
              // Select only the current grapheme if it is not selected.
            } else {
              this.selectOnlyOneGrapheme(currentInteraction);
            }
          }
        }
      })
      .on('hold', (event) => {
        // Add the grapheme to the selection when the user holds on it.
        const currentInteraction = parseInt(event.target.closest('.panel-layer').getAttribute('index'));
        this.selectMultipleGraphemes(currentInteraction);
      })
      .on('doubletap', (event) => {
        // Only handle the double tap event if the user hasn't just pressed a button on the layer.
        if (Date.now() - this.lastPanelButtonPress > AppComponent.HOLD_THRESHOLD_MS) {
          // Look at a grapheme when the user double taps it.
          const currentInteraction = parseInt(event.target.closest('.panel-layer').getAttribute('index'));
          this.lookAtGrapheme(currentInteraction);
        }
      })
      .styleCursor(false);

      let panelInputStartX = NaN;
      let originalGraphemeX = NaN;
      let originalGraphemeY = NaN;
      let originalGraphemeRotation = NaN;
      let inputType: 'x' | 'y' | 'rot';

      interact('.panel-layer-field')
      .draggable({
        listeners: {
          start: (event) => {
            const currentInteraction = parseInt(event.target.closest('.panel-layer').getAttribute('index'));
            dragging = true;
            this.draggingLayerField = true;
            
            if (!this.graphemesService.graphemes[currentInteraction].locked) {
              inputType = event.target.getAttribute('inputType') as 'x' | 'y' | 'rot';
              
              originalGraphemeX = this.graphemesService.graphemes[currentInteraction].x;
              originalGraphemeY = this.graphemesService.graphemes[currentInteraction].y;
              originalGraphemeRotation = this.graphemesService.graphemes[currentInteraction].rotation;
              
              panelInputStartX = event.clientX;

              this.selectOnlyOneGrapheme(currentInteraction);

              this.actions = [];

              if (inputType === 'x' || inputType === 'y') {
                this.actions = [{
                  index: currentInteraction,
                  type: 'move',
                  data: {
                    fromX: originalGraphemeX,
                    fromY: originalGraphemeY,
                    toX: NaN,
                    toY: NaN
                  }
                }];
              } else if (inputType === 'rot') {
                this.actions = [{
                  index: currentInteraction,
                  type: 'changeAngle',
                  data: {
                    oldAngle: this.graphemesService.graphemes[currentInteraction].rotation,
                    newAngle: NaN
                  }
                }];
              }
            }
          },
          move: (event) => {
            const currentInteraction = parseInt(event.target.closest('.panel-layer').getAttribute('index'));

            if (!this.graphemesService.graphemes[currentInteraction].locked) {
              if (inputType === 'x' || inputType === 'y') {
                if (inputType === 'x') {
                  this.graphemesService.graphemes[currentInteraction].moveTo( originalGraphemeX + (event.clientX - panelInputStartX) / this.scale, originalGraphemeY);
                } else if (inputType === 'y') {
                  this.graphemesService.graphemes[currentInteraction].moveTo(originalGraphemeX, originalGraphemeY + (event.clientX - panelInputStartX) / this.scale);
                }

                if ('fromX' in this.actions[0].data && 'fromY' in this.actions[0].data) {
                  if (inputType === 'x') {
                    this.actions[0].data.toX = this.graphemesService.graphemes[currentInteraction].x;
                    this.actions[0].data.toY = originalGraphemeY;
                  } else if (inputType === 'y') {
                    this.actions[0].data.toY = this.graphemesService.graphemes[currentInteraction].y;
                    this.actions[0].data.toX = originalGraphemeX;
                  }
                }
              } else if (inputType === 'rot') {
                const newAngle = originalGraphemeRotation + (event.clientX - panelInputStartX) / 5;
                
                if (this.graphemesService.graphemes[currentInteraction] instanceof HandconfGrapheme) {
                  (this.graphemesService.graphemes[currentInteraction] as HandconfGrapheme).setRotation(newAngle);
                } else if (this.graphemesService.graphemes[currentInteraction] instanceof MovementGrapheme) {
                  (this.graphemesService.graphemes[currentInteraction] as MovementGrapheme).setRotation(newAngle);
                } else if (this.graphemesService.graphemes[currentInteraction] instanceof PlaneGrapheme) {
                  (this.graphemesService.graphemes[currentInteraction] as PlaneGrapheme).setRotation(newAngle);
                } else {
                  throw new Error(AppComponent.UNROTATABLE_ERROR_MESSAGE);
                }

                if ('oldAngle' in this.actions[0].data) {
                  this.actions[0].data.newAngle = newAngle;
                }
              }

              this.renderGrapheme(currentInteraction);
            }
          },
          end: (event) => {
            dragging = false;
            this.draggingLayerField = false;

            if (!this.graphemesService.graphemes[this.mainSelection].locked) {
              if (inputType === 'x' || inputType === 'y') {
                if ('toX' in this.actions[0].data && 'fromX' in this.actions[0].data && 'toY' in this.actions[0].data && 'fromY' in this.actions[0].data) {
                  if (this.actions[0].data.toX != this.actions[0].data.fromX || this.actions[0].data.toY != this.actions[0].data.fromY) {
                    this.undoService.push(this.actions);
                  }
                }
              } else if (inputType === 'rot') {
                if ('oldAngle' in this.actions[0].data && 'newAngle' in this.actions[0].data) {
                  if (this.actions[0].data.oldAngle != this.actions[0].data.newAngle) {
                    this.undoService.push(this.actions);
                  }
                }
              }
  
              this.actions = [];
            }
          }
        }
      })
      .styleCursor(false);
    }
  }

  private unlisteners: (() => void)[] = [];
  private mouseX: number = 0;
  private mouseY: number = 0;
  protected allowXMotion: boolean = true;
  protected allowYMotion: boolean = true;
  private unconstrainedX: number = 0;
  private unconstrainedY: number = 0;
  protected axisLines: AxisLine[] = [];
  protected keyboardTransformMode: boolean = false;
  protected keyboardMoving: boolean = false;
  protected keyboardRotating: boolean = false;
  private rotationSnapKeyDownUnlistener: (() => void) | null = null;
  private rotationSnapKeyUpUnlistener: (() => void) | null = null;

  ngAfterViewInit() {
    if (typeof document !== 'undefined') { // Don't run the interact code on the server.
      this.unlisteners.push(this.renderer2.listen('document', 'wheel', (event: WheelEvent) => {
        // Do not modify the wheel event if an add menu is open.
        if (!this.addGraphemeMenuOpen && !this.addAttachMenuOpen) {
          if (this.clientCoordinateOverCanvas(event.clientX, event.clientY)) {
            // Zoom with mouse wheel while holding ctrl.
            if (event.ctrlKey || event.metaKey) {
              this.zoomClientCoordinates(event.deltaY > 0 ? 0.95 : 1.05, event.clientX, event.clientY);
              this.renderAllGraphemes();
            // Pan horizontally with mouse wheel while holding shift.
            } else if (event.shiftKey) {
              this.panCanvas(-event.deltaY / this.scale, 0);
              this.renderAllGraphemes();
            // Pan with mouse wheel; two-finger motion on a touchpad may cause horizontal or vertical panning, a scroll
            // wheel will only pan vertically.
            } else {
              this.panCanvas(-event.deltaX / this.scale, -event.deltaY / this.scale);
              
              this.renderAllGraphemes();
            }

            event.preventDefault();
          }
        }
      },
      { passive: false }));

      // Pan with middle mouse button
      let isScrollHoldPanning = false;
      let startX = 0;
      let startY = 0;

      this.unlisteners.push(this.renderer2.listen('document', 'pointerdown', (event) => {
        // Close the add menus when clicking outside of them.
        if (event.button === 0) {
          if (this.addGraphemeMenuOpen) {
            /*
            /* Do not close the add grapheme menu when clicking on it, add logic closes it and it shouldn't be closed when
            /* clicked on and a grapheme button isn't pressed.
            /*
            /* Clicking the add button can't close the add grapheme menu here since the add button opens the menu when
            /* it is clicked causing it to open again.
            */
            if (!this.addGraphemeButton.nativeElement.contains(event.target) &&!this.addTypeMenu.nativeElement.contains(event.target)) {
              this.closeAddGraphemeMenu();
            }
          }

          // Do not close the add attach menu when clicking on it for the same reason as in the add grapheme button.
          // Do not close the add attach menu when clicking on the add attach button as it would close the menu
          // immediately after opening it causing it not to appear.
          if (this.addAttachMenuOpen) {
            if (!this.addAttachMenu.nativeElement.contains(event.target) && event.target.closest('.add-attach-button') === null) {
              this.closeAddAttachMenu();
            }
          }
        }
      }));

      // Middle mouse button handling is done in the mousedown listener rather than the pointerdown listener since
      // pointerdown doesn't seem to fire with the middle mouse button.
      this.unlisteners.push(this.renderer2.listen('document', 'mousedown', (event) => {
        // Pan with middle mouse button
        if (event.button === 1) { // Middle mouse button
          // Check if the mouse is inside the canvas
          if (this.clientCoordinateOverCanvas(event.clientX, event.clientY)) {  
            isScrollHoldPanning = true;
            startX = event.clientX;
            startY = event.clientY;
            event.preventDefault();
          }
        }
      }));

      this.unlisteners.push(this.renderer2.listen('document', 'mouseup', (event) => {
        // Stop panning when releasing middle mouse button
        if (event.button === 1) {
          if (isScrollHoldPanning) {
            isScrollHoldPanning = false;
          }
        }
      }));

      let initialCursorAngle: number = 0;
      let initialX: number = 0;
      let initialY: number = 0;

      this.unlisteners.push(this.renderer2.listen('document', 'mousemove', (event) => {
        // Pan with mouse move while holding middle mouse button
        if (isScrollHoldPanning) {
          this.panCanvas((event.clientX - startX) / this.scale, (event.clientY - startY) / this.scale)
          
          startX = event.clientX;
          startY = event.clientY;
          this.renderAllGraphemes();
        }

        this.mouseX = event.clientX;
        this.mouseY = event.clientY;

        // Rotation initiated by pressing the R key
        if (this.keyboardRotating) {
          // HACK: interactjs interferes with the cursor when rotation is initiated with the cursor over a grapheme, so
          // the rotation cursor is set here on every move to make the OS cursor properly hidden in these cases.
          this.useRotationCursor();
          
          const rotationCenter = this.graphemeCoordinatesToClientCoordinates(this.graphemesService.graphemes[this.mainSelection].x, this.graphemesService.graphemes[this.mainSelection].y);
          const angle = Math.atan2(this.mouseY - rotationCenter.y, this.mouseX - rotationCenter.x) * 180 / Math.PI;
          const angleDelta = angle - initialCursorAngle;

          this.actions.forEach(action => {
            if (!this.graphemesService.graphemes[action.index].locked) {
              if ('oldAngle' in action.data) {
                let newAngle: number = 0;
                
                // Snap to 5 degrees if ctrl is pressed.
                if (event.ctrlKey || event.metaKey) {
                  newAngle = Math.round((action.data.oldAngle + angleDelta) / 5) * 5;
                // Snap to 45 degrees if shift is pressed.
                } else if (event.shiftKey) {
                  newAngle = Math.round((action.data.oldAngle + angleDelta) / 45) * 45;
                // Snap to 90 degrees if alt is pressed.
                } else if (event.altKey) {
                  newAngle = Math.round((action.data.oldAngle + angleDelta) / 90) * 90;
                // No snapping, just apply the angle delta.
                } else {
                  newAngle = action.data.oldAngle + angleDelta;
                }
                
                if (this.graphemesService.graphemes[action.index] instanceof HandconfGrapheme) {
                  (this.graphemesService.graphemes[action.index] as HandconfGrapheme).setRotation(newAngle);
                } else if (this.graphemesService.graphemes[action.index] instanceof MovementGrapheme) {
                  (this.graphemesService.graphemes[action.index] as MovementGrapheme).setRotation(newAngle);
                } else if (this.graphemesService.graphemes[action.index] instanceof PlaneGrapheme) {
                  (this.graphemesService.graphemes[action.index] as PlaneGrapheme).setRotation(newAngle);
                } else {
                  throw new Error(AppComponent.UNROTATABLE_ERROR_MESSAGE);
                }
                
                this.renderGrapheme(action.index);
              }
            }
          });

          this.renderRotationIndicators();
        }

        if (this.keyboardMoving) {
          const dx = this.mouseX - initialX;
          const dy = this.mouseY - initialY;

          this.actions.forEach(action => {
            if (!this.graphemesService.graphemes[action.index].locked) {
              this.moveGraphemeWithConstraints(action, dx, dy);
              this.renderGrapheme(action.index);
            }
          });
        }
      }));

      this.unlisteners.push(this.renderer2.listen('document', 'pointerup', (event) => {
        if (this.keyboardRotating) {
          // Cancel the rotation when pressing the right mouse button.
          if (event.button === 2) {
            this.cancelKeyboardRotation();
            
            event.preventDefault();
            event.stopPropagation();
          // Apply the rotation when pressing the left mouse button.
          } else if (event.button === 0) {
            this.applyKeyboardRotation();

            event.preventDefault();
            event.stopPropagation();
          }
        }

        if (this.keyboardMoving) {
          // Cancel the movement when releasing the right mouse button.
          if (event.button === 2) {
            this.cancelKeyboardMoving();

            event.preventDefault();
            event.stopPropagation();
          // Apply the movement when releasing the left mouse button.
          } else if (event.button === 0) {
            this.applyKeyboardMoving();

            event.preventDefault();
            event.stopPropagation();
          }
        }
      }));

      this.shortcutsService.register('move', (event: KeyboardEvent) => {
        if (this.selectedGraphemes.length > 0) {
          if (this.keyboardRotating) {
            this.cancelKeyboardRotation();
          }
          
          this.keyboardTransformMode = true;
          this.keyboardMoving = true;

          this.allowXMotion = true;
          this.allowYMotion = true;
          this.axisLines = [];

          initialX = this.mouseX;
          initialY = this.mouseY;

          this.actions = [];

          this.selectedGraphemes.forEach(selectedGrapheme => {
            this.actions.push({
              index: selectedGrapheme,
              type: 'move',
              data: {
                fromX: this.graphemesService.graphemes[selectedGrapheme].x,
                fromY: this.graphemesService.graphemes[selectedGrapheme].y,
                toX: NaN,
                toY: NaN
              }
            });
          });
        }
      });

      this.shortcutsService.register('constrainX', (event: KeyboardEvent) => {      
        if (this.keyboardTransformMode) {
          if (this.keyboardMoving) {
            // Constrain the movement to the X axis when pressing the X key when movement is unconstrained.
            if (this.allowXMotion && this.allowYMotion) {
              this.allowXMotion = true;
              this.allowYMotion = false;
            // Unconstrain movement when pressing the X key when movement is constrained to the X axis.
            } else if (this.allowXMotion && !this.allowYMotion) {
              this.allowXMotion = true;
              this.allowYMotion = true;
            // Constrain movement to the X axis when pressing the Z key when movement is constrained to the Y axis.
            } else if (!this.allowXMotion && this.allowYMotion) {
              this.allowXMotion = true;
              this.allowYMotion = false;
            }

            this.actions.forEach(action => {
              this.moveGraphemeWithConstraints(action, this.mouseX - initialX, this.mouseY - initialY);
              this.renderGrapheme(action.index);
            });
          }
        }
      });

      this.shortcutsService.register('constrainY', (event: KeyboardEvent) => {
        if (this.keyboardTransformMode) {
          if (this.keyboardMoving) {
            // Constrain the movement to the Y axis when pressing the Y key when movement is unconstrained.
            if (this.allowXMotion && this.allowYMotion) {
              this.allowXMotion = false;
              this.allowYMotion = true;
            // Constrain movement to the Y axis when pressing the Y key when movement is constrained to the X axis.
            } else if (this.allowXMotion && !this.allowYMotion) {
              this.allowXMotion = false;
              this.allowYMotion = true;
            // Unconstrain movement when pressing the Y key when movement is constrained to the Y axis.
            } else if (!this.allowXMotion && this.allowYMotion) {
              this.allowXMotion = true;
              this.allowYMotion = true;
            }

            this.actions.forEach(action => {
              this.moveGraphemeWithConstraints(action, this.mouseX - initialX, this.mouseY - initialY);
              this.renderGrapheme(action.index);
            });
          }
        }
      });

      this.shortcutsService.register('rotate', (event: KeyboardEvent) => {
        if (this.selectedGraphemes.length > 0 &&
        !this.rotating &&
        this.graphemesService.graphemes[this.mainSelection].rotatable
        ) {
          if (this.keyboardMoving) {
            this.cancelKeyboardMoving();
          }
          
          this.keyboardTransformMode = true;
          this.keyboardRotating = true;
          this.rotating = true;
          this.useRotationCursor();

          this.actions = [];

          const rotationCenter = this.graphemeCoordinatesToClientCoordinates(this.graphemesService.graphemes[this.mainSelection].x, this.graphemesService.graphemes[this.mainSelection].y);

          initialCursorAngle = Math.atan2(this.mouseY - rotationCenter.y, this.mouseX - rotationCenter.x) * 180 / Math.PI;

          this.renderRotationIndicators();

          this.selectedGraphemes.forEach(selectedGrapheme => {
            if (this.graphemesService.graphemes[selectedGrapheme].rotatable) {
              this.actions.push({
                index: selectedGrapheme,
                type: 'changeAngle',
                data: {
                  oldAngle: this.graphemesService.graphemes[selectedGrapheme].rotation,
                  newAngle: NaN
                }
              });
            }
          });

          this.rotationSnapKeyDownUnlistener = this.renderer2.listen('document', 'keydown', (event) => {
            this.keyDownRotationHandler(event, initialCursorAngle, rotationCenter);
          });

          this.rotationSnapKeyUpUnlistener = this.renderer2.listen('document', 'keyup', (event) => {
            this.keyUpRotationHandler(event, initialCursorAngle, rotationCenter);
          });
        }
      });

      this.shortcutsService.register('flip', (event: KeyboardEvent) => {
        this.flipSelectedGraphemesWithUndo();
        this.renderAllGraphemes();
      });

      this.shortcutsService.register('lock', (event: KeyboardEvent) => {
        this.actions = [];

        const newLock = this.graphemesService.graphemes[this.mainSelection].toggleLocked();

        this.renderGrapheme(this.mainSelection);

        this.actions.push({
          index: this.mainSelection,
          type: 'lock',
          data: {
            newLock: newLock
          }
        });

        this.selectedGraphemes.forEach(selectedGrapheme => {
          if (!(selectedGrapheme === this.mainSelection)) {
            this.graphemesService.graphemes[selectedGrapheme].setLocked(newLock);
            this.renderGrapheme(selectedGrapheme);
            
            this.actions.push({
              index: selectedGrapheme,
              type: 'lock',
              data: {
                newLock: newLock
              }
            });
          }
        });

        this.undoService.push(this.actions);
        this.actions = [];
      });

      this.shortcutsService.register('selectAll', (event: KeyboardEvent) => {
        this.selectAllGraphemes();
        this.renderAllGraphemes();
      });

      this.shortcutsService.register('delete', (event: KeyboardEvent) => {
        this.selectedGraphemes.forEach(selectedGrapheme => {
          if (!this.graphemesService.graphemes[selectedGrapheme].locked) {
            this.graphemesService.deleteGrapheme(selectedGrapheme);

            this.actions.push({
              type: 'delete',
              index: selectedGrapheme,
              data: {
                replacedBy: -1
              }
            });

            this.designerCanvas.nativeElement.focus();
          }
        });
        
        this.undoService.push(this.actions);
        this.actions = [];
        
        this.selectOnlyOneGrapheme(-1);

        this.renderAllGraphemes();
      });

      this.shortcutsService.register('cancel', (event: KeyboardEvent) => {
        if (this.keyboardRotating) {
          this.cancelKeyboardRotation();
        }
        
        if (this.keyboardMoving) {
          this.cancelKeyboardMoving();
        }
        
        if (this.addGraphemeMenuOpen) {
          this.closeAddGraphemeMenu();
        }
        
        if(this.addAttachMenu) {
          this.closeAddAttachMenu();
        }
      });

      this.shortcutsService.register('lookAtGrapheme', (event: KeyboardEvent) => {
        if (this.mainSelection != -1) {
          this.lookAtGrapheme(this.mainSelection);
        }
      });

      this.shortcutsService.register('apply', (event: KeyboardEvent) => {
        if (this.keyboardTransformMode) {
          if (this.keyboardRotating) {
            this.applyKeyboardRotation();
          }

          if (this.keyboardMoving) {
            this.applyKeyboardMoving();
          }
        }
      });

      this.shortcutsService.register('zoomIn', (event: KeyboardEvent) => {
        this.zoomClientCoordinates(1.25);
        this.renderAllGraphemes();
        
        event.preventDefault();
      });

      this.shortcutsService.register('zoomOut', (event: KeyboardEvent) => {
        this.zoomClientCoordinates(0.75);
        this.renderAllGraphemes();
        
        event.preventDefault();
      });

      this.shortcutsService.register('undo', (event: KeyboardEvent) => {
        event.preventDefault();
        const undoActions = this.undoService.undo();

        if (undoActions) {
          undoActions.forEach(undoAction => {
            if (undoAction.type == 'move' && 'fromX' in undoAction.data && 'fromY' in undoAction.data) {
              this.graphemesService.graphemes[undoAction.index].moveTo(undoAction.data.fromX, undoAction.data.fromY);
              this.renderGrapheme(undoAction.index);
            } else if (undoAction.type == 'changeAngle' && 'oldAngle' in undoAction.data) {
              if (this.graphemesService.graphemes[undoAction.index] instanceof HandconfGrapheme) {
                (this.graphemesService.graphemes[undoAction.index] as HandconfGrapheme).setRotation(undoAction.data.oldAngle);
              } else if (this.graphemesService.graphemes[undoAction.index] instanceof MovementGrapheme) {
                (this.graphemesService.graphemes[undoAction.index] as MovementGrapheme).setRotation(undoAction.data.oldAngle);
              } else if (this.graphemesService.graphemes[undoAction.index] instanceof PlaneGrapheme) {
                (this.graphemesService.graphemes[undoAction.index] as PlaneGrapheme).setRotation(undoAction.data.oldAngle);
              } else {
                throw new Error(AppComponent.UNROTATABLE_ERROR_MESSAGE);
              }
              
              this.renderGrapheme(undoAction.index);
            } else if (undoAction.type == 'flip' && 'newFlip' in undoAction.data) {
              if (this.graphemesService.graphemes[undoAction.index] instanceof HandconfGrapheme) {
                (this.graphemesService.graphemes[undoAction.index] as HandconfGrapheme).setFlipped(!undoAction.data.newFlip);
              } else if (this.graphemesService.graphemes[undoAction.index] instanceof MovementGrapheme) {
                (this.graphemesService.graphemes[undoAction.index] as MovementGrapheme).setFlipped(!undoAction.data.newFlip);
              } else {
                throw new Error(AppComponent.UNFLIPPABLE_ERROR_MESSAGE);
              }
              this.renderGrapheme(undoAction.index);
            } else if (undoAction.type == 'lock' && 'newLock' in undoAction.data) {
              this.graphemesService.graphemes[undoAction.index].setLocked(!undoAction.data.newLock);
              this.renderGrapheme(undoAction.index);
            } else if (undoAction.type == 'delete') {
              this.graphemesService.graphemes[undoAction.index].deleted = false;

              if ('replacedBy' in undoAction.data) {
                if (this.selectedGraphemes.includes(undoAction.data.replacedBy)) {
                  this.selectMultipleGraphemes(undoAction.index, false);
                }
              }
            } else if (undoAction.type == 'add') {
              this.graphemesService.deleteGrapheme(undoAction.index);
              
              if (this.selectedGraphemes.includes(undoAction.index)) {
                this.deselectGrapheme(undoAction.index);

                if ('replaces' in undoAction.data) {
                  if (undoAction.data.replaces != -1) {
                    this.selectMultipleGraphemes(undoAction.data.replaces, false);
                  }
                }
              }
              
              this.renderAllGraphemes();
            } else if (undoAction.type == 'addAttach' && 'attachId' in undoAction.data && typeof undoAction.data.attachId === 'number') {
              (this.graphemesService.graphemes[undoAction.index] as HeadGrapheme).removeAttach(undoAction.data.attachId);
              this.renderGrapheme(undoAction.index);
            } else if (undoAction.type == 'removeAttach' && 'attachId' in undoAction.data && typeof undoAction.data.attachId === 'number') {
              (this.graphemesService.graphemes[undoAction.index] as HeadGrapheme).addAttach(undoAction.data.attachId);
              this.renderGrapheme(undoAction.index);
            }
          });
        }
      });

      this.shortcutsService.register('redo', (event: KeyboardEvent) => {
        const redoActions = this.undoService.redo();

        if (redoActions) {
          redoActions.forEach(redoAction => {
            if (redoAction.type == 'move' && 'toX' in redoAction.data && 'toY' in redoAction.data) {
              this.graphemesService.graphemes[redoAction.index].moveTo(redoAction.data.toX, redoAction.data.toY);
            } else if (redoAction.type == 'changeAngle' && 'newAngle' in redoAction.data) {
              if (this.graphemesService.graphemes[redoAction.index] instanceof HandconfGrapheme) {
                (this.graphemesService.graphemes[redoAction.index] as HandconfGrapheme).setRotation(redoAction.data.newAngle);
              } else if (this.graphemesService.graphemes[redoAction.index] instanceof MovementGrapheme) {
                (this.graphemesService.graphemes[redoAction.index] as MovementGrapheme).setRotation(redoAction.data.newAngle);
              } else if (this.graphemesService.graphemes[redoAction.index] instanceof PlaneGrapheme) {
                (this.graphemesService.graphemes[redoAction.index] as PlaneGrapheme).setRotation(redoAction.data.newAngle);
              } else {
                throw new Error(AppComponent.UNROTATABLE_ERROR_MESSAGE);
              }
            } else if (redoAction.type == 'flip' && 'newFlip' in redoAction.data) {
              if (this.graphemesService.graphemes[redoAction.index] instanceof HandconfGrapheme) {
                (this.graphemesService.graphemes[redoAction.index] as HandconfGrapheme).setFlipped(redoAction.data.newFlip);
              } else if (this.graphemesService.graphemes[redoAction.index] instanceof MovementGrapheme) {
                (this.graphemesService.graphemes[redoAction.index] as MovementGrapheme).setFlipped(redoAction.data.newFlip);
              } else {
                throw new Error(AppComponent.UNFLIPPABLE_ERROR_MESSAGE);
              }
            } else if (redoAction.type == 'lock' && 'newLock' in redoAction.data) {
              this.graphemesService.graphemes[redoAction.index].setLocked(redoAction.data.newLock);
            } else if (redoAction.type == 'delete') {
              this.graphemesService.deleteGrapheme(redoAction.index);
              
              if ('replacedBy' in redoAction.data) {
                if (redoAction.data.replacedBy != -1) {
                  if (this.selectedGraphemes.includes(redoAction.index)) {
                    this.selectMultipleGraphemes(redoAction.index, false);
                  }
                }
                
                this.deselectGrapheme(redoAction.index);
              }
            } else if (redoAction.type == 'add') {
              this.graphemesService.graphemes[redoAction.index].deleted = false;

              if ('replaces' in redoAction.data) {
                if (redoAction.data.replaces != -1) {
                  if (this.selectedGraphemes.includes(redoAction.data.replaces)) {
                    this.selectMultipleGraphemes(redoAction.index, false);
                  }
                }
              }
            } else if (redoAction.type == 'addAttach' && 'attachId' in redoAction.data && typeof redoAction.data.attachId === 'number') {
              (this.graphemesService.graphemes[redoAction.index] as HeadGrapheme).addAttach(redoAction.data.attachId);
            } else if (redoAction.type == 'removeAttach' && 'attachId' in redoAction.data && typeof redoAction.data.attachId === 'number') {
              (this.graphemesService.graphemes[redoAction.index] as HeadGrapheme).removeAttach(redoAction.data.attachId);
            }
            
            this.renderGrapheme(redoAction.index);
          });
        }

        event.preventDefault();
      });
      
      this.shortcutsService.register('deselectAll', (event: KeyboardEvent) => {
        this.deselectAllGraphemes();
      });

      this.shortcutsService.register('selectAll', (event: KeyboardEvent) => {
        this.selectAllGraphemes();
      })

      this.shortcutsService.register('add', (event: KeyboardEvent) => {
        if (
        this.graphemesService.graphemes[this.mainSelection] instanceof HeadGrapheme &&
        this.clientCoordinateOverMainSelectionGrapheme(this.mouseX, this.mouseY) &&
        !this.graphemesService.graphemes[this.mainSelection].locked
        ) {
          this.closeAddGraphemeMenu();
          this.openAddAttachMenu(this.mouseX, this.mouseY);
        } else {
          this.closeAddAttachMenu();
          this.setAddMenuStyle(this.mouseX, this.mouseY);
          this.openAddGraphemeMenu('keyboard');
        }
        
        this.cdr.detectChanges();
        
        this.renderAllGraphemes();
        event.preventDefault();
      });

      this.shortcutsService.register('invertSelection', (event: KeyboardEvent) => {
        this.invertSelection();
        this.renderAllGraphemes();

        event.preventDefault();
      });

      this.shortcutsService.register('duplicate', (event: KeyboardEvent) => {
        this.duplicateSelectedGraphemesWithUndo();
        
        this.renderAllGraphemes();
        event.preventDefault();
      });

      this.shortcutsService.register('export', (event: KeyboardEvent) => {
        this.exportService.export();
        this.undoService.markNotDirty();

        event.preventDefault();
      });

      if (!isDevMode()) {
        this.renderer2.listen('window', 'beforeunload', (event) => {
          if (this.undoService.isDirty()) {
            event.returnValue = 'Existem mudanças não exportadas. Deseja realmente sair?';
            event.preventDefault();
          }
        });
      }
    }
  }

  protected canvasStyle: CanvasStyle = { 'width': 'auto', 'height': 'auto', 'top': 'auto', 'left': 'auto', 'bottom': 'auto' };
  protected panelStyle: PanelStyle = { 'width': 'auto', 'height': 'auto', 'top': 'auto', 'left': 'auto', 'right': 'auto', 'bottom': 'auto', "box-shadow": 'none', 'transform': 'translateX(100%)', 'display': 'none' }; // Display none is used to prevent the panel from being visible before the UI is rendered.
  protected panelResizeBorderStyle: PanelResizeBorderStyle = { 'width': 'auto', 'height': 'auto', 'top': 'auto', 'left': 'auto', 'cursor': 'auto' };
  protected panelShowButtonStyle: PanelShowButtonStyle = { 'top': 'auto', 'left': 'auto', 'width': 'auto', 'height': 'auto', 'border-top-left-radius': '0', 'border-top-right-radius': '0', 'border-bottom-left-radius': '0' };
  protected panelShowButtonIconStyle: PanelShowButtonIconStyle = { 'transform': 'scaleX(1) scaleY(1) rotate(0deg)' };
  protected panelLayersStyle: PanelLayersStyle = { 'height': 'auto' };
  protected panelMode: 'portrait' | 'landscape' = 'portrait';
  private lastPanelButtonPress: number = 0;

  private duplicateSelectedGraphemesWithUndo() {
    this.actions = [];

    const duplicateOffset = 50;
    let newMainSelection = -1;

    const graphemesToDuplicate = this.selectedGraphemes.slice();
    const originalMainSelection = this.mainSelection;

    graphemesToDuplicate.forEach(selectedGrapheme => {
      const grapheme = this.graphemesService.graphemes[selectedGrapheme];

      if (!this.graphemesService.graphemes[selectedGrapheme].locked) {
        if (grapheme instanceof HandconfGrapheme) {
          this.graphemesService.addHandconfGrapheme(grapheme.id, grapheme.x + duplicateOffset, grapheme.y + duplicateOffset, grapheme.rotation, grapheme.styleData.flipped);
        } else if (grapheme instanceof MovementGrapheme) {
          this.graphemesService.addMovementGrapheme(grapheme.id, grapheme.x + duplicateOffset, grapheme.y + duplicateOffset, grapheme.rotation);
        } else if (grapheme instanceof LocationGrapheme) {
          this.graphemesService.addLocationGrapheme(grapheme.id, grapheme.x + duplicateOffset, grapheme.y + duplicateOffset);
        } else if (grapheme instanceof PlaneGrapheme) {
          this.graphemesService.addPlaneGrapheme(grapheme.x + duplicateOffset, grapheme.y + duplicateOffset, grapheme.rotation);
        } else if (grapheme instanceof HeadGrapheme) {
          this.graphemesService.addHeadGrapheme(grapheme.x + duplicateOffset, grapheme.y + duplicateOffset);

          const newGrapheme = this.graphemesService.graphemes[this.graphemesService.graphemes.length - 1];

          grapheme.attachs.forEach(attach => {
            if (newGrapheme instanceof HeadGrapheme) {
              (newGrapheme as HeadGrapheme).addAttach(attach.id);
            } else {
              throw new Error('Only head graphemes can have attachs.');
            }
          });
        }
      }

      if (selectedGrapheme === originalMainSelection) {
        newMainSelection = this.graphemesService.graphemes.length - 1;
      }

      this.selectMultipleGraphemes(this.graphemesService.graphemes.length - 1);
      this.deselectGrapheme(selectedGrapheme);

      this.actions.push({
        type: 'add',
        index: this.graphemesService.graphemes.length - 1,
        data: {
          replaces: -1
        }
      });
    });

    this.selectMultipleGraphemes(newMainSelection, false);

    this.undoService.push(this.actions);
  }

  protected duplicateGraphemeWithUndo(graphemeId: number) {
    this.selectOnlyOneGrapheme(graphemeId);
    this.duplicateSelectedGraphemesWithUndo();
  }

  private renderUI() {
    // Portrait mode
    if (window.innerHeight > window.innerWidth) {
      this.panelMode = 'portrait';
      
      this.panelStyle = {
        'width': '100%',
        'height': `${this.preferredPanelSize}px`,
        'top': 'auto',
        'left': 'auto',
        'right': '0px',
        'bottom': '0px',
        'box-shadow': '0 2px 4px -1px rgba(0, 0, 0, 0.2), 0 4px 5px 0 rgba(0, 0, 0, 0.14), 0 1px 10px 0 rgba(0, 0, 0, 0.12)',
        'transform': this.panelHidden ? 'translateY(100%)' : 'translateY(0)',
        'display': 'flex',
      };

      this.panelResizeBorderStyle = {
        'width': '100%',
        'height': '1rem',
        'top': '-0.5rem',
        'left': '0px',
        'cursor': 'ns-resize'
      };

      this.canvasStyle = {
        'width': '100%',
        'height': `calc(100vh - ${this.panelHidden ? 0 : this.preferredPanelSize}px - 3rem)`,
        'top': '3rem',
        'left': '0px',
        'bottom': 'auto'
      };

      this.panelShowButtonStyle = {
        'top': '-1rem',
        'left': '0.5rem',
        'width': '2rem',
        'height': '1rem',
        'border-top-left-radius': '0.25rem',
        'border-top-right-radius': '0.25rem',
        'border-bottom-left-radius': '0',
      };

      this.panelShowButtonIconStyle = {
        'transform': `scaleX(1) scaleY(${this.panelHidden ? -1 : 1}) rotate(90deg)`
      }
    // Landscape mode
    } else {
      this.panelMode = 'landscape';
      
      this.panelStyle = {
        'width': `${this.preferredPanelSize}px`,
        'height': 'calc(100% - 3rem)',
        'top': 'auto',
        'left': 'auto',
        'right': '0px',
        'bottom': '0px',
        'box-shadow': '2px 0px 4px -1px rgba(0, 0, 0, 0.2), 4px 0px 5px 0 rgba(0, 0, 0, 0.14), 1px 0px 10px 0 rgba(0, 0, 0, 0.12)',
        'transform': this.panelHidden ? 'translateX(100%)' : 'translateX(0)',
        'display': 'flex'
      };

      this.panelResizeBorderStyle = {
        'width': '1rem',
        'height': '100%',
        'top': '0px',
        'left': '-0.5rem',
        'cursor': 'ew-resize'
      };

      this.canvasStyle = {
        'width': `calc(100% - ${this.panelHidden ? 0 : this.preferredPanelSize}px)`,
        'height': 'calc(100vh - 3rem)',
        'top': 'auto',
        'left': '0px',
        'bottom': '0px'
      };

      this.panelShowButtonStyle = {
        'width': '1rem',
        'height': '2rem',
        'top': '0.5rem',
        'left': '-1rem',
        'border-top-left-radius': '0.25rem',
        'border-top-right-radius': '0',
        'border-bottom-left-radius': '0.25rem',
      };

      this.panelShowButtonIconStyle = {
        'transform': `scaleX(${this.panelHidden ? -1 : 1}) scaleY(1) rotate(0deg)`
      };
    }

    if (this.panelMode == 'landscape') {
      this.panelLayersStyle = {
        'height': 'calc(100vh - 7rem)'
      }
    } else {
      this.panelLayersStyle = {
        'height': `calc(${this.preferredPanelSize}px - 5rem)`
      };
    }

    // Detect changes to apply the styles to the DOM so that the style is already applied when the canvas center is calculated.
    this.cdr.detectChanges();

    const canvasRect: DOMRect = this.designerCanvas.nativeElement.getBoundingClientRect();
    this.canvasCenterX = this.canvasViewOffsetX + canvasRect.width / 2 / this.scale;
    this.canvasCenterY = this.canvasViewOffsetY + canvasRect.height / 2 / this.scale;
  }

  private hidePanel() {
    this.panelHidden = true;
    this.renderUI();
  }

  private unhidePanel() {
    this.panelHidden = false;
    this.renderUI();
  }

  protected togglePanelHidden() {
    if (this.panelHidden) {
      this.unhidePanel();
    } else {
      this.hidePanel();
    }
  }

  protected addMenuStyle: AddMenuStyle = { 'top': 'auto', 'left': 'auto', 'right': 'auto' };
  protected addMenuWidth: number = 300;

  protected addGraphemeButtonHandler() {
    const addButtonRect: DOMRect = this.addGraphemeButton.nativeElement.getBoundingClientRect();
    const windowWidth: number = window.innerWidth;

    if (addButtonRect.left + this.addMenuWidth > windowWidth) {
      this.addMenuStyle = {
        'top': `calc(${addButtonRect.bottom}px + 0.25rem)`,
        'left': 'auto',
        'right': '0px'
      };
    } else {
      this.addMenuStyle = {
        'top': `calc(${addButtonRect.bottom}px + 0.25rem)`,
        'left': `${addButtonRect.left}px`,
        'right': 'auto'
      };
    }
    
    if (this.addGraphemeMenuOpen) {
      this.closeAddGraphemeMenu();
    } else {
      this.openAddGraphemeMenu('button');
    }
  }

  protected onMenuAddGrapheme: (id: number, type: 'handconf' | 'faceexp' | 'location' | 'movement' | 'attach' | 'plane') => void = (id: number, type: 'handconf' | 'faceexp' | 'location' | 'movement' | 'attach' | 'plane') => {
    let graphemePosition: { x: number, y: number } = { x: this.canvasCenterX, y: this.canvasCenterY };
    
    // If the menu was opened with the keyboard, use the mouse position as the grapheme position.
    if (this.addGraphemeMenuInteraction === 'keyboard') {
      graphemePosition = this.clientCoordinatesToGraphemeCoordinates(this.addMenuX, this.addMenuY);
    }
    
    switch (type) {
      case 'handconf':
        this.addHandconfGraphemeWithUndo(id, graphemePosition.x, graphemePosition.y, 0, false);
        this.selectOnlyLastGrapheme();
        break;
      case 'faceexp':
        this.addFaceexpHeadGraphemeWithUndo(id, graphemePosition.x, graphemePosition.y);
        this.selectOnlyLastGrapheme();
        break;
      case 'location':
        if (GraphemesService.locationAddList[id].type === 'location') {
          this.addLocationGraphemeWithUndo(GraphemesService.locationAddList[id].id, graphemePosition.x, graphemePosition.y);
        } else {
          this.addLocationHeadGraphemeWithUndo(id, graphemePosition.x, graphemePosition.y);
        }
        
        this.selectOnlyLastGrapheme();
        break
      case 'movement':
        this.addMovementGraphemeWithUndo(id, graphemePosition.x, graphemePosition.y);
        this.selectOnlyLastGrapheme();
        break;
      case 'plane':
        this.addPlaneGraphemeWithUndo(graphemePosition.x, graphemePosition.y);
        this.selectOnlyLastGrapheme();
        break;
      case 'attach':
        this.onMenuAddAttach(id, type);
        break;
      default:
        throw new Error('Invalid grapheme type.');
    }
    
    this.renderAllGraphemes();
    this.closeAddGraphemeMenu();
  }

  protected onMenuAddAttach: (id: number, type: 'handconf' | 'faceexp' | 'location' | 'movement' | 'attach' | 'plane') => void = (id: number, type: 'handconf' | 'faceexp' | 'location' | 'movement' | 'attach' | 'plane') => {
    if (type !== 'attach') {
      throw new Error('Can only add attach on onMenuAddAttach method.');
    }
    
    this.addAttachWithUndo(this.mainSelection, id);
    this.renderMainSelection();

    this.closeAddAttachMenu();
  }


  private closeAddGraphemeMenu() {
    this.addGraphemeMenuOpen = false;
  }

  private openAddGraphemeMenu(interaction: 'keyboard' | 'button') {
    this.addGraphemeMenuInteraction = interaction;
    this.addGraphemeMenuOpen = true;
  }

  private openAddAttachMenu(clientX: number = NaN, clientY: number = NaN, minHeight: number = 300, maxHeight: number = 750) {
    if (!isNaN(clientX)) {
      // Render the menu at the right if there isn't enough space for it in the specified horizontal position.
      if (clientX + this.addMenuWidth > window.innerWidth) {
        this.addMenuStyle['left'] = 'auto';
        this.addMenuStyle['right'] = '0px';
      // Render the menu at the specified horizontal position if there is enough space for it.
      } else {
        this.addMenuStyle['left'] = `${clientX}px`;
        this.addMenuStyle['right'] = 'auto';
      }
    }

    if (!isNaN(clientY)) {
      // Render the menu at the bottom with maximum height if there isn't enough space under it for the minimum height.
      // Render with taking all vertical space if there isn't enough space for the maximum height.
      if (clientY + minHeight > window.innerHeight) {
        if (window.innerHeight >= maxHeight) {
          this.addAttachMenuHeight = maxHeight;
        } else {
          this.addAttachMenuHeight = window.innerHeight;
        }

        this.addMenuStyle['top'] = `${window.innerHeight - this.addAttachMenuHeight}px`;
      // Render the menu at the specified vertical position with the maximum height if there is enough space for it.
      } else if (clientY + maxHeight <= window.innerHeight) {
        this.addAttachMenuHeight = maxHeight;

        this.addMenuStyle['top'] = `${clientY}px`;
      // Render the menu at the specified vertical position taking all available vertical space if there is more space
      // than the minimum height and less than the maximum height.
      } else {
        this.addAttachMenuHeight = window.innerHeight - clientY;
        
        this.addMenuStyle['top'] = `${clientY}px`;
      }
    }
    
    this.addAttachMenuOpen = true;
  }
  
  private closeAddAttachMenu() {
    this.addAttachMenuOpen = false;
  }

  private keyDownRotationHandler(event: KeyboardEvent, initialCursorAngle: number, rotationCenter: {x: number, y: number}) {
    if (event.repeat) {
      return;
    }
    
    if (event.key === 'Control' || event.key === 'Meta' || event.key === 'Shift' || event.key === 'Alt') {
      const angle: number = Math.atan2(this.mouseY - rotationCenter.y, this.mouseX - rotationCenter.x) * 180 / Math.PI;

      const angleDelta = angle - initialCursorAngle;

      let snapAngle: number = NaN;

      if (event.ctrlKey || event.metaKey) {
        snapAngle = 5;
      } else if (event.shiftKey) {
        snapAngle = 45;
      } else if (event.altKey) {
        snapAngle = 90;
      }

      this.actions.forEach(action => {
        if (!this.graphemesService.graphemes[action.index].locked) {
          if (this.graphemesService.graphemes[action.index] instanceof HandconfGrapheme) {
            if ('oldAngle' in action.data) {
              const newAngle = Math.round((action.data.oldAngle + angleDelta) / snapAngle) * snapAngle;
              
              (this.graphemesService.graphemes[action.index] as HandconfGrapheme).setRotation(newAngle);
              this.renderGrapheme(action.index);
            }
          } else if (this.graphemesService.graphemes[action.index] instanceof MovementGrapheme) {
            if ('oldAngle' in action.data) {
              const newAngle = Math.round((action.data.oldAngle + angleDelta) / snapAngle) * snapAngle;
              
              (this.graphemesService.graphemes[action.index] as MovementGrapheme).setRotation(newAngle);
              this.renderGrapheme(action.index);
            }
          } else if (this.graphemesService.graphemes[action.index] instanceof PlaneGrapheme) {
            if ('oldAngle' in action.data) {
              const newAngle = Math.round((action.data.oldAngle + angleDelta) / snapAngle) * snapAngle;
              
              (this.graphemesService.graphemes[action.index] as PlaneGrapheme).setRotation(newAngle);
              this.renderGrapheme(action.index);
            }
          } else {
            throw new Error(AppComponent.UNROTATABLE_ERROR_MESSAGE);
          }
        }
      });
    }
  }

  protected onLayerFieldInput(event: Event, field: string, index: number) {
    if (!this.graphemesService.graphemes[index].locked) {
      if (field === 'x' || field === 'y') {
        if (this.actions.length === 0) {
          this.actions.push({
            index: index,
            type: 'move',
            data: {
              fromX: this.graphemesService.graphemes[index].x,
              fromY: this.graphemesService.graphemes[index].y,
              toX: NaN,
              toY: NaN
            }
          });
        }

        if (event.target && event.target instanceof HTMLInputElement) {
          if (field === 'x') {
            this.graphemesService.graphemes[index].moveTo(Number(event.target.value), this.graphemesService.graphemes[index].y);
          } else if (field === 'y') {
            this.graphemesService.graphemes[index].moveTo(this.graphemesService.graphemes[index].x, Number(event.target.value));
          }
        } else {
          throw new Error(AppComponent.INVALID_FIELD_ERROR_MESSAGE);
        }
      } else if (field === 'rot') {
        if (this.actions.length === 0) {
          if (this.graphemesService.graphemes[index].rotatable) {
            this.actions.push({
              index: index,
              type: 'changeAngle',
              data: {
                oldAngle: this.graphemesService.graphemes[index].rotation,
                newAngle: NaN
              }
            });
          } else {
            throw new Error('Grapheme is not rotatable.');
          }
        }

        if (event.target && event.target instanceof HTMLInputElement) {
          // Set the angle without rounding and clamping so the user can input any angle, which will later be rounded and clamped.
          if (this.graphemesService.graphemes[index] instanceof HandconfGrapheme) {
            (this.graphemesService.graphemes[index] as HandconfGrapheme).setRotation(Number(event.target.value), false, false);
          } else if (this.graphemesService.graphemes[index] instanceof MovementGrapheme) {
            (this.graphemesService.graphemes[index] as MovementGrapheme).setRotation(Number(event.target.value), false, false);
          } else if (this.graphemesService.graphemes[index] instanceof PlaneGrapheme) {
            (this.graphemesService.graphemes[index] as PlaneGrapheme).setRotation(Number(event.target.value), false, false);
          } else {
            throw new Error(AppComponent.UNROTATABLE_ERROR_MESSAGE);
          }
        } else {
          throw new Error(AppComponent.INVALID_FIELD_ERROR_MESSAGE);
        }
      }

      this.renderGrapheme(index);
    }
  }

  protected onLayerFieldChange(event: Event, field: string, index: number) {
    if (!this.graphemesService.graphemes[index].locked) {
      if (event.target && event.target instanceof HTMLInputElement) {
        if (field === 'x') {
          if ('toX' in this.actions[0].data && 'toY' in this.actions[0].data) {
            this.actions[0].data.toX = Number(event.target.value);
            this.actions[0].data.toY = this.graphemesService.graphemes[index].y;
          }
        } else if (field === 'y') {
          if ('toX' in this.actions[0].data && 'toY' in this.actions[0].data) {
            this.actions[0].data.toX = this.graphemesService.graphemes[index].x;
            this.actions[0].data.toY = Number(event.target.value);
          }
        } else if (field === 'rot') {
          if (this.graphemesService.graphemes[index] instanceof HandconfGrapheme ||
          this.graphemesService.graphemes[index] instanceof MovementGrapheme ||
          this.graphemesService.graphemes[index] instanceof PlaneGrapheme
        ) {
            // Set the angle again to the same angle but allowing rounding and clamping so the range is limited.
            if (this.graphemesService.graphemes[index] instanceof HandconfGrapheme) {
              (this.graphemesService.graphemes[index] as HandconfGrapheme).setRotation(Number(event.target.value), true, true);
            } else if (this.graphemesService.graphemes[index] instanceof MovementGrapheme) {
              (this.graphemesService.graphemes[index] as MovementGrapheme).setRotation(Number(event.target.value), true, true);
            } else if (this.graphemesService.graphemes[index] instanceof PlaneGrapheme) {
              (this.graphemesService.graphemes[index] as PlaneGrapheme).setRotation(Number(event.target.value), true, true);
            } else {
              throw new Error(AppComponent.UNROTATABLE_ERROR_MESSAGE);
            }
            
            if ('newAngle' in this.actions[0].data) {
              this.actions[0].data.newAngle = this.graphemesService.graphemes[index].rotation;
            }
          }
        }

        event.target.blur();
      }

      this.undoService.push(this.actions);
      this.actions = [];
    }
  }

  protected onPanelLayerAddAttach(id: number) {
    let button: ElementRef | undefined = undefined;
    
    button = this.panelLayerAddAttachButtons.find((element) => {
      return parseInt(element.nativeElement.getAttribute('index')) === id;
    })

    if (button === undefined) {
      throw new Error('Add attach panel layer button not found in the DOM.');
    } else {
      const buttonRect = button.nativeElement.getBoundingClientRect();
      
      this.openAddAttachMenu(buttonRect.left, buttonRect.top);
    }

    this.lastPanelButtonPress = Date.now();
  }

  private keyUpRotationHandler(event: KeyboardEvent, initialCursorAngle: number, rotationCenter: {x: number, y: number}) {
    if (event.repeat) {
      return;
    }
    
    if (event.key === 'Control' || event.key === 'Meta' || event.key === 'Shift' || event.key === 'Alt') {
      const angle: number = Math.atan2(this.mouseY - rotationCenter.y, this.mouseX - rotationCenter.x) * 180 / Math.PI;

      const angleDelta = angle - initialCursorAngle;

      this.actions.forEach(action => {
        if (!this.graphemesService.graphemes[action.index].locked) {
          if ('oldAngle' in action.data) {
            if (this.graphemesService.graphemes[action.index].rotatable) {
              const newAngle = action.data.oldAngle + angleDelta;
              
              if (this.graphemesService.graphemes[action.index] instanceof HandconfGrapheme) {
                (this.graphemesService.graphemes[action.index] as HandconfGrapheme).setRotation(newAngle);
              } else if (this.graphemesService.graphemes[action.index] instanceof MovementGrapheme) {
                (this.graphemesService.graphemes[action.index] as MovementGrapheme).setRotation(newAngle);
              } else if (this.graphemesService.graphemes[action.index] instanceof PlaneGrapheme) {
                (this.graphemesService.graphemes[action.index] as PlaneGrapheme).setRotation(newAngle);
              } else {
                throw new Error(AppComponent.UNROTATABLE_ERROR_MESSAGE);
              }
              
              this.renderGrapheme(action.index);
            }
          }
        }
      });
    }
  }

  protected exportButtonHandler() {
    this.exportService.export(this.graphemesService.graphemes);
    this.undoService.markNotDirty();
  }

  private applyKeyboardMoving() {
    this.keyboardTransformMode = false;
    this.keyboardMoving = false;

    this.actions.forEach(action => {
      if ('fromX' in action.data && 'fromY' in action.data) {
        action.data.toX = this.graphemesService.graphemes[action.index].x;
        action.data.toY = this.graphemesService.graphemes[action.index].y;
      }
    });

    this.axisLines = [];

    this.undoService.push(this.actions);
    this.actions = [];
  }

  private cancelKeyboardMoving() {
    this.keyboardTransformMode = false;
    this.keyboardMoving = false;

    this.actions.forEach(action => {
      if ('fromX' in action.data && 'fromY' in action.data) {
        this.graphemesService.graphemes[action.index].moveTo(action.data.fromX, action.data.fromY);
        this.renderGrapheme(action.index);
      }
    });

    this.axisLines = [];
    
    this.actions = [];
  }

  protected panelFlipButtonHandler(index: number) {
    this.toggleGraphemeFlipWithUndo(index);
    this.renderGrapheme(index);

    this.lastPanelButtonPress = Date.now();
  }

  protected panelLocationFlipButtonHandler(index: number) {
    this.toggleLocationGraphemeFlipWithUndo(index);
    this.renderGrapheme(index);

    this.lastPanelButtonPress = Date.now();
  }

  protected panelLockButtonHandler(index: number) {
    this.toggleGraphemeLockWithUndo(index);
    this.renderGrapheme(index);

    this.lastPanelButtonPress = Date.now();
  }

  protected panelDuplicateButtonHandler(index: number) {
    this.duplicateGraphemeWithUndo(index);
    this.renderAllGraphemes();

    this.lastPanelButtonPress = Date.now();
  }

  protected panelDeleteButtonHandler(index: number) {
    this.deleteGraphemeWithUndo(index);
    this.renderAllGraphemes();

    this.lastPanelButtonPress = Date.now();
  }

  private applyKeyboardRotation() {
    this.keyboardTransformMode = false;
    this.keyboardRotating = false;
    this.rotating = false;
    this.resetRotationCursor();

    // Apply the rotation when pressing the enter key.
    this.actions.forEach(action => {
      if ('oldAngle' in action.data && (this.graphemesService.graphemes[action.index] instanceof HandconfGrapheme)) {
        action.data.newAngle = (this.graphemesService.graphemes[action.index] as HandconfGrapheme).rotation;
      } else if ('oldAngle' in action.data && (this.graphemesService.graphemes[action.index] instanceof MovementGrapheme)) {
        action.data.newAngle = (this.graphemesService.graphemes[action.index] as MovementGrapheme).rotation;
      } else if ('oldAngle' in action.data && (this.graphemesService.graphemes[action.index] instanceof PlaneGrapheme)) {
        action.data.newAngle = (this.graphemesService.graphemes[action.index] as PlaneGrapheme).rotation;
      } else {
        throw new Error(AppComponent.UNROTATABLE_ERROR_MESSAGE);
      }
    });

    this.undoService.push(this.actions);
    this.actions = [];
    this.rotationSnapKeyDownUnlistener?.();
    this.rotationSnapKeyUpUnlistener?.();
  }

  private cancelKeyboardRotation() {
    this.keyboardTransformMode = false;
    this.keyboardRotating = false;
    this.rotating = false;
    this.resetRotationCursor();

    this.actions.forEach(action => {
      if ('oldAngle' in action.data && this.graphemesService.graphemes[action.index] instanceof HandconfGrapheme) {
        (this.graphemesService.graphemes[action.index] as HandconfGrapheme).setRotation(action.data.oldAngle);
        this.renderGrapheme(action.index);
      } else if ('oldAngle' in action.data && this.graphemesService.graphemes[action.index] instanceof MovementGrapheme) {
        (this.graphemesService.graphemes[action.index] as MovementGrapheme).setRotation(action.data.oldAngle);
        this.renderGrapheme(action.index);
      } else if ('oldAngle' in action.data && this.graphemesService.graphemes[action.index] instanceof PlaneGrapheme) {
        (this.graphemesService.graphemes[action.index] as PlaneGrapheme).setRotation(action.data.oldAngle);
        this.renderGrapheme(action.index);
      } else {
        throw new Error(AppComponent.UNROTATABLE_ERROR_MESSAGE);
      }
    });

    this.actions = [];
    this.rotationSnapKeyDownUnlistener?.();
    this.rotationSnapKeyUpUnlistener?.();
  }

  

  private lookAtGrapheme(index: number, animate: boolean = true) {
    const grapheme = this.graphemesService.graphemes[index];

    let scaleTarget = this.scale;
    
    const rotatedFootprintCenter = this.graphemesService.calculateRotatedGraphemeCenter(grapheme);
    const rotatedFootprint = this.graphemesService.calculateRotatedGraphemeFootprint(grapheme);
    const rotatedWidth = rotatedFootprint.maxX - rotatedFootprint.minX;
    const rotatedHeight = rotatedFootprint.maxY - rotatedFootprint.minY;
    const canvasRect = this.designerCanvas.nativeElement.getBoundingClientRect?.();
    
    if (canvasRect.width > canvasRect.height) {
      scaleTarget = canvasRect.width / rotatedWidth / 2;
    } else {
      scaleTarget = canvasRect.height / rotatedHeight / 2;
    }
    
    if (!isNaN(this.scale) && !(this.scale / scaleTarget > 4) && !(this.scale / scaleTarget < 0.25)) {
      scaleTarget = this.scale;
    }
    
    const canvasOffsetXTarget = grapheme.x + rotatedFootprintCenter.x - canvasRect.width / 2 / scaleTarget;
    const canvasOffsetYTarget = grapheme.y + rotatedFootprintCenter.y - canvasRect.height / 2 / scaleTarget;

    if (animate) {
      const canvasOffsetXStart = this.canvasViewOffsetX;
      const canvasOffsetYStart = this.canvasViewOffsetY;
      const scaleStart = this.scale;

      const duration = 250;
      let startTime: number = NaN;

      const animateStep = (timestamp: number) => {
        if (isNaN(startTime)) {
          startTime = timestamp;
        }
        
        const deltaTime = timestamp - startTime;

        const t = Math.min(deltaTime / duration, 1);
        const t2 = 1 - Math.pow(1 - t, 3);

        this.panCanvasTo(canvasOffsetXStart + (canvasOffsetXTarget - canvasOffsetXStart) * t2, canvasOffsetYStart + (canvasOffsetYTarget - canvasOffsetYStart) * t2);
        this.scale = scaleStart + (scaleTarget - scaleStart) * t2;

        this.renderAllGraphemes();

        if (deltaTime < duration) {
          requestAnimationFrame(animateStep);
        } else {
          this.panCanvasTo(canvasOffsetXTarget, canvasOffsetYTarget);
          this.scale = scaleTarget;
          this.renderAllGraphemes();
        }
      };

      requestAnimationFrame(animateStep);
    } else {
      this.panCanvasTo(canvasOffsetXTarget, canvasOffsetYTarget);
      this.scale = scaleTarget;
      this.renderAllGraphemes();
    }
  }

  private moveGraphemeWithConstraints(action: Action, dx: number, dy: number) {
    let x: number = 0;
    let y: number = 0;

    if ('fromX' in action.data && 'fromY' in action.data) {
      this.unconstrainedX = action.data.fromX + dx / this.scale;
      this.unconstrainedY = action.data.fromY + dy / this.scale;

      if (this.allowXMotion) {
        x = this.unconstrainedX;
      } else {
        x = action.data.fromX;
      }

      if (this.allowYMotion) {
        y = this.unconstrainedY;
      } else {
        y = action.data.fromY;
      }
    }

    this.graphemesService.graphemes[action.index].moveTo(x, y);

    if ('fromX' in action.data && 'fromY' in action.data) {
      const clientCoordinates = this.graphemeCoordinatesToClientCoordinates(action.data.fromX, action.data.fromY);
      
      const canvasCoordinates = this.clientCoordinatesToCanvasCoordinates(clientCoordinates.x, clientCoordinates.y);

      if (this.allowXMotion && this.allowYMotion) {
        this.axisLines = [];
      } else if (!this.allowYMotion) {
        if (this.axisLines.findIndex(axisLine => axisLine.index === action.index && axisLine.axis === 'x') === -1) {
          this.axisLines.push({index: action.index, position: `${canvasCoordinates.y - 1}px`, axis: 'x'});
          this.axisLines = this.axisLines.filter(axisLine => axisLine.axis !== 'y');
        }
      } else if (!this.allowXMotion) {
        if (this.axisLines.findIndex(axisLine => axisLine.index === action.index && axisLine.axis === 'y') === -1) {
          this.axisLines.push({index: action.index, position: `${canvasCoordinates.x - 1}px`, axis: 'y'});
          this.axisLines = this.axisLines.filter(axisLine => axisLine.axis !== 'x');
        }
      }
    }
  }

  ngOnDestroy() {
    this.unlisteners?.forEach(unlistener => unlistener());
  }

  protected addHandconfGraphemeWithUndo(id: number, x: number, y: number, rotation: number = 0, flipped: boolean = false) {
    this.graphemesService.addHandconfGrapheme(id, x, y, rotation, flipped);
    this.undoService.push([{
      index: this.graphemesService.graphemes.length - 1,
      type: 'add',
      data: {
        replaces: -1
      }
    }]);
  }

  protected addLocationGraphemeWithUndo(id: number, x: number, y: number) {
    this.graphemesService.addLocationGrapheme(id, x, y);
    this.undoService.push([{
      index: this.graphemesService.graphemes.length - 1,
      type: 'add',
      data: {
        replaces: -1
      }
    }]);
  }

  protected addMovementGraphemeWithUndo(id: number, x: number, y: number, rotation: number = 0, flipped: boolean = false) {
    this.graphemesService.addMovementGrapheme(id, x, y, rotation, flipped);
    this.undoService.push([{
      index: this.graphemesService.graphemes.length - 1,
      type: 'add',
      data: {
        replaces: -1
      }
    }]);
  }

  protected addPlaneGraphemeWithUndo(x: number, y: number, rotation: number = 0) {
    this.graphemesService.addPlaneGrapheme(x, y, rotation);
    this.undoService.push([{
      index: this.graphemesService.graphemes.length - 1,
      type: 'add',
      data: {
        replaces: -1
      }
    }]);
  }

  protected addAttachWithUndo(graphemeIndex: number, attachId: number) {
    if (!(this.graphemesService.graphemes[graphemeIndex] instanceof HeadGrapheme)) {
      throw new Error('Can only add attachs to head graphemes.');
    }
    
    (this.graphemesService.graphemes[graphemeIndex] as HeadGrapheme).addAttach(attachId);
    this.undoService.push([{
      index: graphemeIndex,
      type: 'addAttach',
      data: {
        attachId: attachId
      }
    }]);
  }

  protected removeAttachWithUndo(graphemeIndex: number, attachId: number) {
    if (!(this.graphemesService.graphemes[graphemeIndex] instanceof HeadGrapheme)) {
      throw new Error('Can only remove attachs from head graphemes.');
    }

    (this.graphemesService.graphemes[graphemeIndex] as HeadGrapheme).removeAttach(attachId);
    this.undoService.push([{
      index: graphemeIndex,
      type: 'removeAttach',
      data: {
        attachId: attachId
      }
    }]);
  }

  // addFaceexpHeadGrapheme, addLocationHeadGrapheme, addFaceexpHeadGraphemeWithUndo, and addLocationHeadGraphemeWithUndo
  // add a head grapheme with related attachs.
  // The index is the index of an element in the location grapheme composition in the graphemesService.locationAddList
  // array or in the faceexp grapheme composition in the graphemesService.faceexpAddList array.

  private addFaceexpHeadGrapheme(index: number, x: number, y: number) {
    this.graphemesService.addHeadGrapheme(x, y);
    GraphemesService.faceexpAddList[index].attachs.forEach(attach => {
      (this.graphemesService.graphemes[this.graphemesService.graphemes.length - 1] as HeadGrapheme).addAttach(attach);
    });
  }

  private addFaceexpHeadGraphemeWithUndo(index: number, x: number, y: number) {
    this.addFaceexpHeadGrapheme(index, x, y);

    this.undoService.push([{
      index: this.graphemesService.graphemes.length - 1,
      type: 'add',
      data: {
        replaces: -1
      }
    }]);
  }

  private addLocationHeadGrapheme(index: number, x: number, y: number) {
    this.graphemesService.addHeadGrapheme(x, y);
    GraphemesService.locationAddList[index].attachs.forEach(attach => {
      (this.graphemesService.graphemes[this.graphemesService.graphemes.length - 1] as HeadGrapheme).addAttach(attach);
    });
  }

  private addLocationHeadGraphemeWithUndo(index: number, x: number, y: number) {
    this.addLocationHeadGrapheme(index, x, y);

    this.undoService.push([{
      index: this.graphemesService.graphemes.length - 1,
      type: 'add',
      data: {
        replaces: -1
      }
    }]);
  }

  protected toggleGraphemeFlipWithUndo(index: number) {
    if (!this.graphemesService.graphemes[index].locked) {
      if (this.graphemesService.graphemes[index] instanceof HandconfGrapheme) {
        (this.graphemesService.graphemes[index] as HandconfGrapheme).toggleFlipped();
        this.undoService.push([{
          index: index,
          type: 'flip',
          data: {
            newFlip: this.graphemesService.graphemes[index].styleData.flipped || false
          }
        }]);
      } else if (this.graphemesService.graphemes[index] instanceof MovementGrapheme) {
        (this.graphemesService.graphemes[index] as MovementGrapheme).toggleFlipped();
        this.undoService.push([{
          index: index,
          type: 'flip',
          data: {
            newFlip: this.graphemesService.graphemes[index].styleData.flipped || false
          }
        }]);
      } else {
        throw new Error(AppComponent.UNFLIPPABLE_ERROR_MESSAGE);
      }
    }
  }

  private toggleLocationGraphemeFlip(index: number) {
    const grapheme = this.graphemesService.graphemes[index];

    let flippedGraphemeId = NaN;
    
    if (grapheme instanceof LocationGrapheme) {
      if (grapheme.id == 2) {
        flippedGraphemeId = 3;
      } else if (grapheme.id == 3) {
        flippedGraphemeId = 2;
      } else if (grapheme.id == 4) {
        flippedGraphemeId = 5
      } else if (grapheme.id == 5) {
        flippedGraphemeId = 4
      } else {
        throw new Error(`Location grapheme with id ${grapheme.id} cannot be flipped.`);
      }
      
      this.graphemesService.addLocationGrapheme(flippedGraphemeId, grapheme.x, grapheme.y);
      this.graphemesService.deleteGrapheme(index);

      if (this.selectedGraphemes.includes(index)) {        
        this.deselectGrapheme(index);
        this.selectMultipleGraphemes(this.graphemesService.graphemes.length - 1, false);
      }

      this.renderGrapheme(this.graphemesService.graphemes.length - 1);
      this.renderGrapheme(index);
    } else {
      throw new Error('Invalid location grapheme flip.');
    }
    
    return [({
              index: this.graphemesService.graphemes.length - 1,
              type: 'add',
              data: {
                replaces: index
              }
            } as Action),
            ({
              index: index,
              type: 'delete',
              data: {
                replacedBy: this.graphemesService.graphemes.length - 1
              }
            } as Action)
          ];
  }

  protected toggleLocationGraphemeFlipWithUndo(index: number) {
    this.actions = this.toggleLocationGraphemeFlip(index);
    this.undoService.push(this.actions);
    this.actions = [];
  }

  protected toggleGraphemeLockWithUndo(index: number) {
    this.graphemesService.graphemes[index].toggleLocked();
    this.undoService.push([{
      index: index,
      type: 'lock',
      data: {
        newLock: this.graphemesService.graphemes[index].locked
      }
    }]);
  }

  private flipSelectedGraphemesWithUndo() {
    this.actions = [];

    // Flip all selected graphemes that are not locked.
    this.selectedGraphemes.forEach(selectedGrapheme => {
      if (!this.graphemesService.graphemes[selectedGrapheme].locked) {
        if (this.graphemesService.graphemes[selectedGrapheme].flippable) {
          if (this.graphemesService.graphemes[selectedGrapheme] instanceof HandconfGrapheme) {
            (this.graphemesService.graphemes[selectedGrapheme] as HandconfGrapheme).toggleFlipped();
            
            this.actions.push({
              index: selectedGrapheme,
              type: 'flip',
              data: {
                newFlip: this.graphemesService.graphemes[selectedGrapheme].styleData.flipped || false
              }
            });
          } else if (this.graphemesService.graphemes[selectedGrapheme] instanceof MovementGrapheme) {
            (this.graphemesService.graphemes[selectedGrapheme] as MovementGrapheme).toggleFlipped();

            this.actions.push({
              index: selectedGrapheme,
              type: 'flip',
              data: {
                newFlip: this.graphemesService.graphemes[selectedGrapheme].styleData.flipped || false
              }
            });
          } else if (this.graphemesService.graphemes[selectedGrapheme] instanceof LocationGrapheme) {
            this.actions.push(...this.toggleLocationGraphemeFlip(selectedGrapheme));
            this.renderGrapheme(this.graphemesService.graphemes.length - 1);
          } else {
            throw new Error('Only handconf and movement graphemes can be flipped directly and locations graphemes with grapheme replacement.');
          }
        }
      }
    });
    
    this.undoService.push(this.actions);
    this.actions = [];
  }
  
  protected deleteGraphemeWithUndo(index: number) {
    this.graphemesService.deleteGrapheme(index);
    
    this.undoService.push([{
      index: index,
      type: 'delete',
      data: {
        replaces: -1
      }
    }]);

    this.deselectGrapheme(index);
  }

  protected renderAllGraphemes() {
    for (let i = 0; i < this.graphemesService.graphemes.length; i++) {
      this.renderGrapheme(i);
    }
  }

  private renderMainSelection() {
    if (this.mainSelection !== -1) {
      this.renderGrapheme(this.mainSelection);
    }
  }

  private renderAllSelectedGraphemes() {
    this.selectedGraphemes.forEach(selectedGrapheme => {
      this.renderGrapheme(selectedGrapheme);
    });
  }

  private hideCursor() {
    document.documentElement.style.cursor = 'none';
  }

  private showCursor() {
    document.documentElement.style.removeProperty('cursor');
  }

  private useRotationCursor() {
    if (this.allowCursorReplacement) {
      this.hideCursor();
      this.showRotationCursor = true;
      interact('.draggable').styleCursor(false);
    }
  }

  private resetRotationCursor() {
    if (this.allowCursorReplacement) {
      this.showCursor();
      this.showRotationCursor = false;
      interact('.draggable').styleCursor(true);
    }
  }

  protected rotationLineHeight: number = 0;
  protected rotationLineStyle: RotationLineStyle = { 'transform': 'rotate(0deg)', 'top': '0px', 'left': '0px' };
  protected rotationCursorStyle: RotationCursorStyle = { 'transform': 'rotate(0deg)', 'top': '0px', 'left': '0px' };

  // Renders the rotation line and cursor.
  private renderRotationIndicators() {
    const centerClient = this.graphemeCoordinatesToClientCoordinates(this.graphemesService.graphemes[this.mainSelection].x, this.graphemesService.graphemes[this.mainSelection].y);

    const angle = Math.atan2(centerClient.y - this.mouseY, centerClient.x - this.mouseX) * 180 / Math.PI - 90;
    const length = Math.sqrt(Math.pow(this.mouseX - centerClient.x, 2) + Math.pow(this.mouseY - centerClient.y, 2));

    // Subtract 5 from the length so that the line doesn't go to middle of the rotation center marker, but to the edge
    // of its circle.
    this.rotationLineHeight = length - 5;

    // Negative height values are not valid.
    if (this.rotationLineHeight < 0) {
      this.rotationLineHeight = 0;
    }

    // Offset the rotation line so that the line is centered on the cursor rather than the top left of the line.
    const offsetX = Math.cos(angle * Math.PI / 180) * 4 / 2;
    const offsetY = Math.sin(angle * Math.PI / 180) * 4 / 2;
    
    this.rotationLineStyle = {
      'transform': `rotate(${angle}deg)`,
      'top': `${this.mouseY - offsetY}px`,
      'left': `${this.mouseX - offsetX}px`
    };

    this.rotationCursorStyle = {
      'transform': `rotate(${angle}deg)`,
      'top': `${this.mouseY - AppComponent.ROTATION_CURSOR_SIZE_PX / 2}px`,
      'left': `${this.mouseX - AppComponent.ROTATION_CURSOR_SIZE_PX / 2}px`
    };
  }

  private panCanvas(dx: number, dy: number): { canvasX: number, canvasY: number } {
    this.canvasViewOffsetX -= dx;
    this.canvasViewOffsetY -= dy;

    const canvasRect = this.designerCanvas.nativeElement.getBoundingClientRect?.();

    this.canvasCenterX = this.canvasViewOffsetX + canvasRect.width / 2 / this.scale;
    this.canvasCenterY = this.canvasViewOffsetY + canvasRect.height / 2 / this.scale;

    if (this.rotating) {
      this.renderRotationIndicators();
    }

    return {
      canvasX: this.canvasViewOffsetX,
      canvasY: this.canvasViewOffsetY
    }
  }

  private panCanvasTo(x: number, y: number): { canvasX: number, canvasY: number } {
    this.canvasViewOffsetX = x;
    this.canvasViewOffsetY = y;

    if (isNaN(this.canvasViewOffsetX)) {
      this.canvasViewOffsetX = 0;
    }

    if (isNaN(this.canvasViewOffsetY)) {
      this.canvasViewOffsetY = 0;
    }

    const canvasRect = this.designerCanvas.nativeElement.getBoundingClientRect?.();

    this.canvasCenterX = this.canvasViewOffsetX + canvasRect.width / 2 / this.scale;
    this.canvasCenterY = this.canvasViewOffsetY + canvasRect.height / 2 / this.scale;

    if (this.rotating) {
      this.renderRotationIndicators();
    }

    return {
      canvasX: this.canvasViewOffsetX,
      canvasY: this.canvasViewOffsetY
    }
  }

  private panCanvasCenterTo(x: number, y: number): { canvasX: number, canvasY: number } {
    const canvasRect = this.designerCanvas.nativeElement.getBoundingClientRect?.();

    this.panCanvasTo(x - canvasRect.width / 2 / this.scale, y - canvasRect.height / 2 / this.scale);

    return {
      canvasX: this.canvasViewOffsetX,
      canvasY: this.canvasViewOffsetY
    }
  }
  
  private zoomGraphemeCoordinates(scaleFactor: number, centerX: number = NaN, centerY: number = NaN) {
    if (this.scale === AppComponent.MAX_SCALE && scaleFactor > 1) {
      return;
    } else if (this.scale === AppComponent.MIN_SCALE && scaleFactor < 1) {
      return;
    }
    
    this.scale *= scaleFactor;

    this.scale = Math.min(this.scale, AppComponent.MAX_SCALE);
    this.scale = Math.max(this.scale, AppComponent.MIN_SCALE);

    // Recover from invalid canvas.
    if (this.scale < AppComponent.MIN_SCALE ||
        this.scale > AppComponent.MAX_SCALE ||
        isNaN(this.scale) ||
        this.scale === Infinity ||
        this.scale === -Infinity) {
      this.scaleCanvasToPrintWidth(2048);
    }

    const canvasRect = this.designerCanvas.nativeElement.getBoundingClientRect?.();
    
    // Zoom around the canvas center.
    if (Number.isNaN(centerX) || Number.isNaN(centerY)) {
      this.panCanvasTo(this.canvasCenterX - canvasRect.width / 2 / this.scale, this.canvasCenterY - canvasRect.height / 2 / this.scale);
    // Zoom around the centerX and centerY coordinates.
    } else {
      this.panCanvasTo(centerX - (centerX - this.canvasViewOffsetX) / scaleFactor, centerY - (centerY - this.canvasViewOffsetY) / scaleFactor);
    }

    if (this.rotating) {
      this.renderRotationIndicators();
    }
  }

  private zoomClientCoordinates(scaleFactor: number, centerX: number = NaN, centerY: number = NaN) {
    const graphemeCoordinates = this.clientCoordinatesToGraphemeCoordinates(centerX, centerY);
    this.zoomGraphemeCoordinates(scaleFactor, graphemeCoordinates.x, graphemeCoordinates.y);
  }
  
  protected renderGrapheme(index: number) {
    if (this.graphemesService.graphemes[index].deleted) {
      return;
    }
    
    const grapheme = this.graphemesService.graphemes[index];
    const footprint = grapheme.getMaxFootprint();
    const width = footprint.right - footprint.left;
    const height = footprint.bottom - footprint.top;
    const canvasCoordinates = this.graphemeCoordinatesToCanvasCoordinates(grapheme.x, grapheme.y);
    const offsetY = this.graphemesService.graphemes[index].offsetY;
    const flipped = grapheme.flippable ? this.graphemesService.graphemes[index].styleData.flipped : false;
        
    // Grapheme
    grapheme.styleData.top = (grapheme.y - grapheme.offsetY / this.scale - this.canvasViewOffsetY) * this.scale;
    grapheme.styleData.left = (grapheme.x - grapheme.offsetX / this.scale - this.canvasViewOffsetX) * this.scale;

    grapheme.style.top = `${grapheme.styleData.top}px`;
    grapheme.style.left = `${grapheme.styleData.left}px`;

    if (grapheme instanceof HeadGrapheme) {
      grapheme.attachs.forEach((attach) => {
        attach.style.top = `${(grapheme.y - attach.offsetY / this.scale - this.canvasViewOffsetY) * this.scale}px`;
        attach.style.left = `${(grapheme.x - attach.offsetX / this.scale - this.canvasViewOffsetX) * this.scale}px`;
      });
    }
    
    if (grapheme instanceof HeadGrapheme) {
      grapheme.style.transform = `scale(${this.scale})`;

      grapheme.attachs.forEach((attach) => {
        attach.style.transform = `scale(${this.scale})`;
      });
    } else if (grapheme.rotatable && grapheme.flippable) {
      grapheme.style.transform = `rotate(${grapheme.rotation}deg) scale(${this.scale}) scaleX(${grapheme.styleData.flipped ? -1 : 1})`;
    } else if (grapheme.rotatable) {
      grapheme.style.transform = `rotate(${grapheme.rotation}deg) scale(${this.scale})`;
    } else if (grapheme.flippable) {
      grapheme.style.transform = `scale(${this.scale}) scaleX(${grapheme.styleData.flipped ? -1 : 1})`
    } else {
      grapheme.style.transform = `scale(${this.scale})`;
    }

    // Toolbar
    if (this.attachSelection === -1) {
      let toolbarItems = grapheme.toolbarItems();
      
      const selectionFootprint = {
        minX: (flipped ? -footprint.right : footprint.left) * this.scale,
        minY: footprint.top * this.scale,
        maxX: (flipped ? -footprint.left : footprint.right) * this.scale,
        maxY: footprint.bottom * this.scale
      }

      const { x: toolbarX, y: toolbarY } = this.calculateToolbarPosition(
        selectionFootprint.minX,
        selectionFootprint.minY,
        selectionFootprint.maxX,
        selectionFootprint.maxY,
        grapheme.rotatable ? grapheme.rotation : 0
      );

      grapheme.toolbar['top'] = `calc(${toolbarY + canvasCoordinates.y}px - 3rem)`;
      grapheme.toolbar['left'] = `calc(${toolbarX + canvasCoordinates.x}px - ${(2 * toolbarItems + 0.5 * (toolbarItems - 1)) / 2}rem)`;
      
      grapheme.toolbar['width'] = `${2 * toolbarItems + 0.5 * (toolbarItems - 1)}rem`;
    } else {
      if (grapheme instanceof HeadGrapheme) {
        const attachFootprint = grapheme.getAttachMaxFootprint(this.attachSelection);

        const attachCenterOffsetX = (attachFootprint.left + attachFootprint.right) / 2;

        // The vertical top and horizontal center of the attachment in grapheme coordinates.
        const attachCenterGraphemeCoordinatesX = grapheme.x + attachCenterOffsetX;
        const attachTopGraphemeCoordinatesY = attachFootprint.top + grapheme.y;

        const attachToolbarPosition = this.graphemeCoordinatesToCanvasCoordinates(attachCenterGraphemeCoordinatesX, attachTopGraphemeCoordinatesY);
        
        grapheme.toolbar['top'] = `calc(${attachToolbarPosition.y}px - 3rem)`;
        grapheme.toolbar['left'] = `calc(${attachToolbarPosition.x}px - 1rem)`;
        grapheme.toolbar['width'] = '2rem';
      }
    }

    // Selection box
    let selectionBoxWidth = width;
    let selectionBoxHeight = height;
    let selectionBoxFootprint = footprint;

    // Change the selection box size for head graphemes to include the attachs.
    if (grapheme instanceof HeadGrapheme) {
      const headSpec = this.graphemesService.getHeadSpec();
      const attachSpec = this.graphemesService.getAttachSpec();
      
      this.graphemesService.graphemes[index].attachs.forEach((attach) => {
        // Right ear
        if (attach.id === 2) {
          const xDiff = Math.abs(attachSpec[grapheme.idNumberToKey(2) as keyof typeof attachSpec].max.right - headSpec.max.right);
          selectionBoxWidth += xDiff;
        // Left ear
        } else if (attach.id === 3) {
          const xDiff = Math.abs(attachSpec[grapheme.idNumberToKey(3) as keyof typeof attachSpec].max.left - headSpec.max.left  );
          selectionBoxWidth += xDiff;
          selectionBoxFootprint = { ...selectionBoxFootprint }; // Copy the object to prevent modifying the original object.
          selectionBoxFootprint.left -= xDiff;
        // Neck
        } else if (attach.id === 27) {
          const yDiff = Math.abs(attachSpec[grapheme.idNumberToKey(27) as keyof typeof attachSpec].max.bottom - headSpec.max.bottom);
          
          selectionBoxHeight += yDiff;
        }
      });
    }

    grapheme.selectionBoundingBox.top = `${canvasCoordinates.y - offsetY * this.scale}px`;
    grapheme.selectionBoundingBox.left = `${canvasCoordinates.x - (flipped ? selectionBoxFootprint.right : -selectionBoxFootprint.left) * this.scale}px`;
    grapheme.selectionBoundingBox.width = `${selectionBoxWidth * this.scale}px`;
    grapheme.selectionBoundingBox.height = `${selectionBoxHeight * this.scale}px`;
    
    if (grapheme.rotatable) {
      grapheme.selectionBoundingBox['transform-origin'] = `${(flipped ? selectionBoxFootprint.right : -selectionBoxFootprint.left) * this.scale}px ${offsetY * this.scale}px`;
      grapheme.selectionBoundingBox.transform = `rotate(${grapheme.rotation}deg)`;
    }

    // Rotation center
    if (grapheme.rotatable) {
      grapheme.center.top = `calc(${canvasCoordinates.y}px - 0.6875rem)`;
      grapheme.center.left = `calc(${canvasCoordinates.x}px - 0.6875rem)`;
    }
  }

  private selectOnlyOneGrapheme(index: number) {
    if (index === -1) {
      this.mainSelection = -1;
      this.selectedGraphemes = [];
      this.attachSelection = -1;
    } else if (this.mainSelection !== index) {
      this.mainSelection = index;
      this.selectedGraphemes = [index];
      this.attachSelection = -1;
    } else if (this.mainSelection === index) {
      this.selectedGraphemes = [index];
    }
  }

  private selectOnlyLastGrapheme() {
    this.selectOnlyOneGrapheme(this.graphemesService.graphemes.length - 1);
  }

  private selectMultipleGraphemes(index: number, deselect: boolean = true) {
    if (index === -1) {
      this.deselectAllGraphemes();
      return;
    }
    
    if (this.selectedGraphemes.includes(index)) {
      // If the grapheme is already the main selection, deselect it.
      if (this.mainSelection === index && deselect) {
        this.selectedGraphemes = this.selectedGraphemes.filter(graphemeIndex => graphemeIndex !== index);
        
        if (this.selectedGraphemes.length > 0) {
          this.mainSelection = this.selectedGraphemes[this.selectedGraphemes.length - 1];
        } else {
          this.mainSelection = -1;
        }
      // If the grapheme is not the main selection, make it the main selection.
      } else {
        this.selectedGraphemes = this.selectedGraphemes.filter(graphemeIndex => graphemeIndex !== index);
        this.selectedGraphemes.push(index);
        this.mainSelection = index;
      }
    // If the grapheme is not selected, select it.
    } else {
      this.selectedGraphemes.push(index);
      this.mainSelection = index;
    }
  }

  private deselectGrapheme(index: number) {
    // Remove the grapheme from the selected graphemes array.
    this.selectedGraphemes = this.selectedGraphemes.filter(graphemeIndex => graphemeIndex !== index);

    // If the grapheme is the main selection, set the main selection to the last selected grapheme
    if (this.mainSelection === index) {
      if (this.selectedGraphemes.length > 0) {
        this.mainSelection = this.selectedGraphemes[this.selectedGraphemes.length - 1];
      // If there are no more graphemes selected, set the main selection to -1 to indicate no grapheme is selected.
      } else {
        this.mainSelection = -1;
      }
    }
  }

  private deselectAllGraphemes() {
    this.selectedGraphemes = [];
    this.mainSelection = -1;
  }

  private selectAllGraphemes() {
    // Select all graphemes.
    this.selectedGraphemes = [];

    this.graphemesService.graphemes.forEach((grapheme, index) => {
      if (!grapheme.deleted) {
        this.selectedGraphemes.push(index);
      }
    });

    // Keep the main selection when there was already a selection or set it to the last grapheme otherwise.
    if (this.mainSelection == -1) {
      this.mainSelection = this.selectedGraphemes[this.selectedGraphemes.length - 1];
    }
  }

  private invertSelection() {
    // Create an array of all the graphemes that are not selected.
    const unselected: number[] = [];

    this.graphemesService.graphemes.forEach((grapheme, index) => {
      if (!grapheme.deleted && !this.selectedGraphemes.includes(index)) {
        unselected.push(index);
      }
    });

    // Set the selected graphemes to the array of graphemes that weren't selected.
    this.selectedGraphemes = unselected;

    // Set the main selection to the last grapheme in the selected graphemes array.
    if (this.selectedGraphemes.length > 0) {
      this.mainSelection = this.selectedGraphemes[this.selectedGraphemes.length - 1];
    } else {
      this.mainSelection = -1;
    }
  }

  // Calculate the toolbar position to be vertically at the top and horizontally at the center of the axis-aligned
  // bounding box of the rotated non-axis-aligned bounding box. This means it will be horizontally centered in the
  // visible bounding box and appear over it.
  private calculateToolbarPosition(minX: number, minY: number, maxX: number, maxY: number, angle: number) {
    const cos = Math.cos(angle * Math.PI / 180);
    const sin = Math.sin(angle * Math.PI / 180);

    // Calculate the positions of the rotated vertices of the axis-aligned bounding box, which make up the vertices
    // non-axis-aligned rotated bounding box.
    const vertices = [
      { x: minX * cos - minY * sin, y: minX * sin + minY * cos }, // Top left
      { x: maxX * cos - minY * sin, y: maxX * sin + minY * cos }, // Top right
      { x: minX * cos - maxY * sin, y: minX * sin + maxY * cos }, // Bottom left
      { x: maxX * cos - maxY * sin, y: maxX * sin + maxY * cos }  // Bottom right
    ]
    
    // Find the minimum and maximum X values and maximum Y value of the rotated bounding box making up the left, right,
    // and top sides of the axis-aligned bounding box of the non-axis-aligned rotated bounding box.
    const minXVertex = vertices.reduce((prev, curr) => (curr.x < prev.x ? curr : prev));
    const maxXVertex = vertices.reduce((prev, curr) => (curr.x > prev.x ? curr : prev));
    const minYVertex = vertices.reduce((prev, curr) => (curr.y < prev.y ? curr : prev));

    return {
      x: (minXVertex.x + maxXVertex.x) / 2,
      y: minYVertex.y
    };
  }

  private calculateSelectionToolbarPosition(): { x: number, y: number } {
    const footprints: { minX: number, minY: number, maxX: number, maxY: number }[] = [];

    this.selectedGraphemes.forEach((index) => {
      const grapheme = this.graphemesService.graphemes[index];
      const rotatedFootPrintOnCanvas = this.graphemesService.calculateRotatedGraphemeFootprintOnCanvas(grapheme);

      rotatedFootPrintOnCanvas.minX = this.graphemeCoordinatesToClientCoordinates(rotatedFootPrintOnCanvas.minX, rotatedFootPrintOnCanvas.minY).x;
      rotatedFootPrintOnCanvas.minY = this.graphemeCoordinatesToClientCoordinates(rotatedFootPrintOnCanvas.minX, rotatedFootPrintOnCanvas.minY).y;
      rotatedFootPrintOnCanvas.maxX = this.graphemeCoordinatesToClientCoordinates(rotatedFootPrintOnCanvas.maxX, rotatedFootPrintOnCanvas.maxY).x;
      rotatedFootPrintOnCanvas.maxY = this.graphemeCoordinatesToClientCoordinates(rotatedFootPrintOnCanvas.maxX, rotatedFootPrintOnCanvas.maxY).y;
      
      footprints.push(rotatedFootPrintOnCanvas);
    });

    const minX = Math.min(...footprints.map(footprint => footprint.minX));
    const maxX = Math.max(...footprints.map(footprint => footprint.maxX));
    const minY = Math.min(...footprints.map(footprint => footprint.minY));

    return {
      x: (minX + maxX) / 2,
      y: minY
    }
  }

  private originalCanvasWidth: number = -1;
  private originalCanvasHeight: number = -1;
  
  private adaptCanvasToView() {
    const width = this.designerCanvas.nativeElement.getBoundingClientRect?.().width;
    const height = this.designerCanvas.nativeElement.getBoundingClientRect?.().height;

    // If the canvas has not been scaled yet, scale it to the default print width.
    if (this.originalCanvasWidth === -1 || this.originalCanvasHeight === -1) {
      this.scaleCanvasToPrintWidth(2048);
    // If the canvas has been scaled, adapt the canvas to keep the same view.
    } else {
      // If the height is greater than the width, preserve the width.
      if (width < height) {
        this.panCanvasTo(this.canvasCenterX - width / 2 / this.scale, this.canvasCenterY - height / 2 / this.scale);
        this.scaleCanvasToPrintWidth(this.originalCanvasWidth / this.scale);
      // If the width is greater than the height, preserve the height.
      } else {
        this.panCanvasTo(this.canvasCenterX - width / 2 / this.scale, this.canvasCenterY - height / 2 / this.scale);
        this.scaleCanvasToPrintHeight(this.originalCanvasHeight / this.scale);
      }
    }
    
    this.originalCanvasWidth = width;
    this.originalCanvasHeight = height;
  }

  private scaleCanvasToPrintWidth(printWidth: number) {
    this.originalCanvasWidth = this.designerCanvas.nativeElement.getBoundingClientRect?.().width;
    this.originalCanvasHeight = this.designerCanvas.nativeElement.getBoundingClientRect?.().height;
    this.scale = this.originalCanvasWidth / printWidth;
  }
  
  private scaleCanvasToPrintHeight(printHeight: number) {
    this.originalCanvasWidth = this.designerCanvas.nativeElement.getBoundingClientRect?.().width;
    this.originalCanvasHeight = this.designerCanvas.nativeElement.getBoundingClientRect?.().height;
    this.scale = this.originalCanvasHeight / printHeight;
  }

  private graphemeCoordinatesToClientCoordinates(x: number, y: number) {
    return {
      x: x * this.scale - this.canvasViewOffsetX * this.scale + this.designerCanvas.nativeElement.getBoundingClientRect?.().left,
      y: y * this.scale - this.canvasViewOffsetY * this.scale + this.designerCanvas.nativeElement.getBoundingClientRect?.().top
    }
  }

  private clientCoordinatesToGraphemeCoordinates(x: number, y: number) {
    const canvasCoordinates = this.clientCoordinatesToCanvasCoordinates(x, y);

    return {
      x: canvasCoordinates.x / this.scale + this.canvasViewOffsetX,
      y: canvasCoordinates.y / this.scale + this.canvasViewOffsetY
    }
  }

  private clientCoordinatesToCanvasCoordinates(x: number, y: number) {
    const canvasRect = this.designerCanvas.nativeElement.getBoundingClientRect?.();
    
    return {
      x: x - canvasRect.left,
      y: y - canvasRect.top
    }
  }

  private graphemeCoordinatesToCanvasCoordinates(x: number, y: number) {
    return {
      x: x * this.scale - this.canvasViewOffsetX * this.scale,
      y: y * this.scale - this.canvasViewOffsetY * this.scale
    }
  }

  private setAddMenuStyle(clientX: number, clientY: number) {
    this.addMenuX = clientX;
    this.addMenuY = clientY;
    
    if (clientX + this.addMenuWidth > window.innerWidth) {
      this.addMenuStyle = {
        'top': `${clientY}px`,
        'left': 'auto',
        'right': '0px'
      }
    } else {
      this.addMenuStyle = {
        'top': `${clientY}px`,
        'left': `${clientX}px`,
        'right': 'auto'
      }
    }
  }

  private clientCoordinateOverCanvas(clientX: number, clientY: number) {
    const canvasRect = this.designerCanvas.nativeElement.getBoundingClientRect?.();
    
    return (
      clientX >= canvasRect.left &&
      clientX <= canvasRect.right &&
      clientY >= canvasRect.top &&
      clientY <= canvasRect.bottom
    )
  }

  private clientCoordinateOverMainSelectionGrapheme(clientX: number, clientY: number): boolean {
    const mainSelectionBoundingBoxClientRect = this.mainSelectionBoundingBox.nativeElement.getBoundingClientRect?.();

    return (
      clientX >= mainSelectionBoundingBoxClientRect.left &&
      clientX <= mainSelectionBoundingBoxClientRect.right &&
      clientY >= mainSelectionBoundingBoxClientRect.top &&
      clientY <= mainSelectionBoundingBoxClientRect.bottom
    )
  }
}

interface AxisLine {
  index: number,
  position: string,
  axis: 'x' | 'y'
}

interface RotationLineStyle {
  'transform': string,
  'top': string,
  'left': string
}

interface RotationCursorStyle {
  'transform': string,
  'top': string,
  'left': string
}

interface CanvasStyle {
  'width': string,
  'height': string,
  'top': string,
  'bottom': string,
  'left': string
}

interface PanelStyle {
  'width': string,
  'height': string,
  'top': string,
  'bottom': string,
  'left': string,
  'right': string,
  'box-shadow': string,
  'transform': string,
  'display': 'flex' | 'none'
}

interface PanelResizeBorderStyle {
  'width': string,
  'height': string,
  'top': string,
  'left': string,
  'cursor': string
}

interface PanelShowButtonStyle {
  'top': string,
  'left': string,
  'width': string,
  'height': string,
  'border-top-left-radius': string,
  'border-top-right-radius': string,
  'border-bottom-left-radius': string,
}

interface PanelShowButtonIconStyle {
  'transform': string,
}
interface PanelLayersStyle {
  'height': string
}

interface AddMenuStyle {
  'top': string,
  'left': string,
  'right': string
}