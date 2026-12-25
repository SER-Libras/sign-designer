import { Service, computed, inject, signal } from '@angular/core';
import { SignDocumentService } from '../sign-document/sign-document';
import { type Grapheme, type GraphemeId } from '../grapheme-specs/grapheme.interface';

/**
 * Manages active grapheme and head-attachment selection strictly by `GraphemeId`,
 * ensuring selection remains invariant across z-order reordering operations.
 */
@Service()
export class SelectionService {
  private readonly signDocumentService = inject(SignDocumentService);

  /** Ordered list of selected grapheme IDs. */
  public readonly selectedIds = signal<readonly GraphemeId[]>([]);

  /** The primary selected grapheme ID, or `null` when nothing is selected. */
  public readonly mainSelectedId = signal<GraphemeId | null>(null);

  /** The selected attachment ID on the main selected `head` grapheme, or `null` when none is selected. */
  public readonly selectedAttachmentId = signal<number | null>(null);

  /** Set of selected grapheme IDs for O(1) membership checks. */
  public readonly selectedIdSet = computed<ReadonlySet<GraphemeId>>(() => new Set(this.selectedIds()));

  /** Selected grapheme objects resolved from `SignDocumentService` in canonical render order. */
  public readonly selectedGraphemes = computed<readonly Grapheme[]>(() => {
    const idSet = this.selectedIdSet();
    if (idSet.size === 0) {
      return [];
    }

    return this.signDocumentService.graphemes().filter((grapheme) => idSet.has(grapheme.id));
  });

  /** The currently active primary selected grapheme, or `null`. */
  public readonly mainSelectedGrapheme = computed<Grapheme | null>(() => {
    const mainId = this.mainSelectedId();
    if (mainId === null) {
      return null;
    }

    return this.signDocumentService.graphemeMap().get(mainId) ?? null;
  });

  /** Whether at least one grapheme is currently selected. */
  public readonly hasSelection = computed<boolean>(() => this.selectedIds().length > 0);

  /**
   * Selects a single grapheme (or clears selection when `null`).
   *
   * @param id Target grapheme identifier, or `null` to deselect all.
   */
  public selectOnly(id: GraphemeId | null): void {
    if (id === null) {
      this.deselectAll();
      return;
    }

    if (this.mainSelectedId() !== id) {
      this.mainSelectedId.set(id);
      this.selectedIds.set([id]);
      this.selectedAttachmentId.set(null);
    } else {
      this.selectedIds.set([id]);
    }
  }

  /**
   * Selects only the front-most (last) grapheme in the document, or clears selection if empty.
   */
  public selectLast(): void {
    const list = this.signDocumentService.graphemes();
    this.selectOnly(list.length > 0 ? list[list.length - 1].id : null);
  }

  /**
   * Adds a grapheme to the selection, promotes it to main selection, or optionally deselects it
   * if it is already the main selection.
   *
   * @param id Target grapheme identifier.
   * @param allowDeselectMain Whether clicking the main selection removes it from the selection.
   */
  public toggleMultiSelect(id: GraphemeId, allowDeselectMain = true): void {
    const current = this.selectedIds();
    const mainId = this.mainSelectedId();

    if (current.includes(id)) {
      if (mainId === id && allowDeselectMain) {
        const remaining = current.filter((item) => item !== id);
        this.selectedIds.set(remaining);
        this.mainSelectedId.set(remaining.length > 0 ? remaining[remaining.length - 1] : null);
        this.selectedAttachmentId.set(null);
      } else {
        const reordered = [...current.filter((item) => item !== id), id];
        this.selectedIds.set(reordered);
        this.mainSelectedId.set(id);
        if (mainId !== id) {
          this.selectedAttachmentId.set(null);
        }
      }
    } else {
      this.selectedIds.set([...current, id]);
      this.mainSelectedId.set(id);
      this.selectedAttachmentId.set(null);
    }
  }

