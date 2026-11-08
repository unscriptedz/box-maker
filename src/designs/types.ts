/** Editable parameters belong to a generator; design services do not inspect them. */
export interface EditableDesign<P> {
  name: string;
  parameters: P;
}

export interface StoredDesign<P> extends EditableDesign<P> {
  id: string;
  updatedAt: string;
}

export interface Draft<P> extends EditableDesign<P> {
  id?: string | null;
}

export interface DesignStorage<P> {
  loadDesigns(): StoredDesign<P>[];
  saveDesign(design: StoredDesign<P>): void;
  deleteDesign(id: string): void;
  loadDraft(): Draft<P> | null;
  saveDraft(draft: Draft<P>): void;
}

export interface DesignFileCodec<P> {
  /** The envelope `format` this codec reads and writes. */
  readonly format: string;
  /** Older envelope formats this codec can also read and convert. */
  readonly accepts?: readonly string[];
  /** Describes where a file of the given format came from, for the import review. */
  sourceLabel?(format: string): string;
  encode(design: EditableDesign<P>): string;
  decode(contents: string): EditableDesign<P>;
}
