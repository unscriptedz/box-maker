// Compatibility exports retain the existing box editor's persistence API.
import { storageBoxStorage } from './generators/storage-box/persistence';

export const { loadDesigns, saveDesign, deleteDesign, loadDraft, saveDraft } = storageBoxStorage;