  /**
   * Replaces the active selection with the given set of IDs and main selection ID.
   *
   * @param ids New selected grapheme IDs.
   * @param mainId Primary selected grapheme ID, or `null`.
   */
  public setSelection(ids: readonly GraphemeId[], mainId: GraphemeId | null): void {
    const validMap = this.signDocumentService.graphemeMap();
    const uniqueValid = Array.from(new Set(ids)).filter((id) => validMap.has(id));
    this.selectedIds.set(uniqueValid);
    const nextMain = mainId !== null && uniqueValid.includes(mainId)
      ? mainId
      : (uniqueValid.length > 0 ? uniqueValid[uniqueValid.length - 1] : null);
    this.mainSelectedId.set(nextMain);
    this.selectedAttachmentId.set(null);
  }

  /**
   * Removes a single grapheme from the selection.
   *
   * @param id Identifier to deselect.
   */
  public deselect(id: GraphemeId): void {
    this.deselectMany([id]);
  }

  /**
   * Removes multiple graphemes from the selection.
   *
   * @param ids Identifiers to deselect.
   */
  public deselectMany(ids: readonly GraphemeId[]): void {
    if (ids.length === 0) {
      return;
    }

    const removeSet = new Set(ids);
    const remaining = this.selectedIds().filter((item) => !removeSet.has(item));
    this.selectedIds.set(remaining);

    const mainId = this.mainSelectedId();
    if (mainId !== null && removeSet.has(mainId)) {
      this.mainSelectedId.set(remaining.length > 0 ? remaining[remaining.length - 1] : null);
      this.selectedAttachmentId.set(null);
    }
  }

  /**
   * Selects all graphemes currently in the document.
   */
  public selectAll(): void {
    const allIds = this.signDocumentService.graphemes().map((grapheme) => grapheme.id);
    this.selectedIds.set(allIds);

    const mainId = this.mainSelectedId();
    if (mainId === null || !allIds.includes(mainId)) {
      this.mainSelectedId.set(allIds.length > 0 ? allIds[allIds.length - 1] : null);
      this.selectedAttachmentId.set(null);
    }
  }

  /**
   * Clears all grapheme and attachment selections.
   */
  public deselectAll(): void {
    this.selectedIds.set([]);
    this.mainSelectedId.set(null);
    this.selectedAttachmentId.set(null);
  }

  /**
   * Inverts the current selection across all graphemes in the document.
   */
  public invertSelection(): void {
    const selectedSet = this.selectedIdSet();
    const unselected = this.signDocumentService.graphemes()
      .filter((grapheme) => !selectedSet.has(grapheme.id))
      .map((grapheme) => grapheme.id);

    this.selectedIds.set(unselected);
    this.mainSelectedId.set(unselected.length > 0 ? unselected[unselected.length - 1] : null);
    this.selectedAttachmentId.set(null);
  }

  /**
   * Selects or clears an attachment on a `head` grapheme.
   *
   * @param graphemeId Parent head grapheme ID.
   * @param attachmentId Target attachment ID, or `null` to clear attachment selection.
   */
  public selectAttachment(graphemeId: GraphemeId, attachmentId: number | null): void {
    if (this.mainSelectedId() !== graphemeId) {
      this.selectOnly(graphemeId);
    }

    this.selectedAttachmentId.set(attachmentId);
  }

  /**
   * Clears only the attachment selection while keeping the parent grapheme selected.
   */
  public clearAttachment(): void {
    this.selectedAttachmentId.set(null);
  }

  /**
   * Removes any selected IDs that no longer exist in `SignDocumentService`.
   */
  public pruneMissingIds(): void {
    const validMap = this.signDocumentService.graphemeMap();
    const remaining = this.selectedIds().filter((id) => validMap.has(id));
    if (remaining.length !== this.selectedIds().length) {
      this.selectedIds.set(remaining);
    }

    const mainId = this.mainSelectedId();
    if (mainId === null || !validMap.has(mainId)) {
      this.mainSelectedId.set(remaining.length > 0 ? remaining[remaining.length - 1] : null);
      this.selectedAttachmentId.set(null);
      return;
    }

    const attachmentId = this.selectedAttachmentId();
    if (attachmentId !== null) {
      const mainGrapheme = validMap.get(mainId);
      if (!mainGrapheme || mainGrapheme.type !== 'head' || !mainGrapheme.attachmentIds.includes(attachmentId)) {
        this.selectedAttachmentId.set(null);
      }
    }
  }
}
