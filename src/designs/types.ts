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
  encode(design: EditableDesign<P>): string;
  decode(contents: string): EditableDesign<P>;
}
